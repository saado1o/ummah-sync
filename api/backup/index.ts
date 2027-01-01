import type { IncomingMessage, ServerResponse } from 'node:http';
import { applySecurityHeaders, enforceRateLimit, readJsonBody, sendJson, handleRouteError, RequestError } from '../_lib/security.js';
import { requireSbfAccess, callSbfApi, sendSbfApiResult } from '../_lib/sbfSession.js';

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const MEDIA_KEY_RE = /^[A-Za-z0-9_.-]{1,128}$/;
const PLATFORMS = new Set(['windows', 'macos', 'ios', 'android', 'linux', 'web', 'desktop', 'mobile']);

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse): Promise<void> {
  applySecurityHeaders(res);
  if (!enforceRateLimit(req, res, 'sbf-backup', 60)) return;
  try {
    if (req.method === 'GET') {
      const { token } = await requireSbfAccess(req, res);
      const result = await callSbfApi(token, '/api/v1/ummah/backup');
      sendSbfApiResult(res, result);
      return;
    }

    if (req.method === 'POST') {
      const { token } = await requireSbfAccess(req, res);
      const body = await readJsonBody(req, 4_100_000);
      const manifestRaw = Array.isArray(body.mediaManifest) ? body.mediaManifest : [];
      if (manifestRaw.length > 100) throw new RequestError('Too many media items in one backup (max 100).');
      const mediaManifest = manifestRaw.map((entry) => {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
          throw new RequestError('Invalid media manifest entry.');
        }
        const m = entry as Record<string, unknown>;
        const key = String(m.key || '');
        if (!MEDIA_KEY_RE.test(key)) throw new RequestError('Invalid media manifest key.');
        const sizeBytes = Number(m.sizeBytes);
        if (!Number.isInteger(sizeBytes) || sizeBytes < 0 || sizeBytes > 25 * 1024 * 1024) {
          throw new RequestError('Invalid media manifest size.');
        }
        return {
          key,
          file_name: String(m.fileName || 'attachment').slice(0, 255),
          mime_type: String(m.mimeType || 'application/octet-stream').slice(0, 128),
          size_bytes: sizeBytes,
        };
      });

      const encoding = ['gzip+base64', 'base64', 'json'].includes(String(body.snapshotEncoding))
        ? String(body.snapshotEncoding)
        : 'gzip+base64';
      let snapshot: unknown = body.snapshot;
      if (encoding !== 'json') {
        if (typeof snapshot !== 'string' || snapshot.length > 5_400_000) {
          throw new RequestError('Encoded snapshot payload is missing or too large.');
        }
      } else if (!snapshot || typeof snapshot !== 'object') {
        throw new RequestError('Snapshot JSON object is required.');
      }

      const platform = PLATFORMS.has(String(body.platform)) ? String(body.platform) : 'web';
      const result = await callSbfApi(token, '/api/v1/ummah/backup', {
        method: 'POST',
        body: {
          schema_version: Number.isInteger(body.schemaVersion) ? Math.min(16, Math.max(1, Number(body.schemaVersion))) : 1,
          device_name: String(body.deviceName || 'Ummah Sync App').slice(0, 128),
          platform,
          includes_media: body.includesMedia !== false,
          snapshot,
          snapshot_encoding: encoding,
          chats_count: Math.max(0, Math.min(100000, Number(body.chatsCount) || 0)),
          messages_count: Math.max(0, Math.min(1000000, Number(body.messagesCount) || 0)),
          media_manifest: body.includesMedia !== false ? mediaManifest : [],
        },
      });
      sendSbfApiResult(res, result);
      return;
    }

    if (req.method === 'DELETE') {
      const { token } = await requireSbfAccess(req, res);
      const url = new URL(req.url || '/api/backup', 'https://ummah-sync.space');
      const id = url.searchParams.get('id');
      if (id) {
        if (!ID_RE.test(id)) throw new RequestError('Invalid backup id.');
        const result = await callSbfApi(token, `/api/v1/ummah/backup/${id}`, { method: 'DELETE' });
        sendSbfApiResult(res, result);
      } else {
        const result = await callSbfApi(token, '/api/v1/ummah/backup', { method: 'DELETE' });
        sendSbfApiResult(res, result);
      }
      return;
    }

    res.setHeader('Allow', 'GET, POST, DELETE');
    sendJson(res, 405, { error: 'Method Not Allowed' });
  } catch (err) {
    if (err instanceof RequestError) {
      sendJson(res, err.status, { error: err.message });
      return;
    }
    handleRouteError(res, 'SBF backup', err);
  }
}
