#!/usr/bin/env node
/**
 * Making Music — Cinema Editorial Hero Poster Engine (v3).
 *
 * Matches Shri_Harivansh_Live_Poster_1920x1080.jpg + 06_Modular_Bhajan_Posters:
 *   1. ONE monumental, FULL-BRIGHTNESS, tack-sharp hero photograph (zero muddy dark wash,
 *      zero pasted cutout collages, zero wireframe rings).
 *   2. REAL sculpted liquid-gold SVG Devanagari calligraphy straight from
 *      ~/Downloads/naam_sab_kuch/svgs/ (multi-stop metallic gold gradient + soft depth shadow).
 *   3. Whisper-thin open architectural corner-bracket frame + ONE tiny Vrindopnisad crest.
 *   4. ZERO eyebrow pill chips, ZERO BPM/slug dashboard spam, ONLY calm Devanagari subtitle.
 *   5. Compressed WebP output (1920x1080 YouTube + 1080x1920 Shorts/Reels).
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

fs.mkdirSync(OUT_DIR, { recursive: true });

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

/** Inject a rich metallic gold SVG linearGradient into any monochrome calligraphy SVG */
function loadGoldSvg(relPath, gradId = 'goldGrad', palette = 'gold') {
  const full = path.join(SVG_ROOT, relPath);
  if (!fs.existsSync(full)) throw new Error(`Missing calligraphy SVG: ${full}`);
  let raw = fs.readFileSync(full, 'utf8')
    .replace(/<\?xml[\s\S]*?\?>/i, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<metadata[\s\S]*?<\/metadata>/gi, '');

  const stops = palette === 'pearl'
    ? `<stop offset="0%" stop-color="#FFFFFF"/><stop offset="48%" stop-color="#F7E6B5"/><stop offset="100%" stop-color="#D49B38"/>`
    : `<stop offset="0%" stop-color="#FFF5D4"/><stop offset="45%" stop-color="#F0C25B"/><stop offset="100%" stop-color="#B9781A"/>`;

  const defs = `<defs><linearGradient id="${gradId}" x1="0%" y1="0%" x2="0%" y2="100%">${stops}</linearGradient></defs>`;
  raw = raw.replace(/(<svg[^>]*>)/i, `$1${defs}`);
  raw = raw.replace(/fill\s*=\s*"#000000"|fill\s*=\s*"#000"|fill\s*=\s*"black"/gi, `fill="url(#${gradId})"`);
  raw = raw.replace(/<svg\s+([^>]*?)width="[^"]*"\s*height="[^"]*"/i, '<svg $1');
  raw = raw.replace(/<svg\s+/i, '<svg style="width:100%;height:auto;display:block;overflow:visible;" ');
  return raw;
}

