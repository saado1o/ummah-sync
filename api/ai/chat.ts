import type { IncomingMessage, ServerResponse } from 'node:http';
import { createPakLlmClient, PakLlmError, type ChatCompletionRequest } from '../../src/lib/pakllm/client.js';

async function readJsonBody(req: IncomingMessage & { body?: unknown }): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') return req.body as Record<string, unknown>;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  return text ? (JSON.parse(text) as Record<string, unknown>) : {};
}

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse): Promise<void> {
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Method Not Allowed' }));
    return;
  }

  try {
    const body = await readJsonBody(req);
    const messages = Array.isArray(body.messages) && body.messages.length > 0
      ? (body.messages as ChatCompletionRequest['messages'])
      : [{ role: 'user' as const, content: String(body.prompt ?? '') }];
    const model = (body.model as ChatCompletionRequest['model']) ?? 'pak-llm-v3-ummah';
    const stream = Boolean(body.stream);
    const incognito = Boolean(body.incognito);
    const temperature = typeof body.temperature === 'number' ? body.temperature : undefined;

    const client = createPakLlmClient();
    if (!client.isConfigured()) {
      const lastUser = [...messages].reverse().find((m) => m.role === 'user')?.content ?? '';
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({
        model,
        incognito,
        fallback: true,
        choices: [{ index: 0, message: { role: 'assistant', content: `As-salamu alaykum! Pak-LLM AI (${model}) proxy is ready. Configure PAK_LLM_API_KEY for live inference. Prompt received: "${lastUser}".` } }],
      }));
      return;
    }

    if (stream) {
      const upstream = await client.streamChatCompletions({ model, messages, stream: true, temperature, incognito });
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      if (upstream.body) {
        const reader = upstream.body.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          res.write(Buffer.from(value));
        }
      }
      res.end();
      return;
    }

    const data = await client.chatCompletions({ model, messages, stream: false, temperature, incognito });
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(data));
  } catch (err) {
    const status = err instanceof PakLlmError ? err.status : 500;
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'Pak-LLM chat failed' }));
  }
}
