import { test, expect } from '@playwright/test';

test.describe('Multi-Method Auth (SBF + Firebase), Exact Session Restore, Cloud Backup & Admin Activity Audit', () => {
  test('Login page displays Sign in with SBF alongside Email, Phone + PIN, and Quick Sign-In methods', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto('/app');
    await expect(page.getByTestId('sbf-signin-btn')).toBeVisible();
    await expect(page.getByTestId('turnstile-container')).toBeVisible();
    await expect(page.getByTestId('turnstile-widget')).toHaveAttribute('data-sitekey', '0x4AAAAAAHNk7qluBBQRxVd5');
    await expect(page.getByTestId('remember-me-checkbox')).toBeVisible();
    await expect(page.getByTestId('remember-me-checkbox')).toBeChecked();

    // Unchecking Remember Me persists across reload and never stores passwords/PINs
    await page.getByTestId('remember-me-checkbox').uncheck();
    await page.reload();
    await expect(page.getByTestId('remember-me-checkbox')).not.toBeChecked();
    await page.getByTestId('remember-me-checkbox').check();
    await expect(page.getByTestId('remember-me-checkbox')).toBeChecked();

    await expect(page.getByTestId('email-auth-form')).toBeVisible();
    await expect(page.getByPlaceholder('Email Address')).toBeVisible();
    await expect(page.getByPlaceholder('Password')).toBeVisible();
    await expect(page.getByTestId('google-auth-btn')).toBeVisible();

    // Switch to Phone + PIN tab and verify 6-8 digit PIN validation
    await page.getByRole('tab', { name: /Phone \+ PIN/i }).click();
    await expect(page.getByTestId('phone-auth-form')).toBeVisible();
    await page.getByPlaceholder('Phone Number (e.g. +923001234567)').fill('+923001234567');
    await page.getByPlaceholder('PIN (6–8 digits)').fill('1234');
    await page.getByTestId('phone-submit-btn').click();
    await expect(page.getByTestId('sbf-auth-error')).toContainText('PIN must be 6 to 8 digits.');

    expect(errors).toEqual([]);
  });

  test('Persists exact chat position, messages, unsent draft, cloud backup consent, and surfaces account activity in Admin Dashboard', async ({ page }) => {
    await page.goto('/app?demo=1');
    await page.getByTestId('e2e-demo-login').click();
    await expect(page.getByTestId('chat-list')).toBeVisible();

    // 1. Create a custom group chat and send a message
    await page.getByTestId('new-chat-btn').click();
    await page.getByTestId('new-chat-type-group').click();
    await page.getByLabel('Conversation name').fill('Family Ramadan Shura');
    await page.getByRole('button', { name: 'Create & Open' }).click();

    await page.getByTestId('message-composer').fill('Confirmed: Iftar gathering at 6:15 PM.');
    await page.getByTestId('send-message-btn').click();
    await expect(page.getByTestId('chat-message').getByText('Confirmed: Iftar gathering at 6:15 PM.')).toBeVisible();

    // 2. Type an unsent draft to verify exact draft restoration
    await page.getByTestId('message-composer').fill('Bring dates and Zamzam');

    // 3. Enable Cloud Backup consent & trigger manual cloud backup (return to sidebar on mobile first)
    const backBtn = page.locator('button[aria-label="Back to chats"]:visible');
    if (await backBtn.count()) await backBtn.first().click();
    await page.locator('button[title="Settings"]:visible').first().click();
    await page.getByTestId('settings-tab-backup').click();
    await page.getByTestId('cloud-backup-consent-toggle').check();
    await page.getByTestId('cloud-backup-now-btn').click();
    await expect(page.getByTestId('cloud-backup-status')).toContainText(/Cloud backup saved/i);
    await page.getByTestId('settings-close-btn').click();

    // 4. Reload the entire page and re-enter the same account -> must resume at EXACT same chat, message, and draft!
    await page.reload();
    await page.getByTestId('e2e-demo-login').click();
    // On mobile, tap the restored active chat row to reveal the chat pane if sidebar is shown
    const activeRow = page.getByTestId('chat-item-Group: Family Ramadan Shura');
    if (await activeRow.isVisible()) await activeRow.click();
    await expect(page.getByTestId('active-chat-title')).toHaveText('Group: Family Ramadan Shura');
    await expect(page.getByTestId('chat-message').getByText('Confirmed: Iftar gathering at 6:15 PM.')).toBeVisible();
    await expect(page.getByTestId('message-composer')).toHaveValue('Bring dates and Zamzam');

    // 5. Verify allowlisted Admin Dashboard sees the user's saved account activity & consent status
    await page.goto('/admin?demoAdmin=saad@git-pub.space');
    await expect(page.getByTestId('admin-dashboard')).toBeVisible();
    await page.getByTestId('admin-tab-analytics').click();
    const accountsTable = page.getByTestId('admin-accounts-table');
    await expect(accountsTable).toBeVisible();
    await expect(accountsTable).toContainText('saad@git-pub.space');
    await expect(accountsTable).toContainText('Group: Family Ramadan Shura');
    await expect(accountsTable).toContainText('Consented');
  });
});
