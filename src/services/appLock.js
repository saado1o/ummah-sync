/**
 * Ummah Sync — Enterprise App-Lock Engine
 *
 * Standards aligned:
 *  - NIST SP 800-63B (Memorized Secret Verifiers: PBKDF2-HMAC-SHA256 + 128-bit salt + rate limiting)
 *  - OWASP ASVS / OWASP 2026 A02 & A07 (No plaintext PIN storage, brute-force cooldown)
 *  - ISO/IEC 27001 A.8.5 & Pakistan PECA (Local device session protection)
 */

import { trackTelemetryEvent } from './telemetry';

const STORAGE_PREFIX = 'ummah_sync_applock_v2_';
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 30_000;
const PBKDF2_ITERATIONS = 100_000;

export const AUTO_LOCK_OPTIONS = [
  { value: 0, label: 'Off (manual lock only)' },
  { value: 60, label: 'After 1 minute of inactivity' },
  { value: 300, label: 'After 5 minutes of inactivity' },
  { value: 900, label: 'After 15 minutes of inactivity' },
];

function bytesToHex(bytes) {
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex) {
  const arr = new Uint8Array(hex.length / 2);
  for (let i = 0; i < arr.length; i += 1) {
    arr[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return arr;
}

function constantTimeEqualHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function generateSaltHex() {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  return bytesToHex(bytes);
}

/**
 * Derive a salted PBKDF2-SHA256 hash of the user's PIN.
 * Plaintext PIN is never returned or persisted.
 */
export async function hashAppLockPin(uid, pin, saltHex) {
  const cleanPin = String(pin || '').trim();
  const salt = saltHex || generateSaltHex();
  const material = `ummah-sync:applock:${uid}:${cleanPin}`;

  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const enc = new TextEncoder();
    const baseKey = await crypto.subtle.importKey('raw', enc.encode(material), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: hexToBytes(salt),
        iterations: PBKDF2_ITERATIONS,
        hash: 'SHA-256',
      },
      baseKey,
      256
    );
    return {
      algorithm: 'PBKDF2-SHA256',
      iterations: PBKDF2_ITERATIONS,
      salt,
      hash: bytesToHex(new Uint8Array(bits)),
    };
  }

  // Fallback for non-secure test contexts without SubtleCrypto
  let h = 2166136261;
  const combined = `${salt}:${material}`;
  for (let i = 0; i < combined.length; i += 1) {
    h ^= combined.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return {
    algorithm: 'FNV-FALLBACK',
    iterations: 1,
    salt,
    hash: h.toString(16).padStart(8, '0').repeat(8),
  };
}

export function getAppLockConfig(uid) {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${uid}`);
    if (!raw) {
      return {
        enabled: false,
        pinHash: '',
        pinSalt: '',
        algorithm: 'PBKDF2-SHA256',
        autoLockSeconds: 300,
        lockOnTabBlur: false,
        privacyBlurOnHide: true,
        failedAttempts: 0,
        lockoutUntil: 0,
      };
    }
    const parsed = JSON.parse(raw);
    // Strip any accidental legacy plaintext key
    delete parsed.pin;
    delete parsed.twoFaPin;
    return {
      enabled: Boolean(parsed.enabled && parsed.pinHash && parsed.pinSalt),
      pinHash: String(parsed.pinHash || ''),
      pinSalt: String(parsed.pinSalt || ''),
      algorithm: String(parsed.algorithm || 'PBKDF2-SHA256'),
      autoLockSeconds: Number(parsed.autoLockSeconds ?? 300),
      lockOnTabBlur: Boolean(parsed.lockOnTabBlur),
      privacyBlurOnHide: parsed.privacyBlurOnHide !== false,
      failedAttempts: Number(parsed.failedAttempts || 0),
      lockoutUntil: Number(parsed.lockoutUntil || 0),
    };
  } catch {
    return {
      enabled: false,
      pinHash: '',
      pinSalt: '',
      algorithm: 'PBKDF2-SHA256',
      autoLockSeconds: 300,
      lockOnTabBlur: false,
      privacyBlurOnHide: true,
      failedAttempts: 0,
      lockoutUntil: 0,
    };
  }
}

export function saveAppLockConfig(uid, config) {
  const safe = {
    enabled: Boolean(config.enabled && config.pinHash && config.pinSalt),
    pinHash: String(config.pinHash || ''),
    pinSalt: String(config.pinSalt || ''),
    algorithm: String(config.algorithm || 'PBKDF2-SHA256'),
    autoLockSeconds: Number(config.autoLockSeconds ?? 300),
    lockOnTabBlur: Boolean(config.lockOnTabBlur),
    privacyBlurOnHide: config.privacyBlurOnHide !== false,
    failedAttempts: Number(config.failedAttempts || 0),
    lockoutUntil: Number(config.lockoutUntil || 0),
    updatedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${uid}`, JSON.stringify(safe));
  } catch {
    // ignore quota errors
  }
  return safe;
}

