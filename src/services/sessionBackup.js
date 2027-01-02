/**
 * Ummah Sync — Per-User Device Persistence & Consent-Based Cloud Backup Service
 *
 * - Saves exact session position (activeChatId, sidebarTab, folderFilter, unsent drafts),
 *   chats, messages, voice notes, statuses, call history, and settings on the user's device
 *   keyed strictly by `user.uid` (zero cross-user leakage).
 * - When the user consents to Cloud Backup, syncs the snapshot to Firestore
 *   (`users/{uid}/backups/latest`) AND the server-side backup API (`/api/user/backup`)
 *   so SBF Account and Firebase users both resume seamlessly across devices & reloads.
 * - Maintains an account activity summary for allowlisted Admin safety & analytics auditing.
 */

import { doc, setDoc, getDoc } from 'firebase/firestore';
import { db, auth } from '../firebase';

const DEVICE_STATE_PREFIX = 'ummah_sync_session_v1_';
const ADMIN_REGISTRY_KEY = 'ummah_sync_account_activity_registry_v1';

function isLocalStaticPreview() {
  return (
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') &&
    window.location.port === '4173'
  );
}

function sanitizeProfile(profile) {
  if (!profile || typeof profile !== 'object') return {};
  const { twoFaPin: _p1, pin: _p2, ...clean } = profile;
  return clean;
}

export function loadDeviceSessionState(uid) {
  if (!uid || typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(`${DEVICE_STATE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function saveDeviceSessionState(uid, snapshot) {
  if (!uid || typeof window === 'undefined') return null;
  const safe = {
    ...snapshot,
    uid,
    profile: sanitizeProfile(snapshot.profile),
    updatedAt: snapshot.updatedAt || new Date().toISOString(),
  };
  try {
    localStorage.setItem(`${DEVICE_STATE_PREFIX}${uid}`, JSON.stringify(safe));
    updateLocalAdminAccountRegistry(safe);
  } catch {
    // ignore storage quota errors
  }
  return safe;
}

export function clearDeviceSessionState(uid) {
  if (!uid || typeof window === 'undefined') return;
  try {
    localStorage.removeItem(`${DEVICE_STATE_PREFIX}${uid}`);
  } catch {
    // ignore
  }
}

function updateLocalAdminAccountRegistry(snapshot) {
  try {
    const raw = localStorage.getItem(ADMIN_REGISTRY_KEY);
    const map = raw ? JSON.parse(raw) : {};
    const rooms = snapshot.messagesByRoom || {};
    const totalMessages = Object.values(rooms).reduce(
      (sum, list) => sum + (Array.isArray(list) ? list.length : 0),
      0
    );
    map[snapshot.uid] = {
      uid: snapshot.uid,
      email: snapshot.email || '',
      displayName: snapshot.displayName || snapshot.profile?.name || 'Member',
      provider: snapshot.provider || 'sbf-account',
      cloudBackupConsent: Boolean(snapshot.cloudBackupConsent),
      activeChatId: snapshot.activeChatId || 'SBF Global Team',
      totalChats: Array.isArray(snapshot.chats) ? snapshot.chats.length : 0,
      totalMessages,
      totalCalls: Array.isArray(snapshot.callHistory) ? snapshot.callHistory.length : 0,
      totalStatuses: Array.isArray(snapshot.myStatuses) ? snapshot.myStatuses.length : 0,
      blockedCount: Array.isArray(snapshot.blockedUsers) ? snapshot.blockedUsers.length : 0,
      recentActions: Array.isArray(snapshot.recentActions) ? snapshot.recentActions.slice(0, 30) : [],
      lastBackupAt: snapshot.lastBackupAt || snapshot.updatedAt || new Date().toISOString(),
    };
    localStorage.setItem(ADMIN_REGISTRY_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function readLocalAdminAccountRegistry() {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(ADMIN_REGISTRY_KEY);
    const map = raw ? JSON.parse(raw) : {};
    return Object.values(map).sort((a, b) =>
      String(b.lastBackupAt || '').localeCompare(String(a.lastBackupAt || ''))
    );
  } catch {
    return [];
  }
}

export async function syncCloudBackup({ uid, snapshot, isDemo = false }) {
  if (!uid || !snapshot?.cloudBackupConsent) {
    return { ok: false, skipped: true };
  }
  const backedUpAt = new Date().toISOString();
  const payload = {
    ...snapshot,
    uid,
    profile: sanitizeProfile(snapshot.profile),
    lastBackupAt: backedUpAt,
    updatedAt: backedUpAt,
  };

  saveDeviceSessionState(uid, payload);

  // 1. Firestore cloud backup when Firebase Auth is active
  if (!isDemo && auth?.currentUser?.uid === uid) {
    try {
      await setDoc(doc(db, 'users', uid, 'backups', 'latest'), payload, { merge: true });
    } catch {
      // fall through to BFF backup API
    }
  }

  // 2. Server-side BFF cloud backup API (works for SBF Account & production web)
  if (!isLocalStaticPreview()) {
    try {
      await fetch('/api/user/backup', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } catch {
      // ignore offline errors; local device snapshot is already saved
    }
  }

  return { ok: true, backedUpAt };
}

export async function restoreCloudBackup({ uid, isDemo = false }) {
  if (!uid) return null;
  let cloudSnap = null;

  // 1. Try server-side BFF backup API first (works for SBF Account users)
  if (!isLocalStaticPreview()) {
    try {
      const res = await fetch('/api/user/backup', {
        method: 'GET',
        credentials: 'include',
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.found && data?.backup) cloudSnap = data.backup;
      }
    } catch {
      // ignore
    }
  }

  // 2. Try Firestore backup when signed in via Firebase
  if (!cloudSnap && !isDemo && auth?.currentUser?.uid === uid) {
    try {
      const snap = await getDoc(doc(db, 'users', uid, 'backups', 'latest'));
      if (snap.exists()) cloudSnap = snap.data();
    } catch {
      // ignore
    }
  }

  const localSnap = loadDeviceSessionState(uid);
  if (cloudSnap && localSnap) {
    const cloudTime = Date.parse(cloudSnap.updatedAt || cloudSnap.lastBackupAt || 0);
    const localTime = Date.parse(localSnap.updatedAt || localSnap.lastBackupAt || 0);
    return cloudTime >= localTime ? cloudSnap : localSnap;
  }
  return cloudSnap || localSnap;
}
