/**
 * Ummah Sync durable account state + cross-account chat persistence.
 *
 * - Local-first cache in localStorage for every session type (reload-safe).
 * - SBF Account users sync profile, settings, chat list and shared messages to
 *   git-pub.space through the authenticated BFF (/api/sync/*).
 * - Demo sessions share public room history locally across sandbox accounts.
 */

import { serializeBackupRequest } from './backup.js';
import { decryptMessage } from './crypto.js';

const STATE_PREFIX = 'ummah_sync_state_v3_';
const MESSAGES_PREFIX = 'ummah_sync_messages_v3_';
const DEMO_SHARED_MESSAGES_KEY = 'ummah_sync_demo_messages_v3';
const MAX_STATE_CHARS = 1_700_000;
const MAX_MESSAGE_CHARS = 1_800_000;

export function isSbfSyncUser(user) {
  if (!user) return false;
  return user.provider === 'sbf-account' || Boolean(user.sub && user.provider !== 'firebase');
}

export function getUserStorageKey(user) {
  const raw = String(user?.sub || user?.uid || user?.email || 'guest');
  return raw.replace(/[^a-zA-Z0-9@._-]/g, '_').slice(0, 120);
}

function safeParse(value, fallback) {
  if (!value) return fallback;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function safeGet(key) {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key, value) {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function sanitizeProfileForPersistence(profile = {}) {
  const clean = { ...(profile || {}) };
  delete clean.twoFaPin;
  delete clean.appLockPin;
  delete clean.pin;
  delete clean.twoFaPinHash;
  return clean;
}

export function buildPersistedState({
  profile,
  chats,
  starredIds,
  callHistory,
  blockedUsers,
  myStatuses,
  clearedRooms,
} = {}) {
  return {
    version: 1,
    profile: sanitizeProfileForPersistence(profile),
    chats: Array.isArray(chats) ? chats.filter((c) => c && c.id) : [],
    starredIds: starredIds && typeof starredIds === 'object' ? starredIds : {},
    callHistory: Array.isArray(callHistory) ? callHistory.slice(0, 500) : [],
    blockedUsers: Array.isArray(blockedUsers) ? blockedUsers.slice(0, 500) : [],
    myStatuses: Array.isArray(myStatuses) ? myStatuses.slice(0, 100) : [],
    clearedRooms: clearedRooms && typeof clearedRooms === 'object' ? clearedRooms : {},
    updatedAt: Date.now(),
  };
}

function trimStateForSize(state) {
  let payload = state;
  try {
    if (JSON.stringify(payload).length <= MAX_STATE_CHARS) return payload;
    payload = {
      ...payload,
      profile: {
        ...payload.profile,
        photoURL: typeof payload.profile?.photoURL === 'string' && payload.profile.photoURL.startsWith('data:')
          ? ''
          : payload.profile?.photoURL,
      },
    };
    if (JSON.stringify(payload).length <= MAX_STATE_CHARS) return payload;
    payload = {
      ...payload,
      callHistory: (payload.callHistory || []).slice(0, 100),
      myStatuses: (payload.myStatuses || []).slice(0, 30),
    };
  } catch {
    // ignore
  }
  return payload;
}

export function loadLocalState(user) {
  const key = `${STATE_PREFIX}${getUserStorageKey(user)}`;
  const parsed = safeParse(safeGet(key), null);
  return parsed && typeof parsed === 'object' ? parsed : null;
}

export function saveLocalState(user, state) {
  const key = `${STATE_PREFIX}${getUserStorageKey(user)}`;
  const payload = trimStateForSize(state);
  if (safeSet(key, JSON.stringify(payload))) return;
  // Last-resort quota fallback: keep identity/privacy/chats, drop large inline media.
  const fallback = {
    ...payload,
    profile: { ...payload.profile, photoURL: '' },
  };
  safeSet(key, JSON.stringify(fallback));
}

export function mergeMessagesByRoom(base, incoming) {
  const out = {};
  const rooms = new Set([
    ...Object.keys(base || {}),
    ...Object.keys(incoming || {}),
  ]);
  for (const roomId of rooms) {
    const map = new Map();
    for (const msg of [...(base?.[roomId] || []), ...(incoming?.[roomId] || [])]) {
      if (!msg || !msg.id) continue;
      map.set(msg.id, { ...(map.get(msg.id) || {}), ...msg });
    }
    out[roomId] = Array.from(map.values()).sort(
      (a, b) => (Number(a.timestamp) || 0) - (Number(b.timestamp) || 0)
    );
  }
  return out;
}

export function mergeRemoteMessagesForRefresh(base, incoming, user) {
  const out = { ...(base || {}) };
  for (const [roomId, list] of Object.entries(incoming || {})) {
    const map = new Map((out[roomId] || []).map((m) => [m.id, m]));
    for (const msg of Array.isArray(list) ? list : []) {
      if (!msg || !msg.id) continue;
      const existing = map.get(msg.id);
      if (!existing) {
        map.set(msg.id, msg);
        continue;
      }
      const ownLocal = existing.senderId === user?.uid || existing.isAi === true;
      if (!ownLocal) map.set(msg.id, { ...existing, ...msg });
    }
    out[roomId] = Array.from(map.values()).sort(
      (a, b) => (Number(a.timestamp) || 0) - (Number(b.timestamp) || 0)
    );
  }
  return out;
}

export function isPublicRoomId(roomId) {
  return roomId === 'global' || /^(Channel:|Community:|Group:)/.test(String(roomId || ''));
}

function isLocalMessageVisible(msg, user) {
  const roomId = String(msg.roomId || '');
  if (isPublicRoomId(roomId)) return true;
  const owner = String(msg.ownerUid || '');
  const uid = String(user?.uid || '');
  const email = String(user?.email || '').toLowerCase();
  if (owner && owner === uid) return true;
  if (msg.senderId && msg.senderId === uid) return true;
  if (roomId.startsWith('Secret:') || roomId === 'Pak-LLM AI') return false;
  const participants = Array.isArray(msg.participants)
    ? msg.participants.map((p) => String(p).toLowerCase())
    : [];
  if (email && participants.includes(email)) return true;
  if (uid && participants.includes(uid)) return true;
  if (email && roomId.toLowerCase().includes(email)) return true;
  return false;
}

function flattenMessages(messagesByRoom) {
  const out = [];
  for (const [roomId, list] of Object.entries(messagesByRoom || {})) {
    for (const msg of Array.isArray(list) ? list : []) {
      if (!msg || !msg.id) continue;
      out.push({ ...msg, roomId });
    }
  }
  return out;
}

function groupMessages(items, user, isDemo) {
  const grouped = {};
  for (const msg of items) {
    if (!msg || !msg.id) continue;
    if (isDemo && !isLocalMessageVisible(msg, user)) continue;
    const roomId = msg.roomId || 'global';
    const { roomId: _r, ...rest } = msg;
    if (!grouped[roomId]) grouped[roomId] = [];
    grouped[roomId].push({ ...rest, roomId });
  }
  return grouped;
}

export function loadLocalMessages(user, { isDemo = false } = {}) {
  if (isDemo) {
    const shared = safeParse(safeGet(DEMO_SHARED_MESSAGES_KEY), []);
    const items = Array.isArray(shared) ? shared : [];
    return groupMessages(items, user, true);
  }
  const key = `${MESSAGES_PREFIX}${getUserStorageKey(user)}`;
  const cached = safeParse(safeGet(key), []);
  return groupMessages(Array.isArray(cached) ? cached : [], user, false);
}

export function saveLocalMessages(user, messagesByRoom, { isDemo = false } = {}) {
  const flat = flattenMessages(messagesByRoom);
  if (isDemo) {
    const shared = safeParse(safeGet(DEMO_SHARED_MESSAGES_KEY), []);
    const map = new Map();
    for (const item of Array.isArray(shared) ? shared : []) {
      if (item && item.id) map.set(item.id, item);
    }
    for (const msg of flat) {
      const existing = map.get(msg.id);
      const ownerUid = existing?.ownerUid || msg.ownerUid || user.uid;
      map.set(msg.id, { ...msg, ownerUid });
    }
    const payload = Array.from(map.values())
      .sort((a, b) => (Number(a.timestamp) || 0) - (Number(b.timestamp) || 0))
      .slice(-1500);
    if (safeSet(DEMO_SHARED_MESSAGES_KEY, JSON.stringify(payload))) return;
    const trimmed = payload.map((m) => ({ ...m, audioBase64: typeof m.audioBase64 === 'string' && m.audioBase64.startsWith('blob:') ? '' : m.audioBase64 }));
    safeSet(DEMO_SHARED_MESSAGES_KEY, JSON.stringify(trimmed));
    return;
  }

  const key = `${MESSAGES_PREFIX}${getUserStorageKey(user)}`;
  if (safeSet(key, JSON.stringify(flat))) return;
  // Quota-safe fallback: strip large inline audio/file payloads but keep text history.
  const stripped = flat.map((m) => {
    const copy = { ...m };
    if (typeof copy.audioBase64 === 'string' && copy.audioBase64.length > 20000) copy.audioBase64 = '';
    if (typeof copy.fileUrl === 'string' && copy.fileUrl.startsWith('data:') && copy.fileUrl.length > 20000) copy.fileUrl = '';
    return copy;
  });
  safeSet(key, JSON.stringify(stripped));
}

async function syncRequest(path, options = {}) {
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
      const message = data?.error || data?.detail?.message || `Sync request failed (${res.status})`;
      const err = new Error(message);
      err.status = res.status;
      throw err;
    }
    return data;
  });
}

