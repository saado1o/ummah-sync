const express = require('express');
const https = require('https');
const http = require('http');
const cors = require('cors');
const crypto = require('crypto');
require('dotenv').config();
const socketIo = require('socket.io');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const os = require('os');
const pakLlm = require('./services/pakLlm');

const app = express();
const isProduction = process.env.NODE_ENV === 'production';

const ALLOWED_ORIGINS = [
  'https://ummah-sync.space',
  'https://www.ummah-sync.space',
  'https://ummah-sync.vercel.app',
  'tauri://localhost',
  'http://tauri.localhost',
  'capacitor://localhost',
  'http://localhost:5173',
  'https://localhost:5173',
  'http://127.0.0.1:5173',
];

const corsOptions = {
  origin(origin, callback) {
    if (!origin || ALLOWED_ORIGINS.includes(origin) || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
      return callback(null, true);
    }
    return callback(new Error(`Origin ${origin} not allowed by Ummah Sync CORS policy`));
  },
  methods: ['GET', 'POST', 'OPTIONS'],
  credentials: true,
};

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

app.use(cors(corsOptions));

// ===== HMAC-SHA256 Signed Pak-LLM Webhook Receiver (RAW BODY BEFORE JSON PARSING) =====
const processedWebhooks = new Map();
const SUPPORTED_WEBHOOK_EVENTS = new Set([
  'chat.completed',
  'voice.synthesized',
  'voice.transcribed',
  'voice.turn_completed',
  'search.completed',
  'rag.enriched',
  'workflow.completed',
]);

function verifyWebhookSignature(rawBody, sigHeader, secret) {
  if (!secret || !sigHeader) return false;
  const providedHex = String(sigHeader).trim().replace(/^sha256=/i, '').toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(providedHex)) return false;
  const expectedHex = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(providedHex, 'hex');
  const b = Buffer.from(expectedHex, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

app.post('/api/webhooks/pak-llm', express.raw({ type: '*/*', limit: '2mb' }), (req, res) => {
  const rawBody = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : String(req.body || '');
  const signature = req.headers['x-pakllm-signature-256'];
  const secret = process.env.PAK_LLM_WEBHOOK_SECRET;

  if (!verifyWebhookSignature(rawBody, signature, secret)) {
    return res.status(401).json({ error: 'Invalid or missing x-pakllm-signature-256 signature' });
  }

  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return res.status(400).json({ error: 'Malformed JSON payload' });
  }

  const eventType = String(event.type || event.event || 'unknown');
  const eventId = event.id || crypto.createHash('sha256').update(`${eventType}:${rawBody}`).digest('hex').slice(0, 24);
  const duplicate = processedWebhooks.has(eventId);
  if (!duplicate) {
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

// Standard JSON middleware for all non-webhook routes
app.use(express.json({ limit: '5mb' }));

// Health check
app.get('/', (req, res) => {
  res.json({
    status: 'ok',
    service: 'ummah-sync-backend',
    domain: 'https://ummah-sync.space',
    ai: pakLlm.getStatus(),
  });
});

// Static uploads
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
app.use('/uploads', express.static(uploadsDir));

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadsDir),
    filename: (req, file, cb) => cb(null, `${Date.now()}-${path.basename(file.originalname)}`),
  }),
  limits: { fileSize: 25 * 1024 * 1024 },
});

app.post('/api/upload-audio', upload.single('audio'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No audio file uploaded' });
  const host = req.headers.host || 'localhost:3001';
  const protocol = req.protocol === 'https' || req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
  res.json({ url: `${protocol}://${host}/uploads/${req.file.filename}` });
});

app.post('/api/upload-file', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  const host = req.headers.host || 'localhost:3001';
  const protocol = req.protocol === 'https' || req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
  res.json({ url: `${protocol}://${host}/uploads/${req.file.filename}`, name: req.file.originalname, type: req.file.mimetype });
});

// ===== Pak-LLM Sovereign AI Proxy Routes =====
app.get('/api/ai/status', (req, res) => res.json(pakLlm.getStatus()));

