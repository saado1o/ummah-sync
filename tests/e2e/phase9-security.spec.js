import { test, expect } from '@playwright/test';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { io } from 'socket.io-client';

const API_PORT = 3800 + Math.floor(Math.random() * 400);
const API_BASE = `http://127.0.0.1:${API_PORT}`;
const WEBHOOK_SECRET = 'whsec_e2e_security_audit_2026';

let backendProc;

function sign(rawBody, secret = WEBHOOK_SECRET) {
  return `sha256=${crypto.createHmac('sha256', secret).update(rawBody).digest('hex')}`;
}

async function startBackend(port) {
  const proc = spawn(process.execPath, [path.resolve('backend/server.js')], {
    env: {
      ...process.env,
      PORT: String(port),
      FORCE_HTTP: 'true',
      NODE_ENV: 'production',
      PAK_LLM_WEBHOOK_SECRET: WEBHOOK_SECRET,
      PAK_LLM_API_KEY: '',
    },
    stdio: 'pipe',
  });
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/`);
      if (res.ok) return proc;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  proc.kill();
  throw new Error('Backend security test server failed to start');
}

test.describe.serial('Phase 9: Security Hardening (OWASP ASVS / NIST aligned)', () => {
  test.beforeAll(async () => {
    backendProc = await startBackend(API_PORT);
  });

  test.afterAll(() => {
    if (backendProc && !backendProc.killed) backendProc.kill();
  });

  test('API sends hardened headers, hides server details and never leaks internal upstream URLs', async ({ request }) => {
    const res = await request.get(`${API_BASE}/`);
    expect(res.status()).toBe(200);
    expect(res.headers()['x-content-type-options']).toBe('nosniff');
    expect(res.headers()['x-frame-options']).toBe('DENY');
    expect(res.headers()['referrer-policy']).toBe('no-referrer');
    expect(res.headers()['permissions-policy']).toContain('camera=(self)');
    expect(res.headers()['x-powered-by']).toBeUndefined();

    const body = await res.json();
    expect(body.ai.baseUrl).toBeUndefined();
    expect(JSON.stringify(body)).not.toContain('pak-llm.com');

    const status = await request.get(`${API_BASE}/api/ai/status`);
    expect(status.status()).toBe(200);
    expect(JSON.stringify(await status.json())).not.toContain('pak-llm.com');
  });

  test('CORS rejects untrusted origins and allows the official app origin', async ({ request }) => {
    const evil = await request.fetch(`${API_BASE}/api/ai/status`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'GET' },
    });
    expect(evil.status()).toBe(403);
    expect(evil.headers()['access-control-allow-origin']).toBeUndefined();

    const allowed = await request.fetch(`${API_BASE}/api/ai/status`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://ummah-sync.space', 'Access-Control-Request-Method': 'GET' },
    });
    expect(allowed.status()).toBeLessThan(300);
    expect(allowed.headers()['access-control-allow-origin']).toBe('https://ummah-sync.space');
  });

  test('AI proxy routes enforce strict input validation and size limits', async ({ request }) => {
    const chatUrl = `${API_BASE}/api/ai/chat`;
    const badRole = await request.post(chatUrl, { data: { messages: [{ role: 'developer', content: 'hi' }] } });
    expect(badRole.status()).toBe(400);

    const tooMany = await request.post(chatUrl, {
      data: { messages: Array.from({ length: 60 }, () => ({ role: 'user', content: 'hello' })) },
    });
    expect(tooMany.status()).toBe(400);

    const tooLong = await request.post(chatUrl, {
      data: { messages: [{ role: 'user', content: 'a'.repeat(9000) }] },
    });
    expect(tooLong.status()).toBe(400);

    const badModel = await request.post(chatUrl, {
      data: { model: 'evil-model', messages: [{ role: 'user', content: 'hi' }] },
    });
    expect(badModel.status()).toBe(400);

    const badRag = await request.post(`${API_BASE}/api/ai/rag`, { data: { query: 'test', topK: 999 } });
    expect(badRag.status()).toBe(400);

    const badVoice = await request.post(`${API_BASE}/api/ai/voice`, { data: { action: 'drop-tables' } });
    expect(badVoice.status()).toBe(400);

    const badSuggest = await request.post(`${API_BASE}/api/ai/suggest`, { data: { action: 'evil', text: 'hi' } });
    expect(badSuggest.status()).toBe(400);

    const badVertical = await request.post(`${API_BASE}/api/ai/search`, { data: { query: 'x', vertical: 'evil' } });
    expect(badVertical.status()).toBe(400);

    const malformed = await request.post(chatUrl, {
      headers: { 'Content-Type': 'application/json' },
      data: '{"messages": [',
    });
    expect(malformed.status()).toBe(400);

    const tooLarge = await request.post(chatUrl, {
      headers: { 'Content-Type': 'application/json' },
      data: JSON.stringify({ messages: [{ role: 'user', content: 'x'.repeat(300 * 1024) }] }),
    });
    expect(tooLarge.status()).toBe(413);
  });

  test('Legacy unauthenticated upload endpoints and static uploads are removed', async ({ request }) => {
    const uploadFile = await request.post(`${API_BASE}/api/upload-file`);
    expect(uploadFile.status()).toBe(404);
    const uploadAudio = await request.post(`${API_BASE}/api/upload-audio`);
    expect(uploadAudio.status()).toBe(404);
    const staticUpload = await request.get(`${API_BASE}/uploads/anything`);
    expect(staticUpload.status()).toBe(404);
  });

  test('Webhook rejects malformed / unsigned requests and bounds idempotency cache input', async ({ request }) => {
    const url = `${API_BASE}/api/webhooks/pak-llm`;
    const nonObject = '[1,2,3]';
    const r1 = await request.post(url, {
      headers: { 'Content-Type': 'application/json', 'x-pakllm-signature-256': sign(nonObject) },
      data: nonObject,
    });
    expect(r1.status()).toBe(400);

    const badSig = await request.post(url, {
      headers: { 'Content-Type': 'application/json', 'x-pakllm-signature-256': 'sha256=' + '0'.repeat(64) },
      data: '{"id":"a","type":"chat.completed"}',
    });
    expect(badSig.status()).toBe(401);

    const giantId = JSON.stringify({ id: 'x'.repeat(5000), type: 'chat.completed' });
    const r2 = await request.post(url, {
      headers: { 'Content-Type': 'application/json', 'x-pakllm-signature-256': sign(giantId) },
      data: giantId,
    });
    expect(r2.status()).toBe(200);
    const j = await r2.json();
    expect(j.eventId.length).toBeLessThanOrEqual(128);
    expect(j.duplicate).toBe(false);
  });

  test('Float errors never leak internal error messages', async ({ request }) => {
    const res = await request.post(`${API_BASE}/api/ai/chat`, { data: { messages: [{ role: 'user', content: 'hello' }], stream: true } });
    expect([200, 502]).toContain(res.status());
    if (res.status() === 502) {
      const text = await res.text();
      expect(text).not.toMatch(/stack|at\s+\w+\s+\(|EADDR|ECONN|pak-llm\.com/i);
    }
  });

  test('Socket.IO rejects unauthenticated handshakes and invalid Firebase tokens', async () => {
    const attempt = (auth) =>
      new Promise((resolve) => {
        const socket = io(API_BASE, { auth, transports: ['websocket'], reconnection: false, timeout: 4000 });
        let settled = false;
        const done = (value) => {
          if (settled) return;
          settled = true;
          socket.close();
          resolve(value);
        };
        socket.on('connect', () => done('connected'));
        socket.on('connect_error', (err) => done(err.message));
        setTimeout(() => done('timeout'), 6000);
      });

    expect(await attempt({})).toBe('unauthorized');
    expect(await attempt({ token: 'not-a-valid-jwt' })).toBe('unauthorized');
    expect(await attempt({ token: 'aaa.bbb.ccc' })).toBe('unauthorized');
  });

  test('AI proxy rate limiting returns 429 after the configured burst', async ({ request }) => {
    let limited = false;
    for (let i = 0; i < 60; i++) {
      const res = await request.post(`${API_BASE}/api/ai/chat`, {
        data: { messages: [{ role: 'user', content: `ping ${i}` }] },
      });
      if (res.status() === 429) {
        limited = true;
        expect(res.headers()['retry-after']).toBeTruthy();
        break;
      }
    }
    expect(limited).toBe(true);
  });
});
