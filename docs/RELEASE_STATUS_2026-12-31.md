# Ummah Sync 1.0.0 — Store Release Status (updated 2 Jan 2027)

## Summary

| Store | Product | Status | Next action |
|---|---|---|---|
| Apple App Store (iOS) | `space.ummahsync.app` (app id `6854240091`) | **Waiting for Review** — build 18 (1.0), submitted 2027-01-02 06:17 UTC | Wait for Apple review (typically 24–48 h). |
| Mac App Store (macOS) | `space.ummahsync.app` (app id `6854240091`) | **Waiting for Review** — build 18 (1.0), submitted 2027-01-02 06:17 UTC | Wait for Apple review (typically 24–48 h). |
| Microsoft Store | `9PLLK7HGTDHM` | **Published / live** | Store page returns HTTP 200; no action. |
| Google Play | `space.ummahsync.app` (app id `4973854525258533460`) | **Production release versionCode 2 submitted** (1.0.0) | Previous versionCode 1 live; wait for Google Play review. |

## Apple App Store Connect (Build 18)

- Final submitted source: commit `0b9c0a8` on branch `main` (includes all 2 Jan 2027 web/auth/backup/sync fixes).
- Final builds: iOS build 18 `89a25572-eb69-4fbe-a7ff-d190636e23b9` (VALID), macOS build 18 `6222c1df-b413-467e-8e73-fa31ebe36347` (VALID); both `usesNonExemptEncryption=false`.
- Build 17 and earlier are superseded. Active review submissions:
  - iOS: `c80a7908-7f7a-475e-acb9-7754c36af9bc` — `WAITING_FOR_REVIEW`, submitted 2027-01-02 06:17:38 UTC.
  - macOS: `e421ec98-fa16-414d-b152-44c34556e9fb` — `WAITING_FOR_REVIEW`, submitted 2027-01-02 06:17:47 UTC.
- What changed in build 18 vs. build 17:
  - Restored Firebase email/password, phone + PIN, and Google sign-in alongside SBF Auth on web.
  - Exact local-first session/profile/chat history restore plus authenticated `/api/sync/state` and `/api/sync/messages` persistence.
  - Consent-based encrypted cloud backup to git-pub.space and Admin Account Activity audit.
  - Latest UX/AI/voice, persistence, and messaging parity fixes from `main`.
- App Review notes remain in place for both platforms (demo account, direct login flow, permissions, report/block, Settings > Delete Account & Data, and external services).
- App Review screen recording `ummah-sync-ios-review-demo.mp4` (30 s, trimmed from an iPhone Simulator recording on the submitted build; shows launch, clean login screen, App Review demo-account sign-in, permissions setup, Chats list, and opening SBF Global Team) is `COMPLETE` and attached to both iOS and macOS review details (1,196,310 bytes).
- Existing metadata/assets remain in place: app info, version metadata, iPhone/iPad/Mac screenshots, pricing (free), 175 territories (China mainland excluded), age rating, published App Privacy (7 data types), demo account, contact Saad Bin Farrukh (+92-345-3204802, `saad@sbf-consultancy.net`).
- Export compliance: `ITSAppUsesNonExemptEncryption=false` in Info.plist; builds marked non-exempt encryption = false in ASC.

## Google Play (Android)

- Version code 2 of `space.ummahsync.app` (versionName 1.0.0) built from `main` commit `0b9c0a8` and submitted to the production track on 2027-01-02.
- Android Publisher edit committed with `status: completed`; store listing text, phone/10-inch screenshots, feature graphic, and icon refreshed during the submission.
- Previous version code 1 (`completed`) remains the live production release while version code 2 is reviewed by Google Play.

## Web / authentication / AI integration (main branch)

- **Sign in with SBF (OAuth 2.1 / OIDC PKCE S256 BFF)**:
  - Fixed SBF token exchange by sending the JSON body expected by `https://auth.git-pub.space/oauth2/token` (with form-encoded fallback for standard OIDC providers).
  - Verified live sign-up, callback, HttpOnly signed session cookie, `/api/auth/session`, app entry, sign-out, and sign-in with a real SBF account.
  - Sign-out calls `POST /oauth2/logout` / `/oauth2/revoke` with Bearer token server-side and clears local cookies cleanly; UI clears immediately instead of blocking on cold serverless calls.
  - Added missing `SBF_CLIENT_UMMAH_SYNC_SECRET` configuration for the SBF IdP production client (`sbf-web-ummah-sync`) so confidential token exchange works.
- **Firebase sign-in methods restored alongside SBF**:
  - Login page keeps SBF primary buttons and also shows Firebase Email/Password, Phone + PIN, and Continue with Google on web.
  - CSP updated to allow Google/Firebase auth endpoints in `index.html`, `vercel.json`, and Tauri config.
  - Restored Firebase Auth account deletion (with Google re-authentication), Firestore profile creation, and Socket.IO Firebase token auth alongside SBF BFF sessions.
  - Live verified Firebase email login and sign-out on `https://ummah-sync.space/app`.
