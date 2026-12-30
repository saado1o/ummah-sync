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
    const messages = validateChatMessages(body.messages, body.prompt) as ChatCompletionRequest['messages'];
    const model = (validateModel(body.model) as ChatCompletionRequest['model']) ?? 'pak-llm-v3-ummah';
    const stream = body.stream === true;
    const incognito = body.incognito === true;
    const temperature = typeof body.temperature === 'number' && body.temperature >= 0 && body.temperature <= 2
      ? body.temperature
      : undefined;

    const client = createPakLlmClient();
    if (!client.isConfigured()) {
      const lastUser = [...messages].reverse().find((m) => m.role === 'user')?.content ?? '';
      sendJson(res, 200, {
        model,
        incognito,
        fallback: true,
        choices: [{ index: 0, message: { role: 'assistant', content: `As-salamu alaykum! Pak-LLM AI (${model}) proxy is ready. Configure PAK_LLM_API_KEY for live inference. Prompt received: "${lastUser.slice(0, 200)}".` } }],
      });
      return;
    }

    if (stream) {
      const upstream = await client.streamChatCompletions({ model, messages, stream: true, temperature, incognito });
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

    const data = await client.chatCompletions({ model, messages, stream: false, temperature, incognito });
    sendJson(res, 200, data);
  } catch (err) {
    handleRouteError(res, 'Pak-LLM chat', err);
  }
}
