/**
 * Ummah Sync — Sign in with SBF (OAuth 2.1 / OpenID Connect BFF Library)
 *
 * Provider: https://auth.git-pub.space
 * Discovery: https://auth.git-pub.space/.well-known/openid-configuration
 *
 * Enforces:
 *  - OAuth 2.1 Authorization Code Flow with mandatory PKCE S256 (plain forbidden)
 *  - Cryptographically random state, nonce, and code_verifier per request
 *  - RFC 9207 issuer verification (iss === "https://auth.git-pub.space")
 *  - JWKS RS256/ES256 ID token signature + iss/aud/exp/nonce verification
 *  - HttpOnly, Secure, SameSite=Lax HMAC-signed BFF session cookies (zero tokens in localStorage)
 */

import crypto from 'node:crypto';
import type { IncomingMessage } from 'node:http';

export const DEFAULT_SBF_ISSUER = 'https://auth.git-pub.space';
export const DEFAULT_SBF_SCOPES = 'openid profile email';
export const TX_COOKIE_NAME = 'ummah_sbf_tx';
export const SESSION_COOKIE_NAME = 'ummah_sbf_session';
export const TX_MAX_AGE_SECONDS = 600; // 10 minutes
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

export interface SbfOidcConfig {
  issuer: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  scopes: string;
  sessionSecret: string;
}

export interface SbfAuthTransaction {
  state: string;
  nonce: string;
  codeVerifier: string;
  mode: 'signin' | 'signup';
  next: string;
  createdAt: number;
}

export interface SbfUserSession {
  uid: string;
  sub: string;
  email: string;
  displayName: string;
  picture?: string;
  emailVerified?: boolean;
  issuer: string;
  idTokenHint?: string;
  accessToken?: string;
  issuedAt: number;
  expiresAt: number;
}

export function getSbfOidcConfig(env: NodeJS.ProcessEnv = process.env): SbfOidcConfig {
  const issuer = (env.SBF_OIDC_ISSUER || DEFAULT_SBF_ISSUER).replace(/\/+$/, '');
  const clientId = (env.SBF_OIDC_CLIENT_ID || '').trim();
  const clientSecret = (env.SBF_OIDC_CLIENT_SECRET || '').trim();
  const redirectUri = (env.SBF_OIDC_REDIRECT_URI || 'https://ummah-sync.space/api/auth/sbf/callback').trim();
  const scopes = (env.SBF_OIDC_SCOPES || DEFAULT_SBF_SCOPES).trim();
  const sessionSecret = (
    env.SBF_OIDC_SESSION_SECRET ||
    env.SBF_SESSION_SECRET ||
    env.SBF_OIDC_CLIENT_SECRET ||
    'dev-ephemeral-sbf-session-secret-change-in-prod'
  ).trim();
  return { issuer, clientId, clientSecret, redirectUri, scopes, sessionSecret };
}

export function isSbfOidcConfigured(config: SbfOidcConfig = getSbfOidcConfig()): boolean {
  return Boolean(config.issuer && config.clientId && config.redirectUri);
}

/** Generate a cryptographically random base64url string (default 32 bytes = 256 bits). */
export function generateRandomToken(byteLength = 32): string {
  return crypto.randomBytes(byteLength).toString('base64url');
}

/** Generate an OAuth 2.1 compliant PKCE code_verifier (43–128 URL-safe chars). */
export function generateCodeVerifier(): string {
  return crypto.randomBytes(48).toString('base64url'); // 64 chars
}

/** Compute mandatory PKCE S256 challenge = BASE64URL(SHA256(code_verifier)). */
export function computeS256Challenge(codeVerifier: string): string {
  if (!codeVerifier || codeVerifier.length < 43 || codeVerifier.length > 128) {
    throw new Error('PKCE code_verifier must be between 43 and 128 characters');
  }
  return crypto.createHash('sha256').update(codeVerifier, 'ascii').digest('base64url');
}

/** Constant-time string comparison for state / nonce / HMAC tags. */
export function constantTimeEqual(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/** Prevent open redirects by allowing only safe internal relative paths. */
export function sanitizeReturnPath(next?: string | null): string {
  if (!next || typeof next !== 'string') return '/app';
  const trimmed = next.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return '/app';
  }
  return trimmed.slice(0, 200);
}

export function createAuthTransaction(mode: 'signin' | 'signup' = 'signin', next = '/app'): {
  tx: SbfAuthTransaction;
  codeChallenge: string;
} {
  const codeVerifier = generateCodeVerifier();
  const tx: SbfAuthTransaction = {
    state: generateRandomToken(32),
    nonce: generateRandomToken(32),
    codeVerifier,
    mode: mode === 'signup' ? 'signup' : 'signin',
    next: sanitizeReturnPath(next),
    createdAt: Date.now(),
  };
  return { tx, codeChallenge: computeS256Challenge(codeVerifier) };
}

