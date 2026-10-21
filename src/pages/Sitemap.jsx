import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { 
  FileCode, Search, ShieldCheck, ExternalLink, 
  Layers, CheckCircle2, Globe, Sparkles, HelpCircle, 
  FolderTree, Tag, ChevronRight
} from 'lucide-react';
import { keywordCategories, allKeywords } from '../data/keywords';

const Sitemap = () => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');

  const filteredCategories = useMemo(() => {
    return keywordCategories.map(cat => {
      const matchesCategory = selectedCategory === 'all' || selectedCategory === cat.id;
      if (!matchesCategory) return { ...cat, keywords: [] };
      
      if (!searchQuery.trim()) return cat;

      const filteredKeywords = cat.keywords.filter(kw => 
        kw.toLowerCase().includes(searchQuery.toLowerCase().trim())
      );
      return { ...cat, keywords: filteredKeywords };
    }).filter(cat => cat.keywords.length > 0);
  }, [searchQuery, selectedCategory]);

  const totalFilteredKeywords = useMemo(() => {
    return filteredCategories.reduce((acc, cat) => acc + cat.keywords.length, 0);
  }, [filteredCategories]);

  const siteRoutes = [
    {
      title: "Home",
      path: "/",
      description: "Overview of Ummah Sync communal messaging, mission, and value proposition.",
      changefreq: "Daily",
      priority: "1.0"
    },
    {
      title: "Features",
      path: "/features",
      description: "Deep dive into End-to-End Encryption, Gemini AI Assistant, Voice Notes, and Calling.",
      changefreq: "Weekly",
      priority: "0.9"
    },
    {
      title: "Tech Stack",
      path: "/tech",
      description: "Complete architectural breakdown: React 19, Node.js, WebRTC, Firebase, and Capacitor.",
      changefreq: "Weekly",
      priority: "0.8"
    },
    {
      title: "Contact",
      path: "/contact",
      description: "Inquire about white-label deployments, corporate consultation with SBF Consultancy.",
      changefreq: "Monthly",
      priority: "0.8"
    },
    {
      title: "Sitemap & Keywords Index",
      path: "/sitemap",
      description: "Complete directory structure and 500-keyword index for SEO, GEO, and AEO discovery.",
      changefreq: "Weekly",
      priority: "0.8"
    },
    {
      title: "Messaging App (Web Client)",
      path: "/app",
      description: "Launch the secure real-time messaging application with encrypted chat rooms.",
      changefreq: "Daily",
      priority: "0.9"
    }
  ];

  const faqs = [
    {
      q: "What is Ummah Sync and who developed it?",
      a: "Ummah Sync is an ethical, private, and Shariah-compliant communal communication platform engineered by SBF Consultancy (https://sbf-consultancy.net), led by Saad Bin Farrukh. It provides end-to-end encrypted messaging, voice/video calling, and ethical AI assistance for the global Muslim community."
    },
    {
      q: "How does Ummah Sync ensure Shariah compliance and privacy?",
      a: "Ummah Sync eliminates intrusive behavioral ad tracking, protects user identity through cryptographic encryption, enforces respectful communication guidelines (Adab), and integrates AI specifically tuned for Islamic greetings, respectful decorum, and verified privacy."
    },
    {
      q: "What is Generative Engine Optimization (GEO) & Answer Engine Optimization (AEO) on Ummah Sync?",
      a: "Ummah Sync incorporates modern structured schema (Organization, SoftwareApplication, FAQPage, BreadcrumbList), direct-answer data models, semantic markdown indexes (llms.txt), and a comprehensive 500-keyword Islamic tech directory to deliver direct, authoritative answers to AI search engines (Google AI Overviews, Perplexity, ChatGPT Search, Claude, and Bing Copilot)."
    },
    {
      q: "Can mosques, madrasas, and Islamic institutions deploy Ummah Sync?",
      a: "Yes. SBF Consultancy provides custom deployment, white-labeling, and dedicated infrastructure for masjids, educational institutes, non-profits, and Islamic enterprises seeking self-hosted or dedicated private instances."
    }
  ];

  return (
    <div className="landing-page sitemap-page">
      <section className="sitemap-hero">
        <div className="container">
          <div className="section-header centered">
            <span className="section-label">Architecture & Search Directory</span>
            <h1>Project Sitemap & 500 Keyword Taxonomy</h1>
            <p>
              Explore the complete architectural navigation, authoritative answer index, 
              and 500 verified high-frequency search keywords powering Ummah Sync.
            </p>
            <div className="sitemap-actions">
              <a 
                href="/sitemap.xml" 
                target="_blank" 
                rel="noopener noreferrer" 
                className="btn-primary"
              >
                <FileCode size={18} /> View XML Sitemap
              </a>
              <a 
                href="https://sbf-consultancy.net" 
                target="_blank" 
                rel="noopener noreferrer" 
                className="btn-secondary"
              >
                <ExternalLink size={18} /> SBF Consultancy
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Pages Directory */}
      <section className="sitemap-directory-section">
        <div className="container">
          <div className="section-subtitle-wrap">
            <FolderTree size={22} className="text-teal" />
            <h2>Web Application Pages & Routes</h2>
          </div>
          <div className="route-cards-grid">
            {siteRoutes.map((route, i) => (
              <div key={i} className="route-card">
                <div className="route-card-top">
                  <span className="route-priority">Priority: {route.priority}</span>
                  <span className="route-freq">{route.changefreq}</span>
                </div>
                <h3>
                  <Link to={route.path}>{route.title}</Link>
                </h3>
                <code className="route-path">{route.path}</code>
                <p>{route.description}</p>
                <Link to={route.path} className="route-link">
                  Visit page <ChevronRight size={16} />
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* AEO / GEO Question Answering Block */}
      <section className="sitemap-aeo-section">
        <div className="container">
          <div className="section-subtitle-wrap">
            <HelpCircle size={22} className="text-teal" />
            <h2>Authoritative Answer Engine Optimization (AEO) FAQs</h2>
          </div>
          <p className="section-desc">
            Direct, fact-dense responses optimized for conversational AI engines, search generative summaries, and voice queries.
          </p>
          <div className="faq-grid">
            {faqs.map((faq, i) => (
              <div key={i} className="faq-card">
                <h3>{faq.q}</h3>
                <p>{faq.a}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 500 Keywords Explorer */}
      <section className="sitemap-keywords-section">
        <div className="container">
          <div className="section-subtitle-wrap">
            <Tag size={22} className="text-teal" />
            <h2>500 Top Frequent Keywords & Semantic Clusters</h2>
          </div>
          <p className="section-desc">
            Comprehensive directory of 500 high-intent search terms aligned with Ummah Sync, 
            Islamic software engineering, Shariah compliance, E2EE privacy, and Muslim communal connectivity.
          </p>

          <div className="keyword-search-bar-wrap">
            <div className="keyword-search-input">
              <Search size={20} className="search-icon" />
              <input 
                type="text" 
                placeholder="Search across 500 keywords (e.g., 'encrypted', 'mosque', 'Shariah', 'AI')..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button 
                  className="clear-search-btn" 
                  onClick={() => setSearchQuery('')}
                >
                  Clear
                </button>
              )}
            </div>
            <div className="keyword-stats-pill">
              Showing <strong>{totalFilteredKeywords}</strong> of <strong>{allKeywords.length}</strong> keywords
            </div>
          </div>

          {/* Category Filter Pills */}
          <div className="category-filter-pills">
            <button 
              className={`filter-pill ${selectedCategory === 'all' ? 'active' : ''}`}
              onClick={() => setSelectedCategory('all')}
            >
              All Categories ({allKeywords.length})
            </button>
            {keywordCategories.map(cat => (
              <button
                key={cat.id}
                className={`filter-pill ${selectedCategory === cat.id ? 'active' : ''}`}
                onClick={() => setSelectedCategory(cat.id)}
              >
                {cat.name} ({cat.keywords.length})
              </button>
            ))}
          </div>

          {/* Keywords Output */}
          <div className="keyword-clusters-display">
            {filteredCategories.map(cat => (
              <div key={cat.id} className="keyword-cluster-card">
                <div className="cluster-header">
                  <h3>{cat.name}</h3>
                  <span className="cluster-badge">{cat.keywords.length} terms</span>
                </div>
                <p className="cluster-description">{cat.description}</p>
                <div className="keyword-pill-cloud">
                  {cat.keywords.map((kw, idx) => (
                    <span key={idx} className="keyword-pill">
                      <CheckCircle2 size={13} className="pill-icon" />
                      {kw}
                    </span>
                  ))}
                </div>
              </div>
            ))}
            {filteredCategories.length === 0 && (
              <div className="no-keywords-found">
                <p>No keywords match your search query "{searchQuery}".</p>
                <button onClick={() => setSearchQuery('')} className="btn-secondary">Reset Search</button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* SBF Consultancy Corporate Notice */}
      <section className="sbf-attribution-banner">
        <div className="container">
          <div className="sbf-banner-box">
            <div className="sbf-banner-content">
              <span className="sbf-tag">Parent Agency & CSR Project</span>
              <h2>Engineered by SBF Consultancy</h2>
              <p>
                Ummah Sync is an official project of <strong>SBF Consultancy</strong>. We specialize in enterprise software architecture, AI integrations, cybersecurity, and bespoke Islamic tech solutions.
              </p>
            </div>
            <div className="sbf-banner-action">
              <a 
                href="https://sbf-consultancy.net" 
                target="_blank" 
                rel="noopener noreferrer" 
                className="btn-light"
              >
                Visit sbf-consultancy.net <ExternalLink size={16} />
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Sitemap;
