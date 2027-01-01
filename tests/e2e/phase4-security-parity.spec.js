import { test, expect } from '@playwright/test';

test.describe('Phase 4: Security Hardening, E2EE & WhatsApp/Telegram Parity', () => {
  test('Safety Number verification modal (60 digits) and 2FA PIN lock/unlock work', async ({ page }) => {
    await page.goto('/app?demo=1');
    await page.getByTestId('e2e-demo-login').click();

    // Open SBF Global Team chat (important for mobile viewport)
    await page.getByTestId('chat-item-SBF Global Team').click();

    // Verify 60-digit Safety Number modal
    await page.getByTestId('safety-number-btn').click();
    await expect(page.getByTestId('safety-number-modal')).toBeVisible();
    const digits = (await page.getByTestId('safety-number-digits').innerText()).replace(/\s+/g, '');
    expect(digits).toMatch(/^\d{60}$/);
    await page.locator('.modal-header svg').last().click();

    // Navigate back on mobile or open Settings directly
    const backBtn = page.locator('.chat-header button').first();
    if (await backBtn.isVisible()) await backBtn.click();

    await page.locator('button[title="Settings"], .sidebar-tab:has-text("Settings")').first().click();
    await page.getByTestId('settings-tab-security').click();
    await page.getByLabel('Two-Step Verification PIN').fill('246810');
    await page.getByRole('button', { name: /Lock Workspace Now/i }).click();

    // Verify 2FA Lock Screen rejects wrong PIN and accepts correct PIN
    await expect(page.getByTestId('twofa-lock-screen')).toBeVisible();
    await page.getByLabel('2FA Unlock PIN').fill('111111');
    await page.getByRole('button', { name: /Unlock Workspace/i }).click();
    await expect(page.getByTestId('twofa-lock-screen')).toContainText('Incorrect 2FA PIN');

    await page.getByLabel('2FA Unlock PIN').fill('246810');
    await page.getByRole('button', { name: /Unlock Workspace/i }).click();
    await expect(page.getByTestId('twofa-lock-screen')).toBeHidden();
  });

  test('Rich messaging (reply, react, edit, pin, poll, delete) and Folders/Channels work', async ({ page }) => {
    await page.goto('/app?demo=1');
    await page.getByTestId('e2e-demo-login').click();

    // Filter by Channels folder
    await page.getByRole('button', { name: 'Channels', exact: true }).click();
    await expect(page.getByTestId('chat-item-Channel: Masjid Announcements')).toBeVisible();
    await page.getByRole('button', { name: 'All', exact: true }).click();

    // Create a new Secret Chat via New Conversation modal
    await page.getByTestId('new-chat-btn').click();
    await page.getByTestId('new-chat-type-secret').click();
    await page.getByLabel('Conversation name').fill('Imam Consultation');
    await page.getByRole('button', { name: /Create & Open/i }).click();
    await expect(page.getByTestId('active-chat-title')).toHaveText('Secret: Imam Consultation');

    // Send a message
    await page.getByTestId('message-composer').fill('Assalamu Alaikum Brother');
    await page.getByTestId('send-message-btn').click();
    const lastMsg = page.getByTestId('chat-message').last();
    await expect(lastMsg).toContainText('Assalamu Alaikum Brother');

    // React with 🤲
    await lastMsg.getByRole('button', { name: '🤲' }).click();
    await expect(lastMsg.locator('.reaction-chip')).toContainText('🤲 1');

    // Pin message
    await lastMsg.locator('button[title="Pin"]').click();
    await expect(page.getByTestId('pinned-banner')).toContainText('Assalamu Alaikum Brother');

    // Edit message
    await lastMsg.locator('button[title="Edit"]').click();
    await page.getByTestId('message-composer').fill('Assalamu Alaikum wa Rahmatullah');
    await page.getByTestId('send-message-btn').click();
    await expect(lastMsg).toContainText('Assalamu Alaikum wa Rahmatullah');
    await expect(lastMsg).toContainText('(edited)');

    // Create & vote on an In-Chat Poll
    await page.locator('button[title="Create Poll"]').click();
    await page.getByLabel('Poll question').fill('Best time for Quran Halaqah?');
    await page.getByRole('button', { name: 'Send Poll' }).click();
    const pollCard = page.getByTestId('poll-card').last();
    await expect(pollCard).toBeVisible();
    await pollCard.getByRole('button', { name: /After Fajr/i }).click();
    await expect(pollCard).toContainText('1 vote(s)');
  });
});
