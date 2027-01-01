/**
 * Ummah Sync Backend — hardened Pak-LLM AI gateway, signed webhook receiver and
 * authenticated WebRTC signaling server.
 *
 * Security controls (OWASP ASVS / NIST SSDF aligned):
 *  - strict CORS allow-list, security response headers, no x-powered-by
 *  - per-IP rate limiting for AI and general API routes
 *  - strict input validation & size limits on every proxy route
 *  - constant-time HMAC-SHA256 webhook verification with bounded replay cache
 *  - Firebase ID token verification for Socket.IO (no client-supplied identity)
 *  - upload endpoints removed (attachments use authenticated Firebase Storage)
 */
const express = require('express');
const https = require('https');
const http = require('http');
const cors = require('cors');
const crypto = require('crypto');
require('dotenv').config();
const socketIo = require('socket.io');
const fs = require('fs');
const os = require('os');
const path = require('path');
const pakLlm = require('./services/pakLlm');

const app = express();
const isProduction = process.env.NODE_ENV === 'production';
const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'ummahsync-7a601';
const ALLOWED_MODELS = new Set(['pak-llm-v1-genesis', 'pak-llm-v2-azaadi', 'pak-llm-v3-ummah']);
const ALLOWED_ROLES = new Set(['system', 'user', 'assistant', 'tool']);
const ALLOWED_VERTICALS = new Set(['all', 'ai', 'news', 'academic', 'pakistan']);
const ALLOWED_VOICE_ACTIONS = new Set(['transcribe', 'synthesize', 'turn', 'models']);
const ALLOWED_SUGGEST_ACTIONS = new Set(['formal', 'urdu', 'islamic_greeting', 'summarize', 'proofread']);

// Pak-LLM's production API lives at https://pak-llm.com/api/v1/*.
// Normalize base URLs with or without the /api/v1 suffix without duplicating it.
function pakLlmUrl(pathname) {
  let base = (process.env.PAK_LLM_BASE_URL || 'https://pak-llm.com').trim().replace(/\/+$/, '');
  if (/^https:\/\/api\.pak-llm\.com$/i.test(base)) base = `${base}/v1`;
  let p = pathname.startsWith('/') ? pathname : `/${pathname}`;
  if (base.endsWith('/v1')) {
    if (p.startsWith('/api/v1/')) p = p.slice('/api/v1'.length);
    else if (p.startsWith('/api/')) p = p.slice('/api'.length);
  } else if (base.endsWith('/api/v1') && p.startsWith('/api/v1/')) {
    p = p.slice('/api/v1'.length);
  }
  return `${base}${p}`;
}

app.disable('x-powered-by');
app.set('trust proxy', 1);

const ALLOWED_ORIGINS = [
  'https://ummah-sync.space',
  'https://www.ummah-sync.space',
  'https://ummah-sync.vercel.app',
  'tauri://localhost',
  'http://tauri.localhost',
  'https://tauri.localhost',
  'capacitor://localhost',
  'http://localhost:5173',
  'https://localhost:5173',
  'http://127.0.0.1:5173',
];

const corsOptions = {
  origin(origin, callback) {
    const localDev = !isProduction && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin || '');
    if (!origin || ALLOWED_ORIGINS.includes(origin) || localDev) {
      return callback(null, true);
    }
    return callback(new Error('Origin not allowed by Ummah Sync CORS policy'));
  },
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  credentials: false,
  maxAge: 600,
};

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

