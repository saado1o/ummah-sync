import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const BASE_URL = 'https://ummah-sync.space';

const ROUTE_META = {
  '/': {
    title: 'Ummah Sync: Private Messaging, Group Calls & Pak-LLM AI',
    description:
      'Private, ad-free messaging | End-to-end encrypted chats, group voice & video calls, Mosque Channels, App-Lock & built-in Pak-LLM AI. Free on Web, iPhone, Android, PC & Mac.',
    breadcrumb: 'Home',
  },
  '/app': {
    title: 'Sign In or Open Web App — Ummah Sync',
    description:
      'Sign in to Ummah Sync with email, phone + PIN, or quick sign-in to open your private encrypted chats, group calls, Channels, and built-in Pak-LLM AI.',
    breadcrumb: 'Sign In / Web App',
  },
  '/features': {
    title: 'Features — Private Chats, Group Calls & Pak-LLM AI | Ummah Sync',
    description:
      'Explore private encrypted chats, 1:1 and group voice & video calls, Mosque Channels, Communities, polls, App-Lock, and built-in Pak-LLM AI.',
    breadcrumb: 'Features',
  },
  '/download': {
    title: 'Download Ummah Sync — iPhone, Android, Windows PC, Mac & Web',
    description:
      'Download Ummah Sync free for iPhone, iPad, Android, Windows PC, macOS, or open instantly in your web browser.',
    breadcrumb: 'Download Apps',
  },
  '/security': {
    title: 'Privacy & Safety — Encrypted Chats & App-Lock | Ummah Sync',
    description:
      'Learn how Ummah Sync protects your conversations with end-to-end encryption, App-Lock PIN security, zero ad tracking, and NIST/OWASP/ISO/PECA alignment.',
    breadcrumb: 'Privacy & Safety',
  },
  '/faq': {
    title: 'Help Center & FAQ | Ummah Sync',
    description:
      'Clear answers about Ummah Sync private messaging, Pak-LLM AI, group calls, Mosque Channels, App-Lock, and account safety.',
    breadcrumb: 'Help & FAQ',
  },
  '/tech': {
    title: 'How It Works — Fast, Private & Reliable Messaging | Ummah Sync',
    description:
      'A plain-language look at how Ummah Sync keeps your messages fast, private, and reliable across phones, computers, and the web.',
    breadcrumb: 'How It Works',
  },
  '/contact': {
    title: 'Contact SBF Consultancy (Pvt.) Ltd. | Ummah Sync',
    description:
      'Contact the Ummah Sync team at SBF Consultancy (Pvt.) Ltd. for community support, mosque setup, or privacy inquiries.',
    breadcrumb: 'Contact Us',
  },
  '/sitemap': {
    title: 'Sitemap & All Pages | Ummah Sync',
    description:
      'Browse all public pages, downloads, help guides, and legal policies on Ummah Sync (ummah-sync.space).',
    breadcrumb: 'Sitemap',
  },
  '/data-deletion': {
    title: 'Account & Data Deletion | Ummah Sync',
    description:
      'Step-by-step instructions to permanently delete your Ummah Sync account and associated data.',
    breadcrumb: 'Data Deletion',
  },
  '/channels': {
    title: 'Public Mosque Channels & Communities Directory | Ummah Sync',
    description:
      'Preview verified Mosque Channels, study circles, and official announcements on Ummah Sync before joining.',
    breadcrumb: 'Channels Directory',
  },
  '/legal': {
    title: 'Legal & Privacy Hub | Ummah Sync',
    description:
      'Read Ummah Sync Terms of Service, Privacy Policy, Cookie Policy, Community Guidelines, and Pak-LLM AI Policy.',
    breadcrumb: 'Legal Hub',
  },
  '/legal/terms': {
    title: 'Terms of Service | Ummah Sync',
    description: 'Clear, plain-language Terms of Service for using Ummah Sync.',
    breadcrumb: 'Terms of Service',
  },
  '/legal/privacy': {
    title: 'Privacy Policy | Ummah Sync',
    description: 'How Ummah Sync protects your privacy with zero ads and zero data resale.',
    breadcrumb: 'Privacy Policy',
  },
  '/legal/cookies': {
    title: 'Cookie & Storage Policy | Ummah Sync',
    description: 'Why Ummah Sync uses only essential storage and zero advertising cookies.',
    breadcrumb: 'Cookie Policy',
  },
  '/legal/acceptable-use': {
    title: 'Community Guidelines & Acceptable Use | Ummah Sync',
    description: 'Respectful community standards for public Channels and Communities on Ummah Sync.',
    breadcrumb: 'Community Guidelines',
  },
  '/legal/ai-policy': {
    title: 'Pak-LLM AI Policy | Ummah Sync',
    description: 'How Pak-LLM AI works only when asked and protects your privacy.',
    breadcrumb: 'Pak-LLM AI Policy',
  },
  '/legal/intellectual-property': {
    title: 'Copyright & Intellectual Property Policy | Ummah Sync',
    description: 'Creator rights and copyright reporting guidelines for Ummah Sync.',
    breadcrumb: 'Copyright & IP',
  },
  '/legal/law-enforcement': {
    title: 'Transparency & Legal Requests Guidelines | Ummah Sync',
    description: 'How SBF Consultancy (Pvt.) Ltd. handles official legal requests while protecting user privacy.',
    breadcrumb: 'Transparency Guidelines',
  },
};

function upsertMeta(attr, key, content) {
  let el = document.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export default function SeoHead() {
  const { pathname } = useLocation();

  useEffect(() => {
    const cleanPath = pathname === '/' ? '/' : pathname.replace(/\/+$/, '');
    const meta = ROUTE_META[cleanPath] || ROUTE_META['/'];
    const canonicalUrl = `${BASE_URL}${cleanPath === '/' ? '/' : cleanPath}`;

    document.title = meta.title;
    upsertMeta('name', 'title', meta.title);
    upsertMeta('name', 'description', meta.description);
    upsertMeta('property', 'og:title', meta.title);
    upsertMeta('property', 'og:description', meta.description);
    upsertMeta('property', 'og:url', canonicalUrl);
    upsertMeta('name', 'twitter:title', meta.title);
    upsertMeta('name', 'twitter:description', meta.description);
    upsertMeta('name', 'twitter:url', canonicalUrl);

    let canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.setAttribute('rel', 'canonical');
      document.head.appendChild(canonical);
    }
    canonical.setAttribute('href', canonicalUrl);

    // Dynamic BreadcrumbList JSON-LD for Google/Bing/AEO rich snippets
    const items = [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${BASE_URL}/` },
    ];
    if (cleanPath !== '/') {
      items.push({ '@type': 'ListItem', position: 2, name: meta.breadcrumb, item: canonicalUrl });
    }
    let ld = document.getElementById('ummah-dynamic-breadcrumb-ld');
    if (!ld) {
      ld = document.createElement('script');
      ld.id = 'ummah-dynamic-breadcrumb-ld';
      ld.type = 'application/ld+json';
      document.head.appendChild(ld);
    }
    ld.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: items,
    });
  }, [pathname]);

  return null;
}
