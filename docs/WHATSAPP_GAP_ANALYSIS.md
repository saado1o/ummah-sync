# Ummah Sync vs WhatsApp Feature Gap Analysis (1 Jan 2027)

This audit compares Ummah Sync's shipping web/PWA app (and native shells) feature-by-feature against WhatsApp's core personal/community feature set, then records the upgrades completed in this pass and remaining roadmap items.

## Feature matrix

| Area | WhatsApp capability | Ummah Sync status | Notes / action taken |
|---|---|---|---|
| Account & onboarding | Phone/email signup, profile setup | **Implemented** | SBF Account (OAuth 2.1 / OIDC PKCE S256 BFF) + Firebase Email/Password, Phone + PIN, Google on web. Minimal login page with one primary SBF button and SBF Consultancy branding. |
| Auth resilience | Session survives reloads | **Upgraded** | SBF session cookie now stores access + refresh tokens; BFF transparently refreshes access tokens and revokes refresh tokens on sign-out. |
| Chat list | Chats, unread, groups, archived, pinned, muted | **Implemented** | Folder filters (All / Unread / Groups / Channels / Communities / AI), search, pin/mute/archive, archive view. |
| New conversations | 1:1, groups, communities, channels, secret chats | **Implemented** | 1:1 encrypted chat, Group, Broadcast Channel, Community Hub, Secret Chat (60s self-destruct), plus broadcast-style Channels. |
| Messaging | Reply, edit, delete, forward, react, star, pin, copy, polls | **Implemented** | Reply previews, edit + `(edited)`, delete tombstone, forwarding (preserves media/attachments), emoji reactions, starred messages modal, pinned banner, polls with voting, copy. |
| Disappearing messages | Per-chat timer | **Implemented** | Off / 5s secret / 1m / 24h timer in Safety Number modal; auto-clears local messages. |
| Media & attachments | Photos, documents, voice notes, lightbox, media gallery | **Implemented** | Image preview + lightbox, document bubble, voice notes with 1x/1.5x/2x playback, unsafe file extension blocking, chat media drawer. |
| Voice / video calls | 1:1 calls, mute, speaker, camera, screen share, call log | **Implemented (UI + WebRTC wiring)** | Voice/video overlays with mute/speaker/camera/screen-share/end controls and call history. Multi-party SFU routing remains roadmap. |
| Status / Stories | 24h text/media status | **Implemented** | Status composer, background presets, 24h status list and viewer. |
| Channels & Communities | Broadcast channels, community hubs | **Implemented** | Channel/Community chat types, preview pages (`/c/:slug`), public directory. |
| Privacy & safety | Block, report, last seen, read receipts, app lock, E2EE | **Implemented** | Block/unblock senders, report messages with moderation feedback, last-seen privacy, read-receipt toggle, 60-digit safety number, PBKDF2 App-Lock PIN, privacy blur on tab hide. |
| Account deletion | Delete account & data | **Implemented** | Deletes profile/messages, Firebase Auth user (with Google re-auth), or clears SBF BFF session. |
| **Cloud chat backup** | Encrypted chat + media backup with explicit consent, restore, delete | **Newly implemented** | SBF Account users get encrypted backups stored on git-pub.space (Postgres + encrypted blobs): profile, chats, full message history, starred/call/safety state, and media (photos/voice/files) transferred in chunks. Explicit consent required server-side; schedule (manual/daily/weekly), media toggle, backup/restore/delete, and automatic due-backup check. |
| AI assistant | Meta AI-style assistant in chats | **Implemented & fixed live** | Pak-LLM v3.0 Ummah chat now connected to the live model via server-side proxy (no browser secrets), reliable SSE streaming with retry/warmup, quick compose chips, @Pak-LLM mentions, Incognito AI mode. |
| Voice AI assistant | Voice transcription / spoken conversation | **Implemented & integrated** | Zara Voice AI dedicated key (`PAK_LLM_ZARA_API_KEY`) and webhook secret configured; `/api/ai/voice` supports models, transcribe, synthesize, and Zara persona turn with resilient fallbacks; `/api/webhooks/zara` verified live. In Pak-LLM AI chat, the mic button records a voice note, captures/transcribes speech, gets the Pak-LLM AI answer, and replies with a synthesized Zara voice note (MP3) plus text; browser TTS/silent-audio fallback keeps E2E/offline flows working. |
| Navigation CTA | Open app | **Updated** | Navbar/mobile CTA wording changed from "Open Web App" to "Open App". |
| Linked devices / multi-device | Companion devices, desktop mirror | **Partial / roadmap** | Web + native shells share the same web codebase; independent device linking and live multi-device message fan-out are 1.0.1 roadmap. |
| Native social auth | Google/Apple/Facebook one-tap on mobile | **Partial / roadmap** | Google web auth works; native Google and Sign in with Apple SDK parity planned for 1.0.1. |
| Broadcast lists | Send to multiple chat lists at once | **Roadmap** | Channels cover one-to-many broadcast; personal multi-recipient broadcast lists are planned. |
| Business tools | Catalog, Business API, labels | **Out of scope** | Ummah Sync is a privacy/community messenger, not a commerce catalog app. |