// ---------------------------------------------------------------------------
// Simple bounded in-memory rate limiter (per IP + prefix)
// ---------------------------------------------------------------------------
const rateBuckets = new Map();
function rateLimit({ windowMs, max, prefix = 'rl' }) {
  return (req, res, next) => {
    const now = Date.now();
    if (rateBuckets.size > 5000) {
      for (const [key, bucket] of rateBuckets) {
        if (bucket.reset <= now) rateBuckets.delete(key);
      }
    }
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const key = `${prefix}:${ip}`;
    let bucket = rateBuckets.get(key);
    if (!bucket || bucket.reset <= now) {
      bucket = { count: 0, reset: now + windowMs };
      rateBuckets.set(key, bucket);
    }
    bucket.count += 1;
    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, max - bucket.count)));
    if (bucket.count > max) {
      res.setHeader('Retry-After', String(Math.max(1, Math.ceil((bucket.reset - now) / 1000))));
      return res.status(429).json({ error: 'Too many requests. Please slow down and try again shortly.' });
    }
    return next();
  };
}
const aiLimiter = rateLimit({ windowMs: 60_000, max: 40, prefix: 'ai' });
const apiLimiter = rateLimit({ windowMs: 60_000, max: 180, prefix: 'api' });

app.use('/api/', apiLimiter);
app.use(cors(corsOptions));

// ---------------------------------------------------------------------------
// HMAC-SHA256 signed Pak-LLM webhook receiver (raw body, bounded replay cache)
// ---------------------------------------------------------------------------
const processedWebhooks = new Map();
const MAX_WEBHOOK_CACHE = 2000;
const WEBHOOK_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const SUPPORTED_WEBHOOK_EVENTS = new Set([
  'chat.completed',
  'voice.synthesized',
  'voice.transcribed',
  'voice.turn_completed',
  'voice.call_ended',
  'video_ai.turn_completed',
  'video_ai.session_started',
  'video_ai.session_ended',
  'search.completed',
  'rag.enriched',
  'workflow.completed',
]);

function pruneWebhookCache(now = Date.now()) {
  if (processedWebhooks.size < MAX_WEBHOOK_CACHE) return;
  for (const [key, meta] of processedWebhooks) {
    if (processedWebhooks.size < MAX_WEBHOOK_CACHE / 2) break;
    if (!meta || now - meta.receivedAt > WEBHOOK_CACHE_TTL_MS) processedWebhooks.delete(key);
  }
  while (processedWebhooks.size >= MAX_WEBHOOK_CACHE) {
    const oldest = processedWebhooks.keys().next().value;
    if (oldest === undefined) break;
    processedWebhooks.delete(oldest);
  }
}

function verifyWebhookSignature(rawBody, sigHeader, secret, timestampHeader) {
  if (!secret || !sigHeader) return false;
  const providedHex = String(sigHeader).trim().replace(/^sha256=/i, '').toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(providedHex)) return false;
  const ts = Array.isArray(timestampHeader) ? timestampHeader[0] : timestampHeader;
  const bodyText = String(rawBody);
  const candidates = [bodyText];
  if (ts && String(ts).trim()) candidates.push(`${String(ts).trim()}${bodyText}`);
  const a = Buffer.from(providedHex, 'hex');
  for (const payload of candidates) {
    const expectedHex = crypto.createHmac('sha256', secret).update(payload).digest('hex');
    const b = Buffer.from(expectedHex, 'hex');
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) return true;
  }
  return false;
}

app.post('/api/webhooks/pak-llm', express.raw({ type: '*/*', limit: '1mb' }), (req, res) => {
  const rawBody = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : String(req.body || '');
  const signature = req.headers['x-pakllm-signature-256'];
  const timestamp = req.headers['x-pakllm-timestamp'];
  const secret = process.env.PAK_LLM_WEBHOOK_SECRET;

  if (!verifyWebhookSignature(rawBody, signature, secret, timestamp)) {
    return res.status(401).json({ error: 'Invalid or missing x-pakllm-signature-256 signature' });
  }

  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return res.status(400).json({ error: 'Malformed JSON payload' });
  }
  if (!event || typeof event !== 'object' || Array.isArray(event)) {
    return res.status(400).json({ error: 'Webhook payload must be a JSON object' });
  }

  const eventType = String(event.type || event.event || 'unknown').slice(0, 100);
  const rawId = typeof event.id === 'string' || typeof event.id === 'number' ? String(event.id).slice(0, 128) : '';
  const eventId = rawId || crypto.createHash('sha256').update(`${eventType}:${rawBody}`).digest('hex').slice(0, 24);
  const duplicate = processedWebhooks.has(eventId);
  if (!duplicate) {
    pruneWebhookCache();
    processedWebhooks.set(eventId, { eventType, receivedAt: Date.now() });
  }

  return res.status(200).json({
    received: true,
    eventId,
    eventType,
    duplicate,
    handled: SUPPORTED_WEBHOOK_EVENTS.has(eventType),
  });
});

