import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ShieldCheck, Sparkles } from 'lucide-react';
import { auth } from '../../firebase';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
} from 'firebase/auth';

function friendlyAuthError(err) {
  switch (err?.code) {
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/missing-password':
      return 'Please enter your password.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/email-already-in-use':
      return 'This account already exists. Please sign in instead.';
    case 'auth/account-exists-with-different-credential':
      return 'An account with this email already exists. Sign in with your email and password, then try Google again.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google sign-in was cancelled.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the Google sign-in window. Please allow pop-ups and try again.';
    case 'auth/operation-not-allowed':
      return 'Google sign-in is not enabled right now. Please use email or phone + PIN.';
    case 'auth/argument-error':
    case 'auth/operation-not-supported-in-this-environment':
      return 'Google sign-in is not available in this app shell. Please use email or phone + PIN.';
    case 'auth/unauthorized-domain':
      return 'Google sign-in is not available on this domain right now. Please use email or phone + PIN.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. New here? Create an account first.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network error. Check your internet connection and try again.';
    default:
      return err?.message || 'Authentication failed. Please try again.';
  }
}

function isNativeAuthShell() {
  if (typeof window === 'undefined') return false;
  const protocol = window.location?.protocol;
  return Boolean(
    window.Capacitor?.isNativePlatform?.() ||
    window.__TAURI_INTERNALS__ ||
    protocol === 'capacitor:' ||
    protocol === 'tauri:' ||
    protocol === 'ionic:'
  );
}

