import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bytesToBase64,
  base64ToBytes,
  dataUrlToBytes,
  bytesToDataUrl,
  encodeBackupSnapshot,
  decodeBackupSnapshot,
  buildCloudBackupPayload,
  applyRestoredMediaToSnapshot,
  isSbfBackupUser,
  serializeBackupRequest,
} from '../../src/services/backup.js';

test('backup service base64/data-url and gzip snapshot helpers round-trip', async () => {
  const bytes = new Uint8Array([0, 1, 2, 250, 251, 252, 13, 10]);
  const b64 = bytesToBase64(bytes);
  assert.deepEqual(Array.from(base64ToBytes(b64)), Array.from(bytes));
  const dataUrl = bytesToDataUrl(bytes, 'application/octet-stream');
  const parsed = dataUrlToBytes(dataUrl);
  assert.equal(parsed.mimeType, 'application/octet-stream');
  assert.deepEqual(Array.from(parsed.bytes), Array.from(bytes));

  const snapshot = { format: 'ummah-sync-backup', messages: Array.from({ length: 20 }, (_, i) => ({ id: i, text: 'salam' })) };
  const encoded = await encodeBackupSnapshot(snapshot);
  assert.ok(['gzip+base64', 'base64'].includes(encoded.snapshotEncoding));
  const decoded = await decodeBackupSnapshot(encoded.snapshot, encoded.snapshotEncoding);
  assert.deepEqual(decoded, snapshot);
});

test('backup payload extracts media refs, statistics, and restores media onto messages', async () => {
  const audioBytes = new Uint8Array([82, 73, 70, 70, 1, 2, 3, 4]);
  const audioDataUrl = bytesToDataUrl(audioBytes, 'audio/webm');
  const messagesByRoom = {
    global: [
      { id: 'm1', text: 'Voice note', audioBase64: audioDataUrl, senderId: 'u1' },
      { id: 'm2', text: 'Plain message', senderId: 'u1' },
    ],
  };
  const payload = await buildCloudBackupPayload({
    user: { uid: 'u1', sub: 'sbf_u1', email: 'member@git-pub.space', displayName: 'Member' },
    profile: { name: 'Member', twoFaPin: 'should-not-leak', appLockPin: 'secret' },
    chats: [{ id: 'global', name: 'SBF Global Team' }],
    messagesByRoom,
    includeMedia: true,
  });
  assert.equal(payload.stats.messagesCount, 2);
  assert.equal(payload.stats.chatsCount, 1);
  assert.equal(payload.stats.mediaCount, 1);
  assert.equal(payload.mediaFiles.length, 1);
  assert.equal(payload.snapshot.profile.twoFaPin, undefined);
  assert.equal(payload.snapshot.profile.appLockPin, undefined);
  const sanitizedMsg = payload.snapshot.messagesByRoom.global[0];
  assert.equal(sanitizedMsg.audioBase64, undefined);
  assert.ok(sanitizedMsg.backupMediaKey);
  assert.equal(sanitizedMsg.backupMediaKind, 'audio');

  const mediaMap = new Map([
    [sanitizedMsg.backupMediaKey, { key: sanitizedMsg.backupMediaKey, mimeType: 'audio/webm', dataUrl: audioDataUrl, fileName: 'Voice Note' }],
  ]);
  const restored = applyRestoredMediaToSnapshot(payload.snapshot, mediaMap);
  assert.equal(restored.restoredMediaCount, 1);
  assert.equal(restored.snapshot.messagesByRoom.global[0].audioBase64, audioDataUrl);
  assert.equal(restored.snapshot.messagesByRoom.global[0].backupMediaKey, undefined);
});

test('isSbfBackupUser recognizes SBF sessions and rejects anonymous or Firebase users', () => {
  assert.equal(isSbfBackupUser(null), false);
  assert.equal(isSbfBackupUser({ provider: 'firebase' }), false);
  assert.equal(isSbfBackupUser({ provider: 'sbf-account', sub: 'sbf_u_1' }), true);
});

test('backup requests are serialized per tab so SBF refresh-token rotation never races', async () => {
  const order = [];
  const first = serializeBackupRequest(async () => {
    order.push('start-1');
    await new Promise((resolve) => setTimeout(resolve, 25));
    order.push('end-1');
    return 1;
  });
  const second = serializeBackupRequest(async () => {
    order.push('start-2');
    return 2;
  });
  const third = serializeBackupRequest(async () => {
    order.push('start-3');
    return 3;
  });
  assert.deepEqual(await Promise.all([first, second, third]), [1, 2, 3]);
  assert.deepEqual(order, ['start-1', 'end-1', 'start-2', 'start-3']);
});
