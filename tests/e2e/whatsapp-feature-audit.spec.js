import { test, expect } from '@playwright/test';

test.describe('WhatsApp Parity Feature Audit', () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name.includes('mobile'), 'Desktop two-pane audit; mobile parity is covered by whatsapp-complete-features.spec.js');
  });

  test('Chat list: folders, search, new group/channel/secret chat, pin/mute/archive/clear', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/app?demo=1');
    await page.getByTestId('e2e-demo-login').click();
    await expect(page.getByTestId('chat-list')).toBeVisible();

    // Folder filters
    await page.getByRole('button', { name: 'Unread', exact: true }).click();
    await expect(page.getByTestId('chat-item-Channel: Masjid Announcements')).toBeVisible();
    await expect(page.getByTestId('chat-item-SBF Global Team')).toHaveCount(0);
    await page.getByRole('button', { name: 'Groups', exact: true }).click();
    await expect(page.getByTestId('chat-item-SBF Global Team')).toBeVisible();
    await page.getByRole('button', { name: 'Pak-LLM AI', exact: true }).click();
    await expect(page.getByTestId('chat-item-Pak-LLM AI')).toBeVisible();
    await page.getByRole('button', { name: 'All', exact: true }).click();

    // Chat search
    await page.getByPlaceholder('Search chats, channels, or Pak-LLM...').fill('Masjid');
    await expect(page.getByTestId('chat-item-Channel: Masjid Announcements')).toBeVisible();
    await expect(page.getByTestId('chat-item-SBF Global Team')).toHaveCount(0);
    await page.getByPlaceholder('Search chats, channels, or Pak-LLM...').fill('');

    // Create group chat
    await page.locator('[data-testid="new-chat-btn"]:visible').first().click();
    await expect(page.getByRole('heading', { name: 'New Conversation' })).toBeVisible();
    await page.getByTestId('new-chat-type-group').click();
    await page.getByLabel('Conversation name').fill('Student Halaqah');
    await page.getByRole('button', { name: 'Create & Open' }).click();
    await expect(page.getByTestId('active-chat-title')).toContainText('Student Halaqah');

    // Chat info drawer: pin, mute, archive
    await page.getByTestId('chat-info-btn').click();
    await expect(page.getByTestId('chat-info-drawer')).toBeVisible();
    await page.getByTestId('info-pin-chat').click();
    await expect(page.getByTestId('info-pin-chat')).toContainText('Unpin Chat');
    await page.getByTestId('info-mute-chat').click();
    await expect(page.getByTestId('info-mute-chat')).toContainText('Unmute');
    await page.getByTestId('info-archive-chat').click();
    await expect(page.getByTestId('chat-info-drawer')).toBeHidden();
    await expect(page.getByTestId('archived-chats-toggle')).toContainText('Archived Chats (1)');

    // Reopen from archive, send a message, clear chat
    await page.getByTestId('archived-chats-toggle').click();
    await page.getByTestId('chat-item-Group: Student Halaqah').click();
    await page.getByTestId('message-composer').fill('Message before clear');
    await page.getByTestId('send-message-btn').click();
    await expect(page.getByTestId('chat-message').last()).toContainText('Message before clear');
    await page.getByTestId('chat-info-btn').click();
    await page.getByTestId('info-clear-chat').click();
    await expect(page.getByTestId('chat-message')).toHaveCount(0);

    // Secret chat creation enables disappearing messages automatically
    await page.locator('[data-testid="new-chat-btn"]:visible').first().click();
    await page.getByTestId('new-chat-type-secret').click();
    await page.getByLabel('Conversation name').fill('Secret Contact');
    await page.getByRole('button', { name: 'Create & Open' }).click();
    await expect(page.getByTestId('active-chat-title')).toContainText('Secret Contact');
    await expect(page.getByText(/Clears in 60s/)).toBeVisible();

    // Channel & community creation
    for (const [type, name] of [
      ['channel', 'Masjid Youth Channel'],
      ['community', 'Lahore Community Hub'],
      ['direct', 'friend@example.com'],
    ]) {
      await page.locator('[data-testid="new-chat-btn"]:visible').first().click();
      await page.getByTestId(`new-chat-type-${type}`).click();
      await page.getByLabel('Conversation name').fill(name);
      await page.getByRole('button', { name: 'Create & Open' }).click();
      await expect(page.getByTestId('active-chat-title')).toBeVisible();
    }
    expect(errors).toEqual([]);
  });

  test('Messaging: reply, react, edit, star, pin, poll vote, copy and disappearing timer', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/app?demo=1');
    await page.getByTestId('e2e-demo-login').click();
    await page.getByTestId('chat-item-SBF Global Team').click();

    // Send + reply
    await page.getByTestId('message-composer').fill('Original announcement');
    await page.getByTestId('send-message-btn').click();
    let last = page.getByTestId('chat-message').last();
    await last.locator('button[title="Reply"]').click();
    await page.getByTestId('message-composer').fill('Reply to announcement');
    await page.getByTestId('send-message-btn').click();
    last = page.getByTestId('chat-message').last();
    await expect(last).toContainText('Original announcement');
    await expect(last).toContainText('Reply to announcement');

    // React
    await last.locator('.msg-actions-bar button').first().click();
    await expect(last.locator('.reaction-chip')).not.toHaveCount(0);

    // Edit
    await last.locator('button[title="Edit"]').click();
    await page.getByTestId('message-composer').fill('Edited announcement reply');
    await page.getByTestId('send-message-btn').click();
    last = page.getByTestId('chat-message').last();
    await expect(last).toContainText('Edited announcement reply');
    await expect(last).toContainText('(edited)');

    // Star + starred modal
    await last.locator('button[title="Star"]').click();
    await page.getByTestId('starred-messages-btn').click();
    await expect(page.getByTestId('starred-modal')).toBeVisible();
    await expect(page.getByTestId('starred-modal')).toContainText('Edited announcement reply');
    await page.getByTestId('starred-modal').locator('.modal-header svg').last().click({ force: true });
    await expect(page.getByTestId('starred-modal')).toHaveCount(0);

    // Pin message banner
    await last.locator('button[title="Pin"]').click();
    await expect(page.getByTestId('pinned-banner')).toContainText('Edited announcement reply');

    // Poll create + vote
    await page.locator('button[title="Create Poll"]:visible').first().click();
    await page.getByLabel('Poll question').fill('Best time for Halaqah?');
    await page.getByLabel('Poll options').fill('After Fajr\nAfter Maghrib');
    await page.getByRole('button', { name: 'Send Poll' }).click();
    const poll = page.getByTestId('poll-card').last();
    await expect(poll).toContainText('After Fajr');
    await poll.locator('.poll-option-btn').first().click();
    await expect(poll.locator('.poll-option-btn').first()).toContainText('1 vote(s)');

    // Disappearing messages timer
    await page.getByTestId('safety-number-btn').click();
    await expect(page.getByTestId('safety-number-modal')).toBeVisible();
    await page.getByLabel('Disappearing timer').selectOption('60');
    await page.locator('.modal-sheet:has([data-testid="safety-number-modal"]) .modal-header svg').last().click();
    await expect(page.getByText(/Clears in 60s/)).toBeVisible();
    await page.getByTestId('message-composer').fill('Temporary message');
    await page.getByTestId('send-message-btn').click();
    await expect(page.getByTestId('chat-message').last()).toContainText('Temporary message');

    expect(errors).toEqual([]);
  });

  test('Status, Calls, Safety Number, Profile settings and theme switching work', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/app?demo=1');
    await page.getByTestId('e2e-demo-login').click();

    // Status post
    await page.locator('.toolbar-icon[title="Status"]').click();
    await expect(page.getByTestId('status-tab-panel')).toBeVisible();
    await page.getByTestId('add-status-trigger').click();
    await page.getByLabel('Status text').fill('Jumuah Mubarak to everyone');
    await page.getByRole('button', { name: 'Post Status' }).click();
    await expect(page.getByTestId('status-tab-panel')).toContainText('Jumuah Mubarak to everyone');

    // Calls tab
    await page.locator('.toolbar-icon[title="Calls"]').click();
    await expect(page.getByTestId('calls-tab-panel')).toBeVisible();
    await expect(page.getByTestId('calls-tab-panel')).toContainText('SBF Global Team');
    await page.locator('.toolbar-icon[title="Chats"]').click();

    // Safety number (60 digits)
    await page.getByTestId('safety-number-btn').click();
    const digits = await page.getByTestId('safety-number-digits').innerText();
    expect(digits.replace(/\D/g, '').length).toBe(60);
    await page.locator('.modal-sheet:has([data-testid="safety-number-modal"]) .modal-header svg').last().click({ force: true });

    // Settings: profile + theme + read receipts + permissions launcher
    await page.locator('button[title="Settings"]:visible').first().click();
    await expect(page.getByRole('heading', { name: /Profile, Privacy & 2FA Settings/i })).toBeVisible();
    await page.getByPlaceholder('Display Name').fill('Audit Tester');
    await page.getByTestId('settings-tab-privacy').click();
    await page.getByLabel('Last Seen Privacy').selectOption('contacts');
    await page.getByRole('button', { name: /Save Settings/i }).click();
    await expect(page.getByRole('heading', { name: /Profile, Privacy & 2FA Settings/i })).toHaveCount(0);

    // Theme toggle
    const beforeTheme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    await page.getByTestId('theme-toggle-btn').click();
    const afterTheme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    expect(afterTheme).not.toBe(beforeTheme);

    // Reopen settings and check permissions wizard launcher
    await page.locator('button[title="Settings"]:visible').first().click();
    await page.getByTestId('settings-tab-security').click();
    await page.getByTestId('open-permissions-from-settings').click();
    await expect(page.getByRole('heading', { name: /App Permissions Setup/i })).toBeVisible();
    await page.getByRole('button', { name: /Close permissions setup/i }).click();

    expect(errors).toEqual([]);
  });
});