export function buildAuthorizationUrl(
  config: SbfOidcConfig,
  tx: SbfAuthTransaction,
  codeChallenge: string
): string {
  const url = new URL('/oauth2/authorize', `${config.issuer}/`);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', config.clientId);
  url.searchParams.set('redirect_uri', config.redirectUri);
  url.searchParams.set('scope', config.scopes);
  url.searchParams.set('state', tx.state);
  url.searchParams.set('nonce', tx.nonce);
  url.searchParams.set('code_challenge', codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');
  if (tx.mode === 'signup') {
    url.searchParams.set('screen_hint', 'signup');
    url.searchParams.set('prompt', 'create');
  }
  return url.toString();
}

export function validateCallbackParams(params: {
  code?: string | null;
  state?: string | null;
  iss?: string | null;
  error?: string | null;
  expectedIssuer: string;
  tx: SbfAuthTransaction | null;
}): { ok: true; code: string; tx: SbfAuthTransaction } | { ok: false; code: string; reason: string } {
  if (params.error) {
    return { ok: false, code: params.error, reason: `Authorization denied (${params.error})` };
  }
  if (!params.tx) {
    return { ok: false, code: 'expired', reason: 'Missing or expired sign-in transaction' };
  }
  if (Date.now() - params.tx.createdAt > TX_MAX_AGE_SECONDS * 1000) {
    return { ok: false, code: 'expired', reason: 'Sign-in session timed out' };
  }
  // RFC 9207 mandatory issuer validation
  const normalizedIss = (params.iss || '').trim().replace(/\/+$/, '');
  const expectedIss = params.expectedIssuer.trim().replace(/\/+$/, '');
  if (!normalizedIss || normalizedIss !== expectedIss) {
    return { ok: false, code: 'invalid_issuer', reason: 'Issuer mismatch (RFC 9207)' };
  }
  if (!params.state || !constantTimeEqual(params.state, params.tx.state)) {
    return { ok: false, code: 'invalid_state', reason: 'State verification failed' };
  }
  if (!params.code || typeof params.code !== 'string' || params.code.length < 4) {
    return { ok: false, code: 'missing_code', reason: 'Authorization code missing' };
  }
  return { ok: true, code: params.code, tx: params.tx };
}

// ---------------------------------------------------------------------------
// Signed HttpOnly BFF Cookies (HMAC-SHA256)
// ---------------------------------------------------------------------------
export function signCookiePayload(payload: unknown, secret: string): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyCookiePayload<T>(cookieValue: string | undefined, secret: string): T | null {
  if (!cookieValue || typeof cookieValue !== 'string') return null;
  const dot = cookieValue.indexOf('.');
  if (dot <= 0) return null;
  const encoded = cookieValue.slice(0, dot);
  const providedSig = cookieValue.slice(dot + 1);
  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  if (!constantTimeEqual(providedSig, expectedSig)) return null;
  try {
    return JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as T;
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader?: string | string[]): Record<string, string> {
  const raw = Array.isArray(cookieHeader) ? cookieHeader.join('; ') : cookieHeader || '';
  const map: Record<string, string> = {};
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) map[key] = decodeURIComponent(val);
  }
  return map;
}

export function serializeCookie(
  name: string,
  value: string,
  options: { maxAge?: number; secure?: boolean; httpOnly?: boolean; sameSite?: 'Lax' | 'Strict' | 'None'; path?: string } = {}
): string {
  const parts = [`${name}=${encodeURIComponent(value)}`];
  parts.push(`Path=${options.path || '/'}`);
  if (options.maxAge !== undefined) parts.push(`Max-Age=${Math.max(0, Math.floor(options.maxAge))}`);
  if (options.httpOnly !== false) parts.push('HttpOnly');
  if (options.secure !== false) parts.push('Secure');
  parts.push(`SameSite=${options.sameSite || 'Lax'}`);
  return parts.join('; ');
}

export function isSecureRequest(req?: IncomingMessage): boolean {
  if (!req) return true;
  const proto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  const host = String(req.headers.host || '').toLowerCase();
  if (proto === 'https') return true;
  if (host.startsWith('localhost') || host.startsWith('127.0.0.1')) return false;
  return true;
}

export function readSessionFromRequest(
  req: IncomingMessage,
  config: SbfOidcConfig = getSbfOidcConfig()
): SbfUserSession | null {
  const cookies = parseCookies(req.headers.cookie);
  const session = verifyCookiePayload<SbfUserSession>(cookies[SESSION_COOKIE_NAME], config.sessionSecret);
  if (!session) return null;
  if (typeof session.expiresAt !== 'number' || session.expiresAt <= Date.now()) return null;
  if (session.issuer !== config.issuer) return null;
  return session;
}

// ---------------------------------------------------------------------------
// JWKS Fetching & ID Token Verification (RS256 / ES256)
// ---------------------------------------------------------------------------
const jwksCache = new Map<string, { keys: Map<string, crypto.KeyObject>; expiresAt: number }>();

