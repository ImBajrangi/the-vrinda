#!/usr/bin/env node
/**
 * Render a batch of crisp Devanagari lyric caption card PNGs in ONE Playwright browser launch.
 * Input JSON: [{ "id": "c01", "line1": "...", "line2": "...", "highlight": ["राधा","राधे","नाम"] }, ...]
 * Styling:
 *   - Laila 600-700, spotless Devanagari conjunct shaping
 *   - Warm translucent dark matte pill (readable over bright silk, moon, or dark night)
 *   - Subtle sunlit gold (#F4C95D) accent on key devotional words
 *   - Safe-zone bottom placement (clears YouTube Shorts UI icons AND bottom watermark)
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      const k = argv[i].slice(2);
      const v = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : 'true';
      args[k] = v;
    }
  }
  return args;
}

function esc(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function highlightLine(text, words) {
  return String(text || '')
    .trim()
    .split(/\s+/)
    .map((tok) => {
      const clean = tok.replace(/[।॥,.;:!?]/g, '');
      const hit = words.some((w) => w && (clean === w || clean.includes(w)));
      return hit ? `<span class="hl">${esc(tok)}</span>` : esc(tok);
    })
    .join(' ');
}

const args = parseArgs(process.argv);
const cues = JSON.parse(fs.readFileSync(path.resolve(args.json), 'utf8'));
const outDir = path.resolve(args['out-dir']);
const mode = (args.mode || 'lyric').toLowerCase(); // lyric (LOCKED) | phrase (no-bg) | word (no-bg hero)
const bottomPx = Number(args.bottom || (mode === 'word' ? 460 : 215));
const fontSize = Number(args.size || (mode === 'word' ? 116 : 48));
fs.mkdirSync(outDir, { recursive: true });

function renderCardHtml(c, hl) {
  const cardMode = (c.mode || mode).toLowerCase();
  // Relative scene-matched outline & glow RGB (auto-sampled per cue in add_animated_captions.py — zero muddy pure black!)
  const outRgb = c.outlineRgb || '58, 22, 6';       // rich warm mahogany default
  const glowRgb = c.glowRgb || '244, 186, 65';      // sunlit warm gold aura default
  if (cardMode === 'word') {
    const wordText = String(c.line1 || '').trim();
    const baseWordSize = args.size ? Number(args.size) : 118;
    const dynSize = wordText.length > 9 ? Math.round(baseWordSize * 0.78) : baseWordSize;
    const wordBottom = c.bottom ? Number(c.bottom) : (args.bottom && mode === 'word' ? Number(args.bottom) : 420);
    return `<!doctype html><html lang="hi"><head><meta charset="utf-8" />
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Rozha+One&family=Laila:wght@600;700&display=swap" rel="stylesheet">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 1080px; height: 1920px; background: transparent; overflow: hidden; -webkit-font-smoothing: antialiased; }
  .wrap {
    position: absolute; left: 56px; right: 56px; bottom: ${wordBottom}px;
    display: flex; flex-direction: column; align-items: center; text-align: center;
  }
  .hero-word {
    font-family: 'Rozha One', 'Laila', serif;
    font-size: ${dynSize}px; line-height: 1.12; color: #FFF8E1;
    letter-spacing: 0.02em;
    -webkit-text-stroke: 2px rgba(${outRgb}, 0.55);
    paint-order: stroke fill;
    text-shadow:
      0 0 6px rgba(${outRgb}, 0.94),
      0 3px 12px rgba(${outRgb}, 0.90),
      0 8px 28px rgba(${outRgb}, 0.68),
      0 0 36px rgba(${glowRgb}, 0.45);
  }
  .sub {
    margin-top: 8px; font-family: 'Laila', sans-serif;
    font-size: 32px; font-weight: 700; color: #FDE68A;
    -webkit-text-stroke: 1px rgba(${outRgb}, 0.45);
    paint-order: stroke fill;
    text-shadow:
      0 0 5px rgba(${outRgb}, 0.96),
      0 2px 10px rgba(${outRgb}, 0.92),
      0 6px 24px rgba(${outRgb}, 0.72);
  }
</style></head><body>
  <div class="wrap">
    <div class="hero-word">${esc(wordText)}</div>
    ${c.line2 ? `<div class="sub">${esc(c.line2)}</div>` : ''}
  </div>
</body></html>`;
  }

  if (cardMode === 'phrase') {
    const fullText = [c.line1, c.line2].filter(Boolean).join(' ').trim();
    const charLen = fullText.length;
    const dynSize = charLen > 68 ? Math.round(fontSize * 0.78) : charLen > 46 ? Math.round(fontSize * 0.86) : fontSize;
    const bodyHtml = c.line2
      ? `<div>${highlightLine(c.line1 || '', hl)}</div><div>${highlightLine(c.line2, hl)}</div>`
      : `<div>${highlightLine(c.line1 || '', hl)}</div>`;
    return `<!doctype html><html lang="hi"><head><meta charset="utf-8" />
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Laila:wght@600;700&display=swap" rel="stylesheet">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 1080px; height: 1920px; background: transparent; overflow: hidden; font-family: 'Laila', 'Noto Sans Devanagari', sans-serif; -webkit-font-smoothing: antialiased; }
  .wrap {
    position: absolute; left: 72px; right: 72px; bottom: ${bottomPx}px;
    display: flex; flex-direction: column; align-items: center; text-align: center;
  }
  .phrase {
    max-width: 920px;
    text-wrap: balance;
    font-size: ${dynSize}px; font-weight: 700; line-height: 1.32; color: #FFFDF7;
    letter-spacing: 0.01em;
    /* Relative scene-matched outline & shadow (ZERO muddy black soot, ZERO box!) */
    -webkit-text-stroke: 2.2px rgba(${outRgb}, 0.62);
    paint-order: stroke fill;
    text-shadow:
      0 0 5px rgba(${outRgb}, 0.96),
      0 2px 9px rgba(${outRgb}, 0.92),
      0 6px 22px rgba(${outRgb}, 0.82),
      0 0 38px rgba(${glowRgb}, 0.28);
  }
  .hl { color: #FDE047; }
</style></head><body>
  <div class="wrap"><div class="phrase">${bodyHtml}</div></div>
</body></html>`;
  }

  // FROZEN & LOCKED DEFAULT: 'lyric' pill mode (DO NOT alter visual styling!)
  const l1 = highlightLine(c.line1 || '', hl);
  const l2 = c.line2 ? `<div class="ln2">${highlightLine(c.line2, hl)}</div>` : '';
  return `<!doctype html><html lang="hi"><head><meta charset="utf-8" />
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Laila:wght@600;700&display=swap" rel="stylesheet">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 1080px; height: 1920px; background: transparent; overflow: hidden; font-family: 'Laila', 'Noto Sans Devanagari', sans-serif; -webkit-font-smoothing: antialiased; }
  .wrap {
    position: absolute; left: 64px; right: 64px; bottom: ${bottomPx}px;
    display: flex; flex-direction: column; align-items: center; text-align: center;
  }
  .pill {
    max-width: 950px;
    padding: 16px 34px 14px;
    border-radius: 28px;
    background: rgba(14, 9, 6, 0.58);
    border: 1px solid rgba(244, 201, 93, 0.28);
    box-shadow: 0 12px 34px rgba(0, 0, 0, 0.42);
  }
  .ln1 {
    font-size: ${fontSize}px; font-weight: 700; line-height: 1.28; color: #FFFDF7;
    text-shadow: 0 2px 10px rgba(0,0,0,0.82);
  }
  .ln2 {
    margin-top: 2px;
    font-size: ${Math.round(fontSize * 0.90)}px; font-weight: 600; line-height: 1.3; color: rgba(255,250,240,0.94);
    text-shadow: 0 2px 10px rgba(0,0,0,0.82);
  }
  .hl { color: #F4C95D; }
  .accent-dot {
    width: 68px; height: 3px; border-radius: 99px; margin: 0 auto 10px;
    background: linear-gradient(to right, transparent, #F4C95D, transparent);
    opacity: 0.78;
  }
</style></head><body>
  <div class="wrap">
    <div class="pill">
      <div class="accent-dot"></div>
      <div class="ln1">${l1}</div>
      ${l2}
    </div>
  </div>
</body></html>`;
}

const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  for (const c of cues) {
    const hl = c.highlight || ['राधा', 'राधे', 'श्रीराधा', 'नाम', 'कृष्ण', 'श्याम', 'बिहारी', 'हरि', 'शिव', 'टेक'];
    await page.setContent(renderCardHtml(c, hl), { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(outDir, `${c.id}.png`), omitBackground: true });
  }
  console.log(`[render-lyric-cards] OK (${cues.length} cards, mode=${mode}) -> ${outDir}`);
} finally {
  await browser.close();
}