export default function Login({ onDemoLogin }) {
  const showGoogleAuth = !isNativeAuthShell();
  const [authMethod, setAuthMethod] = useState('email');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  // Pick up errors from the redirect fallback (used when the browser blocks pop-ups).
  // Native WKWebView shells do not support the popup/redirect resolver; calling
  // getRedirectResult there rejects with a spurious "not available" banner on launch.
  useEffect(() => {
    if (isNativeAuthShell()) return;
    let active = true;
    getRedirectResult(auth).catch((err) => {
      if (active && err?.code) setError(friendlyAuthError(err));
    });
    return () => { active = false; };
  }, []);

  const handleGoogleAuth = async () => {
    if (loading || googleLoading) return;
    setError('');
    setGoogleLoading(true);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      await signInWithPopup(auth, provider);
    } catch (err) {
      const code = err?.code || '';
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        try {
          await signInWithRedirect(auth, provider);
          return;
        } catch (redirectErr) {
          setError(friendlyAuthError(redirectErr));
        }
      } else {
        setError(friendlyAuthError(err));
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleEmailAuth = async (e) => {
    e.preventDefault();
    if (!email || !password) return;
    const normalizedEmail = email.trim().toLowerCase();
    if (isRegistering && password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      if (isRegistering) {
        await createUserWithEmailAndPassword(auth, normalizedEmail, password);
      } else {
        await signInWithEmailAndPassword(auth, normalizedEmail, password);
      }
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const phoneToEmail = (phoneNumber) => {
    const cleaned = phoneNumber.replace(/[\s\-()]/g, '');
    const normalized = cleaned.startsWith('+') ? cleaned : `+${cleaned}`;
    return `${normalized}@ummah-sync.space`;
  };

  const handlePhonePinAuth = async (e) => {
    e.preventDefault();
    if (!phone || !pin) return;
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 7) {
      setError('Please enter a valid phone number with country code.');
      return;
    }
    // Firebase Auth requires passwords of at least 6 characters, so the PIN
    // must be 6–8 digits. Keep this consistent with the helper text below.
    if (pin.length < 6) {
      setError('PIN must be 6 to 8 digits.');
      return;
    }
    setError('');
    setLoading(true);
    const pseudoEmail = phoneToEmail(phone.trim());
    try {
      if (isRegistering) {
        await createUserWithEmailAndPassword(auth, pseudoEmail, pin);
      } else {
        await signInWithEmailAndPassword(auth, pseudoEmail, pin);
      }
    } catch (err) {
      if (isRegistering && err.code === 'auth/email-already-in-use') {
        setError('This phone number is already registered. Login instead.');
      } else if (!isRegistering && (err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password')) {
        setError('Incorrect phone number or PIN. New here? Register first.');
      } else if (err.code === 'auth/weak-password') {
        setError('PIN must be 6 to 8 digits.');
      } else {
        setError(friendlyAuthError(err));
      }
    } finally {
      setLoading(false);
    }
  };

  const showDemoBtn =
    import.meta.env.VITE_E2E_MODE === 'true' ||
    (typeof window !== 'undefined' && window.location.search.includes('demo=1'));

  return (
    <div className="auth-container">
      <div style={{ background: 'white', padding: '2.25rem', borderRadius: 'var(--radius-lg)', width: '100%', maxWidth: '430px', boxShadow: 'var(--shadow-lg)' }}>
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1rem' }}>
          <img src="/logo.png" alt="Ummah Sync Logo" style={{ width: 120, height: 120, borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-md)' }} />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', marginBottom: '1.25rem', position: 'relative' }}>
          {isRegistering && (
            <button
              type="button"
              onClick={() => { setIsRegistering(false); setError(''); }}
              style={{ position: 'absolute', left: '-0.5rem', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-primary-navy)' }}
              aria-label="Back to login"
            >
              <ChevronLeft size={24} />
            </button>
          )}
          <div style={{ flex: 1, textAlign: 'center' }}>
            <h2 style={{ margin: 0, color: '#022c22', fontSize: '1.4rem', fontWeight: 800 }}>
              {isRegistering ? 'Create Your Ummah Sync Account' : 'Welcome Back to Ummah Sync'}
            </h2>
            <p style={{ margin: '0.3rem 0 0', fontSize: '0.82rem', color: '#4b635a' }}>
              Private, ad-free messaging • Built-in Pak-LLM AI
            </p>
          </div>
        </div>

        {error && (
          <div style={{ backgroundColor: '#FEE2E2', color: '#B91C1C', padding: '0.75rem', borderRadius: 'var(--radius-md)', marginBottom: '1rem', fontSize: '0.85rem' }}>
            {error}
          </div>
        )}

        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem' }}>
          <button
            type="button"
            style={{ flex: 1, padding: '0.55rem', backgroundColor: authMethod === 'email' ? '#075E54' : '#E2E8F0', color: authMethod === 'email' ? 'white' : '#1e293b', borderRadius: 'var(--radius-md)', border: 'none', cursor: 'pointer', fontWeight: '600' }}
            onClick={() => { setAuthMethod('email'); setError(''); }}
          >
            Email
          </button>
          <button
            type="button"
            style={{ flex: 1, padding: '0.55rem', backgroundColor: authMethod === 'phone' ? '#075E54' : '#E2E8F0', color: authMethod === 'phone' ? 'white' : '#1e293b', borderRadius: 'var(--radius-md)', border: 'none', cursor: 'pointer', fontWeight: '600' }}
            onClick={() => { setAuthMethod('phone'); setError(''); }}
          >
            Phone + PIN
          </button>
        </div>

        {authMethod === 'email' && (
          <form onSubmit={handleEmailAuth} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <input
              type="email"
              placeholder="Email Address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              style={{ padding: '0.8rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)', width: '100%', fontSize: '0.95rem' }}
              autoComplete="email"
              required
            />
            <input
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={{ padding: '0.8rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)', width: '100%', fontSize: '0.95rem' }}
              autoComplete={isRegistering ? 'new-password' : 'current-password'}
              required
            />
            <button
              type="submit"
              disabled={loading}
              style={{ padding: '0.85rem', backgroundColor: '#128C7E', color: 'white', border: 'none', borderRadius: 'var(--radius-md)', fontWeight: 'bold', fontSize: '0.98rem', cursor: loading ? 'not-allowed' : 'pointer' }}
            >
              {loading ? 'Processing...' : isRegistering ? 'Register with Email' : 'Login with Email'}
            </button>
            <p
              style={{ textAlign: 'center', margin: '0.25rem 0 0', fontSize: '0.88rem', cursor: 'pointer', color: '#475569' }}
              onClick={() => { setIsRegistering(!isRegistering); setError(''); }}
            >
              {isRegistering ? 'Already have an account? Login here' : 'Need an account? Register here'}
            </p>
          </form>
        )}

        {authMethod === 'phone' && (
          <form onSubmit={handlePhonePinAuth} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div style={{ fontSize: '0.78rem', color: '#065f46', backgroundColor: '#ECFDF5', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #A7F3D0' }}>
              Your phone number is your account ID. Choose a memorable 6–8 digit PIN.
            </div>
            <input
              type="tel"
              placeholder="Phone Number (e.g. +923001234567)"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              style={{ padding: '0.8rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)', width: '100%', fontSize: '0.95rem' }}
              autoComplete="tel"
              required
            />
            <input
              type="password"
              placeholder="PIN (6–8 digits)"
              value={pin}
              maxLength={8}
              inputMode="numeric"
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              style={{ padding: '0.8rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)', width: '100%', fontSize: '1.1rem', letterSpacing: '0.25rem' }}
              required
            />
            <button
              type="submit"
              disabled={loading}
              style={{ padding: '0.85rem', backgroundColor: '#128C7E', color: 'white', border: 'none', borderRadius: 'var(--radius-md)', fontWeight: 'bold', fontSize: '0.98rem', cursor: loading ? 'not-allowed' : 'pointer' }}
            >
              {loading ? 'Processing...' : isRegistering ? 'Register with Phone + PIN' : 'Login with Phone + PIN'}
            </button>
            <p
              style={{ textAlign: 'center', margin: '0.25rem 0 0', fontSize: '0.88rem', cursor: 'pointer', color: '#475569' }}
              onClick={() => { setIsRegistering(!isRegistering); setError(''); }}
            >
              {isRegistering ? 'Already have an account? Login here' : 'Need an account? Register here'}
            </p>
          </form>
        )}

        {authMethod === 'email' && isRegistering && (
          <p style={{ textAlign: 'center', margin: '0.65rem 0 0', fontSize: '0.76rem', color: '#64748b' }}>
            Use at least 6 characters for your password.
          </p>
        )}

        {showGoogleAuth && (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '1.1rem 0 0.85rem' }}>
              <div style={{ flex: 1, height: 1, backgroundColor: '#e2e8f0' }} />
              <span style={{ fontSize: '0.78rem', color: '#64748b' }}>or</span>
              <div style={{ flex: 1, height: 1, backgroundColor: '#e2e8f0' }} />
            </div>

            <button
              type="button"
              data-testid="google-auth-btn"
              onClick={handleGoogleAuth}
              disabled={loading || googleLoading}
              style={{
                width: '100%',
                padding: '0.78rem',
                backgroundColor: 'white',
                color: '#1f2937',
                border: '1px solid #cbd5e1',
                borderRadius: 'var(--radius-md)',
                fontWeight: 600,
                fontSize: '0.95rem',
                cursor: loading || googleLoading ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 10,
              }}
            >
              <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
              </svg>
              {googleLoading ? 'Connecting to Google...' : 'Continue with Google'}
            </button>
            <p style={{ textAlign: 'center', margin: '0.5rem 0 0', fontSize: '0.74rem', color: '#64748b' }}>
              Sign in or create your Ummah Sync account with Google.
            </p>
          </>
        )}

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'center', margin: '1.15rem 0 0', color: '#4b635a', fontSize: '0.76rem' }}>
          <ShieldCheck size={14} color="#075E54" />
          <span>{showGoogleAuth ? 'Private sign-in with Google, email, or phone + PIN. No ad trackers.' : 'Private sign-in with email or phone + PIN. No ad trackers.'}</span>
        </div>

        {showDemoBtn && onDemoLogin && (
          <button
            type="button"
            data-testid="e2e-demo-login"
            onClick={() => onDemoLogin({ uid: 'demo-user-001', email: 'saad@ummah-sync.space', displayName: 'Saad (Ummah Sync)' })}
            style={{ width: '100%', marginTop: '0.65rem', padding: '0.75rem', backgroundColor: '#075E54', color: 'white', border: 'none', borderRadius: 'var(--radius-md)', fontWeight: '600', fontSize: '0.9rem', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.45rem' }}
          >
            <Sparkles size={16} /> Enter Interactive Sandbox Workspace
          </button>
        )}

        <p style={{ textAlign: 'center', marginTop: '1rem', fontSize: '0.76rem', color: '#64748b', lineHeight: 1.5 }}>
          By continuing, you agree to the{' '}
          <Link to="/legal/terms" style={{ color: '#075E54', fontWeight: 600 }}>Terms of Service</Link>,{' '}
          <Link to="/legal/privacy" style={{ color: '#075E54', fontWeight: 600 }}>Privacy Policy</Link>, and{' '}
          <Link to="/legal/ai-policy" style={{ color: '#075E54', fontWeight: 600 }}>Pak-LLM AI Policy</Link>.
        </p>
      </div>
    </div>
  );
}
