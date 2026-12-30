import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  verifyPakLlmSignature,
  dispatchPakLlmWebhookEvent,
  type PakLlmWebhookEvent,
} from '../../src/lib/pakllm/webhook.js';

// Disable automatic body parsing so we verify HMAC-SHA256 on the exact raw payload bytes
export const config = {
  api: {
    bodyParser: false,
  },
};

function readRawBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer | string) => {
      chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }

  try {
    const rawBody = await readRawBody(req);
    const signatureHeader = req.headers['x-pakllm-signature-256'];
    const secret = process.env.PAK_LLM_WEBHOOK_SECRET;

    if (!verifyPakLlmSignature(rawBody, signatureHeader, secret)) {
      sendJson(res, 401, { error: 'Invalid or missing x-pakllm-signature-256 signature' });
      return;
    }

    let event: PakLlmWebhookEvent;
    try {
      event = JSON.parse(rawBody) as PakLlmWebhookEvent;
    } catch {
      sendJson(res, 400, { error: 'Malformed JSON webhook payload' });
      return;
    }

    const result = await dispatchPakLlmWebhookEvent(event, rawBody);
    sendJson(res, 200, result);
  } catch (err) {
    console.error('[Pak-LLM Webhook] Processing error:', err);
    sendJson(res, 500, { error: 'Webhook processing failed' });
  }
}
