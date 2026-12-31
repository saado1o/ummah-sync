# Ummah Sync 1.0.0 — Store Release Status (31 Dec 2026)

## Summary

| Store | Product | Status | Next action |
|---|---|---|---|
| Apple App Store (iOS) | `space.ummahsync.app` (app id `6854240091`) | **Waiting for Review** — submitted 2026-12-31 02:06 UTC (build 11, version 1.0) | Wait for Apple review (typically 24–48 h). |
| Mac App Store (macOS) | `space.ummahsync.app` (app id `6854240091`) | **Waiting for Review** — submitted 2026-12-31 03:46 UTC (build 12, version 1.0, arm64/macOS 13+) | Wait for Apple review (typically 24–48 h). |
| Microsoft Store | `9PLLK7HGTDHM` (Submission `1152921505702895495`) | **Pre-processing** | Microsoft certification queue; monitor Partner Center. |
| Google Play | `space.ummahsync.app` (app id `4973854525258533460`) | **In review** — all 12 changes submitted 2026-12-31 00:16 UTC | Wait for Play review (typically ≤7 days for new apps). |

## Apple App Store Connect configuration (completed)

- App info: name `Ummah Sync: Private Messenger`, subtitle `E2EE Chat, Calls & Pak-LLM AI`, privacy policy `https://ummah-sync.space/legal/privacy`, primary category Social Networking, secondary Utilities, Content Rights = does not use third-party content.
- Version metadata (iOS + macOS): description, keywords, promotional text, support URL, marketing URL, copyright `2026 SBF Consultancy (Pvt.) Ltd.` uploaded via ASC API.
- Screenshots (uploaded, all `COMPLETE`):
  - iPhone 6.7" `APP_IPHONE_67`: 5 screenshots (1290×2796)
  - iPad 13" `APP_IPAD_PRO_3GEN_129`: 2 screenshots (2064×2752)
  - Mac `APP_DESKTOP`: 3 screenshots (1440×900)
- Pricing & Availability: free (USD 0 base price point), available in 175 territories; **China mainland excluded** (Apple requires Security Assessment + AIGC filing before China distribution).
- Age rating declaration (2026 questionnaire): Messaging and Chat, User-Generated Content, Social Media = yes; Social Media Age Restricted / Age Assurance / Advertising / Gambling / Dating / Location / Web Access = no; all content descriptors NONE; override NONE.
- App Privacy: **Published** — 7 data types (Name, Email Address, Phone Number, Photos or Videos, Audio Data, Other User Content, User ID), all used for App Functionality, linked to user's identity, not used for tracking. Full JSON in `store-assets/app_privacy_details.json`.
- App Review information (iOS + macOS): demo account `appreview@ummah-sync.space` / `UmmahSync#Review2026`, contact Saad Bin Farrukh (+92-345-3204802, saad@sbf-consultancy.net), notes describing permissions, no IAP/ads/analytics, account deletion path.
- Export compliance: `ITSAppUsesNonExemptEncryption=false` in Info.plist for iOS; iOS build 11 VALID with `usesNonExemptEncryption=false`; macOS build 12 VALID with encryption declaration set to false via ASC API.
- Review submissions: iOS submission `da942ce8-1360-4aac-84e4-86e5b213fd40` (WAITING_FOR_REVIEW, submitted 2026-12-31 02:06 UTC); macOS submission `81830b1d-6386-4d68-a9a6-d71652244010` (WAITING_FOR_REVIEW, submitted 2026-12-31 03:46 UTC). China mainland excluded from availability to clear Apple's Security Assessment / AIGC compliance blockers.

## CI / signing notes (Apple)

- GitHub Actions macOS builds now run on `macos-26-intel` runners with **Xcode 26.6 / iOS 26.5 SDK** (Apple requires SDK 26+ for uploads; Xcode 16.4 builds are rejected).
- PKCS#12 certificates imported by macOS `security import` must use legacy 3DES/SHA1 encryption; OpenSSL 3 default PBES2/AES-256 p12 files fail with "MAC verification failed". GitHub secrets therefore hold the `*-legacy.p12` certificates from `C:\Users\saadf\.git-pub\gitpub-ci-certs` and the provisioning profiles from `C:\Users\saadf\.ummah-sync\profiles`.
- macOS workflow adds `build.keychain` to the user keychain search list; Tauri's internal signing is skipped (`--no-sign`) and the explicit `codesign --entitlements src-tauri/Entitlements.plist` + `productbuild` step signs the final app/package.
- macOS builds target **arm64 only** (Apple silicon) with minimum macOS 13.0 — Apple's 2026 Mac App Store policy permits dropping Intel for macOS 13+ apps; this halves build time/memory versus a universal binary and avoids hosted-runner memory limits. Universal builds can be restored later on a larger runner (or locally on a Mac) if Intel Mac App Store support is needed.
- iOS build took ~6 minutes on `macos-26-intel`.

## Web / PWA sign-in (updated after store submissions)

- Restored **Continue with Google** on the login/register screen using Firebase Auth (`GoogleAuthProvider` + `signInWithPopup`, with `signInWithRedirect` fallback if pop-ups are blocked). Works for both sign-in and first-time Google sign-up.
- First Google sign-in persists the user's profile document (`users/{uid}.profile`) with their Google display name and photo, so it behaves the same as Email and Phone + PIN accounts across web and desktop reloads.
- Google-only accounts confirm with a fresh Google popup before **Delete Account & Data** so Firebase accepts the deletion and no data is removed if the popup is cancelled.
- Firebase project `ummahsync-7a601`: Google provider enabled, authorised domains include `ummah-sync.space`, `localhost`, `*.firebaseapp.com`, `*.web.app`; account linking for matching emails is on.
- Verified live at `https://ummah-sync.space/app`: Google button visible, popup opens Google OAuth with Firebase client ID and redirect URI, cancelling shows a friendly message, zero console errors; full Playwright suite **64 passed**.
- iOS build 11 and the Android AAB (versionCode 1) were built before this change and ship with Email + Phone + PIN only. macOS build 12 was built after it, so the Mac app renders the Google button from the bundled web assets (pop-up behaviour in the WKWebView shell still needs a device test). Full native Google Sign-In on iOS/Android plus Sign in with Apple for App Store guideline 4.8 parity is planned for 1.0.1.

## Follow-ups

- After App Store approval: rotate `appreview@ummah-sync.space` password and update review notes if desired.
- Add `PAK_LLM_API_KEY` to Vercel (and Render if needed) to enable live Pak-LLM inference instead of deterministic fallback.
- Upgrade Firebase to Blaze and deploy `storage.rules` to enable cross-device attachment uploads (currently local blob fallback on Spark plan).
- Optionally exclude China mainland from Play/Store availability or complete required filings if distribution there is needed.
