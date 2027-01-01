import { test, expect } from '@playwright/test';

test.describe('AI response Markdown & UI', () => {
  test('Pak-LLM AI responses render structured Markdown inside an enhanced AI bubble', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/app?demo=1');
    await page.getByTestId('e2e-demo-login').click();
    await page.getByTestId('pak-llm-fab').click();
    await expect(page.getByTestId('active-chat-title')).toHaveText('Pak-LLM AI');

    await page.getByTestId('message-composer').fill('Assalamu alaikum, how can you help?');
    await page.getByTestId('send-message-btn').click();

    const aiBubble = page.locator('.message.ai-message .message-bubble.ai-response-bubble').last();
    await expect(aiBubble).toBeVisible();
    await expect(aiBubble.locator('.md-content')).toBeVisible();
    await expect(aiBubble.locator('.md-heading')).toContainText(/How I can help/i);
    await expect(aiBubble.locator('.md-list.md-ul li')).toHaveCount(4);
    await expect(aiBubble.locator('strong').first()).toContainText(/As-salamu alaykum/i);
    await expect(aiBubble.locator('blockquote.md-quote')).toContainText(/private/i);

    // Raw Markdown markers must never leak into the rendered bubble.
    const text = await aiBubble.innerText();
    expect(text).not.toContain('**');
    expect(text).not.toContain('###');
    expect(text).not.toContain('- Draft');
    expect(errors).toEqual([]);
  });
});
