import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  getSbfOidcConfig,
  isSbfOidcConfigured,
  parseCookies,
  verifyCookiePayload,
  validateCallbackParams,
  exchangeAuthorizationCode,
  verifyIdToken,
  fetchUserInfo,
  signCookiePayload,
  serializeCookie,
  isSecureRequest,
  TX_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
  type SbfAuthTransaction,
  type SbfUserSession,
} from '../../src/lib/auth/sbfOidc.js';
import { applySecurityHeaders, enforceRateLimit } from '../_lib/security.js';

function redirectWithError(res: ServerResponse, code: string, secure: boolean): void {
  res.setHeader(
    'Set-Cookie',
    serializeCookie(TX_COOKIE_NAME, '', { maxAge: 0, httpOnly: true, secure, sameSite: 'Lax', path: '/' })
  );
  res.statusCode = 302;
  res.setHeader('Location', `/app?auth_error=${encodeURIComponent(code)}`);
  res.end();
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  applySecurityHeaders(res);
  if (!enforceRateLimit(req, res, 'sbf-auth-callback', 30)) return;

  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.setHeader('Allow', 'GET');
    res.end('Method Not Allowed');
    return;
  }

  const secure = isSecureRequest(req);
  const config = getSbfOidcConfig();
  if (!isSbfOidcConfigured(config)) {
    redirectWithError(res, 'not_configured', secure);
    return;
  }

  const url = new URL(req.url || '/api/auth/callback', 'https://ummah-sync.space');
  const cookies = parseCookies(req.headers.cookie);
  const tx = verifyCookiePayload<SbfAuthTransaction>(cookies[TX_COOKIE_NAME], config.sessionSecret);

  const check = validateCallbackParams({
    code: url.searchParams.get('code'),
    state: url.searchParams.get('state'),
    iss: url.searchParams.get('iss'),
    error: url.searchParams.get('error'),
    expectedIssuer: config.issuer,
    tx,
  });

  if (!check.ok) {
    redirectWithError(res, check.code, secure);
    return;
  }

  try {
    const tokens = await exchangeAuthorizationCode(config, check.code, check.tx.codeVerifier);
    const claims = await verifyIdToken(tokens.id_token, {
      issuer: config.issuer,
      clientId: config.clientId,
      clientSecret: config.clientSecret,
      expectedNonce: check.tx.nonce,
      receivedFromTlsTokenEndpoint: true,
    });
    const userInfo = tokens.access_token ? await fetchUserInfo(config.issuer, tokens.access_token) : null;
    if (userInfo?.sub && userInfo.sub !== claims.sub) {
      throw new Error('UserInfo subject mismatch');
    }

    const email = String(userInfo?.email || claims.email || '').trim().toLowerCase();
    const displayName = String(
      userInfo?.name || claims.name || userInfo?.preferred_username || claims.preferred_username || email || 'SBF Member'
    ).trim();

    const now = Date.now();
    // Keep BFF session cookie compact (<1 KB) so browsers never drop Set-Cookie
    const session: SbfUserSession = {
      uid: claims.sub,
      sub: claims.sub,
      email,
      displayName,
      picture: String(userInfo?.picture || claims.picture || '').slice(0, 512),
      emailVerified: Boolean(userInfo?.email_verified ?? claims.email_verified ?? true),
      issuer: config.issuer,
      // Kept server-side (signed HttpOnly cookie) so Sign Out can call the
      // IdP's POST /oauth2/logout and /oauth2/revoke endpoints with Bearer auth.
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      accessTokenExpiresAt: now + (tokens.expires_in ?? 900) * 1000,
      issuedAt: now,
      expiresAt: now + SESSION_MAX_AGE_SECONDS * 1000,
    };

    const signedSession = signCookiePayload(session, config.sessionSecret);
    const rememberSession = check.tx.remember !== false;
    res.setHeader('Set-Cookie', [
      serializeCookie(TX_COOKIE_NAME, '', { maxAge: 0, httpOnly: true, secure, sameSite: 'Lax', path: '/' }),
      serializeCookie(SESSION_COOKIE_NAME, signedSession, {
        ...(rememberSession ? { maxAge: SESSION_MAX_AGE_SECONDS } : {}),
        httpOnly: true,
        secure,
        sameSite: 'Lax',
        path: '/',
      }),
    ]);

    res.statusCode = 302;
    res.setHeader('Location', check.tx.next || '/app');
    res.end();
  } catch (err) {
    console.error('[SBF Auth Callback] failed:', err instanceof Error ? err.message : String(err));
    redirectWithError(res, 'token_exchange_failed', secure);
  }
}
