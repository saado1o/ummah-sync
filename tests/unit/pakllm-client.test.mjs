import test from 'node:test';
import assert from 'node:assert/strict';
import { createPakLlmClient, PakLlmError } from '../../src/lib/pakllm/client.ts';
import {
  verifyPakLlmSignature,
  computePakLlmSignature,
  dispatchPakLlmWebhookEvent,
  clearWebhookIdempotencyCache,
} from '../../src/lib/pakllm/webhook.ts';

test('PakLlmClient sends Bearer auth, JSON content-type, and Origin: https://ummah-sync.space', async () => {
  const calls = [];
  const mockFetch = async (url, init) => {
    calls.push({ url, init });
    return new Response(
      JSON.stringify({
        object: 'list',
        data: [
          { id: 'pak-llm-v1-genesis' },
          { id: 'pak-llm-v2-azaadi' },
          { id: 'pak-llm-v3-ummah' },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };

  const client = createPakLlmClient({
    baseUrl: 'https://api.pak-llm.com/v1',
    apiKey: 'pak_live_test_key_123',
    fetchImpl: mockFetch,
  });

  const models = await client.listModels();
  assert.equal(models.data.length, 3);
  assert.equal(calls[0].url, 'https://api.pak-llm.com/v1/models');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer pak_live_test_key_123');
  assert.equal(calls[0].init.headers.Origin, 'https://ummah-sync.space');
});

test('PakLlmClient retries with exponential backoff on 429 and 503', async () => {
  let attempts = 0;
  const mockFetch = async () => {
    attempts++;
    if (attempts === 1) return new Response('rate limited', { status: 429 });
    if (attempts === 2) return new Response('unavailable', { status: 503 });
    return new Response(
      JSON.stringify({ model: 'pak-llm-v3-ummah', choices: [{ index: 0, message: { role: 'assistant', content: 'Wa alaykum as-salam' } }] }),
      { status: 200 }
    );
  };

  const client = createPakLlmClient({
    apiKey: 'pak_live_retry',
    baseRetryDelayMs: 10,
    maxRetries: 3,
    fetchImpl: mockFetch,
  });

  const res = await client.chatCompletions({
    model: 'pak-llm-v3-ummah',
    messages: [{ role: 'user', content: 'Salam' }],
  });
  assert.equal(attempts, 3);
  assert.equal(res.choices[0].message.content, 'Wa alaykum as-salam');
});

test('PakLlmClient wraps Voice, Video, Super Search, RAG, and Enterprise Agents endpoints', async () => {
  const seenPaths = [];
  const mockFetch = async (url) => {
    seenPaths.push(new URL(url).pathname + new URL(url).search);
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };

  const client = createPakLlmClient({ apiKey: 'pak_live_all', fetchImpl: mockFetch });
  await client.transcribeVoice({ audioBase64: 'AAA=' });
  await client.synthesizeVoice({ text: 'Salam', language: 'ur' });
  await client.voiceTurn({ text: 'Salam' });
  await client.videoChat({ prompt: 'Hello' });
  await client.searchQuery({ query: 'Pakistan AI', vertical: 'pakistan', region: 'PK' });
  await client.searchSuggest('ummah');
  await client.searchPaa('What is Pak-LLM?');
  await client.ragQuery({ query: 'Zakat rules', topK: 4, includeSearchKnowledge: true });
  await client.callCenterTurn({ sessionId: 's1', transcript: 'Help' });
  await client.kycSession({ userId: 'u1' });
  await client.interviewSession({ candidateName: 'Ali', roleTitle: 'Rust Engineer' });

  assert.deepEqual(seenPaths, [
    '/v1/voice/transcribe',
    '/v1/voice/synthesize',
    '/v1/voice/turn',
    '/v1/video-chat',
    '/v1/search/query',
    '/v1/search/suggest?q=ummah',
    '/v1/search/paa',
    '/v1/rag/query',
    '/v1/call-center/turn',
    '/v1/kyc/session',
    '/v1/interview/session',
  ]);
});

test('PakLlmClient throws PakLlmError on 401 without retrying', async () => {
  let attempts = 0;
  const mockFetch = async () => {
    attempts++;
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  };
  const client = createPakLlmClient({ apiKey: 'bad_key', fetchImpl: mockFetch });
  await assert.rejects(() => client.listModels(), (err) => err instanceof PakLlmError && err.status === 401);
  assert.equal(attempts, 1);
});

test('HMAC-SHA256 webhook verification accepts valid signatures, rejects tampered/missing, and handles idempotency', async () => {
  clearWebhookIdempotencyCache();
  const secret = 'whsec_test_secret_ummah_sync';
  const rawBody = JSON.stringify({ id: 'evt_001', type: 'chat.completed', data: { model: 'pak-llm-v3-ummah' } });
  const sigWithPrefix = computePakLlmSignature(rawBody, secret);
  const sigRawHex = sigWithPrefix.replace(/^sha256=/, '');

  assert.equal(verifyPakLlmSignature(rawBody, sigWithPrefix, secret), true);
  assert.equal(verifyPakLlmSignature(rawBody, sigRawHex, secret), true);
  assert.equal(verifyPakLlmSignature(rawBody, undefined, secret), false);
  assert.equal(verifyPakLlmSignature(rawBody, 'sha256=deadbeef', secret), false);
  assert.equal(verifyPakLlmSignature(rawBody + ' ', sigWithPrefix, secret), false);

  const parsed = JSON.parse(rawBody);
  const first = await dispatchPakLlmWebhookEvent(parsed, rawBody);
  assert.equal(first.received, true);
  assert.equal(first.duplicate, false);
  assert.equal(first.handled, true);

  const second = await dispatchPakLlmWebhookEvent(parsed, rawBody);
  assert.equal(second.received, true);
  assert.equal(second.duplicate, true);
});


test('PakLlmClient defaults to https://api.pak-llm.com/v1 and still supports legacy https://pak-llm.com base URLs', async () => {
  const urls = [];
  const mockFetch = async (url) => {
    urls.push(String(url));
    return new Response(JSON.stringify({ object: 'list', data: [] }), { status: 200 });
  };
  const previousBase = process.env.PAK_LLM_BASE_URL;
  delete process.env.PAK_LLM_BASE_URL;
  try {
    const modern = createPakLlmClient({ apiKey: 'pak_live_modern', fetchImpl: mockFetch });
    await modern.listModels();
    await modern.listVoiceModels();
    assert.equal(urls[0], 'https://api.pak-llm.com/v1/models');
    assert.equal(urls[1], 'https://api.pak-llm.com/v1/voice/models');

    const bareHost = createPakLlmClient({
      baseUrl: 'https://api.pak-llm.com',
      apiKey: 'pak_live_modern',
      fetchImpl: mockFetch,
    });
    await bareHost.listVoiceModels();
    assert.equal(urls[2], 'https://api.pak-llm.com/v1/voice/models');

    const legacy = createPakLlmClient({
      baseUrl: 'https://pak-llm.com',
      apiKey: 'pak_live_legacy',
      fetchImpl: mockFetch,
    });
    await legacy.listModels();
    assert.equal(urls[3], 'https://pak-llm.com/api/v1/models');
  } finally {
    if (previousBase === undefined) delete process.env.PAK_LLM_BASE_URL;
    else process.env.PAK_LLM_BASE_URL = previousBase;
  }
});

test('PakLlmClient supports https://api.pak-llm.com/v1, x-api-key header, input+guidelines, and Voice of Awam models', async () => {
  const calls = [];
  const mockFetch = async (url, init) => {
    calls.push({ url: String(url), init });
    return new Response(JSON.stringify({ ok: true, data: [] }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };

  const client = createPakLlmClient({
    baseUrl: 'https://api.pak-llm.com/v1',
    apiKey: 'pak_live_v3_test',
    fetchImpl: mockFetch,
  });

  await client.chatCompletions({
    input: 'Hello, how are you?',
    model: 'pak-llm-v3-ummah',
    guidelines: { tone: 'formal', style: 'professional' },
  });
  await client.listVoiceModels();
  await client.transcribeVoice({ audio: 'https://example.com/audio.mp3', language: 'ur-PK', format: 'text' });

  assert.equal(calls[0].url, 'https://api.pak-llm.com/v1/chat/completions');
  assert.equal(calls[0].init.headers['x-api-key'], 'pak_live_v3_test');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer pak_live_v3_test');
  const chatBody = JSON.parse(calls[0].init.body);
  assert.equal(chatBody.input, 'Hello, how are you?');
  assert.deepEqual(chatBody.guidelines, { tone: 'formal', style: 'professional' });

  // When only OpenAI-style messages are supplied, input is derived from the last user turn.
  await client.chatCompletions({
    model: 'pak-llm-v3-ummah',
    messages: [{ role: 'user', content: 'As-salamu alaykum' }],
  });
  const derivedBody = JSON.parse(calls[3].init.body);
  assert.equal(derivedBody.input, 'As-salamu alaykum');

  assert.equal(calls[1].url, 'https://api.pak-llm.com/v1/voice/models');
  assert.equal(calls[2].url, 'https://api.pak-llm.com/v1/voice/transcribe');
});

test('Timestamped HMAC-SHA256 webhook verification (x-pakllm-timestamp + x-pakllm-signature-256) and voice.call_ended', async () => {
  clearWebhookIdempotencyCache();
  const secret = 'whsec_voice_of_awam_secret';
  const timestamp = '1735700000';
  const rawBody = JSON.stringify({
    event: 'voice.call_ended',
    data: { turn_id: '12345', text: 'As-salamu alaykum' },
    timestamp: '2026-12-31T12:00:00.000Z',
  });

  const validSig = computePakLlmSignature(rawBody, secret, timestamp);
  assert.equal(verifyPakLlmSignature(rawBody, validSig, secret, timestamp), true);
  assert.equal(verifyPakLlmSignature(rawBody, validSig, secret, '9999999999'), false);
  assert.equal(verifyPakLlmSignature(rawBody, 'sha256=deadbeef', secret, timestamp), false);

  const dispatched = await dispatchPakLlmWebhookEvent(JSON.parse(rawBody), rawBody);
  assert.equal(dispatched.received, true);
  assert.equal(dispatched.eventType, 'voice.call_ended');
  assert.equal(dispatched.handled, true);
});
