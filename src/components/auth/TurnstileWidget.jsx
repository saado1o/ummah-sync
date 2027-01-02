import React, { useEffect, useRef, useState } from 'react';
import { ShieldCheck } from 'lucide-react';

const TURNSTILE_SCRIPT_ID = 'cf-turnstile-api-script';
const TURNSTILE_SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const DEFAULT_SITE_KEY = '0x4AAAAAAHNk7qluBBQRxVd5';

export default function TurnstileWidget({ onVerify, onExpire, onError, theme = 'auto' }) {
  const containerRef = useRef(null);
  const widgetIdRef = useRef(null);
  const [status, setStatus] = useState('loading'); // loading | ready | verified | error

  const siteKey = (import.meta.env.VITE_TURNSTILE_SITE_KEY || DEFAULT_SITE_KEY).trim();

  useEffect(() => {
    if (typeof window === 'undefined' || !containerRef.current) return undefined;
    let active = true;

    const mountWidget = () => {
      if (!active || !containerRef.current || !window.turnstile) return;
      if (widgetIdRef.current !== null) return;
      try {
        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey: siteKey,
          theme,
          callback: (token) => {
            if (!active) return;
            setStatus('verified');
            onVerify?.(token);
          },
          'expired-callback': () => {
            if (!active) return;
            setStatus('ready');
            onExpire?.();
          },
          'error-callback': () => {
            if (!active) return;
            setStatus('error');
            onError?.();
          },
        });
        setStatus('ready');
      } catch {
        setStatus('error');
      }
    };

    if (window.turnstile) {
      mountWidget();
    } else {
      let script = document.getElementById(TURNSTILE_SCRIPT_ID);
      if (!script) {
        script = document.createElement('script');
        script.id = TURNSTILE_SCRIPT_ID;
        script.src = TURNSTILE_SCRIPT_SRC;
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
      }
      script.addEventListener('load', mountWidget);
      return () => {
        active = false;
        script?.removeEventListener('load', mountWidget);
        if (widgetIdRef.current !== null && window.turnstile?.remove) {
          try { window.turnstile.remove(widgetIdRef.current); } catch { /* ignore */ }
          widgetIdRef.current = null;
        }
      };
    }

    return () => {
      active = false;
      if (widgetIdRef.current !== null && window.turnstile?.remove) {
        try { window.turnstile.remove(widgetIdRef.current); } catch { /* ignore */ }
        widgetIdRef.current = null;
      }
    };
  }, [siteKey, theme, onVerify, onExpire, onError]);

  return (
    <div className="sbf-turnstile-wrap" data-testid="turnstile-container">
      <div className="sbf-turnstile-label">
        <ShieldCheck size={14} aria-hidden="true" />
        <span>
          {status === 'verified' ? 'Human verification complete' : 'Automated Bot Protection'}
        </span>
      </div>
      <div
        ref={containerRef}
        className="sbf-turnstile-box"
        data-testid="turnstile-widget"
        data-sitekey={siteKey}
      />
    </div>
  );
}
