import { test, expect } from '@playwright/test';

test.describe('Phase 6: Multi-Platform Native Apps (iOS, Android, PC, Mac) & Download Hub', () => {
  test('Download page lists all 5 platforms in plain English with zero internal stack leaks or console errors', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

    await page.goto('/download');
    await expect(page.locator('h1')).toContainText(/Download Ummah Sync for iOS, Android, PC & Mac/i);

    await expect(page.getByTestId('platform-windows')).toContainText(/Windows Desktop App/i);
    await expect(page.getByTestId('platform-macos')).toContainText(/Mac Desktop App/i);
    await expect(page.getByTestId('platform-android')).toContainText(/Android App/i);
    await expect(page.getByTestId('platform-ios')).toContainText(/iPhone & iPad/i);
    await expect(page.getByTestId('platform-web')).toContainText(/Launch Web App/i);

    // Ensure no internal architecture / repo details leak on the Download page
    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toMatch(/Tauri|Capacitor|Rust WASM|github\.com\/saado1o/i);

    // Clicking Add to Home Screen shows helpful status without crashing
    await page.getByRole('button', { name: /Add to Home Screen/i }).click();
    await expect(page.getByTestId('platform-web')).toContainText(/Add to Home Screen|added to your device/i);

    // Footer SBF Consultancy (Pvt.) Ltd. check
    await expect(page.locator('footer')).toContainText('This is a project of SBF Consultancy (Pvt.) Ltd.');
    expect(errors).toEqual([]);
  });
});
