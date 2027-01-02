import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ShieldCheck, Sparkles, AlertCircle, Lock, Mail, Phone } from 'lucide-react';
import BrandLogo from '../BrandLogo';
import SignInWithSbfButton from './SignInWithSbfButton';
import TurnstileWidget from './TurnstileWidget';
import { friendlySbfAuthError } from '../../services/sbfAuth';
import { auth } from '../../firebase';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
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
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Quick sign-in was cancelled.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the sign-in window. Please allow pop-ups and try again.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. New here? Switch to Create Account.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network error. Check your internet connection and try again.';
    default:
      return err?.message || 'Sign-in failed. Please try again.';
  }
}

export default function Login({ onDemoLogin }) {
  const [errorBanner, setErrorBanner] = useState('');
  const [authMethod, setAuthMethod] = useState('email'); // 'email' | 'phone'
  const [isRegistering, setIsRegistering] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [socialLoading, setSocialLoading] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');

  const isLocalHost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  const verifyBotCheck = async () => {
    if (isLocalHost) return true;
    if (!turnstileToken) {
      setErrorBanner('Please complete the quick security check below before signing in.');
      return false;
    }
    try {
      const res = await fetch('/api/auth/verify-turnstile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: turnstileToken }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.verified) {
        setTurnstileToken('');
        setErrorBanner(data.error || 'Security check expired or failed. Please verify again.');
        return false;
      }
      return true;
    } catch {
      setErrorBanner('Could not reach the security check service. Please try again.');
      return false;
    }
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const errCode = params.get('auth_error');
      if (errCode) setErrorBanner(friendlySbfAuthError(errCode));
    }
    let active = true;
    getRedirectResult(auth).catch((err) => {
      if (active && err?.code) setErrorBanner(friendlyFirebaseError(err));
    });
    return () => { active = false; };
  }, []);

  const handleEmailAuth = async (e) => {
    e.preventDefault();
    if (!email || !password || loading) return;
    const normalizedEmail = email.trim().toLowerCase();
    if (isRegistering && password.length < 6) {
      setErrorBanner('Password must be at least 6 characters.');
      return;
    }
    setErrorBanner('');
    setLoading(true);
    try {
      const ok = await verifyBotCheck();
      if (!ok) return;
      if (isRegistering) {
        await createUserWithEmailAndPassword(auth, normalizedEmail, password);
      } else {
        await signInWithEmailAndPassword(auth, normalizedEmail, password);
      }
    } catch (err) {
      setErrorBanner(friendlyFirebaseError(err));
    } finally {
      setLoading(false);
    }
  };

  const handlePhoneAuth = async (e) => {
    e.preventDefault();
    if (!phone || !pin || loading) return;
    const cleanPin = pin.trim();
    if (!/^\d{6,8}$/.test(cleanPin)) {
      setErrorBanner('PIN must be 6 to 8 digits.');
      return;
    }
    const cleaned = phone.replace(/[\s\-()]/g, '');
    const normalizedPhone = cleaned.startsWith('+') ? cleaned : `+${cleaned}`;
    const mappedEmail = `${normalizedPhone}@ummah-sync.space`;
    setErrorBanner('');
    setLoading(true);
    try {
      const ok = await verifyBotCheck();
      if (!ok) return;
      if (isRegistering) {
        await createUserWithEmailAndPassword(auth, mappedEmail, cleanPin);
      } else {
        await signInWithEmailAndPassword(auth, mappedEmail, cleanPin);
      }
    } catch (err) {
      setErrorBanner(friendlyFirebaseError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleQuickSocialAuth = async () => {
    if (loading || socialLoading) return;
    setErrorBanner('');
    setSocialLoading(true);
    const ok = await verifyBotCheck();
    if (!ok) {
      setSocialLoading(false);
      return;
    }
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
          setErrorBanner(friendlyFirebaseError(redirectErr));
        }
      } else {
        setErrorBanner(friendlyFirebaseError(err));
      }
    } finally {
      setSocialLoading(false);
    }
  };

  const showDemoBtn =
    import.meta.env.VITE_E2E_MODE === 'true' ||
    (typeof window !== 'undefined' &&
      (window.location.search.includes('demo=1') || window.location.search.includes('e2e=1')));

  return (
    <div className="sbf-auth-page" data-testid="sbf-auth-page">
      <div className="sbf-auth-card" role="main" aria-labelledby="sbf-auth-heading">
        <nav aria-label="Back navigation" className="sbf-auth-back-nav">
          <Link to="/" className="sbf-auth-back-link">
            <ChevronLeft size={16} /> Back to Ummah Sync
          </Link>
        </nav>

        <div className="sbf-auth-header">
          <BrandLogo size={54} rounded={14} />
          <h1 id="sbf-auth-heading">Welcome to Ummah Sync</h1>
          <p className="sbf-auth-lead">
            Use one private <strong>@git-pub.space</strong> SBF Account across all SBF Consultancy
            apps — or sign in below with Email, Phone + PIN, or quick sign-in.
          </p>
        </div>

        {errorBanner && (
          <div className="sbf-auth-error" role="alert" data-testid="sbf-auth-error">
            <AlertCircle size={17} aria-hidden="true" />
            <span>{errorBanner}</span>
            <button
              type="button"
              className="sbf-auth-error-close"
              aria-label="Dismiss error"
              onClick={() => setErrorBanner('')}
            >
              ×
            </button>
          </div>
        )}

        {/* Primary: Sign in with SBF Account (unified sign-in & sign-up) */}
        <div className="sbf-auth-actions">
          <SignInWithSbfButton
            variant="signin"
            next="/app"
            onBeforeRedirect={() => {
              if (!isLocalHost && !turnstileToken) {
                setErrorBanner('Please complete the quick security check below before signing in.');
                return false;
              }
              return true;
            }}
          />
        </div>

        <TurnstileWidget
          onVerify={(tok) => { setTurnstileToken(tok); setErrorBanner(''); }}
          onExpire={() => setTurnstileToken('')}
          onError={() => setTurnstileToken('')}
        />

        <div className="sbf-auth-divider" aria-hidden="true">
          <span>or sign in directly</span>
        </div>

        {/* Direct Email & Phone + PIN methods (Firebase Auth) */}
        <div className="sbf-method-tabs" role="tablist" aria-label="Direct sign-in method">
          <button
            type="button"
            role="tab"
            aria-selected={authMethod === 'email'}
            className={`sbf-method-tab ${authMethod === 'email' ? 'active' : ''}`}
            onClick={() => { setAuthMethod('email'); setErrorBanner(''); }}
          >
            <Mail size={15} /> Email
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={authMethod === 'phone'}
            className={`sbf-method-tab ${authMethod === 'phone' ? 'active' : ''}`}
            onClick={() => { setAuthMethod('phone'); setErrorBanner(''); }}
          >
            <Phone size={15} /> Phone + PIN
          </button>
        </div>

        {authMethod === 'email' ? (
          <form onSubmit={handleEmailAuth} className="sbf-direct-form" data-testid="email-auth-form">
            <input
              type="email"
              placeholder="Email Address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="sbf-input"
            />
            <input
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="sbf-input"
            />
            <button type="submit" disabled={loading} className="sbf-direct-submit" data-testid="email-submit-btn">
              {loading ? 'Please wait...' : isRegistering ? 'Create Account with Email' : 'Sign In with Email'}
            </button>
          </form>
        ) : (
          <form onSubmit={handlePhoneAuth} className="sbf-direct-form" data-testid="phone-auth-form">
            <input
              type="tel"
              placeholder="Phone Number (e.g. +923001234567)"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
              className="sbf-input"
            />
            <input
              type="password"
              inputMode="numeric"
              placeholder="PIN (6–8 digits)"
              maxLength={8}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              required
              className="sbf-input"
            />
            <button type="submit" disabled={loading} className="sbf-direct-submit" data-testid="phone-submit-btn">
              {loading ? 'Please wait...' : isRegistering ? 'Create Account with Phone + PIN' : 'Sign In with Phone + PIN'}
            </button>
          </form>
        )}

        <div className="sbf-direct-row">
          <button
            type="button"
            className="sbf-link-btn"
            data-testid="toggle-register-mode"
            onClick={() => { setIsRegistering((v) => !v); setErrorBanner(''); }}
          >
            {isRegistering ? 'Already have an account? Sign in' : 'Need an account? Create one here'}
          </button>
        </div>

        <button
          type="button"
          data-testid="google-auth-btn"
          className="sbf-social-btn"
          onClick={handleQuickSocialAuth}
          disabled={loading || socialLoading}
        >
          <Lock size={15} aria-hidden="true" />
          <span>{socialLoading ? 'Connecting...' : 'Quick Sign-In with Existing Account'}</span>
        </button>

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

        <div className="sbf-auth-trust">
          <ShieldCheck size={15} aria-hidden="true" />
          <span>Protected by SBF Consultancy (Pvt.) Ltd. • Device &amp; Cloud Backup Ready</span>
        </div>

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
