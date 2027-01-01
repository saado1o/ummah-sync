import React, { useState } from 'react';
import { startSbfAuth } from '../../services/sbfAuth';

function SbfShieldGlobeIcon({ size = 20 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="sbf-btn-emblem"
    >
      <path
        d="M12 2.5L4.5 5.6V11.4C4.5 16.3 7.7 20.6 12 22C16.3 20.6 19.5 16.3 19.5 11.4V5.6L12 2.5Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="11.5" r="4" stroke="currentColor" strokeWidth="1.5" />
      <path d="M8.3 11.5H15.7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path
        d="M12 7.5C13.3 8.8 13.8 10.1 13.8 11.5C13.8 12.9 13.3 14.2 12 15.5C10.7 14.2 10.2 12.9 10.2 11.5C10.2 10.1 10.7 8.8 12 7.5Z"
        stroke="currentColor"
        strokeWidth="1.4"
      />
    </svg>
  );
}

export default function SignInWithSbfButton({
  variant = 'signin',
  next = '/app',
  disabled = false,
  onBeforeRedirect,
  className = '',
}) {
  const [redirecting, setRedirecting] = useState(false);
  const isSignup = variant === 'signup';
  const label = isSignup ? 'Create Free SBF Account' : 'Continue with SBF Account';
  const loadingLabel = isSignup ? 'Opening SBF Account Setup...' : 'Connecting to SBF Account...';

  const handleClick = () => {
    if (disabled || redirecting) return;
    setRedirecting(true);
    if (typeof onBeforeRedirect === 'function') {
      const proceed = onBeforeRedirect(variant);
      if (proceed === false) {
        setRedirecting(false);
        return;
      }
    }
    startSbfAuth(variant, next);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={disabled || redirecting}
      aria-busy={redirecting}
      aria-label={label}
      data-testid={isSignup ? 'sbf-signup-btn' : 'sbf-signin-btn'}
      className={`sbf-btn ${isSignup ? 'sbf-btn--signup' : 'sbf-btn--signin'} ${className}`.trim()}
    >
      {redirecting ? (
        <span className="sbf-btn-spinner" aria-hidden="true" />
      ) : (
        <SbfShieldGlobeIcon size={20} />
      )}
      <span>{redirecting ? loadingLabel : label}</span>
    </button>
  );
}
