import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ShieldCheck, Sparkles } from 'lucide-react';
import { auth } from '../../firebase';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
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

export default function Login({ onDemoLogin }) {
  const [authMethod, setAuthMethod] = useState('email');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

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

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'center', margin: '1.15rem 0 0', color: '#4b635a', fontSize: '0.76rem' }}>
          <ShieldCheck size={14} color="#075E54" />
          <span>Private sign-in — no third-party social login or ad trackers.</span>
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
