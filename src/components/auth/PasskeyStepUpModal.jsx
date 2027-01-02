import React from 'react';
import { ShieldCheck, X } from 'lucide-react';
import PasskeyProviderMenu from './PasskeyProviderMenu';

const FEATURE_LABELS = {
  'donation-and-zakat-ledger': {
    title: 'Verify Zakat & Donation Ledger Action',
    badge: 'AAL3 Transaction Step-Up',
    desc: 'Confirm with SBF Passkey before disbursing funds, approving payouts, or exporting ledger records.',
  },
  'organization-verification': {
    title: 'Verify Masjid / NGO Approval',
    badge: 'AAL3 Organization Admin',
    desc: 'Confirm with SBF Passkey before approving official organization verification.',
  },
  'community-admin': {
    title: 'Verify Community Admin Action',
    badge: 'AAL3 Admin Step-Up',
    desc: 'Confirm with SBF Passkey before changing moderator/admin roles or community security settings.',
  },
  'messaging-encryption-key': {
    title: 'Verify Encryption Key Action',
    badge: 'AAL3 Key Protection',
    desc: 'Confirm with SBF Passkey before rotating or exporting your encrypted messaging keys.',
  },
};

export default function PasskeyStepUpModal({
  open,
  feature,
  purpose,
  actionLabel,
  onClose,
  onVerified,
}) {
  if (!open || !feature) return null;
  const meta = FEATURE_LABELS[feature] || {
    title: 'SBF Passkey Verification Required',
    badge: 'AAL3 Step-Up',
    desc: 'Please verify with SBF Passkey to continue.',
  };

  return (
    <div
      className="modal-overlay sbf-stepup-overlay"
      data-testid="sbf-stepup-modal"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="sbf-stepup-heading"
    >
      <div className="modal-sheet sbf-stepup-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header feature-modal-header">
          <span className="feature-modal-icon" style={{ background: 'rgba(16, 185, 129, 0.16)', color: '#10b981' }}>
            <ShieldCheck size={19} />
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <span className="sbf-stepup-badge">{meta.badge}</span>
            <h3 id="sbf-stepup-heading">{actionLabel || meta.title}</h3>
            <p className="feature-modal-sub">{meta.desc}</p>
          </div>
          <button
            type="button"
            className="feature-close-btn"
            aria-label="Close passkey verification"
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </div>

        <div className="modal-body" style={{ padding: '16px 18px 20px' }}>
          <PasskeyProviderMenu
            feature={feature}
            purpose={purpose}
            title="Confirm with SBF Passkey"
            subtitle="Choose SBF Passkey (recommended), Google Passkey, or Microsoft Passkey."
            onVerified={(result) => {
              onVerified?.(result);
              onClose?.();
            }}
          />
        </div>
      </div>
    </div>
  );
}
