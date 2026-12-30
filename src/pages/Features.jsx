import React from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck, Sparkles, Mic, Video, Lock,
  Zap, Radio, MessageSquare, Smartphone, KeyRound,
} from 'lucide-react';

const Features = () => {
  const features = [
    {
      icon: <Lock size={28} />,
      title: 'Private Chats Only You Can Read',
      description: 'Personal messages are locked on your device before they are sent. You can also verify contacts with a security number or set disappearing timers.',
    },
    {
      icon: <Sparkles size={28} />,
      title: 'Built-in Pak-LLM AI Assistant',
      description: 'Chat directly with Pak-LLM AI or type @Pak-LLM in any group to get quick answers, Urdu translations, or polite message drafts.',
    },
    {
      icon: <Radio size={28} />,
      title: 'Mosque Channels & Communities',
      description: 'Share one-way announcements with your congregation or organize study groups, classes, and family chats under one roof.',
    },
    {
      icon: <MessageSquare size={28} />,
      title: 'Everything You Need in a Chat',
      description: 'Reply, react with emojis, edit typos, delete messages, pin important notes, create polls, and organize chats into simple tabs.',
    },
    {
      icon: <Video size={28} />,
      title: 'Clear Voice & Video Calls',
      description: 'Call family or teammates with crisp audio and video, share your screen when needed, and view your recent call history.',
    },
    {
      icon: <Zap size={28} />,
      title: 'Fast Search in English, Urdu & Arabic',
      description: 'Find old messages, announcements, or shared files in seconds — even when searching across Urdu or Arabic text.',
    },
    {
      icon: <Mic size={28} />,
      title: 'Voice Notes with Speed Control',
      description: 'Record quick voice messages with one tap and play them back at normal, 1.5x, or 2x speed whenever you are short on time.',
    },
    {
      icon: <Smartphone size={28} />,
      title: 'iPhone, Android, Windows & Mac',
      description: 'Switch effortlessly between your phone, tablet, and computer with a clean layout that fits every screen comfortably.',
    },
    {
      icon: <KeyRound size={28} />,
      title: 'PIN Lock & Permission Controls',
      description: 'Add a 6-digit PIN lock to protect your chats and choose exactly which device permissions (mic, camera, alerts) you want to allow.',
    },
  ];

  return (
    <div className="landing-page">
      <section className="legal-hero">
        <div className="container" style={{ textAlign: 'center' }}>
          <div className="legal-badge">
            <ShieldCheck size={15} />
            <span>Made for Families, Mosques &amp; Everyday Teams</span>
          </div>
          <h1>Everything You Need to Stay Connected Privately</h1>
          <p className="legal-subtitle" style={{ margin: '0 auto' }}>
            Simple, dependable messaging, calling, and built-in Pak-LLM AI — thoughtfully crafted
            by SBF Consultancy (Pvt.) Ltd.
          </p>
        </div>
      </section>

      <section className="features-hero" style={{ paddingTop: '3rem' }}>
        <div className="container">
          <div className="feature-showcase-grid">
            {features.map((f) => (
              <div key={f.title} className="feature-showcase-card">
                <div className="showcase-icon">{f.icon}</div>
                <h3>{f.title}</h3>
                <p>{f.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="special-feature-section">
        <div className="container">
          <div className="special-feature-box">
            <div className="special-content">
              <span>Built-In Smart Assistant</span>
              <h2>Meet Pak-LLM AI</h2>
              <p>
                Pak-LLM AI only helps when you ask — it never reads your private conversations on
                its own. Write respectful messages, translate naturally into Urdu, or summarize busy
                group chats with one tap.
              </p>
              <ul className="check-list">
                <li><ShieldCheck size={17} /> Dedicated Pak-LLM AI Chat &amp; Quick Access Button</li>
                <li><ShieldCheck size={17} /> Type @Pak-LLM Inside Any Chat for Instant Help</li>
                <li><ShieldCheck size={17} /> Fluent in English, Urdu, Arabic &amp; Regional Languages</li>
                <li><ShieldCheck size={17} /> Private Mode Available (Nothing Saved)</li>
              </ul>
              <div style={{ marginTop: '1.25rem' }}>
                <Link to="/legal/ai-policy" className="btn-light">Read How Pak-LLM AI Protects Privacy</Link>
              </div>
            </div>
            <div className="special-visual">
              <div className="ai-interface-preview">
                <div className="ai-bubble">&ldquo;As-salamu alaykum! Our study circle starts after Maghrib tonight.&rdquo;</div>
                <div className="ai-bubble Urdu urdu-text" dir="rtl">&ldquo;السلام علیکم! آج مغرب کے بعد ہمارا حلقہ شروع ہوگا۔&rdquo;</div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Features;