app.post('/api/webhooks/zara', express.raw({ type: '*/*', limit: '1mb' }), (req, res) => {
  const rawBody = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : String(req.body || '');
  const signature = req.headers['x-pakllm-signature-256'];
  const timestamp = req.headers['x-pakllm-timestamp'];
  const secret = process.env.PAK_LLM_ZARA_WEBHOOK_SECRET || process.env.ZARA_WEBHOOK_SECRET;

  if (!verifyWebhookSignature(rawBody, signature, secret, timestamp)) {
    return res.status(401).json({ error: 'Invalid or missing x-pakllm-signature-256 signature' });
  }

  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return res.status(400).json({ error: 'Malformed JSON payload' });
  }
  if (!event || typeof event !== 'object' || Array.isArray(event)) {
    return res.status(400).json({ error: 'Webhook payload must be a JSON object' });
  }

  const eventType = String(event.type || event.event || 'unknown').slice(0, 100);
  const rawId = typeof event.id === 'string' || typeof event.id === 'number' ? String(event.id).slice(0, 128) : '';
  const eventId = rawId || crypto.createHash('sha256').update(`${eventType}:${rawBody}`).digest('hex').slice(0, 24);
  const duplicate = processedWebhooks.has(eventId);
  if (!duplicate) {
    pruneWebhookCache();
    processedWebhooks.set(eventId, { eventType, receivedAt: Date.now() });
  }

  return res.status(200).json({
    received: true,
    eventId,
    eventType,
    duplicate,
    handled: SUPPORTED_WEBHOOK_EVENTS.has(eventType),
  });
});

// Standard JSON middleware for all non-webhook routes (256 KB cap)
app.use(express.json({ limit: '256kb' }));

// Health check (does not disclose internal upstream URLs)
app.get('/', (req, res) => {
  res.json({
    status: 'ok',
    service: 'ummah-sync-backend',
    domain: 'https://ummah-sync.space',
    ai: pakLlm.getStatus(),
  });
});

// ---------------------------------------------------------------------------
// Validation + upstream helpers
// ---------------------------------------------------------------------------
function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function boundedString(value, maxLength, { required = false } = {}) {
  if (typeof value !== 'string') {
    if (required) return { ok: false, value: '' };
    return { ok: true, value: '' };
  }
  const trimmed = value.trim();
  if (required && !trimmed) return { ok: false, value: '' };
  if (value.length > maxLength) return { ok: false, value: '' };
  return { ok: true, value: trimmed };
}

function validateMessages(messages, prompt) {
  if (messages !== undefined && !Array.isArray(messages)) {
    return { ok: false, error: 'messages must be an array' };
  }
  const source = Array.isArray(messages) && messages.length > 0
    ? messages
    : [{ role: 'user', content: typeof prompt === 'string' ? prompt : '' }];
  if (source.length > 40) return { ok: false, error: 'Too many messages (max 40)' };

  let totalChars = 0;
  const normalized = [];
  for (const item of source) {
    if (!isPlainObject(item)) return { ok: false, error: 'Each message must be an object' };
    const role = String(item.role || '');
    if (!ALLOWED_ROLES.has(role)) return { ok: false, error: 'Invalid message role' };
    if (typeof item.content !== 'string') return { ok: false, error: 'Message content must be a string' };
    if (item.content.length > 8000) return { ok: false, error: 'Message content too long (max 8000 chars)' };
    totalChars += item.content.length;
    if (totalChars > 60000) return { ok: false, error: 'Conversation too long' };
    normalized.push({ role, content: item.content });
  }
  if (!normalized.some((m) => m.content.trim())) {
    return { ok: false, error: 'At least one non-empty message is required' };
  }
  return { ok: true, value: normalized };
}