// Visually audited hero frames from all_bgs_grid.jpg — every single one paired by composition & negative space!
const SHOWCASE_POSTERS = [
  {
    id: 'mm-naam108-001',
    bg: 'darshan-hq-07-55537389317.webp', // Pujya Premanand Ji arms raised in pink rose petals!
    pos16: 'center 22%',
    pos9: 'center 20%',
    svg: 'shri_harivansh/4_waves.svg',
    layout: 'bottom-right', // Matches Shri_Harivansh_Live_Poster benchmark!
    sub: 'अखण्ड १०८ महासंकीर्तन',
    brandText: 'वृन्दोपनिषद्',
    scrim: 'br',
    palette: 'gold',
    zoom: 1.0,
  },
  {
    id: 'mm-sympho-001',
    bg: 'bg-radiant-lotus-goddess.webp', // Close-up luminous Shri Radha with lotus
    pos16: '72% 24%',
    pos9: '70% 18%',
    svg: 'shri_radha/shri_radha_1.svg',
    layout: 'center-left', // Open glowing veil on the left, Radha's face untouched on the right!
    sub: 'श्री राधा कृपा कटाक्ष स्तोत्रम्',
    brandText: 'VRINDOPNISHAD',
    scrim: 'left',
    palette: 'gold',
    zoom: 1.02,
  },
  {
    id: 'mm-mashup-001',
    bg: 'darshan-hq-25-55560308220.webp', // Vibrant floral Yugal Sarkar
    pos16: 'center 22%',
    pos9: 'center 24%',
    svg: 'radhe_a/radhe_a_1.svg',
    layout: 'bottom-right-low',
    sub: 'रसिक महासंकलन · युगल रस',
    brandText: 'वृन्दोपनिषद्',
    scrim: 'br-rich',
    palette: 'pearl',
    zoom: 1.0,
  },
  {
    id: 'mm-lofi-001',
    bg: 'bg-moonlit-krishna-lake.webp', // Moonlit Krishna & calves by sacred Yamuna
    pos16: 'center 32%',
    pos9: '90% 24%',
    svg: 'shri_krishna/shri_krishna_1.svg',
    layout: 'center-left', // Clear moonlit Yamuna sky on the left, Krishna untouched on the right!
    sub: 'रात्रि यमुना · शांत ध्यान',
    brandText: 'VRINDOPNISHAD',
    scrim: 'left-soft',
    palette: 'pearl',
    zoom: 1.02,
  },
  {
    id: 'mm-epic-r-001',
    bg: 'darshan-hq-10-55613500097.webp', // Ethereal white-flower Yugal Sarkar
    pos16: 'center 24%',
    pos9: 'center 24%',
    svg: 'shri_radha/shri_radha_2.svg',
    layout: 'bottom-right-low',
    sub: 'निकुञ्ज महासंकलन · युगल सरकार',
    brandText: 'वृन्दोपनिषद्',
    scrim: 'br-rich',
    palette: 'gold',
    zoom: 1.0,
  },
  {
    id: 'mm-bal-le-001',
    bg: 'bg-moonlit-krishna-ghat.webp', // Moonlit flute-playing Bal Krishna & peacock
    pos16: '66% 24%',
    pos9: '84% 22%',
    svg: 'shri_krishna/shri_krishna_3.svg',
    layout: 'center-left',
    sub: 'अँखियां हरि दर्शन की प्यासी · सूरदास जी',
    brandText: 'VRINDOPNISHAD',
    scrim: 'left-soft',
    palette: 'gold',
    zoom: 1.02,
  },
  {
    id: 'mm-gita-w-001',
    bg: 'darshan-hq-12-55692243419.webp', // Radiant lotus-green Shri Ladli Ji
    pos16: 'center 22%',
    pos9: 'center 20%',
    svg: 'radhe_b/radhe_b_1.svg',
    layout: 'bottom-right-low',
    sub: 'श्री राधा सुधा निधि',
    brandText: 'वृन्दोपनिषद्',
    scrim: 'br-rich',
    palette: 'gold',
    zoom: 1.02,
  },
  {
    id: 'mm-raag-001',
    bg: 'darshan-hq-13-54408364897.webp', // Singing kirtan close-up — dark calm room on right!
    pos16: '24% 20%',
    pos9: 'center 20%',
    svg: 'shri_harivansh/1_flute.svg',
    layout: 'center-right',
    sub: 'राग यमन · ब्रह्म मुहूर्त',
    brandText: 'VRINDOPNISHAD',
    scrim: 'right',
    palette: 'gold',
    zoom: 1.02,
  },
];

function scrimCss(mode, isWide) {
  if (!isWide) {
    return 'linear-gradient(180deg, rgba(10,6,4,0.0) 0%, rgba(10,6,4,0.0) 44%, rgba(10,6,4,0.52) 72%, rgba(8,5,4,0.88) 100%)';
  }
  switch (mode) {
    case 'br':
      return 'radial-gradient(ellipse 46% 52% at 84% 76%, rgba(14,8,4,0.68) 0%, rgba(14,8,4,0.28) 56%, transparent 100%), linear-gradient(180deg, transparent 74%, rgba(8,5,4,0.58) 100%)';
    case 'br-rich':
      return 'radial-gradient(ellipse 52% 60% at 82% 76%, rgba(10,6,4,0.78) 0%, rgba(10,6,4,0.38) 58%, transparent 100%), linear-gradient(180deg, transparent 74%, rgba(8,5,4,0.62) 100%)';
    case 'left':
      return 'linear-gradient(90deg, rgba(10,6,6,0.84) 0%, rgba(10,6,6,0.56) 36%, rgba(10,6,6,0.08) 58%, transparent 100%)';
    case 'left-soft':
      return 'linear-gradient(90deg, rgba(6,10,22,0.74) 0%, rgba(6,10,22,0.38) 38%, rgba(6,10,22,0.04) 58%, transparent 100%)';
    case 'right':
      return 'linear-gradient(270deg, rgba(10,7,4,0.86) 0%, rgba(10,7,4,0.58) 38%, rgba(10,7,4,0.06) 60%, transparent 100%)';
    case 'bottom':
    default:
      return 'linear-gradient(180deg, rgba(10,6,4,0.0) 0%, rgba(10,6,4,0.0) 48%, rgba(10,6,4,0.68) 80%, rgba(8,5,4,0.88) 100%)';
  }
}

