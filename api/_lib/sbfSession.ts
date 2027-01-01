import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  getSbfOidcConfig,
  readSessionFromRequest,
  refreshSbfAccessToken,
  signCookiePayload,
  serializeCookie,
  isSecureRequest,
  SESSION_COOKIE_NAME,
  type SbfUserSession,
  type SbfOidcConfig,
} from '../../src/lib/auth/sbfOidc.js';
import { RequestError, sendJson } from './security.js';

const DEFAULT_SBF_API_BASE = 'https://git-pub-api.onrender.com';

export function getSbfApiBaseUrl(): string {
  return (process.env.SBF_API_BASE_URL || process.env.SBF_API_URL || DEFAULT_SBF_API_BASE).replace(/\/+$/, '');
}

export interface SbfAuthContext {
  session: SbfUserSession;
  token: string;
  config: SbfOidcConfig;
}

type RefreshedTokens = Awaited<ReturnType<typeof refreshSbfAccessToken>>;

// SBF rotates refresh tokens and revokes the whole token family on reuse.
// If two requests arrive with the same expiring session at once, share a
// single refresh so we never submit the same refresh token twice.
const refreshInFlight = new Map<string, Promise<RefreshedTokens>>();

function refreshOnce(config: SbfOidcConfig, refreshToken: string): Promise<RefreshedTokens> {
  const existing = refreshInFlight.get(refreshToken);
  if (existing) return existing;
  const pending = refreshSbfAccessToken(config, refreshToken).finally(() => {
    refreshInFlight.delete(refreshToken);
  });
  refreshInFlight.set(refreshToken, pending);
  return pending;
}

function clearSessionCookie(req: IncomingMessage, res: ServerResponse): void {
  res.setHeader(
    'Set-Cookie',
    serializeCookie(SESSION_COOKIE_NAME, '', {
      maxAge: 0,
      httpOnly: true,
      secure: isSecureRequest(req),
      sameSite: 'Lax',
      path: '/',
    })
  );
}

/**
 * Require a signed SBF BFF session and return a valid OAuth access token.
 * Access tokens live 15 minutes; refresh tokens are sealed in the same
 * HttpOnly session cookie and transparently rotate the access token.
 */
export async function requireSbfAccess(
  req: IncomingMessage,
  res: ServerResponse
): Promise<SbfAuthContext> {
  const config = getSbfOidcConfig();
  const session = readSessionFromRequest(req, config);
  if (!session) {
    throw new RequestError('Sign in with your SBF Account to use cloud backup.', 401);
  }

  let token = session.accessToken || '';
  const expiresAt = session.accessTokenExpiresAt || 0;
  const needsRefresh = !token || expiresAt <= Date.now() + 30_000;

  if (needsRefresh && session.refreshToken) {
    try {
      const refreshed = await refreshOnce(config, session.refreshToken);
      token = refreshed.access_token;
      session.accessToken = token;
      if (refreshed.refresh_token) session.refreshToken = refreshed.refresh_token;
      session.accessTokenExpiresAt = Date.now() + (refreshed.expires_in ?? 900) * 1000;
      const signed = signCookiePayload(session, config.sessionSecret);
      const maxAge = Math.max(60, Math.floor((session.expiresAt - Date.now()) / 1000));
      res.setHeader(
        'Set-Cookie',
        serializeCookie(SESSION_COOKIE_NAME, signed, {
          maxAge,
          httpOnly: true,
          secure: isSecureRequest(req),
          sameSite: 'Lax',
          path: '/',
        })
      );
    } catch (err) {
      console.error('[SBF Backup] token refresh failed:', err instanceof Error ? err.message : String(err));
      clearSessionCookie(req, res);
      throw new RequestError('Your SBF Account session expired. Please sign in with SBF again.', 401);
    }
  }

  if (!token) {
    clearSessionCookie(req, res);
    throw new RequestError('Your SBF Account session expired. Please sign in with SBF again.', 401);
  }
  return { session, token, config };
}

export interface SbfApiResult {
  status: number;
  data: unknown;
  rawText: string;
}

export async function callSbfApi(
  token: string,
  path: string,
  options: { method?: string; body?: unknown; timeoutMs?: number; attempts?: number } = {}
): Promise<SbfApiResult> {
  const method = options.method || 'GET';
  const attempts = Math.max(1, Math.min(3, options.attempts ?? 2));
  const timeoutMs = options.timeoutMs ?? 30000;
  const requestBody = options.body !== undefined ? JSON.stringify(options.body) : undefined;

  let lastError: unknown = null;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(`${getSbfApiBaseUrl()}${path}`, {
        method,
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
          ...(requestBody !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        body: requestBody,
        signal: controller.signal,
      });
      const rawText = await res.text();
      let data: unknown = null;
      try {
        data = rawText ? JSON.parse(rawText) : null;
      } catch {
        data = null;
      }
      // Render returns 502/503/504 while an instance boots or redeploys.
      // Retry those transient gateway responses once before surfacing an error.
      if ([502, 503, 504].includes(res.status) && attempt < attempts) {
        await new Promise((resolve) => setTimeout(resolve, 900 * attempt));
        continue;
      }
      return { status: res.status, data, rawText };
    } catch (err) {
      lastError = err;
      const aborted = err instanceof Error && err.name === 'AbortError';
      if (aborted || attempt >= attempts) break;
      await new Promise((resolve) => setTimeout(resolve, 900 * attempt));
      continue;
    } finally {
      clearTimeout(timer);
    }
  }

  const aborted = lastError instanceof Error && lastError.name === 'AbortError';
  throw new RequestError(
    aborted
      ? 'git-pub.space backup service timed out. Please try again.'
      : 'git-pub.space backup service is waking up. Please try again in a moment.',
    502
  );
}

export function sendSbfApiResult(res: ServerResponse, result: SbfApiResult): void {
  if (result.status >= 200 && result.status < 300) {
    sendJson(res, result.status, result.data ?? {});
    return;
  }
  const data = result.data as Record<string, unknown> | null;
  const detail = data?.detail;
  let message = 'git-pub.space could not complete the backup request.';
  if (typeof detail === 'string') message = detail;
  else if (detail && typeof detail === 'object' && !Array.isArray(detail)) {
    const record = detail as Record<string, unknown>;
    if (typeof record.message === 'string') message = record.message;
  } else if (typeof data?.error === 'string') {
    message = data.error;
  }
  let status = result.status || 502;
  if (result.status === 401) {
    message = 'Your SBF Account session expired. Please sign in with SBF again.';
  } else if ([502, 503, 504].includes(result.status)) {
    status = 503;
    message = 'The git-pub.space backup service is temporarily unavailable (restarting). Please try again in a moment.';
  }
  sendJson(res, status, {
    error: message,
    retryable: [502, 503, 504].includes(result.status),
    ...(detail && typeof detail === 'object' && !Array.isArray(detail) ? detail : {}),
  });
}
