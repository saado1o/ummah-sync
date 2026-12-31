import { test, expect } from '@playwright/test';

const ALL_PUBLIC_ROUTES = [
  { path: '/', heading: /Private Communal Messaging/i },
  { path: '/features', heading: /Everything You Need to Stay Connected Privately/i },
  { path: '/tech', heading: /How Ummah Sync Works/i },
  { path: '/security', heading: /Security Built on Trust/i },
  { path: '/faq', heading: /How can we help you/i },
  { path: '/download', heading: /Download Ummah Sync for iOS, Android, PC & Mac/i },
  { path: '/contact', heading: /Contact/i },
  { path: '/legal', heading: /Legal, Privacy & Governance Hub/i },
  { path: '/legal/terms', heading: /^Terms of Service$/i },
  { path: '/legal/privacy', heading: /^Privacy Policy$/i },
  { path: '/legal/cookies', heading: /Cookie & Local Storage Policy/i },
  { path: '/legal/acceptable-use', heading: /Acceptable Use, Safety & Moderation Policy/i },
  { path: '/legal/ai-policy', heading: /Pak-LLM AI Usage, Ethics & Privacy Policy/i },
  { path: '/legal/intellectual-property', heading: /Intellectual Property & DMCA Policy/i },
  { path: '/legal/law-enforcement', heading: /Law Enforcement & Transparency Guidelines/i },
];

test.describe('Phase 2: Website Upgrade, SBF Consultancy (Pvt.) Ltd. Footer & Legal Pages', () => {
  test('all public, product, and legal routes render cleanly with SBF Consultancy (Pvt.) Ltd. footer and zero Gemini mentions', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    for (const route of ALL_PUBLIC_ROUTES) {
      await page.goto(route.path);
      await expect(page.locator('h1').first()).toContainText(route.heading);

      // Verify SBF Consultancy (Pvt.) Ltd. attribution & website link in footer
      const footer = page.locator('footer');
      await expect(footer).toContainText('This is a project of SBF Consultancy (Pvt.) Ltd.');
      await expect(footer.locator('a[href="https://sbf-consultancy.net"]').first()).toBeVisible();
      await expect(footer.locator('a[aria-label="LinkedIn"]')).toBeVisible();
      await expect(footer.locator('a[aria-label="GitHub"]')).toBeVisible();
      await expect(footer.locator('a[aria-label="X (Twitter)"]')).toBeVisible();

      // Zero Gemini leaks outside the AI policy explanation mentioning what we do NOT use
      if (route.path !== '/legal/ai-policy') {
        const bodyText = await page.locator('body').innerText();
        expect(bodyText.toLowerCase()).not.toContain('gemini 2.0');
      }
    }

    expect(errors).toEqual([]);
  });

  test('FAQ search and category filter work dynamically', async ({ page }) => {
    await page.goto('/faq');
    const search = page.getByLabel('Search FAQ');
    await search.fill('Pak-LLM');
    await expect(page.locator('.faq-question')).toHaveCount(6);
    await page.getByRole('button', { name: 'Pak-LLM AI', exact: true }).click();
    await expect(page.locator('.faq-question')).toHaveCount(3);
    await expect(page.locator('.faq-list')).toContainText('Pak-LLM AI');
  });

  test('Download page displays iOS, Android, PC (Windows), Mac (macOS), and Web/PWA', async ({ page }) => {
    await page.goto('/download');
    await expect(page.getByTestId('platform-windows')).toBeVisible();
    await expect(page.getByTestId('platform-macos')).toBeVisible();
    await expect(page.getByTestId('platform-android')).toBeVisible();
    await expect(page.getByTestId('platform-ios')).toBeVisible();
    await expect(page.getByTestId('platform-web')).toBeVisible();
  });

  test('Auth screen (/app) displays Terms, Privacy, and Pak-LLM AI Policy consent links', async ({ page }) => {
    await page.goto('/app');
    await expect(page.locator('a[href="/legal/terms"]')).toBeVisible();
    await expect(page.locator('a[href="/legal/privacy"]')).toBeVisible();
    await expect(page.locator('a[href="/legal/ai-policy"]')).toBeVisible();
  });
});
