import { test, expect } from '@playwright/test';

test.describe('Sign in with SBF — Unified SBF Account Auth & Session UX', () => {
  test('Auth card renders Sign in with SBF and Create Free SBF Account buttons with zero third-party brands or jargon', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));

    await page.goto('/app');
    await expect(page.getByRole('heading', { name: /Welcome to Ummah Sync/i })).toBeVisible();

    const signinBtn = page.getByTestId('sbf-signin-btn');
    const signupBtn = page.getByTestId('sbf-signup-btn');
    await expect(signinBtn).toBeVisible();
    await expect(signinBtn).toBeEnabled();
    await expect(signinBtn).toContainText('Continue with SBF Account');
    await expect(signinBtn.locator('svg')).toBeVisible();

    await expect(signupBtn).toBeVisible();
    await expect(signupBtn).toBeEnabled();
    await expect(signupBtn).toContainText('Create Free SBF Account');
    await expect(signupBtn.locator('svg')).toBeVisible();

    // Plain-language explanation, zero OIDC/PKCE/JWT jargon, zero third-party brand buttons
    const bodyText = await page.locator('body').innerText();
    expect(bodyText).toContain('@git-pub.space');
    expect(bodyText).not.toMatch(/\b(OIDC|PKCE|JWT|Firebase|Continue with Google)\b/i);

    // Responsive check at 360px mobile viewport: zero horizontal overflow
    await page.setViewportSize({ width: 360, height: 780 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    expect(overflow).toBe(false);

    expect(pageErrors).toEqual([]);
  });

  test('Displays friendly inline error banners for cancelled or expired SBF sign-in callbacks', async ({ page }) => {
    await page.goto('/app?auth_error=access_denied');
    await expect(page.getByTestId('sbf-auth-error')).toBeVisible();
    await expect(page.getByTestId('sbf-auth-error')).toContainText(/Sign-in was cancelled/i);

    await page.goto('/app?auth_error=expired');
    await expect(page.getByTestId('sbf-auth-error')).toContainText(/session expired/i);

    await page.goto('/app?auth_error=invalid_issuer');
    await expect(page.getByTestId('sbf-auth-error')).toContainText(/stopped an unexpected sign-in response/i);
  });

  test('Signed-in SBF Account user menu displays profile info and signs out cleanly', async ({ page }) => {
    await page.goto('/app?demo=1');
    await page.getByTestId('e2e-demo-login').click();
    await expect(page.getByTestId('chat-list')).toBeVisible();

    // Open SBF Account user menu (works on both desktop and mobile)
    await page.locator('[data-testid="sbf-user-menu-btn"]:visible').first().click();
    await expect(page.getByTestId('sbf-account-popover')).toBeVisible();
    await expect(page.getByTestId('sbf-account-popover')).toContainText('saad@git-pub.space');

    // Sign out cleanly returns to the SBF Auth screen
    await page.getByTestId('sbf-menu-signout-btn').click();
    await expect(page.getByTestId('sbf-auth-page')).toBeVisible();
  });
});
