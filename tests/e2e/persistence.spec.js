import { test, expect } from '@playwright/test';

const closePermissionsIfOpen = async (page) => {
  const close = page.getByRole('button', { name: 'Close permissions setup' });
  if (await close.count()) {
    await close.first().click();
    await expect(page.getByTestId('permissions-wizard-overlay')).toHaveCount(0);
  }
};

const backToChats = async (page) => {
  const back = page.getByRole('button', { name: 'Back to chats' });
  if (await back.isVisible().catch(() => false)) {
    await back.click();
  }
};

const openGlobalChat = async (page) => {
  await backToChats(page);
  const globalChat = page.getByTestId('chat-item-SBF Global Team');
  if (await globalChat.isVisible().catch(() => false)) {
    await globalChat.click();
  }
};

const openSettings = async (page) => {
  await backToChats(page);
  await page.locator('button[title="Settings"]:visible').first().click();
};

const startNewChat = async (page) => {
  await backToChats(page);
  await page.locator('[data-testid="new-chat-btn"]:visible').first().click();
};

const openChat = async (page, chatId) => {
  await backToChats(page);
  const item = page.getByTestId(`chat-item-${chatId}`);
  if (await item.isVisible().catch(() => false)) await item.click();
};

async function setupSbfMocks(page, { user, serverStateRef, serverMessagesRef }) {
  await page.route('**/firestore.googleapis.com/**', (route) => route.abort());
  await page.route('**/firebasestorage.googleapis.com/**', (route) => route.abort());
  await page.route('**/api/auth/session', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ authenticated: true, user }),
    });
  });
  await page.route('**/api/backup**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.pathname === '/api/backup/settings' && req.method() === 'GET') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          settings: { enabled: false, includesMedia: true, backupSchedule: 'manual', consentGranted: false },
        }),
      });
    }
    if (url.pathname === '/api/backup' && req.method() === 'GET') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ backups: [], settings: { enabled: false } }),
      });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
  await page.route('**/api/sync/state', async (route) => {
    const req = route.request();
    const method = req.method();
    if (method === 'GET') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ state: serverStateRef.current }),
      });
    }
    if (method === 'PUT' || method === 'POST') {
      const body = req.postDataJSON();
      if (body?.state && typeof body.state === 'object') {
        serverStateRef.current = body.state;
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ saved: true, updatedAt: new Date().toISOString() }),
      });
    }
    return route.fulfill({ status: 405, body: '{}' });
  });
  await page.route('**/api/sync/messages**', async (route) => {
    const req = route.request();
    const method = req.method();
    const url = new URL(req.url());
    if (method === 'GET') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ messages: Array.from(serverMessagesRef.current.values()) }),
      });
    }
    if (method === 'PUT' || method === 'POST') {
      const body = req.postDataJSON();
      if (body?.clientId && body?.message) {
        serverMessagesRef.current.set(body.clientId, {
          id: body.clientId,
          roomId: body.roomId,
          ...body.message,
          senderId: body.senderId,
          senderEmail: body.senderEmail || body.message.senderEmail,
          timestamp: body.timestamp || Date.now(),
        });
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ saved: true, id: body?.clientId }),
      });
    }
    if (method === 'DELETE') {
      const id = url.searchParams.get('id');
      if (id) serverMessagesRef.current.delete(id);
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ deleted: true }),
      });
    }
    return route.fulfill({ status: 405, body: '{}' });
  });
}

