import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const LIVE_URL = process.env.AUDIT_URL || 'https://ummah-sync.space';
const SHOT_DIR = 'test-results/live-audit';

// Network-dependent audit of the deployed site. Run explicitly with
// RUN_LIVE_AUDIT=1 npx playwright test tests/e2e/live-visual-audit.spec.js
const runLiveAudit = process.env.RUN_LIVE_AUDIT === '1';

const PAGES = [
  { slug: 'home', path: '/' },
  { slug: 'features', path: '/features' },
  { slug: 'security', path: '/security' },
  { slug: 'download', path: '/download' },
  { slug: 'faq', path: '/faq' },
  { slug: 'tech', path: '/tech' },
  { slug: 'contact', path: '/contact' },
  { slug: 'sitemap', path: '/sitemap' },
  { slug: 'legal', path: '/legal' },
  { slug: 'terms', path: '/legal/terms' },
  { slug: 'app-login', path: '/app' },
];

test.describe('Live Deployed UI/UX & Visual Audit on ummah-sync.space', () => {
  test.skip(!runLiveAudit, 'Set RUN_LIVE_AUDIT=1 to run the live deployed-site audit');
  test.beforeAll(() => {
    fs.mkdirSync(SHOT_DIR, { recursive: true });
  });

  test('audit every deployed page for visual layout, navbar overlap, broken images, overflow, and capture screenshots', async ({ page }, testInfo) => {
    test.setTimeout(180_000);
    const projectTag = testInfo.project.name.includes('mobile') ? 'mobile' : 'desktop';
    const findings = [];

    for (const p of PAGES) {
      const consoleErrors = [];
      const failedRequests = [];
      const onConsole = (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); };
      const onResp = (r) => { if (r.status() >= 400 && !r.url().includes('/api/webhooks')) failedRequests.push(`${r.status()} ${r.url()}`); };
      page.on('console', onConsole);
      page.on('response', onResp);

      await page.goto(`${LIVE_URL}${p.path}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForLoadState('load', { timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(250);

      const metrics = await page.evaluate(() => {
        const overflow = document.documentElement.scrollWidth - window.innerWidth;
        const nav = document.querySelector('nav.navbar');
        const h1 = document.querySelector('h1');
        const navBottom = nav ? nav.getBoundingClientRect().bottom : 0;
        const h1Top = h1 ? h1.getBoundingClientRect().top : 999;
        const badge = document.querySelector('.legal-badge, .hero-eyebrow');
        const badgeTop = badge ? badge.getBoundingClientRect().top : 999;
        const brokenImgs = Array.from(document.querySelectorAll('img'))
          .filter((img) => !img.complete || img.naturalWidth === 0)
          .map((img) => img.src);

        // Check buttons/links with potentially invisible text (same color & bg)
        const lowContrastBtns = Array.from(document.querySelectorAll('a.btn-primary, a.btn-secondary, a.btn-light, a.btn-outline, button.btn-primary, button.btn-secondary'))
          .map((el) => {
            const st = getComputedStyle(el);
            return { text: el.textContent?.trim(), color: st.color, bg: st.backgroundColor, rect: el.getBoundingClientRect() };
          })
          .filter((b) => b.rect.width > 0 && b.color === b.bg);

        return { overflow, navBottom, h1Top, badgeTop, brokenImgs, lowContrastBtns };
      });

      if (['home', 'features', 'download', 'contact', 'legal', 'app-login'].includes(p.slug)) {
        await page.screenshot({
          path: path.join(SHOT_DIR, `${projectTag}-${p.slug}.png`),
          fullPage: p.slug !== 'sitemap',
        });
      }

      page.off('console', onConsole);
      page.off('response', onResp);

      if (metrics.overflow > 1) findings.push(`[${projectTag}] ${p.path}: horizontal overflow ${metrics.overflow}px`);
      if (metrics.navBottom > 0 && metrics.h1Top < metrics.navBottom - 2) {
        findings.push(`[${projectTag}] ${p.path}: H1 (${Math.round(metrics.h1Top)}px) clipped under Navbar (${Math.round(metrics.navBottom)}px)`);
      }
      if (metrics.navBottom > 0 && metrics.badgeTop < metrics.navBottom + 4) {
        findings.push(`[${projectTag}] ${p.path}: Top badge (${Math.round(metrics.badgeTop)}px) clipped under Navbar (${Math.round(metrics.navBottom)}px)`);
      }
      if (metrics.brokenImgs.length) findings.push(`[${projectTag}] ${p.path}: broken images ${metrics.brokenImgs.join(', ')}`);
      if (metrics.lowContrastBtns.length) findings.push(`[${projectTag}] ${p.path}: invisible buttons ${JSON.stringify(metrics.lowContrastBtns)}`);
      if (consoleErrors.length) findings.push(`[${projectTag}] ${p.path}: console errors ${consoleErrors.join(' | ')}`);
      if (failedRequests.length) findings.push(`[${projectTag}] ${p.path}: failed requests ${failedRequests.join(' | ')}`);
    }

    console.log(`AUDIT_FINDINGS_${projectTag.toUpperCase()}:`, JSON.stringify(findings, null, 2));
    expect(findings, `UI/UX audit findings on ${LIVE_URL}`).toEqual([]);
  });
});
