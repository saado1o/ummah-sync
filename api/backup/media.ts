import type { IncomingMessage, ServerResponse } from 'node:http';
import { applySecurityHeaders, enforceRateLimit, readJsonBody, sendJson, handleRouteError, RequestError } from '../_lib/security.js';
import { requireSbfAccess, callSbfApi, sendSbfApiResult } from '../_lib/sbfSession.js';

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const MEDIA_KEY_RE = /^[A-Za-z0-9_.-]{1,128}$/;

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse): Promise<void> {
  applySecurityHeaders(res);
  if (!enforceRateLimit(req, res, 'sbf-backup-media', 300)) return;
  try {
    if (req.method === 'POST') {
      const { token } = await requireSbfAccess(req, res);
      const body = await readJsonBody(req, 2_600_000);
      const id = String(body.id || '');
      const key = String(body.key || '');
      if (!ID_RE.test(id)) throw new RequestError('Invalid backup id.');
      if (!MEDIA_KEY_RE.test(key)) throw new RequestError('Invalid media key.');
      const chunkIndex = Number(body.chunkIndex);
      const totalChunks = Number(body.totalChunks);
      if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex > 100000) {
        throw new RequestError('Invalid media chunk index.');
      }
      if (!Number.isInteger(totalChunks) || totalChunks < 1 || totalChunks > 100000) {
        throw new RequestError('Invalid media total chunk count.');
      }
      if (typeof body.contentBase64 !== 'string' || body.contentBase64.length < 4 || body.contentBase64.length > 2_100_000) {
        throw new RequestError('Invalid media chunk payload.');
      }
      const result = await callSbfApi(token, `/api/v1/ummah/backup/${id}/media/${key}/chunks`, {
        method: 'POST',
        body: {
          content_base64: body.contentBase64,
          chunk_index: chunkIndex,
          total_chunks: totalChunks,
        },
        timeoutMs: 60000,
      });
      sendSbfApiResult(res, result);
      return;
    }

    if (req.method === 'GET') {
      const url = new URL(req.url || '/api/backup/media', 'https://ummah-sync.space');
      const id = url.searchParams.get('id') || '';
      const key = url.searchParams.get('key') || '';
      if (!ID_RE.test(id)) throw new RequestError('Invalid backup id.');
      if (!MEDIA_KEY_RE.test(key)) throw new RequestError('Invalid media key.');
      const offset = Math.max(0, Math.min(25 * 1024 * 1024, Number(url.searchParams.get('offset')) || 0));
      const chunkSize = Math.max(1024, Math.min(1_500_000, Number(url.searchParams.get('chunkSize')) || 1_000_000));
      const { token } = await requireSbfAccess(req, res);
      const result = await callSbfApi(
        token,
        `/api/v1/ummah/backup/${id}/media/${key}?offset=${offset}&chunk_size=${chunkSize}`,
        { timeoutMs: 60000 }
      );
      sendSbfApiResult(res, result);
      return;
    }

    res.setHeader('Allow', 'GET, POST');
    sendJson(res, 405, { error: 'Method Not Allowed' });
  } catch (err) {
    if (err instanceof RequestError) {
      sendJson(res, err.status, { error: err.message });
      return;
    }
    handleRouteError(res, 'SBF backup media', err);
  }
}
