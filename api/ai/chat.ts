import type { IncomingMessage, ServerResponse } from 'node:http';
import { createPakLlmClient, type ChatCompletionRequest } from '../../src/lib/pakllm/client.js';
import {
  applySecurityHeaders,
  sendJson,
  enforceRateLimit,
  readJsonBody,
  requirePost,
  validateChatMessages,
  validateModel,
  handleRouteError,
} from '../_lib/security.js';

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse): Promise<void> {
  applySecurityHeaders(res);
  if (!requirePost(req, res)) return;
  if (!enforceRateLimit(req, res, 'ai-chat', 30)) return;

  try {
    const body = await readJsonBody(req);
    const inputText = typeof body.input === 'string' ? body.input : undefined;
    const messages = validateChatMessages(body.messages, body.prompt ?? inputText) as ChatCompletionRequest['messages'];
    const model = (validateModel(body.model) as ChatCompletionRequest['model']) ?? 'pak-llm-v3-ummah';
    const stream = body.stream === true;
    const incognito = body.incognito === true;
    const guidelines =
      body.guidelines && typeof body.guidelines === 'object' && !Array.isArray(body.guidelines)
        ? {
            tone: typeof (body.guidelines as Record<string, unknown>).tone === 'string'
              ? String((body.guidelines as Record<string, unknown>).tone).slice(0, 64)
              : 'formal',
            style: typeof (body.guidelines as Record<string, unknown>).style === 'string'
              ? String((body.guidelines as Record<string, unknown>).style).slice(0, 64)
              : 'professional',
          }
        : { tone: 'formal', style: 'professional' };
    const temperature = typeof body.temperature === 'number' && body.temperature >= 0 && body.temperature <= 2
      ? body.temperature
      : undefined;

    const client = createPakLlmClient();
    if (!client.isConfigured()) {
      const lastUser = [...messages].reverse().find((m) => m.role === 'user')?.content ?? '';
      sendJson(res, 200, {
        model,
        incognito,
        guidelines,
        fallback: true,
        choices: [{ index: 0, message: { role: 'assistant', content: `As-salamu alaykum! Pak-LLM AI (${model}) proxy is ready. Configure PAK_LLM_API_KEY for live inference. Prompt received: "${lastUser.slice(0, 200)}".` } }],
      });
      return;
    }

    if (stream) {
      const upstream = await client.streamChatCompletions({ model, messages, input: inputText, guidelines, stream: true, temperature, incognito });
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('X-Accel-Buffering', 'no');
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

    const data = await client.chatCompletions({ model, messages, input: inputText, guidelines, stream: false, temperature, incognito });
    sendJson(res, 200, data);
  } catch (err) {
    handleRouteError(res, 'Pak-LLM chat', err);
  }
}
