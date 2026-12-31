import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Search, CheckCircle2, HelpCircle, FolderTree, Tag, ChevronRight,
} from 'lucide-react';
import { keywordCategories, allKeywords } from '../data/keywords';

const SITE_ROUTES = [
  { title: 'Home', path: '/', description: 'Overview of Ummah Sync private messaging, built-in Pak-LLM AI, and free apps.' },
  { title: 'Messaging Web App', path: '/app', description: 'Open your private chats, Channels, Communities, calls, and Pak-LLM AI.' },
  { title: 'Public Channels Directory', path: '/channels', description: 'Preview verified Mosque Channels, study circles, and official updates before joining.' },
  { title: 'Features', path: '/features', description: 'Explore private chats, Pak-LLM AI, mosque channels, polls, voice notes, and calls.' },
  { title: 'Download Apps', path: '/download', description: 'Get Ummah Sync for iPhone, iPad, Android, Windows PC, Mac, or Web.' },
  { title: 'Privacy & Safety', path: '/security', description: 'See how your chats stay locked, private, and free from ads or tracking.' },
  { title: 'Help Center & FAQ', path: '/faq', description: 'Simple answers to common questions about using Ummah Sync.' },
  { title: 'How It Works', path: '/tech', description: 'A plain-language overview of why Ummah Sync is fast, private, and reliable.' },
  { title: 'Contact Us', path: '/contact', description: 'Reach SBF Consultancy (Pvt.) Ltd. for support or community setup.' },
  { title: 'Account & Data Deletion', path: '/data-deletion', description: 'Permanently delete your Ummah Sync account and associated data.' },
  { title: 'Legal & Privacy Hub', path: '/legal', description: 'Read all of our plain-language terms, privacy, and safety policies in one place.' },
  { title: 'Terms of Service', path: '/legal/terms', description: 'Simple rules for using Ummah Sync responsibly.' },
  { title: 'Privacy Policy', path: '/legal/privacy', description: 'What little information we need and our promise never to sell your data.' },
  { title: 'Cookie Policy', path: '/legal/cookies', description: 'Why we only use essential browser storage and zero advertising trackers.' },
  { title: 'Community Guidelines', path: '/legal/acceptable-use', description: 'How we keep public channels respectful, honest, and safe.' },
  { title: 'Pak-LLM AI Policy', path: '/legal/ai-policy', description: 'How Pak-LLM AI works only when asked and protects your privacy.' },
  { title: 'Copyright & Trademarks', path: '/legal/intellectual-property', description: 'Creator rights and how to report copyright issues.' },
  { title: 'Transparency Guidelines', path: '/legal/law-enforcement', description: 'How we handle official legal requests while protecting user privacy.' },
];

const QUICK_FAQS = [
  {
    q: 'What is Ummah Sync and who created it?',
    a: 'Ummah Sync (ummah-sync.space) is a private, ad-free messaging platform built by SBF Consultancy (Pvt.) Ltd. (sbf-consultancy.net) for families, mosques, schools, and teams.',
  },
  {
    q: 'How does Pak-LLM AI help inside chats?',
    a: 'You can chat directly with Pak-LLM AI or type @Pak-LLM in any group for polite message drafts, natural Urdu translations, or quick summaries — with Private AI Mode available anytime.',
  },
  {
    q: 'How does Ummah Sync protect my privacy?',
    a: 'Personal messages are locked on your device before they are sent. We never show ads, never use tracking cookies, and never sell your contacts or conversations.',
  },
  {
    q: 'Can mosques and schools request a custom setup?',
    a: 'Yes. SBF Consultancy (Pvt.) Ltd. helps mosques, schools, and organizations set up dedicated community spaces. Contact us anytime via /contact.',
  },
];

const Sitemap = () => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');

  const filteredCategories = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return keywordCategories
      .map((cat) => {
        if (selectedCategory !== 'all' && selectedCategory !== cat.id) return { ...cat, keywords: [] };
        if (!q) return cat;
        return { ...cat, keywords: cat.keywords.filter((kw) => kw.toLowerCase().includes(q)) };
      })
      .filter((cat) => cat.keywords.length > 0);
  }, [searchQuery, selectedCategory]);

  const totalFilteredKeywords = useMemo(
    () => filteredCategories.reduce((acc, cat) => acc + cat.keywords.length, 0),
    [filteredCategories]
  );

  return (
    <div className="landing-page sitemap-page">
      <section className="legal-hero">
        <div className="container" style={{ textAlign: 'center' }}>
          <div className="legal-badge">
            <FolderTree size={15} />
            <span>Directory — ummah-sync.space</span>
          </div>
          <h1>All Pages &amp; Topics</h1>
          <p className="legal-subtitle" style={{ margin: '0 auto' }}>
            Quickly find any page, download link, help topic, or policy on Ummah Sync.
          </p>
        </div>
      </section>

      <section className="sitemap-directory-section">
        <div className="container">
          <div className="section-subtitle-wrap">
            <FolderTree size={22} color="#059669" />
            <h2>All {SITE_ROUTES.length} Pages</h2>
          </div>
          <div className="route-cards-grid">
            {SITE_ROUTES.map((route) => (
              <div key={route.path} className="route-card">
                <h3>
                  <Link to={route.path}>{route.title}</Link>
                </h3>
                <p>{route.description}</p>
                <Link to={route.path} className="route-link">
                  Open page <ChevronRight size={15} />
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="sitemap-aeo-section">
        <div className="container">
          <div className="section-subtitle-wrap">
            <HelpCircle size={22} color="#059669" />
            <h2>Quick Answers</h2>
          </div>
          <div className="faq-grid">
            {QUICK_FAQS.map((faq) => (
              <div key={faq.q} className="faq-card">
                <h3>{faq.q}</h3>
                <p>{faq.a}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="sitemap-keywords-section">
        <div className="container">
          <div className="section-subtitle-wrap">
            <Tag size={22} color="#059669" />
            <h2>Community Topics &amp; Directory</h2>
          </div>

          <div className="keyword-search-bar-wrap">
            <div className="keyword-search-input">
              <Search size={18} className="search-icon" />
              <input
                type="text"
                aria-label="Filter topics"
                placeholder="Search topics (e.g. family, mosque, private chat, Urdu)..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button type="button" className="clear-search-btn" onClick={() => setSearchQuery('')}>
                  Clear
                </button>
              )}
            </div>
            <div className="keyword-stats-pill">
              Showing <strong>{totalFilteredKeywords}</strong> of <strong>{allKeywords.length}</strong> topics
            </div>
          </div>

          <div className="category-filter-pills">
            <button
              type="button"
              className={`filter-pill ${selectedCategory === 'all' ? 'active' : ''}`}
              onClick={() => setSelectedCategory('all')}
            >
              All ({allKeywords.length})
            </button>
            {keywordCategories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`filter-pill ${selectedCategory === cat.id ? 'active' : ''}`}
                onClick={() => setSelectedCategory(cat.id)}
              >
                {cat.name} ({cat.keywords.length})
              </button>
            ))}
          </div>

          <div className="keyword-clusters-display">
            {filteredCategories.map((cat) => (
              <div key={cat.id} className="keyword-cluster-card">
                <div className="cluster-header">
                  <h3>{cat.name}</h3>
                  <span className="cluster-badge">{cat.keywords.length} topics</span>
                </div>
                <p className="cluster-description">{cat.description}</p>
                <div className="keyword-pill-cloud">
                  {cat.keywords.map((kw, idx) => (
                    <span key={idx} className="keyword-pill">
                      <CheckCircle2 size={12} className="pill-icon" />
                      {kw}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};

export default Sitemap;
