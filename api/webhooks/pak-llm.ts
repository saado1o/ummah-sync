import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  verifyPakLlmSignature,
  dispatchPakLlmWebhookEvent,
  type PakLlmWebhookEvent,
} from '../../src/lib/pakllm/webhook.js';
import { applySecurityHeaders, sendJson, enforceRateLimit, handleRouteError } from '../_lib/security.js';

const MAX_WEBHOOK_BYTES = 1_048_576;

// Disable automatic body parsing so we verify HMAC-SHA256 on the exact raw payload bytes
export const config = {
  api: {
    bodyParser: false,
  },
};

function readRawBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer | string) => {
      const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
      total += buf.length;
      if (total > MAX_WEBHOOK_BYTES) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(buf);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  applySecurityHeaders(res);
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }
  if (!enforceRateLimit(req, res, 'webhook-pak-llm', 300)) return;

  try {
    let rawBody: string;
    try {
      rawBody = await readRawBody(req);
    } catch (err) {
      if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
        sendJson(res, 413, { error: 'Webhook payload too large' });
        return;
      }
      throw err;
    }
    const signatureHeader = req.headers['x-pakllm-signature-256'];
    const timestampHeader = req.headers['x-pakllm-timestamp'];
    const secret = process.env.PAK_LLM_WEBHOOK_SECRET;

    if (!verifyPakLlmSignature(rawBody, signatureHeader, secret, timestampHeader)) {
      sendJson(res, 401, { error: 'Invalid or missing x-pakllm-signature-256 signature' });
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawBody);
    } catch {
      sendJson(res, 400, { error: 'Malformed JSON webhook payload' });
      return;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      sendJson(res, 400, { error: 'Webhook payload must be a JSON object' });
      return;
    }

    const result = await dispatchPakLlmWebhookEvent(parsed as PakLlmWebhookEvent, rawBody);
    sendJson(res, 200, result);
  } catch (err) {
    if (res.writableEnded) return;
    // Do not leak internals from the webhook processing path.
    console.error('[Pak-LLM Webhook] processing error');
    if (err instanceof Error && err.name === 'RequestError') {
      handleRouteError(res, 'Pak-LLM webhook', err);
      return;
    }
    sendJson(res, 500, { error: 'Webhook processing failed' });
  }
}
