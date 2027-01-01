import type { IncomingMessage, ServerResponse } from 'node:http';
import { applySecurityHeaders, enforceRateLimit, readJsonBody, sendJson, handleRouteError, RequestError } from '../_lib/security.js';
import { requireSbfAccess, callSbfApi, sendSbfApiResult } from '../_lib/sbfSession.js';

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse): Promise<void> {
  applySecurityHeaders(res);
  if (!enforceRateLimit(req, res, 'sbf-backup-complete', 60)) return;
  try {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      sendJson(res, 405, { error: 'Method Not Allowed' });
      return;
    }
    const { token } = await requireSbfAccess(req, res);
    const body = await readJsonBody(req, 16_384);
    const id = String(body.id || '');
    if (!ID_RE.test(id)) throw new RequestError('Invalid backup id.');
    const status = body.status === 'failed' ? 'failed' : 'completed';
    const result = await callSbfApi(token, `/api/v1/ummah/backup/${id}/complete`, {
      method: 'POST',
      body: { status },
    });
    sendSbfApiResult(res, result);
  } catch (err) {
    if (err instanceof RequestError) {
      sendJson(res, err.status, { error: err.message });
      return;
    }
    handleRouteError(res, 'SBF backup complete', err);
  }
}