function upstreamSignal(timeoutMs = 20000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  if (typeof timer.unref === 'function') timer.unref();
  return { signal: controller.signal, clear: () => clearTimeout(timer) };
}

function upstreamError(res, label, status = 502) {
  console.error(`[${label}] upstream request failed`);
  return res.status(status).json({ error: `${label} is temporarily unavailable` });
}

// ---------------------------------------------------------------------------
// Pak-LLM Sovereign AI proxy routes
// ---------------------------------------------------------------------------
app.get('/api/ai/status', (req, res) => res.json(pakLlm.getStatus()));

app.get('/api/ai/models', async (req, res) => {
  const apiKey = process.env.PAK_LLM_API_KEY;
  const fallback = {
    object: 'list',
    source: 'catalog-fallback',
    data: [
      { id: 'pak-llm-v1-genesis', object: 'model', owned_by: 'SBF Consultancy (Pvt.) Ltd.' },
      { id: 'pak-llm-v2-azaadi', object: 'model', owned_by: 'SBF Consultancy (Pvt.) Ltd.' },
      { id: 'pak-llm-v3-ummah', object: 'model', owned_by: 'SBF Consultancy (Pvt.) Ltd.' },
    ],
  };
  if (!apiKey) return res.json(fallback);
  const t = upstreamSignal(15000);
  try {
    const r = await fetch(pakLlmUrl('/api/v1/models'), {
      headers: { Authorization: `Bearer ${apiKey}`, 'x-api-key': apiKey, 'Content-Type': 'application/json', Origin: 'https://pak-llm.com' },
      signal: t.signal,
    });
    if (!r.ok) return upstreamError(res, 'Pak-LLM models', 502);
    res.json(await r.json());
  } catch {
    return upstreamError(res, 'Pak-LLM models');
  } finally {
    t.clear();
  }
});

app.post('/api/ai/chat', aiLimiter, async (req, res) => {
  if (!isPlainObject(req.body)) return res.status(400).json({ error: 'Invalid JSON body' });
  const { messages, prompt, incognito = false, stream = false, model } = req.body;
  if (model !== undefined && !ALLOWED_MODELS.has(String(model))) {
    return res.status(400).json({ error: 'Unsupported model' });
  }
  const validated = validateMessages(messages, prompt);
  if (!validated.ok) return res.status(400).json({ error: validated.error });
  try {
    if (stream === true) {
      await pakLlm.streamChatToSse(validated.value, res, { incognito: Boolean(incognito) });
    } else {
      const result = await pakLlm.chatCompletion(validated.value, { incognito: Boolean(incognito) });
      res.json(result);
    }
  } catch {
    if (!res.headersSent) upstreamError(res, 'Pak-LLM AI inference', 502);
    else res.end();
  }
});

const handleSuggest = async (req, res) => {
  if (!isPlainObject(req.body)) return res.status(400).json({ error: 'Invalid JSON body' });
  const { action, text, context } = req.body;
  if (!ALLOWED_SUGGEST_ACTIONS.has(action)) {
    return res.status(400).json({ error: 'Invalid action' });
  }
  const textCheck = boundedString(text, 8000);
  const contextCheck = boundedString(context, 4000);
  if (!textCheck.ok || !contextCheck.ok) return res.status(400).json({ error: 'Input too long' });
  try {
    res.json(await pakLlm.suggestDraft(action, textCheck.value, contextCheck.value));
  } catch {
    return upstreamError(res, 'Pak-LLM AI suggestion');
  }
};
app.post('/api/ai/suggest', aiLimiter, handleSuggest);
app.post('/api/ai-suggest', aiLimiter, handleSuggest);

