import type { IncomingMessage, ServerResponse } from 'node:http';
import { applySecurityHeaders, enforceRateLimit, sendJson, handleRouteError, RequestError } from '../_lib/security.js';
import { requireSbfAccess, callSbfApi, sendSbfApiResult } from '../_lib/sbfSession.js';

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  applySecurityHeaders(res);
  if (!enforceRateLimit(req, res, 'sbf-backup-restore', 60)) return;
  try {
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      sendJson(res, 405, { error: 'Method Not Allowed' });
      return;
    }
    const url = new URL(req.url || '/api/backup/restore', 'https://ummah-sync.space');
    const id = url.searchParams.get('id') || '';
    if (!ID_RE.test(id)) throw new RequestError('Invalid backup id.');
    const { token } = await requireSbfAccess(req, res);
    const result = await callSbfApi(token, `/api/v1/ummah/backup/${id}`);
    sendSbfApiResult(res, result);
  } catch (err) {
    if (err instanceof RequestError) {
      sendJson(res, err.status, { error: err.message });
      return;
    }
    handleRouteError(res, 'SBF backup restore', err);
  }
}
