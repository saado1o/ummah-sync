import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Smartphone,
  Monitor,
  Apple,
  Globe,
  Download as DownloadIcon,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';

const DOWNLOAD_CONTACT_PATH = '/contact';
const WINDOWS_STORE_URL = 'https://apps.microsoft.com/detail/9PLLK7HGTDHM';
const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=space.ummahsync.app';

function detectOS() {
  if (typeof navigator === 'undefined') return 'web';
  const ua = navigator.userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return 'ios';
  if (/android/.test(ua)) return 'android';
  if (/macintosh|mac os x/.test(ua)) return 'macos';
  if (/win/.test(ua)) return 'windows';
  return 'web';
}

const Download = () => {
  const [detected, setDetected] = useState('web');
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [pwaStatus, setPwaStatus] = useState('');

  useEffect(() => {
    setDetected(detectOS());
    const handler = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallPwa = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      setPwaStatus(outcome === 'accepted' ? 'Ummah Sync has been added to your device!' : 'Install cancelled.');
      setDeferredPrompt(null);
    } else {
      setPwaStatus('Open your browser menu and tap "Install Ummah Sync" or "Add to Home Screen".');
    }
  };

  const platforms = [
    {
      id: 'windows',
      title: 'PC — Windows',
      badge: 'Windows Desktop App',
      icon: Monitor,
      desc: 'A fast, lightweight desktop app for Windows computers with desktop notifications, dark mode, and full voice & video calling.',
      reqs: ['Works on Windows 10 & Windows 11', 'Quick one-click installer', 'Uses very little memory'],
      href: WINDOWS_STORE_URL,
      cta: 'Download for Windows',
    },
    {
      id: 'macos',
      title: 'Mac — macOS',
      badge: 'Mac Desktop App',
      icon: Apple,
      desc: 'Built for Apple Silicon Macs running macOS 13 or newer, with crisp notifications, dark mode, and smooth calling.',
      reqs: ['Works on macOS 13 and newer (Apple Silicon)', 'Optimized for M-series MacBooks & iMacs', 'Easy drag-to-Applications install'],
      href: DOWNLOAD_CONTACT_PATH,
      cta: 'Download for Mac',
    },
    {
      id: 'android',
      title: 'Android',
      badge: 'Android App',
      icon: Smartphone,
      desc: 'Stay in touch on the go with instant voice notes, clear calls, mosque channels, PIN lock, and built-in Pak-LLM AI.',
      reqs: ['Works on Android 8.0 and newer', 'Simple permission setup after install', 'Fast & battery friendly'],
      href: PLAY_STORE_URL,
      cta: 'Download for Android',
    },
    {
      id: 'ios',
      title: 'iOS — iPhone & iPad',
      badge: 'iPhone & iPad App',
      icon: Smartphone,
      desc: 'Designed for iPhone and iPad with clear voice & video calls, easy photo sharing, and private chats that stay in sync.',
      reqs: ['Works on iOS 15 and newer', 'Great on both iPhone and iPad screens', 'Built-in privacy controls'],
      href: DOWNLOAD_CONTACT_PATH,
      cta: 'Get App for iPhone & iPad',
    },
    {
      id: 'web',
      title: 'Web App (No Download Needed)',
      badge: 'Instant Access',
      icon: Globe,
      desc: 'Start messaging immediately in Chrome, Safari, Edge, or Firefox at ummah-sync.space/app — or add it to your home screen in one tap.',
      reqs: ['Works in any modern web browser', 'Always up to date automatically', 'Great for quick access on any screen'],
      isWeb: true,
    },
  ];

  return (
    <div className="legal-page">
      <header className="legal-hero">
        <div className="container">
          <div className="legal-badge">
            <ShieldCheck size={16} />
            <span>Free Apps for Every Phone &amp; Computer</span>
          </div>
          <h1>Download Ummah Sync for iOS, Android, PC &amp; Mac</h1>
          <p className="legal-subtitle">
            Stay connected privately across all your devices with synced chats, clear calls, and
            helpful Pak-LLM AI. A project of <strong>SBF Consultancy (Pvt.) Ltd.</strong>
          </p>
        </div>
      </header>

      <div className="container" style={{ padding: '2rem 1.5rem 0' }}>
        <div className="download-grid">
          {platforms.map((p) => {
            const Icon = p.icon;
            const isRec = detected === p.id;
            return (
              <section
                key={p.id}
                id={p.id}
                className={`platform-card ${isRec ? 'recommended' : ''}`}
                data-testid={`platform-${p.id}`}
              >
                <span className="platform-badge">
                  {isRec ? `Best for Your Device • ${p.badge}` : p.badge}
                </span>
                <div className="hub-card-icon">
                  <Icon size={24} />
                </div>
                <h2 style={{ margin: 0, fontSize: '1.3rem', color: '#022c22' }}>{p.title}</h2>
                <p style={{ margin: 0, color: '#3b554c', fontSize: '0.93rem', lineHeight: 1.6 }}>
                  {p.desc}
                </p>
                <div className="platform-meta">
                  {p.reqs.map((r) => (
                    <span key={r} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <CheckCircle2 size={14} color="#059669" /> {r}
                    </span>
                  ))}
                </div>

                <div style={{ marginTop: 'auto', paddingTop: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                  {p.isWeb ? (
                    <>
                      <Link to="/app" className="btn-primary" style={{ textAlign: 'center' }}>
                        Launch Web App
                      </Link>
                      <button type="button" className="btn-secondary" onClick={handleInstallPwa}>
                        Add to Home Screen
                      </button>
                      {pwaStatus && (
                        <small style={{ color: '#022c22', fontWeight: 600 }}>{pwaStatus}</small>
                      )}
                    </>
                  ) : (
                    <a
                      href={p.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-primary"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 8,
                        textDecoration: 'none',
                      }}
                    >
                      <DownloadIcon size={16} /> {p.cta}
                    </a>
                  )}
                </div>
              </section>
            );
          })}
        </div>

        <div className="legal-article" style={{ marginTop: '2.25rem' }}>
          <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ShieldCheck size={22} /> Official Downloads Only
          </h2>
          <p>
            Every official Ummah Sync app for <strong>Windows</strong>, <strong>Mac</strong>,{' '}
            <strong>Android</strong>, and <strong>iPhone &amp; iPad</strong> is published directly
            by <strong>SBF Consultancy (Pvt.) Ltd.</strong> For your safety, always download Ummah
            Sync from <code>ummah-sync.space/download</code>.
          </p>
        </div>
      </div>
    </div>
  );
};

export default Download;
