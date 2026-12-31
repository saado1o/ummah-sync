import React from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck, Lock, Globe, Sparkles, Zap, Smartphone,
  CheckCheck, Radio, ArrowRight, HelpCircle, ChevronRight,
} from 'lucide-react';
import BrandLogo from '../components/BrandLogo';
import { SITELINK_DESTINATIONS, PEOPLE_ALSO_ASK } from '../data/seoPaaData';

const Home = () => {
  return (
    <div className="landing-page">
      <section className="hero-section">
        <div className="hero-container">
          <div className="hero-content">
            <div className="hero-eyebrow">
              <Sparkles size={14} />
              <span>Private Messaging • Built-in Pak-LLM AI • Ad-Free</span>
            </div>
            <h1 className="hero-title">
              Private Communal Messaging <br />
              <span>Tailored for the Ummah</span>
            </h1>
            <p className="hero-subtitle">
              Simple, reliable messaging designed for families, mosques, schools, and teams.
              Message, call, and share freely on your phone or computer — with zero ads and zero
              tracking.
            </p>
            <div className="hero-actions">
              <Link to="/app" className="btn-primary">Open Web App</Link>
              <Link to="/download" className="btn-secondary">Download for Phone &amp; Computer</Link>
            </div>
          </div>

          <div className="hero-visual">
            <div className="hero-wa-device" aria-label="Ummah Sync Live Chat Preview">
              <div className="hero-wa-topbar">
                <BrandLogo size={38} rounded={10} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: '0.94rem', color: '#ffffff' }}>
                    Masjid &amp; Family Circle
                  </div>
                  <div style={{ fontSize: '0.73rem', color: '#a7f3d0' }}>
                    Private &amp; Protected • Online
                  </div>
                </div>
                <ShieldCheck size={18} color="#fbbf24" />
              </div>

              <div className="hero-wa-canvas">
                <div className="hero-wa-e2ee-pill">
                  <Lock size={11} /> Only people in this chat can read these messages
                </div>

                <div className="hero-wa-bubble in">
                  <div style={{ fontSize: '0.72rem', color: '#34d399', fontWeight: 700, marginBottom: 3 }}>
                    Imam Tariq
                  </div>
                  <div dir="rtl" className="urdu-text" style={{ fontSize: '0.92rem' }}>
                    السلام علیکم! جمعہ کا خطبہ ان شاء اللہ 1:15 بجے شروع ہوگا۔
                  </div>
                </div>

                <div className="hero-wa-bubble out">
                  <div>@Pak-LLM Please write a polite reminder in English for our community channel.</div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 4, fontSize: '0.68rem', opacity: 0.85, marginTop: 4 }}>
                    12:42 PM <CheckCheck size={13} color="#34d399" />
                  </div>
                </div>

                <div className="hero-wa-bubble ai">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: '0.72rem', color: '#fbbf24', fontWeight: 700, marginBottom: 4 }}>
                    <Sparkles size={12} /> Pak-LLM AI
                  </div>
                  <div>
                    As-salamu alaykum! Jumuah Khutbah starts at 1:15 PM today. Please arrive early
                    for Sunnah prayers. JazakAllah Khair.
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="trust-strip">
        <div className="trust-strip-inner">
          <span className="trust-pill"><Lock size={16} color="#059669" /> Private Encrypted Chats</span>
          <span className="trust-pill"><Sparkles size={16} color="#f59e0b" /> Built-in Pak-LLM AI</span>
          <span className="trust-pill"><Radio size={16} color="#059669" /> Channels &amp; Communities</span>
          <span className="trust-pill"><Smartphone size={16} color="#059669" /> iPhone · Android · PC · Mac</span>
          <span className="trust-pill"><ShieldCheck size={16} color="#059669" /> Zero Ads or Tracking</span>
        </div>
      </div>

      <section className="intro-section">
        <div className="container">
          <div className="section-header">
            <span className="section-label">Why Ummah Sync</span>
            <h2>Built for Privacy, Simplicity, and Community Trust</h2>
            <p>
              Everything you love about everyday messaging — created by{' '}
              <strong>SBF Consultancy (Pvt.) Ltd.</strong> without ads, clutter, or hidden tracking.
            </p>
          </div>

          <div className="feature-grid">
            <div className="feature-card">
              <div className="card-icon"><Lock size={24} /></div>
              <h3>Private by Default</h3>
              <p>Your personal chats stay between you and the people you message. Turn on disappearing messages anytime for extra privacy.</p>
            </div>
            <div className="feature-card">
              <div className="card-icon"><Sparkles size={24} /></div>
              <h3>Helpful Pak-LLM AI</h3>
              <p>Ask Pak-LLM AI privately or tag @Pak-LLM in any chat to translate into Urdu, write polite messages, or summarize long conversations.</p>
            </div>
            <div className="feature-card">
              <div className="card-icon"><Zap size={24} /></div>
              <h3>Fast &amp; Lightweight</h3>
              <p>Messages send instantly, voice notes play smoothly, and search finds any English, Urdu, or Arabic message in a split second.</p>
            </div>
            <div className="feature-card">
              <div className="card-icon"><Globe size={24} /></div>
              <h3>Channels, Groups &amp; Calls</h3>
              <p>Follow mosque announcements, organize study circles in Communities, vote in polls, and make clear voice or video calls.</p>
            </div>
            <div className="feature-card">
              <div className="card-icon"><Smartphone size={24} /></div>
              <h3>Works on Every Device</h3>
              <p>Use Ummah Sync on iPhone, Android, Windows PC, Mac, or any web browser — designed to look great on every screen size.</p>
            </div>
            <div className="feature-card">
              <div className="card-icon"><ShieldCheck size={24} /></div>
              <h3>Clear, Honest Policies</h3>
              <p>We never sell your information, never show ads, and explain our privacy and safety rules in plain, straightforward language.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Quick Sitelinks & People Also Ask (SEO / AEO / GEO Rich Results) */}
      <section className="paa-section" aria-label="People also ask" data-testid="home-paa-section">
        <div className="container">
          <div className="section-header">
            <div className="legal-badge" style={{ margin: '0 auto 0.75rem' }}>
              <HelpCircle size={15} />
              <span>Quick Answers &amp; Popular Links</span>
            </div>
            <h2>People Also Ask About Ummah Sync</h2>
            <p>
              Clear, direct answers about private messaging, group calls, App-Lock, and built-in Pak-LLM AI.
            </p>
          </div>

          <div className="paa-grid">
            {PEOPLE_ALSO_ASK.map((item, idx) => (
              <details key={item.q} className="paa-item" open={idx === 0}>
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>

          <div className="sitelinks-strip" aria-label="Popular Ummah Sync pages" data-testid="home-sitelinks-strip">
            {SITELINK_DESTINATIONS.map((link) => (
              <Link key={link.path} to={link.path} className="sitelink-card">
                <div className="sitelink-card-title">
                  <strong>{link.name}</strong>
                  <ChevronRight size={16} />
                </div>
                <span>{link.description}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="cta-section">
        <div className="container">
          <div className="cta-card">
            <h2>Start Messaging Privately in Seconds</h2>
            <p>
              Open Ummah Sync right in your browser or download the free app for your phone or
              computer.
            </p>
            <div className="cta-btns">
              <Link to="/app" className="btn-light" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                Open Web App <ArrowRight size={16} />
              </Link>
              <Link to="/download" className="btn-outline">Download Free Apps</Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Home;
