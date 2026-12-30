/**
 * Captures store screenshots for Ummah Sync from the built web app (dist).
 * Usage: node scripts/capture-store-screenshots.mjs
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const ROOT = path.resolve(import.meta.dirname, '..');
const DIST = path.join(ROOT, 'dist');
const OUT = path.join(ROOT, 'store-assets', 'screenshots');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.txt': 'text/plain', '.xml': 'application/xml', '.wasm': 'application/wasm', '.ico': 'image/x-icon',
};

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      let file = path.join(DIST, urlPath);
      if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        file = path.join(DIST, 'index.html');
      }
      res.setHeader('Content-Type', MIME[path.extname(file)] || 'application/octet-stream');
      fs.createReadStream(file).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

async function captureSet(browser, baseUrl, { width, height, dpr, dir, prefix, mobile = false, screens }) {
  fs.mkdirSync(path.join(OUT, dir), { recursive: true });
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: dpr,
    isMobile: mobile,
    hasTouch: mobile,
    userAgent: mobile
      ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
      : undefined,
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));

  const gotoApp = async () => {
    await page.goto(`${baseUrl}/app?demo=1`, { waitUntil: 'load' });
    await page.getByTestId('e2e-demo-login').click();
    await page.locator('.app-container').waitFor({ timeout: 15000 });
    await page.waitForTimeout(600);
  };
  const backToSidebar = async () => {
    const back = page.locator('.chat-header button').first();
    if (await back.isVisible().catch(() => false)) await back.click().catch(() => {});
    await page.waitForTimeout(350);
  };
  const openChat = async (name) => {
    const item = page.getByTestId(`chat-item-${name}`);
    if (!(await item.isVisible().catch(() => false))) await backToSidebar();
    if (await item.isVisible().catch(() => false)) await item.click();
    await page.waitForTimeout(450);
  };

  for (const screen of screens) {
    if (screen === 'chats') {
      await gotoApp();
      await page.screenshot({ path: path.join(OUT, dir, `${prefix}-chats.png`) });
    } else if (screen === 'conversation') {
      await gotoApp();
      await openChat('SBF Global Team');
      const composer = page.getByTestId('message-composer');
      if (await composer.isVisible().catch(() => false)) {
        await composer.fill('Assalamu Alaikum! Jumuah Mubarak to the whole Ummah.');
        await page.getByTestId('send-message-btn').click();
        await page.waitForTimeout(350);
        await composer.fill('Alhamdulillah — please share the Jumuah timing for Masjid Al-Noor.');
        await page.getByTestId('send-message-btn').click();
        await page.waitForTimeout(500);
      }
      await page.screenshot({ path: path.join(OUT, dir, `${prefix}-conversation.png`) });
    } else if (screen === 'ai') {
      await gotoApp();
      await page.getByTestId('pak-llm-fab').click();
      await page.getByTestId('active-chat-title').waitFor();
      await page.getByTestId('message-composer').fill('As-salamu alaykum! Please draft a respectful Jumuah reminder for our community group.');
      await page.getByTestId('send-message-btn').click();
      await page.waitForFunction(() => {
        const bubbles = [...document.querySelectorAll('.message-bubble')];
        return bubbles.length >= 2 && bubbles.some((b) => /Pak-LLM|As-salamu|Jumuah|community/i.test(b.innerText) && !/thinking/i.test(b.innerText));
      }, null, { timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(1000);
      await page.screenshot({ path: path.join(OUT, dir, `${prefix}-ai.png`) });
    } else if (screen === 'calls') {
      await gotoApp();
      const callsTab = page.locator('.sidebar-tab:has-text("Calls")');
      if (await callsTab.isVisible().catch(() => false)) {
        await callsTab.click();
        await page.waitForTimeout(400);
      } else {
        const icon = page.locator('div[title="Calls"]');
        if (await icon.isVisible().catch(() => false)) await icon.click();
      }
      await page.screenshot({ path: path.join(OUT, dir, `${prefix}-calls.png`) });
    } else if (screen === 'settings') {
      await gotoApp();
      const settingsBtn = page.locator('button[title="Settings"]:visible, .toolbar-icon[title="Settings & Privacy"]:visible').first();
      await settingsBtn.click();
      await page.waitForTimeout(500);
      await page.screenshot({ path: path.join(OUT, dir, `${prefix}-settings.png`) });
    } else if (screen === 'landing') {
      await page.goto(`${baseUrl}/`, { waitUntil: 'load' });
      await page.waitForTimeout(800);
      await page.screenshot({ path: path.join(OUT, dir, `${prefix}-landing.png`) });
    }
  }
  if (errors.length) console.warn(`[warn] ${dir} page errors:`, errors.slice(0, 3));
  await context.close();
}

const server = await startServer();
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}`;
const browser = await chromium.launch({ headless: true });

const sets = [
  { width: 430, height: 932, dpr: 3, dir: 'iphone-6.7', prefix: 'iphone', mobile: true, screens: ['chats', 'conversation', 'ai', 'calls', 'settings'] },
  { width: 440, height: 956, dpr: 3, dir: 'iphone-6.9', prefix: 'iphone69', mobile: true, screens: ['chats', 'conversation', 'ai'] },
  { width: 1032, height: 1376, dpr: 2, dir: 'ipad-13', prefix: 'ipad', mobile: true, screens: ['conversation', 'ai'] },
  { width: 1920, height: 1080, dpr: 1, dir: 'windows', prefix: 'windows', screens: ['conversation', 'ai', 'calls', 'landing'] },
  { width: 1440, height: 900, dpr: 1, dir: 'macos', prefix: 'macos', screens: ['conversation', 'ai', 'landing'] },
  { width: 1440, height: 900, dpr: 2, dir: 'macos-retina', prefix: 'macos', screens: ['conversation', 'ai'] },
];

for (const set of sets) {
  console.log('Capturing', set.dir);
  await captureSet(browser, baseUrl, set);
}

await browser.close();
server.close();
console.log('Screenshots written to', OUT);
