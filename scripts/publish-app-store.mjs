import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { asc } from './asc-client.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const APP_ID = process.env.ASC_APP_ID || '6854240091';
const META = JSON.parse(fs.readFileSync(path.join(ROOT, 'store-assets/metadata.json'), 'utf8'));
const DRY = process.argv.includes('--dry-run');
const SKIP_SHOTS = process.argv.includes('--no-screenshots');

const log = (...a) => console.log(...a);

async function patch(url, attributes) {
  if (DRY) { log('[dry-run] PATCH', url, JSON.stringify(attributes).slice(0, 160)); return; }
  await asc('PATCH', url, { data: { type: url.includes('/appInfoLocalizations/') ? 'appInfoLocalizations' : 'appStoreVersionLocalizations', id: url.split('/').pop(), attributes } });
}

async function publishMetadata() {
  const app = META.app;
  const infos = await asc('GET', `/v1/apps/${APP_ID}/appInfos?include=primaryCategory,secondaryCategory`);
  for (const info of infos.data) {
    // Categories (iOS app info)
    if (!DRY && info.type === undefined) {
      // primaryCategory relationship id can be numeric category id; leave to UI if unknown
    }
    const locs = await asc('GET', `/v1/appInfos/${info.id}/appInfoLocalizations`);
    for (const loc of locs.data) {
      await patch(`/v1/appInfoLocalizations/${loc.id}`, {
        name: app.iosName,
        subtitle: META.ios.subtitle,
        privacyPolicyUrl: app.privacyUrl,
      });
      log('Updated appInfoLocalization', loc.id, loc.attributes.locale);
    }
  }

  const versions = await asc('GET', `/v1/apps/${APP_ID}/appStoreVersions?limit=20`);
  for (const version of versions.data) {
    const plat = version.attributes.platform;
    const locs = await asc('GET', `/v1/appStoreVersions/${version.id}/appStoreVersionLocalizations`);
    for (const loc of locs.data) {
      const attrs = {
        description: META.ios.description,
        keywords: META.ios.keywords,
        supportUrl: app.supportUrl,
        marketingUrl: app.marketingUrl,
        promotionalText: META.ios.promotionalText,
      };
      if (process.env.ASC_SET_WHATSNEW === '1') attrs.whatsNew = META.ios.whatsNew;
      await patch(`/v1/appStoreVersionLocalizations/${loc.id}`, attrs);
      log('Updated appStoreVersionLocalization', plat, loc.id, loc.attributes.locale);
    }
  }
}

function screenshotSetsFor(platform) {
  if (platform === 'IOS') {
    return [
      { dir: 'store-assets/screenshots/iphone-6.7', displayType: 'APP_IPHONE_67' },
      { dir: 'store-assets/screenshots/ipad-13', displayType: 'APP_IPAD_PRO_3GEN_129' },
    ];
  }
  return [{ dir: 'store-assets/screenshots/macos', displayType: 'APP_DESKTOP' }];
}

async function uploadOne(filePath, setRel) {
  const data = fs.readFileSync(filePath);
  const fileName = path.basename(filePath);
  const md5 = crypto.createHash('md5').update(data).digest('hex');
  const created = await asc('POST', '/v1/appScreenshots', {
    data: {
      type: 'appScreenshots',
      attributes: { fileSize: data.length, fileName },
      relationships: { appScreenshotSet: { data: setRel } },
    },
  });
  const shotId = created.data.id;
  const ops = created.data.attributes.uploadOperations || [];
  for (const op of ops) {
    const headers = {};
    for (const h of op.requestHeaders || []) headers[h.name] = h.value;
    const chunk = data.subarray(op.offset, op.offset + op.length);
    const res = await fetch(op.url, { method: op.method, headers, body: chunk });
    if (!res.ok) throw new Error(`Upload chunk failed ${res.status} for ${fileName}`);
  }
  await asc('PATCH', `/v1/appScreenshots/${shotId}`, {
    data: { type: 'appScreenshots', id: shotId, attributes: { uploaded: true, sourceFileChecksum: md5 } },
  });
  return shotId;
}

async function publishScreenshots() {
  const versions = await asc('GET', `/v1/apps/${APP_ID}/appStoreVersions?limit=20`);
  for (const version of versions.data) {
    const platform = version.attributes.platform;
    const locs = await asc('GET', `/v1/appStoreVersions/${version.id}/appStoreVersionLocalizations`);
    for (const loc of locs.data) {
      for (const { dir, displayType } of screenshotSetsFor(platform)) {
        const absDir = path.join(ROOT, dir);
        if (!fs.existsSync(absDir)) { log('No screenshots dir', dir); continue; }
        const existing = await asc('GET', `/v1/appStoreVersionLocalizations/${loc.id}/appScreenshotSets?include=appScreenshots`);
        let set = (existing.data || []).find((s) => s.attributes.screenshotDisplayType === displayType);
        if (!set) {
          if (DRY) { log('[dry-run] create screenshot set', platform, displayType); continue; }
          const created = await asc('POST', '/v1/appScreenshotSets', {
            data: {
              type: 'appScreenshotSets',
              attributes: { screenshotDisplayType: displayType },
              relationships: { appStoreVersionLocalization: { data: { type: 'appStoreVersionLocalizations', id: loc.id } } },
            },
          });
          set = created.data;
        }
        const existingShots = (existing.included || []).filter((x) => x.type === 'appScreenshots' && x.relationships?.appScreenshotSet?.data?.id === set.id);
        const files = fs.readdirSync(absDir).filter((f) => /\.(png|jpg|jpeg)$/i.test(f)).sort();
        // Determine already-uploaded filenames; if count matches, skip the set.
        const uploadedNames = new Set(existingShots.map((s) => s.attributes.fileName));
        for (const file of files) {
          if (uploadedNames.has(file)) { log('  skip existing', file); continue; }
          if (DRY) { log('[dry-run] upload', platform, displayType, file); continue; }
          const id = await uploadOne(path.join(absDir, file), { type: 'appScreenshotSets', id: set.id });
          log('  uploaded', file, '->', id);
        }
      }
    }
  }
}

await publishMetadata();
if (!SKIP_SHOTS) await publishScreenshots();
log('Done.');
