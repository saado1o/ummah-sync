import React, { useState, useEffect, useRef } from 'react';
import { ShieldCheck, KeyRound, Copy, Check, Loader2, AlertCircle } from 'lucide-react';
import {
  loadSbfPasskeySdk,
  createPasskeySession,
  pollPasskeySession,
  verifyPasskeyAssertionOnServer,
  SBF_PASSKEY_PRODUCT_ID,
  SBF_PASSKEY_PRODUCT_NAME,
} from '../../services/sbfPasskey';

const PROVIDERS = [
  {
    id: 'sbf-passkey',
    name: 'SBF Passkey',
    subtitle: 'SBF Authenticator • Instant approval code',
    recommended: true,
    badge: 'Recommended',
  },
  {
    id: 'google-passkey',
    name: 'Google Passkey',
    subtitle: 'Google Password Manager & Android',
    recommended: false,
  },
  {
    id: 'microsoft-passkey',
    name: 'Microsoft Passkey',
    subtitle: 'Windows Hello & Microsoft Authenticator',
    recommended: false,
  },
];

export default function PasskeyProviderMenu({
  feature = 'member-login',
  purpose = 'login',
  remember = true,
  title = 'Sign in with a Passkey',
  subtitle = 'Fast, phishing-resistant hardware verification for Ummah Sync.',
  onVerified,
  onError,
}) {
  const [activeProvider, setActiveProvider] = useState(null);
  const [session, setSession] = useState(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [localError, setLocalError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const pollRef = useRef(null);

  useEffect(() => {
    loadSbfPasskeySdk();
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  const stopPolling = () => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  const completeVerification = async (assertionToken, providerId) => {
    setBusy(true);
    setLocalError('');
    setStatusMsg('Verifying passkey cryptographically on Ummah Sync server…');
    try {
      const verified = await verifyPasskeyAssertionOnServer({
        token: assertionToken,
        feature,
        purpose,
        provider: providerId,
        remember,
      });
      stopPolling();
      setStatusMsg('Passkey verified.');
      onVerified?.(verified);
    } catch (err) {
      const msg = err?.message || 'Passkey verification failed.';
      setLocalError(msg);
      onError?.(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleSelectProvider = async (providerId) => {
    if (busy) return;
    stopPolling();
    setActiveProvider(providerId);
    setLocalError('');
    setStatusMsg('');
    setBusy(true);

    try {
      // Attempt hosted SBF Passkey SDK first when available
      const sdk = await loadSbfPasskeySdk();
      if (sdk && typeof sdk.authenticate === 'function') {
        const sdkResult = await sdk.authenticate({
          productId: SBF_PASSKEY_PRODUCT_ID,
          productName: SBF_PASSKEY_PRODUCT_NAME,
          feature,
          purpose,
          provider: providerId,
        });
        if (sdkResult?.assertionToken || sdkResult?.token) {
          await completeVerification(sdkResult.assertionToken || sdkResult.token, providerId);
          return;
        }
      }

      // Create broker session (produces SBF-XXXX-XXXX approval code for SBF Authenticator)
      const created = await createPasskeySession({ feature, purpose, provider: providerId });
      setSession(created);
      setBusy(false);

      if (created.assertionToken) {
        await completeVerification(created.assertionToken, providerId);
        return;
      }

      setStatusMsg(
        providerId === 'sbf-passkey'
          ? 'Open SBF Authenticator and approve this code to continue.'
          : `Confirm the passkey prompt in ${providerId === 'google-passkey' ? 'Google Passkey' : 'Microsoft Passkey'}.`
      );

      // Poll broker status every 2.5s up to 2 minutes
      let ticks = 0;
      pollRef.current = setInterval(async () => {
        ticks += 1;
        if (ticks > 48) {
          stopPolling();
          return;
        }
        const polled = await pollPasskeySession(created.sessionId);
        if (polled?.status === 'approved' && (polled.assertionToken || polled.token)) {
          stopPolling();
          await completeVerification(polled.assertionToken || polled.token, providerId);
        } else if (polled?.status === 'denied' || polled?.status === 'expired') {
          stopPolling();
          const msg = 'Passkey approval was cancelled or expired. Please try again.';
          setLocalError(msg);
          onError?.(msg);
        }
      }, 2500);
    } catch (err) {
      const msg = err?.message || 'Could not start passkey verification.';
      setLocalError(msg);
      onError?.(msg);
      setBusy(false);
    }
  };

  const handleCopyCode = async () => {
    if (!session?.approvalCode) return;
    try {
      await navigator.clipboard.writeText(session.approvalCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <section
      className="sbf-passkey-menu"
      data-testid={`passkey-provider-menu-${feature}`}
      aria-label="Passkey Provider Menu"
    >
      <div className="sbf-passkey-menu-head">
        <span className="sbf-passkey-menu-icon" aria-hidden="true">
          <KeyRound size={16} />
        </span>
        <div className="sbf-passkey-menu-titles">
          <strong>{title}</strong>
          <span>{subtitle}</span>
        </div>
      </div>

      <div className="sbf-passkey-provider-list" role="group" aria-label="Choose passkey provider">
        {PROVIDERS.map((p) => {
          const isSelected = activeProvider === p.id;
          return (
            <button
              key={p.id}
              type="button"
              data-testid={`passkey-provider-${p.id}`}
              className={`sbf-passkey-provider-btn ${p.recommended ? 'recommended' : ''} ${isSelected ? 'active' : ''}`}
              disabled={busy}
              onClick={() => handleSelectProvider(p.id)}
            >
              <span className="sbf-passkey-provider-mark" aria-hidden="true">
                {p.id === 'sbf-passkey' ? (
                  <ShieldCheck size={18} />
                ) : (
                  <KeyRound size={17} />
                )}
              </span>
              <span className="sbf-passkey-provider-copy">
                <span className="sbf-passkey-provider-name">
                  {p.name}
                  {p.badge && <em className="sbf-passkey-rec-badge">{p.badge}</em>}
                </span>
                <small>{p.subtitle}</small>
              </span>
              {busy && isSelected && <Loader2 size={16} className="spin" aria-hidden="true" />}
            </button>
          );
        })}
      </div>

      {session?.approvalCode && (
        <div className="sbf-passkey-code-box" data-testid="sbf-passkey-approval-box" role="status">
          <div className="sbf-passkey-code-meta">
            <span>SBF Authenticator Approval Code</span>
            <small>Product: {SBF_PASSKEY_PRODUCT_NAME}</small>
          </div>
          <div className="sbf-passkey-code-row">
            <code data-testid="sbf-passkey-approval-code">{session.approvalCode}</code>
            <button
              type="button"
              className="sbf-passkey-copy-btn"
              onClick={handleCopyCode}
              aria-label="Copy approval code"
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          {statusMsg && <p className="sbf-passkey-status-msg">{statusMsg}</p>}
        </div>
      )}

      {localError && (
        <div className="sbf-passkey-error" data-testid="sbf-passkey-error" role="alert">
          <AlertCircle size={15} aria-hidden="true" />
          <span>{localError}</span>
        </div>
      )}
    </section>
  );
}