function layoutStyle(layout, isWide) {
  if (!isWide) {
    return 'left: 50%; bottom: 138px; transform: translateX(-50%); width: 70%; text-align: center; align-items: center;';
  }
  switch (layout) {
    case 'bottom-right':
      return 'right: 92px; bottom: 112px; width: 32%; text-align: center; align-items: center;';
    case 'bottom-right-low':
      return 'right: 78px; bottom: 82px; width: 25%; text-align: center; align-items: center;';
    case 'center-right':
      return 'right: 100px; top: 50%; transform: translateY(-50%); width: 38%; text-align: center; align-items: center;';
    case 'center-left':
      return 'left: 96px; top: 50%; transform: translateY(-50%); width: 38%; text-align: center; align-items: center;';
    case 'bottom-center':
    default:
      return 'left: 50%; bottom: 104px; transform: translateX(-50%); width: 36%; text-align: center; align-items: center;';
  }
}

function buildHtml({ width, height, fontCss, bgUrl, logoUrl, svgMarkup, spec }) {
  const isWide = width > height;
  const isDeva = /[^\x00-\x7F]/.test(spec.brandText);
  const logoPos = !isWide
    ? 'left: 50%; bottom: 52px; transform: translateX(-50%);'
    : (spec.layout === 'center-left'
        ? 'left: 62px; top: 48px;'
        : (spec.layout === 'center-right'
            ? 'right: 62px; top: 48px;'
            : 'left: 50%; bottom: 38px; transform: translateX(-50%);'));

  return `<!doctype html>
<html lang="hi">
<head>
<meta charset="utf-8" />
<style>
${fontCss}
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body {
  width: ${width}px; height: ${height}px; overflow: hidden;
  background: #0B0705; font-family: 'Laila', sans-serif;
}
.canvas { position: relative; width: 100%; height: 100%; overflow: hidden; }
.hero-photo {
  position: absolute; inset: 0; width: 100%; height: 100%;
  object-fit: cover;
  object-position: ${isWide ? spec.pos16 : spec.pos9};
  filter: brightness(0.97) contrast(1.05) saturate(1.09);
  transform: scale(${spec.zoom || 1.0});
}
/* Whisper-soft directional edge scrim ONLY behind calligraphy — hero stays vibrant & natural! */
.scrim {
  position: absolute; inset: 0;
  background: ${scrimCss(spec.scrim, isWide)};
  pointer-events: none;
}
/* Ultra-minimal open architectural corner brackets matching Shri_Harivansh_Live_Poster */
.corner {
  position: absolute; width: ${isWide ? '46px' : '40px'}; height: ${isWide ? '46px' : '40px'};
  border-color: rgba(246, 210, 130, 0.38); border-style: solid; pointer-events: none; z-index: 6;
}
.c-tl { top: 28px; left: 28px; border-width: 1.5px 0 0 1.5px; }
.c-tr { top: 28px; right: 28px; border-width: 1.5px 1.5px 0 0; }
.c-bl { bottom: 28px; left: 28px; border-width: 0 0 1.5px 1.5px; }
.c-br { bottom: 28px; right: 28px; border-width: 0 1.5px 1.5px 0; }
.lockup {
  position: absolute; z-index: 8;
  display: flex; flex-direction: column;
  ${layoutStyle(spec.layout, isWide)}
}
.svg-wrap {
  width: 100%;
  filter: drop-shadow(0 10px 26px rgba(0, 0, 0, 0.82)) drop-shadow(0 2px 6px rgba(0, 0, 0, 0.65));
}
.hairline {
  width: 96px; height: 1px; margin: ${isWide ? '18px 0 16px' : '24px 0 18px'};
  background: linear-gradient(90deg, transparent 0%, rgba(244, 200, 108, 0.72) 50%, transparent 100%);
}
.subtitle {
  font-family: 'Laila', sans-serif;
  font-size: ${isWide ? '26px' : '30px'};
  font-weight: 600;
  color: rgba(255, 245, 224, 0.96);
  letter-spacing: 0.02em;
  text-shadow: 0 3px 16px rgba(0, 0, 0, 0.92), 0 1px 4px rgba(0, 0, 0, 0.88);
}
.brand {
  position: absolute; z-index: 9;
  display: flex; align-items: center; gap: 10px;
  opacity: 0.90;
  ${logoPos}
}
.brand img {
  height: ${isWide ? '28px' : '32px'}; width: auto;
  filter: drop-shadow(0 2px 8px rgba(0,0,0,0.72));
}
.brand span {
  font-family: 'Laila', sans-serif;
  font-size: ${isDeva ? (isWide ? '22px' : '25px') : (isWide ? '16px' : '18px')};
  font-weight: 600;
  letter-spacing: ${isDeva ? '0.03em' : '0.20em'};
  color: rgba(255, 246, 228, 0.94);
  text-shadow: 0 2px 10px rgba(0,0,0,0.85);
}
</style>
</head>
<body>
  <div class="canvas">
    <img class="hero-photo" src="${bgUrl}" alt="" />
    <div class="scrim"></div>
    <div class="corner c-tl"></div>
    <div class="corner c-tr"></div>
    <div class="corner c-bl"></div>
    <div class="corner c-br"></div>
    <div class="lockup">
      <div class="svg-wrap">${svgMarkup}</div>
      <div class="hairline"></div>
      <div class="subtitle">${spec.sub}</div>
    </div>
    <div class="brand">
      <img src="${logoUrl}" alt="" />
      <span>${spec.brandText}</span>
    </div>
  </div>
</body>
</html>`;
}

