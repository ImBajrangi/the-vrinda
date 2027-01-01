#!/usr/bin/env node
/**
 * Vaani Growth Wave 1 — Real-Darshan Thumbnails, Chapter Cards & Community Wallpaper Carousels.
 *
 * Rules enforced:
 *  - Real Darshan photography ONLY (zero synthetic/AI neon wallpapers).
 *  - Sculpted liquid-gold Devanagari SVGs from ~/Downloads/naam_sab_kuch/svgs/.
 *  - Embedded Laila-Bold.ttf + Rozha One (letter-spacing: 0 on Devanagari).
 *  - Zero sharp shadow edges (wide multi-stop feathered scrims + generous padding).
 *  - Outputs WebP master + <2MB JPG for YouTube Studio upload.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = '/Users/sakhi/Code/vrindopnisad';
const ASSETS = path.join(ROOT, 'scratch/making-music/assets');
const BG_DIR = path.join(ASSETS, 'backgrounds');
const PIN_BG = path.join(BG_DIR, 'pinterest');
const FLICKR = path.join(ASSETS, 'flickr-premanand/photos');
const PIN_RK = path.join(ASSETS, 'pinterest-deities/radha_krishna');
const PIN_K = path.join(ASSETS, 'pinterest-deities/krishna');
const PIN_SAINT = path.join(ASSETS, 'pinterest-deities/saint_or_devotee');
const SVG_ROOT = '/Users/sakhi/Downloads/naam_sab_kuch/svgs';
const FONTS_DIR = '/Users/sakhi/Code/vrindopnisad-release-pack/.fonts';
const LAILA_TTF = '/Users/sakhi/Downloads/naam_sab_kuch/code/horizontal_circle_loop/assets/Laila-Bold.ttf';
const LOGO_PATH = '/Users/sakhi/Code/PosterMaking/assets/vrindopnishad-white-logo.png';

const OUT = '/Users/sakhi/Downloads/VAANI_GROWTH_WAVE_1';
const THUMB_DIR = path.join(OUT, '01_Long_Loop_Flagships/thumbnails');
const OVERLAY_DIR = path.join(OUT, '_work/overlays');
const COMM_DIR = path.join(OUT, '03_Community_Wallpaper_Carousels');

for (const d of [THUMB_DIR, OVERLAY_DIR, COMM_DIR]) fs.mkdirSync(d, { recursive: true });

const require = createRequire(import.meta.url);
const playwright = require(path.join(ROOT, 'node_modules/playwright'));

function loadFontCss() {
  let css = '';
  const localCss = path.join(FONTS_DIR, 'fonts_local.css');
  if (fs.existsSync(localCss)) {
    css += fs.readFileSync(localCss, 'utf8').replace(/url\((['"]?)(?!data:)([^)'"]+)\1\)/g, (m, q, rel) => {
      const abs = path.resolve(FONTS_DIR, rel.split('?')[0].split('#')[0]);
      if (!fs.existsSync(abs)) return m;
      const ext = path.extname(abs).slice(1).toLowerCase();
      const mime = ext === 'woff2' ? 'font/woff2' : 'font/ttf';
      return `url(data:${mime};base64,${fs.readFileSync(abs).toString('base64')})`;
    });
  }
  if (fs.existsSync(LAILA_TTF)) {
    css += `\n@font-face { font-family: 'Laila'; src: url(data:font/ttf;base64,${fs.readFileSync(LAILA_TTF).toString('base64')}) format('truetype'); font-weight: 700; font-style: normal; font-display: block; }\n`;
  }
  return css;
}

function dataUrl(p) {
  const ext = path.extname(p).toLowerCase();
  const mime = ext === '.webp' ? 'image/webp' : ext === '.png' ? 'image/png' : 'image/jpeg';
  return `data:${mime};base64,${fs.readFileSync(p).toString('base64')}`;
}

function goldSvg(relPath, gid, palette = 'gold') {
  const full = path.join(SVG_ROOT, relPath);
  if (!fs.existsSync(full)) throw new Error(`Missing SVG: ${full}`);
  let raw = fs.readFileSync(full, 'utf8')
    .replace(/<\?xml[\s\S]*?\?>/i, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<metadata[\s\S]*?<\/metadata>/gi, '');
  const stops = palette === 'pearl'
    ? `<stop offset="0%" stop-color="#FFFFFF"/><stop offset="48%" stop-color="#F7E6B5"/><stop offset="100%" stop-color="#D49B38"/>`
    : `<stop offset="0%" stop-color="#FFF7DC"/><stop offset="44%" stop-color="#F2C45E"/><stop offset="100%" stop-color="#BA791B"/>`;
  const defs = `<defs><linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">${stops}</linearGradient></defs>`;
  raw = raw.replace(/(<svg[^>]*>)/i, `$1${defs}`);
  raw = raw.replace(/fill\s*=\s*"(?:#000000|#000|black)"/gi, `fill="url(#${gid})"`);
  raw = raw.replace(/<svg\s+([^>]*?)width="[^"]*"\s*height="[^"]*"/i, '<svg $1');
  raw = raw.replace(/<svg\s+/i, '<svg style="width:100%;height:auto;display:block;overflow:visible;" ');
  return raw;
}

function saveJpgAndWebp(tmpPng, baseOutNoExt) {
  const webpPath = `${baseOutNoExt}.webp`;
  const jpgPath = `${baseOutNoExt}.jpg`;
  execFileSync('/opt/homebrew/bin/cwebp', ['-quiet', '-q', '88', tmpPng, '-o', webpPath]);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', tmpPng, '-q:v', '2', '-pix_fmt', 'yuvj420p', jpgPath]);
  fs.unlinkSync(tmpPng);
  return { webpPath, jpgPath };
}

const THUMBNAILS = [
  {
    slug: '01_radhavallabh_harivansh_10m',
    bg: path.join(BG_DIR, 'darshan-hq-07-55537389317.webp'),
    pos: 'center 20%',
    svg: 'shri_harivansh/5_gpt_flute_lotus.svg',
    metaTop: '10 MIN',
    metaBot: '108 नाम जप',
    sub: 'जय जय राधावल्लभ श्री हरिवंश',
    caption: 'राजेन्द्रदास जी महाराज × हित अम्बरीष जी',
    layout: 'bottom-right',
    svgWidth: 660,
    scrim: 'br-rich',
  },
  {
    slug: '02_akhand_radha_naam_30m',
    bg: path.join(BG_DIR, 'darshan-hq-25-55560308220.webp'),
    pos: 'center 22%',
    svg: 'jai_shri_radhe/jai_shri_radhe_1.svg',
    metaTop: '30 MIN',
    metaBot: 'अखण्ड कीर्तन',
    sub: 'अखण्ड राधा युगल नाम महाकीर्तन',
    caption: '8 पावन ब्रज कीर्तन · निरंतर पाठ',
    layout: 'bottom-right',
    svgWidth: 680,
    scrim: 'br-rich',
  },
  {
    slug: '03_braj_holi_jukebox_39m',
    bg: path.join(BG_DIR, 'bg-radha-vallabh-laal.webp'),
    pos: 'center 18%',
    svg: 'holi_rasiya/holi_rasiya_1.svg',
    metaTop: '39 MIN',
    metaBot: 'निरंतर धमाल',
    sub: 'ब्रज होली व फाग रसिया महासंकलन',
    caption: '12 पारंपरिक धमाल · बरसाना व वृन्दावन',
    layout: 'bottom-left',
    svgWidth: 650,
    scrim: 'bl-rich',
  },
  {
    slug: '04_radha_kripa_kataksh_12m',
    bg: path.join(BG_DIR, 'darshan-hq-10-55613500097.webp'),
    pos: 'center 20%',
    svg: 'shri_radha/shri_radha_1.svg',
    metaTop: '12 MIN',
    metaBot: '4 आवृत्ति',
    sub: 'श्री राधा कृपा कटाक्ष स्तोत्रम्',
    caption: 'संपूर्ण स्तोत्र · 4 आवृत्ति · 12 मिनट ध्यान',
    layout: 'bottom-right',
    svgWidth: 640,
    scrim: 'br-rich',
  },
  {
    slug: '05_divya_ashtakam_23m',
    bg: path.join(PIN_BG, 'pin-keshighat-golden.webp'),
    pos: 'center 42%',
    svg: 'ashtakam/ashtakam_1.svg',
    metaTop: '23 MIN',
    metaBot: '6 स्तोत्र पाठ',
    sub: 'दिव्य अष्टकम् महासंकलन',
    caption: 'युगलाष्टक · यमुनाष्टक · गोविन्दाष्टक · राधाष्टक',
    layout: 'center-left',
    svgWidth: 640,
    scrim: 'left',
  },
  {
    slug: '06_radhavallabh_harivansh_1hr',
    bg: path.join(BG_DIR, 'darshan-hq-12-55692243419.webp'),
    pos: 'center 18%',
    svg: 'shri_radhavallabh/shri_radhavallabh_1.svg',
    metaTop: '1 HOUR',
    metaBot: 'अखण्ड संकीर्तन',
    sub: 'अखण्ड नाम संकीर्तन · गहरा ध्यान',
    caption: 'प्रातः स्मरण व शांति हेतु · राजेन्द्रदास जी महाराज',
    layout: 'bottom-right',
    svgWidth: 700,
    scrim: 'br-rich',
  },
];

// Chapter & cycle overlay cards (transparent 1920x1080 PNG, soft feathered glow, zero hard box!)
const OVERLAY_SPECS = JSON.parse(fs.readFileSync(path.join(OUT, '_work/overlay_specs.json'), 'utf8'));

// 4 Community Tab Wallpaper Carousels (6 curated Real-Darshan vertical 1080x1350 images each)
const CAROUSELS = [
  {
    folder: '01_Shri_Radha_Rani_and_Yugal_Darshan',
    files: [
      path.join(PIN_RK, 'radha_krishna_1064960643128312963_5c158b38.webp'),
      path.join(PIN_RK, 'radha_krishna_1148558711230987954_a49aa849.webp'),
      path.join(PIN_RK, 'radha_krishna_1095711784379626264_d90d6430.webp'),
      path.join(PIN_RK, 'radha_krishna_1025343040193335527_cd2e92f8.webp'),
      path.join(PIN_RK, 'radha_krishna_1148558711230988035_3547b893.webp'),
      path.join(PIN_RK, 'radha_krishna_1000784348420383562_bd6e882a.webp'),
    ],
  },
  {
    folder: '02_Pujya_Premanand_Ji_Maharaj_HD',
    files: [
      path.join(FLICKR, 'premanand_53562849031_cefb17.webp'),
      path.join(FLICKR, 'premanand_53563041028_11fd7f.webp'),
      path.join(FLICKR, 'premanand_53563041103_ba1652.webp'),
      path.join(FLICKR, 'premanand_53563171589_fa0344.webp'),
      path.join(FLICKR, 'premanand_53563172059_b986bb.webp'),
      path.join(FLICKR, 'premanand_53563289205_9c421e.webp'),
    ],
  },
  {
    folder: '03_Shri_Krishna_Vrindavan_Dham',
    files: [
      path.join(PIN_K, 'krishna_1029846639781850568_2d4c0ddf.webp'),
      path.join(PIN_K, 'krishna_1040894532661831777_121dd8f1.webp'),
      path.join(PIN_K, 'krishna_1053560906603688272_b6a899cc.webp'),
      path.join(PIN_K, 'krishna_1070590142666327198_5748ee9a.webp'),
      path.join(PIN_K, 'krishna_1093600722040123296_99b78155.webp'),
      path.join(PIN_K, 'krishna_1118159413764170931_32fe7fb2.webp'),
    ],
  },
  {
    folder: '04_Sant_Darshan_and_Temple_Seva',
    files: [
      path.join(BG_DIR, 'bg-rdgm-1.webp'),
      path.join(BG_DIR, 'bg-rdgm-2.webp'),
      path.join(BG_DIR, 'bg-radha-vallabh-laal.webp'),
      path.join(PIN_SAINT, 'saint_or_devotee_1148558711225121319_94396b12.webp'),
      path.join(PIN_SAINT, 'saint_or_devotee_1148558711259765587_ae3489f2.webp'),
      path.join(PIN_SAINT, 'saint_or_devotee_1148558711259765591_7bf1122d.webp'),
    ],
  },
];

const fontCss = loadFontCss();
const logoUri = dataUrl(LOGO_PATH);

function thumbHtml(t) {
  const svgMarkup = goldSvg(t.svg, `g_${t.slug}`, 'gold');
  const scrimCss = t.scrim === 'left'
    ? 'background: linear-gradient(90deg, rgba(16,8,3,0.86) 0%, rgba(16,8,3,0.58) 38%, rgba(16,8,3,0.12) 66%, rgba(16,8,3,0) 100%);'
    : t.scrim === 'bl-rich'
      ? 'background: radial-gradient(ellipse 68% 72% at 22% 84%, rgba(18,7,2,0.88) 0%, rgba(18,7,2,0.54) 44%, rgba(18,7,2,0) 100%), linear-gradient(0deg, rgba(14,6,2,0.55) 0%, rgba(14,6,2,0) 40%);'
      : 'background: radial-gradient(ellipse 68% 72% at 78% 84%, rgba(18,7,2,0.90) 0%, rgba(18,7,2,0.56) 44%, rgba(18,7,2,0) 100%), linear-gradient(0deg, rgba(14,6,2,0.55) 0%, rgba(14,6,2,0) 40%);';

  const blockPos = t.layout === 'center-left'
    ? 'left: 96px; top: 50%; transform: translateY(-48%); text-align: left; align-items: flex-start;'
    : t.layout === 'bottom-left'
      ? 'left: 88px; bottom: 82px; text-align: left; align-items: flex-start;'
      : 'right: 88px; bottom: 82px; text-align: right; align-items: flex-end;';

  return `<!doctype html><html><head><meta charset="utf-8"><style>
    ${fontCss}
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 1920px; height: 1080px; overflow: hidden; background: #140904; }
    .hero { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: ${t.pos}; filter: brightness(0.96) contrast(1.06) saturate(1.10); }
    .scrim { position: absolute; inset: 0; ${scrimCss} }
    .top-scrim { position: absolute; top: 0; left: 0; right: 0; height: 260px; background: linear-gradient(180deg, rgba(14,7,3,0.52) 0%, rgba(14,7,3,0.18) 48%, rgba(14,7,3,0) 100%); }
    .corner { position: absolute; width: 52px; height: 52px; border-color: rgba(247,214,128,0.42); border-style: solid; }
    .tl { top: 36px; left: 36px; border-width: 1.5px 0 0 1.5px; border-top-left-radius: 6px; }
    .tr { top: 36px; right: 36px; border-width: 1.5px 1.5px 0 0; border-top-right-radius: 6px; }
    .bl { bottom: 36px; left: 36px; border-width: 0 0 1.5px 1.5px; border-bottom-left-radius: 6px; }
    .br { bottom: 36px; right: 36px; border-width: 0 1.5px 1.5px 0; border-bottom-right-radius: 6px; }
    .brand { position: absolute; top: 64px; left: 74px; display: flex; align-items: center; gap: 14px; }
    .brand img { width: 46px; height: 46px; object-fit: contain; filter: drop-shadow(0 6px 22px rgba(0,0,0,0.68)); }
    .brand span { font-family: 'Laila', serif; font-weight: 700; font-size: 26px; color: rgba(255,245,215,0.92); letter-spacing: 0; text-shadow: 0 2px 6px rgba(0,0,0,0.92), 0 8px 26px rgba(0,0,0,0.72); }
    .ed-meta { position: absolute; top: 62px; right: 78px; display: flex; align-items: center; gap: 16px; }
    .ed-line { width: 1.5px; height: 40px; background: linear-gradient(180deg, rgba(247,214,128,0), rgba(247,214,128,0.82), rgba(247,214,128,0)); }
    .ed-text { display: flex; flex-direction: column; align-items: flex-end; gap: 2px; }
    .ed-top { font-family: -apple-system, BlinkMacSystemFont, 'Helvetica Neue', sans-serif; font-weight: 600; font-size: 30px; letter-spacing: 0.22em; color: #FBE6A4; line-height: 1.05; text-shadow: 0 2px 8px rgba(0,0,0,0.92), 0 10px 30px rgba(0,0,0,0.74); margin-right: -0.22em; }
    .ed-bot { font-family: 'Laila', serif; font-weight: 700; font-size: 23px; letter-spacing: 0; color: rgba(255,247,226,0.92); line-height: 1.1; text-shadow: 0 2px 6px rgba(0,0,0,0.94), 0 8px 26px rgba(0,0,0,0.72); }
    .lockup { position: absolute; ${blockPos} display: flex; flex-direction: column; gap: 14px; max-width: 820px; }
    .svgwrap { width: ${t.svgWidth}px; filter: drop-shadow(0 12px 34px rgba(0,0,0,0.72)) drop-shadow(0 2px 10px rgba(0,0,0,0.55)); }
    .sub { font-family: 'Laila', serif; font-weight: 700; font-size: 46px; line-height: 1.2; color: #FFF5D8; letter-spacing: 0; text-shadow: 0 2px 6px rgba(0,0,0,0.95), 0 10px 32px rgba(0,0,0,0.82), 0 22px 60px rgba(0,0,0,0.65); }
    .cap { font-family: 'Laila', serif; font-weight: 700; font-size: 29px; line-height: 1.25; color: rgba(246,214,132,0.96); letter-spacing: 0; text-shadow: 0 2px 6px rgba(0,0,0,0.95), 0 10px 28px rgba(0,0,0,0.75); }
  </style></head><body>
    <img class="hero" src="${dataUrl(t.bg)}" />
    <div class="scrim"></div>
    <div class="top-scrim"></div>
    <div class="corner tl"></div><div class="corner tr"></div><div class="corner bl"></div><div class="corner br"></div>
    <div class="brand"><img src="${logoUri}" /><span>वृन्दोपनिषद् · वाणी</span></div>
    <div class="ed-meta"><div class="ed-text"><div class="ed-top">${t.metaTop}</div><div class="ed-bot">${t.metaBot}</div></div><div class="ed-line"></div></div>
    <div class="lockup">
      <div class="svgwrap">${svgMarkup}</div>
      <div class="sub">${t.sub}</div>
      <div class="cap">${t.caption}</div>
    </div>
  </body></html>`;
}

function overlayHtml(ov) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    ${fontCss}
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 1920px; height: 1080px; overflow: hidden; background: transparent; }
    .fade { position: absolute; left: 0; right: 0; bottom: 0; height: 340px;
      background: linear-gradient(0deg, rgba(14,7,3,0.74) 0%, rgba(14,7,3,0.34) 48%, rgba(14,7,3,0) 100%); }
    .wrap { position: absolute; left: 82px; bottom: 68px; max-width: 1460px; }
    .kicker { font-family: 'Laila', serif; font-weight: 700; font-size: 28px; color: #F4C95D; letter-spacing: 0; margin-bottom: 6px;
      text-shadow: 0 2px 8px rgba(0,0,0,0.95), 0 8px 26px rgba(0,0,0,0.75); }
    .title { font-family: 'Laila', serif; font-weight: 700; font-size: 52px; line-height: 1.18; color: #FFF8E6; letter-spacing: 0;
      text-shadow: 0 2px 8px rgba(0,0,0,0.96), 0 12px 34px rgba(0,0,0,0.82), 0 24px 62px rgba(0,0,0,0.62); }
    .sub { font-family: 'Laila', serif; font-weight: 700; font-size: 29px; line-height: 1.25; color: rgba(255,238,195,0.90); letter-spacing: 0; margin-top: 6px;
      text-shadow: 0 2px 8px rgba(0,0,0,0.95), 0 10px 26px rgba(0,0,0,0.75); }
    .badge { position: absolute; top: 56px; right: 72px; display: flex; align-items: center; gap: 14px;
      font-family: 'Laila', serif; font-weight: 700; font-size: 25px; color: rgba(252,226,148,0.92); letter-spacing: 0;
      text-shadow: 0 2px 8px rgba(0,0,0,0.94), 0 8px 26px rgba(0,0,0,0.72); }
    .badge::after { content: ''; width: 1.5px; height: 24px; background: linear-gradient(180deg, rgba(247,214,128,0), rgba(247,214,128,0.78), rgba(247,214,128,0)); }
    .brand { position: absolute; top: 56px; left: 72px; display: flex; align-items: center; gap: 12px; opacity: 0.90; }
    .brand img { width: 42px; height: 42px; filter: drop-shadow(0 4px 16px rgba(0,0,0,0.7)); }
    .brand span { font-family: 'Laila', serif; font-weight: 700; font-size: 24px; color: #FFF3CF; letter-spacing: 0; text-shadow: 0 3px 16px rgba(0,0,0,0.85); }
  </style></head><body>
    ${ov.kicker || ov.title ? `<div class="fade"></div><div class="wrap">${ov.kicker ? `<div class="kicker">${ov.kicker}</div>` : ''}<div class="title">${ov.title}</div>${ov.sub ? `<div class="sub">${ov.sub}</div>` : ''}</div>` : ''}
    ${ov.cornerBadge ? `<div class="badge">${ov.cornerBadge}</div>` : ''}
    ${ov.showBrand ? `<div class="brand"><img src="${logoUri}" /><span>वृन्दोपनिषद् · वाणी</span></div>` : ''}
  </body></html>`;
}

async function run() {
  const browser = await playwright.chromium.launch({ args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();

  // 1. Thumbnails
  console.log('[1/3] Rendering 6 flagship Real-Darshan thumbnails...');
  for (const t of THUMBNAILS) {
    if (!fs.existsSync(t.bg)) throw new Error(`Missing bg: ${t.bg}`);
    await page.setContent(thumbHtml(t), { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const tmp = path.join(OVERLAY_DIR, `_tmp_${t.slug}.png`);
    await page.screenshot({ path: tmp, type: 'png' });
    const { jpgPath } = saveJpgAndWebp(tmp, path.join(THUMB_DIR, t.slug));
    const kb = Math.round(fs.statSync(jpgPath).size / 1024);
    console.log(`  ✓ ${t.slug}.jpg (${kb} KB) + .webp`);
  }

  // 2. Transparent overlays
  console.log(`[2/3] Rendering ${OVERLAY_SPECS.length} crisp Devanagari chapter/cycle overlays...`);
  for (const ov of OVERLAY_SPECS) {
    await page.setContent(overlayHtml(ov), { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const outPng = path.join(OVERLAY_DIR, `${ov.id}.png`);
    await page.screenshot({ path: outPng, type: 'png', omitBackground: true });
  }
  console.log('  ✓ all overlays rendered');

  await ctx.close();
  await browser.close();

  // 3. Community tab 4:5 (1080x1350) swipe carousels (head-safe upper bias, subtle crest on slide 1 only!)
  console.log('[3/3] Building 4 Community Tab wallpaper carousel packs (24 images, 1080x1350)...');
  for (const c of CAROUSELS) {
    const dir = path.join(COMM_DIR, c.folder);
    fs.mkdirSync(dir, { recursive: true });
    for (let i = 0; i < c.files.length; i++) {
      const src = c.files[i];
      if (!fs.existsSync(src)) { console.warn(`  ! missing carousel src: ${src}`); continue; }
      const base = path.join(dir, `slide_0${i + 1}`);
      const tmp = path.join(OVERLAY_DIR, `_c_${c.folder}_${i}.png`);
      execFileSync('ffmpeg', [
        '-v', 'error', '-y', '-i', src,
        '-vf', 'scale=1080:1350:force_original_aspect_ratio=increase,crop=1080:1350:(iw-1080)/2:(ih-1350)*0.18,eq=contrast=1.04:saturation=1.06',
        '-frames:v', '1', tmp,
      ]);
      saveJpgAndWebp(tmp, base);
    }
    console.log(`  ✓ ${c.folder} (6 slides)`);
  }
  console.log('DONE: Wave 1 art + overlays + community carousels ready!');
}

run().catch((e) => { console.error(e); process.exit(1); });
