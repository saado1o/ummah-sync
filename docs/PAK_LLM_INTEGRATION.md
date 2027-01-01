# Pak-LLM v3.0 Ummah + Voice of Awam / Zara Voice AI Integration

## Server configuration (Vercel / backend)

Set these server-only environment variables (never expose to Vite/client bundles):

```env
PAK_LLM_BASE_URL=https://pak-llm.com/api/v1
PAK_LLM_MODEL=pak-llm-v3-ummah
PAK_LLM_API_KEY=pak_live_replace_with_your_key
PAK_LLM_WEBHOOK_SECRET=whsec_replace_with_your_webhook_secret

# Dedicated Zara Voice AI Assistant key + webhook
PAK_LLM_ZARA_API_KEY=pak_live_replace_with_zara_voice_key
PAK_LLM_ZARA_WEBHOOK_SECRET=whsec_replace_with_zara_webhook_secret
```

Legacy base URLs (`https://pak-llm.com`, `https://pak-llm.com/api/v1`) are normalized automatically. Requests use `Origin: https://pak-llm.com`; Pak-LLM rejects other browser-style origins (the old `ummah-sync.space` origin caused 403, and `https://api.pak-llm.com` currently has an invalid TLS certificate).

## Chat and Voice endpoints

- Chat: `POST /api/ai/chat` → upstream `POST https://pak-llm.com/api/v1/chat/completions`
  - Payload: `{ model: "pak-llm-v3-ummah", input, guidelines: { tone, style }, messages, stream }`
  - Auth: `Authorization: Bearer <PAK_LLM_API_KEY>` and `x-api-key: <PAK_LLM_API_KEY>`
  - Streaming: the serverless/backend proxies call Pak-LLM's reliable standard completion endpoint and relay tokens as SSE `{ token }` events.
- Voice models: `GET /api/ai/voice` or `POST /api/ai/voice { action: "models" }` → upstream `/api/voice/models`
- Voice transcribe: `POST /api/ai/voice { action: "transcribe", audio | audioBase64 | audio_base64, language, format }` → upstream `/api/v1/voice/transcribe`
- Voice synthesize: `POST /api/ai/voice { action: "synthesize", text, language, format }` → upstream `/api/v1/voice/synthesize`
- Zara Voice AI turn: `POST /api/ai/voice { action: "turn", query | text, language, persona: "zara-urdu", audioBase64? }` → upstream `/api/v1/voice/turn` (uses `PAK_LLM_ZARA_API_KEY` first, falling back to `PAK_LLM_API_KEY`)
- Video avatar: `POST /api/ai/video-chat` also prefers `PAK_LLM_ZARA_API_KEY`.
- Video / search / RAG / enterprise agent wrappers live in `src/lib/pakllm/client.ts`.

When neither Pak-LLM key is configured, server routes return deterministic `fallback: true` responses so the UI remains functional.

## Webhooks (HMAC-SHA256)

Endpoints:

- Ummah chat/webhooks: `POST /api/webhooks/pak-llm`
- Zara Voice AI webhooks: `POST /api/webhooks/zara`

Headers:

```text
x-pakllm-signature-256: sha256=<hex>
x-pakllm-timestamp: <timestamp>
```

Verification accepts Pak-LLM's canonical raw-body signature (`HMAC-SHA256(secret, rawBody)`) as well as the timestamp-prefixed format (`HMAC-SHA256(secret, timestamp + rawBody)`), compares in constant time, and returns `401` for missing/invalid signatures. The Ummah webhook uses `PAK_LLM_WEBHOOK_SECRET`; the Zara webhook prefers `PAK_LLM_ZARA_WEBHOOK_SECRET` (fallback `ZARA_WEBHOOK_SECRET`). Supported events include `voice.synthesized`, `voice.transcribed`, `voice.turn_completed`, `voice.call_ended`, plus chat/search/RAG/workflow completion events. Duplicate event ids are handled idempotently.

## Verification

```bash
node --test tests/unit/pakllm-client.test.mjs
npx playwright test tests/e2e/pakllm-ecosystem.spec.js tests/e2e/phase3-pak-llm.spec.js
```
