import type { IncomingMessage, ServerResponse } from 'node:http';
import { applySecurityHeaders, enforceRateLimit, readJsonBody, sendJson, handleRouteError, RequestError } from '../_lib/security.js';
import { requireSbfAccess, callSbfApi, sendSbfApiResult } from '../_lib/sbfSession.js';

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse): Promise<void> {
  applySecurityHeaders(res);
  if (!enforceRateLimit(req, res, 'sbf-backup-settings', 60)) return;
  try {
    if (req.method === 'GET') {
      const { token } = await requireSbfAccess(req, res);
      const result = await callSbfApi(token, '/api/v1/ummah/backup/settings');
      sendSbfApiResult(res, result);
      return;
    }
    if (req.method === 'PUT') {
      const { token } = await requireSbfAccess(req, res);
      const body = await readJsonBody(req, 16_384);
      const schedule = ['manual', 'daily', 'weekly'].includes(String(body.backupSchedule))
        ? String(body.backupSchedule)
        : 'manual';
      const result = await callSbfApi(token, '/api/v1/ummah/backup/settings', {
        method: 'PUT',
        body: {
          enabled: body.enabled === true,
          includes_media: body.includesMedia !== false,
          backup_schedule: schedule,
          consent: body.consent === true,
        },
      });
      sendSbfApiResult(res, result);
      return;
    }
    res.setHeader('Allow', 'GET, PUT');
    sendJson(res, 405, { error: 'Method Not Allowed' });
  } catch (err) {
    if (err instanceof RequestError) {
      sendJson(res, err.status, { error: err.message });
      return;
    }
    handleRouteError(res, 'SBF backup settings', err);
  }
}
