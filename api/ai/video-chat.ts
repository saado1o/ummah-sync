import type { IncomingMessage, ServerResponse } from 'node:http';
import { createPakLlmClient } from '../../src/lib/pakllm/client.js';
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
  if (!enforceRateLimit(req, res, 'ai-video-chat', 20)) return;

  try {
    const raw = await readJsonBody(req);
    // Video chat payloads can carry frames; keep base64 inputs bounded.
    for (const key of ['frameBase64', 'imageBase64', 'avatarImageBase64']) {
      if (raw[key] !== undefined && (typeof raw[key] !== 'string' || (raw[key] as string).length > 4_000_000)) {
        sendJson(res, 400, { error: `${key} payload missing or too large` });
        return;
      }
    }
    const body = { ...raw } as Record<string, unknown>;
    if (body.model !== undefined) body.model = validateModel(body.model, true);
    if (body.messages !== undefined) body.messages = validateChatMessages(body.messages, body.prompt);

    const client = createPakLlmClient({
      apiKey: process.env.PAK_LLM_ZARA_API_KEY || process.env.PAK_LLM_API_KEY,
    });
    if (!client.isConfigured()) {
      sendJson(res, 200, { ok: true, fallback: true, model: 'pak-llm-v3-ummah', status: 'video-avatar-ready' });
      return;
    }
    const result = await client.videoChat(body as never);
    sendJson(res, 200, result);
  } catch (err) {
    handleRouteError(res, 'Pak-LLM Video AI', err);
  }
}
