import { test, expect } from '@playwright/test';

test.describe('Google Sign-In / Sign-Up via Firebase Auth', () => {
  test('Login page renders the Google auth option with the Google mark and keeps Email / Phone available', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));

    await page.goto('/app');
    await expect(page.getByRole('heading', { name: /Welcome Back to Ummah Sync/i })).toBeVisible();

    const googleBtn = page.getByTestId('google-auth-btn');
    await expect(googleBtn).toBeVisible();
    await expect(googleBtn).toBeEnabled();
    await expect(googleBtn).toContainText('Continue with Google');
    await expect(googleBtn.locator('svg')).toBeVisible();
    await expect(page.getByText(/Sign in or create your Ummah Sync account with Google/i)).toBeVisible();

    // Existing first-party options remain usable in both login and register modes.
    await expect(page.getByPlaceholder('Email Address')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Phone + PIN' })).toBeVisible();
    await page.getByText('Need an account? Register here').click();
    await expect(page.getByRole('heading', { name: /Create Your Ummah Sync Account/i })).toBeVisible();
    await expect(googleBtn).toBeVisible();
    await page.getByRole('button', { name: 'Phone + PIN' }).click();
    await expect(page.getByPlaceholder('Phone Number (e.g. +923001234567)')).toBeVisible();
    await expect(googleBtn).toBeVisible();

    // Privacy copy reflects that Google sign-in is offered and no ad trackers are used.
    await expect(page.getByText(/Private sign-in with Google, email, or phone \+ PIN/i)).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test('Google button opens the Firebase OAuth popup and handles cancellation with a friendly message', async ({ page, context }) => {
    await page.goto('/app');
    const googleBtn = page.getByTestId('google-auth-btn');
    await expect(googleBtn).toBeVisible();

    const popupPromise = context.waitForEvent('page', { timeout: 20000 });
    await googleBtn.click();
    const popup = await popupPromise;
    await popup.waitForLoadState('domcontentloaded').catch(() => {});
    expect(popup.url()).toMatch(/firebaseapp\.com\/__\/auth\/handler|accounts\.google\.com/);
    await popup.close();

    // On localhost Firebase auth may complete to accounts.google.com (cancelled)
    // or, when the test host is 127.0.0.1, report an unauthorized domain. Both
    // must surface as a friendly message rather than a raw Firebase error.
    await expect(page.getByText(/Google sign-in was cancelled\.|Google sign-in is not available on this domain/i)).toBeVisible({ timeout: 15000 });
    await expect(page.getByText(/Firebase: Error/i)).toHaveCount(0);
  });
});
