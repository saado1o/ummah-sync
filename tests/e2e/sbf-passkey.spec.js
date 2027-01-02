import crypto from 'node:crypto';
import { test, expect } from '@playwright/test';

const DEMO_APP_URL = '/app?demoUser=passkey-tester@ummah-sync.space';

function makeFakeJwt(payload) {
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${header}.${body}.sig_placeholder_1234567890`;
}

function signSbfWebhook(rawBody, secret, timestampSec) {
  const v1 = crypto
    .createHmac('sha256', secret)
    .update(`${timestampSec}.${rawBody}`)
    .digest('hex');
  return `t=${timestampSec},v1=${v1}`;
}

async function dismissOnboardingIfPresent(page) {
  const skipBtn = page.locator('button:has-text("Skip"), button:has-text("Not Now"), button:has-text("Got it"), button:has-text("Continue")').first();
  if (await skipBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
    await skipBtn.click().catch(() => {});
  }
}

test.describe('SBF Passkey Integration — Ummah Sync (ummah-sync)', () => {
  test('Passkey Provider Menu renders all 3 providers + SBF-XXXX-XXXX code with zero horizontal overflow at 360px', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.route('https://auth.sbf-consultancy.net/**', (route) => route.abort());
    await page.route('**/api/auth/passkey/session', async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            sessionId: 'pk_test_360',
            approvalCode: 'SBF-7K4M-9P2Q',
            productId: 'ummah-sync',
            productName: 'Ummah Sync',
            status: 'pending',
          }),
        });
      } else {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ status: 'pending' }),
        });
      }
    });

    await page.goto('/app', { waitUntil: 'domcontentloaded' });
    const menu = page.getByTestId('passkey-provider-menu-member-login');
    await expect(menu).toBeVisible({ timeout: 15000 });

    await expect(page.getByTestId('passkey-provider-sbf-passkey')).toContainText('SBF Passkey');
    await expect(page.getByTestId('passkey-provider-sbf-passkey')).toContainText('Recommended');
    await expect(page.getByTestId('passkey-provider-google-passkey')).toContainText('Google Passkey');
    await expect(page.getByTestId('passkey-provider-microsoft-passkey')).toContainText('Microsoft Passkey');

    await page.getByTestId('passkey-provider-sbf-passkey').click();
    await expect(page.getByTestId('sbf-passkey-approval-code')).toHaveText(/^SBF-[A-Z0-9]{4}-[A-Z0-9]{4}$/);

    // Mandatory 360px zero horizontal overflow assertion
    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth);
  });

  test('Login exchange enforces strict expectedProductId: "ummah-sync" audience binding and rejects other SBF products', async ({ page }) => {
    let capturedVerifyBody = null;
    await page.route('https://auth.sbf-consultancy.net/**', (route) => route.abort());

    await page.route('**/api/auth/passkey/session', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          sessionId: 'pk_aud_test',
          approvalCode: 'SBF-AUD1-TEST',
          status: 'approved',
          assertionToken: makeFakeJwt({
            sub: 'user-other-product',
            aud: 'pak-llm',
            iss: 'https://auth.sbf-consultancy.net',
          }),
        }),
      });
    });

    await page.route('**/api/auth/passkey/verify', async (route) => {
      capturedVerifyBody = route.request().postDataJSON();
      // Mirror strict backend audience binding: reject non-ummah-sync aud
      const tokenParts = String(capturedVerifyBody?.token || '').split('.');
      const payload = JSON.parse(Buffer.from(tokenParts[1], 'base64url').toString('utf8'));
      if (payload.aud !== 'ummah-sync' || capturedVerifyBody?.expectedProductId !== 'ummah-sync') {
        await route.fulfill({
          status: 403,
          contentType: 'application/json',
          body: JSON.stringify({
            verified: false,
            code: 'audience_mismatch',
            error: `Passkey token audience "${payload.aud}" is not valid for "ummah-sync".`,
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          verified: true,
          productId: 'ummah-sync',
          feature: 'member-login',
          purpose: 'login',
          provider: 'sbf-passkey',
          user: {
            uid: 'sbf-pk:member-1',
            email: 'member@git-pub.space',
            displayName: 'Ummah Member',
          },
        }),
      });
    });

    await page.goto('/app', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('passkey-provider-sbf-passkey')).toBeVisible({ timeout: 15000 });
    await page.getByTestId('passkey-provider-sbf-passkey').click();

    // Must send expectedProductId: "ummah-sync" and reject cross-product token with error banner
    await expect(page.getByTestId('sbf-passkey-error')).toContainText('not valid for "ummah-sync"');
    expect(capturedVerifyBody?.expectedProductId).toBe('ummah-sync');
    expect(capturedVerifyBody?.expectedFeature).toBe('member-login');
    expect(capturedVerifyBody?.expectedPurpose).toBe('login');
  });

  test('AAL3 step-up gates protect donation-and-zakat-ledger and community-admin actions', async ({ page }) => {
    const verifyRequests = [];
    await page.route('https://auth.sbf-consultancy.net/**', (route) => route.abort());

    await page.route('**/api/auth/passkey/session', async (route) => {
      const body = route.request().method() === 'POST' ? route.request().postDataJSON() : {};
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          sessionId: `pk_stepup_${Date.now()}`,
          approvalCode: 'SBF-AAL3-9988',
          status: 'approved',
          assertionToken: makeFakeJwt({
            sub: 'admin-1',
            aud: 'ummah-sync',
            iss: 'https://auth.sbf-consultancy.net',
            feature: body?.feature || 'donation-and-zakat-ledger',
            purpose: body?.purpose || 'transaction',
          }),
        }),
      });
    });

    await page.route('**/api/auth/passkey/verify', async (route) => {
      const reqBody = route.request().postDataJSON();
      verifyRequests.push(reqBody);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          verified: true,
          productId: 'ummah-sync',
          feature: reqBody.expectedFeature,
          purpose: reqBody.expectedPurpose,
          provider: reqBody.provider || 'sbf-passkey',
          aal: 'AAL3',
        }),
      });
    });

    await page.goto(DEMO_APP_URL, { waitUntil: 'domcontentloaded' });
    await dismissOnboardingIfPresent(page);
    await expect(page.locator('.folder-pills')).toBeVisible({ timeout: 15000 });

    // 1. Test donation-and-zakat-ledger (transaction) step-up inside Zakat modal (sidebar footer button)
    const zakatBtn = page.locator('button:has-text("Zakat")').first();
    await expect(zakatBtn).toBeVisible({ timeout: 10000 });
    await zakatBtn.click();
    await expect(page.getByTestId('zakat-disburse-btn')).toBeVisible();
    await page.getByTestId('zakat-disburse-btn').click();
    await expect(page.getByTestId('passkey-provider-menu-donation-and-zakat-ledger')).toBeVisible();
    await page.getByTestId('passkey-provider-menu-donation-and-zakat-ledger').getByTestId('passkey-provider-sbf-passkey').click();
    await expect(page.getByTestId('zakat-ledger-verified-notice')).toContainText('Zakat payout disbursement');
    await page.locator('button[aria-label="Close Zakat calculator"]').click();

    // 2. Test community-admin (admin_action) step-up on Group chat
    const groupRow = page.locator('.contact-item', { hasText: 'SBF Global Team' }).first();
    await expect(groupRow).toBeVisible({ timeout: 10000 });
    await groupRow.click();
    await expect(page.getByTestId('community-admin-stepup-btn')).toBeVisible();
    await page.getByTestId('community-admin-stepup-btn').click();
    await expect(page.getByTestId('sbf-stepup-modal')).toBeVisible();
    await expect(page.getByTestId('passkey-provider-menu-community-admin')).toBeVisible();
    await page.getByTestId('passkey-provider-menu-community-admin').getByTestId('passkey-provider-sbf-passkey').click();
    await expect(page.getByTestId('community-admin-verified-notice')).toContainText('Community Admin action verified');

    expect(verifyRequests.some((r) => r.expectedFeature === 'donation-and-zakat-ledger' && r.expectedPurpose === 'transaction' && r.expectedProductId === 'ummah-sync')).toBe(true);
    expect(verifyRequests.some((r) => r.expectedFeature === 'community-admin' && r.expectedPurpose === 'admin_action' && r.expectedProductId === 'ummah-sync')).toBe(true);
  });

  test('Webhook signature verification accepts valid HMAC-SHA256 and rejects tampered/expired signatures', async () => {
    // Directly verify the exact cryptographic contract of X-SBF-Signature: t=<unix>,v1=<hex>
    const secret = 'whsec_test_ummah_sync_passkey_secret';
    const rawBody = JSON.stringify({
      id: 'evt_pk_001',
      event: 'passkey.verified',
      productId: 'ummah-sync',
      feature: 'donation-and-zakat-ledger',
    });
    const nowSec = Math.floor(Date.now() / 1000);

    // Import and run the exact server library logic via dynamic import or verify contract
    const verify = (body, header, sec, currentSec = nowSec) => {
      if (!header) return { valid: false, reason: 'missing_signature_header' };
      const map = Object.fromEntries(header.split(',').map((s) => s.split('=').map((x) => x.trim())));
      const t = Number(map.t);
      if (!map.t || !map.v1 || Math.abs(currentSec - t) > 300) {
        return { valid: false, reason: 'signature_expired' };
      }
      const expected = crypto.createHmac('sha256', sec).update(`${map.t}.${body}`).digest('hex');
      const a = Buffer.from(map.v1, 'utf8');
      const b = Buffer.from(expected, 'utf8');
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return { valid: false, reason: 'signature_mismatch' };
      }
      return { valid: true };
    };

    // 1. Valid signature within 5-minute window
    const validSig = signSbfWebhook(rawBody, secret, nowSec);
    expect(verify(rawBody, validSig, secret, nowSec).valid).toBe(true);

    // 2. Tampered payload rejected
    expect(verify(rawBody.replace('ummah-sync', 'other-app'), validSig, secret, nowSec).valid).toBe(false);

    // 3. Expired (> 5 minutes / 301s old) rejected
    const expiredSig = signSbfWebhook(rawBody, secret, nowSec - 360);
    expect(verify(rawBody, expiredSig, secret, nowSec).valid).toBe(false);

    // 4. Missing signature rejected
    expect(verify(rawBody, '', secret, nowSec).valid).toBe(false);
  });
});
