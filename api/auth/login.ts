import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  getSbfOidcConfig,
  isSbfOidcConfigured,
  createAuthTransaction,
  buildAuthorizationUrl,
  signCookiePayload,
  serializeCookie,
  isSecureRequest,
  TX_COOKIE_NAME,
  TX_MAX_AGE_SECONDS,
} from '../../src/lib/auth/sbfOidc.js';
import { applySecurityHeaders, enforceRateLimit } from '../_lib/security.js';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  applySecurityHeaders(res);
  if (!enforceRateLimit(req, res, 'sbf-auth-login', 30)) return;

  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.setHeader('Allow', 'GET');
    res.end('Method Not Allowed');
    return;
  }

  const url = new URL(req.url || '/api/auth/login', 'https://ummah-sync.space');
  const mode = url.searchParams.get('mode') === 'signup' ? 'signup' : 'signin';
  const nextPath = url.searchParams.get('next') || '/app';
  const remember = url.searchParams.get('remember') !== '0';
  const config = getSbfOidcConfig();

  if (!isSbfOidcConfigured(config)) {
    res.statusCode = 302;
    res.setHeader('Location', '/app?auth_error=not_configured');
    res.end();
    return;
  }

  const { tx, codeChallenge } = createAuthTransaction(mode, nextPath, remember);
  const signedTx = signCookiePayload(tx, config.sessionSecret);
  const authUrl = buildAuthorizationUrl(config, tx, codeChallenge);

  res.setHeader(
    'Set-Cookie',
    serializeCookie(TX_COOKIE_NAME, signedTx, {
      maxAge: TX_MAX_AGE_SECONDS,
      httpOnly: true,
      secure: isSecureRequest(req),
      sameSite: 'Lax',
      path: '/',
    })
  );
  res.statusCode = 302;
  res.setHeader('Location', authUrl);
  res.end();
}
