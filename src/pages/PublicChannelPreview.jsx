import React, { useEffect } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  Radio, Users, MessageSquare, ShieldCheck, ExternalLink,
  CheckCircle2, Sparkles, ArrowRight, Share2, Lock,
} from 'lucide-react';
import BrandLogo from '../components/BrandLogo';

export const PUBLIC_CHANNELS = [
  {
    slug: 'masjid-announcements',
    name: 'Masjid Announcements',
    handle: '@masjid-announcements',
    category: 'Mosques & Prayer Times',
    members: '12,400+ followers',
    verified: true,
    description:
      'Official daily prayer timings, Jummah khutbah schedules, Ramadan moon-sighting updates, and verified mosque notices.',
    posts: [
      {
        id: 'p1',
        date: 'Today',
        text: 'As-salamu alaykum! Jummah Khutbah starts at 1:15 PM and Iqamah at 1:45 PM. Please arrive early and keep phones silent.',
      },
      {
        id: 'p2',
        date: 'Yesterday',
        text: 'Weekend Quran Tafsir circle for families resumes after Maghrib in the main hall — open to all ages.',
      },
    ],
  },
  {
    slug: 'ummah-study-hub',
    name: 'Ummah Study Hub',
    handle: '@ummah-study-hub',
    category: 'Education & Study Circles',
    members: '8,900+ members',
    verified: true,
    description:
      'Structured Islamic studies, Arabic & Urdu language resources, student study circles, and weekly Q&A polls.',
    posts: [
      {
        id: 'p3',
        date: 'Today',
        text: 'New Seerah & Hadith study notes are live! Ask @Pak-LLM inside the group for quick Urdu or English summaries.',
      },
      {
        id: 'p4',
        date: '2 days ago',
        text: 'Poll: Which time works best for our live weekend group voice session? Vote directly inside Ummah Sync.',
      },
    ],
  },
  {
    slug: 'sbf-updates',
    name: 'Ummah Sync & SBF Official Updates',
    handle: '@sbf-updates',
    category: 'Product & Security Releases',
    members: '15,200+ followers',
    verified: true,
    description:
      'Official announcements, new feature releases, privacy upgrades, and desktop/mobile app updates from SBF Consultancy (Pvt.) Ltd.',
    posts: [
      {
        id: 'p5',
        date: 'Today',
        text: 'Enterprise App-Lock (salted PIN hashing, auto-lock timer & privacy blur) and Group Voice/Video Calls are now live across all platforms.',
      },
      {
        id: 'p6',
        date: 'This week',
        text: 'Pak-LLM AI is now available in every chat via @Pak-LLM with zero-retention Private AI Mode.',
      },
    ],
  },
];

function useChannelSchema(schemaObj) {
  useEffect(() => {
    let el = document.getElementById('ummah-channel-ld');
    if (!el) {
      el = document.createElement('script');
      el.id = 'ummah-channel-ld';
      el.type = 'application/ld+json';
      document.head.appendChild(el);
    }
    el.textContent = JSON.stringify(schemaObj);
    return () => {
      el?.remove();
    };
  }, [schemaObj]);
}