test.describe('Account & chat history persistence', () => {
  test('Demo session retains profile, privacy, chats and messages after reload', async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto('/app?demo=1');
    await page.getByTestId('e2e-demo-login').click();
    await expect(page.getByTestId('chat-list')).toBeVisible();

    // Profile + privacy changes.
    await openSettings(page);
    await page.getByPlaceholder('Display Name').fill('Demo Persistent Name');
    await page.getByTestId('theme-option-dark').click();
    await page.getByTestId('settings-tab-privacy').click();
    await page.getByLabel('Last Seen Privacy').selectOption('contacts');
    await page.getByTestId('telemetry-consent-toggle').uncheck();
    await page.getByRole('button', { name: /Save Settings/i }).click();

    // Global chat message.
    await openGlobalChat(page);
    await page.getByTestId('message-composer').fill('Demo persistent message');
    await page.getByTestId('send-message-btn').click();
    await expect(page.locator('.message-bubble').last()).toContainText('Demo persistent message');

    // Custom group + message.
    await startNewChat(page);
    await page.getByTestId('new-chat-type-group').click();
    await page.getByLabel('Conversation name').fill('Demo Cohort');
    await page.getByLabel('Conversation description').fill('Retained group');
    await page.getByTestId('new-chat-submit-btn').click();
    await page.getByTestId('message-composer').fill('Group history survives');
    await page.getByTestId('send-message-btn').click();
    await expect(page.locator('.message-bubble').last()).toContainText('Group history survives');

    // AI chat history.
    await backToChats(page);
    await page.getByTestId('pak-llm-fab').click();
    await page.getByTestId('message-composer').fill('Persist this AI conversation');
    await page.getByTestId('send-message-btn').click();
    await expect(page.locator('.message-bubble').last()).toContainText(/Pak-LLM AI/i, { timeout: 15000 });

    // Reload = fresh in-memory state; localStorage must restore everything.
    await page.reload();
    await page.getByTestId('e2e-demo-login').click();
    await expect(page.getByTestId('chat-list')).toBeVisible();
    await expect(page.getByTestId('chat-item-Group: Demo Cohort')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    await openGlobalChat(page);
    await expect(page.getByTestId('chat-message').filter({ hasText: 'Demo persistent message' }).first()).toBeVisible();
    await openChat(page, 'Group: Demo Cohort');
    await expect(page.getByTestId('chat-message').filter({ hasText: 'Group history survives' }).first()).toBeVisible();
    await page.getByTestId('chat-info-btn').click();
    await expect(page.getByTestId('chat-info-drawer')).toContainText('Retained group');
    await page.getByTestId('chat-info-drawer').locator('.modal-header button').click();

    await backToChats(page);
    await page.getByTestId('pak-llm-fab').click();
    await expect(page.getByTestId('chat-message').filter({ hasText: 'Persist this AI conversation' }).first()).toBeVisible();
    await expect(page.locator('.ai-response-bubble').last()).toContainText(/Pak-LLM AI/i);

    await openSettings(page);
    await expect(page.getByPlaceholder('Display Name')).toHaveValue('Demo Persistent Name');
    await page.getByTestId('settings-tab-privacy').click();
    await expect(page.getByLabel('Last Seen Privacy')).toHaveValue('contacts');
    await expect(page.getByTestId('telemetry-consent-toggle')).not.toBeChecked();
  });

  test('SBF account restores profile, privacy, chats and messages from git-pub sync after local cache is cleared', async ({ page }) => {
    test.setTimeout(90_000);
    const user = {
      uid: 'sbf_u_persist',
      sub: 'sbf_u_persist',
      email: 'persist.tester@git-pub.space',
      displayName: 'Persist Tester',
      photoURL: '',
      emailVerified: true,
      provider: 'sbf-account',
    };
    const serverStateRef = { current: null };
    const serverMessagesRef = { current: new Map() };
    await setupSbfMocks(page, { user, serverStateRef, serverMessagesRef });

    await page.goto('/app');
    await expect(page.getByTestId('chat-list')).toBeVisible();
    await closePermissionsIfOpen(page);

    await openGlobalChat(page);
    await page.getByTestId('message-composer').fill('SBF durable message');
    await page.getByTestId('send-message-btn').click();
    await expect(page.getByTestId('chat-message').filter({ hasText: 'SBF durable message' })).toBeVisible();
    await expect.poll(() => Array.from(serverMessagesRef.current.values()).some((m) => (m.text || '').includes('SBF durable message')), { timeout: 15000 }).toBe(true);

    await openSettings(page);
    await page.getByPlaceholder('Display Name').fill('SBF Durable Name');
    await page.getByTestId('settings-tab-privacy').click();
    await page.getByLabel('Last Seen Privacy').selectOption('contacts');
    await page.getByRole('button', { name: /Save Settings/i }).click();
    await expect.poll(() => serverStateRef.current?.profile?.name, { timeout: 15000 }).toBe('SBF Durable Name');

    await startNewChat(page);
    await page.getByTestId('new-chat-type-group').click();
    await page.getByLabel('Conversation name').fill('SBF Durable Group');
    await page.getByTestId('new-chat-submit-btn').click();
    await page.getByTestId('message-composer').fill('SBF group message');
    await page.getByTestId('send-message-btn').click();
    await expect(page.locator('.message-bubble').last()).toContainText('SBF group message');
    await expect.poll(() => serverStateRef.current?.chats?.some((c) => c.id === 'Group: SBF Durable Group'), { timeout: 15000 }).toBe(true);
    await expect.poll(() => Array.from(serverMessagesRef.current.values()).some((m) => (m.text || '').includes('SBF group message')), { timeout: 15000 }).toBe(true);

    // Wipe local cache: only the server can restore the account now.
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(page.getByTestId('chat-list')).toBeVisible();
    await closePermissionsIfOpen(page);
    await expect(page.getByTestId('chat-item-Group: SBF Durable Group')).toBeVisible();
    await openGlobalChat(page);
    await expect(page.getByTestId('chat-message').filter({ hasText: 'SBF durable message' }).first()).toBeVisible();
    await openChat(page, 'Group: SBF Durable Group');
    await expect(page.getByTestId('chat-message').filter({ hasText: 'SBF group message' }).first()).toBeVisible();
    await openSettings(page);
    await expect(page.getByPlaceholder('Display Name')).toHaveValue('SBF Durable Name');
    await page.getByTestId('settings-tab-privacy').click();
    await expect(page.getByLabel('Last Seen Privacy')).toHaveValue('contacts');
  });

  test('Two SBF accounts retain separate state and see shared messages from each other', async ({ browser }) => {
    test.setTimeout(90_000);
    const aliceUser = {
      uid: 'sbf_u_alice', sub: 'sbf_u_alice', email: 'alice.persist@git-pub.space',
      displayName: 'Alice', photoURL: '', emailVerified: true, provider: 'sbf-account',
    };
    const bobUser = {
      uid: 'sbf_u_bob', sub: 'sbf_u_bob', email: 'bob.persist@git-pub.space',
      displayName: 'Bob', photoURL: '', emailVerified: true, provider: 'sbf-account',
    };
    const states = new Map();
    const messages = new Map();
    const stateRefFor = (sub) => ({
      get current() { return states.get(sub) || null; },
      set current(value) { states.set(sub, value); },
    });
    const sharedMessages = {
      get current() { return messages; },
    };

    const ctxA = await browser.newContext();
    const pageA = await ctxA.newPage();
    await setupSbfMocks(pageA, { user: aliceUser, serverStateRef: stateRefFor(aliceUser.sub), serverMessagesRef: sharedMessages });
    await pageA.goto('/app');
    await expect(pageA.getByTestId('chat-list')).toBeVisible();
    await closePermissionsIfOpen(pageA);
    await openGlobalChat(pageA);
    await pageA.getByTestId('message-composer').fill('Salaam from Alice');
    await pageA.getByTestId('send-message-btn').click();
    await expect(pageA.locator('.message-bubble').last()).toContainText('Salaam from Alice');
    await expect.poll(() => Array.from(messages.values()).some((m) => (m.text || '').includes('Salaam from Alice')), { timeout: 15000 }).toBe(true);

    await openSettings(pageA);
    await pageA.getByPlaceholder('Display Name').fill('Alice Persistent');
    await pageA.getByRole('button', { name: /Save Settings/i }).click();
    await expect.poll(() => states.get(aliceUser.sub)?.profile?.name, { timeout: 15000 }).toBe('Alice Persistent');

    const ctxB = await browser.newContext();
    const pageB = await ctxB.newPage();
    await setupSbfMocks(pageB, { user: bobUser, serverStateRef: stateRefFor(bobUser.sub), serverMessagesRef: sharedMessages });
    await pageB.goto('/app');
    await expect(pageB.getByTestId('chat-list')).toBeVisible();
    await closePermissionsIfOpen(pageB);
    await openGlobalChat(pageB);
    await expect(pageB.getByTestId('chat-message').filter({ hasText: 'Salaam from Alice' }).first()).toBeVisible();

    await pageB.getByTestId('message-composer').fill('Wa alaykum from Bob');
    await pageB.getByTestId('send-message-btn').click();
    await expect.poll(() => Array.from(messages.values()).some((m) => (m.text || '').includes('Wa alaykum from Bob')), { timeout: 15000 }).toBe(true);

    // Alice refreshes via focus refresh and sees Bob's reply live without reload.
    await pageA.bringToFront();
    await pageA.evaluate(() => window.dispatchEvent(new Event('focus')));
    await openGlobalChat(pageA);
    await expect(pageA.getByTestId('chat-message').filter({ hasText: 'Wa alaykum from Bob' }).first()).toBeVisible({ timeout: 15000 });

    // Bob's account state remains his own (not overwritten by Alice's).
    await openSettings(pageB);
    await expect(pageB.getByPlaceholder('Display Name')).not.toHaveValue('Alice Persistent');

    // Alice reloads (empty local cache) and receives Bob's reply + retains her own profile.
    await pageA.evaluate(() => localStorage.clear());
    await pageA.reload();
    await expect(pageA.getByTestId('chat-list')).toBeVisible();
    await closePermissionsIfOpen(pageA);
    await openGlobalChat(pageA);
    await expect(pageA.getByTestId('chat-message').filter({ hasText: 'Salaam from Alice' }).first()).toBeVisible();
    await expect(pageA.getByTestId('chat-message').filter({ hasText: 'Wa alaykum from Bob' }).first()).toBeVisible();
    await openSettings(pageA);
    await expect(pageA.getByPlaceholder('Display Name')).toHaveValue('Alice Persistent');

    await ctxA.close();
    await ctxB.close();
  });
});
