import { test, expect } from '@playwright/test';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import path from 'node:path';

const API_PORT = 3400 + Math.floor(Math.random() * 400);
const API_BASE = `http://127.0.0.1:${API_PORT}`;
const WEBHOOK_SECRET = 'whsec_e2e_ummah_sync_secret_2026';

let backendProc;

function sign(rawBody, secret = WEBHOOK_SECRET, timestamp) {
  const payload = timestamp ? `${timestamp}${rawBody}` : rawBody;
  return `sha256=${crypto.createHmac('sha256', secret).update(payload).digest('hex')}`;
}

test.describe.serial('Pak-LLM Sovereign AI Ecosystem — Proxy Routes & HMAC-SHA256 Webhooks', () => {
  test.beforeAll(async () => {
    backendProc = spawn(process.execPath, [path.resolve('backend/server.js')], {
      env: {
        ...process.env,
        PORT: String(API_PORT),
        FORCE_HTTP: 'true',
        PAK_LLM_WEBHOOK_SECRET: WEBHOOK_SECRET,
      },
      stdio: 'pipe',
    });

    // Wait for server health check
    for (let i = 0; i < 30; i++) {
      try {
        const res = await fetch(`${API_BASE}/`);
        if (res.ok) return;
      } catch {
        // retry
      }
      await new Promise((r) => setTimeout(r, 250));
    }
    throw new Error('Backend API server failed to start for E2E tests');
  });

  test.afterAll(() => {
    if (backendProc && !backendProc.killed) {
      backendProc.kill();
    }
  });

  test('GET /api/ai/models returns 200 with genesis, azaadi, and ummah models', async ({ request }) => {
    const res = await request.get(`${API_BASE}/api/ai/models`);
    expect(res.status()).toBe(200);
    const json = await res.json();
    const ids = json.data.map((m) => m.id);
    expect(ids).toContain('pak-llm-v1-genesis');
    expect(ids).toContain('pak-llm-v2-azaadi');
    expect(ids).toContain('pak-llm-v3-ummah');
  });

  test('Chat completion, Super Search, RAG, and Voice proxy routes return grounded 200 responses', async ({ request }) => {
    const chatRes = await request.post(`${API_BASE}/api/ai/chat`, {
      data: {
        model: 'pak-llm-v3-ummah',
        messages: [{ role: 'user', content: 'As-salamu alaykum, summarize Ummah Sync.' }],
        stream: false,
      },
    });
    expect(chatRes.status()).toBe(200);
    const chatJson = await chatRes.json();
    expect(chatJson.model).toBe('pak-llm-v3-ummah');

    const searchRes = await request.post(`${API_BASE}/api/ai/search`, {
      data: { query: 'Pakistan sovereign AI', vertical: 'pakistan', region: 'PK' },
    });
    expect(searchRes.status()).toBe(200);
    const searchJson = await searchRes.json();
    expect(searchJson.region).toBe('PK');
    expect(searchJson.overview).toContain('Pakistan sovereign AI');

    const suggestRes = await request.get(`${API_BASE}/api/ai/search?q=ramadan`);
    expect(suggestRes.status()).toBe(200);

    const ragRes = await request.post(`${API_BASE}/api/ai/rag`, {
      data: { query: 'Shariah privacy guidelines', topK: 4, includeSearchKnowledge: true },
    });
    expect(ragRes.status()).toBe(200);
    const ragJson = await ragRes.json();
    expect(ragJson.topK).toBe(4);

    const voiceModelsRes = await request.get(`${API_BASE}/api/ai/voice`);
    expect(voiceModelsRes.status()).toBe(200);
    const voiceModelsJson = await voiceModelsRes.json();
    expect(voiceModelsJson.service).toContain('Voice of Awam');

    const voiceRes = await request.post(`${API_BASE}/api/ai/voice`, {
      data: { action: 'synthesize', text: 'السلام علیکم', language: 'ur' },
    });
    expect(voiceRes.status()).toBe(200);
  });

  test('POST /api/webhooks/pak-llm rejects missing/tampered signatures with 401 and accepts valid HMAC-SHA256 with 200 idempotently', async ({ request }) => {
    const payload = JSON.stringify({
      id: 'evt_e2e_chat_001',
      type: 'chat.completed',
      data: { model: 'pak-llm-v3-ummah', tokens: 128 },
    });

    // 1. Missing signature -> 401
    const missingRes = await request.post(`${API_BASE}/api/webhooks/pak-llm`, {
      headers: { 'Content-Type': 'application/json' },
      data: payload,
    });
    expect(missingRes.status()).toBe(401);

    // 2. Tampered signature -> 401
    const tamperedSigRes = await request.post(`${API_BASE}/api/webhooks/pak-llm`, {
      headers: {
        'Content-Type': 'application/json',
        'x-pakllm-signature-256': sign(payload, 'wrong_secret'),
      },
      data: payload,
    });
    expect(tamperedSigRes.status()).toBe(401);

    // 3. Valid signature for tampered body -> 401
    const tamperedBodyRes = await request.post(`${API_BASE}/api/webhooks/pak-llm`, {
      headers: {
        'Content-Type': 'application/json',
        'x-pakllm-signature-256': sign(payload),
      },
      data: payload.replace('128', '999'),
    });
    expect(tamperedBodyRes.status()).toBe(401);

    // 4. Valid HMAC-SHA256 signature -> 200 { received: true, duplicate: false }
    const validRes = await request.post(`${API_BASE}/api/webhooks/pak-llm`, {
      headers: {
        'Content-Type': 'application/json',
        'x-pakllm-signature-256': sign(payload),
      },
      data: payload,
    });
    expect(validRes.status()).toBe(200);
    const validJson = await validRes.json();
    expect(validJson.received).toBe(true);
    expect(validJson.eventType).toBe('chat.completed');
    expect(validJson.duplicate).toBe(false);
    expect(validJson.handled).toBe(true);

    // 5. Replaying exact same event -> 200 { received: true, duplicate: true } (idempotent)
    const replayRes = await request.post(`${API_BASE}/api/webhooks/pak-llm`, {
      headers: {
        'Content-Type': 'application/json',
        'x-pakllm-signature-256': sign(payload),
      },
      data: payload,
    });
    expect(replayRes.status()).toBe(200);
    const replayJson = await replayRes.json();
    expect(replayJson.received).toBe(true);
    expect(replayJson.duplicate).toBe(true);

    // 6. Verify all other supported event types succeed
    for (const evtType of ['voice.synthesized', 'voice.transcribed', 'voice.turn_completed', 'voice.call_ended', 'search.completed', 'rag.enriched', 'workflow.completed']) {
      const body = JSON.stringify({ id: `evt_${evtType}`, event: evtType, data: { ok: true }, timestamp: '2026-12-31T12:00:00.000Z' });
      const ts = '1795700000';
      const r = await request.post(`${API_BASE}/api/webhooks/pak-llm`, {
        headers: {
          'Content-Type': 'application/json',
          'x-pakllm-timestamp': ts,
          'x-pakllm-signature-256': sign(body, WEBHOOK_SECRET, ts),
        },
        data: body,
      });
      expect(r.status()).toBe(200);
      const j = await r.json();
      expect(j.received).toBe(true);
      expect(j.handled).toBe(true);
      expect(j.eventType).toBe(evtType);
    }
  });
});
