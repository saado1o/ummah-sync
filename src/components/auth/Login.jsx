import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronDown, ShieldCheck, Sparkles, AlertCircle } from 'lucide-react';
import BrandLogo from '../BrandLogo';
import SignInWithSbfButton from './SignInWithSbfButton';
import { friendlySbfAuthError } from '../../services/sbfAuth';
import { auth } from '../../firebase';
import {
  createUserWithEmailAndPassword,
  getRedirectResult,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
} from 'firebase/auth';

function friendlyFirebaseError(err) {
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
      return 'This sign-in method is not enabled right now. Please use another option.';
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
      return 'Sign-in could not be completed. Please try again.';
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
  const [sbfError, setSbfError] = useState('');
  const [firebaseError, setFirebaseError] = useState('');
  const [authMethod, setAuthMethod] = useState('email');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [showAlternatives, setShowAlternatives] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const errCode = params.get('auth_error');
    if (errCode) {
      setSbfError(friendlySbfAuthError(errCode));
    }
  }, []);

  // Pick up errors from the redirect fallback (used when the browser blocks pop-ups).
  // Native WKWebView shells do not support the popup/redirect resolver; calling
  // getRedirectResult there rejects with a spurious error banner on launch.
  useEffect(() => {
    if (isNativeAuthShell()) return;
    let active = true;
    getRedirectResult(auth).catch((err) => {
      if (active && err?.code) setFirebaseError(friendlyFirebaseError(err));
    });
    return () => { active = false; };
  }, []);

  const errorMessage = sbfError || firebaseError;
  const clearErrors = () => {
    setSbfError('');
    setFirebaseError('');
  };

  const handleGoogleAuth = async () => {
    if (loading || googleLoading) return;
    clearErrors();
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
          setFirebaseError(friendlyFirebaseError(redirectErr));
        }
      } else {
        setFirebaseError(friendlyFirebaseError(err));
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
      setFirebaseError('Password must be at least 6 characters.');
      return;
    }
    clearErrors();
    setLoading(true);
    try {
      if (isRegistering) {
        await createUserWithEmailAndPassword(auth, normalizedEmail, password);
      } else {
        await signInWithEmailAndPassword(auth, normalizedEmail, password);
      }
    } catch (err) {
      setFirebaseError(friendlyFirebaseError(err));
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
      setFirebaseError('Please enter a valid phone number with country code.');
      return;
    }
    if (pin.length < 6) {
      setFirebaseError('PIN must be 6 to 8 digits.');
      return;
    }
    clearErrors();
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
        setFirebaseError('This phone number is already registered. Login instead.');
      } else if (
        !isRegistering &&
        (err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password')
      ) {
        setFirebaseError('Incorrect phone number or PIN. New here? Register first.');
      } else if (err.code === 'auth/weak-password') {
        setFirebaseError('PIN must be 6 to 8 digits.');
      } else {
        setFirebaseError(friendlyFirebaseError(err));
      }
    } finally {
      setLoading(false);
    }
  };

  const showDemoBtn =
    import.meta.env.VITE_E2E_MODE === 'true' ||
    (typeof window !== 'undefined' &&
      (window.location.search.includes('demo=1') || window.location.search.includes('e2e=1')));

  return (
    <div className="sbf-auth-page" data-testid="sbf-auth-page">
      <div className="sbf-auth-card sbf-auth-card--clean" role="main" aria-labelledby="sbf-auth-heading">
        <div className="sbf-auth-topbar">
          <Link to="/" className="sbf-auth-back-link">
            <ChevronLeft size={16} /> Ummah Sync
          </Link>
          <span className="sbf-auth-sbf-brand">
            <img
              src="/sbf-consultancy-wordmark.png"
              alt="SBF Consultancy (Pvt.) Ltd."
              className="sbf-auth-sbf-wordmark"
            />
          </span>
        </div>

        <div className="sbf-auth-header">
          <BrandLogo size={46} rounded={12} />
          <h1 id="sbf-auth-heading">Welcome to Ummah Sync</h1>
          <p className="sbf-auth-lead">Sign in or create your account to continue.</p>
        </div>

        {errorMessage && (
          <div className="sbf-auth-error" role="alert" data-testid="sbf-auth-error">
            <AlertCircle size={17} aria-hidden="true" />
            <span>{errorMessage}</span>
            <button
              type="button"
              className="sbf-auth-error-close"
              aria-label="Dismiss error"
              onClick={clearErrors}
            >
              &times;
            </button>
          </div>
        )}

        <div className="sbf-auth-actions">
          <SignInWithSbfButton variant="signin" next="/app" disabled={loading || googleLoading} />
        </div>
        <p className="sbf-auth-hint">
          One private <strong>@git-pub.space</strong> account for all SBF apps.
        </p>

        <button
          type="button"
          className="sbf-auth-alt-toggle"
          aria-expanded={showAlternatives}
          aria-controls="more-auth-options"
          data-testid="more-auth-options-toggle"
          onClick={() => {
            setShowAlternatives((v) => !v);
            clearErrors();
          }}
        >
          <span>{showAlternatives ? 'Hide other sign-in options' : 'Other sign-in options'}</span>
          <ChevronDown size={16} aria-hidden="true" className={showAlternatives ? 'is-open' : ''} />
        </button>

        {showAlternatives && (
          <section
            id="more-auth-options"
            className="firebase-auth-panel sbf-auth-panel-compact"
            aria-label="Email, phone, and Google sign-in"
          >
            <div className="firebase-auth-tabs" role="tablist" aria-label="Email or phone sign-in">
              <button
                type="button"
                role="tab"
                aria-selected={authMethod === 'email'}
                className={`firebase-auth-tab ${authMethod === 'email' ? 'is-active' : ''}`}
                onClick={() => { setAuthMethod('email'); clearErrors(); }}
              >
                Email
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authMethod === 'phone'}
                className={`firebase-auth-tab ${authMethod === 'phone' ? 'is-active' : ''}`}
                onClick={() => { setAuthMethod('phone'); clearErrors(); }}
              >
                Phone + PIN
              </button>
            </div>

            {authMethod === 'email' && (
              <form onSubmit={handleEmailAuth} className="firebase-auth-form" data-testid="email-auth-form">
                <input
                  type="email"
                  placeholder="Email Address"
                  aria-label="Email Address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  required
                />
                <input
                  type="password"
                  placeholder="Password"
                  aria-label="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={isRegistering ? 'new-password' : 'current-password'}
                  required
                />
                <button type="submit" className="firebase-auth-submit" disabled={loading} data-testid="email-auth-submit">
                  {loading ? 'Processing...' : isRegistering ? 'Register with Email' : 'Login with Email'}
                </button>
                <p className="firebase-auth-switch">
                  <button
                    type="button"
                    data-testid="auth-mode-register-toggle"
                    onClick={() => { setIsRegistering(!isRegistering); clearErrors(); }}
                  >
                    {isRegistering ? 'Already have an account? Login here' : 'Need an account? Register here'}
                  </button>
                </p>
                {isRegistering && (
                  <p className="firebase-auth-hint">Use at least 6 characters for your password.</p>
                )}
              </form>
            )}

            {authMethod === 'phone' && (
              <form onSubmit={handlePhonePinAuth} className="firebase-auth-form" data-testid="phone-auth-form">
                <p className="firebase-auth-hint">
                  Your phone number is your account ID. Choose a memorable 6&ndash;8 digit PIN.
                </p>
                <input
                  type="tel"
                  placeholder="Phone Number (e.g. +923001234567)"
                  aria-label="Phone Number"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  autoComplete="tel"
                  required
                />
                <input
                  type="password"
                  placeholder="PIN (6-8 digits)"
                  aria-label="PIN"
                  value={pin}
                  maxLength={8}
                  inputMode="numeric"
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                  className="firebase-auth-pin"
                  required
                />
                <button type="submit" className="firebase-auth-submit" disabled={loading} data-testid="phone-auth-submit">
                  {loading ? 'Processing...' : isRegistering ? 'Register with Phone + PIN' : 'Login with Phone + PIN'}
                </button>
                <p className="firebase-auth-switch">
                  <button
                    type="button"
                    data-testid="phone-mode-register-toggle"
                    onClick={() => { setIsRegistering(!isRegistering); clearErrors(); }}
                  >
                    {isRegistering ? 'Already have an account? Login here' : 'Need an account? Register here'}
                  </button>
                </p>
              </form>
            )}

            {showGoogleAuth && (
              <>
                <div className="firebase-auth-or" aria-hidden="true">
                  <span>or</span>
                </div>
                <button
                  type="button"
                  data-testid="google-auth-btn"
                  onClick={handleGoogleAuth}
                  disabled={loading || googleLoading}
                  className="google-auth-btn"
                >
                  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                  </svg>
                  {googleLoading ? 'Connecting to Google...' : 'Continue with Google'}
                </button>
                <p className="firebase-auth-google-note">
                  Sign in or create your Ummah Sync account with Google.
                </p>
              </>
            )}

            <p className="firebase-auth-privacy">
              <ShieldCheck size={14} aria-hidden="true" />
              <span>Private sign-in with email, phone + PIN{showGoogleAuth ? ', or Google' : ''}. No ad trackers.</span>
            </p>
          </section>
        )}

        {showDemoBtn && onDemoLogin && (
          <button
            type="button"
            data-testid="e2e-demo-login"
            className="sbf-demo-btn"
            onClick={() =>
              onDemoLogin({
                uid: 'demo-user-001',
                email: 'saad@git-pub.space',
                displayName: 'Saad (SBF Member)',
                provider: 'sbf-account',
              })
            }
          >
            <Sparkles size={16} /> Enter Interactive Sandbox Workspace
          </button>
        )}

        <p className="sbf-auth-privacy-line">
          <ShieldCheck size={14} aria-hidden="true" />
          <span>Secured by SBF Consultancy (Pvt.) Ltd.</span>
        </p>

        <p className="sbf-auth-legal">
          By continuing, you agree to the{' '}
          <Link to="/legal/terms">Terms of Service</Link>,{' '}
          <Link to="/legal/privacy">Privacy Policy</Link>, and{' '}
          <Link to="/legal/ai-policy">Pak-LLM AI Policy</Link>.
        </p>
      </div>
    </div>
  );
}
