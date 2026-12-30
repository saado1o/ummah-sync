import React from 'react';
import { Link } from 'react-router-dom';
import {
  Lock, ShieldCheck, KeyRound, Timer, EyeOff, CheckCircle2, ArrowRight,
} from 'lucide-react';

const Security = () => {
  const pillars = [
    {
      icon: Lock,
      title: 'Private Chats Stay Private',
      desc: 'Your personal messages are locked on your device before they are sent, and only unlocked on the device of the person you are messaging.',
    },
    {
      icon: KeyRound,
      title: 'Simple Security Number Check',
      desc: 'Want to double-check a chat? Compare your 60-digit security number with your contact in one tap to confirm nobody is listening in.',
    },
    {
      icon: Timer,
      title: 'Disappearing Messages',
      desc: 'Turn on a timer (from 5 seconds up to 24 hours) so sensitive chats clear themselves automatically after they are read.',
    },
    {
      icon: EyeOff,
      title: 'Pak-LLM AI Only Listens When Asked',
      desc: 'Pak-LLM AI never scans your private conversations. It only responds when you message it directly or tag @Pak-LLM, and you can switch on Private AI Mode anytime.',
    },
    {
      icon: ShieldCheck,
      title: '6-Digit PIN Lock',
      desc: 'Add an extra PIN lock inside Settings so nobody who picks up your phone or computer can open your chats.',
    },
    {
      icon: CheckCircle2,
      title: 'Zero Ads & Zero Data Selling',
      desc: 'We never track your browsing, never show targeted ads, and never sell your phone number, contacts, or message history.',
    },
  ];

  return (
    <div className="legal-page">
      <header className="legal-hero">
        <div className="container">
          <div className="legal-badge">
            <ShieldCheck size={16} />
            <span>Your Privacy Is a Trust (Amanah)</span>
          </div>
          <h1>Security Built on Trust &amp; Simple Controls</h1>
          <p className="legal-subtitle">
            You shouldn&apos;t need to be an engineer to stay safe online. Ummah Sync protects your
            chats and calls automatically — with clear controls you can understand in seconds.
          </p>
        </div>
      </header>

      <div className="container" style={{ padding: '2.5rem 1.5rem 0' }}>
        <div className="hub-grid">
          {pillars.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="hub-card">
                <div className="hub-card-icon">
                  <Icon size={22} />
                </div>
                <h3>{item.title}</h3>
                <p>{item.desc}</p>
              </div>
            );
          })}
        </div>

        <div className="legal-article" style={{ marginTop: '2rem' }}>
          <h2>How Your Messages Stay Protected (In Plain Words)</h2>
          <ol>
            <li>
              <strong>Locked on Your Device:</strong> When you send a message, Ummah Sync locks it
              before it leaves your phone or computer.
            </li>
            <li>
              <strong>Private Delivery:</strong> While traveling over the internet, your message
              looks like unreadable scrambled text to everyone else — including us.
            </li>
            <li>
              <strong>Unlocked Only for Your Contact:</strong> Only the person you messaged has the
              matching key on their device to unlock and read it.
            </li>
            <li>
              <strong>You Control Your Permissions:</strong> Ummah Sync clearly asks before using
              your microphone, camera, or notifications, and you can change your mind anytime in
              Settings.
            </li>
          </ol>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', marginTop: '1.5rem' }}>
            <Link to="/legal/privacy" className="btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <CheckCircle2 size={16} /> Read Privacy Policy
            </Link>
            <Link to="/legal/ai-policy" className="btn-secondary" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              How Pak-LLM AI Works <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Security;
