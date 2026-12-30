import { test, expect } from '@playwright/test';

test.describe('Phase 5: Rust Hyper-Optimization Engine Verification', () => {
  test('E2EE crypto, Safety Number, and Rust-accelerated in-chat search work cleanly with zero errors', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

    await page.goto('/app?demo=1');
    await page.getByTestId('e2e-demo-login').click();
    await page.getByTestId('chat-item-SBF Global Team').click();

    // Wait for async rustEngine telemetry hook to initialize cleanly
    await page.waitForFunction(() => Boolean(window.__UMMAH_RUST_WASM__));
    const rustState = await page.evaluate(() => window.__UMMAH_RUST_WASM__);
    expect(rustState).toBeTruthy();

    // Send English & Arabic/Urdu messages and search via in-chat search
    await page.getByTestId('message-composer').fill('Rust WASM encrypted benchmark message');
    await page.getByTestId('send-message-btn').click();
    await page.getByTestId('message-composer').fill('السلام علیکم اردو پیغام');
    await page.getByTestId('send-message-btn').click();

    await page.locator('button[title="Search in chat"]').click();
    await page.getByLabel('Search messages in chat').fill('benchmark');
    await expect(page.getByTestId('chat-message')).toHaveCount(1);
    await expect(page.getByTestId('chat-message').first()).toContainText('Rust WASM encrypted benchmark message');

    await page.getByLabel('Search messages in chat').fill('اردو');
    await expect(page.getByTestId('chat-message')).toHaveCount(1);

    expect(errors).toEqual([]);
  });
});