export async function fetchJwks(issuer: string, forceRefresh = false): Promise<Map<string, crypto.KeyObject>> {
  const now = Date.now();
  const cached = jwksCache.get(issuer);
  if (!forceRefresh && cached && cached.expiresAt > now) return cached.keys;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`${issuer}/oauth2/jwks.json`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`JWKS fetch failed (${res.status})`);
    const data = (await res.json()) as { keys?: Array<Record<string, unknown>> };
    const map = new Map<string, crypto.KeyObject>();
    for (const jwk of data.keys || []) {
      if (typeof jwk.kid === 'string') {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        map.set(jwk.kid, crypto.createPublicKey({ key: jwk as any, format: 'jwk' }));
      }
    }
    jwksCache.set(issuer, { keys: map, expiresAt: now + 3600_000 });
    return map;
  } finally {
    clearTimeout(timer);
  }
}

export interface VerifiedIdTokenClaims {
  sub: string;
  iss: string;
  aud: string | string[];
  exp: number;
  iat?: number;
  nonce?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  preferred_username?: string;
  picture?: string;
}

export async function verifyIdToken(
  idToken: string,
  options: {
    issuer: string;
    clientId: string;
    expectedNonce: string;
    jwksMap?: Map<string, crypto.KeyObject>;
    nowSeconds?: number;
  }
): Promise<VerifiedIdTokenClaims> {
  if (!idToken || typeof idToken !== 'string') throw new Error('Missing ID token');
  const parts = idToken.split('.');
  if (parts.length !== 3) throw new Error('Malformed JWT');

  const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')) as { alg?: string; kid?: string };
  const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as VerifiedIdTokenClaims;

  const algMap: Record<string, string> = { RS256: 'RSA-SHA256', ES256: 'SHA256' };
  const verifyAlg = algMap[String(header.alg || '')];
  if (!verifyAlg || !header.kid) throw new Error('Unsupported ID token algorithm or missing kid');

  const keys = options.jwksMap || (await fetchJwks(options.issuer));
  let pubKey = keys.get(header.kid);
  if (!pubKey && !options.jwksMap) {
    const refreshed = await fetchJwks(options.issuer, true);
    pubKey = refreshed.get(header.kid);
  }
  if (!pubKey) throw new Error('Signing key not found in JWKS');

  const validSig = crypto.verify(
    verifyAlg,
    Buffer.from(`${parts[0]}.${parts[1]}`, 'utf8'),
    pubKey,
    Buffer.from(parts[2], 'base64url')
  );
  if (!validSig) throw new Error('Invalid ID token signature');

  const expectedIss = options.issuer.replace(/\/+$/, '');
  const actualIss = String(payload.iss || '').replace(/\/+$/, '');
  if (actualIss !== expectedIss) throw new Error('ID token issuer mismatch');

  const audList = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!audList.includes(options.clientId)) throw new Error('ID token audience mismatch');

  const now = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= now) throw new Error('ID token expired');

  if (!payload.nonce || !constantTimeEqual(payload.nonce, options.expectedNonce)) {
    throw new Error('ID token nonce mismatch');
  }

  if (!payload.sub || typeof payload.sub !== 'string') throw new Error('ID token missing subject');
  return payload;
}

export async function exchangeAuthorizationCode(
  config: SbfOidcConfig,
  code: string,
  codeVerifier: string
): Promise<{ access_token: string; id_token: string; refresh_token?: string; expires_in?: number }> {
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: config.redirectUri,
    client_id: config.clientId,
    code_verifier: codeVerifier,
  });
  if (config.clientSecret) {
    body.set('client_secret', config.clientSecret);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(`${config.issuer}/oauth2/token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: body.toString(),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Token exchange failed (${res.status})`);
    }
    return (await res.json()) as { access_token: string; id_token: string; refresh_token?: string; expires_in?: number };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchUserInfo(
  issuer: string,
  accessToken: string
): Promise<Partial<VerifiedIdTokenClaims> | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`${issuer}/oauth2/userinfo`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as Partial<VerifiedIdTokenClaims>;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function revokeSbfToken(config: SbfOidcConfig, token?: string): Promise<void> {
  if (!token) return;
  const body = new URLSearchParams({
    token,
    client_id: config.clientId,
  });
  if (config.clientSecret) body.set('client_secret', config.clientSecret);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    await fetch(`${config.issuer}/oauth2/revoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      signal: controller.signal,
    });
  } catch {
    // Best-effort revocation; local cookie is always cleared
  } finally {
    clearTimeout(timer);
  }
}

export function buildLogoutUrl(config: SbfOidcConfig, postLogoutRedirectUri: string, idTokenHint?: string): string {
  const url = new URL('/oauth2/logout', `${config.issuer}/`);
  if (config.clientId) url.searchParams.set('client_id', config.clientId);
  url.searchParams.set('post_logout_redirect_uri', postLogoutRedirectUri);
  if (idTokenHint) url.searchParams.set('id_token_hint', idTokenHint);
  return url.toString();
}
