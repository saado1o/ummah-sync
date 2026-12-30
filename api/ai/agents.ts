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

const ALLOWED_AGENTS = new Set([
  'call-center.turn',
  'kyc.session',
  'kyc.document',
  'kyc.interview',
  'interview.session',
  'interview.turn',
]);

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse): Promise<void> {
  applySecurityHeaders(res);
  if (!requirePost(req, res)) return;
  if (!enforceRateLimit(req, res, 'ai-agents', 20)) return;

  try {
    const raw = await readJsonBody(req, 5_000_000);
    for (const key of ['frontImageBase64', 'backImageBase64', 'frameBase64']) {
      if (raw[key] !== undefined && (typeof raw[key] !== 'string' || (raw[key] as string).length > 4_000_000)) {
        sendJson(res, 400, { error: `${key} payload missing or too large` });
        return;
      }
    }
    const agent = String(raw.agent ?? '');
    if (!ALLOWED_AGENTS.has(agent)) {
      sendJson(res, 400, { error: 'Unsupported agent action' });
      return;
    }
    const body = { ...raw } as Record<string, unknown>;
    for (const key of ['sessionId', 'userId', 'candidateName', 'roleTitle', 'transcript', 'responseText', 'answer']) {
      if (body[key] !== undefined) body[key] = boundedString(body[key], 4000, key === 'sessionId' || key === 'userId');
    }
    const client = createPakLlmClient();
    if (!client.isConfigured()) {
      sendJson(res, 200, { ok: true, agent, fallback: true });
      return;
    }

    let result: unknown;
    switch (agent) {
      case 'call-center.turn': result = await client.callCenterTurn(body as never); break;
      case 'kyc.session': result = await client.kycSession(body as never); break;
      case 'kyc.document': result = await client.kycDocument(body as never); break;
      case 'kyc.interview': result = await client.kycInterview(body as never); break;
      case 'interview.session': result = await client.interviewSession(body as never); break;
      case 'interview.turn': result = await client.interviewTurn(body as never); break;
    }
    sendJson(res, 200, result);
  } catch (err) {
    handleRouteError(res, 'Pak-LLM Enterprise Agent', err);
  }
}
