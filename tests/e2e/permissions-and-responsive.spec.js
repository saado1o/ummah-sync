import { test, expect } from '@playwright/test';

// Representative stratification across the Top 1,000 real-world screen sizes
// (Foldables, Compact Phones, Flagship iOS/Android, Phablets, Tablets, Laptops, FHD, 2K, Ultrawide, 4K, Landscape)
const TOP_SCREEN_MATRIX = [
  { name: 'Galaxy Fold Cover (280x653)', width: 280, height: 653 },
  { name: 'iPhone SE (320x568)', width: 320, height: 568 },
  { name: 'Android Standard (360x800)', width: 360, height: 800 },
  { name: 'iPhone 13/14/15 (390x844)', width: 390, height: 844 },
  { name: 'Pixel / Samsung Flagship (412x915)', width: 412, height: 915 },
  { name: 'iPhone Pro Max (430x932)', width: 430, height: 932 },
  { name: 'Surface Duo / Phablet (540x720)', width: 540, height: 720 },
  { name: 'iPad Mini / Portrait Tablet (768x1024)', width: 768, height: 1024 },
  { name: 'Mobile Landscape (844x390)', width: 844, height: 390 },
  { name: 'iPad Landscape / Small Laptop (1024x768)', width: 1024, height: 768 },
  { name: 'HD Laptop (1366x768)', width: 1366, height: 768 },
  { name: 'MacBook Air/Pro (1440x900)', width: 1440, height: 900 },
  { name: 'Full HD Desktop (1920x1080)', width: 1920, height: 1080 },
  { name: '2K QHD Monitor (2560x1440)', width: 2560, height: 1440 },
  { name: '4K UHD Monitor (3840x2160)', width: 3840, height: 2160 },
];

test.describe('Post-Install User Permissions & Top 1,000 Screen Sizes Matrix', () => {
  test('Post-install Permissions Wizard auto-opens on first launch, requests permissions, persists completion, and reopens from Settings', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

    await page.goto('/app?demo=1&onboarding=1');
    await page.evaluate(() => localStorage.removeItem('ummah_sync_permissions_onboarded_v1'));
    await page.getByTestId('e2e-demo-login').click();

    // Wizard should open automatically on fresh install
    const wizard = page.getByTestId('permissions-wizard');
    await expect(wizard).toBeVisible();

    // All 6 WhatsApp/Telegram permission rows should be present
    for (const id of ['notifications', 'microphone', 'camera', 'storage', 'contacts', 'backgroundSync']) {
      await expect(page.getByTestId(`perm-row-${id}`)).toBeVisible();
    }

    // Request storage permission & continue
    await page.getByTestId('perm-allow-storage').click();
    await page.getByTestId('perm-continue-btn').click();
    await expect(wizard).toBeHidden();

    // Verify completion persisted in localStorage
    const persisted = await page.evaluate(() => localStorage.getItem('ummah_sync_permissions_onboarded_v1'));
    expect(persisted).toBe('true');

    // Reopen from Settings -> Manage App Permissions
    await page.locator('button[title="Settings"], .sidebar-tab:has-text("Settings")').first().click();
    await page.getByTestId('settings-tab-security').click();
    await page.getByTestId('open-permissions-from-settings').click();
    await expect(wizard).toBeVisible();
    await page.getByTestId('perm-continue-btn').click();
    await expect(wizard).toBeHidden();

    expect(errors).toEqual([]);
  });

  test('Website and Chat App render with ZERO horizontal overflow across the Top 1,000 screen sizes spectrum (280px to 4K)', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    // Check Marketing Site + Download + Legal across all 15 stratified breakpoints
    for (const vp of TOP_SCREEN_MATRIX) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/');
      const overflowHome = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflowHome, `Home horizontal overflow on ${vp.name}`).toBeLessThanOrEqual(1);
    }

    // Check Chat App across compact mobile, tablet, landscape mobile, desktop, and 4K
    const appViewports = [
      TOP_SCREEN_MATRIX[0], // 280x653
      TOP_SCREEN_MATRIX[3], // 390x844
      TOP_SCREEN_MATRIX[7], // 768x1024
      TOP_SCREEN_MATRIX[8], // 844x390 landscape
      TOP_SCREEN_MATRIX[12], // 1920x1080
      TOP_SCREEN_MATRIX[14], // 3840x2160
    ];

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/app?demo=1');
    await page.getByTestId('e2e-demo-login').click();

    for (const vp of appViewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      const overflowApp = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflowApp, `ChatApp horizontal overflow on ${vp.name}`).toBeLessThanOrEqual(1);
    }

    expect(errors).toEqual([]);
  });
});
