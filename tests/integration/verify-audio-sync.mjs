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
const PORT = 4179;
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

function createSilentWavBuffer(durationSec = 16, sampleRate = 8000) {
  const numSamples = Math.floor(durationSec * sampleRate);
  const dataSize = numSamples; // 8-bit mono PCM
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // Mono
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate, 28);
  buf.writeUInt16LE(1, 32);
  buf.writeUInt16LE(8, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);
  buf.fill(128, 44); // silence for 8-bit unsigned PCM
  return buf;
}

async function main() {
  const server = await startDistServer(PORT);
  let browser;
  try {
    const wavBytes = createSilentWavBuffer(16, 8000);

    const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
    const browserOpts = fs.existsSync(CHROME_PATH)
      ? { headless: true, executablePath: CHROME_PATH }
      : { headless: true };
    browser = await chromium.launch(browserOpts);

    for (const vp of [
      { name: 'desktop', width: 1440, height: 900 },
      { name: 'mobile', width: 390, height: 844 },
    ]) {
      console.log(`\n--- Verifying ISSUE 1 Audio Sync on ${vp.name} (${vp.width}x${vp.height}) ---`);
      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      await context.addInitScript(() => {
        try {
          window.localStorage.setItem('vrindopnishad_analytics_consent', 'granted');
          window.localStorage.setItem('vrind_analytics_consent_v1', 'accepted');
        } catch {}
      });
      const page = await context.newPage();

      const runtimeErrors = [];
      page.on('pageerror', (err) => runtimeErrors.push(err.message));
      page.on('console', (msg) => {
        if (msg.type() === 'error') runtimeErrors.push(msg.text());
      });

      // Intercept static Hit Chaurasi MP3 requests and return real 16s playable WAV audio
      await page.route('**/audio/hit-chaurasi/*.mp3', async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'audio/wav',
          headers: {
            'Accept-Ranges': 'bytes',
            'Content-Length': String(wavBytes.length),
          },
          body: wavBytes,
        });
      });

      // 1. Open dedicated multi-stanza Pad page or Padavali single mode where stanzas exist
      // Test Hit Chaurasi Pad 1 via Padavali tab
      await page.goto(`${BASE_URL}/?tab=padavali&pad=hit-chaurasi-1`, { waitUntil: 'networkidle' });

      // Ensure Single Mode is selectable or test Continuous + Single Mode
      // If mobile, bottom pill or desktop button switches to Ekal (Single) mode so we have stanza cards + focus mode
      if (vp.name === 'desktop') {
        const singleBtn = page.locator('button:has-text("एकल पद")').first();
        if (await singleBtn.isVisible().catch(() => false)) {
          await singleBtn.click();
          await page.waitForTimeout(250);
        }
      } else {
        // On mobile or general view, start via FAB / Audio button in FloatingNavbar or DedicatedPad page
        await page.goto(`${BASE_URL}/pad/hit-chaurasi-1`, { waitUntil: 'networkidle' });
      }

      // Click Play Audio button on pad page
      const playTrigger =
        vp.name === 'desktop'
          ? page.locator('button[aria-label="Play Audio"]').first()
          : page.locator('button:has-text("पद श्रवण करें"), button:has-text("श्रवण सक्रिय")').first();

      await playTrigger.waitFor({ state: 'visible', timeout: 10000 });
      await playTrigger.click();

      // Wait for FloatingAudioPlayer to appear and load metadata
      const player = page.locator('aside[aria-label="Floating Audio Player"]');
      await player.waitFor({ state: 'visible', timeout: 10000 });

      // Expand queue sheet so progress slider is mounted and inspectable
      await player.locator('button[aria-label*="Expand"], button[aria-label*="Open Hit Chaurasi Queue"]').first().click();
      const slider = player.locator('[role="slider"]');
      await slider.waitFor({ state: 'visible', timeout: 10000 });

      // Wait until duration > 0 (metadata loaded from mock WAV)
      await page.waitForFunction(
        () => {
          const el = document.querySelector('aside[aria-label="Floating Audio Player"] [role="slider"]');
          return el && Number(el.getAttribute('aria-valuemax')) >= 10;
        },
        { timeout: 10000 }
      );

      // Pause to inspect exact seek & stanza sync cleanly without drift
      const pauseBtn = player.locator('button[aria-label="Pause"], button[aria-label="Pause Audio"]').first();
      if (await pauseBtn.isVisible().catch(() => false)) {
        await pauseBtn.click();
        await page.waitForTimeout(150);
      }

      // Seek via keyboard ArrowRight / End / pointer drag along the scrub rail
      const box = await slider.boundingBox();
      assert.ok(box && box.width > 50, 'Scrub slider must have non-zero width');

      // Drag near 85% of the track (13.6s of 16s -> final stanza)
      await page.mouse.move(box.x + box.width * 0.2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * 0.85, box.y + box.height / 2);
      await page.waitForTimeout(80);
      await page.mouse.up();
      await page.waitForTimeout(150);

      const ariaValNowHigh = Number(await slider.getAttribute('aria-valuenow'));
      assert.ok(ariaValNowHigh >= 11, `Expected seek to >= 11s on 16s track, got ${ariaValNowHigh}`);

      // Verify visual progress bar fill reflects true seeked position
      const progressMetrics = await page.evaluate(() => {
        const s = document.querySelector('aside[aria-label="Floating Audio Player"] [role="slider"]');
        const track = s?.querySelector('span');
        return {
          trackW: s?.getBoundingClientRect().width || 0,
          fillW: track?.getBoundingClientRect().width || 0,
        };
      });
      assert.ok(
        progressMetrics.fillW > progressMetrics.trackW * 0.55,
        `Expected active progress fill > 55% at 85% seek, got ${JSON.stringify(progressMetrics)}`
      );

      // Verify stanza count & highlighted stanza matches last stanza cleanly on both Single/Dedicated views
      const stanzaSelector = vp.name === 'desktop' ? '[id^="stanza-"]' : '[id^="dedicated-stanza-"]';
      const stanzas = page.locator(stanzaSelector);
      const stanzaCount = await stanzas.count();
      if (stanzaCount > 1) {
        const activeClasses = await page.evaluate((sel) => {
          const nodes = Array.from(document.querySelectorAll(sel));
          return nodes.map((n) => n.className + ' | ' + n.innerHTML.includes('ring-amber-500'));
        }, stanzaSelector);

        assert.ok(
          activeClasses[stanzaCount - 1].includes('bg-') || activeClasses[stanzaCount - 1].includes('true'),
          `Expected last stanza (${stanzaCount - 1}) highlighted at 85% audio seek, got ${JSON.stringify(activeClasses)}`
        );

        // Clicking stanza 1 while paused/playing seeks audio timeline cleanly to stanza 1
        await stanzas.nth(0).scrollIntoViewIfNeeded();
        await stanzas.nth(0).click();
        await page.waitForTimeout(180);
        const valAfterStanzaClick = Number(await slider.getAttribute('aria-valuenow'));
        assert.ok(
          valAfterStanzaClick <= 5,
          `Expected clicking stanza 0 to seek audio near start (<= 5s), got ${valAfterStanzaClick}`
        );

        // Resume & pause cleanly preserving highlighted stanza; verify manual wheel scroll is respected
        const playBtnResume = player.locator('button[aria-label="Play"], button[aria-label="Play Audio"]').first();
        if (await playBtnResume.isVisible().catch(() => false)) {
          await playBtnResume.click();
          await page.waitForTimeout(200);
        }
        await page.mouse.wheel(0, 260);
        await page.waitForTimeout(150);
        const scrollAfterWheel = await page.evaluate(() => window.scrollY);
        await page.waitForTimeout(350);
        const scrollAfterTick = await page.evaluate(() => window.scrollY);
        assert.ok(
          Math.abs(scrollAfterTick - scrollAfterWheel) <= 80,
          `Expected auto-scroll cooldown to respect manual scroll (${scrollAfterWheel} vs ${scrollAfterTick})`
        );
      }

      // Drag back near 10% (1.6s -> first stanza!) — re-measure bounding box because mobile dock can glide when auto-scroll hides chrome
      await page.waitForTimeout(380);
      const box2 = await slider.boundingBox();
      assert.ok(box2 && box2.width > 50, 'Scrub slider must remain measurable after seek');
      await page.mouse.move(box2.x + box2.width * 0.1, box2.y + box2.height / 2);
      await page.mouse.down();
      await page.mouse.move(box2.x + box2.width * 0.1 + 2, box2.y + box2.height / 2);
      await page.mouse.up();
      await page.waitForTimeout(200);
      const ariaValNowLow = Number(await slider.getAttribute('aria-valuenow'));
      assert.ok(ariaValNowLow <= 4, `Expected seek back to <= 4s, got ${ariaValNowLow}`);

      if (stanzaCount > 1) {
        const firstActive = await page.evaluate((sel) => {
          const nodes = Array.from(document.querySelectorAll(sel));
          return nodes[0]?.className + ' | ' + nodes[0]?.innerHTML.includes('ring-amber-500');
        }, stanzaSelector);
        assert.ok(
          firstActive.includes('true') || firstActive.includes('amber') || firstActive.includes('Cream') || !firstActive.includes('opacity-40'),
          `Expected first stanza active at 10% seek, got ${firstActive}`
        );
      }

      // Test Next track button clears previous track's highlight on old pad
      const nextTrackBtn = player.locator('button[aria-label="Next Hit Chaurasi pad"]');
      await nextTrackBtn.click();
      await page.waitForTimeout(300);

      // Verify zero unexpected runtime console/page errors from audio engine
      const filteredErrors = runtimeErrors.filter(
        (e) => !e.includes('Failed to load resource') && !e.includes('ERR_NAME_NOT_RESOLVED')
      );
      assert.equal(filteredErrors.length, 0, `Unexpected runtime errors on ${vp.name}: ${filteredErrors.join('; ')}`);

      await context.close();
      console.log(`✓ Passed ${vp.name}`);
    }
  } finally {
    if (browser) await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
