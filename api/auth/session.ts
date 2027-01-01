import type { IncomingMessage, ServerResponse } from 'node:http';
import { getSbfOidcConfig, readSessionFromRequest } from '../../src/lib/auth/sbfOidc.js';
import { applySecurityHeaders, sendJson } from '../_lib/security.js';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  applySecurityHeaders(res);

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }

  const config = getSbfOidcConfig();
  const session = readSessionFromRequest(req, config);
  if (!session) {
    sendJson(res, 200, { authenticated: false, user: null });
    return;
  }

  // Never expose raw access/id tokens to browser JS; return safe profile claims only.
  sendJson(res, 200, {
    authenticated: true,
    user: {
      uid: session.uid,
      sub: session.sub,
      email: session.email,
      displayName: session.displayName,
      photoURL: session.picture || '',
      emailVerified: Boolean(session.emailVerified),
      provider: 'sbf-account',
    },
  });
}
