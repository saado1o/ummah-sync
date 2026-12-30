import React from 'react';
import { Link } from 'react-router-dom';
import {
  Zap, Lock, Smartphone, Sparkles, ShieldCheck, Globe, ArrowRight,
} from 'lucide-react';

const TechStack = () => {
  const pillars = [
    {
      category: 'Fast & Responsive Everyday Use',
      icon: <Zap className="tech-cat-icon" />,
      points: [
        'Instant message delivery across weak or busy connections',
        'Smooth voice notes with 1x, 1.5x, and 2x playback speed',
        'Quick search across English, Urdu, and Arabic chats',
      ],
    },
    {
      category: 'Private by Design',
      icon: <Lock className="tech-cat-icon" />,
      points: [
        'Messages are locked on your device before they are sent',
        'Optional 60-digit security number check for any chat',
        'Disappearing message timers and 6-digit PIN lock',
      ],
    },
    {
      category: 'Helpful Pak-LLM AI',
      icon: <Sparkles className="tech-cat-icon" />,
      points: [
        'Only responds when you ask directly or tag @Pak-LLM',
        'Natural support for English, Urdu, Arabic & regional languages',
        'Private AI Mode available so sensitive questions are never saved',
      ],
    },
    {
      category: 'Built for Every Device',
      icon: <Smartphone className="tech-cat-icon" />,
      points: [
        'Dedicated apps for iPhone, iPad, Android, Windows PC, and Mac',
        'Instant web access in any modern browser — no setup required',
        'Clean layout tailored for every screen size',
      ],
    },
  ];

  return (
    <div className="landing-page">
      <section className="legal-hero">
        <div className="container" style={{ textAlign: 'center' }}>
          <div className="legal-badge">
            <ShieldCheck size={15} />
            <span>Simple, Reliable &amp; Private — SBF Consultancy (Pvt.) Ltd.</span>
          </div>
          <h1>How Ummah Sync Works</h1>
          <p className="legal-subtitle" style={{ margin: '0 auto' }}>
            We handle the complex work behind the scenes so messaging your family, mosque, or team
            always feels effortless, fast, and private.
          </p>
        </div>
      </section>

      <section className="tech-hero" style={{ paddingTop: '3rem' }}>
        <div className="container">
          <div className="tech-grid">
            {pillars.map((group) => (
              <div key={group.category} className="tech-card">
                <div className="tech-card-header">
                  {group.icon}
                  <h3>{group.category}</h3>
                </div>
                <div className="tech-list">
                  {group.points.map((pt) => (
                    <div key={pt} className="tech-item">
                      <ShieldCheck size={16} className="tech-bullet" />
                      <span>{pt}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="architecture-highlights">
        <div className="container">
          <div className="architecture-grid">
            <div className="arch-card">
              <Zap className="arch-icon" />
              <h3>Built for Speed</h3>
              <p>Lightweight design keeps your battery healthy and your chats opening without lag on older and newer devices alike.</p>
            </div>
            <div className="arch-card">
              <Lock className="arch-icon" />
              <h3>Protected End to End</h3>
              <p>Strong modern encryption and strict safety controls protect your account, calls, and shared media automatically.</p>
            </div>
            <div className="arch-card">
              <Globe className="arch-icon" />
              <h3>Ready for Any Community</h3>
              <p>Whether you are messaging 5 family members or broadcasting to thousands in a mosque channel, Ummah Sync scales smoothly.</p>
            </div>
          </div>
          <div style={{ textAlign: 'center', marginTop: '2.5rem' }}>
            <Link to="/app" className="btn-primary">
              Try Ummah Sync Now <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
};

export default TechStack;