- **Pak-LLM v3.0 Ummah + Voice of Awam (34 Languages)**:
  - Default upstream base updated to `https://api.pak-llm.com/v1` (legacy `https://pak-llm.com` base URLs still normalized).
  - Chat payload sends `input` + `model` + `guidelines` (+ messages), Voice models/transcribe/synthesize/turn endpoints wired, and timestamped HMAC-SHA256 webhook verification (`x-pakllm-timestamp` + `x-pakllm-signature-256`) implemented for all voice events including `voice.call_ended`.
  - Vercel production `PAK_LLM_BASE_URL` updated to `https://api.pak-llm.com/v1`.
  - Live fallback responses confirmed for `/api/ai/chat` and `/api/ai/voice`; unsigned `/api/webhooks/pak-llm` correctly returns 401.
  - **Follow-up:** add `PAK_LLM_API_KEY` and `PAK_LLM_WEBHOOK_SECRET` to Vercel production to enable live inference and signed webhook delivery (keys were not provided in the repository).

## Additional upgrades (1 Jan 2027 follow-up)

- **Cloud Backup to git-pub.space**: SBF Account users can opt in (explicit consent) and back up profile, chat history, settings, and media to git-pub.space. Backend tables/API live on Render; BFF routes add automatic token refresh; Settings UI supports manual/daily/weekly schedule, media toggle, backup/restore/delete, automatic due backup, and delete-all. Verified live with SBF test account (backup, list, restore).
- **Pak-LLM live connection fixed**: corrected endpoint to `https://pak-llm.com/api/v1` with `Origin: https://pak-llm.com`; configured live keys/webhook secret in Vercel; serverless streaming now wraps reliable non-streaming completions; `VITE_BACKEND_URL` corrected to `https://ummah-sync.space`; live chat verified returning real model responses instead of local fallback. Signed webhook verified live.
- **Zara Voice AI**: dedicated `PAK_LLM_ZARA_API_KEY` and `PAK_LLM_ZARA_WEBHOOK_SECRET` configured in Vercel; voice catalog path corrected (`/api/voice/models`); Voice turn/synthesize live verified; `/api/webhooks/zara` signed webhook verified live.
- **Zara Voice AI × Pak-LLM AI voice notes (new)**: the mic button in the Pak-LLM AI chat now records a voice note, captures the live speech transcript (Web Speech API with server transcription fallback), gets the Pak-LLM AI answer, and synthesizes it through Zara Voice AI as a playable AI voice-note reply with text. Regular chats keep standard voice notes; `@Pak-LLM` voice mentions and browser speech synthesis fallback are also supported.
- **Cloud Backup reliability fixes (new)**:
  - Persisted SBF OAuth rotating refresh tokens, revoked token families, and local subject mappings in the git-pub.space database so backup calls keep working after Render restarts/redeploys and after the 15-minute SBF access-token lifetime.
  - Serialized backup requests per tab so parallel settings/list calls can never race refresh-token rotation (which previously triggered SBF token-family revocation and 401s).
  - Added BFF refresh deduplication, automatic retry for transient Render 502/503/504 gateway responses, friendlier temporary-unavailable messages, and a "Reconnect SBF Account" action when the session expires.
- **Login / navbar polish**: one primary "Continue with SBF Account" button with SBF Consultancy mark, minimal card with SBF wordmark, other sign-in methods collapsed behind "Other sign-in options"; navbar CTA text changed to "Open App".
- **Messaging parity audit**: added neutral gap analysis `docs/MESSAGING_GAP_ANALYSIS_2027-01.md` and Playwright audit suites covering chat list/search/new chat types, pin/mute/archive/clear, reply/react/edit/star/pin/poll/disappearing messages, status, calls, safety number, profile settings/theme, permissions, plus cloud backup tests.

## UI/UX & AI polish (1 Jan 2027, latest pass)

- **Settings hub redesign**: Profile, Privacy, Security & 2FA, Backup and Safety are now separate menus with focused cards, status badges, toggle switches, theme cards, profile photo upload, granular privacy visibility controls (last seen, profile photo, about, online status), privacy blur toggle, App-Lock active status/disable action, device permissions launcher, dedicated backup menu, safety resource cards and danger zone. Footer saves on Profile/Privacy/Security and closes cleanly on Backup/Safety.
- **New Conversation composer redesign**: selectable type cards for Direct, Group, Channel, Community and Secret chats with contextual name/description fields, channel/community visibility options, inline guidance and validation, preview-friendly layout and disabled-until-valid submit.
- **Zakat Calculator completed**: multi-currency, asset breakdown (cash, gold, silver, investments, receivables), liabilities, Nisab basis/threshold, live 2.5% calculation, eligible/below-Nisab states, copy summary, reset and contribution handoff to Consult SBF.
- **Consult SBF Consultancy completed**: real validated inquiry form (name, email, organization, inquiry type, message) submitted to the contact endpoint with reference number and success state, plus error fallback to email.
- **Additional messaging tools**: mark chat as unread from Chat Info with unread badge, export chat as `.txt`, chat description/secret status shown in Chat Info.
- **AI response Markdown & UI**: custom safe Markdown renderer (headings, bold/italic, lists, quotes, code blocks, tables, links) inside enhanced AI response bubbles with streaming caret; server injects professional, fluent response guidance.
- **Zara voice fluency & accent**: Markdown/emoji/URL/non-English script cleanup into spoken scripts with abbreviation expansion and natural pauses; English replies now use the professional British English voice profile (Sophia, `en-GB`, warm neutral pace) while Urdu replies keep Zara (`ur-PK`); voice profile badge shown on AI voice replies.
- **Branding cleanup**: removed third-party brand references from product UI/comments and replaced the old gap-analysis doc with the neutral `docs/MESSAGING_GAP_ANALYSIS_2027-01.md`.

