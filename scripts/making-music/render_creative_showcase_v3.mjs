#!/usr/bin/env node
/**
 * Vrindopnisad Vaani — Creative Showcase v3 (Zero-AI-Slop Museum & Hi-Fi Editions)
 *   1. V3_1 Gatefold Diptych LP   (Paired real Flickr macros: Radha 91108 + Krishna 30706 + split vinyl)
 *   2. V3_2 Reel-to-Reel Tape Deck (Brushed-brass & walnut hi-fi + spinning reels + VU needles + Maharaj Ji 48169)
 *   3. V3_3 Archival Folio Print   (Deckle museum print of Yamuna Yugal 2240x2800 + floating Laila Bold couplet)
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = '/Users/sakhi/code/vrindopnisad';
const OUT = path.join(ROOT, 'scratch/making-music/creative-v3');
const FONTS_DIR = '/Users/sakhi/code/vrindopnisad-release-pack/.fonts';
const LAILA_TTF = '/Users/sakhi/Downloads/naam_sab_kuch/code/horizontal_circle_loop/assets/Laila-Bold.ttf';
const LOGO = '/Users/sakhi/code/PosterMaking/assets/vrindopnishad-white-logo.png';
const FFT_PATH = path.join(ROOT, 'scratch/making-music/visualizer-gallery/fft_data.json');

const IMG_RADHA = path.join(ROOT, 'scratch/making-music/assets/flickr-premanand/photos/premanand_55734391108_5015ae.webp');
const IMG_KRISHNA = path.join(ROOT, 'scratch/making-music/assets/flickr-premanand/photos/premanand_55734230706_fb9f2d.webp');
const IMG_MAHARAJ = path.join(ROOT, 'scratch/making-music/assets/flickr-premanand/photos/premanand_55734448169_b96219.webp');
const IMG_DIYA = path.join(ROOT, 'scratch/making-music/assets/flickr-premanand/photos/premanand_55734228956_5950f8.webp');
const IMG_YUGAL = path.join(ROOT, 'scratch/making-music/assets/pinterest-deities/radha_krishna/radha_krishna_783344928984439499_e3bd2e95.webp');

const W = 1920, H = 1080;
fs.mkdirSync(OUT, { recursive: true });

function loadFontCss() {
  const f = path.join(FONTS_DIR, 'fonts_local.css');
  let css = fs.readFileSync(f, 'utf8').replace(/url\((['"]?)(?!data:)([^)'"]+)\1\)/g, (m, q, rel) => {
    const abs = path.resolve(FONTS_DIR, rel.split('?')[0].split('#')[0]);
    if (!fs.existsSync(abs)) return m;
    const ext = path.extname(abs).slice(1).toLowerCase();
    return `url(data:${ext === 'woff2' ? 'font/woff2' : 'font/ttf'};base64,${fs.readFileSync(abs).toString('base64')})`;
  });
  css += `\n@font-face{font-family:'Laila';font-weight:700;font-display:block;src:url(data:font/ttf;base64,${fs.readFileSync(LAILA_TTF).toString('base64')}) format('truetype');}\n`;
  return css;
}
function du(fp) {
  return `data:${fp.endsWith('.webp') ? 'image/webp' : 'image/png'};base64,${fs.readFileSync(fp).toString('base64')}`;
}
function ticksHtml(bands, accent, played = 22, count = 56, maxH = 34) {
  return Array.from({ length: count }, (_, i) => {
    const b = bands[Math.min(63, Math.floor((i / count) * 64))];
    const h = Math.round(5 + b * maxH);
    const col = i <= played ? accent : 'rgba(255,246,232,0.20)';
    return `<span style="width:3px;height:${h}px;border-radius:2px;background:${col}"></span>`;
  }).join('');
}

/* 1. GATEFOLD DIPTYCH LP — Paired Real Macros (Silver-Blue Radha + Cyan-Flute Krishna) */
function htmlDiptych(fc, rUrl, kUrl, logo, bands) {
  return `<!doctype html><html lang="hi"><head><meta charset="utf-8"/><style>${fc}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;overflow:hidden;background:#050810;font-family:'Laila',sans-serif;color:#F6F8FF}
.bg-l{position:absolute;left:-40px;top:-40px;width:58%;height:calc(100% + 80px);object-fit:cover;filter:blur(42px) brightness(0.36) saturate(1.15)}
.bg-r{position:absolute;right:-40px;top:-40px;width:58%;height:calc(100% + 80px);object-fit:cover;filter:blur(42px) brightness(0.30) saturate(1.1);mix-blend-mode:screen;opacity:0.65}
.veil{position:absolute;inset:0;background:radial-gradient(ellipse 84% 88% at 50% 48%,rgba(16,38,82,0.22) 0%,rgba(10,22,48,0.46) 36%,rgba(5,9,20,0.74) 68%,rgba(4,7,16,0.92) 100%)}
.top{position:absolute;top:52px;left:96px;right:96px;display:flex;align-items:center;justify-content:space-between;opacity:0.74}
.top-l{display:flex;align-items:center;gap:11px}.top-l img{height:18px}
.top-l span,.top-r{font:600 12px -apple-system,sans-serif;letter-spacing:.24em;color:#DCE8FF}
/* Collector Gatefold Spread */
.stage{position:absolute;left:0;right:0;top:116px;height:590px;display:flex;align-items:center;justify-content:center}
.gatefold{position:relative;width:1180px;height:540px}
/* Half-risen satin LP centered between diptych panels */
.lp{position:absolute;left:50%;top:10px;width:520px;height:520px;margin-left:-260px;border-radius:50%;z-index:1;
  background:
    conic-gradient(from 0deg,transparent 0deg,rgba(218,236,255,0.14) 24deg,transparent 56deg,transparent 182deg,rgba(255,244,210,0.11) 208deg,transparent 240deg),
    repeating-radial-gradient(circle,#0F1013 0px,#0F1013 2px,#1C1E24 3px,#0F1013 4px);
  box-shadow:0 18px 46px -12px rgba(0,0,0,0.36),0 44px 124px -18px rgba(0,0,0,0.58),inset 0 0 0 1px rgba(210,230,255,0.22);
  transform:translateY(-62px)}
.lp-lbl{position:absolute;left:50%;top:50%;width:168px;height:168px;transform:translate(-50%,-50%);
  border-radius:50%;border:2px solid #9EC5FF;overflow:hidden;box-shadow:0 0 0 5px #101216}
.lp-lbl img{width:100%;height:100%;object-fit:cover;object-position:50% 42%;filter:saturate(1.12)}
.lp-hole{position:absolute;left:50%;top:50%;width:16px;height:16px;transform:translate(-50%,-50%);border-radius:50%;
  background:radial-gradient(circle at 35% 35%,#FFFFFF,#9EC5FF);box-shadow:0 0 0 4px #101216}
/* Left + Right gatefold sleeves */
.fold{position:absolute;top:0;width:500px;height:520px;border-radius:16px;overflow:hidden;z-index:3;background:#080B12;
  box-shadow:0 20px 48px -12px rgba(0,0,0,0.34),0 48px 132px -20px rgba(0,0,0,0.56),0 0 0 1px rgba(220,236,255,0.20)}
.fold.l{left:20px;transform:perspective(1600px) rotateY(9deg);transform-origin:100% 50%}
.fold.r{right:20px;transform:perspective(1600px) rotateY(-9deg);transform-origin:0% 50%}
.fold img{width:100%;height:100%;object-fit:cover;object-position:50% 34%;filter:brightness(0.98) contrast(1.05) saturate(1.08)}
.fold::after{content:'';position:absolute;inset:0;pointer-events:none;
  background:linear-gradient(135deg,rgba(255,255,255,0.14) 0%,transparent 38%,rgba(0,0,0,0.26) 100%)}
.tag{position:absolute;bottom:20px;left:22px;z-index:4;font-family:'Laila',sans-serif;font-weight:700;font-size:21px;letter-spacing:0;
  color:#F6F9FF;text-shadow:0 3px 16px rgba(0,0,0,0.85)}
.fold.r .tag{left:auto;right:22px}
/* Bottom centered editorial player */
.foot{position:absolute;bottom:64px;left:0;right:0;display:flex;flex-direction:column;align-items:center}
.title{font-family:'Rozha One','Laila',serif;font-size:74px;line-height:1.08;letter-spacing:0;color:#F8FAFF}
.sub{margin-top:6px;font-family:'Laila',sans-serif;font-weight:700;font-size:24px;letter-spacing:0;color:#B9D4FF}
.ticks{margin-top:26px;display:flex;align-items:center;gap:5px;height:36px}
.bar{margin-top:18px;width:540px;display:flex;align-items:center;gap:16px}
.prog{flex:1;height:2px;background:rgba(220,236,255,0.18);position:relative;border-radius:2px}
.prog i{position:absolute;left:0;top:0;bottom:0;width:39%;background:#B9D4FF;border-radius:2px}
.tm{font:500 14px -apple-system,sans-serif;font-variant-numeric:tabular-nums;letter-spacing:.1em;color:rgba(220,236,255,0.68)}
</style></head><body>
<img class="bg-l" src="${rUrl}"/><img class="bg-r" src="${kUrl}"/><div class="veil"></div>
<div class="top"><div class="top-l"><img src="${logo}"/><span>VRINDOPNISHAD VAANI</span></div><div class="top-r">GATEFOLD EDITION · 01</div></div>
<div class="stage"><div class="gatefold">
  <div class="lp"><div class="lp-lbl"><img src="${rUrl}"/></div><div class="lp-hole"></div></div>
  <div class="fold l"><img src="${rUrl}"/><div class="tag">श्री राधा</div></div>
  <div class="fold r"><img src="${kUrl}"/><div class="tag">श्री श्याम</div></div>
</div></div>
<div class="foot">
  <div class="title">श्याम सखी युगल</div>
  <div class="sub">राधापिय जू शृंगार दर्शन · राग यमन</div>
  <div class="ticks">${ticksHtml(bands, '#B9D4FF', 22, 56, 30)}</div>
  <div class="bar"><div class="prog"><i></i></div><div class="tm">0:35 / 1:30</div></div>
</div></body></html>`;
}

