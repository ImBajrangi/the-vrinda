#!/usr/bin/env node
/**
 * Wave 1 NEW Video Visual Standard — 2 Living Cinema Proofs (Replacing rejected plain slideshows!)
 *
 * Proof A (Sankirtan 10m & 1Hr): Living 108-Bead Mala Sanctuary (real glowing mala ring,
 *          unobstructed smiling portrait, sculpted liquid-gold SVG, subtle hairline acoustic pulse).
 * Proof B (Jukeboxes 12m/23m/30m/39m): Flagship Turntable Vinyl Listening-Room
 *          (blurred color-world backdrop, matte album sleeve, spinning LP + brushed-brass tonearm,
 *           FFT hairline bars, live Devanagari tracklist rail + progress scrubber).
 *
 * ZERO pills, ZERO corner spam, ZERO dip-to-black slideshows, ZERO sharp shadow edges!
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = '/Users/sakhi/Code/vrindopnisad';
const BG = path.join(ROOT, 'scratch/making-music/assets/backgrounds');
const SVG_ROOT = '/Users/sakhi/Downloads/naam_sab_kuch/svgs';
const LAILA = '/Users/sakhi/Downloads/naam_sab_kuch/code/horizontal_circle_loop/assets/Laila-Bold.ttf';
const FONTS_DIR = '/Users/sakhi/code/vrindopnisad-release-pack/.fonts';
const LOGO = '/Users/sakhi/Code/PosterMaking/assets/vrindopnishad-white-logo.png';
const OUT = '/Users/sakhi/Downloads/VAANI_GROWTH_WAVE_1/05_New_Video_Designs';
fs.mkdirSync(OUT, { recursive: true });

const require = createRequire(import.meta.url);
const playwright = require(path.join(ROOT, 'node_modules/playwright'));

let fontCss = fs.readFileSync(path.join(FONTS_DIR, 'fonts_local.css'), 'utf8')
  .replace(/url\((['"]?)(?!data:)([^)'"]+)\1\)/g, (m, q, rel) => {
    const abs = path.resolve(FONTS_DIR, rel.split('?')[0].split('#')[0]);
    if (!fs.existsSync(abs)) return m;
    return `url(data:font/${path.extname(abs).slice(1)};base64,${fs.readFileSync(abs).toString('base64')})`;
  });
fontCss += `\n@font-face{font-family:'Laila';src:url(data:font/ttf;base64,${fs.readFileSync(LAILA).toString('base64')}) format('truetype');font-weight:700;}\n`;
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

// Crisp 108-bead circular Mala SVG (28 lit beads glowing gold clockwise, 80 dormant sandalwood!)
function malaRingSvg(cx, cy, r, lit = 28) {
  let out = `<circle cx="${cx}" cy="${cy}" r="${r + 22}" fill="none" stroke="rgba(255,212,118,0.14)" stroke-width="1"/>`;
  out += `<circle cx="${cx}" cy="${cy}" r="${r - 22}" fill="none" stroke="rgba(255,212,118,0.08)" stroke-width="1"/>`;
  for (let i = 0; i < 108; i++) {
    const a = -Math.PI / 2 + (i / 108) * Math.PI * 2;
    const x = cx + r * Math.cos(a);
    const y = cy + r * Math.sin(a);
    const isCurrent = i === lit - 1;
    const isLit = i < lit;
    const isMeru = i === 0;
    const br = isCurrent ? 11.5 : isMeru ? 10 : isLit ? 6.8 : 5.4;
    if (isCurrent) {
      out += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="26" fill="rgba(255,210,104,0.28)" filter="blur(8px)"/>`;
      out += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${br}" fill="url(#beadCur)"/>`;
    } else if (isLit) {
      out += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${br}" fill="url(#beadLit)"/>`;
    } else {
      out += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${br}" fill="url(#beadDark)" opacity="0.82"/>`;
    }
  }
  return `<svg viewBox="0 0 1920 1080" style="position:absolute;inset:0;width:1920px;height:1080px;overflow:visible;">
    <defs>
      <radialGradient id="beadLit" cx="35%" cy="30%" r="70%"><stop offset="0%" stop-color="#FFF2C2"/><stop offset="55%" stop-color="#DF9E34"/><stop offset="100%" stop-color="#6B3E0A"/></radialGradient>
      <radialGradient id="beadCur" cx="35%" cy="30%" r="70%"><stop offset="0%" stop-color="#FFFFFF"/><stop offset="45%" stop-color="#FFD46B"/><stop offset="100%" stop-color="#B86B10"/></radialGradient>
      <radialGradient id="beadDark" cx="35%" cy="30%" r="70%"><stop offset="0%" stop-color="#7B4B28"/><stop offset="100%" stop-color="#291408"/></radialGradient>
    </defs>${out}</svg>`;
}

// Hairline organic acoustic bars (simulated FFT snapshot)
function fftBars(count = 44, maxH = 38, color = 'rgba(246,204,104,0.78)') {
  let b = '';
  for (let i = 0; i < count; i++) {
    const wave = Math.sin(i * 0.31) * 0.45 + 0.55;
    const bell = Math.sin((i / (count - 1)) * Math.PI);
    const h = Math.max(4, Math.round(maxH * bell * (0.28 + 0.72 * wave)));
    b += `<span style="width:3px;height:${h}px;border-radius:3px;background:${color};"></span>`;
  }
  return `<div style="display:flex;align-items:center;gap:6px;height:${maxH}px;">${b}</div>`;
}

// Brushed-brass S-curve tonearm
function tonearm() {
  return `<svg viewBox="0 0 120 340" style="position:absolute;left:786px;top:174px;width:128px;height:362px;overflow:visible;transform-origin:75px 52px;transform:rotate(3deg);filter:drop-shadow(6px 14px 18px rgba(0,0,0,0.45));">
    <defs><linearGradient id="br" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#7E5E2A"/><stop offset="38%" stop-color="#F6DE9B"/><stop offset="72%" stop-color="#B98B3E"/><stop offset="100%" stop-color="#6E4E1E"/></linearGradient></defs>
    <rect x="64" y="6" width="22" height="24" rx="5" fill="url(#br)"/>
    <path d="M75 30 L75 112 C75 154, 96 176, 86 218 C78 248, 56 266, 44 288" stroke="url(#br)" stroke-width="6.5" stroke-linecap="round" fill="none"/>
    <g transform="translate(39 286) rotate(28)"><rect x="-8" y="-3" width="16" height="32" rx="3.5" fill="#1D1813" stroke="url(#br)" stroke-width="1.6"/><circle cx="0" cy="25" r="2.4" fill="#F2C258"/></g>
    <circle cx="75" cy="52" r="24" fill="#15110E" stroke="rgba(255,236,190,0.28)" stroke-width="1.2"/>
    <circle cx="75" cy="52" r="14" fill="url(#br)"/>
  </svg>`;
}

const proofA = `<!doctype html><html><head><meta charset="utf-8"><style>${fontCss}
  *{box-sizing:border-box;margin:0;padding:0}
  body{width:1920px;height:1080px;overflow:hidden;background:#130803;position:relative;color:#FFF5DC}
  .bgblur{position:absolute;inset:-40px;width:2000px;height:1160px;object-fit:cover;filter:blur(42px) brightness(0.38) saturate(1.25);transform:scale(1.06)}
  .aura{position:absolute;left:220px;top:60px;width:960px;height:960px;background:radial-gradient(circle,rgba(255,186,70,0.28) 0%,rgba(196,86,20,0.10) 46%,rgba(0,0,0,0) 72%)}
  .medallion{position:absolute;left:328px;top:168px;width:744px;height:744px;border-radius:50%;overflow:hidden;box-shadow:0 36px 96px rgba(0,0,0,0.68),0 0 0 1.5px rgba(255,216,128,0.28)}
  .medallion img{width:100%;height:100%;object-fit:cover;object-position:50% 22%;filter:contrast(1.06) saturate(1.12)}
  .mote{position:absolute;border-radius:50%;background:radial-gradient(circle,rgba(255,232,162,0.85),rgba(255,200,90,0))}
  .right{position:absolute;left:1185px;top:0;bottom:0;width:645px;display:flex;flex-direction:column;justify-content:center;gap:26px}
  .kicker{font-family:'Laila',serif;font-weight:700;font-size:26px;color:rgba(248,214,128,0.86);letter-spacing:0}
  .svgw{width:580px;filter:drop-shadow(0 12px 32px rgba(0,0,0,0.65))}
  .countRow{display:flex;align-items:baseline;gap:14px;margin-top:6px}
  .cNum{font-family:'Rozha One',serif;font-size:128px;line-height:0.9;color:#FFE7A0;text-shadow:0 12px 34px rgba(0,0,0,0.6)}
  .cTot{font-family:'Laila',serif;font-weight:700;font-size:38px;color:rgba(255,244,214,0.62)}
  .sub{font-family:'Laila',serif;font-weight:700;font-size:28px;line-height:1.35;color:rgba(255,245,220,0.86);letter-spacing:0}
  .bar{height:2px;width:100%;background:rgba(255,236,190,0.16);border-radius:2px;overflow:hidden;margin-top:10px}
  .bar > i{display:block;height:100%;width:26%;background:linear-gradient(90deg,#F5C852,#FFF2C4)}
  .tm{display:flex;justify-content:space-between;font-family:-apple-system,sans-serif;font-size:18px;font-variant-numeric:tabular-nums;color:rgba(255,238,195,0.62);margin-top:8px}
  .crest{position:absolute;left:56px;top:48px;width:42px;height:42px;opacity:0.78}
</style></head><body>
  <img class="bgblur" src="${uri(path.join(BG,'darshan-hq-07-55537389317.webp'))}"/>
  <div class="aura"></div>
  <div class="mote" style="left:190px;top:240px;width:14px;height:14px;opacity:.6"></div>
  <div class="mote" style="left:1080px;top:170px;width:18px;height:18px;opacity:.5"></div>
  <div class="mote" style="left:1030px;top:870px;width:16px;height:16px;opacity:.55"></div>
  <div class="mote" style="left:150px;top:760px;width:12px;height:12px;opacity:.4"></div>
  ${malaRingSvg(700, 540, 424, 28)}
  <div class="medallion"><img src="${uri(path.join(BG,'darshan-hq-07-55537389317.webp'))}"/></div>
  <div class="right">
    <div class="kicker">वृन्दोपनिषद् · अखण्ड नाम जप</div>
    <div class="svgw">${goldSvg('shri_harivansh/5_gpt_flute_lotus.svg','pA')}</div>
    <div class="countRow"><span class="cNum">28</span><span class="cTot">/ 108 नाम</span></div>
    <div class="sub">पूज्य श्री राजेन्द्रदास जी महाराज × हित अम्बरीष जी<br>जय जय राधावल्लभ श्री हरिवंश</div>
    ${fftBars(46, 36)}
    <div><div class="bar"><i></i></div><div class="tm"><span>02:41</span><span>10:19</span></div></div>
  </div>
  <img class="crest" src="${uri(LOGO)}"/>
</body></html>`;

const proofB = `<!doctype html><html><head><meta charset="utf-8"><style>${fontCss}
  *{box-sizing:border-box;margin:0;padding:0}
  body{width:1920px;height:1080px;overflow:hidden;background:#1b0612;position:relative;color:#FFF5DE}
  .bgblur{position:absolute;inset:-40px;width:2000px;height:1160px;object-fit:cover;filter:blur(52px) brightness(0.32) saturate(1.30);transform:scale(1.08)}
  .glow{position:absolute;left:220px;top:140px;width:820px;height:820px;background:radial-gradient(circle,rgba(246,184,78,0.22) 0%,rgba(196,48,108,0.10) 48%,rgba(0,0,0,0) 74%)}
  /* Vinyl LP emerging smoothly right of sleeve */
  .lp{position:absolute;left:372px;top:220px;width:620px;height:620px;border-radius:50%;
    background:repeating-radial-gradient(circle at center,#110f0d 0px,#110f0d 3px,#1c1814 4px,#13110e 6px);
    box-shadow:0 36px 96px rgba(0,0,0,0.72),inset 0 0 0 2px rgba(255,232,180,0.12);}
  .lpSheen{position:absolute;inset:0;border-radius:50%;background:conic-gradient(from 40deg,rgba(255,255,255,0) 0deg,rgba(255,236,195,0.12) 48deg,rgba(255,255,255,0) 105deg,rgba(255,236,195,0.10) 220deg,rgba(255,255,255,0) 280deg)}
  .lpLabel{position:absolute;left:50%;top:50%;width:214px;height:214px;transform:translate(-50%,-50%);border-radius:50%;overflow:hidden;border:4px solid #E5B95C;box-shadow:0 0 26px rgba(0,0,0,0.7)}
  .lpLabel img{width:100%;height:100%;object-fit:cover;object-position:50% 24%}
  .spindle{position:absolute;left:50%;top:50%;width:18px;height:18px;transform:translate(-50%,-50%);border-radius:50%;background:#120d08;border:2px solid #F2D27C}
  /* Matte Album Sleeve */
  .sleeve{position:absolute;left:110px;top:220px;width:540px;height:620px;border-radius:18px;overflow:hidden;box-shadow:26px 34px 86px rgba(0,0,0,0.78),0 0 0 1px rgba(255,232,186,0.18)}
  .sleeve img{width:100%;height:100%;object-fit:cover;object-position:50% 22%;filter:contrast(1.05) saturate(1.12)}
  .info{position:absolute;left:1080px;top:0;bottom:0;width:720px;display:flex;flex-direction:column;justify-content:center;gap:22px}
  .lbl{font-family:'Laila',serif;font-weight:700;font-size:24px;color:#F6CA62;letter-spacing:0}
  .title{font-family:'Rozha One',serif;font-size:74px;line-height:1.06;color:#FFF8E8;letter-spacing:0;text-shadow:0 8px 30px rgba(0,0,0,0.65)}
  .now{font-family:'Laila',serif;font-weight:700;font-size:30px;color:rgba(255,244,218,0.88);letter-spacing:0}
  .rail{margin-top:8px;display:flex;flex-direction:column;gap:14px;border-top:1px solid rgba(255,236,190,0.14);padding-top:20px}
  .tr{display:flex;align-items:center;justify-content:space-between;font-family:'Laila',serif;font-weight:700;font-size:23px;color:rgba(255,240,206,0.48);letter-spacing:0}
  .tr.on{color:#FFE7A0}
  .bar{height:2px;width:100%;background:rgba(255,236,190,0.18);border-radius:2px;overflow:hidden;margin-top:10px}
  .bar > i{display:block;height:100%;width:34%;background:linear-gradient(90deg,#F5C852,#FFF2C4)}
  .tm{display:flex;justify-content:space-between;font-family:-apple-system,sans-serif;font-size:18px;font-variant-numeric:tabular-nums;color:rgba(255,238,195,0.66);margin-top:8px}
  .crest{position:absolute;left:56px;top:48px;width:42px;height:42px;opacity:0.78}
</style></head><body>
  <img class="bgblur" src="${uri(path.join(BG,'darshan-hq-25-55560308220.webp'))}"/>
  <div class="glow"></div>
  <div class="lp"><div class="lpSheen"></div><div class="lpLabel"><img src="${uri(path.join(BG,'darshan-hq-10-55613500097.webp'))}"/></div><div class="spindle"></div></div>
  ${tonearm()}
  <div class="sleeve"><img src="${uri(path.join(BG,'darshan-hq-25-55560308220.webp'))}"/></div>
  <div class="info">
    <div class="lbl">वृन्दोपनिषद् · सुनें शांत भाव में · 30 MIN</div>
    <div class="title">अखण्ड राधा नाम<br>महाकीर्तन</div>
    <div class="now">03 · युगल नाम महासंकीर्तन</div>
    ${fftBars(52, 34, 'rgba(246,204,104,0.82)')}
    <div><div class="bar"><i></i></div><div class="tm"><span>09:48</span><span>30:03</span></div></div>
    <div class="rail">
      <div class="tr on"><span>03 · युगल नाम महासंकीर्तन</span><span>06:34</span></div>
      <div class="tr"><span>04 · मोहन राधे राधे बैन बोलें</span><span>10:18</span></div>
      <div class="tr"><span>05 · अन्तिम श्वास — राधा नाम</span><span>15:12</span></div>
    </div>
  </div>
  <img class="crest" src="${uri(LOGO)}"/>
</body></html>`;

async function run() {
  const browser = await playwright.chromium.launch({ args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();

  for (const [name, html] of [['proof_A_living_108_mala_sanctuary', proofA], ['proof_B_vinyl_listening_room_30m', proofB]]) {
    await page.setContent(html, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const tmp = path.join(OUT, `${name}.png`);
    await page.screenshot({ path: tmp, type: 'png' });
    execFileSync('/opt/homebrew/bin/cwebp', ['-quiet', '-q', '89', tmp, '-o', path.join(OUT, `${name}.webp`)]);
    fs.unlinkSync(tmp);
    console.log(`✓ ${name}.webp`);
  }
  await ctx.close();
  await browser.close();
}
run().catch(e => { console.error(e); process.exit(1); });
