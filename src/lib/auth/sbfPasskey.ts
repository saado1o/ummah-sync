/**
 * Ummah Sync — SBF Passkey Server Verification & Webhook Security Library
 *
 * Issuer: https://auth.sbf-consultancy.net
 * Product ID (aud): ummah-sync
 * Product Name: Ummah Sync
 */

import crypto from 'node:crypto';

export const SBF_PASSKEY_ISSUER = 'https://auth.sbf-consultancy.net';
export const SBF_PASSKEY_PRODUCT_ID = 'ummah-sync';
export const SBF_PASSKEY_PRODUCT_NAME = 'Ummah Sync';
export const SBF_PASSKEY_SESSIONS_URL = `${SBF_PASSKEY_ISSUER}/api/passkey/sessions`;
export const SBF_PASSKEY_SDK_URL = `${SBF_PASSKEY_ISSUER}/sbf-passkey-sdk.js`;
export const STEPUP_COOKIE_NAME = 'ummah_sbf_stepup';
export const STEPUP_MAX_AGE_SECONDS = 600; // 10 minutes
export const WEBHOOK_WINDOW_SECONDS = 300; // 5-minute replay window

export type SbfPasskeyFeature =
  | 'member-login'
  | 'donation-and-zakat-ledger'
  | 'organization-verification'
  | 'community-admin'
  | 'messaging-encryption-key';

export type SbfPasskeyPurpose = 'login' | 'transaction' | 'admin_action' | 'step_up';

export const FEATURE_PURPOSE_MAP: Record<SbfPasskeyFeature, SbfPasskeyPurpose> = {
  'member-login': 'login',
  'donation-and-zakat-ledger': 'transaction',
  'organization-verification': 'admin_action',
  'community-admin': 'admin_action',
  'messaging-encryption-key': 'step_up',
};

export interface PasskeyVerifyResult {
  ok: boolean;
  status: number;
  error?: string;
  code?: string;
  claims?: {
    sub: string;
    email: string;
    displayName: string;
    aud: string;
    iss: string;
    feature: string;
    purpose: string;
    provider: string;
    aal: string;
    verifiedAt: number;
  };
}

/**
 * Decode unverified JWT payload ONLY to inspect audience mismatch before/after broker call.
 * NEVER trusts unverified JWTs for authentication!
 */
export function peekJwtPayload(token: string): Record<string, any> | null {
  try {
    const parts = String(token || '').split('.');
    if (parts.length !== 3) return null;
    const json = Buffer.from(parts[1], 'base64url').toString('utf8');
    return JSON.parse(json);
  } catch {
    return null;
  }
}

/**
 * Mandatory server-side verification against https://auth.sbf-consultancy.net/api/passkey/sessions
 * Enforces strict expectedProductId === "ummah-sync" audience binding.
 */