/* 2. CANDLELIT SANCTUM REEL-TO-REEL TAPE DECK (Vintage Hi-Fi + Analog VU Needles) */
function reelSvg(id, rot) {
  const spokes = [0, 120, 240].map(a =>
    `<g transform="rotate(${a} 110 110)"><path d="M98 44 L122 44 L118 82 L102 82 Z" fill="#17110C"/></g>`
  ).join('');
  return `<svg width="210" height="210" viewBox="0 0 220 220" style="transform:rotate(${rot}deg);filter:drop-shadow(0 12px 24px rgba(0,0,0,0.75))">
  <defs><linearGradient id="br${id}" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0%" stop-color="#FCE7B2"/><stop offset="40%" stop-color="#C99A48"/><stop offset="78%" stop-color="#76521E"/><stop offset="100%" stop-color="#E8C272"/>
  </linearGradient></defs>
  <circle cx="110" cy="110" r="102" fill="url(#br${id})" stroke="rgba(255,244,210,0.45)" stroke-width="2"/>
  <circle cx="110" cy="110" r="88" fill="#1C140E"/>
  <circle cx="110" cy="110" r="86" fill="none" stroke="rgba(255,232,180,0.12)" stroke-width="1"/>
  <!-- Magnetic tape pack -->
  <circle cx="110" cy="110" r="${id === 'L' ? 68 : 48}" fill="#2A1C12" stroke="#180F09" stroke-width="2"/>
  <circle cx="110" cy="110" r="34" fill="url(#br${id})"/>
  ${spokes}
  <circle cx="110" cy="110" r="14" fill="#15100C" stroke="#F6D992" stroke-width="2"/>
</svg>`;
}
function vuSvg(needleDeg, label) {
  return `<svg width="166" height="92" viewBox="0 0 180 100">
  <rect x="2" y="2" width="176" height="96" rx="10" fill="#1E140B" stroke="rgba(244,208,130,0.34)" stroke-width="1.5"/>
  <rect x="10" y="10" width="160" height="80" rx="6" fill="#F2E2BC"/>
  <text x="90" y="29" text-anchor="middle" font-family="-apple-system,sans-serif" font-weight="700" font-size="11" fill="#5A4228" letter-spacing="2.4">VU · ${label}</text>
  <path d="M28 74 A66 66 0 0 1 152 74" fill="none" stroke="#2D1F12" stroke-width="2"/>
  <path d="M124 38 A66 66 0 0 1 152 74" fill="none" stroke="#B63A24" stroke-width="4.5"/>
  <line x1="90" y1="88" x2="90" y2="34" stroke="#1E140C" stroke-width="2.4" stroke-linecap="round" transform="rotate(${needleDeg} 90 88)"/>
  <circle cx="90" cy="88" r="7" fill="#2A1D12"/>
</svg>`;
}
function htmlReelDeck(fc, mUrl, dUrl, logo) {
  return `<!doctype html><html lang="hi"><head><meta charset="utf-8"/><style>${fc}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;overflow:hidden;background:#090503;font-family:'Laila',sans-serif;color:#FFF5DE}
.bg{position:absolute;inset:-44px;width:calc(100% + 88px);height:calc(100% + 88px);object-fit:cover;filter:blur(32px) brightness(0.36) saturate(1.15)}
.atm{position:absolute;inset:0;background:radial-gradient(ellipse 84% 86% at 36% 48%,rgba(142,74,18,0.24) 0%,rgba(72,36,10,0.44) 36%,rgba(18,9,4,0.74) 68%,rgba(8,4,2,0.92) 100%)}
.layout{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:88px;padding:0 96px}
/* Vintage Walnut & Brushed-Gold Reel Deck (concentric: 30 - 14 = 16px) */
.deck{width:680px;flex-shrink:0;border-radius:30px;padding:14px;
  background:linear-gradient(160deg,#4A2C16 0%,#2B180B 52%,#1B0E06 100%);
  box-shadow:0 22px 54px -14px rgba(0,0,0,0.38),0 54px 142px -22px rgba(0,0,0,0.58),inset 0 1px 0 rgba(255,228,176,0.24),0 0 0 1px rgba(242,200,116,0.20)}
.face{border-radius:16px;padding:28px 30px 26px;
  background:linear-gradient(180deg,#251D17 0%,#16110D 100%);
  border:1px solid rgba(255,226,166,0.16);position:relative;overflow:visible}
.reels{display:flex;align-items:center;justify-content:space-between;padding:4px 16px;position:relative;z-index:2}
/* Dark magnetic tape ribbon tangent across lower guide rollers */
.tape{position:absolute;left:140px;right:140px;top:212px;height:2.5px;background:#4A311E;z-index:1;
  box-shadow:0 1px 0 rgba(255,220,150,0.18)}
/* Recessed darshan J-card window */
.mid{margin-top:20px;display:flex;align-items:center;gap:22px}
.jcard{flex:1;height:192px;border-radius:12px;overflow:hidden;border:1px solid rgba(246,214,140,0.28);position:relative;
  box-shadow:inset 0 0 24px rgba(0,0,0,0.6),0 14px 32px rgba(0,0,0,0.6)}
.jcard img{width:100%;height:100%;object-fit:cover;object-position:56% 30%}
.vus{display:flex;flex-direction:column;gap:12px}
.caps{margin-top:16px;display:flex;justify-content:space-between;font:600 11px -apple-system,sans-serif;letter-spacing:.22em;color:rgba(246,214,140,0.58)}
/* Right editorial copy */
.meta{flex:1;max-width:640px}
.brand{display:flex;align-items:center;gap:10px;opacity:0.74;margin-bottom:26px}
.brand img{height:18px}.brand span{font:600 12px -apple-system,sans-serif;letter-spacing:.24em;color:#FFEAC0}
.title{font-family:'Rozha One','Laila',serif;font-size:90px;line-height:1.08;letter-spacing:0;color:#FFF7E4}
.sub{margin-top:12px;font-family:'Laila',sans-serif;font-weight:700;font-size:30px;letter-spacing:0;color:#F3C668}
.desc{margin-top:26px;padding-top:20px;border-top:1px solid rgba(255,232,182,0.14);
  font-family:'Laila',sans-serif;font-weight:700;font-size:21px;line-height:1.6;letter-spacing:0;color:rgba(255,244,218,0.72)}
.prog-row{margin-top:34px;display:flex;align-items:center;gap:18px}
.prog{flex:1;height:2px;background:rgba(255,232,182,0.2);position:relative;border-radius:2px}
.prog i{position:absolute;left:0;top:0;bottom:0;width:44%;background:#F3C668;border-radius:2px}
.tm{font:500 15px -apple-system,sans-serif;font-variant-numeric:tabular-nums;letter-spacing:.1em;color:rgba(255,244,218,0.7)}
</style></head><body>
<img class="bg" src="${dUrl}"/><div class="atm"></div>
<div class="layout">
  <div class="deck"><div class="face">
    <div class="tape"></div>
    <div class="reels">${reelSvg('L', 24)}${reelSvg('R', -38)}</div>
    <div class="mid">
      <div class="jcard"><img src="${mUrl}"/></div>
      <div class="vus">${vuSvg(-8, 'L')}${vuSvg(14, 'R')}</div>
    </div>
    <div class="caps"><span>VRINDAVAN TAPE ARCHIVE</span><span>7½ IPS · MASTER</span></div>
  </div></div>
  <div class="meta">
    <div class="brand"><img src="${logo}"/><span>VRINDOPNISHAD VAANI</span></div>
    <div class="title">मंगला दर्शन</div>
    <div class="sub">प्रातः स्मरण · राधा केलि कुंज</div>
    <div class="desc">पूज्य श्री हित प्रेमानन्द गोविन्द शरण जी महाराज · शान्त भोर साधना के लिए एनालॉग टेप संस्करण</div>
    <div class="prog-row"><div class="prog"><i></i></div><div class="tm">12:18 / 28:00</div></div>
  </div>
</div></body></html>`;
}

