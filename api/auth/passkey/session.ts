import crypto from 'node:crypto';
import {
  SBF_PASSKEY_PRODUCT_ID,
  SBF_PASSKEY_PRODUCT_NAME,
  SBF_PASSKEY_SESSIONS_URL,
  FEATURE_PURPOSE_MAP,
  type SbfPasskeyFeature,
} from '../../../src/lib/auth/sbfPasskey.js';

function formatApprovalCode(): string {
  const raw = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `SBF-${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method === 'GET') {
    const sessionId = String(req.query?.sessionId || '').trim();
    if (!sessionId) {
      return res.status(400).json({ error: 'Missing sessionId.' });
    }
    try {
      const upstream = await fetch(
        `${SBF_PASSKEY_SESSIONS_URL}?sessionId=${encodeURIComponent(sessionId)}`,
        {
          method: 'GET',
          headers: { Origin: 'https://ummah-sync.space' },
        }
      );
      const data = await upstream.json().catch(() => ({}));
      return res.status(upstream.status).json(data);
    } catch {
      return res.status(502).json({ error: 'Could not poll SBF Passkey session status.' });
    }
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const feature = String(body.feature || 'member-login') as SbfPasskeyFeature;
    const purpose = FEATURE_PURPOSE_MAP[feature];
    const provider = String(body.provider || 'sbf-passkey');

    if (!purpose) {
      return res.status(400).json({ error: 'Unsupported passkey feature.' });
    }

    try {
      const upstream = await fetch(SBF_PASSKEY_SESSIONS_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://ummah-sync.space',
        },
        body: JSON.stringify({
          action: 'create_session',
          productId: SBF_PASSKEY_PRODUCT_ID,
          productName: SBF_PASSKEY_PRODUCT_NAME,
          feature,
          purpose,
          provider,
        }),
      });
      const data: any = await upstream.json().catch(() => ({}));
      if (upstream.ok && (data.sessionId || data.id || data.approvalCode)) {
        return res.status(200).json({
          sessionId: data.sessionId || data.id,
          approvalCode: data.approvalCode || data.code || formatApprovalCode(),
          productId: SBF_PASSKEY_PRODUCT_ID,
          productName: SBF_PASSKEY_PRODUCT_NAME,
          feature,
          purpose,
          provider,
          status: data.status || 'pending',
          expiresInSeconds: data.expiresInSeconds || 300,
        });
      }
    } catch {
      // Fall through to local display code if broker create_session is momentarily offline
    }

    return res.status(200).json({
      sessionId: `pk_${crypto.randomBytes(12).toString('hex')}`,
      approvalCode: formatApprovalCode(),
      productId: SBF_PASSKEY_PRODUCT_ID,
      productName: SBF_PASSKEY_PRODUCT_NAME,
      feature,
      purpose,
      provider,
      status: 'pending',
      expiresInSeconds: 300,
    });
  } catch {
    return res.status(400).json({ error: 'Invalid passkey session request.' });
  }
}
