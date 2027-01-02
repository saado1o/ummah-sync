import type { IncomingMessage, ServerResponse } from 'node:http';
import { readSessionFromRequest, getSbfOidcConfig } from '../../src/lib/auth/sbfOidc.js';
import {
  saveUserBackup,
  getUserBackup,
  deleteUserBackup,
  type UserBackupSnapshot,
} from '../../src/lib/security/accountStore.js';
import {
  applySecurityHeaders,
  enforceRateLimit,
  readJsonBody,
  sendJson,
  handleRouteError,
} from '../_lib/security.js';

function resolveOwnerIdentity(req: IncomingMessage): { uid: string; email: string; displayName: string; provider: string } | null {
  const sbfSession = readSessionFromRequest(req, getSbfOidcConfig());
  if (sbfSession) {
    return {
      uid: sbfSession.uid,
      email: sbfSession.email,
      displayName: sbfSession.displayName,
      provider: 'sbf-account',
    };
  }
  const allowDevHeader = process.env.NODE_ENV !== 'production' || process.env.ALLOW_E2E_ADMIN_HEADER === 'true';
  const devUid = String(req.headers['x-ummah-uid'] || '').trim();
  const devEmail = String(req.headers['x-ummah-email'] || '').trim().toLowerCase();
  if (allowDevHeader && devUid) {
    return {
      uid: devUid.slice(0, 128),
      email: devEmail.slice(0, 200),
      displayName: devEmail.split('@')[0] || 'Member',
      provider: 'local-session',
    };
  }
  return null;
}

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse): Promise<void> {
  applySecurityHeaders(res);
  if (!enforceRateLimit(req, res, 'user-backup', 60)) return;

  try {
    const owner = resolveOwnerIdentity(req);
    if (!owner) {
      sendJson(res, 401, { error: 'Authentication required to access account backup' });
      return;
    }

    if (req.method === 'GET') {
      const backup = getUserBackup(owner.uid);
      sendJson(res, 200, { found: Boolean(backup), backup });
      return;
    }

    if (req.method === 'POST') {
      const body = await readJsonBody(req, 262_144);
      const consent = body.cloudBackupConsent === true;
      const snapshot: UserBackupSnapshot = {
        uid: owner.uid,
        email: owner.email || String(body.email || '').slice(0, 200),
        displayName: String(body.displayName || owner.displayName || 'Member').slice(0, 120),
        provider: String(body.provider || owner.provider).slice(0, 40),
        cloudBackupConsent: consent,
        activeChatId: String(body.activeChatId || 'SBF Global Team').slice(0, 200),
        sidebarTab: String(body.sidebarTab || 'chats').slice(0, 32),
        folderFilter: String(body.folderFilter || 'all').slice(0, 32),
        draftByRoom: consent && body.draftByRoom && typeof body.draftByRoom === 'object' ? (body.draftByRoom as Record<string, string>) : {},
        chats: consent && Array.isArray(body.chats) ? body.chats.slice(0, 200) : [],
        messagesByRoom: consent && body.messagesByRoom && typeof body.messagesByRoom === 'object' ? (body.messagesByRoom as Record<string, unknown[]>) : {},
        starredIds: consent && body.starredIds && typeof body.starredIds === 'object' ? (body.starredIds as Record<string, boolean>) : {},
        pinnedMsgId: consent && typeof body.pinnedMsgId === 'string' ? body.pinnedMsgId : null,
        disappearingSecs: Number(body.disappearingSecs || 0),
        myStatuses: consent && Array.isArray(body.myStatuses) ? body.myStatuses.slice(0, 50) : [],
        callHistory: consent && Array.isArray(body.callHistory) ? body.callHistory.slice(0, 100) : [],
        blockedUsers: consent && Array.isArray(body.blockedUsers) ? (body.blockedUsers as string[]).slice(0, 500) : [],
        profile: consent && body.profile && typeof body.profile === 'object' ? (body.profile as Record<string, unknown>) : {},
        recentActions: Array.isArray(body.recentActions)
          ? (body.recentActions as Array<{ action: string; detail: string; timestamp: string }>).slice(0, 50)
          : [],
        updatedAt: new Date().toISOString(),
      };
      const saved = saveUserBackup(snapshot);
      sendJson(res, 200, { saved: true, backedUpAt: saved.updatedAt, cloudBackupConsent: saved.cloudBackupConsent });
      return;
    }

    if (req.method === 'DELETE') {
      deleteUserBackup(owner.uid);
      sendJson(res, 200, { deleted: true });
      return;
    }

    res.setHeader('Allow', 'GET, POST, DELETE');
    sendJson(res, 405, { error: 'Method Not Allowed' });
  } catch (err) {
    handleRouteError(res, 'User backup', err);
  }
}