/* 3. ARCHIVAL MUSEUM FOLIO PRINT (Deckle Passe-Partout + Floating Couplet) */
function htmlFolio(fc, yUrl, logo) {
  return `<!doctype html><html lang="hi"><head><meta charset="utf-8"/><style>${fc}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;overflow:hidden;background:#0C0907;font-family:'Laila',sans-serif;color:#FFF6E6}
.bg{position:absolute;inset:-48px;width:calc(100% + 96px);height:calc(100% + 96px);object-fit:cover;filter:blur(36px) brightness(0.32) saturate(0.92)}
.atm{position:absolute;inset:0;background:radial-gradient(ellipse 72% 76% at 32% 52%,rgba(164,122,74,0.22) 0%,rgba(9,6,4,0.92) 82%)}
.brand{position:absolute;top:56px;left:108px;display:flex;align-items:center;gap:11px;opacity:0.72}
.brand img{height:18px}.brand span{font:600 12px -apple-system,sans-serif;letter-spacing:.24em;color:#F8EBD4}
.wrap{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:112px;padding:0 120px}
/* Angled warm museum passe-partout fine-art print */
.folio{width:540px;flex-shrink:0;background:#F4ECDC;padding:24px 24px 64px;border-radius:4px;
  transform:rotate(-2.2deg);
  box-shadow:0 24px 60px -16px rgba(0,0,0,0.34),0 56px 146px -24px rgba(0,0,0,0.54),inset 0 0 0 1px rgba(120,96,62,0.20);position:relative}
.folio .imgwrap{width:100%;aspect-ratio:4/5;overflow:hidden;background:#1A140E}
.folio img{width:100%;height:100%;object-fit:cover;object-position:50% 24%;transform:scale(1.16);transform-origin:50% 20%;filter:contrast(1.03) saturate(1.05)}
.folio .cap{position:absolute;left:24px;right:24px;bottom:20px;display:flex;align-items:center;justify-content:space-between;
  font-family:'Laila',sans-serif;font-weight:700;font-size:16px;letter-spacing:0;color:#5D4A34}
.folio .cap .no{font:600 11px -apple-system,sans-serif;letter-spacing:.2em;color:#8E7558}
/* Right pure poetry column (verified canonical RKK stanza + Laila verse typography) */
.poem{flex:1;max-width:760px}
.eyebrow{font-family:'Rozha One','Laila',serif;font-weight:400;font-size:32px;letter-spacing:0;color:#E8C478;margin-bottom:24px}
.verse{font-family:'Laila',sans-serif;font-weight:700;font-size:56px;line-height:1.28;letter-spacing:0;color:#FFF8EA;white-space:nowrap}
.verse-next{margin-top:16px;font-family:'Laila',sans-serif;font-weight:700;font-size:36px;line-height:1.4;letter-spacing:0;color:rgba(255,244,224,0.44);white-space:nowrap}
.scrubber{margin-top:52px;display:flex;align-items:center;gap:20px;max-width:560px}
.line{flex:1;height:1.5px;background:rgba(255,238,202,0.22);position:relative}
.line i{position:absolute;left:0;top:0;bottom:0;width:11%;background:#E8C478}
.line b{position:absolute;left:11%;top:50%;width:10px;height:10px;border-radius:50%;background:#E8C478;transform:translate(-50%,-50%)}
.tm{font:500 14px -apple-system,sans-serif;font-variant-numeric:tabular-nums;letter-spacing:.1em;color:rgba(255,238,202,0.68)}
</style></head><body>
<img class="bg" src="${yUrl}"/><div class="atm"></div>
<div class="brand"><img src="${logo}"/><span>VRINDOPNISHAD VAANI</span></div>
<div class="wrap">
  <div class="folio">
    <div class="imgwrap"><img src="${yUrl}"/></div>
    <div class="cap"><span>यमुना सायंकाल · युगल छवि</span><span class="no">FOLIO · 03</span></div>
  </div>
  <div class="poem">
    <div class="eyebrow">श्री राधा कृपा कटाक्ष</div>
    <div class="verse">मुनीन्द्रवृन्दवन्दिते</div>
    <div class="verse-next">त्रिलोकशोकहारिणि</div>
    <div class="scrubber"><div class="line"><i></i><b></b></div><div class="tm">0:19 / 2:55</div></div>
  </div>
</div></body></html>`;
}

