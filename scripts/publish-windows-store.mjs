/**
 * Publishes the Ummah Sync MSIX package + listing to the Microsoft Store via
 * the Partner Center submission API.
 *
 * Env:
 *   MS_STORE_TENANT_ID, MS_STORE_CLIENT_ID, MS_STORE_CLIENT_SECRET,
 *   MS_STORE_SELLER_ID, MS_STORE_APPLICATION_ID
 * Usage:
 *   node scripts/publish-windows-store.mjs [--commit]
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const PARTNER_API = 'https://manage.devcenter.microsoft.com/v1.0/my';
const meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'store-assets/metadata.json'), 'utf8'));
const commit = process.argv.includes('--commit');

const env = process.env;
const required = ['MS_STORE_TENANT_ID', 'MS_STORE_CLIENT_ID', 'MS_STORE_CLIENT_SECRET', 'MS_STORE_APPLICATION_ID'];
const missing = required.filter((k) => !env[k]);
if (missing.length) {
  console.error('Missing env vars:', missing.join(', '));
  process.exit(1);
}
const applicationId = env.MS_STORE_APPLICATION_ID || meta.app.microsoftStoreId;

async function request(url, { method = 'GET', headers = {}, body = null } = {}) {
  const res = await fetch(url, { method, headers, body });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* non-JSON */ }
  return { status: res.status, json, text };
}

async function getToken() {
  const body = new URLSearchParams({
    client_id: env.MS_STORE_CLIENT_ID,
    client_secret: env.MS_STORE_CLIENT_SECRET,
    scope: 'https://manage.devcenter.microsoft.com/.default',
    grant_type: 'client_credentials',
  });
  const res = await request(`https://login.microsoftonline.com/${env.MS_STORE_TENANT_ID}/oauth2/v2.0/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  if (!res.json?.access_token) throw new Error(`Token failed (${res.status}): ${res.text.slice(0, 300)}`);
  return res.json.access_token;
}

const pkgPath = path.join(ROOT, 'releases/windows', `UmmahSync_${meta.app.windowsVersion}_x64.msix`);
const zipPath = path.join(ROOT, 'releases/windows/UmmahSync.msixupload');
const shotsDir = path.join(ROOT, 'store-assets/screenshots/windows');
const screenshotFiles = fs.existsSync(shotsDir)
  ? fs.readdirSync(shotsDir).filter((f) => /\.(png|jpe?g)$/i.test(f)).sort()
  : [];

if (!fs.existsSync(pkgPath)) throw new Error(`MSIX not found: ${pkgPath}`);
if (!fs.existsSync(zipPath)) throw new Error(`MSIX upload archive not found: ${zipPath}`);

const token = await getToken();
const auth = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

const appInfo = await request(`${PARTNER_API}/applications/${applicationId}`, { headers: auth });
if (appInfo.status >= 300) throw new Error(`Could not read app (${appInfo.status}): ${appInfo.text.slice(0, 300)}`);
let submissionId = appInfo.json?.pendingApplicationSubmission?.id;
if (!submissionId) {
  const created = await request(`${PARTNER_API}/applications/${applicationId}/submissions`, {
    method: 'POST', headers: auth, body: JSON.stringify({}),
  });
  if (created.status >= 300) throw new Error(`Create submission failed (${created.status}): ${created.text.slice(0, 500)}`);
  submissionId = created.json.id;
}
const current = await request(`${PARTNER_API}/applications/${applicationId}/submissions/${submissionId}`, { headers: auth });
if (current.status >= 300) throw new Error(`Read submission failed (${current.status}): ${current.text.slice(0, 400)}`);
const draft = current.json;
const fileUploadUrl = draft.fileUploadUrl;

const body = {
  ...draft,
  applicationCategory: 'Social',
  visibility: 'Public',
  targetPublishMode: 'Immediate',
  pricing: {
    trialPeriod: 'NoFreeTrial',
    marketSpecificPricings: {},
    sales: [],
    priceId: 'Free',
    isAdvancedPricingModel: false,
  },
  listings: {
    'en-us': {
      baseListing: {
        copyrightAndTrademarkInfo: `© 2026 ${meta.app.name} — a project of SBF Consultancy (Pvt.) Ltd.`,
        keywords: meta.windows.keywords.slice(0, 7),
        description: meta.windows.description,
        features: meta.windows.features.slice(0, 20),
        releaseNotes: meta.play.releaseNotes,
        images: screenshotFiles.map((name) => ({
          fileName: name,
          fileStatus: 'PendingUpload',
          description: name.replace(/\.(png|jpe?g)$/i, '').replace(/[-_]/g, ' '),
          imageType: 'Screenshot',
        })),
        recommendedHardware: [],
        minimumHardware: [],
        title: meta.windows.title,
        shortDescription: meta.windows.shortDescription,
        privacyPolicy: meta.app.privacyUrl,
        supportContact: meta.app.supportEmail,
        websiteUrl: meta.app.website,
        licenseTerms: meta.app.termsUrl,
      },
      platformOverrides: {},
    },
  },
  hardwarePreferences: ['Touch', 'Keyboard', 'Mouse'],
  allowMicrosoftDecideAppAvailabilityToFutureDeviceFamilies: true,
  allowTargetFutureDeviceFamilies: { Desktop: true, Mobile: false, Xbox: false, Holographic: false },
  enterpriseLicensing: 'None',
  hasExternalInAppProducts: false,
  notesForCertification: meta.windows.notesForCertification,
  applicationPackages: [
    {
      fileName: path.basename(pkgPath),
      fileStatus: 'PendingUpload',
      minimumDirectXVersion: 'None',
      minimumSystemRam: 'None',
    },
  ],
};

const updated = await request(`${PARTNER_API}/applications/${applicationId}/submissions/${submissionId}`, {
  method: 'PUT', headers: auth, body: JSON.stringify(body),
});
if (updated.status >= 300) throw new Error(`Submission update failed (${updated.status}): ${updated.text.slice(0, 1200)}`);
console.log('Submission metadata updated:', submissionId);
if (!fileUploadUrl) throw new Error('No fileUploadUrl on submission');

const zipData = fs.readFileSync(zipPath);
const upload = await fetch(fileUploadUrl, {
  method: 'PUT',
  headers: {
    'x-ms-blob-type': 'BlockBlob',
    'Content-Type': 'application/octet-stream',
    'Content-Length': String(zipData.length),
  },
  body: zipData,
});
console.log('Package upload status:', upload.status, `(${(zipData.length / 1048576).toFixed(2)} MB)`);
if (upload.status >= 300) throw new Error(`Upload failed (${upload.status}): ${(await upload.text()).slice(0, 300)}`);

if (!commit) {
  console.log('Draft updated and package uploaded. Re-run with --commit to submit for certification.');
  process.exit(0);
}

const committed = await request(`${PARTNER_API}/applications/${applicationId}/submissions/${submissionId}/commit`, {
  method: 'POST', headers: auth, body: '{}',
});
if (committed.status >= 300) throw new Error(`Commit failed (${committed.status}): ${committed.text.slice(0, 1200)}`);
console.log('Submission committed.');
for (let i = 0; i < 20; i++) {
  await new Promise((r) => setTimeout(r, 5000));
  const st = await request(`${PARTNER_API}/applications/${applicationId}/submissions/${submissionId}/status`, { headers: auth });
  console.log('Status:', st.json?.status);
  if (st.json?.status && st.json.status !== 'CommitStarted') break;
}
