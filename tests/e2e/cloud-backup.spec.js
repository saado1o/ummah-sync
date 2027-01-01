import { test, expect } from '@playwright/test';
import zlib from 'node:zlib';

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=',
  'base64'
);

function decodeSnapshot(base64, encoding) {
  const bytes = Buffer.from(base64, 'base64');
  const raw = encoding === 'gzip+base64' ? zlib.gunzipSync(bytes) : bytes;
  return JSON.parse(raw.toString('utf8'));
}

test.describe('Cloud Backup to git-pub.space via SBF Account', () => {
  test('Requires explicit consent, backs up chat + media, lists, restores, and deletes backups', async ({ page }) => {
    const state = {
      settings: {
        enabled: false,
        includesMedia: true,
        backupSchedule: 'manual',
        consentGranted: false,
        consentVersion: '2027-01',
        consentGrantedAt: null,
        lastBackupAt: null,
      },
      backups: [],
      snapshots: new Map(),
      mediaFiles: new Map(), // backupId -> Map(key -> {meta, bytes})
      mediaChunks: new Map(), // `${backupId}:${key}` -> {totalChunks, parts: Map}
      lastInitBody: null,
    };
    let backupCounter = 0;

    // SBF sessions are cookie-authenticated (not Firebase-authenticated); keep
    // Firestore snapshots from racing local chat state in this backup test.
    await page.route('**/firestore.googleapis.com/**', (route) => route.abort());
    await page.route('**/api/auth/session', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          authenticated: true,
          user: {
            uid: 'sbf_backup_user_1',
            sub: 'sbf_backup_user_1',
            email: 'backup.tester@git-pub.space',
            displayName: 'Backup Tester',
            photoURL: '',
            emailVerified: true,
            provider: 'sbf-account',
          },
        }),
      });
    });

    await page.route('**/api/backup**', async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      const path = url.pathname;
      const method = req.method();
      const json = (body, status = 200) =>
        route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

      if (path === '/api/backup/settings' && method === 'GET') {
        return json({ settings: state.settings });
      }
      if (path === '/api/backup/settings' && method === 'PUT') {
        const body = req.postDataJSON();
        if (body.enabled && !body.consent && !state.settings.consentGranted) {
          return json({ error: 'Consent required' }, 403);
        }
        state.settings = {
          ...state.settings,
          enabled: Boolean(body.enabled),
          includesMedia: body.includesMedia !== false,
          backupSchedule: body.backupSchedule || 'manual',
          consentGranted: state.settings.consentGranted || Boolean(body.consent),
          consentGrantedAt: state.settings.consentGrantedAt || (body.consent ? new Date().toISOString() : null),
        };
        return json({ settings: state.settings });
      }
      if (path === '/api/backup' && method === 'GET') {
        return json({
          backups: state.backups.filter((b) => b.status === 'completed'),
          settings: state.settings,
        });
      }
      if (path === '/api/backup' && method === 'POST') {
        const body = req.postDataJSON();
        state.lastInitBody = body;
        backupCounter += 1;
        const id = `bkp_test_${backupCounter}`;
        const manifest = Array.isArray(body.mediaManifest) ? body.mediaManifest : [];
        const backup = {
          id,
          schemaVersion: body.schemaVersion || 1,
          deviceName: body.deviceName,
          platform: body.platform,
          includesMedia: body.includesMedia !== false,
          chatsCount: body.chatsCount || 0,
          messagesCount: body.messagesCount || 0,
          mediaCount: 0,
          mediaBytes: 0,
          snapshotBytes: Math.floor((body.snapshot || '').length * 0.75),
          totalBytes: 0,
          status: 'in_progress',
          createdAt: new Date().toISOString(),
          completedAt: null,
        };
        state.snapshots.set(id, { snapshot: body.snapshot, snapshotEncoding: body.snapshotEncoding, manifest });
        state.mediaFiles.set(id, new Map());
        state.backups.unshift(backup);
        return json({ backup }, 201);
      }
      if (path === '/api/backup/media' && method === 'POST') {
        const body = req.postDataJSON();
        const key = `${body.id}:${body.key}`;
        if (!state.mediaChunks.has(key)) {
          state.mediaChunks.set(key, { totalChunks: body.totalChunks, parts: new Map() });
        }
        const slot = state.mediaChunks.get(key);
        slot.parts.set(body.chunkIndex, Buffer.from(body.contentBase64, 'base64'));
        if (slot.parts.size >= slot.totalChunks) {
          const buffers = [];
          for (let i = 0; i < slot.totalChunks; i += 1) buffers.push(slot.parts.get(i));
          const merged = Buffer.concat(buffers);
          const snap = state.snapshots.get(body.id);
          const manifestItem = snap.manifest.find((m) => m.key === body.key) || {};
          state.mediaFiles.get(body.id).set(body.key, {
            meta: {
              key: body.key,
              fileName: manifestItem.fileName || 'attachment',
              mimeType: manifestItem.mimeType || 'application/octet-stream',
              sizeBytes: merged.length,
            },
            bytes: merged,
          });
          return json({ done: true, media: { key: body.key, sizeBytes: merged.length } });
        }
        return json({ done: false, receivedChunks: slot.parts.size, totalChunks: body.totalChunks });
      }
      if (path === '/api/backup/media' && method === 'GET') {
        const id = url.searchParams.get('id');
        const key = url.searchParams.get('key');
        const offset = Number(url.searchParams.get('offset') || 0);
        const chunkSize = Number(url.searchParams.get('chunkSize') || 1_000_000);
        const item = state.mediaFiles.get(id)?.get(key);
        if (!item) return json({ error: 'Media not found' }, 404);
        const end = Math.min(item.bytes.length, offset + chunkSize);
        return json({
          key,
          fileName: item.meta.fileName,
          mimeType: item.meta.mimeType,
          totalSize: item.bytes.length,
          offset,
          nextOffset: end,
          done: end >= item.bytes.length,
          contentBase64: item.bytes.subarray(offset, end).toString('base64'),
        });
      }
      if (path === '/api/backup/complete' && method === 'POST') {
        const body = req.postDataJSON();
        const backup = state.backups.find((b) => b.id === body.id);
        if (!backup) return json({ error: 'Backup not found' }, 404);
        const mediaMap = state.mediaFiles.get(body.id) || new Map();
        backup.mediaCount = mediaMap.size;
        backup.mediaBytes = [...mediaMap.values()].reduce((sum, m) => sum + m.bytes.length, 0);
        backup.totalBytes = backup.snapshotBytes + backup.mediaBytes;
        backup.status = 'completed';
        backup.completedAt = new Date().toISOString();
        state.settings.lastBackupAt = backup.completedAt;
        return json({ backup });
      }
      if (path === '/api/backup/restore' && method === 'GET') {
        const id = url.searchParams.get('id');
        const backup = state.backups.find((b) => b.id === id && b.status === 'completed');
        const snap = state.snapshots.get(id);
        if (!backup || !snap) return json({ error: 'Backup not found' }, 404);
        return json({
          backup,
          snapshotBase64: snap.snapshot,
          snapshotEncoding: snap.snapshotEncoding,
          media: [...(state.mediaFiles.get(id) || new Map()).values()].map((m) => m.meta),
        });
      }
      if (path === '/api/backup' && method === 'DELETE') {
        const id = url.searchParams.get('id');
        if (id) {
          state.backups = state.backups.filter((b) => b.id !== id);
          state.snapshots.delete(id);
          state.mediaFiles.delete(id);
        } else {
          state.backups = [];
          state.snapshots.clear();
          state.mediaFiles.clear();
          state.settings.lastBackupAt = null;
        }
        state.settings.lastBackupAt = state.backups.length ? state.settings.lastBackupAt : null;
        return json({ deleted: true });
      }
      return json({ error: `Unhandled mock route ${method} ${path}` }, 404);
    });

    await page.goto('/app');
    await expect(page.getByTestId('chat-list')).toBeVisible();
    const permissionsClose = page.getByRole('button', { name: 'Close permissions setup' });
    if (await permissionsClose.count()) {
      await permissionsClose.first().click();
      await expect(page.getByTestId('permissions-wizard-overlay')).toHaveCount(0);
    }

    // Open the global chat (required on mobile two-pane layout).
    const globalChat = page.getByTestId('chat-item-SBF Global Team');
    if (await globalChat.isVisible().catch(() => false)) {
      await globalChat.click();
    }
    await expect(page.getByTestId('message-composer')).toBeVisible();

    // Compose a text message and a small PNG attachment so both snapshot + media flows are exercised.
    await page.getByTestId('message-composer').fill('My backup test message');
    await page.getByTestId('send-message-btn').click();
    await expect(page.locator('.message-bubble').last()).toContainText('My backup test message');

    await page.setInputFiles('[data-testid="file-upload-input"]', {
      name: 'backup-photo.png',
      mimeType: 'image/png',
      buffer: PNG_1X1,
    });
    await expect(page.getByTestId('attachment-preview')).toBeVisible();
    await page.getByTestId('send-message-btn').click();
    await expect(page.getByTestId('attachment-preview')).toHaveCount(0);
    await expect(page.getByTestId('chat-image-attachment').last()).toBeVisible();

    const openSettings = async () => {
      const back = page.getByRole('button', { name: 'Back to chats' });
      if (await back.isVisible().catch(() => false)) await back.click();
      await page.locator('button[title="Settings"]:visible').first().click();
      await page.getByTestId('settings-tab-backup').click();
    };

    // Open Settings → Cloud Backup.
    await openSettings();
    await expect(page.getByTestId('cloud-backup-section')).toBeVisible();
    const enableBtn = page.getByTestId('enable-backup-btn');
    await expect(enableBtn).toBeDisabled();
    await page.getByTestId('backup-consent-checkbox').check();
    await expect(enableBtn).toBeEnabled();
    await enableBtn.click();
    await expect(page.getByTestId('backup-now-btn')).toBeVisible();
    await expect(page.getByTestId('backup-message')).toContainText(/Cloud backup is on/i);

    // Back up now: encrypted snapshot + chunked media upload to mocked git-pub API.
    await page.getByTestId('backup-now-btn').click();
    await expect(page.getByTestId('backup-message')).toContainText(/Backup complete/i, { timeout: 20000 });
    await expect(page.getByTestId('backup-history-list')).toBeVisible();
    expect(state.backups.length).toBe(1);
    const backup = state.backups[0];
    expect(backup.mediaCount).toBe(1);
    expect(backup.status).toBe('completed');
    const decoded = decodeSnapshot(state.snapshots.get(backup.id).snapshot, state.snapshots.get(backup.id).snapshotEncoding);
    expect(decoded.account.email).toBe('backup.tester@git-pub.space');
    expect(JSON.stringify(decoded.messagesByRoom)).toContain('My backup test message');
    const storedMedia = [...state.mediaFiles.get(backup.id).values()][0];
    expect(storedMedia.meta.fileName).toBe('backup-photo.png');
    expect(storedMedia.bytes.equals(PNG_1X1)).toBe(true);

    // Restore from the backup and verify chat + attachment come back.
    await page.getByTestId('restore-latest-backup-btn').click();
    await expect(page.getByTestId('backup-message')).toContainText(/Restored .* message/i, { timeout: 20000 });
    await expect(page.getByTestId('backup-message')).toContainText(/1\/1 media/i);
    // Close Settings modal using its header X.
    await page.locator('.modal-header svg').last().click();
    await expect(page.getByTestId('cloud-backup-section')).toHaveCount(0);

    // Delete the backup with confirmation.
    await openSettings();
    await expect(page.getByTestId('cloud-backup-section')).toBeVisible();
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByTestId(`delete-backup-${backup.id}`).click();
    await expect(page.getByTestId('backup-message')).toContainText(/Backup deleted/i);
    expect(state.backups.length).toBe(0);
  });

  test('Shows a clear reconnect action when the SBF session expires during backup', async ({ page }) => {
    await page.route('**/firestore.googleapis.com/**', (route) => route.abort());
    await page.route('**/api/auth/session', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          authenticated: true,
          user: {
            uid: 'sbf_expired_user',
            sub: 'sbf_expired_user',
            email: 'expired.tester@git-pub.space',
            displayName: 'Expired Tester',
            photoURL: '',
            emailVerified: true,
            provider: 'sbf-account',
          },
        }),
      });
    });
    await page.route('**/api/backup**', async (route) => {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Your SBF Account session expired. Please sign in with SBF again.' }),
      });
    });

    await page.goto('/app');
    await expect(page.getByTestId('chat-list')).toBeVisible();
    const permissionsClose = page.getByRole('button', { name: 'Close permissions setup' });
    if (await permissionsClose.count()) await permissionsClose.first().click();
    await page.locator('button[title="Settings"]:visible').first().click();
    await page.getByTestId('settings-tab-backup').click();
    await expect(page.getByTestId('cloud-backup-section')).toBeVisible();
    await expect(page.getByTestId('backup-error')).toContainText(/session expired/i);
    const reconnect = page.getByTestId('backup-reconnect-sbf');
    await expect(reconnect).toBeVisible();
    await expect(reconnect).toHaveAttribute('href', '/api/auth/login?mode=signin&next=%2Fapp');
  });
});
