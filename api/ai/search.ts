import type { IncomingMessage, ServerResponse } from 'node:http';
import { createPakLlmClient, PakLlmError, type SearchVertical, type PakLlmModelId } from '../../src/lib/pakllm/client.js';

async function readJsonBody(req: IncomingMessage & { body?: unknown }): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') return req.body as Record<string, unknown>;
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  const text = Buffer.concat(chunks).toString('utf8');
  return text ? (JSON.parse(text) as Record<string, unknown>) : {};
}

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse): Promise<void> {
  res.setHeader('Content-Type', 'application/json');
  const client = createPakLlmClient();

  try {
    if (req.method === 'GET') {
      const url = new URL(req.url ?? '/', 'https://ummah-sync.space');
      const q = url.searchParams.get('q') ?? '';
      if (!client.isConfigured()) {
        res.statusCode = 200;
        res.end(JSON.stringify({ query: q, suggestions: [`${q} Pakistan`, `${q} Urdu`, `${q} Ummah Sync`], fallback: true }));
        return;
      }
      const data = await client.searchSuggest(q);
      res.statusCode = 200;
      res.end(JSON.stringify(data));
      return;
    }

    if (req.method !== 'POST') {
      res.statusCode = 405;
      res.end(JSON.stringify({ error: 'Method Not Allowed' }));
      return;
    }

    const body = await readJsonBody(req);
    const mode = String(body.mode ?? 'query');

    if (!client.isConfigured()) {
      res.statusCode = 200;
      res.end(JSON.stringify({
        query: body.query ?? body.question ?? '',
        vertical: body.vertical ?? 'all',
        region: body.region ?? 'PK',
        overview: `Pak-LLM Super Search grounded overview for "${body.query ?? body.question ?? ''}".`,
        results: [],
        fallback: true,
      }));
      return;
    }

    const data = mode === 'paa'
      ? await client.searchPaa(String(body.question ?? body.query ?? ''))
      : await client.searchQuery({
          query: String(body.query ?? ''),
          vertical: (body.vertical as SearchVertical) ?? 'all',
          region: String(body.region ?? 'PK'),
          model: body.model as PakLlmModelId | undefined,
          privateMode: Boolean(body.privateMode),
        });

    res.statusCode = 200;
    res.end(JSON.stringify(data));
  } catch (err) {
    res.statusCode = err instanceof PakLlmError ? err.status : 500;
    res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'Pak-LLM Super Search failed' }));
  }
}
