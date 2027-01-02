/**
 * Publishes Ummah Sync to Google Play using the Android Publisher API v3.
 * Env: GOOGLE_PLAY_SERVICE_ACCOUNT_JSON (path) or default local path.
 * Usage: node scripts/publish-google-play.mjs [--dry-run] [--track production]
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'store-assets/metadata.json'), 'utf8'));
const PACKAGE = meta.app.bundleId;
const API = 'https://androidpublisher.googleapis.com/androidpublisher/v3';
const UPLOAD = 'https://androidpublisher.googleapis.com/upload/androidpublisher/v3';
const keyPath = process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON || 'C:/e-learningproject/credentials/google-play-service-account.json';
const sa = JSON.parse(fs.readFileSync(keyPath, 'utf8'));
const dryRun = process.argv.includes('--dry-run');
const trackArg = process.argv.indexOf('--track');
const TRACK = trackArg > -1 ? process.argv[trackArg + 1] : 'production';

const aabPath = path.join(ROOT, 'android/app/build/outputs/bundle/release/app-release.aab');
if (!fs.existsSync(aabPath)) throw new Error(`AAB not found: ${aabPath}`);

function b64url(input) {
  return Buffer.from(input).toString('base64url');
}

async function getToken() {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(JSON.stringify({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/androidpublisher',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  }));
  const { createSign } = await import('node:crypto');
  const signer = createSign('RSA-SHA256');
  signer.update(`${header}.${claims}`);
  const jwt = `${header}.${claims}.${b64url(signer.sign(sa.private_key))}`;
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${jwt}`,
  });
  const json = await res.json();
  if (!json.access_token) throw new Error(`OAuth failed: ${JSON.stringify(json).slice(0, 300)}`);
  return json.access_token;
}

const token = await getToken();
const auth = { Authorization: `Bearer ${token}` };

async function api(url, { method = 'GET', body = null, headers = {} } = {}) {
  const res = await fetch(url, {
    method,
    headers: { ...auth, ...(body && typeof body === 'object' && !(body instanceof Uint8Array) ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: body == null ? undefined : (typeof body === 'object' && !(body instanceof Uint8Array) ? JSON.stringify(body) : body),
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* ignore */ }
  return { status: res.status, json, text };
}

const edit = await api(`${API}/applications/${PACKAGE}/edits`, { method: 'POST', body: {} });
if (edit.status >= 300) throw new Error(`Create edit failed (${edit.status}): ${edit.text.slice(0, 500)}`);
const editId = edit.json.id;
console.log('Edit id:', editId);

if (dryRun) {
  console.log('Dry run â€” package:', PACKAGE, 'AAB:', path.basename(aabPath), fs.statSync(aabPath).size, 'bytes');
  await api(`${API}/applications/${PACKAGE}/edits/${editId}`, { method: 'DELETE' });
  process.exit(0);
}

// 1. Store listing text
const listing = await api(`${API}/applications/${PACKAGE}/edits/${editId}/listings/en-US`, {
  method: 'PUT',
  body: {
    language: 'en-US',
    title: meta.play.title,
    shortDescription: meta.play.shortDescription,
    fullDescription: meta.play.fullDescription,
  },
});
if (listing.status >= 300) throw new Error(`Listing update failed (${listing.status}): ${listing.text.slice(0, 800)}`);
console.log('Listing text updated');

async function uploadImage(imageType, file) {
  const res = await fetch(`${UPLOAD}/applications/${PACKAGE}/edits/${editId}/listings/en-US/${imageType}?uploadType=media`, {
    method: 'POST',
    headers: { ...auth, 'Content-Type': 'image/png' },
    body: fs.readFileSync(file),
  });
  const text = await res.text();
  if (res.status >= 300) throw new Error(`Image upload failed for ${imageType} ${path.basename(file)} (${res.status}): ${text.slice(0, 400)}`);
  console.log('Uploaded', imageType, path.basename(file));
}

// Clear + upload phone screenshots
async function clearImages(imageType) {
  const url = `${API}/applications/${PACKAGE}/edits/${editId}/listings/en-US/${imageType}`;
  const res = await api(url);
  if (res.status >= 300) return;
  for (const image of res.json?.images || []) {
    const del = await api(`${url}/${image.id}`, { method: 'DELETE' });
    if (del.status >= 300) throw new Error(`Image delete failed for ${imageType} ${image.id} (${del.status}): ${del.text.slice(0, 400)}`);
  }
}

const phoneShots = ['iphone-chats.png', 'iphone-conversation.png', 'iphone-ai.png', 'iphone-calls.png', 'iphone-settings.png'];
await clearImages('phoneScreenshots');
for (const name of phoneShots) {
  await uploadImage('phoneScreenshots', path.join(ROOT, 'store-assets/screenshots/iphone-6.7', name));
}
// Feature graphic and icon
for (const [type, file] of [
  ['featureGraphic', path.join(ROOT, 'store-assets/feature-graphic-1024x500.png')],
  ['icon', path.join(ROOT, 'store-assets/icon-512.png')],
]) {
  if (!fs.existsSync(file)) { console.warn('Missing', file); continue; }
  await clearImages(type);
  await uploadImage(type, file);
}
await clearImages('tenInchScreenshots');
for (const name of ['ipad-conversation.png', 'ipad-ai.png']) {
  const file = path.join(ROOT, 'store-assets/screenshots/ipad-13', name);
  if (fs.existsSync(file)) await uploadImage('tenInchScreenshots', file);
}

// 2. Upload AAB
console.log('Uploading AAB', (fs.statSync(aabPath).size / 1048576).toFixed(2), 'MB...');
const bundleRes = await fetch(`${UPLOAD}/applications/${PACKAGE}/edits/${editId}/bundles?uploadType=media`, {
  method: 'POST',
  headers: { ...auth, 'Content-Type': 'application/octet-stream' },
  body: fs.readFileSync(aabPath),
});
const bundleText = await bundleRes.text();
if (bundleRes.status >= 300) throw new Error(`Bundle upload failed (${bundleRes.status}): ${bundleText.slice(0, 800)}`);
const bundle = JSON.parse(bundleText);
console.log('Bundle uploaded. versionCode:', bundle.versionCode);

// 3. Production release (fast track)
const release = {
  track: TRACK,
  releases: [{
    name: meta.app.version,
    versionCodes: [String(bundle.versionCode)],
    releaseNotes: [{ language: 'en-US', text: meta.play.releaseNotes }],
    status: process.env.PLAY_RELEASE_STATUS || 'draft',
  }],
};
const trackRes = await api(`${API}/applications/${PACKAGE}/edits/${editId}/tracks/${TRACK}`, { method: 'PUT', body: release });
if (trackRes.status >= 300) throw new Error(`Track update failed (${trackRes.status}): ${trackRes.text.slice(0, 1200)}`);
console.log(`Track ${TRACK} updated with versionCode ${bundle.versionCode}`);

// 4. Commit (send for review)
const commit = await api(`${API}/applications/${PACKAGE}/edits/${editId}:commit`, { method: 'POST', body: {} });
if (commit.status >= 300) throw new Error(`Commit failed (${commit.status}): ${commit.text.slice(0, 1500)}`);
console.log('Edit committed:', JSON.stringify(commit.json).slice(0, 500));
