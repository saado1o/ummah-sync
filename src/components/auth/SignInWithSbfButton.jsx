import React, { useState } from 'react';
import { startSbfAuth } from '../../services/sbfAuth';

/**
 * One primary SBF Account button for both sign-in and sign-up.
 * Like "Continue with Google", it opens the SBF Account flow where an
 * existing account signs in and a new user can create an account.
 */
export default function SignInWithSbfButton({
  variant = 'signin',
  next = '/app',
  remember = true,
  disabled = false,
  onBeforeRedirect,
  className = '',
}) {
  const [redirecting, setRedirecting] = useState(false);
  const label = 'Continue with SBF Account';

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
    startSbfAuth('signin', next, remember);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={disabled || redirecting}
      aria-busy={redirecting}
      aria-label={label}
      data-testid="sbf-signin-btn"
      className={`sbf-btn ${className}`.trim()}
    >
      {redirecting ? (
        <span className="sbf-btn-spinner" aria-hidden="true" />
      ) : (
        <span className="sbf-btn-logo-wrap" aria-hidden="true">
          <img
            src="/sbf-consultancy-mark.png"
            alt=""
            className="sbf-btn-logo"
            width="22"
            height="22"
          />
        </span>
      )}
      <span>{redirecting ? 'Connecting to SBF Account...' : label}</span>
    </button>
  );
}
