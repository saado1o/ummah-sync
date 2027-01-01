import { test, expect } from '@playwright/test';

const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

test.describe('Settings hub, conversation composer, Zakat & Consult SBF UX', () => {
  test('Settings is split into Profile, Privacy, Security, Backup and Safety menus with working controls', async ({ page }) => {
    await page.goto('/app?demo=1');
    await page.getByTestId('e2e-demo-login').click();
    await page.locator('button[title="Settings"]:visible').first().click();
    await expect(page.getByRole('heading', { name: /Profile, Privacy & 2FA Settings/i })).toBeVisible();

    // Profile tab default: avatar upload, name/about, theme cards, account summary.
    await expect(page.getByTestId('settings-panel-profile')).toBeVisible();
    await page.getByTestId('profile-photo-input').setInputFiles({
      name: 'avatar.png',
      mimeType: 'image/png',
      buffer: Buffer.from(TINY_PNG_BASE64, 'base64'),
    });
    await expect(page.getByTestId('settings-profile-photo')).toBeVisible();
    await page.getByPlaceholder('Display Name').fill('Hub Tester');
    await page.getByTestId('theme-option-dark').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.getByTestId('theme-option-light').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    // Privacy menu: visibilities, read receipts, blur and telemetry.
    await page.getByTestId('settings-tab-privacy').click();
    await expect(page.getByTestId('settings-panel-privacy')).toBeVisible();
    await page.getByLabel('Last Seen Privacy').selectOption('contacts');
    await page.getByLabel('Profile Photo Privacy').selectOption('nobody');
    await page.getByLabel('About Privacy').selectOption('contacts');
    await page.getByLabel('Online Status Privacy').selectOption('contacts');
    await expect(page.getByTestId('telemetry-consent-toggle')).toBeVisible();

    // Security menu: PIN, auto-lock, permissions launcher.
    await page.getByTestId('settings-tab-security').click();
    await expect(page.getByTestId('settings-panel-security')).toBeVisible();
    await expect(page.getByLabel('Two-Step Verification PIN')).toBeVisible();
    await page.getByTestId('applock-autolock-select').selectOption('60');
    await expect(page.getByTestId('open-permissions-from-settings')).toBeVisible();

    // Save from hub footer.
    await page.getByRole('button', { name: /Save Settings/i }).click();
    await expect(page.getByRole('heading', { name: /Profile, Privacy & 2FA Settings/i })).toHaveCount(0);

    // Backup menu.
    await page.locator('button[title="Settings"]:visible').first().click();
    await page.getByTestId('settings-tab-backup').click();
    await expect(page.getByTestId('settings-panel-backup')).toBeVisible();
    await expect(page.getByTestId('cloud-backup-section')).toBeVisible();

    // Safety menu: moderation links and delete account.
    await page.getByTestId('settings-tab-safety').click();
    await expect(page.getByTestId('settings-panel-safety')).toBeVisible();
    await expect(page.locator('.modal-body a[href="/legal/acceptable-use"]')).toBeVisible();
    await expect(page.getByTestId('blocked-users-empty')).toBeVisible();
    await expect(page.getByTestId('delete-account-btn')).toBeVisible();
  });

  test('New Conversation cards, description/visibility, chat export and mark unread work', async ({ page }) => {
    await page.goto('/app?demo=1');
    await page.getByTestId('e2e-demo-login').click();

    await page.getByTestId('new-chat-btn').click();
    await expect(page.getByRole('heading', { name: 'New Conversation' })).toBeVisible();
    for (const type of ['direct', 'group', 'channel', 'community', 'secret']) {
      await expect(page.getByTestId(`new-chat-type-${type}`)).toBeVisible();
    }
    await expect(page.getByTestId('new-chat-submit-btn')).toBeDisabled();

    await page.getByTestId('new-chat-type-channel').click();
    await page.getByLabel('Conversation name').fill('E2E Broadcast');
    await page.getByLabel('Conversation description').fill('Weekly community updates');
    await page.getByRole('button', { name: /Discoverable/i }).click();
    await page.getByTestId('new-chat-submit-btn').click();
    await expect(page.getByTestId('active-chat-title')).toHaveText('Channel: E2E Broadcast');

    await page.getByTestId('chat-info-btn').click();
    await expect(page.getByTestId('chat-info-drawer')).toContainText('Weekly community updates');
    const downloadPromise = page.waitForEvent('download');
    await page.getByTestId('export-chat-btn').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toContain('ummah-sync');
    await page.getByTestId('info-mark-unread-btn').click();
    await expect(page.getByTestId('chat-item-Channel: E2E Broadcast')).toContainText('1');
    expect(download.suggestedFilename()).toMatch(/\.txt$/);
  });

  test('Zakat calculator computes 2.5% correctly and switches below-Nisab state', async ({ page }) => {
    await page.goto('/app?demo=1');
    await page.getByTestId('e2e-demo-login').click();
    await page.getByRole('button', { name: 'Zakat', exact: true }).click();
    await expect(page.getByRole('heading', { name: /Zakat Calculator/i })).toBeVisible();

    await page.getByLabel('Cash & bank balances').fill('10000');
    await page.getByLabel('Debts and immediate dues').fill('1000');
    await expect(page.getByTestId('zakat-result')).toContainText('Zakat is due');
    await expect(page.getByTestId('zakat-due-amount')).toContainText('225');

    await page.getByLabel('Cash & bank balances').fill('500');
    await expect(page.getByTestId('zakat-result')).toContainText('Below Nisab');
    await expect(page.getByTestId('zakat-due-amount')).toContainText('0');

    await page.getByLabel('Cash & bank balances').fill('5000');
    await page.getByLabel('Gold value').fill('4000');
    await expect(page.getByTestId('zakat-result')).toContainText('Zakat is due');
    await expect(page.getByTestId('zakat-due-amount')).toContainText('200');

    await page.getByTestId('reset-zakat-btn').click();
    await expect(page.getByLabel('Cash & bank balances')).toHaveValue('');
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(page.getByRole('heading', { name: /Zakat Calculator/i })).toHaveCount(0);
  });

  test('Consult SBF Consultancy form validates and submits to the contact endpoint', async ({ page }) => {
    const submitted = [];
    await page.route('https://formspree.io/**', async (route) => {
      submitted.push(route.request().postDataJSON());
      await route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
    });
    await page.goto('/app?demo=1');
    await page.getByTestId('e2e-demo-login').click();
    await page.getByRole('button', { name: 'Consult SBF', exact: true }).click();
    await expect(page.getByRole('heading', { name: /Consult SBF Consultancy/i })).toBeVisible();

    await page.getByLabel('Full name').fill('');
    await page.getByTestId('consult-submit-btn').click();
    await expect(page.getByTestId('consult-error')).toContainText(/full name/i);

    await page.getByLabel('Full name').fill('Ayesha Khan');
    await page.getByLabel('Work email').fill('not-an-email');
    await page.getByTestId('consult-submit-btn').click();
    await expect(page.getByTestId('consult-error')).toContainText(/valid email/i);

    await page.getByLabel('Work email').fill('ayesha@example.org');
    await page.getByLabel('Organization').fill('Al-Noor Islamic Center');
    await page.getByLabel('Inquiry type').selectOption('Community / Masjid setup');
    await page.getByLabel('Your inquiry').fill('We need a private community setup for 400 families.');
    await page.getByTestId('consult-submit-btn').click();
    await expect(page.getByTestId('consult-success')).toContainText(/Request received/i);
    await expect(page.getByTestId('consult-success')).toContainText(/SBF Consultancy \(Pvt\.\) Ltd\./);
    expect(submitted.length).toBe(1);
    expect(submitted[0].name).toBe('Ayesha Khan');
    expect(submitted[0].email).toBe('ayesha@example.org');
    expect(submitted[0].inquiryType).toBe('Community / Masjid setup');
    expect(submitted[0].message).toContain('400 families');
  });
});
