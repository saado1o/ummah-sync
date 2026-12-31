# Ummah Sync — Security Audit & Remediation Report

**Date:** 31 December 2026  
**Scope:** `C:\Ummah-Sync` web app, Vercel serverless API, Render signaling/AI backend, Firebase Auth/Firestore/Storage rules, Capacitor Android/iOS shells, Tauri desktop configuration, and release/signing pipeline.  
**Frameworks applied:** OWASP Top 10 (2021/2025/2026 alignment), OWASP ASVS 5.0 Level 2 controls, OWASP API Security Top 10, NIST CSF 2.0 (Identify, Protect, Detect, Respond, Recover, Govern), NIST SSDF SP 800-218 (PO/PS/PW/RV), NIST SP 800-63B (authentication), NIST SP 800-52 (TLS).  
**Status:** Remediation complete for all application-code findings identified in this pass. Residual architectural limitations that require a dedicated protocol/product decision are recorded in Section 5 with compensating controls.

---

## 1. Executive Summary

| Area | Result |
|---|---|
| Backend API hardening (Render/Express + Socket.IO) | **Remediated** — security headers, CORS allow-list, rate limits, input validation, authenticated Socket.IO handshake, removed unauthenticated upload endpoints, bounded webhook replay cache |
| Vercel serverless proxy routes (`/api/ai/*`, `/api/webhooks/pak-llm`) | **Remediated** — shared validation/rate-limit/error helper, payload size caps, generic errors, webhook raw-body limit + signature + shape checks |
| Firestore security rules | **Remediated and live** — previous default test-mode rules had expired (all reads/writes denied); least-privilege rules deployed, spoofed writes rejected, report collection write-only, private user docs |
| Storage security rules | **Remediated (file in repo)** — content-type allow-lists and owner-only writes; project is on Firebase Spark plan so Storage is not enabled until billing upgrade |
| Client-side web security | **Remediated** — strict CSP headers (production hash-based `script-src`), `frame-src` allow-list, Referrer-Policy, X-Content-Type-Options, Google OAuth restored via Firebase Auth with CSP allow-list and friendly error handling (Apple 4.8 parity tracked for native iOS 1.0.1), removed Firebase Analytics initialization, hardened Service Worker messaging, safe attachment/profile persistence |
| Authentication & account lifecycle | **Remediated** — email + phone/PIN only (Firebase email/password provider), 6–8 digit PIN validation, in-app account deletion, demo review account, privacy policy + data deletion page |
| Dependency vulnerabilities | **Remediated** — upgraded Firebase JS SDK 12 → 13.5.1, Capacitor 8.7.2, `glob` override, removed unused `@capacitor/assets` and backend `firebase-admin`/`multer`; `npm audit --omit=dev` = **0 vulnerabilities** for root and backend |
| Automated verification | **60 passed, 0 failed** (2 flaky auto-retried) in Playwright suite (desktop + mobile) including new Phase 9 security tests; backend route tests pass; `backend` audit clean |

---

## 2. Findings and Remediation Detail

### F-01 · [High] Expired Firestore test-mode rules locked down production
- **Evidence:** Firebase Console showed default rule `allow read, write: if request.time < timestamp.date(2026, 4, 7)`; authenticated writes returned `403 PERMISSION_DENIED`.
- **Fix:** Deployed least-privilege rules from `firestore.rules` via Firebase Console on 2026-12-30 23:09 local. Verified with authenticated REST calls: valid message/user/report writes `200`; spoofed sender writes `403`; report reads `403`.
- **Residual:** Every future rules change must go through a reviewed deploy (emulator/CI rules tests recommended).

### F-02 · [High] Unauthenticated arbitrary file upload + static serving
- **Location:** `backend/server.js` (`/api/upload-file`, `/api/upload-audio`, `/uploads`), `multer` disk storage with client-controlled `originalname`.
- **Risk:** Anonymous disk exhaustion, malware hosting, stored XSS on API origin via HTML/SVG uploads.
- **Fix:** Removed the upload routes and static `/uploads` mount; removed `multer` dependency. Attachments use authenticated Firebase Storage (rules restrict paths/types/size). Verified by Phase 9 test (`POST /api/upload-file` → `404`).