async function main() {
  const fontCss = loadFontCss();
  const logoUrl = toDataUrl(LOGO_PATH);

  // Verify fallback SVG paths gracefully (shri_sitaram folder naming check)
  for (const spec of SHOWCASE_POSTERS) {
    const full = path.join(SVG_ROOT, spec.svg);
    if (!fs.existsSync(full)) {
      const dir = path.dirname(full);
      const firstSvg = fs.existsSync(dir) ? fs.readdirSync(dir).find((f) => f.endsWith('.svg')) : null;
      if (firstSvg) spec.svg = path.join(path.dirname(spec.svg), firstSvg);
    }
  }

  const browser = await playwright.chromium.launch({ args: ['--no-sandbox'] });
  const results = [];
  try {
    const pWide = await (await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })).newPage();
    const pVert = await (await browser.newContext({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 })).newPage();

    for (let i = 0; i < SHOWCASE_POSTERS.length; i++) {
      const spec = SHOWCASE_POSTERS[i];
      const bgUrl = toDataUrl(path.join(BG_DIR, spec.bg));
      const svgMarkup = loadGoldSvg(spec.svg, `g_${i}`, spec.palette);

      for (const [label, page, w, h] of [['16x9', pWide, 1920, 1080], ['9x16', pVert, 1080, 1920]]) {
        const html = buildHtml({ width: w, height: h, fontCss, bgUrl, logoUrl, svgMarkup, spec });
        await page.setContent(html, { waitUntil: 'load' });
        await page.evaluate(() => document.fonts && document.fonts.ready);
        const tmpPng = path.join(OUT_DIR, `${spec.id}-${label}.png`);
        const outWebp = path.join(OUT_DIR, `${spec.id}-${label}.webp`);
        await page.screenshot({ path: tmpPng, type: 'png' });
        execFileSync('cwebp', ['-quiet', '-q', '88', tmpPng, '-o', outWebp]);
        fs.unlinkSync(tmpPng);
        const kb = Number((fs.statSync(outWebp).size / 1024).toFixed(1));
        console.log(`[V3 POSTER] ${path.basename(outWebp).padEnd(32)} ${w}x${h} ${kb} KB | ${spec.svg}`);
        results.push({ id: spec.id, aspect: label, file: outWebp, svg: spec.svg, bg: spec.bg, kb });
      }
    }
  } finally {
    await browser.close();
  }

  fs.writeFileSync(path.join(OUT_DIR, 'hero-posters-index.json'), JSON.stringify({ version: 'v3-cinema-editorial', generated: results.length, posters: results }, null, 2));
  console.log(`\nDONE: ${results.length} v3 cinema-editorial WebP posters -> ${OUT_DIR}`);
}

main().catch((err) => { console.error(err); process.exit(1); });
