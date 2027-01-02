import crypto from 'crypto';

export const config = {
  api: {
    bodyParser: false,
  },
};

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

  const secret = (process.env.SWICH_WEBHOOK_SECRET || '').trim();
  if (!secret) {
    return res.status(503).json({ error: 'Swich webhook secret not configured yet.' });
  }

  const rawBody = await readRawBody(req);
  const sigHeader = String(req.headers['x-swich-signature'] || req.headers['x-swich-signature-256'] || '').trim();
  const providedHex = sigHeader.replace(/^sha256=/i, '');

  if (!providedHex) {
    return res.status(401).json({ error: 'Missing Swich webhook signature.' });
  }

  const expectedHex = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(providedHex, 'utf8');
  const b = Buffer.from(expectedHex, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ error: 'Invalid Swich webhook signature.' });
  }

  try {
    const event = JSON.parse(rawBody || '{}');
    return res.status(200).json({
      received: true,
      gateway: 'Swich',
      eventType: event.event || event.status || 'payment.update',
      orderRef: event.orderRef || event.customerTransactionId || null,
    });
  } catch {
    return res.status(400).json({ error: 'Malformed webhook JSON.' });
  }
}
