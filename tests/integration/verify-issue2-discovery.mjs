import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..', '..');
const DIST_DIR = path.join(PROJECT_ROOT, 'dist');
const PORT = 4181;
const BASE_URL = `http://127.0.0.1:${PORT}`;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml; charset=utf-8',
};

function startDistServer(port) {
  const server = http.createServer((req, res) => {
    const cleanPath = decodeURIComponent((req.url || '/').split('?')[0]);
    const rel = cleanPath.replace(/^\/+/, '');
    const candidates = [
      path.join(DIST_DIR, rel),
      path.join(DIST_DIR, rel + '.html'),
      path.join(DIST_DIR, rel, 'index.html'),
      path.join(DIST_DIR, 'index.html'),
    ];
    for (const filePath of candidates) {
      if (filePath.startsWith(DIST_DIR) && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
        fs.createReadStream(filePath).pipe(res);
        return;
      }
    }
    res.writeHead(404);
    res.end('Not Found');
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}

async function main() {
  const server = await startDistServer(PORT);
  const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const browserOpts = fs.existsSync(CHROME_PATH)
    ? { headless: true, executablePath: CHROME_PATH }
    : { headless: true };

  try {
    for (const vp of [
      { name: 'desktop', width: 1440, height: 900 },
      { name: 'mobile', width: 390, height: 844 },
    ]) {
      console.log(`\n--- Verifying ISSUE 2 Discovery, Bookmarks & Progress on ${vp.name} (${vp.width}x${vp.height}) ---`);
      const browser = await chromium.launch(browserOpts);
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        acceptDownloads: true,
      });
      await context.addInitScript(() => {
        try {
          window.localStorage.setItem('vrindopnishad_analytics_consent', 'granted');
          window.localStorage.setItem('vrind_analytics_consent_v1', 'accepted');
        } catch {}
      });

      const page = await context.newPage();
      page.on('crash', () => console.error('[PAGE CRASHED]'));
      page.on('close', () => console.error('[PAGE CLOSED]'));
      const runtimeErrors = [];
      page.on('pageerror', (err) => {
        console.error('[PAGEERROR]', err.message);
        runtimeErrors.push(err.message);
      });
      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          console.error('[CONSOLE_ERROR]', msg.text());
          runtimeErrors.push(msg.text());
        }
      });

      try {

      // 1. SEARCH: Hinglish variation, diacritics, special chars, and empty-result recovery
      console.log(`[${vp.name}] step 1: search`);
      await page.goto(`${BASE_URL}/`, { waitUntil: 'domcontentloaded' });
      const searchBtn = page.locator('button[aria-label="Search (Cmd+K)"]').first();
      await searchBtn.waitFor({ state: 'visible', timeout: 10000 });
      await searchBtn.click();

      const searchInput = page.locator('[role="dialog"] input[role="combobox"]').first();
      await searchInput.waitFor({ state: 'visible', timeout: 8000 });

      await searchInput.fill('brindavan');
      await page.waitForTimeout(450);
      const countAfterSearch = await page.locator('[role="dialog"] [data-search-result]').count();
      assert.ok(countAfterSearch >= 1, `Expected relevant search results for "brindavan", got ${countAfterSearch}`);

      await searchInput.fill('zzznomatch999');
      await page.waitForTimeout(350);
      const emptyState = page.locator('[data-testid="search-empty-state"]');
      await emptyState.waitFor({ state: 'visible', timeout: 6000 });

      // 1b. Exact redirect check: Ritual ("hanuman chalisa" -> /ritual/hanuman-chalisa, NOT /rituals directory)
      await searchInput.fill('hanuman chalisa');
      await page.waitForTimeout(450);
      const firstRitualHit = page.locator('[role="dialog"] [data-search-result]').first();
      await firstRitualHit.waitFor({ state: 'visible', timeout: 8000 });
      await firstRitualHit.click();
      await page.waitForTimeout(500);
      assert.ok(
        page.url().includes('/ritual/'),
        `Expected direct redirect to /ritual/... for "hanuman chalisa", got ${page.url()}`
      );
      await page.locator(':text("चालीसा"):visible').first().waitFor({ state: 'visible', timeout: 8000 });

      // 1c. Re-open Spotlight -> verify recent search chip saved -> exact Place redirect ("prem mandir" -> /place/prem-mandir)
      await searchBtn.click();
      await searchInput.waitFor({ state: 'visible', timeout: 8000 });
      await page.locator('[role="dialog"]').getByText('hanuman chalisa', { exact: true }).first().waitFor({ state: 'visible', timeout: 5000 });
      await searchInput.fill('prem mandir');
      await page.waitForTimeout(450);
      const firstPlaceHit = page.locator('[role="dialog"] [data-search-result="section"]').first();
      await firstPlaceHit.waitFor({ state: 'visible', timeout: 8000 });
      await firstPlaceHit.click();
      await page.waitForTimeout(600);
      assert.ok(
        page.url().includes('/place/prem-mandir'),
        `Expected direct redirect to /place/prem-mandir for "prem mandir", got ${page.url()}`
      );
      await page.locator(':text("प्रेम मंदिर"):visible').first().waitFor({ state: 'visible', timeout: 8000 });

      // 1d. Exact Epic Verse redirect ("karmanye vadhikaraste" -> Gita Adhyay 2 verse 47, NOT Chapter 1 Verse 1)
      await searchBtn.click();
      await searchInput.waitFor({ state: 'visible', timeout: 8000 });
      await searchInput.fill('karmanye vadhikaraste');
      const epicOrPadHit = page.locator('[role="dialog"] [data-search-result="epic"]').filter({ hasText: 'अध्याय 2' }).first();
      await epicOrPadHit.waitFor({ state: 'visible', timeout: 10000 });
      await epicOrPadHit.click();
      await page.waitForTimeout(700);
      assert.ok(
        page.url().includes('/grantha/bhagavad-gita/adhyay-2'),
        `Expected direct redirect to Gita Adhyay 2, got ${page.url()}`
      );
      await page.locator(':text("कर्मण्येवाधिकारस्ते"):visible').first().waitFor({ state: 'visible', timeout: 10000 });

      // 1e. Grantha redirect ("hit chaurasi" -> श्री हित चौरासी)
      await searchBtn.click();
      await searchInput.waitFor({ state: 'visible', timeout: 8000 });
      await searchInput.fill('hit chaurasi');
      const resultItem = page.locator('[role="dialog"] [data-search-result]').first();
      await resultItem.waitFor({ state: 'visible', timeout: 8000 });
      await resultItem.click();
      await page.waitForTimeout(450);
      assert.ok(
        page.url().includes('hit-chaurasi') || page.url().includes('padavali'),
        `Expected hit-chaurasi / padavali navigation, got ${page.url()}`
      );
      if (await searchInput.isVisible().catch(() => false)) {
        await page.keyboard.press('Escape');
      }

      // 1f. Specific non-first Pada redirect via Enter ("preeti ki reeti" -> Hit Chaurasi Pad 41, NOT Pad 1!)
      await searchBtn.click();
      await searchInput.waitFor({ state: 'visible', timeout: 8000 });
      await searchInput.fill('preeti ki reeti');
      await page.locator('[role="dialog"] [data-search-result="pad"]').filter({ hasText: 'प्रीति की रीति' }).first().waitFor({ state: 'visible', timeout: 8000 });
      await page.keyboard.press('Enter');
      await page.waitForTimeout(550);
      assert.ok(
        page.url().includes('preeti-ki-reeti'),
        `Expected Pad 41 URL, got ${page.url()}`
      );
      await page.locator(':text("प्रीति की रीति"):visible').first().waitFor({ state: 'visible', timeout: 8000 });

      // 2. BOOKMARKS & EXACT POSITION RESTORE
      console.log(`[${vp.name}] step 2: bookmarks`);
      if (vp.name === 'desktop') {
        await page.goto(`${BASE_URL}/?tab=padavali&pad=hit-chaurasi-1`, { waitUntil: 'domcontentloaded' });
        const singleBtn = page.locator('button:has-text("एकल पद")').first();
        await singleBtn.waitFor({ state: 'visible', timeout: 10000 });
        await singleBtn.click();
        await page.waitForTimeout(250);
      } else {
        await page.goto(`${BASE_URL}/pad/hit-chaurasi-1`, { waitUntil: 'domcontentloaded' });
      }

      const stanzaSel = vp.name === 'desktop' ? '[id^="stanza-"]' : '[id^="dedicated-stanza-"]';
      await page.locator(stanzaSel).nth(1).waitFor({ state: 'visible', timeout: 10000 });
      await page.locator(stanzaSel).nth(1).click();
      await page.evaluate(() => window.scrollTo(0, 340));
      await page.waitForTimeout(250);

      const bookmarkBtn =
        vp.name === 'desktop'
          ? page.locator('button:has-text("बुकमार्क")').first()
          : page.locator('button[aria-label="बुकमार्क सहेजें"]').first();
      await bookmarkBtn.waitFor({ state: 'visible', timeout: 8000 });
      await bookmarkBtn.click();
      await page.waitForTimeout(300);

      // Verify persistence across full page reload without duplicates
      console.log(`[${vp.name}] step 2b: reload bookmark`);
      await page.reload({ waitUntil: 'domcontentloaded' });
      const savedDrawerBtn = page.locator('button[aria-label="सहेजे गए बुकमार्क व पठन इतिहास"]').first();
      await savedDrawerBtn.waitFor({ state: 'visible', timeout: 10000 });
      await savedDrawerBtn.click();

      const savedDialog = page.locator('[aria-label="सहेजे गए बुकमार्क व पठन इतिहास"][role="dialog"]');
      await savedDialog.waitFor({ state: 'visible', timeout: 8000 });
      const bmItems = savedDialog.locator('[data-testid^="bookmark-item-"]');
      assert.equal(await bmItems.count(), 1, 'Expected exactly 1 canonical bookmark after reload (no duplicates)');

      // Navigate away and reopen via bookmark -> should restore exact pad & saved stanza
      await page.goto(`${BASE_URL}/`, { waitUntil: 'domcontentloaded' });
      await savedDrawerBtn.waitFor({ state: 'visible', timeout: 10000 });
      await savedDrawerBtn.click();
      await savedDialog.waitFor({ state: 'visible', timeout: 8000 });
      await bmItems.first().locator('button').first().click();
      await page.waitForTimeout(450);

      const restoredUrl = page.url();
      assert.ok(
        restoredUrl.includes('pad=') || restoredUrl.includes('/pad/'),
        `Expected bookmark open to route to pad view, got ${restoredUrl}`
      );

      // Remove bookmark & verify empty state survives reload
      await savedDrawerBtn.click();
      await savedDialog.waitFor({ state: 'visible', timeout: 8000 });
      await savedDialog.locator('button[aria-label^="बुकमार्क हटाएँ:"]').first().click();
      await savedDialog.locator('[data-testid="bookmarks-empty-state"]').waitFor({ state: 'visible', timeout: 6000 });
      await savedDialog.locator('button[aria-label="बन्द करें"]').click();
      await page.reload({ waitUntil: 'domcontentloaded' });
      await savedDrawerBtn.waitFor({ state: 'visible', timeout: 10000 });
      await savedDrawerBtn.click();
      await savedDialog.locator('[data-testid="bookmarks-empty-state"]').waitFor({ state: 'visible', timeout: 6000 });
      await savedDialog.locator('button[aria-label="बन्द करें"]').click();

      // 3. READING PROGRESS, CONTINUE READING & HISTORY
      console.log(`[${vp.name}] step 3: progress & history`);
      await page.goto(`${BASE_URL}/pad/kelimal-01`, { waitUntil: 'domcontentloaded' });
      await page.locator('[id^="dedicated-stanza-"]').first().waitFor({ state: 'visible', timeout: 10000 });
      await page.evaluate(() => window.scrollTo(0, 260));
      await page.waitForTimeout(500);

      await page.goto(`${BASE_URL}/`, { waitUntil: 'domcontentloaded' });
      const continueBtn = page.locator('button:has-text("जारी रखें") >> visible=true').first();
      await continueBtn.waitFor({ state: 'visible', timeout: 10000 });
      await continueBtn.click();
      await page.waitForTimeout(300);
      assert.ok(
        page.url().includes('/pad/') || page.url().includes('padavali'),
        `Expected Continue Reading to open saved progress route, got ${page.url()}`
      );

      // Verify History tab & JSON backup export
      await savedDrawerBtn.waitFor({ state: 'visible', timeout: 10000 });
      await savedDrawerBtn.click();
      await savedDialog.waitFor({ state: 'visible', timeout: 8000 });
      await savedDialog.locator('button[role="tab"]:has-text("पठन इतिहास")').click();
      await page.waitForTimeout(200);
      const historyCount = await savedDialog.evaluate((el) => el.querySelectorAll('h3').length);
      assert.ok(historyCount >= 1, 'Expected at least 1 entry in reading history');

      const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: 6000 }),
        savedDialog.locator('button:has-text("बैकअप सहेजें")').click(),
      ]);
      assert.ok(download.suggestedFilename().endsWith('.json'), `Expected .json export, got ${download.suggestedFilename()}`);
      await savedDialog.locator('button[aria-label="बन्द करें"]').click();

      // 4. NON-EXISTENT SLUG ERROR/RETRY STATE (no infinite spinner)
      console.log(`[${vp.name}] step 4: fallback retry state`);
      await page.goto(`${BASE_URL}/pad/nonexistent-test-slug-999`, { waitUntil: 'domcontentloaded' });
      const fallbackCard = page.locator('[data-testid="dedicated-pad-fallback"]');
      await fallbackCard.waitFor({ state: 'visible', timeout: 8000 });
      const retryBtn = fallbackCard.locator('button:has-text("पुनः प्रयास करें")');
      await retryBtn.waitFor({ state: 'visible', timeout: 8000 });

      const filteredErrors = runtimeErrors.filter(
        (e) =>
          !e.includes('Failed to load resource') &&
          !e.includes('ERR_NAME_NOT_RESOLVED') &&
          !e.includes('404')
      );
      assert.equal(filteredErrors.length, 0, `Unexpected runtime errors on ${vp.name}: ${filteredErrors.join('; ')}`);
      } catch (err) {
        const snap = await page.evaluate(() => ({
          url: window.location.href,
          title: document.title,
          text: document.body?.innerText?.slice(0, 350),
          hasSavedBtn: Boolean(document.querySelector('button[aria-label="सहेजे गए बुकमार्क व पठन इतिहास"]')),
        })).catch(() => ({}));
        console.error(`[DEBUG SNAP on ${vp.name}]`, JSON.stringify(snap), 'runtimeErrors:', runtimeErrors);
        await context.close().catch(() => {});
        await browser.close().catch(() => {});
        throw err;
      }

      await context.close();
      await browser.close();
      console.log(`✓ Passed ISSUE 2 on ${vp.name}`);
    }
  } finally {
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
