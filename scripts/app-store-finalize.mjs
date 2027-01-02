/**
 * Finalize an App Store submission for Ummah Sync via the App Store Connect API.
 *
 * Usage:
 *   node scripts/app-store-finalize.mjs attach-build <buildNumber>
 *   node scripts/app-store-finalize.mjs upload-video <path-to-mp4> [--ios-only]
 *   node scripts/app-store-finalize.mjs submit
 *   node scripts/app-store-finalize.mjs status
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { asc } from './asc-client.mjs';

const APP_ID = '6854240091';
const VERSIONS = {
  IOS: {
    versionId: '9e95a639-5ab9-4265-8b6d-7d0c35476c2b',
    detailId: 'b3ff377a-cbef-4d5e-a7c6-437c06901242',
  },
  MAC_OS: {
    versionId: 'c8641f46-4d4f-4546-a990-f71b602b5284',
    detailId: '00166b0f-9de7-472e-add2-e02270c4cb5f',
  },
};

async function uploadChunks(data, operations, label) {
  for (const op of operations || []) {
    const headers = {};
    for (const h of op.requestHeaders || []) headers[h.name] = h.value;
    const chunk = data.subarray(op.offset, op.offset + op.length);
    const res = await fetch(op.url, { method: op.method, headers, body: chunk });
    if (!res.ok) throw new Error(`Upload chunk failed ${res.status} for ${label}`);
  }
}

async function attachBuild(buildNumber) {
  const res = await asc('GET', `/v1/builds?filter[app]=${APP_ID}&limit=20&sort=-uploadedDate&include=preReleaseVersion`);
  for (const platform of ['IOS', 'MAC_OS']) {
    const build = res.data.find((b) => {
      const pre = res.included?.find((x) => x.id === b.relationships?.preReleaseVersion?.data?.id);
      return b.attributes.version === String(buildNumber) && pre?.attributes?.platform === platform && b.attributes.processingState === 'VALID';
    });
    if (!build) throw new Error(`No VALID ${platform} build ${buildNumber} found`);
    if (build.attributes.usesNonExemptEncryption === null) {
      await asc('PATCH', `/v1/builds/${build.id}`, { data: { type: 'builds', id: build.id, attributes: { usesNonExemptEncryption: false } } });
      console.log(platform, 'set usesNonExemptEncryption=false');
    }
    const versionId = VERSIONS[platform].versionId;
    await asc('PATCH', `/v1/appStoreVersions/${versionId}`, {
      data: { type: 'appStoreVersions', id: versionId, relationships: { build: { data: { type: 'builds', id: build.id } } } },
    });
    console.log(platform, 'attached build', build.id, 'v' + build.attributes.version);
  }
}

async function uploadVideo(filePath, iosOnly) {
  const data = fs.readFileSync(filePath);
  const fileName = path.basename(filePath);
  const md5 = crypto.createHash('md5').update(data).digest('hex');
  const platforms = iosOnly ? ['IOS'] : ['IOS', 'MAC_OS'];
  for (const platform of platforms) {
    const { detailId } = VERSIONS[platform];
    // Remove any previous attachments so reviewers only see the fresh video.
    const existing = await asc('GET', `/v1/appStoreReviewDetails/${detailId}/appStoreReviewAttachments`);
    for (const att of existing.data || []) {
      await asc('DELETE', `/v1/appStoreReviewAttachments/${att.id}`);
      console.log(platform, 'deleted old attachment', att.id);
    }
    const created = await asc('POST', '/v1/appStoreReviewAttachments', {
      data: {
        type: 'appStoreReviewAttachments',
        attributes: { fileSize: data.length, fileName },
        relationships: { appStoreReviewDetail: { data: { type: 'appStoreReviewDetails', id: detailId } } },
      },
    });
    const id = created.data.id;
    await uploadChunks(data, created.data.attributes.uploadOperations, fileName);
    await asc('PATCH', `/v1/appStoreReviewAttachments/${id}`, {
      data: { type: 'appStoreReviewAttachments', id, attributes: { uploaded: true, sourceFileChecksum: md5 } },
    });
    console.log(platform, 'uploaded review video', fileName, data.length, 'bytes ->', id);
  }
}

async function submit() {
  for (const platform of ['IOS', 'MAC_OS']) {
    const { versionId } = VERSIONS[platform];
    const v = await asc('GET', `/v1/appStoreVersions/${versionId}?include=build`);
    console.log(platform, 'version state=', v.data.attributes.appStoreState, 'build=', v.data.relationships?.build?.data?.id);
    if (v.data.attributes.appStoreState !== 'PREPARE_FOR_SUBMISSION') {
      console.log(platform, 'skipping submit; state is', v.data.attributes.appStoreState);
      continue;
    }
    const created = await asc('POST', '/v1/reviewSubmissions', {
      data: {
        type: 'reviewSubmissions',
        attributes: { platform },
        relationships: { app: { data: { type: 'apps', id: APP_ID } } },
      },
    });
    const subId = created.data.id;
    console.log(platform, 'created review submission', subId);
    try {
      await asc('POST', '/v1/reviewSubmissionItems', {
        data: {
          type: 'reviewSubmissionItems',
          relationships: {
            reviewSubmission: { data: { type: 'reviewSubmissions', id: subId } },
            appStoreVersion: { data: { type: 'appStoreVersions', id: versionId } },
          },
        },
      });
      const submitted = await asc('PATCH', `/v1/reviewSubmissions/${subId}`, {
        data: { type: 'reviewSubmissions', id: subId, attributes: { submitted: true } },
      });
      console.log(platform, 'submitted:', submitted.data.attributes.state, submitted.data.attributes.submittedDate);
    } catch (e) {
      console.error(platform, 'submit failed:', e.message.slice(0, 1200));
      // Leave the failure visible for follow-up.
      process.exitCode = 1;
    }
  }
}

async function cancel() {
  const subs = await asc('GET', `/v1/reviewSubmissions?filter[app]=${APP_ID}&limit=20`);
  const active = subs.data.filter((s) => ['WAITING_FOR_REVIEW', 'IN_REVIEW'].includes(s.attributes.state));
  if (!active.length) {
    console.log('No active review submissions to cancel.');
    return;
  }
  for (const sub of active) {
    const res = await asc('PATCH', `/v1/reviewSubmissions/${sub.id}`, {
      data: { type: 'reviewSubmissions', id: sub.id, attributes: { canceled: true } },
    });
    console.log(sub.attributes.platform, 'canceled submission', sub.id, '->', res.data.attributes.state);
  }
  // Wait for cancellation to settle and the app versions to leave review.
  for (let i = 0; i < 30; i += 1) {
    const versions = await asc('GET', `/v1/apps/${APP_ID}/appStoreVersions?limit=10`);
    const busy = versions.data.filter((v) => ['WAITING_FOR_REVIEW', 'IN_REVIEW', 'CANCELING'].includes(v.attributes.appStoreState));
    if (!busy.length) break;
    await new Promise((resolve) => setTimeout(resolve, 5000));
  }
}

async function status() {
  const versions = await asc('GET', `/v1/apps/${APP_ID}/appStoreVersions?limit=10&include=build`);
  for (const v of versions.data) {
    console.log('VERSION', v.attributes.platform, v.attributes.versionString, v.attributes.appStoreState, 'build=', v.relationships?.build?.data?.id);
  }
  const subs = await asc('GET', `/v1/reviewSubmissions?filter[app]=${APP_ID}&limit=10`);
  for (const s of subs.data) console.log('SUBMISSION', s.id, s.attributes.platform, s.attributes.state, s.attributes.submittedDate);
  for (const platform of ['IOS', 'MAC_OS']) {
    const { detailId } = VERSIONS[platform];
    const atts = await asc('GET', `/v1/appStoreReviewDetails/${detailId}/appStoreReviewAttachments`);
    console.log(platform, 'attachments', (atts.data || []).map((a) => `${a.attributes.fileName} (${a.attributes.fileSize}b ${a.attributes.assetDeliveryState?.state})`));
  }
}

const [cmd, ...rest] = process.argv.slice(2);
if (cmd === 'attach-build') await attachBuild(rest[0]);
else if (cmd === 'upload-video') await uploadVideo(rest[0], rest.includes('--ios-only'));
else if (cmd === 'submit') await submit();
else if (cmd === 'cancel') await cancel();
else if (cmd === 'status') await status();
else {
  console.error('Usage: node scripts/app-store-finalize.mjs <attach-build N | upload-video FILE [--ios-only] | submit | cancel | status>');
  process.exit(1);
}
