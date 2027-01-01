import type { IncomingMessage } from 'node:http';
import { readSessionFromRequest, getSbfOidcConfig } from '../auth/sbfOidc.js';

export const ADMIN_EMAILS = [
  'saad@git-pub.space',
  'saadfarrukh191@gmail.com',
] as const;

const ADMIN_SET = new Set<string>(ADMIN_EMAILS.map((e) => e.toLowerCase()));

export function isAdminEmail(email?: string | null): boolean {
  if (!email || typeof email !== 'string') return false;
  return ADMIN_SET.has(email.trim().toLowerCase());
}

export interface AdminAuthResult {
  authorized: boolean;
  email?: string;
  uid?: string;
  reason?: string;
}

export async function verifyAdminRequest(
  req: IncomingMessage & { headers: Record<string, string | string[] | undefined> }
): Promise<AdminAuthResult> {
  // 1. Primary: Signed HttpOnly SBF Account BFF session cookie
  const sbfSession = readSessionFromRequest(req, getSbfOidcConfig());
  if (sbfSession) {
    if (!isAdminEmail(sbfSession.email)) {
      return { authorized: false, reason: 'Forbidden: account is not on the Ummah Sync admin allowlist' };
    }
    return { authorized: true, email: sbfSession.email, uid: sbfSession.uid };
  }

  // 2. Strictly scoped local/CI E2E verification header (disabled in production)
  const allowDevHeader = process.env.NODE_ENV !== 'production' || process.env.ALLOW_E2E_ADMIN_HEADER === 'true';
  const devEmail = String(req.headers['x-admin-email'] || '').trim().toLowerCase();
  if (allowDevHeader && devEmail) {
    if (!isAdminEmail(devEmail)) {
      return { authorized: false, reason: 'Forbidden: account is not on the Ummah Sync admin allowlist' };
    }
    return { authorized: true, email: devEmail, uid: `admin:${devEmail}` };
  }

  return { authorized: false, reason: 'SBF Account authentication required for admin endpoints' };
}
