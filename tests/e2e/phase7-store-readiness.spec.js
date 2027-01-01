import { test, expect } from '@playwright/test';

test.describe('Phase 7: Store Readiness — Auth, Community Safety, Account Deletion', () => {
  test('Sign-in screen offers unified Sign in with SBF Account and legal policy links', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto('/app');
    await expect(page.getByRole('heading', { name: /Welcome to Ummah Sync/i })).toBeVisible();
    await expect(page.getByTestId('sbf-signin-btn')).toBeVisible();
    await expect(page.getByTestId('sbf-signin-btn')).toHaveCount(1);
    await expect(page.getByTestId('sbf-signup-btn')).toHaveCount(0);
    await expect(page.locator('a[href="/legal/terms"]')).toBeVisible();
    await expect(page.locator('a[href="/legal/privacy"]')).toBeVisible();
    await expect(page.locator('a[href="/legal/ai-policy"]')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('Users can report abusive/AI messages and see moderation feedback; message is hidden', async ({ page }) => {
    await page.goto('/app?demo=1');
    await page.getByTestId('e2e-demo-login').click();

    // The welcome message in SBF Global Team is from system; open Pak-LLM chat instead
    await page.getByTestId('pak-llm-fab').click();
    await expect(page.getByTestId('active-chat-title')).toHaveText('Pak-LLM AI');

    const reportBtn = page.getByRole('button', { name: 'Report message' }).first();
    await reportBtn.click();
    await expect(page.getByRole('heading', { name: 'Report Message' })).toBeVisible();
    await page.getByLabel('Report reason').selectOption('Other');
    await page.getByLabel('Report details').fill('Demo report for store compliance verification');
    await page.getByTestId('submit-report-btn').click();
    await expect(page.getByTestId('report-feedback')).toContainText(/Report recorded|Thank you/i);
    await page.getByRole('button', { name: 'Close' }).click();

    // Reported message is hidden from the conversation (the chat now has no visible bubbles)
    await expect(page.locator('.message-bubble')).toHaveCount(0);
  });

  test('Settings exposes Community Safety links, blocked list, and Delete Account flow', async ({ page }) => {
    await page.goto('/app?demo=1');
    await page.getByTestId('e2e-demo-login').click();

    await page.locator('button[title="Settings"]:visible').first().click();
    await expect(page.getByRole('heading', { name: /Profile, Privacy & 2FA Settings/i })).toBeVisible();
    await page.getByTestId('settings-tab-safety').click();
    await expect(page.locator('.modal-body a[href="/legal/acceptable-use"]')).toBeVisible();
    await expect(page.getByTestId('delete-account-btn')).toBeVisible();

    await page.getByTestId('delete-account-btn').click();
    await expect(page.getByRole('heading', { name: /Delete Account & Data/i })).toBeVisible();
    await page.getByTestId('confirm-delete-account-btn').click();

    // Demo logout returns to the sign-in screen
    await expect(page.getByRole('heading', { name: /Welcome to Ummah Sync/i })).toBeVisible();
  });
});
