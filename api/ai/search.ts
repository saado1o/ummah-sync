import type { IncomingMessage, ServerResponse } from 'node:http';
import { createPakLlmClient, type SearchVertical, type PakLlmModelId } from '../../src/lib/pakllm/client.js';
import {
  ALLOWED_VERTICALS,
  applySecurityHeaders,
  sendJson,
  enforceRateLimit,
  readJsonBody,
  requirePost,
  boundedString,
  validateModel,
  handleRouteError,
} from '../_lib/security.js';

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse): Promise<void> {
  applySecurityHeaders(res);
  if (!enforceRateLimit(req, res, 'ai-search', 40)) return;
  const client = createPakLlmClient();

  try {
    if (req.method === 'GET') {
      const url = new URL(req.url ?? '/', 'https://ummah-sync.space');
      const q = boundedString(url.searchParams.get('q') ?? '', 200);
      if (!client.isConfigured()) {
        sendJson(res, 200, { query: q, suggestions: [`${q} Pakistan`, `${q} Urdu`, `${q} Ummah Sync`], fallback: true });
        return;
      }
      const data = await client.searchSuggest(q);
      sendJson(res, 200, data);
      return;
    }

    if (!requirePost(req, res)) return;

    const body = await readJsonBody(req);
    const mode = String(body.mode ?? 'query');
    if (mode !== 'query' && mode !== 'paa') {
      sendJson(res, 400, { error: 'Invalid search mode' });
      return;
    }
    const query = boundedString(body.query, 1000);
    const question = boundedString(body.question, 1000);
    const vertical = String(body.vertical ?? 'all');
    if (!ALLOWED_VERTICALS.has(vertical)) {
      sendJson(res, 400, { error: 'Invalid vertical' });
      return;
    }
    const region = String(body.region ?? 'PK');
    if (!/^[A-Za-z]{2,8}$/.test(region)) {
      sendJson(res, 400, { error: 'Invalid region' });
      return;
    }
    const model = validateModel(body.model) as PakLlmModelId | undefined;

    if (!client.isConfigured()) {
      sendJson(res, 200, {
        query: question || query,
        vertical,
        region,
        overview: `Pak-LLM Super Search grounded overview for "${question || query}".`,
        results: [],
        fallback: true,
      });
      return;
    }

    const data = mode === 'paa'
      ? await client.searchPaa(question || query)
      : await client.searchQuery({
          query,
          vertical: vertical as SearchVertical,
          region,
          model,
          privateMode: body.privateMode === true,
        });
    sendJson(res, 200, data);
  } catch (err) {
    handleRouteError(res, 'Pak-LLM Super Search', err);
  }
}
