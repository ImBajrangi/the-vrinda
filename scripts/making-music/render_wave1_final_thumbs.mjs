#!/usr/bin/env node
/**
 * Vaani Growth Wave 1 — FINAL 6 Ultra-Minimal High-CTR Thumbnails (MAX 2 TEXT UNITS).
 *
 * Rules locked from user reviews (2027-01-01):
 *  - ZERO pills / rounded badges / bracket overlaps.
 *  - ONE primary hero subject ONLY per frame (never mash two deity close-ups).
 *  - Hero face 100% bright & unobstructed (scrim stays strictly on text side).
 *  - <= 2 text units per thumbnail (NEVER repeat the video title or YT corner timestamp!).
 *  - Signature C3 Double-Exposure approved for 02.
 *  - Single flex-column datum container for razor alignment.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = '/Users/sakhi/Code/vrindopnisad';
const BG = path.join(ROOT, 'scratch/making-music/assets/backgrounds');
const PIN_BG = path.join(BG, 'pinterest');
const SVG_ROOT = '/Users/sakhi/Downloads/naam_sab_kuch/svgs';
const LAILA = '/Users/sakhi/Downloads/naam_sab_kuch/code/horizontal_circle_loop/assets/Laila-Bold.ttf';
const FONTS_DIR = '/Users/sakhi/code/vrindopnisad-release-pack/.fonts';
const LOGO = '/Users/sakhi/Code/PosterMaking/assets/vrindopnishad-white-logo.png';
const THUMB_DIR = '/Users/sakhi/Downloads/VAANI_GROWTH_WAVE_1/01_Long_Loop_Flagships/thumbnails';
const PROOF_DIR = '/Users/sakhi/Downloads/VAANI_GROWTH_WAVE_1/04_High_CTR_Concepts';
fs.mkdirSync(THUMB_DIR, { recursive: true });
fs.mkdirSync(PROOF_DIR, { recursive: true });

const require = createRequire(import.meta.url);
const playwright = require(path.join(ROOT, 'node_modules/playwright'));

let fontCss = fs.readFileSync(path.join(FONTS_DIR, 'fonts_local.css'), 'utf8')
  .replace(/url\((['"]?)(?!data:)([^)'"]+)\1\)/g, (m, q, rel) => {
    const abs = path.resolve(FONTS_DIR, rel.split('?')[0].split('#')[0]);
    if (!fs.existsSync(abs)) return m;
    return `url(data:font/${path.extname(abs).slice(1)};base64,${fs.readFileSync(abs).toString('base64')})`;
  });
fontCss += `\n@font-face { font-family:'Laila'; src:url(data:font/ttf;base64,${fs.readFileSync(LAILA).toString('base64')}) format('truetype'); font-weight:700; }\n`;
const uri = (p) => `data:image/${path.extname(p).slice(1).toLowerCase() === 'jpg' ? 'jpeg' : path.extname(p).slice(1).toLowerCase()};base64,${fs.readFileSync(p).toString('base64')}`;

function goldSvg(rel, id, c1 = '#FFF8DE', c2 = '#F7C948', c3 = '#C77A12') {
  let raw = fs.readFileSync(path.join(SVG_ROOT, rel), 'utf8')
    .replace(/<\?xml[\s\S]*?\?>/i, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<metadata[\s\S]*?<\/metadata>/gi, '');
  const defs = `<defs><linearGradient id="${id}" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="${c1}"/><stop offset="48%" stop-color="${c2}"/><stop offset="100%" stop-color="${c3}"/></linearGradient></defs>`;
  raw = raw.replace(/(<svg[^>]*>)/i, `$1${defs}`).replace(/fill\s*=\s*"(?:#000000|#000|black)"/gi, `fill="url(#${id})"`);
  raw = raw.replace(/<svg\s+([^>]*?)width="[^"]*"\s*height="[^"]*"/i, '<svg $1');
  raw = raw.replace(/<svg\s+/i, '<svg style="width:100%;height:auto;display:block;overflow:visible;" ');
  return raw;
}

const logoUri = uri(LOGO);

const FINAL_6 = [
  {
    slug: '01_radhavallabh_harivansh_10m',
    dur: '10:19',
    title: 'Jai Jai Radhavallabh Shri Harivansh | 108 Naam Sankirtan | राजेन्द्रदास जी महाराज × हित अम्बरीष जी',
    html: `<!doctype html><html><head><meta charset="utf-8"><style>${fontCss}
      *{box-sizing:border-box;margin:0;padding:0}
      body{width:1920px;height:1080px;overflow:hidden;background:#1a0a02;position:relative}
      .bg{position:absolute;left:-20px;top:-240px;width:1180px;height:1573px;max-width:none;filter:contrast(1.10) saturate(1.18) brightness(0.99);-webkit-mask-image:linear-gradient(90deg,#000 0%,#000 66%,rgba(0,0,0,0) 98%);mask-image:linear-gradient(90deg,#000 0%,#000 66%,rgba(0,0,0,0) 98%)}
      .sc{position:absolute;inset:0;background:linear-gradient(94deg,rgba(24,10,2,0) 0%,rgba(24,10,2,0) 46%,rgba(34,12,2,0.72) 64%,rgba(20,6,0,0.96) 100%)}
      .glow{position:absolute;right:80px;top:160px;width:820px;height:760px;background:radial-gradient(circle,rgba(255,180,52,0.24) 0%,rgba(224,96,12,0.08) 46%,rgba(0,0,0,0) 74%)}
      /* MAX 2 TEXT UNITS: monumental SVG + single calm "108 नाम" whisper! */
      .stack{position:absolute;right:86px;top:0;bottom:0;width:840px;display:flex;flex-direction:column;align-items:flex-end;justify-content:center;gap:26px}
      .svgw{width:840px;filter:drop-shadow(0 18px 46px rgba(0,0,0,0.92))}
      .hk{font-family:'Laila',serif;font-weight:700;font-size:66px;color:#FFE288;letter-spacing:0;line-height:1.1;text-shadow:0 6px 24px rgba(0,0,0,0.94)}
      .crest{position:absolute;left:48px;top:42px;width:50px;height:50px;filter:drop-shadow(0 6px 18px rgba(0,0,0,0.78))}
    </style></head><body>
      <img class="bg" src="${uri(path.join(BG,'bg-rdgm-1.webp'))}"/>
      <div class="sc"></div><div class="glow"></div>
      <div class="stack">
        <div class="svgw">${goldSvg('shri_radhavallabh/shri_radhavallabh_1.svg','f01')}</div>
        <div class="hk">108 नाम संकीर्तन</div>
      </div>
      <img class="crest" src="${logoUri}"/>
    </body></html>`,
  },
  {
    slug: '02_akhand_radha_naam_30m',
    dur: '30:03',
    title: 'Akhand Radha Naam Mahakirtan (30 Min) | अखण्ड श्री राधा नाम कीर्तन',
    html: `<!doctype html><html><head><meta charset="utf-8"><style>${fontCss}
      *{box-sizing:border-box;margin:0;padding:0}
      body{width:1920px;height:1080px;overflow:hidden;background:#1a0c04;position:relative}
      .sky{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center 52%;filter:brightness(1.06) contrast(1.14) saturate(1.32)}
      .sun{position:absolute;left:180px;top:-200px;width:1100px;height:1100px;background:radial-gradient(circle,rgba(255,232,150,0.44) 0%,rgba(235,130,30,0.18) 42%,rgba(0,0,0,0) 70%)}
      .deity{position:absolute;right:0;top:0;width:72%;height:100%;
        -webkit-mask-image:radial-gradient(ellipse 68% 92% at 62% 44%,#000 32%,rgba(0,0,0,0.75) 54%,rgba(0,0,0,0.18) 76%,rgba(0,0,0,0) 94%);
        mask-image:radial-gradient(ellipse 68% 92% at 62% 44%,#000 32%,rgba(0,0,0,0.75) 54%,rgba(0,0,0,0.18) 76%,rgba(0,0,0,0) 94%);}
      .deity img{width:100%;height:100%;object-fit:cover;object-position:44% 20%;transform:scale(1.12);filter:contrast(1.08) saturate(1.16) brightness(1.02)}
      .scrim{position:absolute;inset:0;background:linear-gradient(90deg,rgba(28,11,3,0.90) 0%,rgba(28,11,3,0.58) 38%,rgba(28,11,3,0.08) 64%,rgba(28,11,3,0) 100%)}
      .stack{position:absolute;left:84px;top:0;bottom:0;width:860px;display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:24px}
      .svgw{width:860px;filter:drop-shadow(0 18px 46px rgba(0,0,0,0.92))}
      .hk{font-family:'Laila',serif;font-weight:700;font-size:66px;color:#FFE288;letter-spacing:0;line-height:1.1;text-shadow:0 6px 24px rgba(0,0,0,0.94)}
      .crest{position:absolute;right:50px;top:42px;width:50px;height:50px;filter:drop-shadow(0 6px 18px rgba(0,0,0,0.8))}
    </style></head><body>
      <img class="sky" src="${uri(path.join(PIN_BG,'pin-keshighat-golden.webp'))}"/>
      <div class="sun"></div>
      <div class="deity"><img src="${uri(path.join(BG,'darshan-hq-10-55613500097.webp'))}"/></div>
      <div class="scrim"></div>
      <div class="stack">
        <div class="svgw">${goldSvg('jai_shri_radhe/jai_shri_radhe_1.svg','f02')}</div>
        <div class="hk">अखण्ड नाम कीर्तन</div>
      </div>
      <img class="crest" src="${logoUri}"/>
    </body></html>`,
  },
  {
    slug: '03_braj_holi_jukebox_39m',
    dur: '39:35',
    title: 'Nonstop Braj Holi & Rasiya Jukebox (39 Min) | आज बिरज में होरी रे रसिया',
    html: `<!doctype html><html><head><meta charset="utf-8"><style>${fontCss}
      *{box-sizing:border-box;margin:0;padding:0}
      body{width:1920px;height:1080px;overflow:hidden;background:#3a041a;position:relative}
      .bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:78% 18%;transform:scale(1.16) translateX(130px);transform-origin:50% 20%;filter:contrast(1.12) saturate(1.28) brightness(0.98)}
      .phagL{position:absolute;inset:0;background:radial-gradient(ellipse 56% 96% at 12% 52%,rgba(128,8,52,0.95) 0%,rgba(92,4,36,0.74) 44%,rgba(0,0,0,0) 72%)}
      .bloom1{position:absolute;left:-120px;top:-120px;width:720px;height:720px;background:radial-gradient(circle,rgba(255,190,46,0.34) 0%,rgba(255,80,140,0.16) 44%,rgba(0,0,0,0) 72%)}
      .stack{position:absolute;left:76px;top:0;bottom:0;width:760px;display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:24px}
      .svgwrap{width:760px;filter:drop-shadow(0 18px 46px rgba(0,0,0,0.82))}
      .bot{font-family:'Laila',serif;font-weight:700;font-size:66px;color:#FFE97F;letter-spacing:0;line-height:1.1;text-shadow:0 6px 24px rgba(0,0,0,0.94)}
      .crest{position:absolute;right:50px;top:42px;width:50px;height:50px;filter:drop-shadow(0 6px 18px rgba(0,0,0,0.75))}
    </style></head><body>
      <img class="bg" src="${uri(path.join(BG,'bg-radha-vallabh-laal.webp'))}"/>
      <div class="phagL"></div><div class="bloom1"></div>
      <div class="stack">
        <div class="svgwrap">${goldSvg('holi_rasiya/holi_rasiya_1.svg','f03','#FFF9DE','#FFE052','#F28C1B')}</div>
        <div class="bot">ब्रज फाग महासंकलन</div>
      </div>
      <img class="crest" src="${logoUri}"/>
    </body></html>`,
  },
  {
    slug: '04_radha_kripa_kataksh_12m',
    dur: '11:33',
    title: 'Shri Radha Kripa Kataksh Stotram (4 Cycles · 12 Min) | Deep Peace',
    html: `<!doctype html><html><head><meta charset="utf-8"><style>${fontCss}
      *{box-sizing:border-box;margin:0;padding:0}
      body{width:1920px;height:1080px;overflow:hidden;background:#2a0616;position:relative}
      .bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:44% 24%;transform:translateX(-170px) scale(1.06);filter:contrast(1.10) saturate(1.18) brightness(0.98);-webkit-mask-image:linear-gradient(90deg,#000 0%,#000 54%,rgba(0,0,0,0) 82%);mask-image:linear-gradient(90deg,#000 0%,#000 54%,rgba(0,0,0,0) 82%)}
      .sc{position:absolute;inset:0;background:linear-gradient(92deg,rgba(46,6,22,0) 0%,rgba(46,6,22,0) 48%,rgba(54,8,26,0.72) 68%,rgba(34,4,16,0.97) 100%)}
      .glow{position:absolute;right:80px;top:140px;width:780px;height:780px;background:radial-gradient(circle,rgba(255,190,74,0.26) 0%,rgba(232,68,128,0.14) 45%,rgba(0,0,0,0) 72%)}
      .stack{position:absolute;right:86px;top:0;bottom:0;width:760px;display:flex;flex-direction:column;align-items:flex-end;justify-content:center;gap:24px}
      .svgw{width:760px;filter:drop-shadow(0 18px 46px rgba(0,0,0,0.92))}
      .hk{font-family:'Laila',serif;font-weight:700;font-size:66px;color:#FFE294;letter-spacing:0;line-height:1.1;text-align:right;text-shadow:0 6px 24px rgba(0,0,0,0.94)}
      .crest{position:absolute;left:48px;top:42px;width:50px;height:50px;filter:drop-shadow(0 6px 18px rgba(0,0,0,0.8))}
    </style></head><body>
      <img class="bg" src="${uri(path.join(BG,'darshan-hq-25-55560308220.webp'))}"/>
      <div class="sc"></div><div class="glow"></div>
      <div class="stack">
        <div class="svgw">${goldSvg('shri_radha/shri_radha_1.svg','f04')}</div>
        <div class="hk">कृपा कटाक्ष स्तोत्रम्</div>
      </div>
      <img class="crest" src="${logoUri}"/>
    </body></html>`,
  },
  {
    slug: '05_divya_ashtakam_23m',
    dur: '22:43',
    title: '6 Powerful Sanskrit Ashtakams & Stotras (23 Min) | प्रातः स्मरण',
    html: `<!doctype html><html><head><meta charset="utf-8"><style>${fontCss}
      *{box-sizing:border-box;margin:0;padding:0}
      body{width:1920px;height:1080px;overflow:hidden;background:#241002;position:relative}
      .bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 14%;transform:translateX(260px) scale(1.12);filter:brightness(1.08) contrast(1.18) saturate(1.16);-webkit-mask-image:linear-gradient(90deg,rgba(0,0,0,0) 20%,#000 44%,#000 100%);mask-image:linear-gradient(90deg,rgba(0,0,0,0) 20%,#000 44%,#000 100%)}
      .sc{position:absolute;inset:0;background:linear-gradient(90deg,rgba(148,54,4,0.98) 0%,rgba(92,28,2,0.92) 32%,rgba(44,12,2,0.34) 50%,rgba(0,0,0,0) 64%)}
      .sun{position:absolute;left:120px;top:-140px;width:780px;height:780px;background:radial-gradient(circle,rgba(255,212,92,0.34) 0%,rgba(235,120,20,0.10) 48%,rgba(0,0,0,0) 74%)}
      .stack{position:absolute;left:84px;top:0;bottom:0;width:760px;display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:24px}
      .svgwrap{width:760px;filter:drop-shadow(0 18px 46px rgba(48,10,0,0.85))}
      .hook{font-family:'Laila',serif;font-weight:700;font-size:66px;color:#FFD866;letter-spacing:0;line-height:1.1;text-shadow:0 6px 24px rgba(48,10,0,0.94)}
      .crest{position:absolute;right:50px;top:42px;width:50px;height:50px;filter:drop-shadow(0 6px 18px rgba(0,0,0,0.8))}
    </style></head><body>
      <img class="bg" src="${uri(path.join(PIN_BG,'pin-sneh-bihari-yellow-floral.webp'))}"/>
      <div class="sc"></div><div class="sun"></div>
      <div class="stack">
        <div class="svgwrap">${goldSvg('ashtakam/ashtakam_1.svg','f05','#FFFFFF','#FFF0B8','#FFD043')}</div>
        <div class="hook">6 दिव्य स्तोत्र</div>
      </div>
      <img class="crest" src="${logoUri}"/>
    </body></html>`,
  },
  {
    slug: '06_radhavallabh_harivansh_1hr',
    dur: '1:01:42',
    title: '1 Hour Nonstop Shri Harivansh Naam Sankirtan | Peace & Sleep',
    html: `<!doctype html><html><head><meta charset="utf-8"><style>${fontCss}
      *{box-sizing:border-box;margin:0;padding:0}
      body{width:1920px;height:1080px;overflow:hidden;background:#1a0900;position:relative}
      .bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 18%;transform:translateX(-215px) scale(1.0);filter:contrast(1.10) saturate(1.20) brightness(0.99);-webkit-mask-image:linear-gradient(90deg,#000 0%,#000 58%,rgba(0,0,0,0) 84%);mask-image:linear-gradient(90deg,#000 0%,#000 58%,rgba(0,0,0,0) 84%)}
      .leftFill{position:absolute;left:0;top:0;bottom:0;width:240px;background:linear-gradient(90deg,rgba(24,8,2,0.78) 0%,rgba(24,8,2,0) 100%)}
      .warm{position:absolute;inset:0;background:linear-gradient(92deg,rgba(22,8,0,0) 0%,rgba(22,8,0,0) 52%,rgba(28,9,0,0.68) 70%,rgba(20,5,0,0.96) 100%)}
      .glow{position:absolute;right:80px;top:120px;width:820px;height:820px;background:radial-gradient(circle,rgba(255,176,46,0.28) 0%,rgba(224,96,12,0.09) 46%,rgba(0,0,0,0) 74%)}
      .stack{position:absolute;right:86px;top:0;bottom:0;width:780px;display:flex;flex-direction:column;align-items:flex-end;justify-content:center;gap:24px;padding-bottom:32px}
      .hr{font-family:-apple-system,BlinkMacSystemFont,sans-serif;font-weight:900;font-size:138px;line-height:0.88;letter-spacing:0.06em;margin-right:-0.06em;
        background:linear-gradient(180deg,#FFF6DA 0%,#F7C448 62%,#C77E14 100%);
        -webkit-background-clip:text;-webkit-text-fill-color:transparent;filter:drop-shadow(0 14px 36px rgba(0,0,0,0.75))}
      .svgwrap{width:780px;filter:drop-shadow(0 18px 46px rgba(0,0,0,0.9))}
      .crest{position:absolute;left:48px;top:42px;width:50px;height:50px;opacity:0.92;filter:drop-shadow(0 6px 18px rgba(0,0,0,0.78))}
    </style></head><body>
      <img class="bg" src="${uri(path.join(BG,'darshan-hq-07-55537389317.webp'))}"/>
      <div class="leftFill"></div><div class="warm"></div><div class="glow"></div>
      <div class="stack">
        <div class="hr">1 HOUR</div>
        <div class="svgwrap">${goldSvg('shri_harivansh/5_gpt_flute_lotus.svg','f06')}</div>
      </div>
      <img class="crest" src="${logoUri}"/>
    </body></html>`,
  },
];

async function run() {
  const browser = await playwright.chromium.launch({ args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();

  for (const t of FINAL_6) {
    await page.setContent(t.html, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const tmp = path.join(PROOF_DIR, `_tmp_${t.slug}.png`);
    await page.screenshot({ path: tmp, type: 'png' });
    execFileSync('/opt/homebrew/bin/cwebp', ['-quiet', '-q', '89', tmp, '-o', path.join(THUMB_DIR, `${t.slug}.webp`)]);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', tmp, '-q:v', '2', '-pix_fmt', 'yuvj420p', path.join(THUMB_DIR, `${t.slug}.jpg`)]);
    fs.unlinkSync(tmp);
    const kb = Math.round(fs.statSync(path.join(THUMB_DIR, `${t.slug}.jpg`)).size / 1024);
    console.log(`✓ MINIMAL ${t.slug}.jpg (${kb} KB) + .webp`);
  }

  const proofHtml = `<!doctype html><html><head><meta charset="utf-8"><style>${fontCss}
    *{box-sizing:border-box;margin:0;padding:0}
    body{width:1460px;height:760px;background:#0f0f0f;color:#fff;font-family:-apple-system,BlinkMacSystemFont,sans-serif;padding:30px 38px}
    h2{font-size:18px;font-weight:800;letter-spacing:0.14em;color:#f5c84c;margin-bottom:20px;text-transform:uppercase}
    .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:26px}
    .th{position:relative;aspect-ratio:16/9;border-radius:12px;overflow:hidden;background:#222}
    .th img{width:100%;height:100%;object-fit:cover}
    .dur{position:absolute;right:8px;bottom:8px;background:rgba(0,0,0,0.86);padding:2px 7px;border-radius:4px;font-size:13px;font-weight:700}
    .t{margin-top:9px;font-size:14px;font-weight:600;line-height:1.3;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
    .s{font-size:12px;color:#aaa;margin-top:3px}
  </style></head><body>
    <h2>Ultra-Minimal Final Wave 1 Thumbnails · Max 2 Text Units · Zero Pills · One Hero</h2>
    <div class="grid">${FINAL_6.map(t=>`<div><div class="th"><img src="${uri(path.join(THUMB_DIR,`${t.slug}.webp`))}"/><span class="dur">${t.dur}</span></div><div class="t">${t.title}</div><div class="s">Vaani · वृन्दोपनिषद्</div></div>`).join('')}</div>
  </body></html>`;
  await page.setViewportSize({ width: 1460, height: 760 });
  await page.setContent(proofHtml, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  const ptmp = path.join(PROOF_DIR, 'FINAL_6_MOBILE_FEED_PROOF.png');
  await page.screenshot({ path: ptmp, type: 'png' });
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', ptmp, '-q:v', '2', '-pix_fmt', 'yuvj420p', path.join(PROOF_DIR, 'FINAL_6_MOBILE_FEED_PROOF.jpg')]);
  fs.unlinkSync(ptmp);
  console.log('✓ FINAL_6_MOBILE_FEED_PROOF.jpg');

  await ctx.close();
  await browser.close();
}
run().catch(e => { console.error(e); process.exit(1); });
