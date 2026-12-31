/**
 * Canonical Sitelinks & "People Also Ask" (PAA) AEO/GEO Data for Ummah Sync
 * Shared across Home, FAQ, SeoHead, and structured JSON-LD so visible page
 * content matches Search Engine & Answer Engine schema 100%.
 */

export const SITELINK_DESTINATIONS = [
  {
    name: 'Sign In or Open Web App',
    path: '/app',
    url: 'https://ummah-sync.space/app',
    description: 'Sign in with your email, phone + PIN, or quick sign-in to open your private chats, calls, and Pak-LLM AI.',
  },
  {
    name: 'Download Free Apps',
    path: '/download',
    url: 'https://ummah-sync.space/download',
    description: 'Install Ummah Sync free on iPhone, iPad, Android, Windows PC, Mac, or Web.',
  },
  {
    name: 'Features & Pak-LLM AI',
    path: '/features',
    url: 'https://ummah-sync.space/features',
    description: 'Private chats, group voice & video calls, Mosque Channels, Communities, polls, and built-in Pak-LLM AI.',
  },
  {
    name: 'Privacy, Security & App-Lock',
    path: '/security',
    url: 'https://ummah-sync.space/security',
    description: 'End-to-end encrypted messaging, salted PIN App-Lock, zero ads, and international security compliance.',
  },
  {
    name: 'Help Center & FAQ',
    path: '/faq',
    url: 'https://ummah-sync.space/faq',
    description: 'Quick answers about private messaging, Pak-LLM AI, group calls, Channels, and account safety.',
  },
  {
    name: 'Legal, Terms & Privacy Policy',
    path: '/legal',
    url: 'https://ummah-sync.space/legal',
    description: 'Plain-language Terms of Service, Privacy Policy, Pak-LLM AI Policy, and Data Deletion guide.',
  },
];

export const PEOPLE_ALSO_ASK = [
  {
    category: 'General',
    q: 'What does Ummah Sync do?',
    a: 'Ummah Sync (ummah-sync.space) is a private, ad-free messaging and community app for families, mosques, schools, and teams. It lets you send encrypted messages and voice notes, make 1:1 and group voice or video calls, follow Mosque Channels, organize Communities, and get instant help from built-in Pak-LLM AI.',
  },
  {
    category: 'General',
    q: 'Is Ummah Sync free and ad-free?',
    a: 'Yes. Ummah Sync is free for everyday messaging, group voice and video calls, Channels, Communities, and built-in Pak-LLM AI. It contains zero banner ads, zero cross-site ad trackers, and never sells your contacts or conversations.',
  },
  {
    category: 'Pak-LLM AI',
    q: 'Which AI assistant is built into Ummah Sync?',
    a: 'Ummah Sync is powered solely by Pak-LLM AI (via pak-llm.com). You can chat directly with Pak-LLM AI or type @Pak-LLM in any group to translate between English, Urdu, and Arabic, polish messages respectfully, or summarize busy chats — with Private AI Mode available anytime.',
  },
  {
    category: 'Calls & Voice Notes',
    q: 'Can I make group voice and video calls on Ummah Sync?',
    a: 'Yes. Ummah Sync supports private 1:1 and group voice calls, video calls, screen sharing, and call history, alongside voice notes with adjustable 1x, 1.5x, and 2x playback speeds.',
  },
  {
    category: 'Privacy & Safety',
    q: 'How does Ummah Sync keep my messages private?',
    a: 'Personal messages are end-to-end encrypted on your device before sending, with 60-digit Safety Number verification and optional disappearing message timers. Your private chats are strictly isolated so no other user or advertiser can read them.',
  },
  {
    category: 'Privacy & Safety',
    q: 'How does App-Lock PIN protection work in Ummah Sync?',
    a: 'You can enable App-Lock in Settings with a 4 to 8 digit PIN protected by salted cryptographic hashing, configurable inactivity auto-lock timers, automatic privacy blur when switching tabs, and brute-force lockout protection.',
  },
  {
    category: 'Channels & Communities',
    q: 'Can mosques and schools use Ummah Sync for announcements?',
    a: 'Yes. Mosques, Islamic centers, and schools can create one-way Broadcast Channels for prayer times and announcements, and group related classes or committees inside organized Communities with built-in polls.',
  },
  {
    category: 'General',
    q: 'Who developed Ummah Sync and which devices are supported?',
    a: 'Ummah Sync is an official project of SBF Consultancy (Pvt.) Ltd. (sbf-consultancy.net), founded by Saad Bin Farrukh. It works across Web, iPhone & iPad (iOS), Android, Windows PC, and Mac (macOS) via ummah-sync.space/download.',
  },
];