export function ChannelsDirectory() {
  useChannelSchema({
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: 'Public Mosque Channels & Communities Directory — Ummah Sync',
    url: 'https://ummah-sync.space/channels',
    description:
      'Discover and preview public Mosque Channels, Study Circles, and official updates on Ummah Sync before joining.',
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: PUBLIC_CHANNELS.map((ch, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: ch.name,
        url: `https://ummah-sync.space/c/${ch.slug}`,
      })),
    },
  });

  return (
    <div className="landing-page" data-testid="channels-directory-page">
      <section className="legal-hero">
        <div className="container" style={{ textAlign: 'center' }}>
          <div className="legal-badge">
            <Radio size={15} />
            <span>Public Channels &amp; Communities — ummah-sync.space/c/</span>
          </div>
          <h1>Discover Verified Channels &amp; Communities</h1>
          <p className="legal-subtitle" style={{ margin: '0 auto' }}>
            Preview public mosque announcements, study hubs, and official updates right on the web —
            then open them in one tap inside Ummah Sync.
          </p>
        </div>
      </section>

      <section className="sitemap-directory-section">
        <div className="container">
          <div className="route-cards-grid">
            {PUBLIC_CHANNELS.map((ch) => (
              <article key={ch.slug} className="route-card" data-testid={`channel-card-${ch.slug}`}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 6 }}>
                  <span className="cluster-badge">{ch.category}</span>
                  <span style={{ fontSize: '0.78rem', color: '#059669', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <CheckCircle2 size={14} /> Verified
                  </span>
                </div>
                <h3>
                  <Link to={`/c/${ch.slug}`}>{ch.name}</Link>
                </h3>
                <p>{ch.description}</p>
                <div style={{ fontSize: '0.8rem', color: '#64748b', marginBottom: 10 }}>
                  {ch.handle} • {ch.members}
                </div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <Link to={`/c/${ch.slug}`} className="route-link">
                    Preview Channel <ArrowRight size={15} />
                  </Link>
                  <Link to={`/app?channel=${encodeURIComponent(ch.name)}`} className="route-link" style={{ color: '#022c22' }}>
                    Open in App <ExternalLink size={14} />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

export function ChannelPreviewPage() {
  const { slug } = useParams();
  const channel =
    PUBLIC_CHANNELS.find((c) => c.slug === slug) || {
      slug: slug || 'community',
      name: (slug || 'Community Channel').replace(/-/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase()),
      handle: `@${slug || 'community'}`,
      category: 'Public Broadcast Channel',
      members: 'Open Community',
      verified: false,
      description: 'Preview and join this public Ummah Sync Broadcast Channel directly from your browser or mobile app.',
      posts: [
        {
          id: 'default-1',
          date: 'Live',
          text: 'Open this channel in Ummah Sync to read announcements, vote in community polls, and stay connected privately.',
        },
      ],
    };

  useChannelSchema({
    '@context': 'https://schema.org',
    '@type': 'SocialMediaPosting',
    headline: `${channel.name} — Ummah Sync Public Channel`,
    url: `https://ummah-sync.space/c/${channel.slug}`,
    description: channel.description,
    author: {
      '@type': 'Organization',
      name: channel.name,
    },
    publisher: {
      '@type': 'Organization',
      name: 'SBF Consultancy (Pvt.) Ltd.',
      url: 'https://sbf-consultancy.net',
    },
  });

  return (
    <div className="landing-page" data-testid="channel-preview-page">
      <section className="legal-hero">
        <div className="container" style={{ maxWidth: 760, textAlign: 'center' }}>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12 }}>
            <BrandLogo size={56} rounded={14} />
          </div>
          <div className="legal-badge" style={{ margin: '0 auto 0.75rem' }}>
            <Radio size={15} />
            <span>{channel.category} • {channel.members}</span>
          </div>
          <h1>{channel.name}</h1>
          <p className="legal-subtitle" style={{ margin: '0 auto 1.25rem' }}>{channel.description}</p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
            <Link to={`/app?channel=${encodeURIComponent(channel.name)}`} className="btn-primary">
              <MessageSquare size={16} /> Join Channel in Web App
            </Link>
            <a href={`ummahsync://channel/${encodeURIComponent(channel.slug)}`} className="btn-outline">
              <ExternalLink size={16} /> Open Native App
            </a>
          </div>
        </div>
      </section>

      <section className="sitemap-aeo-section">
        <div className="container" style={{ maxWidth: 760 }}>
          <h2 style={{ marginBottom: 16 }}>Recent Public Updates</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {channel.posts.map((post) => (
              <article key={post.id} className="faq-card">
                <div style={{ fontSize: '0.78rem', color: '#059669', fontWeight: 700, marginBottom: 6 }}>
                  {channel.name} • {post.date}
                </div>
                <p style={{ margin: 0 }}>{post.text}</p>
              </article>
            ))}
          </div>
          <div style={{ marginTop: 22, textAlign: 'center' }}>
            <Link to="/channels" className="route-link">← Browse all public channels</Link>
          </div>
        </div>
      </section>
    </div>
  );
}

export function DirectChatLinkPage() {
  const { handle } = useParams();
  const [searchParams] = useSearchParams();
  const prefillText = (searchParams.get('text') || '').slice(0, 300);
  const cleanHandle = decodeURIComponent(handle || 'pak-llm');

  useChannelSchema({
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: `Message ${cleanHandle} on Ummah Sync`,
    url: `https://ummah-sync.space/chat/${encodeURIComponent(cleanHandle)}`,
    description: `Start a private, end-to-end encrypted chat with ${cleanHandle} on Ummah Sync.`,
  });

  return (
    <div className="landing-page" data-testid="direct-chat-link-page">
      <section className="legal-hero">
        <div className="container" style={{ maxWidth: 640, textAlign: 'center' }}>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 14 }}>
            <BrandLogo size={58} rounded={16} />
          </div>
          <div className="legal-badge" style={{ margin: '0 auto 0.75rem' }}>
            <Lock size={14} />
            <span>Private Deep Link — ummah-sync.space/chat/</span>
          </div>
          <h1>Message {cleanHandle} on Ummah Sync</h1>
          <p className="legal-subtitle" style={{ margin: '0 auto 1.25rem' }}>
            Start a private, end-to-end encrypted conversation directly in your browser or native Ummah Sync app.
          </p>
          {prefillText && (
            <div className="faq-card" style={{ marginBottom: 18, textAlign: 'left' }}>
              <div style={{ fontSize: '0.76rem', color: '#059669', fontWeight: 700, marginBottom: 4 }}>
                <Share2 size={13} /> Pre-filled message
              </div>
              <p style={{ margin: 0 }}>&ldquo;{prefillText}&rdquo;</p>
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
            <Link
              to={`/app?chat=${encodeURIComponent(cleanHandle)}${prefillText ? `&text=${encodeURIComponent(prefillText)}` : ''}`}
              className="btn-primary"
            >
              <Sparkles size={16} /> Continue to Chat
            </Link>
            <a
              href={`ummahsync://chat/${encodeURIComponent(cleanHandle)}${prefillText ? `?text=${encodeURIComponent(prefillText)}` : ''}`}
              className="btn-outline"
            >
              <Users size={16} /> Open in Mobile / Desktop App
            </a>
          </div>
          <p style={{ marginTop: 18, fontSize: '0.82rem', color: '#a7f3d0', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <ShieldCheck size={15} /> Protected by end-to-end encryption • Zero ads
          </p>
        </div>
      </section>
    </div>
  );
}