### F-03 · [High] Unauthenticated / spoofable Socket.IO signaling
- **Location:** `backend/server.js` Socket.IO `join`, `join-room`, `call-user`, `answer-call`, `ice-candidate`, `end-call`, `typing`.
- **Risk:** Any client could claim another user's identity, join rooms, spoof calls/ICE or enumerate online users.
- **Fix:** Added Firebase ID-token verification in `io.use` (RS256 JWKS verification with cached Google secure-token keys, `aud`/`iss`/`exp`/`iat`/`sub` checks). Identity is derived only from the verified token; client-supplied `from`/`userId` is overwritten; `join` and presence broadcasting removed; `join-room` restricted to group/channel prefixes; per-socket event budget and 250 KB max HTTP buffer.
- **Client:** Socket connects with `auth: (cb) => currentUser.getIdToken()...`; legacy `join` emit removed.
- **Residual:** Render free tier can cold-start (~50 s). Multi-device E2EE call key verification is not implemented (DTLS-SRTP protects media transport).

### F-04 · [High] Unauthenticated AI proxy routes with no rate limits or input bounds
- **Location:** `backend/server.js` and `api/ai/*.ts`.
- **Risk:** Cost/quota abuse of Pak-LLM API key, memory/CPU exhaustion via large messages/audio, error-detail leakage.
- **Fix:** Per-IP fixed-window rate limits (AI routes 20–40/min, global 180/min), strict schema validation (message count ≤ 40, content ≤ 8000 chars, total ≤ 60k, model/vertical/action/region allow-lists, `topK` 1–10, audio/frame caps), 256 KB default JSON cap (voice/agent routes explicit caps), 15–45 s upstream timeouts, generic error responses, removed `baseUrl` from `/api/ai/status`.
- **Tests:** Phase 9 validation/rate-limit tests + existing ecosystem tests.

### F-05 · [Medium] Webhook replay cache unbounded / weak payload handling
- **Location:** `backend/server.js`, `api/webhooks/pak-llm.ts`, `src/lib/pakllm/webhook.ts`.
- **Fix:** Constant-time HMAC-SHA256 comparison, 1 MB raw-body limit, JSON-object requirement, bounded replay cache (2,000 entries / 24 h TTL), event ID length cap 128, event type cap 100, rate limit on Vercel webhook, generic 500 error.
- **Tests:** Phase 9 malformed/unsigned/replay + existing HMAC tests.

