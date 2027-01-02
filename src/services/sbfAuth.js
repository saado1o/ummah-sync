/**
 * Ummah Sync — Client-Side SBF Account BFF Helper
 *
 * All OAuth 2.1 / PKCE S256 exchanges and HttpOnly session cookies are handled
 * strictly on the server (`/api/auth/*`). Zero tokens or secrets ever touch
 * localStorage or client bundles.
 */

export const SBF_AUTH_ISSUER = 'https://auth.git-pub.space';

export function friendlySbfAuthError(code) {
  switch (String(code || '').toLowerCase()) {
    case 'access_denied':
      return 'Sign-in was cancelled. You can try again whenever you are ready.';
    case 'expired':
      return 'Your sign-in session expired. Please try signing in again.';
    case 'invalid_state':
    case 'invalid_issuer':
      return 'For your safety, we stopped an unexpected sign-in response. Please try again.';
    case 'token_exchange_failed':
    case 'missing_code':
      return 'We could not finish signing you in right now. Please check your connection and try again.';
    case 'not_configured':
      return 'SBF Account sign-in is being finalized for this environment. Please try again shortly.';
    case 'network':
      return 'Network error. Please check your internet connection and try again.';
    default:
      return 'Could not complete sign-in. Please try again.';
  }
}

export async function fetchSbfSession() {
  if (typeof window === 'undefined') return null;
  const isLocalStatic =
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') &&
    window.location.port === '4173';
  if (isLocalStatic) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch('/api/auth/session', {
      method: 'GET',
      credentials: 'include',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.authenticated && data?.user) {
      return data.user;
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function buildSbfLoginHref(mode = 'signin', next = '/app', remember = true) {
  const safeMode = mode === 'signup' ? 'signup' : 'signin';
  const safeNext = typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') ? next : '/app';
  const rem = remember ? '1' : '0';
  return `/api/auth/login?mode=${encodeURIComponent(safeMode)}&next=${encodeURIComponent(safeNext)}&remember=${rem}`;
}

export function startSbfAuth(mode = 'signin', next = '/app', remember = true) {
  if (typeof window === 'undefined') return;
  const href = buildSbfLoginHref(mode, next, remember);
  window.location.assign(href);
}

export async function logoutSbfSession() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (res.ok) {
      const data = await res.json();
      return { ok: true, redirectTo: data?.redirectTo || '/app' };
    }
  } catch {
    // ignore network failure and still clear client view
  } finally {
    clearTimeout(timer);
  }
  return { ok: true, redirectTo: '/app' };
}
