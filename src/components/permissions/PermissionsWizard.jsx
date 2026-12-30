import React, { useEffect, useState } from 'react';
import {
  Bell, Mic, Camera, HardDrive, Users, RefreshCw,
  ShieldCheck, CheckCircle2, XCircle, HelpCircle, X,
} from 'lucide-react';
import BrandLogo from '../BrandLogo';
import {
  PERMISSION_CATALOG,
  detectRuntimePlatform,
  getAllPermissionStatuses,
  requestSinglePermission,
  markPermissionOnboardingComplete,
} from '../../services/permissions';

const ICON_MAP = {
  notifications: Bell,
  microphone: Mic,
  camera: Camera,
  storage: HardDrive,
  contacts: Users,
  backgroundSync: RefreshCw,
};

export default function PermissionsWizard({ open, onClose }) {
  const [statuses, setStatuses] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [platform] = useState(() => detectRuntimePlatform());

  useEffect(() => {
    if (!open) return;
    let mounted = true;
    getAllPermissionStatuses().then((s) => {
      if (mounted) setStatuses(s);
    });
    return () => { mounted = false; };
  }, [open]);

  if (!open) return null;

  const handleRequest = async (id) => {
    setBusyId(id);
    const next = await requestSinglePermission(id);
    setStatuses((prev) => ({ ...prev, [id]: next }));
    setBusyId(null);
  };

  const handleAllowRecommended = async () => {
    for (const item of PERMISSION_CATALOG.filter((p) => p.recommended)) {
      if (statuses[item.id] !== 'granted') {
        await handleRequest(item.id);
      }
    }
  };

  const handleFinish = () => {
    markPermissionOnboardingComplete();
    onClose?.();
  };

  const renderStatusPill = (state) => {
    if (state === 'granted') {
      return (
        <span className="perm-pill granted">
          <CheckCircle2 size={13} /> Allowed
        </span>
      );
    }
    if (state === 'denied') {
      return (
        <span className="perm-pill denied">
          <XCircle size={13} /> Denied
        </span>
      );
    }
    return (
      <span className="perm-pill prompt">
        <HelpCircle size={13} /> {state === 'optional' ? 'Optional' : 'Not Set'}
      </span>
    );
  };

  return (
    <div className="modal-overlay" data-testid="permissions-wizard-overlay" onClick={handleFinish}>
      <div
        className="modal-sheet permissions-sheet"
        data-testid="permissions-wizard"
        role="dialog"
        aria-modal="true"
        aria-labelledby="permissions-wizard-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header" style={{ background: '#022c22', color: '#ffffff' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <BrandLogo size={32} rounded={8} />
            <div>
              <h3 id="permissions-wizard-title" style={{ margin: 0, color: '#ffffff', fontSize: '1.08rem' }}>
                App Permissions Setup
              </h3>
              <div style={{ fontSize: '0.74rem', color: '#a7f3d0' }}>
                Detected Platform: {platform}
              </div>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close permissions setup"
            style={{ marginLeft: 'auto', color: '#ffffff' }}
            onClick={handleFinish}
          >
            <X size={20} />
          </button>
        </div>

        <div className="modal-body" style={{ maxHeight: '72dvh', overflowY: 'auto' }}>
          <div className="legal-callout" style={{ margin: '0 0 0.75rem', fontSize: '0.84rem' }}>
            Just like WhatsApp &amp; Telegram, Ummah Sync requests only the permissions needed for
            encrypted calls, voice notes, notifications, and offline E2EE keys. You stay in full
            control and can change these anytime in Settings.
          </div>

          <div className="permissions-list">
            {PERMISSION_CATALOG.map((perm) => {
              const Icon = ICON_MAP[perm.id] || ShieldCheck;
              const state = statuses[perm.id] || 'prompt';
              const isBusy = busyId === perm.id;
              return (
                <div key={perm.id} className="perm-row" data-testid={`perm-row-${perm.id}`}>
                  <div className="perm-icon">
                    <Icon size={19} />
                  </div>
                  <div className="perm-content">
                    <div className="perm-title-line">
                      <strong>{perm.title}</strong>
                      {renderStatusPill(state)}
                    </div>
                    <p>{perm.requiredFor}</p>
                    <small>{perm.privacyNote}</small>
                  </div>
                  <button
                    type="button"
                    data-testid={`perm-allow-${perm.id}`}
                    className="perm-action-btn"
                    disabled={isBusy || state === 'granted'}
                    onClick={() => handleRequest(perm.id)}
                  >
                    {isBusy ? '...' : state === 'granted' ? 'Enabled' : 'Allow'}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="permissions-footer-actions">
            <button
              type="button"
              data-testid="perm-allow-recommended"
              className="modal-btn"
              style={{ flex: 1 }}
              onClick={handleAllowRecommended}
            >
              Allow Recommended
            </button>
            <button
              type="button"
              data-testid="perm-continue-btn"
              className="btn-secondary"
              style={{ flex: 1, color: '#022c22', borderColor: '#059669', background: '#ecfdf5' }}
              onClick={handleFinish}
            >
              Continue to Ummah Sync
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
