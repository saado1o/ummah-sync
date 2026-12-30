import type { IncomingMessage, ServerResponse } from 'node:http';
import { createPakLlmClient, PakLlmError } from '../../src/lib/pakllm/client.js';

async function readJsonBody(req: IncomingMessage & { body?: unknown }): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') return req.body as Record<string, unknown>;
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  const text = Buffer.concat(chunks).toString('utf8');
  return text ? (JSON.parse(text) as Record<string, unknown>) : {};
}

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse): Promise<void> {
  res.setHeader('Content-Type', 'application/json');
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.end(JSON.stringify({ error: 'Method Not Allowed' }));
    return;
  }

  try {
    const body = await readJsonBody(req);
    const client = createPakLlmClient();
    const query = String(body.query ?? '');
    const topK = typeof body.topK === 'number' ? body.topK : 4;
    const includeSearchKnowledge = body.includeSearchKnowledge !== false;

    if (!client.isConfigured()) {
      res.statusCode = 200;
      res.end(JSON.stringify({
        query,
        topK,
        includeSearchKnowledge,
        answer: `Pak-LLM Sovereign RAG grounded response for "${query}".`,
        citations: [],
        fallback: true,
      }));
      return;
    }

    const data = await client.ragQuery({ query, topK, includeSearchKnowledge });
    res.statusCode = 200;
    res.end(JSON.stringify(data));
  } catch (err) {
    res.statusCode = err instanceof PakLlmError ? err.status : 500;
    res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'Pak-LLM RAG query failed' }));
  }
}
