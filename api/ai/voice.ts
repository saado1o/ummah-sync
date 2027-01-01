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
    if (body.query !== undefined) body.query = boundedString(body.query, 5000);
    if (body.transcript !== undefined) body.transcript = boundedString(body.transcript, 5000);
    if (body.language !== undefined) body.language = boundedString(body.language, 16) || 'ur-PK';
    if (body.format !== undefined) body.format = boundedString(body.format, 16) || 'text';
    if (body.persona !== undefined) body.persona = boundedString(body.persona, 64) || 'sophia-en';
    if (body.voice !== undefined) body.voice = boundedString(body.voice, 64) || 'sophia-en';
    if (body.speed !== undefined) {
      const speed = Number(body.speed);
      body.speed = Number.isFinite(speed) ? Math.min(1.5, Math.max(0.5, speed)) : 0.98;
    }
    if (body.audio !== undefined) body.audio = boundedString(body.audio, 2048);
    if (body.audioBase64 !== undefined) {
      if (typeof body.audioBase64 !== 'string' || body.audioBase64.length > 8_000_000) {
        sendJson(res, 400, { error: 'audio payload missing or too large' });
        return;
      }
    }
    if (body.audio_base64 !== undefined) {
      if (typeof body.audio_base64 !== 'string' || body.audio_base64.length > 8_000_000) {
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
        transcript: body.transcript ?? body.text ?? 'As-salamu alaykum (Pak-LLM Voice of Awam 34-Language AI ready)',
        audio_base64: body.audioBase64,
      });
      return;
    }

    const audioBase64 = body.audio_base64 ?? body.audioBase64;
    const transcriptHint = String(body.transcript ?? body.query ?? body.text ?? '').trim();
    const extractTranscript = (value: unknown): string => {
      if (!value || typeof value !== 'object') return '';
      const rec = value as Record<string, unknown>;
      for (const key of ['transcript', 'text', 'result']) {
        if (typeof rec[key] === 'string' && rec[key].trim()) return rec[key].trim();
      }
      return '';
    };
    const hasAudio = (value: unknown): boolean => {
      if (!value || typeof value !== 'object') return false;
      const rec = value as Record<string, unknown>;
      return ['audio_base64', 'audioBase64', 'audio'].some((key) => typeof rec[key] === 'string' && rec[key].length > 0);
    };
    const transcribe = async (): Promise<Record<string, unknown>> => {
      let lastResult: Record<string, unknown> = {};
      const audioPayload = audioBase64 ? { ...body, audio_base64: audioBase64 } : body;
      for (const run of [
        () => client.transcribeVoice(audioPayload as never),
        () => client.transcribeVoiceLegacy(audioPayload as never),
      ]) {
        try {
          const candidate = (await run()) as Record<string, unknown>;
          lastResult = candidate && typeof candidate === 'object' ? candidate : {};
          const transcript = extractTranscript(lastResult);
          if (transcript) return { ...lastResult, transcript, text: transcript, success: true };
        } catch {
          // try next upstream route
        }
      }
      if (transcriptHint) {
        return { transcript: transcriptHint, text: transcriptHint, success: true, source: 'client-hint' };
      }
      return {
        ...lastResult,
        transcript: '',
        text: '',
        success: false,
        error: String(lastResult.error || 'Speech could not be recognized. Please try again or speak clearly.'),
      };
    };

    if (action === 'models') {
      sendJson(res, 200, await client.listVoiceModels());
      return;
    }
    if (action === 'transcribe') {
      sendJson(res, 200, await transcribe());
      return;
    }
    if (action === 'synthesize') {
      const text = String(body.text ?? '').trim();
      if (!text) {
        sendJson(res, 400, { error: 'Text is required for speech synthesis.' });
        return;
      }
      const requestedLanguage = String(body.language ?? 'en-GB');
      const englishVoice = !requestedLanguage.toLowerCase().startsWith('ur');
      const defaultPersona = englishVoice ? 'sophia-en' : 'zara-urdu';
      const synthPayload = {
        ...body,
        text,
        language: requestedLanguage,
        format: body.format ?? 'mp3',
        persona: body.persona || defaultPersona,
        voice: body.voice || body.persona || defaultPersona,
      };
      try {
        const synthesized = (await client.synthesizeVoice(synthPayload as never)) as Record<string, unknown>;
        if (hasAudio(synthesized)) {
          sendJson(res, 200, synthesized);
          return;
        }
      } catch {
        // fall back to Zara voice turn below
      }
      const turned = (await client.voiceTurn({
        query: text,
        language: requestedLanguage,
        persona: body.persona || defaultPersona,
        model: 'pak-llm-v2-azaadi',
      } as never)) as Record<string, unknown>;
      sendJson(res, 200, {
        ...turned,
        audio_base64: turned.audio_base64 ?? turned.audioBase64,
        text: turned.response_text ?? turned.text ?? text,
        format: turned.format || 'audio/mpeg',
        fallback_turn: true,
      });
      return;
    }

    let query = String(body.query ?? body.text ?? body.transcript ?? '').trim();
    if (!query && audioBase64) {
      const transcribed = await transcribe();
      query = extractTranscript(transcribed);
    }
    if (!query) query = 'Assalamu alaikum';
    const result = await client.voiceTurn({
      ...body,
      query,
      audio_base64: audioBase64,
      persona: body.persona || 'zara-urdu',
      model: 'pak-llm-v2-azaadi',
    } as never);
    sendJson(res, 200, result);
  } catch (err) {
    handleRouteError(res, 'Pak-LLM Voice AI', err);
  }
}
