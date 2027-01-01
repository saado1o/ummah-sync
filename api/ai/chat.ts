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

export const config = { maxDuration: 60 };

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse): Promise<void> {
  applySecurityHeaders(res);
  if (!requirePost(req, res)) return;
  if (!enforceRateLimit(req, res, 'ai-chat', 30)) return;

  try {
    const body = await readJsonBody(req);
    const inputText = typeof body.input === 'string' ? body.input : undefined;
    const messages = validateChatMessages(body.messages, body.prompt ?? inputText) as ChatCompletionRequest['messages'];
    // Keep responses fluent, professional and consistently formatted in Markdown.
    if (Array.isArray(messages) && !messages.some((m) => m.role === 'system')) {
      messages.unshift({
        role: 'system',
        content:
          'You are Pak-LLM AI, the sovereign assistant in Ummah Sync by SBF Consultancy (Pvt.) Ltd. Reply in the language of the user with clear, fluent, professional English (or Urdu when the user writes in Urdu). Format answers cleanly in Markdown: concise headings, short paragraphs, bullet points where helpful, bold only key terms, and compact code blocks when needed. Be accurate, respectful, and practical; avoid filler and repetition.',
      });
    }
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

    const client = createPakLlmClient({ timeoutMs: 18_000, maxRetries: 1 });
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
      // Pak-LLM upstream streaming currently returns upstream provider errors; its
      // standard completion endpoint is reliable, so fetch that and relay tokens
      // to the browser in our SSE token format.
      const data = await client.chatCompletions({ model, messages, input: inputText, guidelines, stream: false, temperature, incognito });
      const content = String(data?.choices?.[0]?.message?.content || '').trim();
      if (!content) throw new Error('Pak-LLM returned an empty response');
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      const tokens = content.match(/\S+\s*/g) || [content];
      for (const token of tokens) {
        res.write(`data: ${JSON.stringify({ token, model, incognito })}\n\n`);
      }
      res.write(`data: ${JSON.stringify({ done: true, model, incognito })}\n\n`);
      res.end();
      return;
    }

    const data = await client.chatCompletions({ model, messages, input: inputText, guidelines, stream: false, temperature, incognito });
    sendJson(res, 200, data);
  } catch (err) {
    handleRouteError(res, 'Pak-LLM chat', err);
  }
}
