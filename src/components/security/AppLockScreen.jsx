import React, { useState, useEffect } from 'react';
import { Lock, ShieldCheck, AlertTriangle, LogOut } from 'lucide-react';
import BrandLogo from '../BrandLogo';
import { verifyAppLockPin, getAppLockConfig } from '../../services/appLock';

export default function AppLockScreen({ uid, displayName, onUnlock, onSignOut }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    const cfg = getAppLockConfig(uid);
    if (cfg.lockoutUntil > Date.now()) {
      setCooldown(Math.ceil((cfg.lockoutUntil - Date.now()) / 1000));
    }
  }, [uid]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (cooldown > 0 || verifying) return;
    setVerifying(true);
    setError('');
    try {
      const res = await verifyAppLockPin(uid, pin);
      if (res.ok) {
        setPin('');
        setError('');
        onUnlock();
      } else {
        setError(res.error || 'Incorrect PIN.');
        if (res.lockoutSeconds > 0) setCooldown(res.lockoutSeconds);
        setPin('');
      }
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="modal-overlay applock-overlay" data-testid="applock-screen">
      <div className="modal-card applock-card" data-testid="twofa-lock-screen">
        <div className="applock-badge">
          <BrandLogo size={44} rounded={12} />
          <span className="applock-shield"><ShieldCheck size={14} /> NIST / OWASP App-Lock</span>
        </div>
        <div className="applock-title-row">
          <Lock size={22} />
          <h3>Ummah Sync is Locked</h3>
        </div>
        <p className="modal-hint">
          Signed in as <strong>{displayName}</strong>. Enter your PIN to unlock your encrypted chats.
        </p>

        <form onSubmit={handleSubmit} className="applock-form">
          <input
            type="password"
            aria-label="2FA Unlock PIN"
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="Enter 4–8 digit PIN"
            maxLength={8}
            value={pin}
            disabled={cooldown > 0 || verifying}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
            data-testid="applock-pin-input"
            autoFocus
          />

          {error && (
            <div className="applock-error" role="alert" data-testid="applock-error">
              <AlertTriangle size={15} />
              <span>{cooldown > 0 ? `Locked out for ${cooldown}s due to failed attempts.` : error}</span>
            </div>
          )}

          <button
            type="submit"
            className="btn-primary applock-submit"
            disabled={cooldown > 0 || verifying || pin.length < 4}
            data-testid="applock-unlock-btn"
          >
            {cooldown > 0 ? `Wait ${cooldown}s` : verifying ? 'Verifying...' : 'Unlock Workspace'}
          </button>
        </form>

        <div className="applock-footer">
          <span>PBKDF2-SHA256 salted verifier • Zero plaintext storage</span>
          {onSignOut && (
            <button type="button" className="btn-text-danger" onClick={onSignOut}>
              <LogOut size={14} /> Sign Out
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