app.get('/api/ai/models', async (req, res) => {
  const apiKey = process.env.PAK_LLM_API_KEY;
  const base = (process.env.PAK_LLM_BASE_URL || 'https://pak-llm.com').replace(/\/+$/, '');
  if (!apiKey) {
    return res.json({
      object: 'list',
      source: 'catalog-fallback',
      data: [
        { id: 'pak-llm-v1-genesis', object: 'model', owned_by: 'SBF Consultancy (Pvt.) Ltd.' },
        { id: 'pak-llm-v2-azaadi', object: 'model', owned_by: 'SBF Consultancy (Pvt.) Ltd.' },
        { id: 'pak-llm-v3-ummah', object: 'model', owned_by: 'SBF Consultancy (Pvt.) Ltd.' },
      ],
    });
  }
  try {
    const r = await fetch(`${base}/api/v1/models`, {
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', Origin: 'https://ummah-sync.space' },
    });
    const data = await r.json();
    res.status(r.status).json(data);
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.post('/api/ai/chat', async (req, res) => {
  const { messages = [], prompt, incognito = false, stream = false } = req.body || {};
  const normalizedMessages = Array.isArray(messages) && messages.length > 0
    ? messages
    : [{ role: 'user', content: String(prompt || '') }];
  try {
    if (stream) {
      await pakLlm.streamChatToSse(normalizedMessages, res, { incognito: Boolean(incognito) });
    } else {
      const result = await pakLlm.chatCompletion(normalizedMessages, { incognito: Boolean(incognito) });
      res.json(result);
    }
  } catch (error) {
    res.status(500).json({ error: 'Pak-LLM AI inference failed', model: pakLlm.PAK_LLM_MODEL });
  }
});

const handleSuggest = async (req, res) => {
  const { action, text, context } = req.body || {};
  const validActions = ['formal', 'urdu', 'islamic_greeting', 'summarize', 'proofread'];
  if (!validActions.includes(action)) {
    return res.status(400).json({ error: `Invalid action. Use one of: ${validActions.join(', ')}` });
  }
  try {
    res.json(await pakLlm.suggestDraft(action, text, context));
  } catch {
    res.status(500).json({ error: 'Pak-LLM AI suggestion failed' });
  }
};
app.post('/api/ai/suggest', handleSuggest);
app.post('/api/ai-suggest', handleSuggest);

app.post('/api/ai/search', async (req, res) => {
  const { query = '', vertical = 'all', region = 'PK', model, privateMode = false, mode = 'query', question } = req.body || {};
  const apiKey = process.env.PAK_LLM_API_KEY;
  const base = (process.env.PAK_LLM_BASE_URL || 'https://pak-llm.com').replace(/\/+$/, '');
  if (!apiKey) {
    return res.json({
      query: question || query,
      vertical,
      region,
      overview: `Pak-LLM Super Search grounded overview for "${question || query}".`,
      results: [],
      fallback: true,
    });
  }
  try {
    const endpoint = mode === 'paa' ? '/api/search/paa' : '/api/search/query';
    const payload = mode === 'paa' ? { question: question || query } : { query, vertical, region, model, privateMode };
    const r = await fetch(`${base}${endpoint}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', Origin: 'https://ummah-sync.space' },
      body: JSON.stringify(payload),
    });
    res.status(r.status).json(await r.json());
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.get('/api/ai/search', async (req, res) => {
  const q = String(req.query.q || '');
  const apiKey = process.env.PAK_LLM_API_KEY;
  const base = (process.env.PAK_LLM_BASE_URL || 'https://pak-llm.com').replace(/\/+$/, '');
  if (!apiKey) {
    return res.json({ query: q, suggestions: [`${q} Pakistan`, `${q} Urdu`, `${q} Ummah Sync`], fallback: true });
  }
  try {
    const r = await fetch(`${base}/api/search/suggest?q=${encodeURIComponent(q)}`, {
      headers: { Authorization: `Bearer ${apiKey}`, Origin: 'https://ummah-sync.space' },
    });
    res.status(r.status).json(await r.json());
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.post('/api/ai/rag', async (req, res) => {
  const { query = '', topK = 4, includeSearchKnowledge = true } = req.body || {};
  const apiKey = process.env.PAK_LLM_API_KEY;
  const base = (process.env.PAK_LLM_BASE_URL || 'https://pak-llm.com').replace(/\/+$/, '');
  if (!apiKey) {
    return res.json({ query, topK, includeSearchKnowledge, answer: `Pak-LLM Sovereign RAG grounded answer for "${query}".`, citations: [], fallback: true });
  }
  try {
    const r = await fetch(`${base}/api/rag/query`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', Origin: 'https://ummah-sync.space' },
      body: JSON.stringify({ query, topK, includeSearchKnowledge }),
    });
    res.status(r.status).json(await r.json());
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.post('/api/ai/voice', async (req, res) => {
  const { action = 'turn', ...rest } = req.body || {};
  const apiKey = process.env.PAK_LLM_API_KEY;
  const base = (process.env.PAK_LLM_BASE_URL || 'https://pak-llm.com').replace(/\/+$/, '');
  if (!apiKey) {
    return res.json({ ok: true, action, language: rest.language || 'ur', fallback: true });
  }
  const map = { transcribe: '/api/v1/voice/transcribe', synthesize: '/api/v1/voice/synthesize', turn: '/api/v1/voice/turn' };
  try {
    const r = await fetch(`${base}${map[action] || map.turn}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', Origin: 'https://ummah-sync.space' },
      body: JSON.stringify(rest),
    });
    res.status(r.status).json(await r.json());
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

// ===== Targeted WebRTC Signaling & Presence Server =====
const io = socketIo(server, { cors: corsOptions });
const socketToUser = new Map();
const userToSockets = new Map();

function emitToTarget(targetId, event, payload, senderSocket) {
  if (!targetId) return;
  if (targetId === 'global' || targetId.startsWith('Group: ') || targetId.startsWith('Community: ')) {
    senderSocket.to(targetId).emit(event, payload);
    return;
  }
  const sockets = userToSockets.get(targetId);
  if (sockets) {
    for (const sid of sockets) io.to(sid).emit(event, payload);
  }
}

io.on('connection', (socket) => {
  socket.on('join', (userId) => {
    if (!userId) return;
    socketToUser.set(socket.id, userId);
    if (!userToSockets.has(userId)) userToSockets.set(userId, new Set());
    userToSockets.get(userId).add(socket.id);
    socket.join('global');
    socket.broadcast.emit('presence-update', { userId, online: true, lastSeen: Date.now() });
    socket.emit('online-users', Array.from(userToSockets.keys()));
  });

  socket.on('join-room', (roomId) => { if (roomId) socket.join(roomId); });
  socket.on('typing', ({ roomId, userId, isTyping }) => emitToTarget(roomId, 'typing', { roomId, userId, isTyping }, socket));
  socket.on('call-user', (data) => emitToTarget(data?.to, 'call-made', data, socket));
  socket.on('answer-call', (data) => emitToTarget(data?.to, 'call-answered', data, socket));
  socket.on('ice-candidate', (data) => emitToTarget(data?.to, 'ice-candidate', data, socket));
  socket.on('end-call', (data) => emitToTarget(data?.to, 'call-ended', data, socket));

  socket.on('disconnect', () => {
    const userId = socketToUser.get(socket.id);
    socketToUser.delete(socket.id);
    if (userId && userToSockets.has(userId)) {
      userToSockets.get(userId).delete(socket.id);
      if (userToSockets.get(userId).size === 0) {
        userToSockets.delete(userId);
        socket.broadcast.emit('presence-update', { userId, online: false, lastSeen: Date.now() });
      }
    }
  });
});

const PORT = process.env.PORT || 3001;
if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`Ummah Sync Pak-LLM Sovereign AI & Webhook Server running on port ${PORT}`);
  });
}

module.exports = { app, server, verifyWebhookSignature };