## Account & chat history persistence (1 Jan 2027, reliability pass)

- **Root causes fixed**:
  - SBF Account sessions are cookie-authenticated (not Firebase-authenticated), so earlier Firestore profile/message writes silently failed and every reload reset profile, settings and chat state.
  - Demo sessions skipped persistence entirely; chat list/state was never persisted anywhere; Firestore message docs used different ids from local messages.
- **New durable persistence layer**:
  - Local-first cache for every session type (profile, privacy settings, theme, chat list, starred/calls/blocked/statuses, cleared rooms and messages) restored synchronously on reload.
  - New authenticated BFF `/api/sync/state` and `/api/sync/messages` routes and git-pub.space encrypted persistence tables/APIs (`ummah_user_states`, `ummah_sync_messages`) with SBF `sync.read`/`sync.write` scopes.
  - SBF Account state and chat history now sync to git-pub.space (owner-isolated state; shared public/group/channel/community messages; direct messages visible to participants; AI/secret chats owner-only) and restore even when local cache is cleared.
  - Firestore writes for Firebase accounts now use deterministic message ids and merge with local history; demo sandbox shares public room messages across sandbox accounts.
  - Chat clearing persists via per-account cleared-room timestamps; edits/deletes/tombstones/voice notes/AI replies are persisted through the shared sync pipeline.

## Verification

- Unit tests: `node --test tests/unit/*.test.mjs` (SBF OIDC, Pak-LLM client/webhook, cloud backup serialization, voice-script preparation, sync persistence helpers) — **29 passed**.
- Full Playwright suite: **113 passed, 5 skipped** (2 live visual audit + 3 desktop-only messaging audit tests skipped on mobile; mobile parity covered by `whatsapp-complete-features.spec.js`, `cloud-backup.spec.js`, `zara-voice-ai.spec.js`, `settings-ux-and-tools.spec.js`, `ai-markdown-ui.spec.js` and `persistence.spec.js`).
- New Playwright audits: `persistence.spec.js` (demo reload persistence, SBF server restore after local cache wipe, two-account separate state + shared messages + live focus refresh; desktop + mobile), `settings-ux-and-tools.spec.js` (Settings hub, conversation composer, Zakat, Consult SBF; desktop + mobile), `ai-markdown-ui.spec.js` (AI Markdown rendering; desktop + mobile), `zara-voice-ai.spec.js` (mic → Pak-LLM answer → polished Zara voice output; desktop + mobile), cloud backup consent/backup/restore/delete + session-expired reconnect, messaging parity audit (desktop), Pak-LLM live/mock streaming and webhooks.
- Live checks: SBF signup/signin/signout, live cloud backup enable/backup/restore on `ummahreview2027x9@git-pub.space` (backup 881 B, restore 2 messages), live SBF refresh after the 15-minute access-token expiry (rotated HttpOnly cookie, `/api/backup/settings` and `/api/backup` returned 200), live voice-note flow on `https://ummah-sync.space` (real Pak-LLM answer text + Zara `audio/mpeg` output), Pak-LLM real model response, Pak-LLM + Zara signed webhooks, Voice models/synthesize/turn. Live AI UX verified on `https://ummah-sync.space`: real Pak-LLM reply rendered as Markdown (no raw `**`), Zara `Sophia · Professional English (UK)` voice reply with clean spoken script (`en-GB`, `sophia-en`) and `audio/mpeg` output.
- Live checks: SBF signup → app → signout → signin; Firebase email login → signout; Google popup opens/cancels with friendly error; SBF IdP token endpoint accepts client credentials; Apple/Google/Microsoft store pages live.

## Follow-ups

- After App Store approval: rotate `appreview@ummah-sync.space` password and update review notes if desired.
- Add `PAK_LLM_API_KEY` and `PAK_LLM_WEBHOOK_SECRET` in Vercel (and Render if using legacy backend) for live Pak-LLM inference/webhooks.
- Optional 1.0.1: native Google + Sign in with Apple SDK integration; Firebase Admin custom-token bridge if SBF accounts should sync Firestore data across devices.
- Upgrade Firebase to Blaze and deploy `storage.rules` for cross-device attachment uploads (currently local blob fallback on Spark plan).
