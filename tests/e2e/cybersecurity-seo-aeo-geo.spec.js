import { test, expect } from '@playwright/test';

test.describe('NIST/OWASP 2026 Cybersecurity & 2026 SEO/AEO/GEO Compliance', () => {
  test('RFC 9116 security.txt, robots.txt (2026 AI crawlers + /admin disallow), sitemap.xml, llms.txt & llms-full.txt', async ({ request }) => {
    // 1. RFC 9116 security.txt
    const secRes = await request.get('/.well-known/security.txt');
    expect(secRes.status()).toBe(200);
    const secTxt = await secRes.text();
    expect(secTxt).toContain('Contact: mailto:saad@sbf-consultancy.net');
    expect(secTxt).toContain('Canonical: https://ummah-sync.space/.well-known/security.txt');
    expect(secTxt).toContain('Policy: https://ummah-sync.space/security');

    // 2. robots.txt — 2026 search/AEO/GEO crawlers + strict /admin & /api/ disallow
    const robRes = await request.get('/robots.txt');
    expect(robRes.status()).toBe(200);
    const robTxt = await robRes.text();
    expect(robTxt).toContain('Disallow: /admin');
    expect(robTxt).toContain('Disallow: /api/');
    expect(robTxt).toContain('OAI-SearchBot');
    expect(robTxt).toContain('Claude-SearchBot');
    expect(robTxt).toContain('PerplexityBot');
    expect(robTxt).toContain('Googlebot');
    expect(robTxt).toContain('Bingbot');
    expect(robTxt).toContain('Applebot');
    expect(robTxt).toContain('Sitemap: https://ummah-sync.space/sitemap.xml');

    // 3. sitemap.xml — updated 2026-12-31, includes /data-deletion, excludes /admin
    const smRes = await request.get('/sitemap.xml');
    expect(smRes.status()).toBe(200);
    const smXml = await smRes.text();
    expect(smXml).toContain('https://ummah-sync.space/data-deletion');
    expect(smXml).toContain('2026-12-31');
    expect(smXml).not.toContain('/admin');

    // 4. llms.txt & llms-full.txt — GEO/AEO canonical discovery
    const llmsRes = await request.get('/llms.txt');
    expect(llmsRes.status()).toBe(200);
    const llmsTxt = await llmsRes.text();
    expect(llmsTxt).toContain('SBF Consultancy (Pvt.) Ltd.');
    expect(llmsTxt).toContain('https://ummah-sync.space/llms-full.txt');

    const llmsFullRes = await request.get('/llms-full.txt');
    expect(llmsFullRes.status()).toBe(200);
    const llmsFullTxt = await llmsFullRes.text();
    expect(llmsFullTxt).toContain('Pak-LLM AI');
    expect(llmsFullTxt).toContain('NIST CSF 2.0');
  });

  test('Strict CSP (no unsafe-inline scripts), dynamic per-route SEO/canonical/BreadcrumbList, and Speakable/SearchAction JSON-LD', async ({ page }) => {
    const errors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');

    // Verify meta CSP does NOT allow unsafe-inline in script-src
    const cspContent = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
    expect(cspContent).toBeTruthy();
    const scriptSrc = (cspContent.match(/script-src[^;]*/i) || [''])[0];
    expect(scriptSrc).not.toContain('unsafe-inline');

    // Verify SpeakableSpecification, SearchAction, SiteNavigationElement (Sitelinks), HowTo & FAQPage JSON-LD
    const jsonLdScripts = await page.locator('script[type="application/ld+json"]').allTextContents();
    const combinedLd = jsonLdScripts.join('\n');
    expect(combinedLd).toContain('SpeakableSpecification');
    expect(combinedLd).toContain('SearchAction');
    expect(combinedLd).toContain('SiteNavigationElement');
    expect(combinedLd).toContain('HowTo');
    expect(combinedLd).toContain('SoftwareApplication');
    expect(combinedLd).toContain('FAQPage');
    expect(combinedLd).toContain('What does Ummah Sync do?');
    expect(combinedLd).toContain('How does App-Lock PIN protection work in Ummah Sync?');

    // Verify WhatsApp/Telegram App Links, Universal Links & Multi-Locale Global hreflang
    expect(await page.locator('meta[property="al:android:package"]').getAttribute('content')).toBe('space.ummahsync.app');
    expect(await page.locator('meta[property="al:ios:url"]').getAttribute('content')).toBe('ummahsync://open');
    expect(await page.locator('meta[name="twitter:app:id:googleplay"]').getAttribute('content')).toBe('space.ummahsync.app');
    await expect(page.locator('link[rel="alternate"][hreflang="en-PK"]')).toHaveCount(1);
    await expect(page.locator('link[rel="alternate"][hreflang="ur-PK"]')).toHaveCount(1);
    await expect(page.locator('link[rel="alternate"][hreflang="ar-SA"]')).toHaveCount(1);
    await expect(page.locator('link[rel="alternate"][hreflang="id-ID"]')).toHaveCount(1);
    await expect(page.locator('meta[name="geo.region"][content="PK"]')).toHaveCount(1);

    // Verify Telegram-style Public Channels Directory & Channel Web Mirror (/c/:slug)
    await page.goto('/channels');
    await expect(page.getByTestId('channels-directory-page')).toBeVisible();
    await page.goto('/c/masjid-announcements');
    await expect(page.getByTestId('channel-preview-page')).toContainText('Masjid Announcements');

    // Verify WhatsApp-style Direct Chat Deep Link (/chat/:handle?text=...)
    await page.goto('/chat/pak-llm?text=As-salamu%20alaykum');
    await expect(page.getByTestId('direct-chat-link-page')).toContainText('Message pak-llm on Ummah Sync');
    await expect(page.getByTestId('direct-chat-link-page')).toContainText('As-salamu alaykum');

    await page.goto('/');

    // Verify visible People Also Ask accordion & Sitelinks strip on homepage
    await expect(page.getByTestId('home-paa-section')).toBeVisible();
    await expect(page.getByTestId('home-paa-section')).toContainText('What does Ummah Sync do?');
    await expect(page.getByTestId('home-sitelinks-strip')).toBeVisible();
    await expect(page.getByTestId('home-sitelinks-strip')).toContainText('Sign In or Open Web App');

    // Verify Google Sitelinks SearchAction target (/faq?q=App-Lock) filters FAQs dynamically
    await page.goto('/faq?q=App-Lock');
    await expect(page.getByText('How does App-Lock PIN protection work in Ummah Sync?')).toBeVisible();

    // Verify /app route has its own SEO title and canonical for Sign In sitelink
    await page.goto('/app');
    await expect(page).toHaveTitle(/Sign In or Open Web App/i);
    expect(await page.locator('link[rel="canonical"]').getAttribute('href')).toBe('https://ummah-sync.space/app');

    // Navigate across routes and verify dynamic canonical, title, and BreadcrumbList
    const routes = [
      { path: '/features', canonical: 'https://ummah-sync.space/features', titleMatch: /Features/i },
      { path: '/download', canonical: 'https://ummah-sync.space/download', titleMatch: /Download/i },
      { path: '/security', canonical: 'https://ummah-sync.space/security', titleMatch: /Privacy & Safety/i },
      { path: '/sitemap', canonical: 'https://ummah-sync.space/sitemap', titleMatch: /Sitemap/i },
    ];

    for (const r of routes) {
      await page.goto(r.path);
      await expect(page).toHaveTitle(r.titleMatch);
      const canonicalHref = await page.locator('link[rel="canonical"]').getAttribute('href');
      expect(canonicalHref).toBe(r.canonical);
      const breadcrumbLd = await page.locator('#ummah-dynamic-breadcrumb-ld').textContent();
      expect(breadcrumbLd).toContain('BreadcrumbList');
      expect(breadcrumbLd).toContain(r.canonical);
    }

    // Human sitemap includes /data-deletion and excludes /admin
    await expect(page.getByRole('link', { name: 'Account & Data Deletion' })).toBeVisible();
    await expect(page.locator('a[href="/admin"]')).toHaveCount(0);

    expect(errors).toEqual([]);
  });
});
