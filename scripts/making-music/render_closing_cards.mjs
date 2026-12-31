#!/usr/bin/env node
/**
 * Generate crisp 1920x1080 transparent PNG closing cards + tiny bottom-left brand watermark
 * for all 5 Indian Symphony Orchestra Suite videos.
 * Hard prerequisite: embeds REAL local Laila-Bold.ttf + Rozha One & asserts both loaded.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const ROOT = '/Users/sakhi/code/vrindopnisad';
const FONTS_DIR = '/Users/sakhi/code/vrindopnisad-release-pack/.fonts';
const LAILA_BOLD_TTF = '/Users/sakhi/Downloads/naam_sab_kuch/code/horizontal_circle_loop/assets/Laila-Bold.ttf';
const LOGO_PATH = '/Users/sakhi/code/PosterMaking/assets/vrindopnishad-white-logo.png';
const OUT_DIR = path.join(ROOT, 'scratch/making-music/production/cards');

const CARDS = [
  { id: '01_dawn_yamuna',    title: 'यमुना प्रभात',   sub: 'बंसी की मधुर धुन' },
  { id: '02_peacock_throne', title: 'मयूर सिंहासन',   sub: 'श्री राधा वन्दना' },
  { id: '03_kadamba_waltz',  title: 'कदम्ब कुंज',     sub: 'राधे राधे' },
  { id: '04_monsoon_noct',   title: 'वर्षा रात्रि ध्यान', sub: 'श्री कृष्ण' },
  { id: '05_rasa_mandala',   title: 'रास मण्डल',      sub: 'जय जय श्री राधावल्लभ लाल' },
];

function loadFontCss() {
  const f = path.join(FONTS_DIR, 'fonts_local.css');
  let css = fs.readFileSync(f, 'utf8').replace(/url\((['"]?)(?!data:)([^)'"]+)\1\)/g, (m, q, rel) => {
    const abs = path.resolve(FONTS_DIR, rel.split('?')[0].split('#')[0]);
    if (!fs.existsSync(abs)) return m;
    const ext = path.extname(abs).slice(1).toLowerCase();
    return `url(data:${ext === 'woff2' ? 'font/woff2' : 'font/ttf'};base64,${fs.readFileSync(abs).toString('base64')})`;
  });
  const lailaB64 = fs.readFileSync(LAILA_BOLD_TTF).toString('base64');
  css += `\n@font-face{font-family:'Laila';font-style:normal;font-weight:700;font-display:block;src:url(data:font/ttf;base64,${lailaB64}) format('truetype');}\n`;
  return css;
}

function logoDataUrl() {
  return `data:image/png;base64,${fs.readFileSync(LOGO_PATH).toString('base64')}`;
}

async function main() {
  for (const fp of [LAILA_BOLD_TTF, LOGO_PATH, path.join(FONTS_DIR, 'fonts_local.css')]) {
    if (!fs.existsSync(fp)) throw new Error(`[PREREQ FAIL] Missing ${fp}`);
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const fontCss = loadFontCss();
  const logo = logoDataUrl();
  const require = createRequire(import.meta.url);
  const playwright = require(path.join(ROOT, 'node_modules/playwright'));
  const browser = await playwright.chromium.launch({ args: ['--no-sandbox'] });

  try {
    const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();

    // Closing title cards (strictly 1 calm title + 1 quiet subtitle, Rozha One + Laila Bold)
    for (const c of CARDS) {
      const html = `<!doctype html><html lang="hi"><head><meta charset="utf-8"/><style>${fontCss}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1920px;height:1080px;overflow:hidden;background:transparent}
.s{position:relative;width:1920px;height:1080px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.title{font-family:'Rozha One','Laila',serif;font-weight:400;font-size:108px;line-height:1.18;color:#FFF6DE;letter-spacing:0;
  text-shadow:0 6px 32px rgba(0,0,0,.85),0 0 36px rgba(245,196,81,.32)}
.sub{margin-top:18px;font-family:'Laila',sans-serif;font-weight:700;font-size:38px;line-height:1.35;color:#F8D26E;letter-spacing:0;
  text-shadow:0 4px 20px rgba(0,0,0,.88)}
.wm{margin-top:46px;display:flex;align-items:center;gap:12px;opacity:.82}
.wm img{height:28px}.wm span{font-family:'Laila',sans-serif;font-weight:700;font-size:18px;color:#FFF3D6;letter-spacing:.12em}
</style></head><body><div class="s">
  <div class="title">${c.title}</div>
  <div class="sub">${c.sub}</div>
  <div class="wm"><img src="${logo}"/><span>वृन्दोपनिषद् वाणी</span></div>
</div></body></html>`;
      await page.setContent(html, { waitUntil: 'load' });
      const loaded = await page.evaluate(async () => {
        await document.fonts.ready;
        return [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family);
      });
      if (!loaded.includes('Rozha One') || !loaded.includes('Laila')) {
        throw new Error(`[PREREQ FAIL] Fonts missing on ${c.id}: ${JSON.stringify([...new Set(loaded)])}`);
      }
      const out = path.join(OUT_DIR, `close_${c.id}.png`);
      await page.screenshot({ path: out, type: 'png', omitBackground: true });
      console.log(`[CARD] close_${c.id}.png (Rozha One + Laila loaded)`);
    }

    // Minimal subtle bottom-left brand watermark (used gently during main listening body)
    const wmHtml = `<!doctype html><html><head><meta charset="utf-8"/><style>
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1920px;height:1080px;overflow:hidden;background:transparent}
.wm{position:absolute;left:52px;bottom:38px;opacity:.46}
.wm img{height:24px;display:block;filter:drop-shadow(0 2px 8px rgba(0,0,0,.65))}
</style></head><body><div class="wm"><img src="${logo}"/></div></body></html>`;
    await page.setContent(wmHtml, { waitUntil: 'load' });
    await page.screenshot({ path: path.join(OUT_DIR, 'watermark_1920.png'), type: 'png', omitBackground: true });
    console.log('[CARD] watermark_1920.png');
    await ctx.close();
  } finally {
    await browser.close();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