app.post('/api/ai/search', aiLimiter, async (req, res) => {
  if (!isPlainObject(req.body)) return res.status(400).json({ error: 'Invalid JSON body' });
  const { vertical = 'all', region = 'PK', model, privateMode = false, mode = 'query', question } = req.body;
  const queryCheck = boundedString(req.body.query, 1000);
  const questionCheck = boundedString(question, 1000);
  if (!queryCheck.ok || !questionCheck.ok) return res.status(400).json({ error: 'Search query too long' });
  if (!ALLOWED_VERTICALS.has(String(vertical))) return res.status(400).json({ error: 'Invalid vertical' });
  if (typeof region !== 'string' || !/^[A-Za-z]{2,8}$/.test(region)) return res.status(400).json({ error: 'Invalid region' });
  if (model !== undefined && !ALLOWED_MODELS.has(String(model))) return res.status(400).json({ error: 'Unsupported model' });
  if (mode !== 'query' && mode !== 'paa') return res.status(400).json({ error: 'Invalid search mode' });
  const query = queryCheck.value;
  const questionText = questionCheck.value;

  const apiKey = process.env.PAK_LLM_API_KEY;
  if (!apiKey) {
    return res.json({
      query: questionText || query,
      vertical,
      region,
      overview: `Pak-LLM Super Search grounded overview for "${questionText || query}".`,
      results: [],
      fallback: true,
    });
  }
  const t = upstreamSignal(20000);
  try {
    const endpoint = mode === 'paa' ? '/api/search/paa' : '/api/search/query';
    const payload = mode === 'paa' ? { question: questionText || query } : { query, vertical, region, model, privateMode: Boolean(privateMode) };
    const r = await fetch(pakLlmUrl(endpoint), {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'x-api-key': apiKey, 'Content-Type': 'application/json', Origin: 'https://pak-llm.com' },
      body: JSON.stringify(payload),
      signal: t.signal,
    });
    if (!r.ok) return upstreamError(res, 'Pak-LLM Super Search');
    res.json(await r.json());
  } catch {
    return upstreamError(res, 'Pak-LLM Super Search');
  } finally {
    t.clear();
  }
});

app.get('/api/ai/search', async (req, res) => {
  const qCheck = boundedString(String(req.query.q || ''), 200);
  if (!qCheck.ok) return res.status(400).json({ error: 'Query too long' });
  const q = qCheck.value;
  const apiKey = process.env.PAK_LLM_API_KEY;
  if (!apiKey) {
    return res.json({ query: q, suggestions: [`${q} Pakistan`, `${q} Urdu`, `${q} Ummah Sync`], fallback: true });
  }
  const t = upstreamSignal(15000);
  try {
    const r = await fetch(pakLlmUrl(`/api/search/suggest?q=${encodeURIComponent(q)}`), {
      headers: { Authorization: `Bearer ${apiKey}`, 'x-api-key': apiKey, Origin: 'https://pak-llm.com' },
      signal: t.signal,
    });
    if (!r.ok) return upstreamError(res, 'Pak-LLM search suggestions');
    res.json(await r.json());
  } catch {
    return upstreamError(res, 'Pak-LLM search suggestions');
  } finally {
    t.clear();
  }
});

app.post('/api/ai/rag', aiLimiter, async (req, res) => {
  if (!isPlainObject(req.body)) return res.status(400).json({ error: 'Invalid JSON body' });
  const queryCheck = boundedString(req.body.query, 4000, { required: true });
  if (!queryCheck.ok) return res.status(400).json({ error: 'Query is required and must be under 4000 characters' });
  const topK = req.body.topK === undefined ? 4 : Number(req.body.topK);
  if (!Number.isInteger(topK) || topK < 1 || topK > 10) return res.status(400).json({ error: 'topK must be an integer between 1 and 10' });
  const includeSearchKnowledge = req.body.includeSearchKnowledge !== false;
  const query = queryCheck.value;
  const apiKey = process.env.PAK_LLM_API_KEY;
  if (!apiKey) {
    return res.json({ query, topK, includeSearchKnowledge, answer: `Pak-LLM Sovereign RAG grounded answer for "${query}".`, citations: [], fallback: true });
  }
  const t = upstreamSignal(20000);
  try {
    const r = await fetch(pakLlmUrl('/api/rag/query'), {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'x-api-key': apiKey, 'Content-Type': 'application/json', Origin: 'https://pak-llm.com' },
      body: JSON.stringify({ query, topK, includeSearchKnowledge }),
      signal: t.signal,
    });
    if (!r.ok) return upstreamError(res, 'Pak-LLM RAG');
    res.json(await r.json());
  } catch {
    return upstreamError(res, 'Pak-LLM RAG');
  } finally {
    t.clear();
  }
});

