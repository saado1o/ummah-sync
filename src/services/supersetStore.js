/**
 * Ummah Sync — Unified Superset Store (Telegram + WhatsApp Personal + WhatsApp Business)
 * Persisted strictly per `user.uid` with zero cross-user leakage.
 */

const SUPERSET_PREFIX = 'ummah_sync_superset_v1_';

export const DEFAULT_LABELS = [
  { id: 'lbl-inquiry', name: 'New Inquiry', color: '#0ea5e9' },
  { id: 'lbl-pending', name: 'Pending', color: '#f59e0b' },
  { id: 'lbl-confirmed', name: 'Confirmed', color: '#10b981' },
  { id: 'lbl-vip', name: 'VIP / Donor', color: '#8b5cf6' },
  { id: 'lbl-committee', name: 'Community Team', color: '#065f46' },
];

export const DEFAULT_QUICK_REPLIES = [
  { id: 'qr-salam', shortcut: '/salam', text: 'As-salamu alaykum! Thank you for reaching out. How may we help you today?' },
  { id: 'qr-hours', shortcut: '/hours', text: 'Our hours are Monday to Saturday, 9:00 AM – 6:00 PM PKT. We will respond promptly!' },
  { id: 'qr-location', shortcut: '/location', text: 'You can reach us anytime at https://ummah-sync.space or SBF Consultancy (Pvt.) Ltd.' },
  { id: 'qr-zakat', shortcut: '/zakat', text: 'JazakAllah Khair for your inquiry! You can calculate 2.5% Zakat directly inside Ummah Sync.' },
];

export const DEFAULT_CATALOG = [
  {
    id: 'cat-1',
    title: 'Community Mosque Channel Setup',
    price: '0',
    currency: 'PKR',
    sku: 'US-MASJID-01',
    available: true,
    description: 'Verified broadcast channel for prayer times, Jummah notices, and community polls.',
  },
  {
    id: 'cat-2',
    title: 'SBF Consultancy Strategy Session',
    price: '15000',
    currency: 'PKR',
    sku: 'SBF-CONS-02',
    available: true,
    description: 'Dedicated advisory session with SBF Consultancy (Pvt.) Ltd. for organizations and schools.',
  },
];

export const DEFAULT_SUPERSET_STATE = {
  businessProfile: {
    enabled: true,
    name: 'SBF Community & Business Desk',
    category: 'Consultancy & Community Services',
    hours: 'Mon–Sat, 9:00 AM – 6:00 PM PKT',
    address: 'Karachi, Pakistan',
    website: 'https://sbf-consultancy.net',
    greetingEnabled: true,
    greetingText: 'As-salamu alaykum! Welcome — thank you for messaging us. We will assist you shortly.',
    awayEnabled: false,
    awayText: 'As-salamu alaykum! We are currently away and will reply as soon as we return.',
  },
  aiAgent: {
    enabled: true,
    agentName: 'SBF Business AI Agent',
    model: 'pak-llm-v3-ummah',
    tone: 'friendly', // friendly | formal | concise | bilingual
    welcomeMessage:
      'As-salamu alaykum! I am your Pak-LLM Business Support Agent. Ask me about our services, pricing, hours, or orders.',
    instructions:
      'Answer customer inquiries accurately and politely using our business profile, product catalog, and knowledge base. Never make up prices or policies. If a customer asks for a human representative, acknowledge warmly and escalate.',
    includeCatalog: true,
    autoAnswerInChats: true,
    handoffKeyword: 'human',
    knowledgeBase: [
      {
        id: 'kb-hours',
        title: 'Working Hours & Support SLA',
        content: 'We are open Monday to Saturday, 9:00 AM – 6:00 PM PKT. Messages are answered within minutes by our Pak-LLM AI Agent and escalated to a team member when needed.',
      },
      {
        id: 'kb-payments',
        title: 'Accepted Payments (Swich)',
        content: 'We accept secure digital payments via Swich including Visa/Mastercard, RAAST instant bank transfers, JazzCash, and Easypaisa.',
      },
    ],
  },
  subscriptionPlan: 'starter_trial', // free | starter | pro_ai | enterprise
  catalog: DEFAULT_CATALOG,
  quickReplies: DEFAULT_QUICK_REPLIES,
  labels: DEFAULT_LABELS,
  chatLabels: {}, // { [chatId]: string[] }
  broadcastLists: [
    { id: 'bc-1', name: 'Community Announcements List', recipients: ['SBF Global Team', 'Channel: Masjid Announcements'] },
  ],
  groupTopics: {
    'SBF Global Team': ['General', 'Announcements', 'Q&A'],
    'Community: Ummah Study Hub': ['General', 'Tafsir Notes', 'Event Polls'],
  },
  scheduledMessages: [],
  lockedChats: [],
};

export function loadSupersetState(uid) {
  if (!uid || typeof window === 'undefined') return structuredClone(DEFAULT_SUPERSET_STATE);
  try {
    const raw = localStorage.getItem(`${SUPERSET_PREFIX}${uid}`);
    if (!raw) return structuredClone(DEFAULT_SUPERSET_STATE);
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SUPERSET_STATE,
      ...parsed,
      businessProfile: { ...DEFAULT_SUPERSET_STATE.businessProfile, ...(parsed.businessProfile || {}) },
      aiAgent: {
        ...DEFAULT_SUPERSET_STATE.aiAgent,
        ...(parsed.aiAgent || {}),
        knowledgeBase: Array.isArray(parsed.aiAgent?.knowledgeBase)
          ? parsed.aiAgent.knowledgeBase
          : DEFAULT_SUPERSET_STATE.aiAgent.knowledgeBase,
      },
      catalog: Array.isArray(parsed.catalog) ? parsed.catalog : DEFAULT_CATALOG,
      quickReplies: Array.isArray(parsed.quickReplies) ? parsed.quickReplies : DEFAULT_QUICK_REPLIES,
      labels: Array.isArray(parsed.labels) ? parsed.labels : DEFAULT_LABELS,
      chatLabels: parsed.chatLabels && typeof parsed.chatLabels === 'object' ? parsed.chatLabels : {},
      broadcastLists: Array.isArray(parsed.broadcastLists) ? parsed.broadcastLists : DEFAULT_SUPERSET_STATE.broadcastLists,
      groupTopics: { ...DEFAULT_SUPERSET_STATE.groupTopics, ...(parsed.groupTopics || {}) },
      scheduledMessages: Array.isArray(parsed.scheduledMessages) ? parsed.scheduledMessages : [],
      lockedChats: Array.isArray(parsed.lockedChats) ? parsed.lockedChats : [],
    };
  } catch {
    return structuredClone(DEFAULT_SUPERSET_STATE);
  }
}

export function saveSupersetState(uid, state) {
  if (!uid || typeof window === 'undefined') return;
  try {
    localStorage.setItem(`${SUPERSET_PREFIX}${uid}`, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}
