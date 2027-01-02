import type { IncomingMessage, ServerResponse } from 'node:http';
import { verifyAdminRequest } from '../../src/lib/security/adminAuth.js';
import {
  recordTelemetryEvent,
  listTelemetryEvents,
  listAnomalies,
} from '../../src/lib/security/anomalyDetector.js';
import { listAdminAccountSummaries } from '../../src/lib/security/accountStore.js';
import {
  applySecurityHeaders,
  enforceRateLimit,
  readJsonBody,
  sendJson,
  handleRouteError,
} from '../_lib/security.js';

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  applySecurityHeaders(res);

  try {
    // POST: privacy-preserving telemetry ingestion (pseudonymized actorHash only, zero PII)
    if (req.method === 'POST') {
      if (!enforceRateLimit(req, res, 'telemetry-ingest', 120)) return;
      const body = await readJsonBody(req, 32_768);
      if (!body.eventType || typeof body.eventType !== 'string') {
        sendJson(res, 400, { error: 'eventType is required' });
        return;
      }
      const saved = recordTelemetryEvent({
        actorHash: typeof body.actorHash === 'string' ? body.actorHash : undefined,
        eventType: body.eventType,
        category: body.category as 'qa' | 'behavior' | 'security' | 'performance',
        feature: typeof body.feature === 'string' ? body.feature : 'general',
        status: body.status as 'ok' | 'warn' | 'error' | 'blocked',
        latencyMs: Number(body.latencyMs || 0),
        platform: typeof body.platform === 'string' ? body.platform : 'web',
        viewportBucket: typeof body.viewportBucket === 'string' ? body.viewportBucket : 'desktop',
        meta: typeof body.meta === 'object' && body.meta !== null ? (body.meta as Record<string, unknown>) : undefined,
        timestamp: typeof body.timestamp === 'string' ? body.timestamp : undefined,
      });
      sendJson(res, 200, { recorded: true, id: saved.id });
      return;
    }

    // GET: strictly restricted to allowlisted Ummah Sync admins
    if (req.method === 'GET') {
      if (!enforceRateLimit(req, res, 'admin-telemetry-read', 60)) return;
      const auth = await verifyAdminRequest(req);
      if (!auth.authorized) {
        sendJson(res, 403, { error: auth.reason || 'Forbidden' });
        return;
      }
      const events = listTelemetryEvents(150);
      const anomalies = listAnomalies();
      const openCritical = anomalies.filter((a) => a.status === 'open' && (a.severity === 'critical' || a.severity === 'high')).length;
      const qualityRating = openCritical >= 3 ? 'Red' : openCritical >= 1 ? 'Yellow' : 'Green';
      const avgLatencyMs = events.length
        ? Math.round(events.reduce((acc, e) => acc + (e.latencyMs || 0), 0) / events.length)
        : 0;
      const uniqueActors = new Set(events.map((e) => e.actorHash)).size;

      sendJson(res, 200, {
        admin: auth.email,
        qualityRating,
        metrics: {
          totalEvents: events.length,
          uniquePseudonymizedActors: uniqueActors,
          avgLatencyMs,
          securityEvents: events.filter((e) => e.category === 'security').length,
          blockedEvents: events.filter((e) => e.status === 'blocked').length,
          openAnomalies: anomalies.filter((a) => a.status === 'open').length,
        },
        events,
        accounts: listAdminAccountSummaries(),
      });
      return;
    }

    res.setHeader('Allow', 'GET, POST');
    sendJson(res, 405, { error: 'Method not allowed' });
  } catch (err) {
    handleRouteError(res, 'Admin telemetry', err);
  }
}
