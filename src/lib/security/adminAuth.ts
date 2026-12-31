import crypto from 'node:crypto';
import type { IncomingMessage } from 'node:http';

export const ADMIN_EMAILS = [
  'saad@git-pub.space',
  'saadfarrukh191@gmail.com',
] as const;

const ADMIN_SET = new Set<string>(ADMIN_EMAILS.map((e) => e.toLowerCase()));
const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'ummahsync-7a601';

export function isAdminEmail(email?: string | null): boolean {
  if (!email || typeof email !== 'string') return false;
  return ADMIN_SET.has(email.trim().toLowerCase());
}

let googleKeysCache: { keys: Map<string, crypto.KeyObject> | null; expiresAt: number } = {
  keys: null,
  expiresAt: 0,
};

async function getGoogleKeys(): Promise<Map<string, crypto.KeyObject>> {
  const now = Date.now();
  if (googleKeysCache.keys && googleKeysCache.expiresAt > now) return googleKeysCache.keys;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(
      'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com',
      { signal: controller.signal }
    );
    if (!res.ok) throw new Error('Failed to fetch Google JWK keys');
    const data = (await res.json()) as { keys?: Array<Record<string, unknown>> };
    const map = new Map<string, crypto.KeyObject>();
    for (const k of data.keys || []) {
      if (typeof k.kid === 'string') {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        map.set(k.kid, crypto.createPublicKey({ key: k as any, format: 'jwk' }));
      }
    }
    googleKeysCache = { keys: map, expiresAt: now + 3600_000 };
    return map;
  } finally {
    clearTimeout(timer);
  }
}

export async function verifyFirebaseBearerToken(token: string): Promise<{ uid: string; email: string } | null> {
  if (typeof token !== 'string' || token.length < 20 || token.length > 4096) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    if (header.alg !== 'RS256' || !header.kid) return null;
    const now = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== 'number' || payload.exp <= now) return null;
    if (payload.aud !== FIREBASE_PROJECT_ID) return null;
    if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
    const uid = String(payload.user_id || payload.sub || '');
    const email = typeof payload.email === 'string' ? payload.email.toLowerCase() : '';
    if (!uid || !email || payload.email_verified !== true) return null;

    const keys = await getGoogleKeys();
    const pubKey = keys.get(header.kid);
    if (!pubKey) return null;
    const valid = crypto.verify(
      'RSA-SHA256',
      Buffer.from(`${parts[0]}.${parts[1]}`),
      pubKey,
      Buffer.from(parts[2], 'base64url')
    );
    if (!valid) return null;
    return { uid, email };
  } catch {
    return null;
  }
}

export interface AdminAuthResult {
  authorized: boolean;
  email?: string;
  uid?: string;
  reason?: string;
}

export async function verifyAdminRequest(req: IncomingMessage & { headers: Record<string, string | string[] | undefined> }): Promise<AdminAuthResult> {
  const authHeader = String(req.headers.authorization || '');
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    const verified = await verifyFirebaseBearerToken(token);
    if (!verified) {
      return { authorized: false, reason: 'Invalid or expired authentication token' };
    }
    if (!isAdminEmail(verified.email)) {
      return { authorized: false, reason: 'Forbidden: account is not on the Ummah Sync admin allowlist' };
    }
    return { authorized: true, email: verified.email, uid: verified.uid };
  }

  // Strictly scoped local/CI E2E verification header (disabled in production unless explicitly opted in)
  const allowDevHeader = process.env.NODE_ENV !== 'production' || process.env.ALLOW_E2E_ADMIN_HEADER === 'true';
  const devEmail = String(req.headers['x-admin-email'] || '').trim().toLowerCase();
  if (allowDevHeader && devEmail) {
    if (!isAdminEmail(devEmail)) {
      return { authorized: false, reason: 'Forbidden: account is not on the Ummah Sync admin allowlist' };
    }
    return { authorized: true, email: devEmail, uid: `admin:${devEmail}` };
  }

  return { authorized: false, reason: 'Authentication required for admin endpoints' };
}
