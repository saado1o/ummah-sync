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
    const agent = String(body.agent ?? '');
    const client = createPakLlmClient();

    if (!client.isConfigured()) {
      res.statusCode = 200;
      res.end(JSON.stringify({ ok: true, agent, fallback: true }));
      return;
    }

    let result: unknown;
    switch (agent) {
      case 'call-center.turn':
        result = await client.callCenterTurn(body as never);
        break;
      case 'kyc.session':
        result = await client.kycSession(body as never);
        break;
      case 'kyc.document':
        result = await client.kycDocument(body as never);
        break;
      case 'kyc.interview':
        result = await client.kycInterview(body as never);
        break;
      case 'interview.session':
        result = await client.interviewSession(body as never);
        break;
      case 'interview.turn':
        result = await client.interviewTurn(body as never);
        break;
      default:
        res.statusCode = 400;
        res.end(JSON.stringify({ error: `Unsupported agent action: ${agent}` }));
        return;
    }

    res.statusCode = 200;
    res.end(JSON.stringify(result));
  } catch (err) {
    res.statusCode = err instanceof PakLlmError ? err.status : 500;
    res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'Pak-LLM Enterprise Agent failed' }));
  }
}