## What changed in this pass

1. **Cloud backup to git-pub.space via SBF**
   - New git-pub.space API `routes_ummah_backup.py` with SBF OAuth scopes `sync.read` / `sync.write`, owner isolation by `sub`, consent enforcement, envelope-encrypted snapshots/media, chunked upload/download, restore, delete-one, and delete-all.
   - New database tables: `ummah_backup_settings`, `ummah_backups`, `ummah_backup_media`.
   - New BFF routes under `api/backup/*` with automatic access-token refresh; access tokens never reach the browser.
   - Settings → Cloud Backup UI with consent checkbox, media toggle, schedule selector, backup progress, backup history, restore, delete, and auto-backup check when a scheduled backup is due.
2. **Pak-LLM AI fixed**
   - Production base URL/origin corrected to `https://pak-llm.com/api/v1` + `Origin: https://pak-llm.com` (the legacy `ummah-sync.space` origin was rejected with 403, and `api.pak-llm.com` had an invalid TLS certificate).
   - Serverless chat route now uses the reliable non-streaming upstream completion and relays tokens in SSE format; frontend supports both SSE and JSON responses.
   - `PAK_LLM_API_KEY`, `PAK_LLM_BASE_URL`, `PAK_LLM_MODEL`, and `PAK_LLM_WEBHOOK_SECRET` configured in Vercel; live chat + signed webhook verified.
   - `VITE_BACKEND_URL` pointed back to `https://ummah-sync.space` so the browser no longer calls the stale legacy Render backend.
3. **Login UX cleanup**
   - One primary "Continue with SBF Account" button with the SBF Consultancy mark, minimal card, SBF Consultancy wordmark, and other sign-in methods tucked behind one compact "Other sign-in options" disclosure.
   - Navbar CTA renamed to "Open App".
4. **Automated verification**
   - `tests/e2e/whatsapp-feature-audit.spec.js` covers chat list management, new chat types, rich messaging, status, calls, safety number, settings/theme and permissions.
   - `tests/e2e/cloud-backup.spec.js` covers consent gating, encrypted snapshot + chunked media backup, history listing, restore, delete against mocked git-pub API, and the session-expired "Reconnect SBF Account" action.
   - `tests/e2e/zara-voice-ai.spec.js` covers mic recording in Pak-LLM AI chat → voice note with transcript → Pak-LLM AI reply → Zara synthesized voice output (audio bubble), plus regular-chat voice notes staying non-AI.
   - `tests/unit/backup-service.test.mjs` covers base64/gzip snapshot codec, media extraction/restoration, secret stripping, and serialized backup requests (refresh-rotation safety).
   - Live cloud backup reliability: git-pub.space persists SBF refresh tokens/revocations/local subjects across restarts; the BFF retries transient Render 502s and serializes client backup requests so parallel calls cannot race SBF refresh-token rotation.

## Remaining roadmap

- Automatic scheduled backup execution currently runs when the app is opened (client-side due check); a server-side cron can be added once background jobs are enabled.
- Multi-recipient Broadcast Lists and true multi-party group calls (SFU).
- Linked devices / QR pairing and cross-device live sync.
- Native Google + Sign in with Apple SDK flows for iOS/macOS/Android.
