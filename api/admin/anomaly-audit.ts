import type { IncomingMessage, ServerResponse } from 'node:http';
import { verifyAdminRequest } from '../../src/lib/security/adminAuth.js';
import {
  listAnomalies,
  listAuditLogs,
  runAutomatedAnomalyScan,
  applyAnomalyAction,
  HF_DEFAULT_MODEL,
} from '../../src/lib/security/anomalyDetector.js';
import {
  applySecurityHeaders,
  enforceRateLimit,
  readJsonBody,
  sendJson,
  boundedString,
  handleRouteError,
} from '../_lib/security.js';

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  applySecurityHeaders(res);
  if (!enforceRateLimit(req, res, 'admin-anomaly-audit', 30)) return;

  try {
    const auth = await verifyAdminRequest(req);
    if (!auth.authorized || !auth.email) {
      sendJson(res, 403, { error: auth.reason || 'Forbidden: Admin access required' });
      return;
    }

    if (req.method === 'GET') {
      sendJson(res, 200, {
        admin: auth.email,
        hfModel: HF_DEFAULT_MODEL,
        anomalies: listAnomalies(),
        auditLogs: listAuditLogs(100),
      });
      return;
    }

    if (req.method === 'POST') {
      const body = await readJsonBody(req, 65_536);
      const samplePayload = boundedString(body.samplePayload, 2000);
      const result = await runAutomatedAnomalyScan(auth.email, samplePayload);
      sendJson(res, 200, {
        admin: auth.email,
        ...result,
        auditLogs: listAuditLogs(100),
      });
      return;
    }

    if (req.method === 'PATCH') {
      const body = await readJsonBody(req, 16_384);
      const anomalyId = boundedString(body.anomalyId, 128, true);
      const action = String(body.action || '');
      const note = boundedString(body.note, 500);
      if (!['isolate', 'rate_limit', 'escalate', 'dismiss'].includes(action)) {
        sendJson(res, 400, { error: 'Invalid remediation action' });
        return;
      }
      const updated = applyAnomalyAction(
        anomalyId,
        action as 'isolate' | 'rate_limit' | 'escalate' | 'dismiss',
        auth.email,
        note
      );
      if (!updated) {
        sendJson(res, 404, { error: 'Anomaly finding not found' });
        return;
      }
      sendJson(res, 200, {
        updated,
        anomalies: listAnomalies(),
        auditLogs: listAuditLogs(100),
      });
      return;
    }

    res.setHeader('Allow', 'GET, POST, PATCH');
    sendJson(res, 405, { error: 'Method not allowed' });
  } catch (err) {
    handleRouteError(res, 'Admin anomaly audit', err);
  }
}
