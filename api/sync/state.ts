import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  applySecurityHeaders,
  enforceRateLimit,
  readJsonBody,
  sendJson,
  handleRouteError,
  RequestError,
} from '../_lib/security.js';
import { requireSbfAccess, callSbfApi, sendSbfApiResult } from '../_lib/sbfSession.js';

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse): Promise<void> {
  applySecurityHeaders(res);
  if (!enforceRateLimit(req, res, 'sbf-sync-state', 180)) return;
  try {
    if (req.method === 'GET') {
      const { token } = await requireSbfAccess(req, res);
      const result = await callSbfApi(token, '/api/v1/ummah/sync/state');
      sendSbfApiResult(res, result);
      return;
    }
    if (req.method === 'PUT' || req.method === 'POST') {
      const { token } = await requireSbfAccess(req, res);
      const body = await readJsonBody(req, 2_200_000);
      if (!body.state || typeof body.state !== 'object' || Array.isArray(body.state)) {
        throw new RequestError('Saved account state must be a JSON object.');
      }
      const result = await callSbfApi(token, '/api/v1/ummah/sync/state', {
        method: 'PUT',
        body: { state: body.state },
      });
      sendSbfApiResult(res, result);
      return;
    }
    res.setHeader('Allow', 'GET, PUT, POST');
    sendJson(res, 405, { error: 'Method Not Allowed' });
  } catch (err) {
    if (err instanceof RequestError) {
      sendJson(res, err.status, { error: err.message });
      return;
    }
    handleRouteError(res, 'Ummah Sync account state', err);
  }
}