async function main() {
  const fc = loadFontCss();
  const logo = du(LOGO);
  const fft = JSON.parse(fs.readFileSync(FFT_PATH, 'utf8'));
  const bands = fft.bands[360];
  const req = createRequire(import.meta.url);
  const pw = req(path.join(ROOT, 'node_modules/playwright'));
  const br = await pw.chromium.launch({ args: ['--no-sandbox'] });
  try {
    const jobs = [
      ['v3_1_gatefold_diptych', htmlDiptych(fc, du(IMG_RADHA), du(IMG_KRISHNA), logo, bands)],
      ['v3_2_reel_tape_sanctum', htmlReelDeck(fc, du(IMG_MAHARAJ), du(IMG_DIYA), logo)],
      ['v3_3_archival_folio_print', htmlFolio(fc, du(IMG_YUGAL), logo)],
    ];
    for (const [name, html] of jobs) {
      const ctx = await br.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
      const p = await ctx.newPage();
      await p.setContent(html, { waitUntil: 'load' });
      const loaded = await p.evaluate(async () => {
        await document.fonts.ready;
        return [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family);
      });
      if (!loaded.includes('Rozha One') || !loaded.includes('Laila')) throw new Error(`Missing font ${name}: ${loaded}`);
      const png = path.join(OUT, `${name}.png`), webp = path.join(OUT, `${name}.webp`);
      await p.screenshot({ path: png, type: 'png' });
      execFileSync('cwebp', ['-quiet', '-q', '89', png, '-o', webp]);
      console.log(`[WEBP] ${name}.webp (${(fs.statSync(webp).size / 1024).toFixed(1)} KB)`);
      await ctx.close();
    }
    const gHtml = `<!doctype html><html><head><meta charset="utf-8"/><style>
*{margin:0;padding:0;box-sizing:border-box}
body{width:1920px;height:1080px;background:#0A080A;display:flex;align-items:center;justify-content:center;gap:24px;padding:36px;font-family:-apple-system,sans-serif}
.c{flex:1;display:flex;flex-direction:column;gap:14px}
.c img{width:100%;border-radius:12px;border:1px solid rgba(255,244,218,0.14);box-shadow:0 20px 50px rgba(0,0,0,0.7)}
.t{color:#FFF4DA;font-size:18px;font-weight:600;letter-spacing:.08em}
.s{color:rgba(255,244,218,0.58);font-size:13px;line-height:1.4}
</style></head><body>
<div class="c"><img src="${du(path.join(OUT, 'v3_1_gatefold_diptych.png'))}"/><div class="t">01 · GATEFOLD DIPTYCH LP</div><div class="s">Paired real Flickr Shringaar macros (Radha + Krishna) with rising vinyl</div></div>
<div class="c"><img src="${du(path.join(OUT, 'v3_2_reel_tape_sanctum.png'))}"/><div class="t">02 · REEL-TO-REEL TAPE DECK</div><div class="s">Walnut & brushed-brass analog reels + VU needles + Mangla Darshan</div></div>
<div class="c"><img src="${du(path.join(OUT, 'v3_3_archival_folio_print.png'))}"/><div class="t">03 · ARCHIVAL FOLIO PRINT</div><div class="s">Museum passe-partout print + sunlit Yamuna Yugal + floating couplet</div></div>
</body></html>`;
    const gc = await br.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    const gp = await gc.newPage();
    await gp.setContent(gHtml, { waitUntil: 'load' });
    const gpPng = path.join(OUT, 'v3_3up_overview.png'), gpWebp = path.join(OUT, 'v3_3up_overview.webp');
    await gp.screenshot({ path: gpPng, type: 'png' });
    execFileSync('cwebp', ['-quiet', '-q', '89', gpPng, '-o', gpWebp]);
    console.log(`[WEBP] v3_3up_overview.webp (${(fs.statSync(gpWebp).size / 1024).toFixed(1)} KB)`);
    await gc.close();
    for (const [n] of jobs) fs.unlinkSync(path.join(OUT, `${n}.png`));
    fs.unlinkSync(gpPng);
  } finally {
    await br.close();
  }
}
main().catch(e => { console.error(e); process.exit(1); });
