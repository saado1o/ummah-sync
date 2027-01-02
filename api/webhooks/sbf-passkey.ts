import {
  verifySbfPasskeyWebhookSignature,
  SBF_PASSKEY_PRODUCT_ID,
} from '../../src/lib/auth/sbfPasskey.js';

export const config = {
  api: {
    bodyParser: false,
  },
};

const processedEventIds = new Set<string>();

async function readRawBody(req: any): Promise<string> {
  if (typeof req.body === 'string') return req.body;
  if (Buffer.isBuffer(req.body)) return req.body.toString('utf8');
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const secret = (process.env.SBF_PASSKEY_WEBHOOK_SECRET || '').trim();
  if (!secret) {
    return res.status(503).json({ error: 'SBF Passkey webhook secret not configured.' });
  }

  const rawBody = await readRawBody(req);
  const sigHeader = String(req.headers['x-sbf-signature'] || req.headers['X-SBF-Signature'] || '').trim();

  const check = verifySbfPasskeyWebhookSignature(rawBody, sigHeader, secret);
  if (!check.valid) {
    return res.status(401).json({
      received: false,
      error: 'Invalid or expired X-SBF-Signature.',
      reason: check.reason,
    });
  }

  try {
    const payload = JSON.parse(rawBody || '{}');
    const eventId = String(payload.id || payload.eventId || `${check.timestamp}:${payload.event || 'unknown'}`);
    const duplicate = processedEventIds.has(eventId);
    if (!duplicate) {
      processedEventIds.add(eventId);
      if (processedEventIds.size > 1000) {
        const first = processedEventIds.values().next().value;
        if (first) processedEventIds.delete(first);
      }
    }

    return res.status(200).json({
      received: true,
      duplicate,
      productId: SBF_PASSKEY_PRODUCT_ID,
      event: payload.event || payload.type || 'passkey.event',
      eventId,
      verifiedTimestamp: check.timestamp,
    });
  } catch {
    return res.status(400).json({ received: false, error: 'Malformed webhook JSON payload.' });
  }
}
