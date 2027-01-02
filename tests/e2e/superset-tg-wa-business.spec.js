import { test, expect } from '@playwright/test';

test.describe('Superset E2E: Telegram + WhatsApp Personal + WhatsApp Business Capabilities', () => {
  test('Business Suite: Profile/Auto-Replies, Product Catalog Card in Chat, Quick Replies (/), CRM Labels & Broadcasts', async ({ page }) => {
    await page.goto('/app?demo=1');
    await page.getByTestId('e2e-demo-login').click();
    await expect(page.getByTestId('chat-list')).toBeVisible();

    // Open active chat on mobile if needed, then return to open Business Suite
    await page.getByTestId('open-business-suite-btn').click();
    await expect(page.getByTestId('business-suite-modal')).toBeVisible();

    // 1. Toggle Greeting & Away Auto-Replies
    await page.getByTestId('biz-away-toggle').check();
    await expect(page.getByTestId('biz-away-toggle')).toBeChecked();

    // 2. Add a Product Catalog item and send it directly into active chat as a rich Product Card
    await page.getByTestId('biz-tab-catalog').click();
    await page.getByTestId('catalog-title-input').fill('Ramadan Family Iftar Box');
    await page.getByTestId('catalog-price-input').fill('3500');
    await page.getByTestId('catalog-add-btn').click();
    await expect(page.getByTestId('biz-feedback')).toContainText('Ramadan Family Iftar Box');

    // Send first catalog item to chat
    await page.locator('[data-testid^="send-catalog-"]').first().click();
    // On mobile, open SBF Global Team to view the message pane
    const globalItem = page.getByTestId('chat-item-SBF Global Team');
    if (await globalItem.isVisible()) await globalItem.click();
    await expect(page.getByTestId('catalog-message-card').first()).toContainText('Ramadan Family Iftar Box');

    // 3. Test WhatsApp Business Quick Replies (/) autocomplete directly in composer
    await page.getByTestId('message-composer').fill('/salam');
    await expect(page.getByTestId('quick-reply-popup')).toBeVisible();
    await page.getByTestId('qr-option-salam').click();
    await expect(page.getByTestId('message-composer')).toHaveValue(/As-salamu alaykum/i);
    await page.getByTestId('send-message-btn').click();

    // 4. Test CRM Labels & Multi-Chat Broadcast
    const backBtn = page.locator('button[aria-label="Back to chats"]:visible');
    if (await backBtn.count()) await backBtn.first().click();
    await page.getByTestId('open-business-suite-btn').click();
    await page.getByTestId('biz-tab-labels').click();
    await page.getByTestId('assign-label-lbl-vip').click();
    await expect(page.getByTestId('assign-label-lbl-vip')).toContainText('✓');

    await page.getByTestId('biz-tab-broadcast').click();
    await expect(page.getByTestId('biz-short-link')).toHaveValue(/https:\/\/ummah-sync\.space\/chat\//);
    await page.getByTestId('broadcast-message-input').fill('Eid Mubarak announcement to all communities!');
    await page.getByTestId('broadcast-send-btn').click();
    await expect(page.getByTestId('biz-feedback')).toContainText(/Broadcast delivered/i);
  });

  test('Telegram & WhatsApp Personal: Saved Messages, Group Forum Topics, View-Once, Spoiler, Silent, Scheduled & Voice Transcribe', async ({ page }) => {
    await page.goto('/app?demo=1');
    await page.getByTestId('e2e-demo-login').click();
    await expect(page.getByTestId('chat-list')).toBeVisible();

    // 1. Saved Messages personal cloud notepad exists
    await expect(page.getByTestId('chat-item-Saved Messages')).toBeVisible();

    // 2. Open SBF Global Team and verify Telegram-style Group Forum Topics bar + creating new Topic
    await page.getByTestId('chat-item-SBF Global Team').click();
    await expect(page.getByTestId('group-topics-bar')).toBeVisible();
    await page.getByTestId('topic-pill-Announcements').click();
    await expect(page.getByTestId('topic-pill-Announcements')).toHaveAttribute('aria-selected', 'true');
    await page.getByTestId('add-topic-btn').click();

    // 3. View-Once message -> tap to reveal -> Done -> permanently sealed
    await page.getByTestId('toggle-view-once-btn').click();
    await page.getByTestId('message-composer').fill('Secret gate code: 7860');
    await page.getByTestId('send-message-btn').click();
    const viewOnceBtn = page.locator('[data-testid^="view-once-open-"]').last();
    await expect(viewOnceBtn).toBeVisible();
    await viewOnceBtn.click();
    await expect(page.locator('[data-testid^="view-once-revealed-"]').last()).toContainText('Secret gate code: 7860');
    await page.locator('[data-testid^="view-once-close-"]').last().click();
    await expect(page.locator('[data-testid^="view-once-sealed-"]').last()).toContainText('Opened • View-Once');

    // 4. Spoiler text (||hidden||) -> tap to reveal
    await page.getByTestId('message-composer').fill('Surprise gift');
    await page.getByTestId('wrap-spoiler-btn').click();
    await page.getByTestId('send-message-btn').click();
    const spoiler = page.getByTestId('spoiler-token').last();
    await expect(spoiler).toBeVisible();
    await spoiler.click();
    await expect(spoiler).toHaveClass(/revealed/);

    // 5. Silent + Scheduled Message (2s quick delivery)
    await page.getByTestId('toggle-silent-btn').click();
    await page.getByTestId('message-composer').fill('Scheduled quiet Fajr reminder');
    await page.getByTestId('schedule-msg-btn').click();
    await page.getByTestId('schedule-2s-btn').click();
    await expect(page.getByTestId('chat-message').getByText('Scheduled quiet Fajr reminder')).toBeVisible({ timeout: 8000 });

    // 6. Voice Note + Pak-LLM Voice of Awam Transcribe (→A)
    await page.getByTestId('start-recording-btn').click();
    await page.getByTestId('stop-recording-btn').click();
    await page.getByTestId('transcribe-voice-btn').last().click();
    await expect(page.getByTestId('voice-transcript-box').last()).toBeVisible();
  });
});
