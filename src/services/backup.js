/**
 * Ummah Sync → git-pub.space cloud backup client.
 *
 * Mirrors WhatsApp / Telegram chat backup semantics:
 *  - Explicit opt-in consent before any data leaves the device.
 *  - Encrypted snapshot + media stored under the signed-in SBF Account (@git-pub.space).
 *  - Manual backup + restore on any device, with chunked media transfer.
 */

export const BACKUP_FILE_CHUNK_BYTES = 1_500_000;
export const BACKUP_DOWNLOAD_CHUNK_BYTES = 1_000_000;
export const BACKUP_SCHEMA_VERSION = 1;

export class BackupApiError extends Error {
  constructor(message, status = 0, data = {}) {
    super(message);
    this.name = 'BackupApiError';
    this.status = status;
    this.data = data;
  }
}

export function isSbfBackupUser(user) {
  if (!user) return false;
  return user.provider === 'sbf-account' || Boolean(user.sub && !user.isDemo);
}

export function bytesToBase64(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < u8.length; i += step) {
    binary += String.fromCharCode.apply(null, u8.subarray(i, i + step));
  }
  return btoa(binary);
}

export function base64ToBytes(base64) {
  const binary = atob(String(base64 || ''));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

export function dataUrlToBytes(dataUrl) {
  const text = String(dataUrl || '');
  const comma = text.indexOf(',');
  if (!text.startsWith('data:') || comma < 0) return null;
  const meta = text.slice(5, comma);
  const payload = text.slice(comma + 1);
  if (!/;base64/i.test(meta)) return null;
  const mimeType = meta.replace(/;base64/i, '').split(';')[0] || 'application/octet-stream';
  return { bytes: base64ToBytes(payload), mimeType };
}

export function bytesToDataUrl(bytes, mimeType = 'application/octet-stream') {
  return `data:${mimeType || 'application/octet-stream'};base64,${bytesToBase64(bytes)}`;
}

async function gzipBytes(bytes) {
  if (typeof CompressionStream === 'undefined' || typeof Response === 'undefined') return null;
  try {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch {
    return null;
  }
}

async function gunzipBytes(bytes) {
  if (typeof DecompressionStream === 'undefined' || typeof Response === 'undefined') {
    throw new Error('This browser cannot decompress gzip backups.');
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function encodeBackupSnapshot(snapshot) {
  const raw = new TextEncoder().encode(JSON.stringify(snapshot));
  const compressed = await gzipBytes(raw);
  if (compressed) {
    return { snapshot: bytesToBase64(compressed), snapshotEncoding: 'gzip+base64' };
  }
  return { snapshot: bytesToBase64(raw), snapshotEncoding: 'base64' };
}

export async function decodeBackupSnapshot(snapshotBase64, encoding) {
  const bytes = base64ToBytes(snapshotBase64);
  const raw = encoding === 'gzip+base64' ? await gunzipBytes(bytes) : bytes;
  return JSON.parse(new TextDecoder().decode(raw));
}

// Backup requests must run one-at-a-time per tab: the SBF BFF rotates its
// refresh token when the 15-minute access token expires, and parallel calls
// would race the rotation (the IdP revokes the whole token family on reuse).
let backupRequestChain = Promise.resolve();

export function serializeBackupRequest(task) {
  const run = backupRequestChain.then(task, task);
  backupRequestChain = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

async function backupApi(path, options = {}) {
  return serializeBackupRequest(async () => {
    const res = await fetch(path, {
      method: options.method || 'GET',
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    let data = {};
    try {
      data = await res.json();
    } catch {
      data = {};
    }
    if (!res.ok) {
      const message = data?.error || data?.detail?.message || `Backup request failed (${res.status})`;
      throw new BackupApiError(message, res.status, data);
    }
    return data;
  });
}

export async function getCloudBackupSettings() {
  const data = await backupApi('/api/backup/settings');
  return data.settings;
}

export async function updateCloudBackupSettings({ enabled, includesMedia, backupSchedule, consent }) {
  const data = await backupApi('/api/backup/settings', {
    method: 'PUT',
    body: { enabled, includesMedia, backupSchedule, consent },
  });
  return data.settings;
}

export async function listCloudBackups() {
  const data = await backupApi('/api/backup');
  return { backups: Array.isArray(data.backups) ? data.backups : [], settings: data.settings || null };
}

export async function deleteCloudBackup(id) {
  return backupApi(`/api/backup?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function deleteAllCloudBackups() {
  return backupApi('/api/backup', { method: 'DELETE' });
}

function detectDeviceName() {
  if (typeof navigator === 'undefined') return 'Ummah Sync Web';
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iPhone / iPad';
  if (/Android/i.test(ua)) return 'Android Device';
  if (/Macintosh/i.test(ua)) return 'Mac';
  if (/Windows/i.test(ua)) return 'Windows PC';
  if (/Linux/i.test(ua)) return 'Linux Device';
  return 'Ummah Sync Web';
}

function detectBackupPlatform() {
  if (typeof window === 'undefined') return 'web';
  const protocol = window.location?.protocol;
  if (window.Capacitor?.isNativePlatform?.() || protocol === 'capacitor:') {
    const p = window.Capacitor?.getPlatform?.();
    return p === 'ios' ? 'ios' : p === 'android' ? 'android' : 'mobile';
  }
  if (window.__TAURI_INTERNALS__ || window.__TAURI__ || protocol === 'tauri:') {
    return /Mac/i.test(navigator.userAgent || '') ? 'macos' : 'windows';
  }
  return 'web';
}

async function hashKey(text) {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(digest)).slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

async function readMediaBytes(url, fallbackMime = 'application/octet-stream') {
  const text = String(url || '');
  if (!text) return null;
  if (text.startsWith('data:')) {
    const parsed = dataUrlToBytes(text);
    if (!parsed) return null;
    return { bytes: parsed.bytes, mimeType: parsed.mimeType || fallbackMime };
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    const res = await fetch(text, { credentials: 'omit', signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const blob = await res.blob();
    if (blob.size > 25 * 1024 * 1024) return null;
    return {
      bytes: new Uint8Array(await blob.arrayBuffer()),
      mimeType: blob.type || fallbackMime,
    };
  } catch {
    return null;
  }
}

function sanitizeProfile(profile = {}) {
  const safe = { ...profile };
  delete safe.twoFaPin;
  delete safe.appLockPin;
  delete safe.pin;
  // Avoid nesting huge data URLs inside the snapshot JSON; profile photo is preserved
  // when it is a normal remote URL or small data URL.
  if (typeof safe.photoURL === 'string' && safe.photoURL.length > 300_000) safe.photoURL = '';
  if (typeof safe.wallpaper === 'string' && safe.wallpaper.length > 300_000) safe.wallpaper = '';
  return safe;
}

/**
 * Build the portable snapshot + media manifest for a backup.
 * Media blobs are extracted separately (when includeMedia is true) so the
 * snapshot stays small and encrypted media can be uploaded in chunks.
 */
export async function buildCloudBackupPayload({
  user,
  profile,
  chats,
  messagesByRoom,
  starredIds = {},
  callHistory = [],
  blockedUsers = [],
  myStatuses = [],
  includeMedia = true,
}) {
  const mediaFiles = [];
  const skippedMedia = [];
  const mediaKeyByRoomMessage = new Map();
  const sanitizedRooms = {};
  let messagesCount = 0;

  for (const [roomId, list] of Object.entries(messagesByRoom || {})) {
    const outMessages = [];
    for (const msg of Array.isArray(list) ? list : []) {
      messagesCount += 1;
      const clone = { ...msg };
      // Ephemeral local fields that should not be restored.
      delete clone.reactionsPending;
      const candidates = [];
      if (msg.fileUrl) candidates.push({ kind: 'file', field: 'fileUrl', url: msg.fileUrl });
      if (msg.audioBase64) candidates.push({ kind: 'audio', field: 'audioBase64', url: msg.audioBase64 });
      if (msg.audioUrl) candidates.push({ kind: 'audio', field: 'audioUrl', url: msg.audioUrl });

      for (const candidate of candidates) {
        const cacheId = `${roomId}|${msg.id || 'msg'}|${candidate.kind}`;
        let mediaKey = mediaKeyByRoomMessage.get(cacheId);
        if (!mediaKey) {
          mediaKey = await hashKey(cacheId);
          mediaKeyByRoomMessage.set(cacheId, mediaKey);
          if (includeMedia) {
            const media = await readMediaBytes(candidate.url, msg.fileType || msg.mimeType);
            if (media && media.bytes.length > 0 && media.bytes.length <= 25 * 1024 * 1024) {
              mediaFiles.push({
                key: mediaKey,
                fileName: msg.fileName || (candidate.kind === 'audio' ? 'Voice Note' : 'attachment'),
                mimeType: msg.fileType || media.mimeType || 'application/octet-stream',
                bytes: media.bytes,
              });
              clone.backupMediaKey = mediaKey;
              clone.backupMediaKind = candidate.kind;
              delete clone[candidate.field];
            } else {
              skippedMedia.push({ key: mediaKey, fileName: msg.fileName || 'attachment' });
              if (candidate.field === 'audioBase64') delete clone[candidate.field];
            }
          } else {
            // Media backup disabled: keep small remote links, drop large inline data.
            if (candidate.url.startsWith('data:') || candidate.url.startsWith('blob:')) {
              delete clone[candidate.field];
            }
          }
        } else {
          clone.backupMediaKey = mediaKey;
          clone.backupMediaKind = candidate.kind;
          delete clone[candidate.field];
        }
      }
      // Never place raw voice-note base64 inside the JSON snapshot.
      if (!clone.backupMediaKey && typeof clone.audioBase64 === 'string') {
        clone.audioBase64 = '';
      }
      outMessages.push(clone);
    }
    sanitizedRooms[roomId] = outMessages;
  }

  const snapshot = {
    format: 'ummah-sync-backup',
    version: BACKUP_SCHEMA_VERSION,
    createdAt: new Date().toISOString(),
    account: {
      uid: user?.uid || '',
      sub: user?.sub || user?.uid || '',
      email: user?.email || '',
      displayName: user?.displayName || '',
    },
    profile: sanitizeProfile(profile),
    chats: Array.isArray(chats) ? chats : [],
    messagesByRoom: sanitizedRooms,
    starredIds,
    callHistory: Array.isArray(callHistory) ? callHistory.slice(0, 500) : [],
    blockedUsers: Array.isArray(blockedUsers) ? blockedUsers : [],
    myStatuses: Array.isArray(myStatuses) ? myStatuses.slice(0, 100) : [],
    mediaManifest: mediaFiles.map((m) => ({
      key: m.key,
      fileName: m.fileName,
      mimeType: m.mimeType,
      sizeBytes: m.bytes.length,
    })),
  };

  return {
    snapshot,
    mediaFiles,
    skippedMedia,
    stats: {
      chatsCount: Array.isArray(chats) ? chats.length : 0,
      messagesCount,
      mediaCount: mediaFiles.length,
      mediaBytes: mediaFiles.reduce((sum, m) => sum + m.bytes.length, 0),
      skippedMediaCount: skippedMedia.length,
    },
  };
}

/**
 * Apply restored media data URLs back onto snapshot messages.
 */
export function applyRestoredMediaToSnapshot(snapshot, mediaMap) {
  const rooms = snapshot?.messagesByRoom && typeof snapshot.messagesByRoom === 'object'
    ? snapshot.messagesByRoom
    : {};
  let restoredMediaCount = 0;
  const outRooms = {};
  for (const [roomId, list] of Object.entries(rooms)) {
    outRooms[roomId] = (Array.isArray(list) ? list : []).map((msg) => {
      if (!msg || !msg.backupMediaKey) return msg;
      const media = mediaMap.get(msg.backupMediaKey);
      if (!media || !media.dataUrl) return msg;
      restoredMediaCount += 1;
      const next = { ...msg };
      if (msg.backupMediaKind === 'audio') {
        next.audioBase64 = media.dataUrl;
        delete next.audioUrl;
      } else {
        next.fileUrl = media.dataUrl;
      }
      if (!next.fileName && media.fileName) next.fileName = media.fileName;
      if (!next.fileType && media.mimeType) next.fileType = media.mimeType;
      delete next.backupMediaKey;
      delete next.backupMediaKind;
      return next;
    });
  }
  return {
    snapshot: { ...snapshot, messagesByRoom: outRooms },
    restoredMediaCount,
  };
}

async function uploadMediaFile(backupId, file) {
  const totalChunks = Math.max(1, Math.ceil(file.bytes.length / BACKUP_FILE_CHUNK_BYTES));
  for (let i = 0; i < totalChunks; i += 1) {
    const chunk = file.bytes.subarray(i * BACKUP_FILE_CHUNK_BYTES, (i + 1) * BACKUP_FILE_CHUNK_BYTES);
    await backupApi('/api/backup/media', {
      method: 'POST',
      body: {
        id: backupId,
        key: file.key,
        chunkIndex: i,
        totalChunks,
        contentBase64: bytesToBase64(chunk),
      },
    });
  }
}

export async function createCloudBackup({
  user,
  profile,
  chats,
  messagesByRoom,
  starredIds = {},
  callHistory = [],
  blockedUsers = [],
  myStatuses = [],
  includeMedia = true,
  onProgress,
}) {
  onProgress?.({ phase: 'preparing', percent: 5, message: 'Preparing your encrypted backup…' });
  const payload = await buildCloudBackupPayload({
    user,
    profile,
    chats,
    messagesByRoom,
    starredIds,
    callHistory,
    blockedUsers,
    myStatuses,
    includeMedia,
  });
  const encoded = await encodeBackupSnapshot(payload.snapshot);

  onProgress?.({ phase: 'snapshot', percent: 15, message: 'Uploading chat history & settings…' });
  const init = await backupApi('/api/backup', {
    method: 'POST',
    body: {
      schemaVersion: BACKUP_SCHEMA_VERSION,
      deviceName: detectDeviceName(),
      platform: detectBackupPlatform(),
      includesMedia: includeMedia,
      snapshot: encoded.snapshot,
      snapshotEncoding: encoded.snapshotEncoding,
      chatsCount: payload.stats.chatsCount,
      messagesCount: payload.stats.messagesCount,
      mediaManifest: includeMedia ? payload.snapshot.mediaManifest : [],
    },
  });
  const backupId = init?.backup?.id;
  if (!backupId) throw new Error('Backup could not be initialized.');

  try {
    const mediaFiles = includeMedia ? payload.mediaFiles : [];
    for (let i = 0; i < mediaFiles.length; i += 1) {
      onProgress?.({
        phase: 'media',
        percent: 20 + Math.round(((i + 1) / Math.max(1, mediaFiles.length)) * 70),
        message: `Uploading media ${i + 1} of ${mediaFiles.length}…`,
      });
      await uploadMediaFile(backupId, mediaFiles[i]);
    }
    onProgress?.({ phase: 'finalizing', percent: 95, message: 'Finalizing encrypted backup…' });
    const completed = await backupApi('/api/backup/complete', {
      method: 'POST',
      body: { id: backupId, status: 'completed' },
    });
    onProgress?.({ phase: 'done', percent: 100, message: 'Backup complete.' });
    return { ...completed.backup, ...payload.stats };
  } catch (err) {
    await backupApi('/api/backup/complete', {
      method: 'POST',
      body: { id: backupId, status: 'failed' },
    }).catch(() => {});
    throw err;
  }
}

async function downloadMediaFile(backupId, mediaMeta) {
  const parts = [];
  let offset = 0;
  let guard = 0;
  let mimeType = mediaMeta.mimeType || 'application/octet-stream';
  while (guard < 200) {
    guard += 1;
    const data = await backupApi(
      `/api/backup/media?id=${encodeURIComponent(backupId)}&key=${encodeURIComponent(mediaMeta.key)}&offset=${offset}&chunkSize=${BACKUP_DOWNLOAD_CHUNK_BYTES}`
    );
    mimeType = data.mimeType || mimeType;
    const bytes = base64ToBytes(data.contentBase64);
    if (bytes.length > 0) parts.push(bytes);
    if (data.done) break;
    if (!data.nextOffset || data.nextOffset <= offset) break;
    offset = data.nextOffset;
  }
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const merged = new Uint8Array(total);
  let cursor = 0;
  for (const part of parts) {
    merged.set(part, cursor);
    cursor += part.length;
  }
  return {
    key: mediaMeta.key,
    fileName: mediaMeta.fileName,
    mimeType,
    bytes: merged,
    dataUrl: bytesToDataUrl(merged, mimeType),
  };
}

export async function restoreCloudBackup(id, onProgress) {
  onProgress?.({ phase: 'snapshot', percent: 10, message: 'Downloading backup snapshot…' });
  const meta = await backupApi(`/api/backup/restore?id=${encodeURIComponent(id)}`);
  const snapshot = await decodeBackupSnapshot(meta.snapshotBase64, meta.snapshotEncoding);
  const mediaList = Array.isArray(meta.media) ? meta.media : [];
  const mediaMap = new Map();
  for (let i = 0; i < mediaList.length; i += 1) {
    const item = mediaList[i];
    onProgress?.({
      phase: 'media',
      percent: 20 + Math.round(((i + 1) / Math.max(1, mediaList.length)) * 70),
      message: `Downloading media ${i + 1} of ${mediaList.length}…`,
    });
    try {
      const downloaded = await downloadMediaFile(id, item);
      mediaMap.set(item.key, downloaded);
    } catch {
      // Continue restoring the rest of the backup if one media blob is unavailable.
    }
  }
  const applied = applyRestoredMediaToSnapshot(snapshot, mediaMap);
  onProgress?.({ phase: 'done', percent: 100, message: 'Backup restored.' });
  return {
    backup: meta.backup,
    snapshot: applied.snapshot,
    restoredMediaCount: applied.restoredMediaCount,
    totalMediaCount: mediaList.length,
  };
}
