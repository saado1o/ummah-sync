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
      const refreshed = await refreshSbfAccessToken(config, session.refreshToken);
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
      throw new RequestError('Your SBF Account session expired. Please sign in with SBF again.', 401);
    }
  }

  if (!token) {
    throw new RequestError('Sign in with your SBF Account to use cloud backup.', 401);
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
  options: { method?: string; body?: unknown; timeoutMs?: number } = {}
): Promise<SbfApiResult> {
  const method = options.method || 'GET';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 30000);
  try {
    const res = await fetch(`${getSbfApiBaseUrl()}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
        ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
    const rawText = await res.text();
    let data: unknown = null;
    try {
      data = rawText ? JSON.parse(rawText) : null;
    } catch {
      data = null;
    }
    return { status: res.status, data, rawText };
  } catch (err) {
    const aborted = err instanceof Error && err.name === 'AbortError';
    throw new RequestError(
      aborted ? 'git-pub.space backup service timed out. Please try again.' : 'Could not reach git-pub.space backup service.',
      502
    );
  } finally {
    clearTimeout(timer);
  }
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
  if (result.status === 401) {
    message = 'Your SBF Account session expired. Please sign in with SBF again.';
  }
  sendJson(res, result.status || 502, {
    error: message,
    ...(detail && typeof detail === 'object' && !Array.isArray(detail) ? detail : {}),
  });
}
