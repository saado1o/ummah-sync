import type { IncomingMessage, ServerResponse } from 'node:http';
import { createPakLlmClient } from '../../src/lib/pakllm/client.js';
import {
  applySecurityHeaders,
  sendJson,
  enforceRateLimit,
  readJsonBody,
  requirePost,
  boundedString,
  handleRouteError,
} from '../_lib/security.js';

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse): Promise<void> {
  applySecurityHeaders(res);
  if (!requirePost(req, res)) return;
  if (!enforceRateLimit(req, res, 'ai-rag', 30)) return;

  try {
    const body = await readJsonBody(req);
    const client = createPakLlmClient();
    const query = boundedString(body.query, 4000, true);
    const topK = body.topK === undefined ? 4 : Number(body.topK);
    if (!Number.isInteger(topK) || topK < 1 || topK > 10) {
      sendJson(res, 400, { error: 'topK must be an integer between 1 and 10' });
      return;
    }
    const includeSearchKnowledge = body.includeSearchKnowledge !== false;

    if (!client.isConfigured()) {
      sendJson(res, 200, {
        query,
        topK,
        includeSearchKnowledge,
        answer: `Pak-LLM Sovereign RAG grounded response for "${query}".`,
        citations: [],
        fallback: true,
      });
      return;
    }

    const data = await client.ragQuery({ query, topK, includeSearchKnowledge });
    sendJson(res, 200, data);
  } catch (err) {
    handleRouteError(res, 'Pak-LLM RAG', err);
  }
}
