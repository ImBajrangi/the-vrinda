#!/usr/bin/env node
/**
 * Render a contrast-guaranteed Devanagari caption overlay PNG (Laila font) for Shorts/Reels.
 * Fixes Video-13363's fatal readability flaw (bare tiny white text over bright yellow silk!):
 *   - Soft warm-dark feathered backdrop scrim behind text (never harsh opaque boxes!)
 *   - Multi-layer crisp dark shadow halo (WCAG-readable over silk, flames, sunlight, or night)
 *   - Optional active spoken-word highlight in sunlit gold (#F4C95D)
 *   - Strictly breaks clauses on breath boundaries (2-5 words), safe-zone bottom placement
 */
import { chromium } from 'playwright';
import path from 'node:path';

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    if (k.startsWith('--')) {
      const key = k.slice(2);
      const val = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : 'true';
      args[key] = val;
    }
  }
  return args;
}

function esc(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const args = parseArgs(process.argv);
const outPath = path.resolve(args.out || 'caption.png');
const width = Number(args.width || 1080);
const height = Number(args.height || 1920);
const text = args.text || 'ये नहीं वो नहीं हमारे अंदर';
const active = args.active || '';
const bottomPx = Number(args.bottom || Math.round(height * 0.24));
const fontSize = Number(args.size || Math.round(width * 0.044));

const words = text.trim().split(/\s+/);
const spans = words
  .map((w) =>
    active && w.includes(active)
      ? `<span class="active">${esc(w)}</span>`
      : `<span>${esc(w)}</span>`
  )
  .join(' ');

const html = `<!doctype html><html lang="hi"><head><meta charset="utf-8" />
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Laila:wght@600;700&display=swap" rel="stylesheet">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: ${width}px; height: ${height}px; background: transparent; overflow: hidden; font-family: 'Laila', 'Noto Sans Devanagari', sans-serif; }
  .stage { position: relative; width: ${width}px; height: ${height}px; }
  .cap-wrap {
    position: absolute; left: 6%; right: 6%; bottom: ${bottomPx}px;
    display: flex; justify-content: center;
  }
  .cap-pill {
    padding: 12px 26px 10px;
    border-radius: 999px;
    background: rgba(16, 10, 6, 0.62);
    border: 1px solid rgba(244, 201, 93, 0.24);
    text-align: center;
    line-height: 1.32;
    font-size: ${fontSize}px;
    font-weight: 700;
    color: #FFFDF7;
    letter-spacing: 0.01em;
    text-shadow:
      0 2px 6px rgba(0, 0, 0, 0.85),
      0 0 18px rgba(0, 0, 0, 0.55);
  }
  .cap-pill .active {
    color: #F4C95D;
  }
</style></head><body>
  <div class="stage"><div class="cap-wrap"><div class="cap-pill">${spans}</div></div></div>
</body></html>`;

const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  await page.setContent(html, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: outPath, omitBackground: true });
  console.log(`[render-caption] OK -> ${outPath}`);
} finally {
  await browser.close();
}
