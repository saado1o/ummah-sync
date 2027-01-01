# Pak-LLM v3.0 Ummah + Voice of Awam (34 Languages) Integration

## Server configuration (Vercel / backend)

Set these server-only environment variables (never expose to Vite/client bundles):

```env
PAK_LLM_BASE_URL=https://api.pak-llm.com/v1
PAK_LLM_API_KEY=pak_live_replace_with_your_key
PAK_LLM_WEBHOOK_SECRET=whsec_replace_with_your_webhook_secret
```

Legacy base URLs (`https://pak-llm.com` and `https://pak-llm.com/api/v1`) are also accepted and normalized automatically.

## Chat and Voice endpoints

- Chat: `POST /api/ai/chat` → upstream `POST https://api.pak-llm.com/v1/chat/completions`
  - Payload: `{ model: "pak-llm-v3-ummah", input, guidelines: { tone, style }, messages?, stream? }`
  - Auth: `Authorization: Bearer <PAK_LLM_API_KEY>` and `x-api-key: <PAK_LLM_API_KEY>`
- Voice models: `GET /api/ai/voice` or `POST /api/ai/voice { action: "models" }` → upstream `/voice/models`
- Voice transcribe: `POST /api/ai/voice { action: "transcribe", audio | audioBase64, language, format }` → upstream `/voice/transcribe`
- Voice synthesize / turn: `POST /api/ai/voice` with `action: "synthesize"` or `"turn"`
- Video / search / RAG / enterprise agent wrappers live in `src/lib/pakllm/client.ts`.

When `PAK_LLM_API_KEY` is not configured, server routes return deterministic `fallback: true` responses so the UI remains functional.

## Webhooks (HMAC-SHA256)

Endpoint: `POST /api/webhooks/pak-llm` (Vercel) or `POST /api/webhooks/pak-llm` on `backend/server.js`.

Headers:

```text
x-pakllm-signature-256: sha256=<hex>
x-pakllm-timestamp: <timestamp>
```

Verification accepts Pak-LLM's canonical raw-body signature (`HMAC-SHA256(PAK_LLM_WEBHOOK_SECRET, rawBody)`) as well as the legacy timestamp-prefixed format, compares in constant time, and returns `401` for missing/invalid signatures. Supported events include `voice.synthesized`, `voice.transcribed`, `voice.turn_completed`, `voice.call_ended`, plus chat/search/RAG/workflow completion events. Duplicate event ids are handled idempotently.

## Verification

```bash
node --test tests/unit/pakllm-client.test.mjs
npx playwright test tests/e2e/pakllm-ecosystem.spec.js tests/e2e/phase3-pak-llm.spec.js
```
