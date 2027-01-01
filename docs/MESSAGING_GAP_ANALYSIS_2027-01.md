# Ummah Sync — Functional Audit & Messaging Gap Analysis (January 2027)

All product naming and branding in the Ummah Sync interface stays strictly within SBF Consultancy (Pvt.) Ltd. This audit compares current functionality with contemporary industry-leading messaging apps using neutral wording, without naming or promoting any third-party brand.

## 1. Audit summary

| Area | Status | What works today | Gaps / next steps |
|---|---|---|---|
| Authentication | Implemented | SBF Account OAuth 2.1 / OIDC PKCE BFF with HttpOnly signed cookies, refresh-token rotation, and persistent IdP session storage; Firebase Email/Password, Phone + PIN, and Google options remain available behind a clean disclosure | Passkeys / hardware security keys and native social SDK bridges remain roadmap |
| Chat list | Implemented | Folders (All, Unread, Groups, Channels, Communities, AI), search, pin, mute, archive, new direct/group/channel/community/secret chats, mark as unread, unread badges, archived chats toggle | Chat list swipe gestures and bulk selection are roadmap |
| New conversation | Improved | Dedicated type cards with descriptions, dynamic name/description fields, channel/community visibility controls, validation, secret-chat notice, and disabled-until-valid submit | Member picker with contact directory and invite links are roadmap |
| Messaging | Implemented | E2EE messages, reply, react, edit, delete tombstone, forward, star, pin, in-chat search (Rust/WASM accelerated), polls, copy, disappearing timer, chat export (.txt) | View-once media, edit history, and scheduled send are roadmap |
| Media & voice notes | Implemented | Image lightbox, document attachments, voice note recording + playback speed, file security validation (25 MB limit / blocked unsafe extensions), chat media drawer | Native camera capture and media compression options are roadmap |
| AI assistant | Improved | Pak-LLM AI chat with server-only keys, professional system guidance, streaming replies, Markdown rendering (headings, bold/italic, lists, quotes, code, tables, links), source-safe rendering, incognito mode, inline @Pak-LLM mentions, quick compose chips | Rich citations and conversation export are roadmap |
| Zara Voice AI | Improved | Mic button records a voice note, captures/transcribes speech, gets a Pak-LLM AI reply, cleans Markdown into spoken script, selects a professional English (UK) or Urdu voice profile, synthesizes playable audio with a voice-profile badge, and falls back to browser speech synthesis | Live server-side STT tuning when upstream STT is unavailable remains roadmap |
| Profile & settings | Redesigned | Settings hub with five dedicated menus: Profile, Privacy, Security & 2FA, Backup, Safety. Profile photo upload, display name, about, theme cards, account summary | Custom notification tones and per-chat themes are roadmap |
| Privacy | Improved | Last seen, profile photo, about, online status visibilities; read receipts; blur on focus loss; anonymized telemetry opt-in | Per-contact exceptions and blocked-by lists are roadmap |
| Security & 2FA | Improved | Salted PBKDF2-SHA256 App-Lock PIN (4–8 digits, zero plaintext storage), auto-lock inactivity timer, auto-lock on tab switch, lock-now test action, disable App-Lock, permissions wizard, 60-digit safety number, device permissions | Biometric unlock (WebAuthn platform authenticator) is roadmap |
| Cloud backup | Implemented | Explicit consent, encrypted snapshots and chunked media to the user's @git-pub.space account, manual/daily/weekly schedules, backup history, restore, delete, delete-all, retry on transient gateway errors, session-expired reconnect action, serialized requests to protect refresh-token rotation | Server-side scheduled backup jobs and cross-device restore notifications are roadmap |
| Account & chat persistence | Implemented | Local-first cache for all session types plus encrypted git-pub.space sync for SBF accounts: profile, privacy/security settings, theme, chat list, starred/calls/blocked/statuses, messages, edits/deletes/tombstones, AI replies and voice notes survive reloads; shared public rooms visible across SBF accounts, direct chats visible to participants, AI/secret chats owner-only; local cache is restored even if server state is unavailable | Real-time push fan-out between online devices (currently refreshed on load/sync) is roadmap |
| Zakat tool | Completed | Full calculator: currency selector, asset fields (cash, gold, silver, investments, receivables), liabilities, Nisab basis/threshold, 2.5% calculation, below-Nisab state, breakdown, copy summary, reset, and coordinate-contribution handoff to Consult SBF | Scholar-reviewed local Nisab price feed is roadmap |
| Consult SBF | Completed | Validated inquiry form (name, work email, organization, inquiry type, message), real contact endpoint submission, reference number and success state, error fallback with direct email | CRM/ticketing integration is roadmap |
| Community safety | Implemented | Report with reason/details + moderation feedback + immediate hide, block/unblock with blocked list, legal policy links, contact safety team, delete account & data flow | Appeals workflow and transparency reports are roadmap |
| Calls & status | Implemented | Voice/video call UI with mute, camera, screen share, end call, call history; 24h text status with presets and viewer | Multi-party SFU calls and media status are roadmap |
| Navigation & branding | Improved | One primary SBF Account sign-in, minimal auth card, “Open App” CTA, SBF Consultancy (Pvt.) Ltd. attribution throughout, no third-party brand promotion in product UI | Continued brand consistency in future locales |

## 2. Upgrades delivered in this pass

1. **Settings hub redesign**
   - Flat scrolling settings replaced with five focused menus and consistent cards.
   - Added profile photo upload, theme cards, account summary, granular privacy selectors, privacy blur toggle, App-Lock active status, disable App-Lock action, dedicated backup menu, safety resource cards, and danger zone.
2. **Conversation composer redesign**
   - Type cards, contextual fields, visibility choices, validation and guidance notes for direct, group, channel, community and secret chats.
   - New chats persist description/visibility and show metadata in Chat Info.
3. **Chat tools**
   - Mark as unread from Chat Info with immediate unread badge.
   - Export chat as a plain-text `.txt` download.
4. **Zakat calculator completed**
   - Real 2.5% calculation on net wealth above Nisab, multiple currencies, liabilities, reset/copy summary, and contribution handoff.
5. **Consult SBF completed**
   - Validated real submission with success/reference and error handling.
6. **AI response & voice polish**
   - Markdown renderer for AI replies with styled headings, lists, quotes, code blocks, tables and safe links inside enhanced AI bubbles, plus streaming caret.
   - Server-side professional response guidance for fluent Markdown answers.
   - Voice replies now use clean spoken scripts (Markdown/emoji/URL/Arabic-script cleanup for English, spoken abbreviations, sentence pauses) and a professional English (UK) voice profile (`Sophia`) by default, with Zara Urdu profile for Urdu replies.

## 3. Remaining roadmap

- Server-side scheduled backup worker and push notification on completion.
- Multi-device linking (QR/companion devices) and live cross-device fan-out.
- Multi-party group calls over an SFU.
- Broadcast lists for multi-recipient sending.
- Native Google / Apple sign-in SDK flows and passkey/biometric App-Lock unlock.
- View-once media, edit history, and scheduled messages.
- Per-chat notification tones and chat wallpapers.
- Upstream STT resilience monitoring and live Nisab price feed.

## 4. Verification

- Unit tests: `node --test tests/unit/*.test.mjs` — covers SBF OIDC, Pak-LLM client/webhook, backup serialization, voice-script preparation and sync persistence helpers.
- Playwright: demo/SBF persistence across reloads and across two SBF accounts, settings hub, conversation composer, Zakat, Consult SBF, cloud backup, AI Markdown UI, Zara voice flow, messaging parity, security/RBAC, permissions and responsive overflow matrices.