export async function fetchSbfState() {
  const data = await syncRequest('/api/sync/state');
  return data?.state && typeof data.state === 'object' ? data.state : null;
}

export async function saveSbfState(state) {
  const payload = trimStateForSize(state);
  let compact = payload;
  try {
    if (JSON.stringify(payload).length > 1_900_000) {
      compact = {
        ...payload,
        profile: { ...payload.profile, photoURL: '', wallpaper: '' },
        callHistory: (payload.callHistory || []).slice(0, 50),
        myStatuses: (payload.myStatuses || []).slice(0, 20),
      };
    }
  } catch {
    compact = payload;
  }
  return syncRequest('/api/sync/state', { method: 'PUT', body: { state: compact } });
}

export async function fetchSbfMessages() {
  const data = await syncRequest('/api/sync/messages');
  const grouped = {};
  for (const raw of Array.isArray(data?.messages) ? data.messages : []) {
    if (!raw || !raw.id) continue;
    const roomId = String(raw.roomId || 'global');
    const msg = { ...raw, roomId };
    delete msg._ownerSub;
    if (msg.ciphertext && msg.iv && !msg.deleted) {
      try {
        const decrypted = await decryptMessage(roomId, { ciphertext: msg.ciphertext, iv: msg.iv });
        if (decrypted && !decrypted.startsWith('[Encrypted message')) msg.text = decrypted;
      } catch {
        // keep payload text fallback if present
      }
    }
    if (!grouped[roomId]) grouped[roomId] = [];
    grouped[roomId].push(msg);
  }
  return grouped;
}

