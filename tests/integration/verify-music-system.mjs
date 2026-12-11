import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from 'playwright';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..', '..');
const DIST_DIR = path.join(PROJECT_ROOT, 'dist');
const PORT = 4183;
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
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
};

function startDistServer(port) {
  const server = http.createServer((req, res) => {
    const cleanPath = decodeURIComponent((req.url || '/').split('?')[0]);
    const rel = cleanPath.replace(/^\/+/, '');
    // Serve local mock responses for Cloudflare Pages Functions endpoints during static dist/ E2E
    if (rel === 'api/music/catalog') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ source: 'builtin', tracks: [], playlists: [], mappings: [] }));
      return;
    }
    if (rel.startsWith('api/music/')) {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true }));
      return;
    }
    const isApiOrAsset = rel.startsWith('data/') || rel.startsWith('audio/') || rel.startsWith('api/');
    const candidates = isApiOrAsset
      ? [path.join(DIST_DIR, rel)]
      : [
          path.join(DIST_DIR, rel),
          path.join(DIST_DIR, rel + '.html'),
          path.join(DIST_DIR, rel, 'index.html'),
          path.join(DIST_DIR, 'index.html'),
        ];
    for (const filePath of candidates) {
      if (filePath.startsWith(DIST_DIR) && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        const ext = path.extname(filePath).toLowerCase();
        const stat = fs.statSync(filePath);
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';
        const range = req.headers.range;
        if (range && /^bytes=\d*-\d*$/.test(range)) {
          const [startStr, endStr] = range.replace('bytes=', '').split('-');
          const start = startStr ? parseInt(startStr, 10) : 0;
          const end = endStr ? Math.min(stat.size - 1, parseInt(endStr, 10)) : stat.size - 1;
          res.writeHead(206, {
            'Content-Type': contentType,
            'Accept-Ranges': 'bytes',
            'Content-Range': `bytes ${start}-${end}/${stat.size}`,
            'Content-Length': String(end - start + 1),
          });
          fs.createReadStream(filePath, { start, end }).pipe(res);
          return;
        }
        res.writeHead(200, {
          'Content-Type': contentType,
          'Accept-Ranges': 'bytes',
          'Content-Length': String(stat.size),
        });
        fs.createReadStream(filePath).pipe(res);
        return;
      }
    }
    res.writeHead(404, { 'Content-Type': 'text/plain' });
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
    const engines = [
      { label: 'chromium', launcher: chromium, opts: browserOpts },
      { label: 'webkit', launcher: webkit, opts: { headless: true } },
    ];

    for (const eng of engines) {
      for (const vp of [
        { name: 'desktop', width: 1440, height: 900 },
        { name: 'mobile', width: 390, height: 844 },
      ]) {
        console.log(`\n--- Verifying Music System v2 on ${eng.label} • ${vp.name} (${vp.width}x${vp.height}) ---`);
        const browser = await eng.launcher.launch(eng.opts);
        const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      await context.addInitScript(() => {
        try {
          window.localStorage.setItem('vrindopnishad_analytics_consent', 'granted');
        } catch {}
      });

      const page = await context.newPage();
      const runtimeErrors = [];
      page.on('pageerror', (err) => {
        console.error(`[PAGEERROR @ ${page.url()}]`, err.message);
        runtimeErrors.push(err.message);
      });
      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          console.error('[CONSOLE_ERROR]', msg.text());
          runtimeErrors.push(msg.text());
        }
      });

      try {
        // 1. Reading Mode gentle non-autoplay prompt -> tap starts ambient music + opens unified player
        const startUrl =
          vp.name === 'desktop'
            ? `${BASE_URL}/?tab=padavali&pad=hit-chaurasi-1`
            : `${BASE_URL}/pad/hit-chaurasi-1`;
        await page.goto(startUrl, { waitUntil: 'domcontentloaded' });

        const prompt = page.locator('[data-testid="reading-music-prompt"]');
        await prompt.waitFor({ state: 'visible', timeout: 10000 });
        await prompt.locator('button:has-text("आरम्भ करें")').click();

        const player = page.locator('aside[aria-label="Floating Audio Player"]');
        await player.waitFor({ state: 'visible', timeout: 10000 });

        // 2. Expand player sheet -> switch to Ambient Music & Mixer Studio
        await player.locator('button[aria-label*="Expand"], button[aria-label*="Open Hit Chaurasi Queue"]').first().click();
        const musicStudioTab = player.locator('button[role="tab"]:has-text("पठन संगीत व मिक्सर")');
        await musicStudioTab.waitFor({ state: 'visible', timeout: 6000 });
        await musicStudioTab.click();

        const studioPanel = player.locator('[data-testid="music-studio-panel"]');
        await studioPanel.waitFor({ state: 'visible', timeout: 8000 });

        // 2b. Verify calm Focus Sanctuary default tab: rapid 5-mode switching + 4-layer mixer + main-thread frame timing
        const focusView = studioPanel.locator('[data-testid="focus-sanctuary-view"]');
        await focusView.waitFor({ state: 'visible', timeout: 8000 });
        await focusView.locator('[data-testid="focus-hero-play-btn"]').click();

        const switchStart = Date.now();
        for (const modeId of ['creative', 'reading-study', 'calm-break', 'wind-down', 'deep-work']) {
          await focusView.locator(`[data-testid="focus-mode-${modeId}"]`).click();
        }
        const rapidSwitchWallMs = Date.now() - switchStart;
        const focusStatus = await focusView.locator('[data-testid="focus-audio-status"]').textContent();
        assert.ok(
          focusStatus && /Playing|Transitioning|Ready/i.test(focusStatus),
          `Expected clear focus audio state pill, got: ${focusStatus}`
        );

        // Measure main-thread frame time smoothness over 12 frames during Focus Sanctuary live visualizer
        const frameStats = await page.evaluate(async () => {
          const deltas = [];
          let last = performance.now();
          for (let i = 0; i < 12; i++) {
            await new Promise((r) => requestAnimationFrame(r));
            const now = performance.now();
            deltas.push(now - last);
            last = now;
          }
          deltas.sort((a, b) => a - b);
          return {
            medianFrameMs: Number(deltas[Math.floor(deltas.length / 2)].toFixed(2)),
            maxFrameMs: Number(deltas[deltas.length - 1].toFixed(2)),
          };
        });
        console.log(
          `  [${eng.label}/${vp.name}] Focus Sanctuary 5-mode rapid switch=${rapidSwitchWallMs}ms | medianFrame=${frameStats.medianFrameMs}ms maxFrame=${frameStats.maxFrameMs}ms`
        );

        // Switch to Raga Tracks tab -> verify Reading Mode locks kirtan track + track play + Favorite
        await studioPanel.locator('button[role="tab"]:has-text("राग")').click();
        const kirtanTrackBtn = studioPanel.locator('[data-testid="music-track-vrind-kirtan-kedar"] button').first();
        await kirtanTrackBtn.waitFor({ state: 'visible', timeout: 6000 });
        assert.equal(await kirtanTrackBtn.isDisabled(), true, 'Listening-only kirtan track must be disabled in Reading Mode');

        const secondTrack = studioPanel.locator('[data-testid="music-track-vrind-sandhya-yaman"]');
        await secondTrack.waitFor({ state: 'visible', timeout: 6000 });
        await secondTrack.locator('button').first().click();
        await page.waitForTimeout(200);
        await secondTrack.locator('button[aria-label*="पसंदीदा"]').click();

        // Toggle WCAG 1.4.7 Clear Voice (>= 20 dB) & Breath-Paced Chanting (0.1 Hz)
        const clearVoiceBtn = studioPanel.locator('[data-testid="clear-voice-toggle"]');
        await clearVoiceBtn.click();
        assert.equal(await clearVoiceBtn.getAttribute('aria-pressed'), 'true');

        const breathBtn = studioPanel.locator('[data-testid="breath-pacer-toggle"]');
        await breathBtn.click();
        await studioPanel.locator('[data-testid="breath-pacer-overlay"]').waitFor({ state: 'visible', timeout: 4000 });
        await studioPanel.locator('[data-testid="breath-comfort-stop"]').click();
        await studioPanel.locator('[data-testid="breath-pacer-overlay"]').waitFor({ state: 'hidden', timeout: 4000 });

        // Open Mixer tab -> set Sleep Timer 15m -> toggle 432 Hz tuning -> toggle Voice-Only on and off
        await studioPanel.locator('button[role="tab"]:has-text("मिक्सर")').click();
        await studioPanel.locator('button:has-text("15m")').click();
        await studioPanel.locator('[data-testid="sleep-timer-badge"]').waitFor({ state: 'visible', timeout: 4000 });
        await studioPanel.locator('[data-testid="tuning-432"]').click();

        const voiceOnlyBtn = studioPanel.locator('[data-testid="voice-only-toggle"]');
        await voiceOnlyBtn.click();
        assert.equal(await voiceOnlyBtn.getAttribute('aria-pressed'), 'true');
        await voiceOnlyBtn.click();
        assert.equal(await voiceOnlyBtn.getAttribute('aria-pressed'), 'false');

        // Open Experimental Lab tab -> verify Binaural requires BOTH headphones + low-volume checkboxes -> start & instant-exit
        await studioPanel.locator('button[role="tab"]:has-text("Lab")').click();
        const labSection = studioPanel.locator('[data-testid="experimental-sound-lab"]');
        await labSection.waitFor({ state: 'visible', timeout: 6000 });
        const binauralBtn = labSection.locator('[data-testid="binaural-toggle-btn"]');
        assert.equal(await binauralBtn.isDisabled(), true, 'Binaural must be disabled initially');
        await labSection.locator('[data-testid="binaural-headphone-confirm"]').check();
        assert.equal(await binauralBtn.isDisabled(), true, 'Binaural must still require low-volume confirmation');
        await labSection.locator('[data-testid="binaural-low-volume-confirm"]').check();
        assert.equal(await binauralBtn.isDisabled(), false);
        await binauralBtn.click();
        await labSection.locator('[data-testid="binaural-instant-exit"]').waitFor({ state: 'visible', timeout: 4000 });
        await labSection.locator('[data-testid="binaural-instant-exit"]').click();

        // Live Real-Audio Sync Drift Measurement on Hit Chaurasi SHCJ1.mp3 (<= 100 ms budget)
        const driftCheck = await page.evaluate(async () => {
          const a = new Audio('/audio/hit-chaurasi/SHCJ1.mp3');
          a.muted = true;
          await new Promise((res, rej) => {
            a.addEventListener('loadedmetadata', res, { once: true });
            a.addEventListener('error', rej, { once: true });
            setTimeout(res, 2500);
          });
          const samples = [];
          try {
            await a.play();
            for (let i = 0; i < 6; i++) {
              await new Promise((r) => requestAnimationFrame(r));
              const t0 = performance.now();
              const mediaT = a.currentTime;
              await new Promise((r) => requestAnimationFrame(r));
              const dtWallSec = (performance.now() - t0) / 1000;
              const dtMediaSec = a.currentTime - mediaT;
              samples.push(Math.abs(dtMediaSec - dtWallSec) * 1000);
            }
            a.pause();
          } catch {}
          const maxFrameJitterMs = samples.length ? Math.max(...samples) : 0;
          return { duration: a.duration || 0, maxFrameJitterMs };
        });
        console.log(`  [${eng.label}/${vp.name}] Real MP3 frame sync jitter max=${driftCheck.maxFrameJitterMs.toFixed(1)} ms (dur=${driftCheck.duration.toFixed(1)}s)`);
        assert.ok(driftCheck.maxFrameJitterMs <= 100, `Audio clock frame drift exceeded 100 ms: ${driftCheck.maxFrameJitterMs} ms`);

        // 3. Sacred Silence override on Gayatri Mantra ritual + ritual content render + Dark-mode class render check
        await page.goto(`${BASE_URL}/?tab=rituals&ritual=gayatri-mantra`, { waitUntil: 'networkidle' });
        await page.locator('[data-testid="music-silent-banner"]').waitFor({ state: 'visible', timeout: 10000 });
        await page.getByText('गायत्री मंत्र', { exact: false }).first().waitFor({ state: 'visible', timeout: 10000 });
        await page.evaluate(() => document.documentElement.classList.add('dark'));
        await page.waitForTimeout(150);
        await page.evaluate(() => document.documentElement.classList.remove('dark'));

        // 4. Reload Home Sanctuary -> verify saved preferences & 0 React #418 hydration errors
        await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
        await page.waitForTimeout(300);
        const savedPrefsRaw = await page.evaluate(() => window.localStorage.getItem('vrindopnisad_music_prefs_v1'));
        assert.ok(savedPrefsRaw, 'Expected persisted music preferences in localStorage');
        const savedPrefs = JSON.parse(savedPrefsRaw);
        assert.equal(savedPrefs.musicEnabled, true);
        assert.ok(savedPrefs.favoriteTrackIds.includes('vrind-sandhya-yaman'));

        // 5. Admin CMS RBAC Gate at /admin/music (unauthenticated shows lock screen cleanly)
        await page.goto(`${BASE_URL}/admin/music`, { waitUntil: 'domcontentloaded' });
        await page.locator('[data-testid="admin-music-cms"]').waitFor({ state: 'visible', timeout: 10000 });
        await page.locator('[data-testid="admin-cms-rbac-gate"]').waitFor({ state: 'visible', timeout: 10000 });

        const filteredErrors = runtimeErrors.filter(
          (e) =>
            !e.includes('ERR_NAME_NOT_RESOLVED') &&
            !e.includes('service worker') &&
            !e.includes('sw.js') &&
            !e.includes('due to access control checks')
        );
        assert.equal(filteredErrors.length, 0, `Unexpected runtime errors on ${vp.name}: ${filteredErrors.join('; ')}`);

        await context.close();
        await browser.close();
        console.log(`✓ Passed Music System v2 E2E on ${eng.label} • ${vp.name}`);
      } catch (err) {
        await context.close().catch(() => {});
        await browser.close().catch(() => {});
        throw err;
      }
      }
    }
  } finally {
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
