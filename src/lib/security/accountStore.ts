/**
 * Ummah Sync — Per-User Cloud Backup & Admin Analytical/Safety Account Store
 *
 * Isolation guarantee:
 *  - Regular users may ONLY read/write their own `uid` backup snapshot.
 *  - Allowlisted admins (`saad@git-pub.space`, `saadfarrukh191@gmail.com`) may
 *    read account activity summaries for analytical and safety auditing.
 */

export interface UserBackupSnapshot {
  uid: string;
  email: string;
  displayName: string;
  provider: string;
  cloudBackupConsent: boolean;
  activeChatId: string;
  sidebarTab: string;
  folderFilter: string;
  draftByRoom: Record<string, string>;
  chats: unknown[];
  messagesByRoom: Record<string, unknown[]>;
  starredIds: Record<string, boolean>;
  pinnedMsgId: string | null;
  disappearingSecs: number;
  myStatuses: unknown[];
  callHistory: unknown[];
  blockedUsers: string[];
  profile: Record<string, unknown>;
  recentActions: Array<{ action: string; detail: string; timestamp: string }>;
  updatedAt: string;
}

export interface AdminAccountActivitySummary {
  uid: string;
  email: string;
  displayName: string;
  provider: string;
  cloudBackupConsent: boolean;
  activeChatId: string;
  totalChats: number;
  totalMessages: number;
  totalCalls: number;
  totalStatuses: number;
  blockedCount: number;
  recentActions: Array<{ action: string; detail: string; timestamp: string }>;
  lastBackupAt: string;
}

const g = globalThis as unknown as {
  __ummahBackupStore?: Map<string, UserBackupSnapshot>;
};
const backupStore: Map<string, UserBackupSnapshot> = g.__ummahBackupStore || new Map();
g.__ummahBackupStore = backupStore;

export function saveUserBackup(snapshot: UserBackupSnapshot): UserBackupSnapshot {
  const cleanProfile = { ...(snapshot.profile || {}) };
  delete cleanProfile.twoFaPin;
  delete cleanProfile.pin;

  const stored: UserBackupSnapshot = {
    ...snapshot,
    profile: cleanProfile,
    recentActions: Array.isArray(snapshot.recentActions) ? snapshot.recentActions.slice(0, 50) : [],
    updatedAt: snapshot.updatedAt || new Date().toISOString(),
  };

  if (backupStore.size > 500 && !backupStore.has(stored.uid)) {
    const oldest = backupStore.keys().next().value;
    if (oldest) backupStore.delete(oldest);
  }
  backupStore.set(stored.uid, stored);
  return stored;
}

export function getUserBackup(uid: string): UserBackupSnapshot | null {
  return backupStore.get(uid) || null;
}

export function deleteUserBackup(uid: string): boolean {
  return backupStore.delete(uid);
}

export function listAdminAccountSummaries(): AdminAccountActivitySummary[] {
  const rows: AdminAccountActivitySummary[] = [];
  for (const snap of backupStore.values()) {
    const rooms = snap.messagesByRoom || {};
    const totalMessages = Object.values(rooms).reduce(
      (sum, list) => sum + (Array.isArray(list) ? list.length : 0),
      0
    );
    rows.push({
      uid: snap.uid,
      email: snap.email,
      displayName: snap.displayName,
      provider: snap.provider,
      cloudBackupConsent: snap.cloudBackupConsent,
      activeChatId: snap.activeChatId,
      totalChats: Array.isArray(snap.chats) ? snap.chats.length : 0,
      totalMessages,
      totalCalls: Array.isArray(snap.callHistory) ? snap.callHistory.length : 0,
      totalStatuses: Array.isArray(snap.myStatuses) ? snap.myStatuses.length : 0,
      blockedCount: Array.isArray(snap.blockedUsers) ? snap.blockedUsers.length : 0,
      recentActions: snap.recentActions || [],
      lastBackupAt: snap.updatedAt,
    });
  }
  return rows.sort((a, b) => (b.lastBackupAt || '').localeCompare(a.lastBackupAt || ''));
}
