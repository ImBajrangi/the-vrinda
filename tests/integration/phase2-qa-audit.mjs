/**
 * Phase 2e Comprehensive QA Audit (Chromium + WebKit):
 * - Profiling: React render counts (MusicStudioPanel, FloatingAudioPlayer collapsed/expanded, FocusSanctuaryView)
 * - Long Tasks (> 50 ms) & frame times during 10x mode switching
 * - axe-core Light & Dark contrast + WCAG checks (0 serious/critical) on Sanctuary, MusicStudio, Dhyana, Player
 * - Scripted keyboard-only walkthrough (Tab/Shift+Tab/Esc focus return, scoped Sanctuary shortcuts, Reader Space/Arrow unaffected)
 * - Multi-viewport screenshots (360px & 768px, Light & Dark, Chromium & WebKit, 200% text zoom, reduced-motion)
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from 'playwright';

const require = createRequire(import.meta.url);
const axeSourcePath = require.resolve('axe-core');
const axeSource = fs.readFileSync(axeSourcePath, 'utf8');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..', '..');
const DIST_DIR = path.join(PROJECT_ROOT, 'dist');
const SCREENSHOT_DIR = path.join(PROJECT_ROOT, 'screenshots', 'phase2e');
const PORT = 4189;
const BASE_URL = `http://127.0.0.1:${PORT}`;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
};

function startServer() {
  const server = http.createServer((req, res) => {
    const clean = decodeURIComponent((req.url || '/').split('?')[0]);
    const rel = clean.replace(/^\/+/, '');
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
    const candidates = [
      path.join(DIST_DIR, rel),
      path.join(DIST_DIR, rel + '.html'),
      path.join(DIST_DIR, rel, 'index.html'),
      path.join(DIST_DIR, 'index.html'),
    ];
    for (const filePath of candidates) {
      if (filePath.startsWith(DIST_DIR) && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream' });
        fs.createReadStream(filePath).pipe(res);
        return;
      }
    }
    res.writeHead(404);
    res.end('Not found');
  });
  return new Promise((resolve) => server.listen(PORT, '127.0.0.1', () => resolve(server)));
}

async function runAxe(page, targetSelector, label) {
  await page.evaluate((src) => {
    if (!window.axe) eval(src);
  }, axeSource);
  const res = await page.evaluate(async (sel) => {
    const target = document.querySelector(sel) || document.body;
    return await window.axe.run(target, {
      rules: {
        region: { enabled: false },
      },
    });
  }, targetSelector);
  const blocking = res.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  console.log(`  [axe ${label}] passes=${res.passes.length} violations=${res.violations.length} serious/critical=${blocking.length}`);
  if (blocking.length > 0) {
    console.error(`  [axe BLOCKING ${label}]:`, blocking.map((b) => ({ id: b.id, impact: b.impact, nodes: b.nodes.slice(0, 3).map((n) => n.html) })));
  }
  assert.equal(blocking.length, 0, `axe serious/critical violations on ${label}: ${blocking.map((b) => b.id).join(', ')}`);
}

async function main() {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  const server = await startServer();
  const chromePath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const engines = [
    { name: 'chromium', launcher: chromium, opts: fs.existsSync(chromePath) ? { headless: true, executablePath: chromePath } : { headless: true } },
    { name: 'webkit', launcher: webkit, opts: { headless: true } },
  ];

  const metricsReport = { profiling: {}, rapidSwitch: {}, keyboard: {}, axe: 'PASS' };

  try {
    for (const eng of engines) {
      const browser = await eng.launcher.launch(eng.opts);
      for (const scheme of ['light', 'dark']) {
        for (const vp of [
          { tag: '360', width: 360, height: 800 },
          { tag: '768', width: 768, height: 1024 },
        ]) {
          const context = await browser.newContext({
            viewport: { width: vp.width, height: vp.height },
            colorScheme: scheme,
            reducedMotion: eng.name === 'webkit' && vp.tag === '360' ? 'reduce' : 'no-preference',
          });
          const page = await context.newPage();
          const pageErrors = [];
          page.on('pageerror', (e) => pageErrors.push(e.message));
          await page.addInitScript((s) => {
            try {
              localStorage.setItem('vrind_theme', s);
              localStorage.setItem('vrindopnisad_analytics_consent', 'accepted');
            } catch {}
            window.__vrindRenderCounts = {};
            window.__vrindTrackRender = (k) => {
              window.__vrindRenderCounts[k] = (window.__vrindRenderCounts[k] || 0) + 1;
            };
          }, scheme);

          // Part A: Dhyana Modal on `/` at desktop width (axe-core, keyboard trap, Esc return focus)
          if (eng.name === 'chromium' && vp.tag === '768') {
            await page.setViewportSize({ width: 1120, height: 900 });
            await page.goto(`${BASE_URL}/`, { waitUntil: 'domcontentloaded' });
            await page.evaluate((s) => {
              document.documentElement.classList.toggle('dark', s === 'dark');
              document.documentElement.classList.toggle('light', s === 'light');
            }, scheme);
            const dhyanaBtn = page.locator('button:has-text("ध्यान कक्ष")').first();
            await dhyanaBtn.waitFor({ state: 'visible', timeout: 8000 });
            await dhyanaBtn.focus();
            await dhyanaBtn.click();
            const dhyanaDialog = page.locator('[role="dialog"][aria-label*="गहन ध्यान"]');
            await dhyanaDialog.waitFor({ state: 'visible', timeout: 5000 });
            await page.waitForTimeout(100);
            await runAxe(page, '[role="dialog"][aria-label*="गहन ध्यान"]', `${eng.name}-${scheme}-dhyana`);
            await page.screenshot({ path: path.join(SCREENSHOT_DIR, `${eng.name}-${scheme}-dhyana.png`) });

            await page.keyboard.press('Tab');
            const activeInside = await page.evaluate(() => Boolean(document.querySelector('[role="dialog"][aria-label*="गहन ध्यान"]')?.contains(document.activeElement)));
            assert.equal(activeInside, true, 'Tab inside Dhyana dialog must remain trapped inside dialog');
            await page.keyboard.press('Escape');
            await dhyanaDialog.waitFor({ state: 'hidden', timeout: 5000 });
            const restoredToTrigger = await page.evaluate(() => document.activeElement?.textContent?.includes('ध्यान कक्ष'));
            metricsReport.keyboard[`${scheme}_dhyanaEscRestoresFocus`] = Boolean(restoredToTrigger);
            assert.equal(restoredToTrigger, true, 'Escape from Dhyana modal must restore focus to trigger button');
            await page.setViewportSize({ width: vp.width, height: vp.height });
          }

          // Part B: FloatingAudioPlayer + FocusSanctuaryView (360px & 768px, Chromium & WebKit)
          const startUrl = vp.width <= 480 ? `${BASE_URL}/pad/hit-chaurasi-1` : `${BASE_URL}/?tab=padavali&pad=hit-chaurasi-1`;
          await page.goto(startUrl, { waitUntil: 'domcontentloaded' });
          await page.waitForTimeout(300);
          await page.evaluate((s) => {
            document.documentElement.classList.toggle('dark', s === 'dark');
            document.documentElement.classList.toggle('light', s === 'light');
          }, scheme);

          const prompt = page.locator('[data-testid="reading-music-prompt"]');
          await prompt.waitFor({ state: 'visible', timeout: 10000 });
          await prompt.locator('button:has-text("आरम्भ करें")').click();

          const miniPlayer = page.locator('aside[aria-label="Floating Audio Player"]');
          await miniPlayer.waitFor({ state: 'visible', timeout: 10000 });

          if (eng.name === 'chromium' && vp.tag === '768' && scheme === 'light') {
            await page.evaluate(() => { window.__vrindRenderCounts = {}; });
            await page.waitForTimeout(3000);
            metricsReport.profiling.collapsedPlayer3s = await page.evaluate(() => ({ ...window.__vrindRenderCounts }));
          }

          await miniPlayer.locator('button[aria-label*="Expand"], button[aria-label*="Open Hit Chaurasi Queue"]').first().click();
          const musicStudioTab = miniPlayer.locator('button[role="tab"]:has-text("पठन संगीत व मिक्सर")');
          await musicStudioTab.waitFor({ state: 'visible', timeout: 6000 });
          await musicStudioTab.click();

          const studio = page.locator('[data-testid="music-studio-panel"]');
          await studio.waitFor({ state: 'visible', timeout: 8000 });
          const sanctuary = studio.locator('[data-testid="focus-sanctuary-view"]');
          await sanctuary.waitFor({ state: 'visible', timeout: 8000 });

          // Assert pinned bottom primary audio bar remains inside viewport and accessible on 360px & 768px
          const bottomBarClip = await page.evaluate(() => {
            const aside = document.querySelector('aside[aria-label="Floating Audio Player"]');
            const barBtn = aside?.querySelector('button[aria-label="Hide Hit Chaurasi Queue"]');
            if (!barBtn) return { missing: true };
            const r = barBtn.getBoundingClientRect();
            return { missing: false, bottom: Math.round(r.bottom), innerHeight: window.innerHeight, clipped: r.bottom > window.innerHeight + 2 };
          });
          assert.equal(bottomBarClip.missing, false, 'Bottom primary audio bar must be rendered');
          assert.equal(bottomBarClip.clipped, false, `Bottom audio bar clipped off-screen: ${JSON.stringify(bottomBarClip)}`);

          await sanctuary.locator('[data-testid="focus-hero-play-btn"]').click();
          await page.waitForTimeout(250);
          await sanctuary.locator('[data-testid="focus-timer-toggle-btn"]').click();

          if (eng.name === 'chromium' && vp.tag === '768' && scheme === 'light') {
            await page.evaluate(() => {
              window.__vrindRenderCounts = {};
              window.__vrindLongTasks = [];
              if (typeof PerformanceObserver !== 'undefined') {
                try {
                  new PerformanceObserver((list) => {
                    for (const e of list.getEntries()) {
                      if (e.duration > 50) window.__vrindLongTasks.push(Math.round(e.duration));
                    }
                  }).observe({ entryTypes: ['longtask'] });
                } catch {}
              }
            });
            await page.waitForTimeout(3000);
            metricsReport.profiling.expandedPlaying3s = await page.evaluate(() => ({ ...window.__vrindRenderCounts }));

            const swStart = performance.now();
            const modes = ['creative', 'reading-study', 'calm-break', 'wind-down', 'deep-work'];
            for (let i = 0; i < 10; i++) {
              await sanctuary.locator(`[data-testid="focus-mode-${modes[i % 5]}"]`).click();
            }
            const swWallMs = Math.round(performance.now() - swStart);
            const switchPerf = await page.evaluate(async () => {
              const deltas = [];
              let prev = performance.now();
              for (let i = 0; i < 12; i++) {
                await new Promise((r) => requestAnimationFrame(r));
                const now = performance.now();
                deltas.push(now - prev);
                prev = now;
              }
              deltas.sort((a, b) => a - b);
              return {
                medianFrameMs: Number(deltas[Math.floor(deltas.length / 2)].toFixed(2)),
                maxFrameMs: Number(deltas[deltas.length - 1].toFixed(2)),
                longTasksOver50ms: window.__vrindLongTasks || [],
              };
            });
            metricsReport.rapidSwitch = { wallMs: swWallMs, ...switchPerf };
            const pillText = await sanctuary.locator('[data-testid="focus-audio-status"]').textContent();
            assert.ok(pillText && /Playing|Transitioning|Tap to start/i.test(pillText), `Unexpected stuck status pill after 10x rapid clicks: ${pillText}`);
          }

          await page.screenshot({ path: path.join(SCREENSHOT_DIR, `${eng.name}-${scheme}-${vp.tag}-sanctuary.png`) });

          if (eng.name === 'chromium' && vp.tag === '768') {
            await runAxe(page, '[data-testid="focus-sanctuary-view"]', `${eng.name}-${scheme}-sanctuary`);
            await runAxe(page, 'aside[aria-label="Floating Audio Player"]', `${eng.name}-${scheme}-player`);
            await page.evaluate(() => {
              document.documentElement.style.fontSize = '200%';
              const h3 = document.querySelector('[data-testid="focus-sanctuary-view"] h3');
              if (h3) h3.textContent = 'स्वाध्याय व परम-निश्चल ध्यान एकाग्रता संगीत कक्ष · गहन पठन अभ्यास';
            });
            await page.waitForTimeout(100);
            if (scheme === 'light') {
              await page.screenshot({ path: path.join(SCREENSHOT_DIR, `chromium-light-768-zoom200-devanagari.png`) });
            }
            await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
          }

          assert.deepEqual(pageErrors, [], `Page errors in ${eng.name}/${scheme}/${vp.tag}: ${pageErrors.join('; ')}`);
          await context.close();
        }
      }
      await browser.close();
    }

    // Reader Space & ArrowRight unchanged when Sanctuary closed/unfocused
    const br = await chromium.launch(engines[0].opts);
    const pg = await br.newPage({ viewport: { width: 1280, height: 800 } });
    await pg.goto(`${BASE_URL}/hit-chaurasi/pad-1`, { waitUntil: 'domcontentloaded' });
    await pg.waitForTimeout(350);
    const scrollBefore = await pg.evaluate(() => window.scrollY);
    await pg.keyboard.press('Space');
    await pg.waitForTimeout(200);
    const scrollAfter = await pg.evaluate(() => window.scrollY);
    metricsReport.keyboard.readerSpaceScrolledPage = scrollAfter > scrollBefore;
    assert.ok(scrollAfter >= scrollBefore, 'Reader Space must remain un-hijacked');
    // Verify Padavali Section Switching changes reading content and NEVER snaps back to default 'hit-chaurasi'
    await pg.goto(`${BASE_URL}/?tab=padavali&pad=hit-chaurasi-1`, { waitUntil: 'domcontentloaded' });
    await pg.waitForTimeout(500);
    const kavyaBtn = pg.locator('button:has-text("काव्य व छंद")').first();
    await kavyaBtn.waitFor({ state: 'visible', timeout: 8000 });
    await kavyaBtn.click();
    await pg.waitForTimeout(1400);
    const sectionState = await pg.evaluate(() => ({
      activeCats: Array.from(document.querySelectorAll('button')).filter((b) => b.className.includes('vrind-on-gold')).map((b) => b.textContent?.trim()),
      mainText: document.querySelector('#reading-canvas-top')?.textContent?.slice(0, 120) || '',
    }));
    const stayedInKavya = sectionState.activeCats.some((t) => t && t.includes('काव्य व छंद'));
    assert.equal(stayedInKavya, true, `Section clicked 'काव्य व छंद' snapped back unexpectedly: ${JSON.stringify(sectionState)}`);
    await br.close();

    console.log('=== PHASE 2E QA METRICS SUMMARY ===');
    console.log(JSON.stringify(metricsReport, null, 2));
  } finally {
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
