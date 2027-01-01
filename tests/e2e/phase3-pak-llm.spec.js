import { test, expect } from '@playwright/test';

test.describe('Phase 3: Pak-LLM AI Sole-Model Migration & Sovereign AI Experience', () => {
  test('dedicated Pak-LLM AI chat, streaming reply, and Incognito AI mode work cleanly', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

    await page.goto('/app?demo=1');
    await page.getByTestId('e2e-demo-login').click();

    // Click floating Pak-LLM AI FAB
    await page.getByTestId('pak-llm-fab').click();
    await expect(page.getByTestId('active-chat-title')).toHaveText('Pak-LLM AI');

    // Toggle Incognito AI mode
    await page.getByTestId('incognito-ai-toggle').click();
    await expect(page.getByTestId('incognito-banner')).toBeVisible();

    // Send a prompt and verify Pak-LLM AI streaming response
    await page.getByTestId('message-composer').fill('Explain Islamic Adab in online communication');
    await page.getByTestId('send-message-btn').click();

    await expect(page.locator('.message-bubble').last()).toContainText(/Pak-LLM AI \(pak-llm-v3-ummah\)/i);
    expect(errors).toEqual([]);
  });

  test('inline @Pak-LLM mention autocomplete and quick-compose chips work in regular chats', async ({ page }) => {
    await page.goto('/app?demo=1');
    await page.getByTestId('e2e-demo-login').click();

    // Ensure we are in SBF Global Team
    await page.getByTestId('chat-item-SBF Global Team').click();

    // Type '@' to trigger mention popup
    await page.getByTestId('message-composer').fill('@');
    await expect(page.getByTestId('mention-popup')).toBeVisible();
    await page.getByTestId('mention-popup').locator('button').click();
    await expect(page.getByTestId('message-composer')).toHaveValue('@Pak-LLM ');

    // Send @Pak-LLM mention and expect inline Pak-LLM AI response
    await page.getByTestId('message-composer').fill('@Pak-LLM Draft a Jumuah Mubarak reminder');
    await page.getByTestId('send-message-btn').click();
    await expect(page.locator('.message-bubble').last()).toContainText(/Pak-LLM AI/i);

    // Quick compose chip: Urdu translation
    await page.getByTestId('message-composer').fill('Meeting starts at 5 PM');
    await page.getByTestId('ai-chip-urdu').click();
    await expect(page.getByTestId('message-composer')).toHaveValue(/السلام علیکم/);
  });
});