export function computeParticipants(roomId, user, message = {}) {
  const values = new Set();
  const add = (v) => {
    const s = String(v || '').trim();
    if (s) values.add(s.slice(0, 255));
  };
  add(user?.email);
  add(user?.uid);
  add(user?.sub);
  add(message?.senderEmail);
  if (message?.participants && Array.isArray(message.participants)) {
    message.participants.forEach(add);
  }
  const room = String(roomId || '');
  if (room && !isPublicRoomId(room) && !room.startsWith('Secret:') && room !== 'Pak-LLM AI') {
    room.split('_').forEach(add);
  }
  return Array.from(values).slice(0, 50);
}

export function shouldSyncOwnMessage(msg, user) {
  if (!msg || !msg.id) return false;
  if (String(msg.id).startsWith('welcome-')) return false;
  if (msg.senderId === 'system-welcome') return false;
  if (!isSbfSyncUser(user)) return false;
  return msg.senderId === user.uid || msg.isAi === true;
}

export function messageFingerprint(roomId, msg) {
  return JSON.stringify([
    roomId,
    msg?.text || '',
    msg?.edited ? 1 : 0,
    msg?.deleted ? 1 : 0,
    msg?.reactions || null,
    msg?.poll || null,
    msg?.audioBase64 ? String(msg.audioBase64).length : 0,
    msg?.voiceTranscript || '',
    msg?.isVoiceAi ? 1 : 0,
  ]);
}

function prepareMessageForSync(roomId, message) {
  const payload = { ...message, roomId };
  delete payload.roomId;
  delete payload._ownerSub;
  delete payload.reactionsPending;
  if (typeof payload.audioBase64 === 'string' && payload.audioBase64.length > 700_000) {
    payload.audioBase64 = '';
  }
  if (typeof payload.fileUrl === 'string' && payload.fileUrl.startsWith('data:') && payload.fileUrl.length > 500_000) {
    payload.fileUrl = '';
  }
  try {
    if (JSON.stringify(payload).length > MAX_MESSAGE_CHARS) {
      payload.audioBase64 = '';
      if (typeof payload.fileUrl === 'string' && payload.fileUrl.startsWith('data:')) payload.fileUrl = '';
      if (typeof payload.text === 'string') payload.text = payload.text.slice(0, 12000);
    }
  } catch {
    payload.audioBase64 = '';
  }
  return payload;
}

export async function upsertSbfMessage({ roomId, message, user }) {
  return syncRequest('/api/sync/messages', {
    method: 'PUT',
    body: {
      clientId: message.id,
      roomId,
      senderId: message.senderId || user?.uid || '',
      senderEmail: message.senderEmail || user?.email || '',
      participants: computeParticipants(roomId, user, message),
      message: prepareMessageForSync(roomId, message),
      timestamp: Number(message.timestamp) || Date.now(),
    },
  });
}

export async function deleteSbfMessage(clientId) {
  return syncRequest(`/api/sync/messages?id=${encodeURIComponent(clientId)}`, { method: 'DELETE' });
}
