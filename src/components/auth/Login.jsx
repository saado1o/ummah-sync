import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ShieldCheck, Sparkles, AlertCircle, Lock, CheckCircle2 } from 'lucide-react';
import BrandLogo from '../BrandLogo';
import SignInWithSbfButton from './SignInWithSbfButton';
import { friendlySbfAuthError } from '../../services/sbfAuth';

export default function Login({ onDemoLogin }) {
  const [errorBanner, setErrorBanner] = useState('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const errCode = params.get('auth_error');
    if (errCode) {
      setErrorBanner(friendlySbfAuthError(errCode));
    }
  }, []);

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
            Use one private <strong>@git-pub.space</strong> account across all SBF Consultancy
            apps — no extra passwords, no ad tracking.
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

        <div className="sbf-auth-actions">
          <SignInWithSbfButton variant="signin" next="/app" />
          <SignInWithSbfButton variant="signup" next="/app" />
        </div>

        <ul className="sbf-auth-benefits" aria-label="Account privacy highlights">
          <li>
            <Lock size={15} aria-hidden="true" />
            <span>Private encrypted messaging, group calls &amp; App-Lock protection</span>
          </li>
          <li>
            <Sparkles size={15} aria-hidden="true" />
            <span>Built-in Pak-LLM AI assistant with Private AI Mode</span>
          </li>
          <li>
            <CheckCircle2 size={15} aria-hidden="true" />
            <span>One unified SBF Account — zero ads, zero tracking</span>
          </li>
        </ul>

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
          <span>Protected by SBF Consultancy (Pvt.) Ltd. Account Security</span>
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
