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

const ALLOWED_ACTIONS = new Set(['transcribe', 'synthesize', 'turn']);

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse): Promise<void> {
  applySecurityHeaders(res);
  if (!requirePost(req, res)) return;
  if (!enforceRateLimit(req, res, 'ai-voice', 20)) return;

  try {
    const body = await readJsonBody(req, 8_500_000);
    const action = String(body.action ?? 'turn');
    if (!ALLOWED_ACTIONS.has(action)) {
      sendJson(res, 400, { error: 'Invalid voice action' });
      return;
    }
    if (body.text !== undefined) body.text = boundedString(body.text, 5000);
    if (body.language !== undefined) body.language = boundedString(body.language, 16) || 'ur';
    if (body.audioBase64 !== undefined) {
      if (typeof body.audioBase64 !== 'string' || body.audioBase64.length > 8_000_000) {
        sendJson(res, 400, { error: 'audio payload missing or too large' });
        return;
      }
    }
    const client = createPakLlmClient();

    if (!client.isConfigured()) {
      sendJson(res, 200, {
        ok: true,
        action,
        fallback: true,
        language: body.language ?? 'ur',
        transcript: body.text ?? 'As-salamu alaykum (Pak-LLM Voice AI ready)',
      });
      return;
    }

    let result: unknown;
    if (action === 'transcribe') result = await client.transcribeVoice(body);
    else if (action === 'synthesize') result = await client.synthesizeVoice({ text: String(body.text ?? ''), ...body } as never);
    else result = await client.voiceTurn(body);
    sendJson(res, 200, result);
  } catch (err) {
    handleRouteError(res, 'Pak-LLM Voice AI', err);
  }
}
