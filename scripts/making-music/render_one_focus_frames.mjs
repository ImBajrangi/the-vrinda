#!/usr/bin/env node
/**
 * Making Music — "One Time, One Focus" + "Background Picture Is Must" Keyframes.
 * Strict rules:
 *  - EVERY frame keeps a rich, unmistakable sacred background picture alive (NEVER empty black/dark screens).
 *  - EVERY frame holds EXACTLY ONE primary focal element (zero stacked rings + SVGs + lyrics + subtitles + pills).
 *
 * Frame 1 (9:16):  Pure Darshan        — full-brightness Shri Radha, nothing else.
 * Frame 2 (9:16):  Pure Naam Reveal    — Prem Mandir twilight + ONLY sculpted gold श्री राधा in open sky.
 * Frame 3 (9:16):  Pure Verse (DoF)    — soft rack-focus Shri Radha bg + ONLY one calm Laila verse.
 * Frame 4 (16:9):  Pure Mantra Halo    — dusk Shiva + ONLY one single thin orbiting ॐ नमः शिवाय ring.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = '/Users/sakhi/code/vrindopnisad';
const SVG_ROOT = '/Users/sakhi/Downloads/naam_sab_kuch/svgs';
const BG_DIR = path.join(ROOT, 'scratch/making-music/assets/backgrounds');
const OUT_DIR = path.join(ROOT, 'scratch/making-music/one-focus');
const FONTS_DIR = '/Users/sakhi/code/vrindopnisad-release-pack/.fonts';
const LAILA_BOLD_TTF = '/Users/sakhi/Downloads/naam_sab_kuch/code/horizontal_circle_loop/assets/Laila-Bold.ttf';
const LOGO_PATH = '/Users/sakhi/code/PosterMaking/assets/vrindopnishad-white-logo.png';

fs.mkdirSync(OUT_DIR, { recursive: true });
const require = createRequire(import.meta.url);
const playwright = require(path.join(ROOT, 'node_modules/playwright'));

function loadFontCss() {
  const f = path.join(FONTS_DIR, 'fonts_local.css');
  let css = fs.readFileSync(f, 'utf8').replace(/url\((['"]?)(?!data:)([^)'"]+)\1\)/g, (m, q, rel) => {
    const abs = path.resolve(FONTS_DIR, rel.split('?')[0].split('#')[0]);
    if (!fs.existsSync(abs)) return m;
    const ext = path.extname(abs).slice(1).toLowerCase();
    return `url(data:${ext === 'woff2' ? 'font/woff2' : 'font/ttf'};base64,${fs.readFileSync(abs).toString('base64')})`;
  });
  // Hard prerequisite: embed REAL local Laila-Bold.ttf so Chromium never falls back to system font.
  if (!fs.existsSync(LAILA_BOLD_TTF)) throw new Error(`Missing required font: ${LAILA_BOLD_TTF}`);
  const lailaB64 = fs.readFileSync(LAILA_BOLD_TTF).toString('base64');
  css += `\n@font-face{font-family:'Laila';font-style:normal;font-weight:700;font-display:block;src:url(data:font/ttf;base64,${lailaB64}) format('truetype');}\n`;
  css += `\n@font-face{font-family:'Laila';font-style:normal;font-weight:600;font-display:block;src:url(data:font/ttf;base64,${lailaB64}) format('truetype');}\n`;
  return css;
}

function dataUrl(fp) {
  const ext = path.extname(fp).toLowerCase();
  return `data:${ext === 'webp' ? 'image/webp' : ext === 'png' ? 'image/png' : 'image/jpeg'};base64,${fs.readFileSync(fp).toString('base64')}`;
}

function goldSvg(rel, id) {
  let raw = fs.readFileSync(path.join(SVG_ROOT, rel), 'utf8')
    .replace(/<\?xml[\s\S]*?\?>/i, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<metadata[\s\S]*?<\/metadata>/gi, '');
  const defs = `<defs><linearGradient id="${id}" x1="0%" y1="0%" x2="0%" y2="100%">
    <stop offset="0%" stop-color="#FFF9E3"/>
    <stop offset="50%" stop-color="#F6C858"/>
    <stop offset="100%" stop-color="#B97614"/>
  </linearGradient></defs>`;
  raw = raw
    .replace(/(<svg[^>]*>)/i, `$1${defs}`)
    .replace(/fill\s*=\s*"#000000"|fill\s*=\s*"#000"|fill\s*=\s*"black"/gi, `fill="url(#${id})"`);
  return raw
    .replace(/<svg\s+([^>]*?)width="[^"]*"\s*height="[^"]*"/i, '<svg $1')
    .replace(/<svg\s+/i, '<svg style="width:100%;height:auto;display:block;overflow:visible;" ');
}

const FRAMES = [
  // BEAT 1: PURE DARSHAN — full-brightness Shri Radha, zero overlays.
  {
    name: 'focus_01_pure_darshan_9x16',
    w: 1080,
    h: 1920,
    html: (fc, logo) => `<!doctype html><html><head><meta charset="utf-8"/><style>${fc}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1080px;height:1920px;overflow:hidden;background:#0F0609}
.s{position:relative;width:100%;height:100%;overflow:hidden}
.bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:70% 18%;filter:brightness(1.02) contrast(1.04) saturate(1.06)}
.edge{position:absolute;inset:0;background:radial-gradient(ellipse 90% 84% at 50% 42%,transparent 54%,rgba(14,5,8,.46) 100%)}
.wm{position:absolute;left:50%;bottom:54px;transform:translateX(-50%);opacity:.48}
.wm img{height:22px;display:block}
</style></head><body><div class="s">
  <img class="bg" src="${dataUrl(path.join(BG_DIR, 'bg-radiant-lotus-goddess.webp'))}"/>
  <div class="edge"></div>
  <div class="wm"><img src="${logo}"/></div>
</div></body></html>`,
  },

  // BEAT 2: PURE NAAM ON TEMPLE BG — Prem Mandir twilight + ONLY sculpted gold श्री राधा in open sky.
  {
    name: 'focus_02_pure_naam_9x16',
    w: 1080,
    h: 1920,
    html: (fc, logo) => `<!doctype html><html><head><meta charset="utf-8"/><style>${fc}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1080px;height:1920px;overflow:hidden;background:#0C0918}
.s{position:relative;width:100%;height:100%;overflow:hidden}
.bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 38%;transform:scale(1.18);transform-origin:50% 28%;filter:brightness(0.96) contrast(1.05) saturate(1.08)}
.sky-veil{position:absolute;left:0;right:0;top:0;height:46%;
  background:linear-gradient(180deg,rgba(10,12,32,.66) 0%,rgba(10,12,32,.26) 56%,transparent 100%)}
.naam{position:absolute;left:50%;top:220px;transform:translateX(-50%);width:62%;z-index:2;
  filter:drop-shadow(0 0 36px rgba(245,196,81,.48)) drop-shadow(0 14px 28px rgba(0,0,0,.8))}
.wm{position:absolute;left:50%;bottom:54px;transform:translateX(-50%);opacity:.56;z-index:3}
.wm img{height:22px;display:block}
</style></head><body><div class="s">
  <img class="bg" src="${dataUrl(path.join(BG_DIR, 'bg4k-prem-mandir.webp'))}"/>
  <div class="sky-veil"></div>
  <div class="naam">${goldSvg('shri_radha/shri_radha_1.svg', 'f2')}</div>
  <div class="wm"><img src="${logo}"/></div>
</div></body></html>`,
  },

  // BEAT 3: PURE VERSE WITH RACK-FOCUS BG — soft living Shri Radha picture + ONLY one calm Laila verse.
  {
    name: 'focus_03_pure_verse_9x16',
    w: 1080,
    h: 1920,
    html: (fc, logo) => `<!doctype html><html><head><meta charset="utf-8"/><style>${fc}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1080px;height:1920px;overflow:hidden;background:#12060A;font-family:'Laila',sans-serif}
.s{position:relative;width:100%;height:100%;overflow:hidden;display:flex;align-items:center;justify-content:center}
.bg{position:absolute;inset:-24px;width:calc(100% + 48px);height:calc(100% + 48px);
  object-fit:cover;object-position:70% 22%;filter:blur(7px) brightness(0.68) saturate(1.12)}
.scrim{position:absolute;inset:0;
  background:radial-gradient(ellipse 92% 52% at 50% 50%,rgba(16,6,10,.56) 0%,rgba(16,6,10,.26) 72%,rgba(16,6,10,.46) 100%)}
.verse{position:relative;z-index:2;padding:0 88px;text-align:center;font-family:'Laila',sans-serif;font-size:64px;font-weight:700;
  line-height:1.58;color:#FFF8EC;letter-spacing:0;text-shadow:0 6px 28px rgba(0,0,0,.85)}
.verse span{color:#FFD96A}
.wm{position:absolute;left:50%;bottom:54px;transform:translateX(-50%);opacity:.52;z-index:3}
.wm img{height:22px;display:block}
</style></head><body><div class="s">
  <img class="bg" src="${dataUrl(path.join(BG_DIR, 'bg-radiant-lotus-goddess.webp'))}"/>
  <div class="scrim"></div>
  <div class="verse">कदा करिष्यसीह मां<br/><span>कृपाकटाक्षभाजनम्</span></div>
  <div class="wm"><img src="${logo}"/></div>
</div></body></html>`,
  },

  // BEAT 4: PURE MANTRA HALO (16:9) — dusk Shiva full-bleed + ONLY one thin orbiting ॐ नमः शिवाय arc.
  {
    name: 'focus_04_pure_halo_16x9',
    w: 1920,
    h: 1080,
    html: (fc, logo) => `<!doctype html><html><head><meta charset="utf-8"/><style>${fc}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1920px;height:1080px;overflow:hidden;background:#090608;font-family:'Laila',sans-serif}
.s{position:relative;width:100%;height:100%;overflow:hidden}
.bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center 32%;filter:brightness(1.02) contrast(1.05) saturate(1.08)}
svg.ring{position:absolute;inset:0;width:100%;height:100%;z-index:2;pointer-events:none}
.wm{position:absolute;left:54px;bottom:42px;opacity:.55;z-index:3}
.wm img{height:22px;display:block}
</style></head><body><div class="s">
  <img class="bg" src="${dataUrl(path.join(BG_DIR, 'bg4k-lord-shiva-1.webp'))}"/>
  <svg class="ring" viewBox="0 0 1920 1080">
    <defs>
      <filter id="ts4" x="-10%" y="-10%" width="120%" height="120%">
        <feDropShadow dx="0" dy="2" stdDeviation="4" flood-color="#000000" flood-opacity="0.82"/>
      </filter>
      <linearGradient id="m4" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#FFFFFF" stop-opacity="1"/>
        <stop offset="56%" stop-color="#FFFFFF" stop-opacity="0.96"/>
        <stop offset="72%" stop-color="#FFFFFF" stop-opacity="0"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
      </linearGradient>
      <mask id="upperMask4"><rect x="760" y="0" width="1160" height="860" fill="url(#m4)"/></mask>
      <path id="p4" d="M 1380,478 m -402,0 a 402,402 0 1,1 804,0 a 402,402 0 1,1 -804,0"/>
    </defs>
    <g mask="url(#upperMask4)">
      <circle cx="1380" cy="478" r="402" fill="none" stroke="#FDE68A" stroke-width="1" opacity="0.24"/>
      <text font-family="Rozha One" font-size="29" font-weight="400" fill="#FFF0BA" opacity="0.92" filter="url(#ts4)">
        <textPath href="#p4" startOffset="12%">ॐ नमः शिवाय   ✦   ॐ नमः शिवाय   ✦   ॐ नमः शिवाय   ✦   ॐ नमः शिवाय</textPath>
      </text>
    </g>
  </svg>
  <div class="wm"><img src="${logo}"/></div>
</div></body></html>`,
  },
];

async function main() {
  const fc = loadFontCss();
  const logo = dataUrl(LOGO_PATH);
  const browser = await playwright.chromium.launch({ args: ['--no-sandbox'] });
  try {
    for (const f of FRAMES) {
      const ctx = await browser.newContext({ viewport: { width: f.w, height: f.h }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await page.setContent(f.html(fc, logo), { waitUntil: 'load' });
      await page.evaluate(() => document.fonts && document.fonts.ready);
      const tmp = path.join(OUT_DIR, `${f.name}.png`);
      const out = path.join(OUT_DIR, `${f.name}.webp`);
      await page.screenshot({ path: tmp, type: 'png' });
      execFileSync('cwebp', ['-quiet', '-q', '88', tmp, '-o', out]);
      fs.unlinkSync(tmp);
      await ctx.close();
      console.log(`[FOCUS] ${f.name}.webp (${f.w}x${f.h}, ${(fs.statSync(out).size / 1024).toFixed(1)} KB)`);
    }
  } finally {
    await browser.close();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
