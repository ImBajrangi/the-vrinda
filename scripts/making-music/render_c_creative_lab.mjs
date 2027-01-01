#!/usr/bin/env node
/**
 * Concept C Creative Lab — 3 Zero-Seam, Signature Film-Grade Thumbnail Directions
 * PLUS safe-zone polished Concept A (1 HOUR) & Concept B (39 MIN Holi).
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
const OUT = '/Users/sakhi/Downloads/VAANI_GROWTH_WAVE_1/04_High_CTR_Concepts';
fs.mkdirSync(OUT, { recursive: true });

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

// Crisp SVG 108-dot sacred mala circle (feathered subtle luxury halo)
function malaSvg(cx, cy, r, n = 72) {
  let dots = '';
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x = cx + r * Math.cos(a);
    const y = cy + r * Math.sin(a);
    const op = i % 9 === 0 ? 0.85 : 0.42;
    const rad = i % 9 === 0 ? 5.5 : 3;
    dots += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rad}" fill="#FBE192" fill-opacity="${op}"/>`;
  }
  return `<svg width="1920" height="1080" viewBox="0 0 1920 1080" style="position:absolute;inset:0;pointer-events:none;filter:drop-shadow(0 0 12px rgba(255,204,90,0.45));">${dots}</svg>`;
}

const logoUri = uri(LOGO);

const CARDS = [
  {
    name: 'concept_C1_diagonal_yugal_seamless',
    label: 'C1 · Seamless Diagonal Yugal (Moonlight × Lamp Glow)',
    html: `<!doctype html><html><head><meta charset="utf-8"><style>${fontCss}
      *{box-sizing:border-box;margin:0;padding:0}
      body{width:1920px;height:1080px;overflow:hidden;background:#12051c;position:relative}
      /* Base right side: warm ruby-gold Shyam face (darshan-hq-25 cropped to Shyam on right-center) */
      .right{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:34% 26%;transform:scale(1.28);transform-origin:34% 26%;filter:contrast(1.10) saturate(1.22) brightness(0.95)}
      /* Left side: cool pearl-moonlight Shri Radha face smoothly FEATHERED via wide CSS mask-image — ZERO hard seam! */
      .leftwrap{position:absolute;inset:0;-webkit-mask-image:linear-gradient(106deg,#000 0%,#000 32%,rgba(0,0,0,0.85) 42%,rgba(0,0,0,0.22) 55%,rgba(0,0,0,0) 64%);mask-image:linear-gradient(106deg,#000 0%,#000 32%,rgba(0,0,0,0.85) 42%,rgba(0,0,0,0.22) 55%,rgba(0,0,0,0) 64%)}
      .leftwrap img{width:100%;height:100%;object-fit:cover;object-position:62% 28%;transform:scale(1.62);transform-origin:62% 28%;filter:contrast(1.06) saturate(1.04) brightness(1.02) hue-rotate(-6deg)}
      /* Soft angled sunlit mist uniting both realms */
      .ray{position:absolute;inset:0;background:linear-gradient(106deg,rgba(255,228,160,0) 40%,rgba(255,214,124,0.22) 49%,rgba(255,244,210,0.34) 50.5%,rgba(255,160,72,0.18) 52.5%,rgba(0,0,0,0) 62%)}
      .bot{position:absolute;inset:0;background:linear-gradient(0deg,rgba(14,4,22,0.94) 0%,rgba(14,4,22,0.68) 28%,rgba(14,4,22,0.12) 54%,rgba(14,4,22,0.32) 100%)}
      .top{position:absolute;left:0;right:0;top:40px;text-align:center;font-family:-apple-system,BlinkMacSystemFont,sans-serif;font-weight:800;font-size:48px;letter-spacing:0.28em;color:#FFE79B;text-shadow:0 4px 20px rgba(0,0,0,0.95);margin-right:-0.28em}
      .lock{position:absolute;left:0;right:0;bottom:48px;display:flex;flex-direction:column;align-items:center;gap:6px}
      .svgw{width:840px;filter:drop-shadow(0 16px 44px rgba(0,0,0,0.96)) drop-shadow(0 0 28px rgba(255,190,65,0.25))}
      .hk{font-family:'Laila',serif;font-weight:700;font-size:62px;color:#FFF5D8;letter-spacing:0;text-shadow:0 4px 14px rgba(0,0,0,0.98),0 16px 40px rgba(0,0,0,0.82)}
      .crest{position:absolute;left:50px;top:40px;width:48px;height:48px;filter:drop-shadow(0 6px 18px rgba(0,0,0,0.85))}
    </style></head><body>
      <img class="right" src="${uri(path.join(BG,'darshan-hq-25-55560308220.webp'))}"/>
      <div class="leftwrap"><img src="${uri(path.join(BG,'darshan-hq-10-55613500097.webp'))}"/></div>
      <div class="ray"></div>
      <div class="bot"></div>
      <div class="top">30 MIN NONSTOP</div>
      <div class="lock">
        <div class="svgw">${goldSvg('jai_shri_radhe/jai_shri_radhe_1.svg','gC1')}</div>
        <div class="hk">अखण्ड राधा नाम · मन की शांति</div>
      </div>
      <img class="crest" src="${logoUri}"/>
    </body></html>`,
  },
  {
    name: 'concept_C2_mala_halo_30m',
    label: 'C2 · Single Hero + 108-Bead Halo + Giant 30',
    html: `<!doctype html><html><head><meta charset="utf-8"><style>${fontCss}
      *{box-sizing:border-box;margin:0;padding:0}
      body{width:1920px;height:1080px;overflow:hidden;background:#190414;position:relative}
      .bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:34% 24%;transform:scale(1.12);transform-origin:34% 24%;filter:contrast(1.10) saturate(1.18) brightness(0.94)}
      .sc{position:absolute;inset:0;background:radial-gradient(ellipse 62% 84% at 36% 42%,rgba(255,190,65,0.12) 0%,rgba(25,4,20,0.52) 55%,rgba(20,3,16,0.95) 100%),linear-gradient(90deg,rgba(20,3,16,0.08) 0%,rgba(20,3,16,0.22) 44%,rgba(24,4,20,0.88) 68%,rgba(18,2,14,0.98) 100%)}
      .giant{position:absolute;right:68px;top:36px;font-family:'Rozha One',serif;font-size:380px;line-height:0.86;
        background:linear-gradient(180deg,rgba(255,244,200,0.96) 0%,rgba(246,192,66,0.86) 60%,rgba(180,96,18,0.28) 100%);
        -webkit-background-clip:text;-webkit-text-fill-color:transparent;filter:drop-shadow(0 18px 46px rgba(0,0,0,0.7))}
      .min{position:absolute;right:82px;top:352px;font-family:-apple-system,BlinkMacSystemFont,sans-serif;font-weight:900;font-size:84px;letter-spacing:0.20em;color:#FFE7A0;text-shadow:0 8px 26px rgba(0,0,0,0.88);margin-right:-0.20em}
      .svgw{position:absolute;right:68px;bottom:168px;width:820px;filter:drop-shadow(0 16px 40px rgba(0,0,0,0.92))}
      .hk{position:absolute;right:78px;bottom:76px;font-family:'Laila',serif;font-weight:700;font-size:56px;color:#FFF4D6;letter-spacing:0;text-shadow:0 4px 12px rgba(0,0,0,0.96),0 14px 36px rgba(0,0,0,0.82)}
      .crest{position:absolute;left:50px;top:44px;width:52px;height:52px;filter:drop-shadow(0 6px 18px rgba(0,0,0,0.8))}
    </style></head><body>
      <img class="bg" src="${uri(path.join(BG,'darshan-hq-25-55560308220.webp'))}"/>
      <div class="sc"></div>
      ${malaSvg(700, 440, 415, 72)}
      <div class="giant">30</div>
      <div class="min">MINUTES</div>
      <div class="svgw">${goldSvg('jai_shri_radhe/jai_shri_radhe_1.svg','gC2')}</div>
      <div class="hk">अखण्ड राधा नाम कीर्तन</div>
      <img class="crest" src="${logoUri}"/>
    </body></html>`,
  },
  {
    name: 'concept_C3_yamuna_double_exposure',
    label: 'C3 · Signature Double-Exposure (Yugal × Golden Yamuna)',
    html: `<!doctype html><html><head><meta charset="utf-8"><style>${fontCss}
      *{box-sizing:border-box;margin:0;padding:0}
      body{width:1920px;height:1080px;overflow:hidden;background:#1a0c04;position:relative}
      .sky{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center 52%;filter:brightness(1.06) contrast(1.14) saturate(1.32)}
      .sun{position:absolute;left:180px;top:-200px;width:1100px;height:1100px;background:radial-gradient(circle,rgba(255,232,150,0.44) 0%,rgba(235,130,30,0.18) 42%,rgba(0,0,0,0) 70%)}
      /* Feathered double-exposure Yugal rising from golden Yamuna sky */
      .deity{position:absolute;right:0;top:0;width:72%;height:100%;
        -webkit-mask-image:radial-gradient(ellipse 68% 92% at 62% 44%,#000 32%,rgba(0,0,0,0.75) 54%,rgba(0,0,0,0.18) 76%,rgba(0,0,0,0) 94%);
        mask-image:radial-gradient(ellipse 68% 92% at 62% 44%,#000 32%,rgba(0,0,0,0.75) 54%,rgba(0,0,0,0.18) 76%,rgba(0,0,0,0) 94%);}
      .deity img{width:100%;height:100%;object-fit:cover;object-position:44% 20%;transform:scale(1.12);filter:contrast(1.08) saturate(1.16) brightness(1.02)}
      .scrim{position:absolute;inset:0;background:linear-gradient(90deg,rgba(28,11,3,0.90) 0%,rgba(28,11,3,0.58) 38%,rgba(28,11,3,0.08) 64%,rgba(28,11,3,0) 100%)}
      .top{position:absolute;left:82px;top:84px;font-family:-apple-system,BlinkMacSystemFont,sans-serif;font-weight:900;font-size:112px;letter-spacing:0.06em;color:#FFE284;line-height:0.95;text-shadow:0 8px 34px rgba(0,0,0,0.8)}
      .top2{position:absolute;left:88px;top:198px;font-family:'Laila',serif;font-weight:700;font-size:50px;color:#FFF3D4;letter-spacing:0;text-shadow:0 4px 16px rgba(0,0,0,0.9)}
      .svgw{position:absolute;left:64px;bottom:192px;width:850px;filter:drop-shadow(0 16px 42px rgba(0,0,0,0.92))}
      .hk{position:absolute;left:86px;bottom:84px;font-family:'Laila',serif;font-weight:700;font-size:58px;color:#FFD966;letter-spacing:0;text-shadow:0 4px 14px rgba(0,0,0,0.96),0 14px 36px rgba(0,0,0,0.8)}
      .crest{position:absolute;right:52px;top:44px;width:52px;height:52px;filter:drop-shadow(0 6px 18px rgba(0,0,0,0.8))}
    </style></head><body>
      <img class="sky" src="${uri(path.join(PIN_BG,'pin-keshighat-golden.webp'))}"/>
      <div class="sun"></div>
      <div class="deity"><img src="${uri(path.join(BG,'darshan-hq-10-55613500097.webp'))}"/></div>
      <div class="scrim"></div>
      <div class="top">30 MIN</div>
      <div class="top2">निरंतर यमुना संकीर्तन</div>
      <div class="svgw">${goldSvg('jai_shri_radhe/jai_shri_radhe_1.svg','gC3')}</div>
      <div class="hk">अखण्ड राधा नाम · मन की शांति</div>
      <img class="crest" src="${logoUri}"/>
    </body></html>`,
  },
  // Polished A (safe-zone for 1:01:42 chip!)
  {
    name: 'concept_A_fixed',
    label: 'A (Fixed) · 1 HOUR Safe Zone',
    html: `<!doctype html><html><head><meta charset="utf-8"><style>${fontCss}
      *{box-sizing:border-box;margin:0;padding:0}
      body{width:1920px;height:1080px;overflow:hidden;background:#1a0900;position:relative}
      .bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:28% 18%;transform:scale(1.14);transform-origin:28% 18%;filter:contrast(1.12) saturate(1.22) brightness(0.95)}
      .warm{position:absolute;inset:0;background:linear-gradient(95deg,rgba(26,9,0,0.06) 0%,rgba(26,9,0,0.12) 40%,rgba(34,11,0,0.78) 64%,rgba(22,6,0,0.96) 100%)}
      .glow{position:absolute;right:120px;top:-60px;width:980px;height:980px;background:radial-gradient(circle,rgba(255,176,46,0.34) 0%,rgba(224,96,12,0.12) 42%,rgba(0,0,0,0) 72%)}
      .giant{position:absolute;right:64px;top:24px;font-family:'Rozha One',serif;font-size:440px;line-height:0.86;
        background:linear-gradient(180deg,rgba(255,244,200,0.98) 0%,rgba(247,191,56,0.92) 55%,rgba(199,112,14,0.38) 100%);
        -webkit-background-clip:text;-webkit-text-fill-color:transparent;filter:drop-shadow(0 18px 46px rgba(0,0,0,0.65))}
      .hrlbl{position:absolute;right:82px;top:372px;font-family:-apple-system,BlinkMacSystemFont,sans-serif;font-weight:900;font-size:96px;letter-spacing:0.12em;color:#FFF5D6;text-shadow:0 8px 30px rgba(0,0,0,0.85)}
      .svgwrap{position:absolute;right:72px;bottom:210px;width:820px;filter:drop-shadow(0 16px 40px rgba(0,0,0,0.85))}
      .hook{position:absolute;right:86px;bottom:136px;font-family:'Laila',serif;font-weight:700;font-size:58px;color:#FFE49A;letter-spacing:0;text-shadow:0 4px 12px rgba(0,0,0,0.96),0 14px 40px rgba(0,0,0,0.78)}
      .crest{position:absolute;left:50px;top:44px;width:54px;height:54px;opacity:0.9;filter:drop-shadow(0 6px 18px rgba(0,0,0,0.75))}
    </style></head><body>
      <img class="bg" src="${uri(path.join(BG,'darshan-hq-07-55537389317.webp'))}"/>
      <div class="warm"></div><div class="glow"></div>
      <div class="giant">1</div><div class="hrlbl">HOUR</div>
      <div class="svgwrap">${goldSvg('shri_harivansh/5_gpt_flute_lotus.svg','gAF')}</div>
      <div class="hook">अखण्ड संकीर्तन · गहरी शांति</div>
      <img class="crest" src="${logoUri}"/>
    </body></html>`,
  },
  // Polished B (Radha Vallabh Lal face 100% unobstructed!)
  {
    name: 'concept_B_fixed',
    label: 'B (Fixed) · 39 MIN Holi (Smile Clear)',
    html: `<!doctype html><html><head><meta charset="utf-8"><style>${fontCss}
      *{box-sizing:border-box;margin:0;padding:0}
      body{width:1920px;height:1080px;overflow:hidden;background:#3a041a;position:relative}
      .bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:78% 18%;transform:scale(1.16) translateX(130px);transform-origin:50% 20%;filter:contrast(1.12) saturate(1.28) brightness(0.98)}
      .phagL{position:absolute;inset:0;background:radial-gradient(ellipse 56% 96% at 12% 52%,rgba(128,8,52,0.95) 0%,rgba(92,4,36,0.76) 44%,rgba(0,0,0,0) 72%)}
      .bloom1{position:absolute;left:-120px;top:-120px;width:720px;height:720px;background:radial-gradient(circle,rgba(255,190,46,0.34) 0%,rgba(255,80,140,0.16) 44%,rgba(0,0,0,0) 72%)}
      .kicker{position:absolute;left:70px;top:76px;font-family:-apple-system,BlinkMacSystemFont,sans-serif;font-weight:900;font-size:140px;line-height:0.9;letter-spacing:-0.02em;color:#FFD84D;text-shadow:0 10px 36px rgba(0,0,0,0.72)}
      .ksub{position:absolute;left:76px;top:216px;font-family:'Laila',serif;font-weight:700;font-size:52px;color:#FFF5E8;letter-spacing:0;text-shadow:0 6px 24px rgba(0,0,0,0.85)}
      .svgwrap{position:absolute;left:46px;bottom:196px;width:740px;filter:drop-shadow(0 16px 42px rgba(0,0,0,0.78))}
      .bot{position:absolute;left:74px;bottom:86px;font-family:'Laila',serif;font-weight:700;font-size:60px;color:#FFE97F;letter-spacing:0;text-shadow:0 4px 14px rgba(0,0,0,0.95),0 16px 42px rgba(0,0,0,0.75)}
      .crest{position:absolute;right:52px;top:44px;width:54px;height:54px;filter:drop-shadow(0 6px 18px rgba(0,0,0,0.75))}
    </style></head><body>
      <img class="bg" src="${uri(path.join(BG,'bg-radha-vallabh-laal.webp'))}"/>
      <div class="phagL"></div><div class="bloom1"></div>
      <div class="kicker">39 MIN</div>
      <div class="ksub">निरंतर ब्रज होली धमाल</div>
      <div class="svgwrap">${goldSvg('holi_rasiya/holi_rasiya_1.svg','gBF','#FFF9DE','#FFE052','#F28C1B')}</div>
      <div class="bot">आज बिरज में होरी रे</div>
      <img class="crest" src="${logoUri}"/>
    </body></html>`,
  },
];

async function run() {
  const browser = await playwright.chromium.launch({ args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();

  const imgs = {};
  for (const c of CARDS) {
    await page.setContent(c.html, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const tmp = path.join(OUT, `${c.name}.png`);
    await page.screenshot({ path: tmp, type: 'png' });
    const webp = path.join(OUT, `${c.name}.webp`);
    const jpg = path.join(OUT, `${c.name}.jpg`);
    execFileSync('/opt/homebrew/bin/cwebp', ['-quiet', '-q', '89', tmp, '-o', webp]);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', tmp, '-q:v', '2', '-pix_fmt', 'yuvj420p', jpg]);
    fs.unlinkSync(tmp);
    imgs[c.name] = webp;
    console.log(`✓ ${c.name}.webp`);
  }

  // Build 3-up C comparison grid inside simulated dark mobile cards
  const cCards = CARDS.slice(0, 3);
  const gridHtml = `<!doctype html><html><head><meta charset="utf-8"><style>${fontCss}
    *{box-sizing:border-box;margin:0;padding:0}
    body{width:1460px;height:410px;background:#0f0f0f;color:#fff;font-family:-apple-system,BlinkMacSystemFont,sans-serif;padding:28px 34px}
    h2{font-size:18px;font-weight:700;letter-spacing:0.12em;color:#f5c84c;margin-bottom:18px;text-transform:uppercase}
    .row{display:grid;grid-template-columns:repeat(3,1fr);gap:24px}
    .th{position:relative;aspect-ratio:16/9;border-radius:12px;overflow:hidden;background:#222}
    .th img{width:100%;height:100%;object-fit:cover}
    .dur{position:absolute;right:8px;bottom:8px;background:rgba(0,0,0,0.84);padding:2px 6px;border-radius:4px;font-size:12px;font-weight:700}
    .lbl{margin-top:10px;font-size:14px;font-weight:600;color:#eee}
  </style></head><body>
    <h2>Pick Your Favorite Seamless Concept C (30 Min Akhand Radha Naam)</h2>
    <div class="row">${cCards.map(c=>`<div><div class="th"><img src="${uri(imgs[c.name])}"/><span class="dur">30:03</span></div><div class="lbl">${c.label}</div></div>`).join('')}</div>
  </body></html>`;
  await page.setViewportSize({ width: 1460, height: 410 });
  await page.setContent(gridHtml, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  const gtmp = path.join(OUT, 'concept_C_3up.png');
  await page.screenshot({ path: gtmp, type: 'png' });
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', gtmp, '-q:v', '2', '-pix_fmt', 'yuvj420p', path.join(OUT, 'concept_C_3up.jpg')]);
  fs.unlinkSync(gtmp);
  console.log('✓ concept_C_3up.jpg');

  await ctx.close();
  await browser.close();
}
run().catch(e => { console.error(e); process.exit(1); });
