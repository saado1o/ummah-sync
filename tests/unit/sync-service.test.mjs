import test from 'node:test';
import assert from 'node:assert/strict';

class MemoryStorage {
  constructor() { this.map = new Map(); }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) { this.map.set(k, String(v)); }
  removeItem(k) { this.map.delete(k); }
  clear() { this.map.clear(); }
}
globalThis.localStorage = new MemoryStorage();

const {
  buildPersistedState,
  loadLocalState,
  saveLocalState,
  loadLocalMessages,
  saveLocalMessages,
  mergeMessagesByRoom,
  mergeRemoteMessagesForRefresh,
  shouldSyncOwnMessage,
  computeParticipants,
  isSbfSyncUser,
} = await import('../../src/services/sync.js');

test('account state persists locally and strips sensitive PIN fields', () => {
  localStorage.clear();
  const user = { uid: 'u-demo-1', email: 'one@example.com' };
  const state = buildPersistedState({
    profile: { name: 'Test User', theme: 'dark', twoFaPin: '1234', appLockPin: '9999' },
    chats: [{ id: 'Group: Study', name: 'Group: Study', type: 'group' }],
    starredIds: { m1: true },
    callHistory: [{ id: 'c1' }],
    blockedUsers: ['bad-user'],
    myStatuses: [{ id: 's1', content: 'Salam' }],
    clearedRooms: { global: 123456 },
  });
  assert.equal(state.profile.twoFaPin, undefined);
  assert.equal(state.profile.appLockPin, undefined);
  saveLocalState(user, state);
  const loaded = loadLocalState(user);
  assert.equal(loaded.profile.name, 'Test User');
  assert.equal(loaded.profile.theme, 'dark');
  assert.deepEqual(loaded.chats, state.chats);
  assert.deepEqual(loaded.clearedRooms, { global: 123456 });
});

test('demo messages are shared for public rooms but private/AI stay owner-only', () => {
  localStorage.clear();
  const alice = { uid: 'demo-a', email: 'alice@example.com' };
  const bob = { uid: 'demo-b', email: 'bob@example.com' };
  saveLocalMessages(alice, {
    global: [{ id: 'g1', text: 'Salam all', senderId: 'demo-a', timestamp: 100 }],
    'Pak-LLM AI': [{ id: 'ai1', text: 'AI answer', senderId: 'pak-llm-ai', isAi: true, timestamp: 101 }],
    'secret-chat': [{ id: 'sec1', text: 'Secret', senderId: 'demo-a', timestamp: 102 }],
    'alice@example.com_bob@example.com': [
      { id: 'd1', text: 'Hi Bob', senderId: 'demo-a', timestamp: 103, participants: ['alice@example.com', 'bob@example.com'] },
    ],
  }, { isDemo: true });

  const bobMessages = loadLocalMessages(bob, { isDemo: true });
  assert.ok(bobMessages.global.some((m) => m.id === 'g1'));
  assert.ok(bobMessages['alice@example.com_bob@example.com'].some((m) => m.id === 'd1'));
  assert.equal(bobMessages['Pak-LLM AI'], undefined);
  assert.equal(bobMessages['secret-chat'], undefined);

  const aliceMessages = loadLocalMessages(alice, { isDemo: true });
  assert.ok(aliceMessages['Pak-LLM AI'].some((m) => m.id === 'ai1'));
  assert.ok(aliceMessages['secret-chat'].some((m) => m.id === 'sec1'));
});

test('message merge deduplicates by id and sorts chronologically', () => {
  const merged = mergeMessagesByRoom(
    { global: [{ id: 'm1', text: 'Old', timestamp: 200 }, { id: 'm2', text: 'Two', timestamp: 100 }] },
    { global: [{ id: 'm1', text: 'Edited', edited: true, timestamp: 200 }, { id: 'm3', text: 'Three', timestamp: 300 }] }
  );
  assert.deepEqual(merged.global.map((m) => m.id), ['m2', 'm1', 'm3']);
  assert.equal(merged.global[1].text, 'Edited');
  assert.equal(merged.global[1].edited, true);
});

test('live refresh merge keeps newer local own replies and adds messages from other users', () => {
  const alice = { uid: 'alice', email: 'alice@example.com' };
  const base = {
    global: [
      { id: 'own-1', senderId: 'alice', text: 'Local final reply', timestamp: 200 },
      { id: 'other-1', senderId: 'bob', text: 'Old peer text', timestamp: 100 },
    ],
  };
  const incoming = {
    global: [
      { id: 'own-1', senderId: 'alice', text: 'Stale server thinking...', timestamp: 200 },
      { id: 'other-1', senderId: 'bob', text: 'Updated peer text', timestamp: 100 },
      { id: 'other-2', senderId: 'bob', text: 'New peer reply', timestamp: 300 },
    ],
  };
  const merged = mergeRemoteMessagesForRefresh(base, incoming, alice);
  assert.equal(merged.global.find((m) => m.id === 'own-1').text, 'Local final reply');
  assert.equal(merged.global.find((m) => m.id === 'other-1').text, 'Updated peer text');
  assert.ok(merged.global.some((m) => m.id === 'other-2'));
  assert.deepEqual(merged.global.map((m) => m.id), ['other-1', 'own-1', 'other-2']);
});

test('SBF sync ownership and participant helpers are scoped correctly', () => {
  const sbf = { uid: 'sbf_u_1', sub: 'sbf_u_1', email: 'member@git-pub.space', provider: 'sbf-account' };
  assert.equal(isSbfSyncUser(sbf), true);
  assert.equal(isSbfSyncUser({ uid: 'fb1', provider: 'firebase' }), false);
  assert.equal(shouldSyncOwnMessage({ id: 'local-1', senderId: 'sbf_u_1' }, sbf), true);
  assert.equal(shouldSyncOwnMessage({ id: 'pak-llm-1', isAi: true, senderId: 'pak-llm-ai' }, sbf), true);
  assert.equal(shouldSyncOwnMessage({ id: 'welcome-global', senderId: 'system-welcome' }, sbf), false);
  assert.equal(shouldSyncOwnMessage({ id: 'other-1', senderId: 'someone-else' }, sbf), false);

  const partners = computeParticipants('alice@example.com_bob@example.com', sbf, { senderEmail: 'Alice' });
  assert.ok(partners.includes('member@git-pub.space'));
  assert.ok(partners.includes('alice@example.com'));
  assert.ok(partners.includes('bob@example.com'));
});
