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

const ALLOWED_ACTIONS = new Set(['transcribe', 'synthesize', 'turn', 'models']);

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse): Promise<void> {
  applySecurityHeaders(res);
  if (!enforceRateLimit(req, res, 'ai-voice', 20)) return;
  const client = createPakLlmClient({
    apiKey: process.env.PAK_LLM_ZARA_API_KEY || process.env.PAK_LLM_API_KEY,
  });

  try {
    // GET /api/ai/voice -> Pak-LLM Voice of Awam (34 Languages) models catalog
    if (req.method === 'GET') {
      if (!client.isConfigured()) {
        sendJson(res, 200, {
          object: 'list',
          service: 'Pak-LLM Voice of Awam (34 Languages)',
          fallback: true,
          data: [
            { id: 'voice-of-awam-ur-pk', language: 'ur-PK', capabilities: ['transcribe', 'synthesize', 'turn'] },
            { id: 'voice-of-awam-en-pk', language: 'en-PK', capabilities: ['transcribe', 'synthesize', 'turn'] },
            { id: 'voice-of-awam-pa-pk', language: 'pa-PK', capabilities: ['transcribe', 'synthesize', 'turn'] },
            { id: 'voice-of-awam-sd-pk', language: 'sd-PK', capabilities: ['transcribe', 'synthesize', 'turn'] },
            { id: 'voice-of-awam-ps-pk', language: 'ps-PK', capabilities: ['transcribe', 'synthesize', 'turn'] },
          ],
        });
        return;
      }
      const models = await client.listVoiceModels();
      sendJson(res, 200, models);
      return;
    }

    if (!requirePost(req, res)) return;

    const body = await readJsonBody(req, 8_500_000);
    const action = String(body.action ?? 'turn');
    if (!ALLOWED_ACTIONS.has(action)) {
      sendJson(res, 400, { error: 'Invalid voice action' });
      return;
    }
    if (body.text !== undefined) body.text = boundedString(body.text, 5000);
    if (body.language !== undefined) body.language = boundedString(body.language, 16) || 'ur-PK';
    if (body.format !== undefined) body.format = boundedString(body.format, 16) || 'text';
    if (body.audio !== undefined) body.audio = boundedString(body.audio, 2048);
    if (body.audioBase64 !== undefined) {
      if (typeof body.audioBase64 !== 'string' || body.audioBase64.length > 8_000_000) {
        sendJson(res, 400, { error: 'audio payload missing or too large' });
        return;
      }
    }

    if (!client.isConfigured()) {
      sendJson(res, 200, {
        ok: true,
        action,
        fallback: true,
        language: body.language ?? 'ur-PK',
        format: body.format ?? 'text',
        transcript: body.text ?? 'As-salamu alaykum (Pak-LLM Voice of Awam 34-Language AI ready)',
      });
      return;
    }

    let result: unknown;
    if (action === 'models') result = await client.listVoiceModels();
    else if (action === 'transcribe') {
      result = await client.transcribeVoice({
        ...body,
        audio_base64: body.audio_base64 ?? body.audioBase64,
      } as never);
    } else if (action === 'synthesize') {
      result = await client.synthesizeVoice({ text: String(body.text ?? ''), ...body } as never);
    } else {
      result = await client.voiceTurn({
        ...body,
        query: body.query ?? body.text,
        audio_base64: body.audio_base64 ?? body.audioBase64,
        persona: body.persona || 'zara-urdu',
      } as never);
    }
    sendJson(res, 200, result);
  } catch (err) {
    handleRouteError(res, 'Pak-LLM Voice AI', err);
  }
}