app.get('/api/ai/voice', async (req, res) => {
  const apiKey = process.env.PAK_LLM_ZARA_API_KEY || process.env.PAK_LLM_API_KEY;
  if (!apiKey) {
    return res.json({
      object: 'list',
      service: 'Pak-LLM Voice of Awam (34 Languages)',
      fallback: true,
      data: [
        { id: 'voice-of-awam-ur-pk', language: 'ur-PK', capabilities: ['transcribe', 'synthesize', 'turn'] },
        { id: 'voice-of-awam-en-pk', language: 'en-PK', capabilities: ['transcribe', 'synthesize', 'turn'] },
        { id: 'voice-of-awam-pa-pk', language: 'pa-PK', capabilities: ['transcribe', 'synthesize', 'turn'] },
        { id: 'voice-of-awam-sd-pk', language: 'sd-PK', capabilities: ['transcribe', 'synthesize', 'turn'] },
        { id: 'voice-of-awam-ps-pk', language: 'ps-PK', capabilities: ['transcribe', 'synthesize', 'turn'] },
      ],
    });
  }
  const t = upstreamSignal(15000);
  try {
    const r = await fetch(pakLlmUrl('/api/v1/voice/models'), {
      headers: { Authorization: `Bearer ${apiKey}`, 'x-api-key': apiKey, Accept: 'application/json', Origin: 'https://pak-llm.com' },
      signal: t.signal,
    });
    if (!r.ok) return upstreamError(res, 'Pak-LLM Voice models');
    res.json(await r.json());
  } catch {
    return upstreamError(res, 'Pak-LLM Voice models');
  } finally {
    t.clear();
  }
});

app.post('/api/ai/voice', aiLimiter, async (req, res) => {
  if (!isPlainObject(req.body)) return res.status(400).json({ error: 'Invalid JSON body' });
  const { action = 'turn', ...rest } = req.body;
  if (!ALLOWED_VOICE_ACTIONS.has(String(action))) return res.status(400).json({ error: 'Invalid voice action' });
  if (rest.text !== undefined) {
    const textCheck = boundedString(rest.text, 5000);
    if (!textCheck.ok) return res.status(400).json({ error: 'text input too long' });
    rest.text = textCheck.value;
  }
  if (rest.audioBase64 !== undefined && (typeof rest.audioBase64 !== 'string' || rest.audioBase64.length > 8_000_000)) {
    return res.status(400).json({ error: 'audio payload missing or too large' });
  }
  if (rest.language !== undefined && (typeof rest.language !== 'string' || rest.language.length > 16)) {
    return res.status(400).json({ error: 'Invalid language' });
  }
  const apiKey = process.env.PAK_LLM_ZARA_API_KEY || process.env.PAK_LLM_API_KEY;
  if (!apiKey) {
    return res.json({ ok: true, action, language: rest.language || 'ur-PK', fallback: true });
  }
  const t = upstreamSignal(30000);
  try {
    if (action === 'models') {
      const r = await fetch(pakLlmUrl('/api/v1/voice/models'), {
        headers: { Authorization: `Bearer ${apiKey}`, 'x-api-key': apiKey, Accept: 'application/json', Origin: 'https://pak-llm.com' },
        signal: t.signal,
      });
      if (!r.ok) return upstreamError(res, 'Pak-LLM Voice AI');
      return res.json(await r.json());
    }
    const map = { transcribe: '/api/v1/voice/transcribe', synthesize: '/api/v1/voice/synthesize', turn: '/api/v1/voice/turn' };
    const voicePayload =
      action === 'turn'
        ? {
            ...rest,
            query: rest.query ?? rest.text,
            audio_base64: rest.audio_base64 ?? rest.audioBase64,
            persona: rest.persona || 'zara-urdu',
          }
        : action === 'transcribe'
          ? { ...rest, audio_base64: rest.audio_base64 ?? rest.audioBase64 }
          : rest;
    const r = await fetch(pakLlmUrl(map[action] || map.turn), {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'x-api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Origin: 'https://pak-llm.com',
      },
      body: JSON.stringify(voicePayload),
      signal: t.signal,
    });
    if (!r.ok) return upstreamError(res, 'Pak-LLM Voice AI');
    res.json(await r.json());
  } catch {
    return upstreamError(res, 'Pak-LLM Voice AI');
  } finally {
    t.clear();
  }
});

