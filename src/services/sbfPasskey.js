/**
 * Frontend SBF Passkey SDK Loader & Client for Ummah Sync
 *
 * Issuer: https://auth.sbf-consultancy.net
 * Product ID (aud): ummah-sync
 * Hosted SDK: https://auth.sbf-consultancy.net/sbf-passkey-sdk.js
 */

export const SBF_PASSKEY_ISSUER = 'https://auth.sbf-consultancy.net';
export const SBF_PASSKEY_PRODUCT_ID = 'ummah-sync';
export const SBF_PASSKEY_PRODUCT_NAME = 'Ummah Sync';
export const SBF_PASSKEY_SDK_URL = `${SBF_PASSKEY_ISSUER}/sbf-passkey-sdk.js`;

let sdkLoadPromise = null;

export function loadSbfPasskeySdk() {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (window.SBFPasskey) return Promise.resolve(window.SBFPasskey);
  if (sdkLoadPromise) return sdkLoadPromise;

  sdkLoadPromise = new Promise((resolve) => {
    let settled = false;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(val);
    };
    const timer = setTimeout(() => finish(window.SBFPasskey || null), 2500);

    const existing = document.querySelector(`script[src="${SBF_PASSKEY_SDK_URL}"]`);
    if (existing) {
      existing.addEventListener('load', () => finish(window.SBFPasskey || null), { once: true });
      existing.addEventListener('error', () => finish(null), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = SBF_PASSKEY_SDK_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => finish(window.SBFPasskey || null);
    script.onerror = () => finish(null);
    document.head.appendChild(script);
  });

  return sdkLoadPromise;
}

export function generateLocalApprovalCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 8; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  for (let i = 0; i < 8; i += 1) {
    out += chars[bytes[i] % chars.length];
  }
  return `SBF-${out.slice(0, 4)}-${out.slice(4, 8)}`;
}

export async function createPasskeySession({ feature, purpose, provider = 'sbf-passkey' }) {
  try {
    const res = await fetch('/api/auth/passkey/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        productId: SBF_PASSKEY_PRODUCT_ID,
        productName: SBF_PASSKEY_PRODUCT_NAME,
        feature,
        purpose,
        provider,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      return {
        sessionId: data.sessionId || `pk_${Date.now()}`,
        approvalCode: data.approvalCode || generateLocalApprovalCode(),
        status: data.status || 'pending',
        assertionToken: data.assertionToken || null,
      };
    }
  } catch {
    // Graceful fallback when running against static preview without serverless broker
  }

  return {
    sessionId: `pk_${Date.now()}`,
    approvalCode: generateLocalApprovalCode(),
    status: 'pending',
    assertionToken: null,
  };
}

export async function pollPasskeySession(sessionId) {
  try {
    const res = await fetch(`/api/auth/passkey/session?sessionId=${encodeURIComponent(sessionId)}`, {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function verifyPasskeyAssertionOnServer({
  token,
  feature,
  purpose,
  provider = 'sbf-passkey',
  remember = true,
}) {
  const res = await fetch('/api/auth/passkey/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({
      token,
      expectedProductId: SBF_PASSKEY_PRODUCT_ID,
      expectedFeature: feature,
      expectedPurpose: purpose,
      provider,
      remember,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.verified) {
    const err = new Error(data.error || 'Passkey verification failed.');
    err.status = res.status;
    err.code = data.code || 'verification_failed';
    throw err;
  }
  return data;
}
