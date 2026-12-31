import React, { useState, useMemo, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, ChevronDown, ChevronUp, HelpCircle } from 'lucide-react';
import { PEOPLE_ALSO_ASK } from '../data/seoPaaData';

const FAQ_ITEMS = [
  {
    category: 'General',
    q: 'What is Ummah Sync and who created it?',
    a: 'Ummah Sync (ummah-sync.space) is a private, ad-free messaging app for families, mosques, schools, and teams, with built-in Pak-LLM AI. It is an official project of SBF Consultancy (Pvt.) Ltd. (sbf-consultancy.net).',
  },
  {
    category: 'General',
    q: 'Which phones and computers can I use Ummah Sync on?',
    a: 'You can use Ummah Sync on iPhone, iPad, Android phones, Windows PCs, Mac computers, or directly in any web browser. Visit our Download page to get started.',
  },
  {
    category: 'Pak-LLM AI',
    q: 'What is Pak-LLM AI inside Ummah Sync?',
    a: 'Pak-LLM AI is our built-in smart assistant. It helps you write polite messages, translate naturally between English, Urdu, Arabic, and regional languages, and summarize busy group chats.',
  },
  {
    category: 'Pak-LLM AI',
    q: 'Does Pak-LLM AI read my private chats?',
    a: 'No. Pak-LLM AI never reads your private conversations on its own. It only replies when you message the Pak-LLM AI chat directly or type @Pak-LLM in a conversation. You can also turn on Private AI Mode so nothing is saved.',
  },
  {
    category: 'Privacy & Safety',
    q: 'Are my personal messages private?',
    a: 'Yes. Personal messages are locked on your device before they are sent and only unlocked on the other person’s device. You can even compare a 60-digit security number with any contact to verify your chat.',
  },
  {
    category: 'Privacy & Safety',
    q: 'Does Ummah Sync show ads or sell my information?',
    a: 'Never. Ummah Sync has zero ads, zero ad-tracking cookies, and never sells or shares your contacts, messages, or personal details.',
  },
  {
    category: 'Channels & Communities',
    q: 'How can mosques and schools use Channels and Communities?',
    a: 'Mosques and scholars can use Channels to send clear announcements and polls to followers. Schools and families can use Communities to keep related group chats neatly organized in one place.',
  },
  {
    category: 'Calls & Voice Notes',
    q: 'Can I make voice and video calls or send voice notes?',
    a: 'Yes. You can make private voice and video calls, share your screen when needed, check your recent call history, and send voice notes with adjustable playback speed (1x, 1.5x, or 2x).',
  },
  {
    category: 'Account & Safety',
    q: 'How do I report spam, abuse, or inappropriate content?',
    a: 'You can report any message directly inside the app or email saad@sbf-consultancy.net. Every serious safety report or appeal is reviewed by a real person on our safety team.',
  },
];

const ALL_FAQ_ITEMS = [
  ...PEOPLE_ALSO_ASK,
  ...FAQ_ITEMS.filter((item) => !PEOPLE_ALSO_ASK.some((p) => p.q.toLowerCase() === item.q.toLowerCase())),
];

const CATEGORIES = ['All', 'General', 'Pak-LLM AI', 'Privacy & Safety', 'Channels & Communities', 'Calls & Voice Notes', 'Account & Safety'];

const Faq = () => {
  const [searchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') || '';
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState('All');
  const [openIdx, setOpenIdx] = useState(0);

  useEffect(() => {
    const qParam = searchParams.get('q') || '';
    if (qParam) setQuery(qParam);
  }, [searchParams]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL_FAQ_ITEMS.filter((item) => {
      const catMatch = category === 'All' || item.category === category;
      const textMatch = !q || item.q.toLowerCase().includes(q) || item.a.toLowerCase().includes(q);
      return catMatch && textMatch;
    });
  }, [query, category]);

  return (
    <div className="legal-page">
      <header className="legal-hero">
        <div className="container" style={{ textAlign: 'center' }}>
          <div className="legal-badge">
            <HelpCircle size={16} />
            <span>Help Center &amp; Frequently Asked Questions</span>
          </div>
          <h1>How can we help you?</h1>
          <p className="legal-subtitle" style={{ margin: '0 auto 1.25rem' }}>
            Simple, clear answers about private chats, Pak-LLM AI, mosque channels, calls, and our
            apps for phone and computer.
          </p>
          <div className="faq-search-box">
            <Search size={18} color="#4c665c" />
            <input
              type="search"
              aria-label="Search FAQ"
              placeholder="Search questions (e.g. Pak-LLM, privacy, calls, channels, iPhone)..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>
      </header>

      <div className="container" style={{ padding: '1rem 1.5rem 2rem' }}>
        <div className="faq-category-pills">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`faq-pill ${category === cat ? 'active' : ''}`}
              onClick={() => setCategory(cat)}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="faq-list">
          {filtered.length === 0 ? (
            <div className="legal-article" style={{ textAlign: 'center' }}>
              <p>No questions matched &ldquo;{query}&rdquo;. Try another word or reach out to us directly.</p>
              <Link to="/contact" className="btn-primary">Contact Us</Link>
            </div>
          ) : (
            filtered.map((item, idx) => {
              const isOpen = openIdx === idx;
              return (
                <div key={item.q} className="faq-item">
                  <button
                    type="button"
                    className="faq-question"
                    aria-expanded={isOpen}
                    onClick={() => setOpenIdx(isOpen ? -1 : idx)}
                  >
                    <span>{item.q}</span>
                    {isOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                  </button>
                  {isOpen && <div className="faq-answer">{item.a}</div>}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

export default Faq;
