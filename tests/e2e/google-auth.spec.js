import { test, expect } from '@playwright/test';

test.describe('Unified Auth: Sign in with SBF + Firebase email/phone/Google', () => {
  test('Minimal auth card shows one combined SBF button with the SBF logo and keeps other options available', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));

    await page.goto('/app');
    await expect(page.getByRole('heading', { name: /Welcome to Ummah Sync/i })).toBeVisible();

    // One combined SBF Account button handles both sign-in and sign-up.
    const sbfButtons = page.getByTestId('sbf-signin-btn');
    await expect(sbfButtons).toHaveCount(1);
    await expect(sbfButtons).toBeVisible();
    await expect(sbfButtons).toBeEnabled();
    await expect(sbfButtons).toContainText('Continue with SBF Account');
    await expect(sbfButtons.locator('img.sbf-btn-logo')).toBeVisible();
    await expect(page.getByTestId('sbf-signup-btn')).toHaveCount(0);
    await expect(page.locator('img.sbf-auth-sbf-wordmark')).toBeVisible();

    // Default view stays minimal; other methods are one clean tap away.
    await expect(page.getByPlaceholder('Email Address')).toHaveCount(0);
    const otherToggle = page.getByTestId('more-auth-options-toggle');
    await expect(otherToggle).toBeVisible();
    await otherToggle.click();

    // Firebase email, phone + PIN and Google options stay available alongside SBF.
    await expect(page.getByPlaceholder('Email Address')).toBeVisible();
    await expect(page.getByTestId('email-auth-submit')).toContainText('Login with Email');
    await expect(page.getByRole('tab', { name: 'Phone + PIN' })).toBeVisible();

    // Google sign-in button is visible on the web with its mark.
    const googleBtn = page.getByTestId('google-auth-btn');
    await expect(googleBtn).toBeVisible();
    await expect(googleBtn).toBeEnabled();
    await expect(googleBtn).toContainText('Continue with Google');
    await expect(googleBtn.locator('svg')).toBeVisible();
    await expect(page.getByText(/Sign in or create your Ummah Sync account with Google/i)).toBeVisible();

    // Email register mode remains usable and does not hide Google.
    await page.getByText('Need an account? Register here').click();
    await expect(page.getByTestId('email-auth-submit')).toContainText('Register with Email');
    await expect(googleBtn).toBeVisible();

    // Phone + PIN mode remains usable and does not hide Google.
    await page.getByRole('tab', { name: 'Phone + PIN' }).click();
    await expect(page.getByPlaceholder('Phone Number (e.g. +923001234567)')).toBeVisible();
    await expect(page.getByTestId('phone-auth-submit')).toContainText('Register with Phone + PIN');
    await expect(googleBtn).toBeVisible();

    const bodyText = await page.locator('body').innerText();
    expect(bodyText).toContain('@git-pub.space');
    expect(bodyText).not.toMatch(/\b(OIDC|PKCE|JWT|Firebase)\b/i);

    // Responsive check at 360px mobile viewport: zero horizontal overflow
    await page.setViewportSize({ width: 360, height: 800 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    expect(overflow).toBe(false);

    expect(pageErrors).toEqual([]);
  });

  test('Google button opens the Firebase OAuth popup and handles cancellation with a friendly message', async ({ page, context }) => {
    await page.goto('/app');
    await page.getByTestId('more-auth-options-toggle').click();
    const googleBtn = page.getByTestId('google-auth-btn');
    await expect(googleBtn).toBeVisible();

    const popupPromise = context.waitForEvent('page', { timeout: 20000 });
    await googleBtn.click();
    const popup = await popupPromise;
    await popup
      .waitForURL(/firebaseapp\.com\/__\/auth\/handler|accounts\.google\.com/, { timeout: 25000 })
      .catch(() => {});
    expect(popup.url()).toMatch(/firebaseapp\.com\/__\/auth\/handler|accounts\.google\.com/);
    await popup.close();

    await expect(page.getByText(/Google sign-in was cancelled\.|Google sign-in is not available on this domain/i)).toBeVisible({ timeout: 20000 });
    await expect(page.getByText(/Firebase: Error/i)).toHaveCount(0);
  });

  test('Displays friendly inline error banners for cancelled or expired SBF sign-in callbacks', async ({ page }) => {
    await page.goto('/app?auth_error=access_denied');
    await expect(page.getByTestId('sbf-auth-error')).toBeVisible();
    await expect(page.getByTestId('sbf-auth-error')).toContainText(/Sign-in was cancelled/i);

    await page.goto('/app?auth_error=expired');
    await expect(page.getByTestId('sbf-auth-error')).toContainText(/session expired/i);

    await page.goto('/app?auth_error=invalid_issuer');
    await expect(page.getByTestId('sbf-auth-error')).toContainText(/stopped an unexpected sign-in response/i);

    await page.goto('/app?auth_error=token_exchange_failed');
    await expect(page.getByTestId('sbf-auth-error')).toContainText(/could not finish signing you in/i);
  });

  test('Hydrates a signed-in SBF BFF session into the chat app', async ({ page }) => {
    await page.route('**/api/auth/session', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          authenticated: true,
          user: {
            uid: 'sbf_session_test_user',
            sub: 'sbf_session_test_user',
            email: 'member@git-pub.space',
            displayName: 'SBF Session Member',
            photoURL: '',
            emailVerified: true,
            provider: 'sbf-account',
          },
        }),
      });
    });

    await page.goto('/app');
    await expect(page.getByTestId('chat-list')).toBeVisible();
    await expect(page.locator('[data-testid="sbf-user-menu-btn"]:visible').first()).toBeVisible();
    await expect(page.getByTestId('sbf-auth-page')).toHaveCount(0);
  });

  test('Signed-in user menu displays profile info and signs out cleanly', async ({ page }) => {
    await page.goto('/app?demo=1');
    await page.getByTestId('e2e-demo-login').click();
    await expect(page.getByTestId('chat-list')).toBeVisible();

    await page.locator('[data-testid="sbf-user-menu-btn"]:visible').first().click();
    await expect(page.getByTestId('sbf-account-popover')).toBeVisible();
    await expect(page.getByTestId('sbf-account-popover')).toContainText('saad@git-pub.space');

    await page.getByTestId('sbf-menu-signout-btn').click();
    await expect(page.getByTestId('sbf-auth-page')).toBeVisible();
  });
});