// ---------------------------------------------------------------------------
// Firebase ID token verification for Socket.IO (no admin credentials needed)
// ---------------------------------------------------------------------------
let googleKeysCache = { keys: null, expiresAt: 0 };
async function getGoogleSecureTokenKeys() {
  const now = Date.now();
  if (googleKeysCache.keys && googleKeysCache.expiresAt > now) return googleKeysCache.keys;
  const t = upstreamSignal(10000);
  try {
    const r = await fetch('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com', { signal: t.signal });
    if (!r.ok) throw new Error('key fetch failed');
    const data = await r.json();
    const cacheControl = r.headers.get('cache-control') || '';
    const maxAge = Number((cacheControl.match(/max-age=(\d+)/) || [])[1] || 3600);
    const keys = new Map((data.keys || []).map((k) => [k.kid, crypto.createPublicKey({ key: k, format: 'jwk' })]));
    googleKeysCache = { keys, expiresAt: now + Math.max(60, Math.min(maxAge, 86400)) * 1000 };
    return keys;
  } finally {
    t.clear();
  }
}

async function verifyFirebaseIdToken(token) {
  if (typeof token !== 'string' || token.length < 20 || token.length > 4096) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  let header;
  let payload;
  try {
    header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (header.alg !== 'RS256' || !header.kid) return null;
  const now = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= now) return null;
  if (typeof payload.iat !== 'number' || payload.iat > now + 60) return null;
  if (payload.aud !== FIREBASE_PROJECT_ID) return null;
  if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
  const uid = payload.user_id || payload.sub;
  if (typeof uid !== 'string' || !uid || uid.length > 128) return null;
  const keys = await getGoogleSecureTokenKeys();
  const publicKey = keys.get(header.kid);
  if (!publicKey) return null;
  const valid = crypto.verify('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`), publicKey, Buffer.from(parts[2], 'base64url'));
  if (!valid) return null;
  return {
    uid,
    email: typeof payload.email === 'string' ? payload.email.toLowerCase() : '',
    phoneNumber: typeof payload.phone_number === 'string' ? payload.phone_number : '',
    name: typeof payload.name === 'string' ? payload.name : '',
  };
}

// ---------------------------------------------------------------------------
// Authenticated WebRTC signaling & presence server
// ---------------------------------------------------------------------------
let server;
if (isProduction) {
  server = http.createServer(app);
} else {
  const certDir = path.join(os.homedir(), '.vite-plugin-mkcert');
  try {
    const keyPath = path.join(certDir, 'dev.pem');
    const certPath = path.join(certDir, 'cert.pem');
    if (!process.env.FORCE_HTTP && fs.existsSync(keyPath) && fs.existsSync(certPath)) {
      server = https.createServer({ key: fs.readFileSync(keyPath), cert: fs.readFileSync(certPath) }, app);
    } else {
      server = http.createServer(app);
    }
  } catch {
    server = http.createServer(app);
  }
}

const io = socketIo(server, {
  cors: corsOptions,
  maxHttpBufferSize: 250_000,
  pingTimeout: 30_000,
});

const socketToUser = new Map();
const userToSockets = new Map();
const ROOM_PREFIXES = ['Group: ', 'Community: ', 'Channel: '];

io.use(async (socket, next) => {
  try {
    const decoded = await verifyFirebaseIdToken(socket.handshake.auth?.token);
    if (!decoded) return next(new Error('unauthorized'));
    socket.data.uid = decoded.uid;
    socket.data.identity = decoded.email || decoded.phoneNumber || decoded.uid;
    socket.data.eventWindowStart = Date.now();
    socket.data.eventCount = 0;
    return next();
  } catch {
    return next(new Error('unauthorized'));
  }
});

function socketAllowed(socket) {
  const now = Date.now();
  if (now - socket.data.eventWindowStart > 10_000) {
    socket.data.eventWindowStart = now;
    socket.data.eventCount = 0;
  }
  socket.data.eventCount += 1;
  return socket.data.eventCount <= 200;
}

function safeTarget(targetId) {
  if (typeof targetId !== 'string') return '';
  const target = targetId.trim();
  if (!target || target.length > 200 || /[\u0000-\u001f]/.test(target)) return '';
  return target;
}

function emitToTarget(socket, targetId, event, payload) {
  const target = safeTarget(targetId);
  if (!target) return;
  const base = isPlainObject(payload) ? payload : {};
  const safePayload = { ...base, from: socket.data.identity };
  delete safePayload.token;
  if (target === 'global' || ROOM_PREFIXES.some((prefix) => target.startsWith(prefix))) {
    if (target === 'global' || socket.rooms.has(target)) {
      socket.to(target).emit(event, safePayload);
    }
    return;
  }
  const targetSockets = userToSockets.get(target);
  if (targetSockets) {
    for (const sid of targetSockets) io.to(sid).emit(event, safePayload);
  }
}

io.on('connection', (socket) => {
  const identity = socket.data.identity;
  socketToUser.set(socket.id, identity);
  if (!userToSockets.has(identity)) userToSockets.set(identity, new Set());
  userToSockets.get(identity).add(socket.id);
  socket.join('global');

  // Legacy clients may emit 'join'; identity always comes from the verified token.
  socket.on('join', () => {});

  socket.on('join-room', (roomId) => {
    if (!socketAllowed(socket) || typeof roomId !== 'string') return;
    const room = roomId.trim();
    if (room.length > 200 || !ROOM_PREFIXES.some((prefix) => room.startsWith(prefix))) return;
    if (socket.rooms.size > 12) return;
    socket.join(room);
  });

  socket.on('typing', (data) => {
    if (!socketAllowed(socket) || !isPlainObject(data)) return;
    const roomId = safeTarget(data.roomId);
    if (!roomId) return;
    emitToTarget(socket, roomId, 'typing', { roomId, userId: identity, isTyping: Boolean(data.isTyping) });
  });

  const relay = (event) => (data) => {
    if (!socketAllowed(socket) || !isPlainObject(data)) return;
    emitToTarget(socket, data.to, event, data);
  };
  socket.on('call-user', relay('call-made'));
  socket.on('answer-call', relay('call-answered'));
  socket.on('ice-candidate', relay('ice-candidate'));
  socket.on('end-call', relay('call-ended'));

  socket.on('disconnect', () => {
    const user = socketToUser.get(socket.id);
    socketToUser.delete(socket.id);
    if (user && userToSockets.has(user)) {
      userToSockets.get(user).delete(socket.id);
      if (userToSockets.get(user).size === 0) userToSockets.delete(user);
    }
  });
});

// ---------------------------------------------------------------------------
// JSON 404 and error handling (no stack traces or internals leaked)
// ---------------------------------------------------------------------------
app.use((req, res) => res.status(404).json({ error: 'Not found' }));
app.use((err, req, res, _next) => {
  if (err?.type === 'entity.too.large') return res.status(413).json({ error: 'Payload too large' });
  if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'Malformed JSON body' });
  if (/Origin not allowed/.test(err?.message || '')) return res.status(403).json({ error: 'Origin not allowed' });
  console.error('[server] unhandled error:', err?.message || err);
  if (res.headersSent) return res.end();
  return res.status(500).json({ error: 'Internal server error' });
});

const PORT = process.env.PORT || 3001;
if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`Ummah Sync Pak-LLM Sovereign AI & Webhook Server running on port ${PORT}`);
  });
}

module.exports = { app, server, io, verifyWebhookSignature, verifyFirebaseIdToken };
