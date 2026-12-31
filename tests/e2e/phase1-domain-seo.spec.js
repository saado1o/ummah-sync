import { test, expect } from '@playwright/test';

test.describe('Phase 1: ummah-sync.space Domain, SEO/GEO/AEO & Harness', () => {
  test('homepage loads with zero console/page errors and canonical ummah-sync.space metadata', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto('/');
    await expect(page).toHaveTitle(/Ummah Sync/i);

    const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
    expect(canonical).toBe('https://ummah-sync.space/');

    const ogUrl = await page.locator('meta[property="og:url"]').getAttribute('content');
    expect(ogUrl).toBe('https://ummah-sync.space/');

    const html = await page.content();
    expect(html).not.toContain('ummah-sync.vercel.app');
    expect(html.toLowerCase()).not.toContain('gemini');
    expect(html).toContain('Pak-LLM AI');
    expect(html).toContain('SBF Consultancy (Pvt.) Ltd.');

    // Verify JSON-LD structured data parses cleanly
    const ldJsonText = await page.locator('script[type="application/ld+json"]').first().textContent();
    const ldJson = JSON.parse(ldJsonText || '{}');
    expect(ldJson['@graph']).toBeTruthy();
    expect(JSON.stringify(ldJson)).toContain('https://ummah-sync.space');
    expect(JSON.stringify(ldJson)).toContain('SBF Consultancy (Pvt.) Ltd.');

    expect(errors).toEqual([]);
  });

  test('robots.txt, sitemap.xml, llms.txt, and manifest.json serve valid ummah-sync.space metadata', async ({ request }) => {
    const robots = await request.get('/robots.txt');
    expect(robots.status()).toBe(200);
    const robotsText = await robots.text();
    expect(robotsText).toContain('https://ummah-sync.space/sitemap.xml');
    expect(robotsText).not.toContain('ummah-sync.vercel.app');

    const sitemap = await request.get('/sitemap.xml');
    expect(sitemap.status()).toBe(200);
    const sitemapText = await sitemap.text();
    expect(sitemapText).toContain('https://ummah-sync.space/');
    expect(sitemapText).toContain('https://ummah-sync.space/legal/terms');
    expect(sitemapText).toContain('https://ummah-sync.space/legal/privacy');
    expect(sitemapText).toContain('https://ummah-sync.space/download');
    expect(sitemapText).not.toContain('ummah-sync.vercel.app');

    const llms = await request.get('/llms.txt');
    expect(llms.status()).toBe(200);
    const llmsText = await llms.text();
    expect(llmsText).toContain('https://ummah-sync.space/');
    expect(llmsText).toContain('Pak-LLM AI');
    expect(llmsText).toContain('SBF Consultancy (Pvt.) Ltd.');
    expect(llmsText.toLowerCase()).not.toContain('gemini');

    const manifest = await request.get('/manifest.json');
    expect(manifest.status()).toBe(200);
    const manifestJson = await manifest.json();
    expect(manifestJson.short_name).toBe('Ummah Sync');
    expect(manifestJson.start_url).toBe('/app');
  });
});
