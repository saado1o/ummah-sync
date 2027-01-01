import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  getSbfOidcConfig,
  readSessionFromRequest,
  logoutSbfSession,
  revokeSbfToken,
  serializeCookie,
  isSecureRequest,
  TX_COOKIE_NAME,
  SESSION_COOKIE_NAME,
} from '../../src/lib/auth/sbfOidc.js';
import { applySecurityHeaders, sendJson } from '../_lib/security.js';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  applySecurityHeaders(res);

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }

  const config = getSbfOidcConfig();
  const session = readSessionFromRequest(req, config);
  const secure = isSecureRequest(req);

  if (session?.accessToken) {
    await logoutSbfSession(config, session.accessToken);
  }
  if (session?.refreshToken) {
    await revokeSbfToken(config, session.refreshToken);
  }

  res.setHeader('Set-Cookie', [
    serializeCookie(TX_COOKIE_NAME, '', { maxAge: 0, httpOnly: true, secure, sameSite: 'Lax', path: '/' }),
    serializeCookie(SESSION_COOKIE_NAME, '', { maxAge: 0, httpOnly: true, secure, sameSite: 'Lax', path: '/' }),
  ]);

  // Session is fully revoked server-side and cookies cleared; the client can
  // simply stay on /app and show the sign-in screen. No IdP redirect needed.
  sendJson(res, 200, { loggedOut: true, redirectTo: '/app' });
}
