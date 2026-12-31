#!/usr/bin/env node
/**
 * Making Music — 4K/5K Deity & Temple Expansion (v3 Cinema-Editorial Standard).
 * Produces 12 WebP posters (6 × 1920x1080 + 6 × 1080x1920) with authentic
 * deity-matched sculpted liquid-gold SVG calligraphy and math-centered 9:16 crops.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = '/Users/sakhi/code/vrindopnisad';
const POSTERMAKING = '/Users/sakhi/code/PosterMaking';
const SVG_ROOT = '/Users/sakhi/Downloads/naam_sab_kuch/svgs';
const BG_DIR = path.join(ROOT, 'scratch/making-music/assets/backgrounds');
const OUT_DIR = path.join(ROOT, 'scratch/making-music/posters');
const FONTS_DIR = '/Users/sakhi/code/vrindopnisad-release-pack/.fonts';
const LOGO_PATH = path.join(POSTERMAKING, 'assets/vrindopnishad-white-logo.png');

const require = createRequire(import.meta.url);
const playwright = require(path.join(ROOT, 'node_modules/playwright'));

function loadFontCss() {
  const localCss = path.join(FONTS_DIR, 'fonts_local.css');
  if (!fs.existsSync(localCss)) return '';
  return fs.readFileSync(localCss, 'utf8').replace(/url\((['"]?)(?!data:)([^)'"]+)\1\)/g, (m, q, rel) => {
    const abs = path.resolve(FONTS_DIR, rel.split('?')[0].split('#')[0]);
    if (!fs.existsSync(abs)) return m;
    const ext = path.extname(abs).slice(1).toLowerCase();
    const mime = ext === 'woff2' ? 'font/woff2' : 'font/ttf';
    return `url(data:${mime};base64,${fs.readFileSync(abs).toString('base64')})`;
  });
}
function toDataUrl(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const mime = ext === '.webp' ? 'image/webp' : ext === '.png' ? 'image/png' : 'image/jpeg';
  return `data:${mime};base64,${fs.readFileSync(filePath).toString('base64')}`;
}
function loadGoldSvg(relPath, gradId) {
  const full = path.join(SVG_ROOT, relPath);
  let raw = fs.readFileSync(full, 'utf8')
    .replace(/<\?xml[\s\S]*?\?>/i, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<metadata[\s\S]*?<\/metadata>/gi, '');
  const defs = `<defs><linearGradient id="${gradId}" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#FFF5D4"/><stop offset="46%" stop-color="#F0C25B"/><stop offset="100%" stop-color="#B9781A"/></linearGradient></defs>`;
  raw = raw.replace(/(<svg[^>]*>)/i, `$1${defs}`);
  raw = raw.replace(/fill\s*=\s*"#000000"|fill\s*=\s*"#000"|fill\s*=\s*"black"/gi, `fill="url(#${gradId})"`);
  raw = raw.replace(/<svg\s+([^>]*?)width="[^"]*"\s*height="[^"]*"/i, '<svg $1');
  raw = raw.replace(/<svg\s+/i, '<svg style="width:100%;height:auto;display:block;overflow:visible;" ');
  return raw;
}

const EXPANSION = [
  { id: 'exp4k-shiva-dusk', bg: 'bg4k-lord-shiva-1.webp', pos16: 'center 30%', pos9: '82% 28%', svg: 'shri_shiv/shri_shiv_1.svg', layout: 'center-left', sub: 'संध्या घण्टानाद · महादेव', brandText: 'VRINDOPNISHAD', scrim: 'left-soft' },
  { id: 'exp4k-ram-hanuman', bg: 'bg4k-shri-ram.webp', pos16: 'center 22%', pos9: '50% 22%', svg: 'shri_ram/shri_ram_1.svg', layout: 'bottom-left', sub: 'वाल्मीकि रामायण महागाथा', brandText: 'वृन्दोपनिषद्', scrim: 'bl-rich' },
  { id: 'exp4k-ayodhya-ram', bg: 'bg4k-ayodhya-mandir.webp', pos16: 'center 50%', pos9: '50% 50%', svg: 'shri_ram/shri_ram_2.svg', layout: 'center-left-tight', sub: 'जै जै श्री अवध किशोर', brandText: 'VRINDOPNISHAD', scrim: 'none' },
  { id: 'exp4k-prem-mandir', bg: 'bg4k-prem-mandir.webp', pos16: 'center 42%', pos9: '27% 40%', svg: 'radhe_a/radhe_a_1.svg', layout: 'center-right', sub: 'वृन्दावन धाम · यमुना संध्या', brandText: 'वृन्दोपनिषद्', scrim: 'right-soft' },
  { id: 'exp4k-jagannath-puri', bg: 'bg4k-jagannath-puri.webp', pos16: 'center 36%', pos9: '82% 35%', svg: 'shri_krishna/shri_krishna_1.svg', layout: 'center-left', sub: 'आहे नील शैल · भक्त सालबेग', brandText: 'VRINDOPNISHAD', scrim: 'left-soft' },
  { id: 'exp4k-cosmic-krishna', bg: 'bg5k-lord-krishna.webp', pos16: 'center 26%', pos9: '50% 26%', svg: 'shri_krishna/shri_krishna_3.svg', layout: 'center-left', sub: 'रात्रि मुरली · शांत ध्यान', brandText: 'VRINDOPNISHAD', scrim: 'none' },
];

function scrimCss(mode, isWide) {
  if (!isWide) return 'linear-gradient(180deg, transparent 0%, transparent 48%, rgba(8,5,4,0.52) 74%, rgba(6,4,4,0.86) 100%)';
  if (mode === 'none') return 'linear-gradient(180deg, transparent 78%, rgba(6,4,4,0.42) 100%)';
  if (mode === 'left-soft') return 'linear-gradient(90deg, rgba(8,6,4,0.56) 0%, rgba(8,6,4,0.22) 38%, transparent 62%)';
  if (mode === 'right-soft') return 'linear-gradient(270deg, rgba(8,10,20,0.62) 0%, rgba(8,10,20,0.24) 40%, transparent 64%)';
  if (mode === 'bl-rich') return 'radial-gradient(ellipse 46% 52% at 18% 82%, rgba(8,6,4,0.74) 0%, rgba(8,6,4,0.28) 58%, transparent 100%)';
  return 'none';
}
function layoutStyle(layout, isWide) {
  if (!isWide) return 'left:50%;bottom:136px;transform:translateX(-50%);width:68%;text-align:center;align-items:center;';
  if (layout === 'center-left-tight') return 'left:54px;top:50%;transform:translateY(-50%);width:24%;text-align:center;align-items:center;';
  if (layout === 'center-left') return 'left:92px;top:50%;transform:translateY(-50%);width:34%;text-align:center;align-items:center;';
  if (layout === 'center-right') return 'right:92px;top:50%;transform:translateY(-50%);width:33%;text-align:center;align-items:center;';
  return 'left:82px;bottom:92px;width:28%;text-align:center;align-items:center;';
}

async function main() {
  const fontCss = loadFontCss();
  const logoUrl = toDataUrl(LOGO_PATH);
  const browser = await playwright.chromium.launch({ args: ['--no-sandbox'] });
  const results = [];
  try {
    const pW = await (await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })).newPage();
    const pV = await (await browser.newContext({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 })).newPage();
    for (let i = 0; i < EXPANSION.length; i++) {
      const s = EXPANSION[i];
      const bgUrl = toDataUrl(path.join(BG_DIR, s.bg));
      const svgMarkup = loadGoldSvg(s.svg, `e4k_${i}`);
      const isDeva = /[^\x00-\x7F]/.test(s.brandText);
      for (const [label, page, w, h] of [['16x9', pW, 1920, 1080], ['9x16', pV, 1080, 1920]]) {
        const isWide = w > h;
        const logoPos = !isWide ? 'left:50%;bottom:50px;transform:translateX(-50%);' : (s.layout.startsWith('center-left') ? 'left:58px;top:44px;' : 'left:50%;bottom:36px;transform:translateX(-50%);');
        const html = `<!doctype html><html lang="hi"><head><meta charset="utf-8"/><style>${fontCss}
*{box-sizing:border-box;margin:0;padding:0}html,body{width:${w}px;height:${h}px;overflow:hidden;background:#090605;font-family:'Laila',sans-serif}
.c{position:relative;width:100%;height:100%;overflow:hidden}
.bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:${isWide ? s.pos16 : s.pos9};filter:brightness(0.98) contrast(1.04) saturate(1.07)}
.scrim{position:absolute;inset:0;background:${scrimCss(s.scrim, isWide)};pointer-events:none}
.corner{position:absolute;width:${isWide ? 44 : 38}px;height:${isWide ? 44 : 38}px;border-color:rgba(246,210,130,0.34);border-style:solid;pointer-events:none;z-index:6}
.tl{top:28px;left:28px;border-width:1.5px 0 0 1.5px}.tr{top:28px;right:28px;border-width:1.5px 1.5px 0 0}.bl{bottom:28px;left:28px;border-width:0 0 1.5px 1.5px}.br{bottom:28px;right:28px;border-width:0 1.5px 1.5px 0}
.lk{position:absolute;z-index:8;display:flex;flex-direction:column;${layoutStyle(s.layout, isWide)}}
.sw{width:100%;filter:drop-shadow(0 10px 26px rgba(0,0,0,0.82)) drop-shadow(0 2px 6px rgba(0,0,0,0.65))}
.hl{width:92px;height:1px;margin:${isWide ? '18px 0 14px' : '22px 0 16px'};background:linear-gradient(90deg,transparent 0%,rgba(244,200,108,0.72) 50%,transparent 100%)}
.sub{font-family:'Laila',sans-serif;font-size:${isWide ? 25 : 29}px;font-weight:600;color:rgba(255,245,224,0.96);letter-spacing:.02em;text-shadow:0 3px 16px rgba(0,0,0,0.92)}
.brnd{position:absolute;z-index:9;display:flex;align-items:center;gap:10px;opacity:.9;${logoPos}}
.brnd img{height:${isWide ? 28 : 32}px;width:auto;filter:drop-shadow(0 2px 8px rgba(0,0,0,0.72))}
.brnd span{font-family:'Laila',sans-serif;font-size:${isDeva ? (isWide ? 22 : 24) : (isWide ? 16 : 18)}px;font-weight:600;letter-spacing:${isDeva ? '.03em' : '.2em'};color:rgba(255,246,228,0.94);text-shadow:0 2px 10px rgba(0,0,0,0.85)}
</style></head><body><div class="c"><img class="bg" src="${bgUrl}"/><div class="scrim"></div><div class="corner tl"></div><div class="corner tr"></div><div class="corner bl"></div><div class="corner br"></div><div class="lk"><div class="sw">${svgMarkup}</div><div class="hl"></div><div class="sub">${s.sub}</div></div><div class="brnd"><img src="${logoUrl}"/><span>${s.brandText}</span></div></div></body></html>`;
        await page.setContent(html, { waitUntil: 'load' });
        await page.evaluate(() => document.fonts && document.fonts.ready);
        const tmp = path.join(OUT_DIR, `${s.id}-${label}.png`);
        const out = path.join(OUT_DIR, `${s.id}-${label}.webp`);
        await page.screenshot({ path: tmp, type: 'png' });
        execFileSync('cwebp', ['-quiet', '-q', '88', tmp, '-o', out]);
        fs.unlinkSync(tmp);
        const kb = Number((fs.statSync(out).size / 1024).toFixed(1));
        console.log(`[4K POSTER] ${path.basename(out).padEnd(32)} ${w}x${h} ${kb} KB`);
        results.push({ id: s.id, aspect: label, file: out, kb });
      }
    }
  } finally {
    await browser.close();
  }
  console.log(`\nDONE: ${results.length} 4K/5K v3 hero WebP posters -> ${OUT_DIR}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