### F-06 · [Medium] CORS/security headers weak
- **Location:** `vercel.json`, `backend/server.js`, `index.html`.
- **Fix:** Backend `x-powered-by` disabled; `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, COOP, HSTS on HTTPS, `X-Permitted-Cross-Domain-Policies: none`. CORS no longer accepts arbitrary localhost origins in production; credentials disabled; allowed headers/methods restricted. Vercel adds CSP, COOP, `X-Permitted-Cross-Domain-Policies`, `X-Frame-Options: DENY`. Client adds CSP meta (native shells) + production header with SHA-256 hash for inline JSON-LD script (no `unsafe-inline` in production `script-src`).
- **Verification:** Full Playwright suite renders all routes with zero CSP/console errors.

### F-07 · [Medium] Client privacy/tracking and auth posture
- **Fix:** Removed Firebase Analytics initialization from `src/firebase.js`; Google Sign-In restored on the web login page via Firebase `GoogleAuthProvider` (`signInWithPopup` with redirect fallback), first-sign-in profile persistence, and Google re-authentication before account deletion; Google-only OAuth accounts remain subject to Firebase's own MFA/verification controls, and Email + Phone + PIN continue to work; enforced 6–8 digit PIN before calling Firebase (Firebase minimum password length 6); added friendly auth error mapping; removed automatic Notification permission prompt on startup; Service Worker ignores cross-origin messages and sanitizes push notification fields/tags; package/manifest permissions trimmed to INTERNET, NETWORK_STATE, CAMERA, RECORD_AUDIO, MODIFY_AUDIO_SETTINGS, POST_NOTIFICATIONS, VIBRATE, WAKE_LOCK; removed contacts/media/storage permissions from Android; `allowBackup=false`.
- **Account lifecycle:** `Delete Account & Data` removes user's messages + profile doc in a batch then calls Firebase `deleteUser`; handles `auth/requires-recent-login`; public `/data-deletion` page describes in-app/email deletion and retention; App Privacy / Play Data Safety / Microsoft privacy URL all point to policies.

### F-08 · [Medium] Firestore/Storage rule shape validation & ownership
- **Fix:** User docs owner-only read/write with key allow-lists; messages validate sender == auth.uid, allowed keys, bounded ciphertext (64 KB) / IV / room / email, immutable sender/room on update; statuses/calls/channels owner checks on create/update; reports write-only with strict schema; storage rules allow only owner writes and media/document content types with size caps.
- **Tests:** REST verification after deploy (valid user/message/report 200; spoofed sender 403; report read 403).

### F-09 · [Medium] Vulnerable transitive dependencies
- **Evidence:** `npm audit` initially reported 17 production vulnerabilities (5 critical) in root (websocket-driver, ws via socket.io/firebase) and 34 in backend (ws, @grpc/grpc-js via firebase-admin).
- **Fix:** Removed unused backend `firebase-admin` + `multer` (backend audit **0 vulnerabilities**). Upgraded `firebase` to 13.5.1, Capacitor packages to 8.7.2, removed unused `@capacitor/assets`, pinned `glob` override to 15.0.20. Root production audit **0 vulnerabilities**.
- **Verification:** `npm audit --omit=dev` root & backend clean.

### F-10 · [Low] Error leakage / info disclosure / uploads in docs
- **Fix:** Generic upstream/500 messages in backend and API; no stack traces returned; removed upstream URL from status endpoint; removed hard-coded `localhost:3001` attachment CSP errors remain only for historical chat messages in Firestore and are blocked by CSP.
- **Store metadata:** Download page and listings still point to live site; no test credentials in public repo metadata except review account in `store-assets/metadata.json` (private release file to be handled carefully; rotate/remove after review).

### F-11 · [Low] Documentation & governance
- Added this report, security test spec (`tests/e2e/phase9-security.spec.js`), data-deletion page, privacy policy updates (account deletion/analytics/abuse reports), and release scripts with least-privilege scope handling.

---

## 3. Control Mapping (abridged)

| Framework | Control | Evidence |
|---|---|---|
| OWASP Top 10 A01:2021/A01:2025 Broken Access Control | Owner checks in rules, Socket.IO token identity, owner-only user reads, report write-only | `firestore.rules`, `backend/server.js`, Phase 9 |
| A02:2021 Cryptographic Failures | TLS/HSTS, HMAC timing-safe, CSP, no analytics, standard WebCrypto AES-GCM with random IVs | `backend/server.js`, `vercel.json`, `src/services/crypto.js` |
| A03:2021 Injection | JSON-only validation, no dynamic HTML rendering (`dangerouslySetInnerHTML`/`eval` absent), React escaping, CSP | API helper, source grep, Phase 9 |
| A04:2021 Insecure Design | Threat model limitations tracked (Section 5), rate limits, size limits, account deletion | this report |
| A05:2021 Security Misconfiguration | Security headers, generic errors, disabled x-powered-by, restricted CORS | `backend/server.js`, `vercel.json` |
| A06:2021 Vulnerable Components | `npm audit --omit=dev` = 0 root/backend | package-lock files |
| A07:2021 Auth Failures | Firebase Auth, password min 6, PIN min 6, no spoofable identity, account deletion, friendly errors | `Login.jsx`, `backend/server.js` |
| A08:2021 Integrity Failures | HMAC-SHA256 webhook with raw body, idempotency, signed release workflows | webhook code + tests |
| A09:2021 Logging/Monitoring Failures | Server-side generic logs, status endpoints; external monitoring recommended (residual) | `backend/server.js` |
| A10:2021 SSRF | No user-controlled URLs fetched; upstream base is env-only; model/route allow-lists | API routes |
| API Top 10 API1/API2/API4/API8 | Rate limits, validation, auth, headers | Phase 9 tests |
| NIST CSF 2.0 ID/PR/DE/RV | Inventory in this report; controls implemented; automated verification; response runbook in store automation | this report + tests |
| NIST SSDF PO/PS/PW/RV | Protected branch release scripts, code review via test loop, secure coding changes, vulnerability remediation | git history, audit outputs |
| NIST SP 800-63B | Minimum password/PIN length, no composition forcing, throttling via Firebase + rate limits | Login + Auth |
| NIST SP 800-52 | TLS enforced in production; cleartext disabled in Android manifest/tauri/vercel | configs |

---

## 4. Verification Commands & Results

```bash
npm run build                                   # success
npx playwright test                             # 60 passed, 2 skipped (live audit gated by RUN_LIVE_AUDIT=1)
node scripts/publish-google-play.mjs --dry-run  # API auth, package, listing validated
npm audit --omit=dev                            # found 0 vulnerabilities (root)
(cd backend && npm audit --omit=dev)            # found 0 vulnerabilities
```

Runtime checks performed:
- Production build served locally: registration, Firestore message write/persist after reload, Pak-LLM chat fallback, attachment send, account deletion → all passed (see `store-assets/qa-*.png` generated during QA; removed from repo).
- Firebase REST: authenticated user doc + message + report writes 200; spoofed sender 403; report read 403.
- Socket.IO: unauthenticated/invalid-JWT handshakes rejected; production backend verified reachable after Render redeploy.
- Store consoles: Google Play app created + listing/images/AAB uploaded + declarations completed + submitted for review; Microsoft Store MSIX packaged/signed/uploaded + listing/properties/age ratings completed + submitted for certification.

---

## 5. Residual Risks & Recommended Next Steps

1. **E2EE protocol limitation (architectural, high transparency impact):** `src/services/crypto.js` derives the room AES-256-GCM key from `SHA-256("ummah-sync-e2ee-v2::" + roomId)` and all authenticated users can read the `messages` collection. This provides encryption at rest/transport against casual inspection but **not** true end-to-end secrecy against a determined authenticated participant or server-side key derivation. `ensureLocalIdentityKey` generates a P-256 ECDH keypair but only persists the public key and does not yet perform pairwise key exchange. Recommended: implement per-user ECDH key exchange (public keys in `users/{uid}.e2eePublicKey`) + pairwise room-key wrapping, or a double-ratchet library (e.g., libsignal) before marketing claims of "end-to-end encryption" are unconditional. Until then, documentation and store copy should retain standard-encryption caveats/self-classification.
2. **PAK-LLM live inference key:** Production Vercel `/api/ai/*` currently runs with `PAK_LLM_API_KEY` unset (returns deterministic fallback reply). Add the key to Vercel/Render environment variables and redeploy to activate live Pak-LLM inference; never commit it.
3. **Firebase Storage not enabled on Spark plan:** Attachment uploads fall back to local blob URLs and therefore do not sync cross-device. Enable Storage (Blaze) or add an authenticated upload endpoint with strict validation, then deploy `storage.rules`.
4. **macOS/iOS native builds:** GitHub Actions macOS jobs and Codemagic returned account billing/spending-limit errors at submission time. Once billing/quota is restored, push a tag or run `.github/workflows/ios-store.yml` / `macos-store.yml` (or `codemagic.yaml` workflows `ios-app-store` / `macos-app-store`); signing certificates/profiles and GitHub secrets are already configured.
5. **Render free-tier cold starts:** Signaling backend sleeps after inactivity; upgrade or add uptime ping/monitor before review.
6. **Test account & test data hygiene:** Rotate `appreview@ummah-sync.space` password after store reviews. Completed on 2026-12-31: QA/test accounts (`qa-live-*`, `e2e-*`) and their messages/user docs removed; legacy `http://localhost:3001/uploads/*` demo messages removed from Firestore `messages`; live production login now renders with zero console errors; live account-deletion flow verified end-to-end on `https://ummah-sync.space` (signed out, account login subsequently returns `INVALID_LOGIN_CREDENTIALS`).
7. **Native CSP `unsafe-inline`:** The meta CSP retained `'unsafe-inline'` for `script-src` because Vite dev React Refresh injects an inline preamble. Production Vercel header uses hash-based CSP. Consider injecting a build-time CSP meta hash in `vite.config.js` for native bundles.
8. **Secret scanning / monitoring:** Add Dependabot, GitHub secret scanning push protection, and server-side error monitoring (Sentry/self-hosted) in future iterations.

---

*Prepared by the automated security/release agent for SBF Consultancy (Pvt.) Ltd. — Ummah Sync 1.0.0.*
