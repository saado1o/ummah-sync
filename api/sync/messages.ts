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

const CLIENT_ID_RE = /^[A-Za-z0-9_.:-]{1,128}$/;

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse): Promise<void> {
  applySecurityHeaders(res);
  if (!enforceRateLimit(req, res, 'sbf-sync-messages', 240)) return;
  try {
    if (req.method === 'GET') {
      const { token } = await requireSbfAccess(req, res);
      const result = await callSbfApi(token, '/api/v1/ummah/sync/messages');
      sendSbfApiResult(res, result);
      return;
    }
    if (req.method === 'PUT' || req.method === 'POST') {
      const { token } = await requireSbfAccess(req, res);
      const body = await readJsonBody(req, 2_200_000);
      const clientId = String(body.clientId ?? body.client_id ?? '');
      const roomId = String(body.roomId ?? body.room_id ?? '').trim();
      if (!CLIENT_ID_RE.test(clientId)) throw new RequestError('Invalid client message identifier.');
      if (!roomId || roomId.length > 200) throw new RequestError('Invalid room identifier.');
      if (!body.message || typeof body.message !== 'object' || Array.isArray(body.message)) {
        throw new RequestError('Message payload must be a JSON object.');
      }
      const rawParticipants = Array.isArray(body.participants) ? body.participants : [];
      const participants = rawParticipants
        .filter((p: unknown) => typeof p === 'string' && p.trim())
        .slice(0, 50)
        .map((p: string) => p.trim().slice(0, 255));
      const timestamp = Number.isFinite(Number(body.timestamp)) && Number(body.timestamp) > 0
        ? Math.floor(Number(body.timestamp))
        : Date.now();
      const result = await callSbfApi(token, '/api/v1/ummah/sync/messages', {
        method: 'PUT',
        body: {
          client_id: clientId,
          room_id: roomId,
          sender_id: String(body.senderId ?? body.sender_id ?? '').slice(0, 128),
          sender_email: String(body.senderEmail ?? body.sender_email ?? '').slice(0, 255),
          participants,
          message: body.message,
          timestamp,
        },
      });
      sendSbfApiResult(res, result);
      return;
    }
    if (req.method === 'DELETE') {
      const { token } = await requireSbfAccess(req, res);
      const url = new URL(req.url || '/api/sync/messages', 'https://ummah-sync.space');
      const id = url.searchParams.get('id') || '';
      if (!CLIENT_ID_RE.test(id)) throw new RequestError('Invalid message identifier.');
      const result = await callSbfApi(token, `/api/v1/ummah/sync/messages/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      sendSbfApiResult(res, result);
      return;
    }
    res.setHeader('Allow', 'GET, PUT, POST, DELETE');
    sendJson(res, 405, { error: 'Method Not Allowed' });
  } catch (err) {
    if (err instanceof RequestError) {
      sendJson(res, err.status, { error: err.message });
      return;
    }
    handleRouteError(res, 'Ummah Sync message persistence', err);
  }
}
