import { test, expect } from '@playwright/test';

const DEMO_APP_URL = '/app?demoUser=biz-owner@ummah-sync.space';

async function dismissOnboardingIfPresent(page) {
  const skipBtn = page.locator('button:has-text("Skip"), button:has-text("Not Now"), button:has-text("Got it"), button:has-text("Continue")').first();
  if (await skipBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
    await skipBtn.click().catch(() => {});
  }
}

test.describe('Starred Modal Fix, Scrollbar Polish, Pak-LLM Business AI Agent & Swich Checkout', () => {
  test('Star button opens crisp unblurred Starred Messages modal and hides ugly folder-pills scrollbar', async ({ page }) => {
    await page.goto(DEMO_APP_URL);
    await dismissOnboardingIfPresent(page);
    await expect(page.locator('.folder-pills')).toBeVisible({ timeout: 15000 });

    // 1. Verify ugly Windows horizontal scrollbar is hidden on .folder-pills
    const scrollbarWidth = await page.locator('.folder-pills').evaluate((el) => {
      const style = window.getComputedStyle(el);
      return style.scrollbarWidth;
    });
    expect(scrollbarWidth).toBe('none');

    // 2. Verify Business Suite is prominently visible in both rail and header
    await expect(page.getByTestId('open-business-suite-btn')).toBeVisible();
    const isDesktop = (page.viewportSize()?.width || 1280) >= 768;
    if (isDesktop) {
      await expect(page.getByTestId('rail-business-suite-btn')).toBeVisible();
    }

    // 3. Star a message and click Starred Messages button
    const starBtn = page.locator('button[title="Star"], button[aria-label*="Star"]').first();
    if (await starBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
      await starBtn.click();
    }

    if (isDesktop) {
      await page.getByTestId('starred-messages-btn').click();
      // Crucial regression check: ONLY ONE .modal-overlay must exist (never a second overlay blurring it!)
      await expect(page.locator('.modal-overlay')).toHaveCount(1);
      const modal = page.getByTestId('starred-modal');
      await expect(modal).toBeVisible();

      const modalFilter = await modal.evaluate((el) => window.getComputedStyle(el).filter);
      expect(modalFilter).toBe('none');

      // Close cleanly via button
      await page.getByTestId('close-starred-modal-btn').click();
      await expect(modal).toBeHidden();
    }
  });

  test('Business Suite AI Customer Agent trains knowledge base and responds in Live Sandbox via Pak-LLM AI', async ({ page }) => {
    await page.goto(DEMO_APP_URL);
    await dismissOnboardingIfPresent(page);
    await expect(page.getByTestId('open-business-suite-btn')).toBeVisible({ timeout: 15000 });

    const isDesktop = (page.viewportSize()?.width || 1280) >= 768;
    if (isDesktop) {
      await page.getByTestId('rail-business-suite-btn').click();
    } else {
      await page.getByTestId('open-business-suite-btn').click();
    }

    await expect(page.getByTestId('business-suite-modal')).toBeVisible();
    await expect(page.getByTestId('biz-panel-ai-agent')).toBeVisible();

    // Train a new FAQ snippet
    await page.getByTestId('ai-kb-title-input').fill('Same-Day Delivery');
    await page.getByTestId('ai-kb-content-input').fill('We offer same-day delivery across Karachi for orders before 4 PM.');
    await page.getByTestId('ai-kb-add-btn').click();
    await expect(page.getByTestId('biz-feedback')).toContainText('Same-Day Delivery');

    // Save training
    await page.getByTestId('ai-agent-save-btn').click();
    await expect(page.getByTestId('biz-feedback')).toContainText('Saved Pak-LLM Business AI Agent');

    // Live Test Sandbox query
    await page.getByTestId('ai-sandbox-input').fill('Do you offer same-day delivery in Karachi?');
    await page.getByTestId('ai-sandbox-send-btn').click();
    await expect(page.getByTestId('ai-sandbox-messages')).toContainText('Do you offer same-day delivery in Karachi?');
    // Wait for assistant reply to populate
    await expect(page.locator('.ai-sandbox-msg.assistant').nth(1)).not.toContainText('Thinking', { timeout: 15000 });
    const replyText = await page.locator('.ai-sandbox-msg.assistant').nth(1).innerText();
    expect(replyText.trim().length).toBeGreaterThan(20);
  });

  test('Swich Checkout page, Payment Terms, Refund Policy, and Footer links work cleanly', async ({ page }) => {
    // Mock Swich checkout API on static Vite dev/preview server
    await page.route('**/api/payments/swich/checkout', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'pending_gateway_activation',
          gateway: 'Swich',
          orderRef: 'US-SWICH-TEST123',
          message: 'Your Ummah Sync Business order reservation is saved. Live Swich checkout is finalizing merchant activation.',
        }),
      });
    });

    await page.goto('/checkout');
    await expect(page.getByTestId('swich-checkout-page')).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('swich-partner-banner')).toContainText('Swich');
    await expect(page.getByTestId('plan-card-pro_ai')).toContainText('PKR 3,999');

    // Select RAAST payment method & submit reservation
    await page.getByTestId('swich-method-raast').click();
    await page.getByTestId('checkout-name-input').fill('Noor Halal Foods');
    await page.getByTestId('checkout-email-input').fill('owner@noorhalal.pk');
    await page.getByTestId('checkout-phone-input').fill('+92 300 1234567');
    await page.getByTestId('swich-checkout-submit-btn').click();
    await expect(page.getByTestId('swich-checkout-result')).toContainText('US-SWICH-TEST123');

    // Verify footer links to Payment Terms & Refund Policy
    const footer = page.locator('footer');
    await expect(footer.locator('a[href="/legal/payment-terms"]')).toBeVisible();
    await expect(footer.locator('a[href="/legal/refund-policy"]')).toBeVisible();

    // Navigate to Payment & Billing Terms
    await page.goto('/legal/payment-terms');
    await expect(page.locator('h1')).toContainText('Payment & Billing Terms');
    await expect(page.locator('body')).toContainText('Swich');

    // Navigate to Refund & Cancellation Policy
    await page.goto('/legal/refund-policy');
    await expect(page.locator('h1')).toContainText('Refund & Cancellation Policy');
    await expect(page.locator('body')).toContainText('7 calendar days');
  });
});