export async function verifySbfPasskeyAssertion(params: {
  token: string;
  expectedFeature: SbfPasskeyFeature;
  expectedPurpose: SbfPasskeyPurpose;
  provider?: string;
  fetchImpl?: typeof fetch;
}): Promise<PasskeyVerifyResult> {
  const { token, expectedFeature, expectedPurpose, provider = 'sbf-passkey', fetchImpl = fetch } = params;

  if (!token || typeof token !== 'string' || token.trim().length < 16) {
    return { ok: false, status: 400, code: 'missing_token', error: 'Missing or invalid passkey assertion token.' };
  }

  const expectedMappedPurpose = FEATURE_PURPOSE_MAP[expectedFeature];
  if (!expectedMappedPurpose || expectedMappedPurpose !== expectedPurpose) {
    return {
      ok: false,
      status: 400,
      code: 'invalid_feature_purpose',
      error: 'Unsupported Ummah Sync passkey feature or purpose.',
    };
  }

  // Fast fail if a JWT token explicitly carries a different SBF product audience
  const peeked = peekJwtPayload(token);
  if (peeked && peeked.aud && peeked.aud !== SBF_PASSKEY_PRODUCT_ID) {
    return {
      ok: false,
      status: 403,
      code: 'audience_mismatch',
      error: `Passkey token audience "${String(peeked.aud)}" is not valid for "${SBF_PASSKEY_PRODUCT_ID}".`,
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

  try {
    const response = await fetchImpl(SBF_PASSKEY_SESSIONS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://ummah-sync.space',
      },
      body: JSON.stringify({
        action: 'verify_token',
        token: token.trim(),
        expectedProductId: SBF_PASSKEY_PRODUCT_ID,
        expectedFeature,
        expectedPurpose,
      }),
      signal: controller.signal,
    });

    const data: any = await response.json().catch(() => ({}));

    if (!response.ok || data?.valid === false || data?.ok === false) {
      const msg = String(data?.error || data?.message || 'Passkey verification failed.');
      const isAudError = /aud|product/i.test(msg);
      return {
        ok: false,
        status: isAudError ? 403 : response.status === 403 ? 403 : 401,
        code: isAudError ? 'audience_mismatch' : 'verification_failed',
        error: msg,
      };
    }

    const claims = data?.claims || data?.payload || data?.user || data || {};
    const aud = String(claims.aud || claims.productId || data?.productId || '');
    if (aud !== SBF_PASSKEY_PRODUCT_ID) {
      return {
        ok: false,
        status: 403,
        code: 'audience_mismatch',
        error: `Verified passkey token audience "${aud || 'unknown'}" does not match "${SBF_PASSKEY_PRODUCT_ID}".`,
      };
    }

    const iss = String(claims.iss || SBF_PASSKEY_ISSUER).replace(/\/+$/, '');
    if (iss !== SBF_PASSKEY_ISSUER) {
      return {
        ok: false,
        status: 401,
        code: 'issuer_mismatch',
        error: 'Passkey token issuer is not trusted.',
      };
    }

    const verifiedFeature = String(claims.feature || expectedFeature);
    const verifiedPurpose = String(claims.purpose || expectedPurpose);
    if (verifiedFeature !== expectedFeature || verifiedPurpose !== expectedPurpose) {
      return {
        ok: false,
        status: 403,
        code: 'feature_mismatch',
        error: 'Passkey token does not match the requested feature or purpose.',
      };
    }

    const email = String(claims.email || `${claims.sub || 'member'}@git-pub.space`).trim().toLowerCase();
    const sub = String(claims.sub || claims.userId || email).trim();
    const displayName = String(claims.name || claims.displayName || email.split('@')[0] || 'Ummah Sync Member').trim();

    return {
      ok: true,
      status: 200,
      claims: {
        sub,
        email,
        displayName,
        aud: SBF_PASSKEY_PRODUCT_ID,
        iss: SBF_PASSKEY_ISSUER,
        feature: verifiedFeature,
        purpose: verifiedPurpose,
        provider: String(claims.provider || provider),
        aal: String(claims.aal || 'AAL3'),
        verifiedAt: Date.now(),
      },
    };
  } catch (err: any) {
    return {
      ok: false,
      status: 502,
      code: 'broker_unreachable',
      error: err?.name === 'AbortError'
        ? 'SBF Passkey verification timed out. Please try again.'
        : 'Unable to reach SBF Passkey verification service.',
    };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Parse and verify X-SBF-Signature: t=<unix>,v1=<hex>
 * Signature = HMAC-SHA256(secret, "${t}.${rawBody}"), timing-safe, 5-minute replay window.
 */
export function verifySbfPasskeyWebhookSignature(
  rawBody: string,
  signatureHeader: string | undefined | null,
  secret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000)
): { valid: boolean; reason?: string; timestamp?: number } {
  if (!secret || !secret.trim()) {
    return { valid: false, reason: 'missing_webhook_secret' };
  }
  if (!signatureHeader || typeof signatureHeader !== 'string') {
    return { valid: false, reason: 'missing_signature_header' };
  }

  const parts: Record<string, string> = {};
  for (const segment of signatureHeader.split(',')) {
    const idx = segment.indexOf('=');
    if (idx <= 0) continue;
    const k = segment.slice(0, idx).trim();
    const v = segment.slice(idx + 1).trim();
    if (k && v) parts[k] = v;
  }

  const tRaw = parts.t;
  const v1 = parts.v1;
  if (!tRaw || !v1 || !/^\d+$/.test(tRaw) || !/^[a-f0-9]{64}$/i.test(v1)) {
    return { valid: false, reason: 'malformed_signature_header' };
  }

  const timestamp = Number(tRaw);
  if (!Number.isFinite(timestamp) || Math.abs(nowSeconds - timestamp) > WEBHOOK_WINDOW_SECONDS) {
    return { valid: false, reason: 'signature_expired', timestamp };
  }

  const expectedHex = crypto
    .createHmac('sha256', secret.trim())
    .update(`${tRaw}.${rawBody}`)
    .digest('hex');

  const providedBuf = Buffer.from(v1.toLowerCase(), 'utf8');
  const expectedBuf = Buffer.from(expectedHex.toLowerCase(), 'utf8');

  if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return { valid: false, reason: 'signature_mismatch', timestamp };
  }

  return { valid: true, timestamp };
}