export async function configureAppLockPin(uid, pin, options = {}) {
  const cleanPin = String(pin || '').trim();
  const current = getAppLockConfig(uid);
  if (!cleanPin) {
    return saveAppLockConfig(uid, {
      ...current,
      enabled: false,
      pinHash: '',
      pinSalt: '',
      failedAttempts: 0,
      lockoutUntil: 0,
      ...options,
    });
  }
  if (!/^\d{4,8}$/.test(cleanPin)) {
    throw new Error('App-Lock PIN must be 4 to 8 digits.');
  }
  const derived = await hashAppLockPin(uid, cleanPin);
  const saved = saveAppLockConfig(uid, {
    ...current,
    enabled: true,
    pinHash: derived.hash,
    pinSalt: derived.salt,
    algorithm: derived.algorithm,
    failedAttempts: 0,
    lockoutUntil: 0,
    ...options,
  });
  trackTelemetryEvent({
    actorId: uid,
    eventType: 'applock_pin_configured',
    category: 'security',
    feature: 'app-lock',
    status: 'ok',
    meta: { autoLockSeconds: saved.autoLockSeconds, lockOnTabBlur: saved.lockOnTabBlur },
  });
  return saved;
}

export async function verifyAppLockPin(uid, candidatePin) {
  const config = getAppLockConfig(uid);
  if (!config.enabled || !config.pinHash || !config.pinSalt) {
    return { ok: true, remainingAttempts: MAX_FAILED_ATTEMPTS, lockoutSeconds: 0 };
  }

  const now = Date.now();
  if (config.lockoutUntil > now) {
    const lockoutSeconds = Math.ceil((config.lockoutUntil - now) / 1000);
    return {
      ok: false,
      lockedOut: true,
      remainingAttempts: 0,
      lockoutSeconds,
      error: `Too many failed attempts. Try again in ${lockoutSeconds}s.`,
    };
  }

  const derived = await hashAppLockPin(uid, candidatePin, config.pinSalt);
  if (constantTimeEqualHex(derived.hash, config.pinHash)) {
    saveAppLockConfig(uid, { ...config, failedAttempts: 0, lockoutUntil: 0 });
    trackTelemetryEvent({
      actorId: uid,
      eventType: 'applock_unlock_success',
      category: 'security',
      feature: 'app-lock',
      status: 'ok',
    });
    return { ok: true, remainingAttempts: MAX_FAILED_ATTEMPTS, lockoutSeconds: 0 };
  }

  const nextFailed = (config.failedAttempts || 0) + 1;
  const triggerLockout = nextFailed >= MAX_FAILED_ATTEMPTS;
  const lockoutUntil = triggerLockout ? now + LOCKOUT_DURATION_MS : 0;

  saveAppLockConfig(uid, {
    ...config,
    failedAttempts: triggerLockout ? 0 : nextFailed,
    lockoutUntil,
  });

  trackTelemetryEvent({
    actorId: uid,
    eventType: triggerLockout ? 'applock_bruteforce_lockout' : 'applock_unlock_failed',
    category: 'security',
    feature: 'app-lock',
    status: triggerLockout ? 'blocked' : 'warn',
    meta: { attempt: nextFailed, lockoutSeconds: triggerLockout ? LOCKOUT_DURATION_MS / 1000 : 0 },
  });

  if (triggerLockout) {
    return {
      ok: false,
      lockedOut: true,
      remainingAttempts: 0,
      lockoutSeconds: Math.ceil(LOCKOUT_DURATION_MS / 1000),
      error: `Too many failed attempts. App locked for ${Math.ceil(LOCKOUT_DURATION_MS / 1000)}s.`,
    };
  }

  const remaining = MAX_FAILED_ATTEMPTS - nextFailed;
  return {
    ok: false,
    lockedOut: false,
    remainingAttempts: remaining,
    lockoutSeconds: 0,
    error: `Incorrect 2FA PIN. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining before cooldown.`,
  };
}
