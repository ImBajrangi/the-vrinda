#!/usr/bin/env node
/**
 * Vrindopnisad Vaani — Vibe-Matched Creative Animations v3
 * Each visual world runs its OWN bespoke physical motion signature driven by real FFT audio:
 *   01 Gatefold Diptych LP     → Moonlight sweep, regal gatefold heart-breath, slow LP spin, silver jasmine dust (Santoor)
 *   02 Reel-to-Reel Tape Deck  → Counter-spinning brass reels (radius-ratio accurate), ballistic stereo VU needles, warm diya flicker (Bansuri)
 *   03 Archival Folio Print    → Floating cotton-rag print, golden-hour Yamuna drift, sunlit dust motes, live Laila Bold RKK lyrics (Vocals)
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = '/Users/sakhi/code/vrindopnisad';
const OUT = path.join(ROOT, 'scratch/making-music/creative-v3/vibe-mp4');
const FONTS_DIR = '/Users/sakhi/code/vrindopnisad-release-pack/.fonts';
const LAILA_TTF = '/Users/sakhi/Downloads/naam_sab_kuch/code/horizontal_circle_loop/assets/Laila-Bold.ttf';
const LOGO = '/Users/sakhi/code/PosterMaking/assets/vrindopnishad-white-logo.png';

const IMG_RADHA = path.join(ROOT, 'scratch/making-music/assets/flickr-premanand/photos/premanand_55734391108_5015ae.webp');
const IMG_KRISHNA = path.join(ROOT, 'scratch/making-music/assets/flickr-premanand/photos/premanand_55734230706_fb9f2d.webp');
const IMG_MAHARAJ = path.join(ROOT, 'scratch/making-music/assets/flickr-premanand/photos/premanand_55734448169_b96219.webp');
const IMG_DIYA = path.join(ROOT, 'scratch/making-music/assets/flickr-premanand/photos/premanand_55734228956_5950f8.webp');
const IMG_YUGAL = path.join(ROOT, 'scratch/making-music/assets/pinterest-deities/radha_krishna/radha_krishna_783344928984439499_e3bd2e95.webp');

const AUD_RASA = '/Users/sakhi/Downloads/Indian_Symphony_Orchestra_Suite/05_Rasa_Mandala_Finale_Santoor_Symphonic_Rhapsody.m4a';
const AUD_YAMUNA = '/Users/sakhi/Downloads/Indian_Symphony_Orchestra_Suite/01_Dawn_Over_Yamuna_Bansuri_Concerto.m4a';
const AUD_RKK = path.join(ROOT, 'public/audio/albums/radha-kripa-kataksh.mp3');

const FFT_RASA = path.join(OUT, 'fft_rasa.json');
const FFT_VU = path.join(OUT, 'fft_yamuna_vu.json');
const FFT_RKK = path.join(ROOT, 'scratch/making-music/vinyl-studio-v2/fft_rkk.json');

const W = 1920, H = 1080, FPS = 30;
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
function dustHtml(n, color) {
  let s = '';
  for (let i = 0; i < n; i++) {
    const x = (i * 193 + 47) % 100;
    const y = (i * 127 + 19) % 100;
    const sz = (1.6 + (i % 4) * 0.9).toFixed(1);
    const op = (0.12 + (i % 5) * 0.05).toFixed(3);
    s += `<span class="mote" data-sp="${(0.4 + (i % 6) * 0.14).toFixed(2)}" data-ph="${(i * 1.17).toFixed(2)}" style="left:${x}%;top:${y}%;width:${sz}px;height:${sz}px;background:${color};opacity:${op}"></span>`;
  }
  return s;
}

/* 01. GATEFOLD DIPTYCH LP — Silver Moonlight Sheen + Regal Breathing + Rising LP + Jasmine Dust */
function htmlDiptych(fc, rUrl, kUrl, logo, fft) {
  return `<!doctype html><html lang="hi"><head><meta charset="utf-8"/><style>${fc}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;overflow:hidden;background:#050810;font-family:'Laila',sans-serif;color:#F6F8FF}
.bg-l{position:absolute;left:-40px;top:-40px;width:58%;height:calc(100% + 80px);object-fit:cover;filter:blur(42px) brightness(0.36) saturate(1.15);will-change:transform,opacity}
.bg-r{position:absolute;right:-40px;top:-40px;width:58%;height:calc(100% + 80px);object-fit:cover;filter:blur(42px) brightness(0.30) saturate(1.1);mix-blend-mode:screen;opacity:0.65;will-change:transform,opacity}
.veil{position:absolute;inset:0;background:radial-gradient(ellipse 84% 88% at 50% 48%,rgba(16,38,82,0.22) 0%,rgba(10,22,48,0.46) 36%,rgba(5,9,20,0.74) 68%,rgba(4,7,16,0.92) 100%)}
.motes{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.mote{position:absolute;border-radius:50%;will-change:transform,opacity}
.moon-halo{position:absolute;left:50%;top:42%;width:1080px;height:800px;transform:translate(-50%,-50%);border-radius:50%;
  background:radial-gradient(circle,rgba(168,210,255,0.18) 0%,rgba(128,176,245,0.09) 34%,rgba(88,136,220,0.03) 64%,rgba(88,136,220,0) 100%);pointer-events:none;will-change:transform,opacity}
.top{position:absolute;top:52px;left:96px;right:96px;display:flex;align-items:center;justify-content:space-between;opacity:0.74}
.top-l{display:flex;align-items:center;gap:11px}.top-l img{height:18px}
.top-l span,.top-r{font:600 12px -apple-system,sans-serif;letter-spacing:.24em;color:#DCE8FF}
.stage{position:absolute;left:0;right:0;top:116px;height:590px;display:flex;align-items:center;justify-content:center}
.gatefold{position:relative;width:1180px;height:540px}
.lp-wrap{position:absolute;left:50%;top:10px;width:520px;height:520px;margin-left:-260px;z-index:1;transform:translate3d(0,-62px,0);will-change:transform}
.lp{position:relative;width:100%;height:100%;border-radius:50%;overflow:hidden;will-change:transform;
  background:
    conic-gradient(from 0deg,transparent 0deg,rgba(218,236,255,0.16) 24deg,rgba(255,255,255,0.20) 34deg,transparent 58deg,transparent 182deg,rgba(255,244,210,0.12) 208deg,transparent 240deg),
    repeating-radial-gradient(circle,#0F1013 0px,#0F1013 2px,#1C1E24 3px,#0F1013 4px);
  box-shadow:0 18px 46px -12px rgba(0,0,0,0.36),0 44px 124px -18px rgba(0,0,0,0.58),inset 0 0 0 1px rgba(210,230,255,0.22)}
.lp-lbl{position:absolute;left:50%;top:50%;width:168px;height:168px;transform:translate(-50%,-50%);
  border-radius:50%;border:2px solid #9EC5FF;overflow:hidden;box-shadow:0 0 0 5px #101216}
.lp-lbl img{width:100%;height:100%;object-fit:cover;object-position:50% 42%;filter:saturate(1.12)}
.lp-hole{position:absolute;left:50%;top:50%;width:16px;height:16px;transform:translate(-50%,-50%);border-radius:50%;
  background:radial-gradient(circle at 35% 35%,#FFFFFF,#9EC5FF);box-shadow:0 0 0 4px #101216}
.fold{position:absolute;top:0;width:500px;height:520px;border-radius:16px;overflow:hidden;z-index:3;background:#080B12;
  box-shadow:0 20px 48px -12px rgba(0,0,0,0.34),0 48px 132px -20px rgba(0,0,0,0.56),0 0 0 1px rgba(220,236,255,0.20);will-change:transform}
.fold.l{left:20px;transform:perspective(1600px) rotateY(9deg);transform-origin:100% 50%}
.fold.r{right:20px;transform:perspective(1600px) rotateY(-9deg);transform-origin:0% 50%}
.fold img{width:100%;height:100%;object-fit:cover;object-position:50% 34%;filter:brightness(0.98) contrast(1.05) saturate(1.08);will-change:transform}
.sheen{position:absolute;inset:0;pointer-events:none;z-index:2;
  background:linear-gradient(115deg,rgba(220,240,255,0) 14%,rgba(220,240,255,0.05) 34%,rgba(220,240,255,0.15) 50%,rgba(220,240,255,0.05) 66%,rgba(220,240,255,0) 86%);will-change:transform,opacity}
.tag{position:absolute;bottom:20px;left:22px;z-index:4;font-family:'Laila',sans-serif;font-weight:700;font-size:21px;letter-spacing:0;
  color:#F6F9FF;text-shadow:0 3px 16px rgba(0,0,0,0.48),0 10px 34px rgba(0,0,0,0.34)}
.fold.r .tag{left:auto;right:22px}
.foot{position:absolute;bottom:64px;left:0;right:0;display:flex;flex-direction:column;align-items:center}
.title{font-family:'Rozha One','Laila',serif;font-size:74px;line-height:1.08;letter-spacing:0;color:#F8FAFF}
.sub{margin-top:6px;font-family:'Laila',sans-serif;font-weight:700;font-size:24px;letter-spacing:0;color:#B9D4FF}
.ticks{margin-top:26px;display:flex;align-items:center;gap:5px;height:36px}
.tk{width:3px;height:6px;border-radius:2px;background:rgba(220,236,255,0.20)}
.bar{margin-top:18px;width:540px;display:flex;align-items:center;gap:16px}
.prog{flex:1;height:2px;background:rgba(220,236,255,0.18);position:relative;border-radius:2px}
.prog i{position:absolute;left:0;top:0;bottom:0;width:20%;background:#B9D4FF;border-radius:2px}
.tm{font:500 14px -apple-system,sans-serif;font-variant-numeric:tabular-nums;letter-spacing:.1em;color:rgba(220,236,255,0.68)}
</style></head><body>
<img class="bg-l" id="bgl" src="${rUrl}"/><img class="bg-r" id="bgr" src="${kUrl}"/><div class="veil"></div>
<div class="moon-halo" id="halo"></div>
<div class="motes">${dustHtml(22, '#DCEAFF')}</div>
<div class="top"><div class="top-l"><img src="${logo}"/><span>VRINDOPNISHAD VAANI</span></div><div class="top-r">GATEFOLD EDITION · 01</div></div>
<div class="stage"><div class="gatefold">
  <div class="lp-wrap" id="lpw"><div class="lp" id="lp"><div class="lp-lbl"><img src="${rUrl}"/></div><div class="lp-hole"></div></div></div>
  <div class="fold l" id="fl"><img id="il" src="${rUrl}"/><div class="sheen" id="sl"></div><div class="tag">श्री राधा</div></div>
  <div class="fold r" id="fr"><img id="ir" src="${kUrl}"/><div class="sheen" id="sr"></div><div class="tag">श्री श्याम</div></div>
</div></div>
<div class="foot">
  <div class="title">श्याम सखी युगल</div>
  <div class="sub">राधापिय जू शृंगार दर्शन · राग यमन</div>
  <div class="ticks" id="ticks"></div>
  <div class="bar"><div class="prog"><i id="pfill"></i></div><div class="tm" id="tm">0:16 / 1:30</div></div>
</div>
<script>
const FFT = ${JSON.stringify(fft)};
const N=56, ticks=document.getElementById('ticks'), tEls=[];
for(let i=0;i<N;i++){const s=document.createElement('span');s.className='tk';ticks.appendChild(s);tEls.push(s);}
const lp=document.getElementById('lp'), lpw=document.getElementById('lpw'), fl=document.getElementById('fl'), fr=document.getElementById('fr');
const il=document.getElementById('il'), ir=document.getElementById('ir'), sl=document.getElementById('sl'), sr=document.getElementById('sr');
const halo=document.getElementById('halo'), pfill=document.getElementById('pfill'), tm=document.getElementById('tm');
const motes=[...document.querySelectorAll('.mote')].map(el=>({el,sp:+el.dataset.sp,ph:+el.dataset.ph}));
const fmt=s=>{const k=Math.max(0,Math.floor(s));return Math.floor(k/60)+':'+String(k%60).padStart(2,'0');};
window.__setFrame=function(f){
  const i=Math.min(FFT.bands.length-1,f), b=FFT.bands[i], bass=FFT.bass[i], high=FFT.high[i], t=f/FFT.fps;
  // Calm LP spin + subtle rise on opening 1.6s (curtain-opening entrance!)
  const enter=1-Math.pow(1-Math.min(1,t/1.8),3);
  lpw.style.transform='translate3d(0,'+(-20 - 46*enter - bass*7).toFixed(1)+'px,0)';
  lp.style.transform='rotate('+(t*44).toFixed(2)+'deg)';
  // Regal mirror-breathing gatefold wings synced to bass heartbeat
  const wing=9.0 - enter*1.2 - bass*1.35 + Math.sin(t*0.65)*0.45;
  fl.style.transform='perspective(1600px) rotateY('+wing.toFixed(2)+'deg)';
  fr.style.transform='perspective(1600px) rotateY('+(-wing).toFixed(2)+'deg)';
  // Gentle Ken Burns shimmer inside the real deity photos
  const kz=1.015+0.03*Math.sin(t*0.28);
  il.style.transform='scale('+kz.toFixed(4)+')';
  ir.style.transform='scale('+(1.015+0.03*Math.cos(t*0.26)).toFixed(4)+')';
  // Moonlight satin sheen sweeping smoothly across crowns
  const sweep=(Math.sin(t*0.52)*115);
  sl.style.transform='translate3d('+sweep.toFixed(1)+'%,0,0)';
  sr.style.transform='translate3d('+(-sweep).toFixed(1)+'%,0,0)';
  sl.style.opacity=(0.35+high*0.42).toFixed(3);
  sr.style.opacity=(0.35+high*0.42).toFixed(3);
  halo.style.opacity=(0.58+bass*0.42).toFixed(3);
  halo.style.transform='translate(-50%,-50%) scale('+(1+bass*0.05).toFixed(3)+')';
  // Silver jasmine motes rising smoothly
  for(const m of motes){
    const dx=Math.sin(t*0.45*m.sp+m.ph)*26;
    const dy=(-t*20*m.sp)%220;
    m.el.style.transform='translate3d('+dx.toFixed(1)+'px,'+dy.toFixed(1)+'px,0)';
    m.el.style.opacity=(0.14+high*0.28+0.08*Math.sin(t*1.2+m.ph)).toFixed(3);
  }
  const abs=FFT.start_s+t, pct=Math.min(1,abs/89.77);
  pfill.style.width=(pct*100).toFixed(2)+'%'; tm.textContent=fmt(abs)+' / 1:30';
  const pk=Math.floor(pct*N);
  for(let k=0;k<N;k++){
    const bi=Math.min(63,Math.floor((k/N)*64));
    tEls[k].style.height=Math.round(5+b[bi]*30)+'px';
    tEls[k].style.background=k<=pk?'#B9D4FF':'rgba(220,236,255,0.20)';
  }
};
window.__setFrame(0);
</script></body></html>`;
}

/* 02. REEL-TO-REEL TAPE DECK — Radius-Ratio Spinning Reels + Stereo Ballistic VU + Diya Flicker */
function reelSvg(id) {
  const spokes = [0, 120, 240].map(a =>
    `<g transform="rotate(${a} 110 110)"><path d="M98 44 L122 44 L118 82 L102 82 Z" fill="#17110C"/></g>`
  ).join('');
  return `<svg id="reel-${id}" class="reel-svg" width="210" height="210" viewBox="0 0 220 220">
  <defs><linearGradient id="br${id}" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0%" stop-color="#FCE7B2"/><stop offset="40%" stop-color="#C99A48"/><stop offset="78%" stop-color="#76521E"/><stop offset="100%" stop-color="#E8C272"/>
  </linearGradient></defs>
  <circle cx="110" cy="110" r="102" fill="url(#br${id})" stroke="rgba(255,244,210,0.45)" stroke-width="2"/>
  <circle cx="110" cy="110" r="88" fill="#1C140E"/>
  <circle cx="110" cy="110" r="${id === 'L' ? 68 : 48}" fill="#2A1C12" stroke="#180F09" stroke-width="2"/>
  <circle cx="110" cy="110" r="34" fill="url(#br${id})"/>${spokes}
  <circle cx="110" cy="110" r="14" fill="#15100C" stroke="#F6D992" stroke-width="2"/>
</svg>`;
}
function vuSvg(label, id) {
  return `<svg width="166" height="92" viewBox="0 0 180 100">
  <rect x="2" y="2" width="176" height="96" rx="10" fill="#1E140B" stroke="rgba(244,208,130,0.34)" stroke-width="1.5"/>
  <rect id="vubg-${id}" x="10" y="10" width="160" height="80" rx="6" fill="#F2E2BC"/>
  <text x="90" y="29" text-anchor="middle" font-family="-apple-system,sans-serif" font-weight="700" font-size="11" fill="#5A4228" letter-spacing="2.4">VU · ${label}</text>
  <path d="M28 74 A66 66 0 0 1 152 74" fill="none" stroke="#2D1F12" stroke-width="2"/>
  <path d="M124 38 A66 66 0 0 1 152 74" fill="none" stroke="#B63A24" stroke-width="4.5"/>
  <g id="nd-${id}" style="transform-origin:90px 88px;transform:rotate(-34deg)"><line x1="90" y1="88" x2="90" y2="34" stroke="#1E140C" stroke-width="2.4" stroke-linecap="round"/></g>
  <circle cx="90" cy="88" r="7" fill="#2A1D12"/>
</svg>`;
}
function htmlReelDeck(fc, mUrl, dUrl, logo, fft) {
  return `<!doctype html><html lang="hi"><head><meta charset="utf-8"/><style>${fc}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;overflow:hidden;background:#090503;font-family:'Laila',sans-serif;color:#FFF5DE}
.bg{position:absolute;inset:-44px;width:calc(100% + 88px);height:calc(100% + 88px);object-fit:cover;filter:blur(32px) brightness(0.36) saturate(1.15);will-change:transform}
.atm{position:absolute;inset:0;background:radial-gradient(ellipse 84% 86% at 36% 48%,rgba(142,74,18,0.24) 0%,rgba(72,36,10,0.44) 36%,rgba(18,9,4,0.74) 68%,rgba(8,4,2,0.92) 100%)}
.aarti{position:absolute;left:28%;top:50%;width:1080px;height:880px;transform:translate(-50%,-50%);border-radius:50%;
  background:radial-gradient(circle,rgba(255,176,72,0.20) 0%,rgba(218,124,36,0.09) 34%,rgba(182,88,18,0.03) 64%,rgba(182,88,18,0) 100%);pointer-events:none;will-change:opacity,transform}
.motes{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.mote{position:absolute;border-radius:50%;will-change:transform,opacity}
.layout{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:88px;padding:0 96px}
.deck{width:680px;flex-shrink:0;border-radius:30px;padding:14px;
  background:linear-gradient(160deg,#4A2C16 0%,#2B180B 52%,#1B0E06 100%);
  box-shadow:0 22px 54px -14px rgba(0,0,0,0.38),0 54px 142px -22px rgba(0,0,0,0.58),inset 0 1px 0 rgba(255,228,176,0.24),0 0 0 1px rgba(242,200,116,0.20)}
.face{border-radius:16px;padding:28px 30px 26px;background:linear-gradient(180deg,#251D17 0%,#16110D 100%);
  border:1px solid rgba(255,226,166,0.16);position:relative;overflow:visible}
.reels{display:flex;align-items:center;justify-content:space-between;padding:4px 16px;position:relative;z-index:2}
.reel-svg{filter:drop-shadow(0 16px 34px rgba(0,0,0,0.36));will-change:transform}
.tape{position:absolute;left:140px;right:140px;top:212px;height:2.5px;background:#4A311E;z-index:1;box-shadow:0 1px 0 rgba(255,220,150,0.18)}
.mid{margin-top:20px;display:flex;align-items:center;gap:22px}
.jcard{flex:1;height:192px;border-radius:12px;overflow:hidden;border:1px solid rgba(246,214,140,0.26);position:relative;
  box-shadow:inset 0 0 32px rgba(0,0,0,0.38),0 16px 42px -10px rgba(0,0,0,0.42)}
.jcard img{width:100%;height:100%;object-fit:cover;object-position:56% 30%;will-change:transform}
.jglow{position:absolute;inset:0;pointer-events:none;background:radial-gradient(circle at 24% 64%,rgba(255,196,86,0.24) 0%,rgba(255,176,64,0.09) 38%,rgba(255,176,64,0) 76%);mix-blend-mode:screen;will-change:opacity}
.vus{display:flex;flex-direction:column;gap:12px}
.caps{margin-top:16px;display:flex;justify-content:space-between;font:600 11px -apple-system,sans-serif;letter-spacing:.22em;color:rgba(246,214,140,0.58)}
.meta{flex:1;max-width:640px}
.brand{display:flex;align-items:center;gap:10px;opacity:0.74;margin-bottom:26px}
.brand img{height:18px}.brand span{font:600 12px -apple-system,sans-serif;letter-spacing:.24em;color:#FFEAC0}
.title{font-family:'Rozha One','Laila',serif;font-size:90px;line-height:1.08;letter-spacing:0;color:#FFF7E4}
.sub{margin-top:12px;font-family:'Laila',sans-serif;font-weight:700;font-size:30px;letter-spacing:0;color:#F3C668}
.desc{margin-top:26px;padding-top:20px;border-top:1px solid rgba(255,232,182,0.14);
  font-family:'Laila',sans-serif;font-weight:700;font-size:21px;line-height:1.6;letter-spacing:0;color:rgba(255,244,218,0.72)}
.prog-row{margin-top:34px;display:flex;align-items:center;gap:18px}
.prog{flex:1;height:2px;background:rgba(255,232,182,0.2);position:relative;border-radius:2px}
.prog i{position:absolute;left:0;top:0;bottom:0;width:15%;background:#F3C668;border-radius:2px}
.tm{font:500 15px -apple-system,sans-serif;font-variant-numeric:tabular-nums;letter-spacing:.1em;color:rgba(255,244,218,0.7)}
</style></head><body>
<img class="bg" id="bg" src="${dUrl}"/><div class="atm"></div><div class="aarti" id="aarti"></div>
<div class="motes">${dustHtml(18, '#FFD282')}</div>
<div class="layout">
  <div class="deck"><div class="face">
    <div class="tape"></div>
    <div class="reels">${reelSvg('L')}${reelSvg('R')}</div>
    <div class="mid">
      <div class="jcard"><img id="jimg" src="${mUrl}"/><div class="jglow" id="jglow"></div></div>
      <div class="vus">${vuSvg('L', 'L')}${vuSvg('R', 'R')}</div>
    </div>
    <div class="caps"><span>VRINDAVAN TAPE ARCHIVE</span><span>7½ IPS · MASTER</span></div>
  </div></div>
  <div class="meta">
    <div class="brand"><img src="${logo}"/><span>VRINDOPNISHAD VAANI</span></div>
    <div class="title">मंगला दर्शन</div>
    <div class="sub">प्रातः स्मरण · राधा केलि कुंज</div>
    <div class="desc">पूज्य श्री हित प्रेमानन्द गोविन्द शरण जी महाराज · शान्त भोर साधना के लिए एनालॉग टेप संस्करण</div>
    <div class="prog-row"><div class="prog"><i id="pfill"></i></div><div class="tm" id="tm">0:14 / 1:30</div></div>
  </div>
</div>
<script>
const FFT = ${JSON.stringify(fft)};
const rL=document.getElementById('reel-L'), rR=document.getElementById('reel-R');
const nL=document.getElementById('nd-L'), nR=document.getElementById('nd-R');
const jimg=document.getElementById('jimg'), jglow=document.getElementById('jglow'), aarti=document.getElementById('aarti');
const bg=document.getElementById('bg'), pfill=document.getElementById('pfill'), tm=document.getElementById('tm');
const motes=[...document.querySelectorAll('.mote')].map(el=>({el,sp:+el.dataset.sp,ph:+el.dataset.ph}));
const fmt=s=>{const k=Math.max(0,Math.floor(s));return Math.floor(k/60)+':'+String(k%60).padStart(2,'0');};
window.__setFrame=function(f){
  const i=Math.min(FFT.vuL.length-1,f), t=f/FFT.fps;
  const vL=FFT.vuL[i], vR=FFT.vuR[i], bass=FFT.bass[i], mid=FFT.mid[i];
  // Physically accurate inverse tape-pack radius ratio (L=r68 slower, R=r48 faster!)
  rL.style.transform='rotate('+(-t*38.0).toFixed(2)+'deg)';
  rR.style.transform='rotate('+(-t*38.0*(68/48)).toFixed(2)+'deg)';
  // Ballistic stereo VU needles (-38deg rest -> +28deg peak)
  const dL=-38 + vL*64 + Math.sin(t*13)*0.6;
  const dR=-38 + vR*64 + Math.cos(t*11.7)*0.6;
  nL.style.transform='rotate('+Math.min(30,dL).toFixed(2)+'deg)';
  nR.style.transform='rotate('+Math.min(30,dR).toFixed(2)+'deg)';
  // Organic candlelit aarti warmth (never harsh strobe!)
  const flk=0.5+0.25*Math.sin(t*2.9)+0.15*Math.sin(t*6.3)+mid*0.35;
  aarti.style.opacity=(0.45+flk*0.38).toFixed(3);
  jglow.style.opacity=(0.24+flk*0.34).toFixed(3);
  // Subtle slow drift inside recessed Mangla Darshan frame
  jimg.style.transform='scale('+(1.03+0.035*Math.sin(t*0.24)).toFixed(4)+') translate3d('+(-t*0.65).toFixed(1)+'px,0,0)';
  bg.style.transform='scale('+(1.08+bass*0.025).toFixed(4)+')';
  for(const m of motes){
    m.el.style.transform='translate3d('+(Math.sin(t*0.52*m.sp+m.ph)*24).toFixed(1)+'px,'+((-t*22*m.sp)%190).toFixed(1)+'px,0)';
  }
  const abs=FFT.start_s+t, pct=Math.min(1,abs/89.62);
  pfill.style.width=(pct*100).toFixed(2)+'%'; tm.textContent=fmt(abs)+' / 1:30';
};
window.__setFrame(0);
</script></body></html>`;
}

/* 03. ARCHIVAL MUSEUM FOLIO PRINT — Golden-Hour Water Drift + Warm Incense + Live Laila Lyrics */
function htmlFolio(fc, yUrl, logo, fft) {
  const lines = [
    { t: 13.4, text: 'मुनीन्द्रवृन्दवन्दिते' },
    { t: 19.2, text: 'त्रिलोकशोकहारिणि' },
    { t: 24.9, text: 'प्रसन्नवक्त्रपङ्कजे' },
    { t: 30.6, text: 'निकुञ्जभूविलासिनि' },
  ];
  return `<!doctype html><html lang="hi"><head><meta charset="utf-8"/><style>${fc}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;overflow:hidden;background:#0C0907;font-family:'Laila',sans-serif;color:#FFF6E6}
.bg{position:absolute;inset:-48px;width:calc(100% + 96px);height:calc(100% + 96px);object-fit:cover;filter:blur(36px) brightness(0.32) saturate(0.92)}
.atm{position:absolute;inset:0;background:radial-gradient(ellipse 84% 88% at 32% 52%,rgba(164,122,74,0.19) 0%,rgba(86,62,38,0.44) 36%,rgba(22,16,10,0.76) 68%,rgba(9,6,4,0.92) 100%)}
.sunwash{position:absolute;left:28%;top:46%;width:1080px;height:960px;transform:translate(-50%,-50%);border-radius:50%;
  background:radial-gradient(circle,rgba(255,214,138,0.18) 0%,rgba(235,186,106,0.08) 36%,rgba(205,152,78,0.025) 66%,rgba(205,152,78,0) 100%);pointer-events:none;will-change:opacity,transform}
.motes{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.mote{position:absolute;border-radius:50%;will-change:transform,opacity}
.brand{position:absolute;top:56px;left:108px;display:flex;align-items:center;gap:11px;opacity:0.72}
.brand img{height:18px}.brand span{font:600 12px -apple-system,sans-serif;letter-spacing:.24em;color:#F8EBD4}
.wrap{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:112px;padding:0 120px}
.folio{width:540px;flex-shrink:0;background:#F4ECDC;padding:24px 24px 64px;border-radius:4px;will-change:transform;
  transform:rotate(-2.2deg);box-shadow:0 24px 60px -16px rgba(0,0,0,0.34),0 56px 146px -24px rgba(0,0,0,0.54),inset 0 0 0 1px rgba(120,96,62,0.20);position:relative}
.folio .imgwrap{width:100%;aspect-ratio:4/5;overflow:hidden;background:#1A140E;position:relative}
.folio img{width:100%;height:100%;object-fit:cover;object-position:50% 24%;transform:scale(1.18);transform-origin:50% 20%;will-change:transform;filter:contrast(1.03) saturate(1.06)}
.shimmer{position:absolute;inset:0;pointer-events:none;background:linear-gradient(125deg,rgba(255,236,184,0) 12%,rgba(255,236,184,0.06) 34%,rgba(255,236,184,0.19) 50%,rgba(255,236,184,0.06) 66%,rgba(255,236,184,0) 88%);will-change:transform,opacity}
.folio .cap{position:absolute;left:24px;right:24px;bottom:20px;display:flex;align-items:center;justify-content:space-between;
  font-family:'Laila',sans-serif;font-weight:700;font-size:16px;letter-spacing:0;color:#5D4A34}
.folio .cap .no{font:600 11px -apple-system,sans-serif;letter-spacing:.2em;color:#8E7558}
.poem{flex:1;max-width:760px;position:relative}
.eyebrow{font-family:'Rozha One','Laila',serif;font-weight:400;font-size:32px;letter-spacing:0;color:#E8C478;margin-bottom:28px}
.lstage{position:relative;height:280px;overflow:hidden}
.ly{position:absolute;left:0;right:0;top:50%;font-family:'Laila',sans-serif;font-weight:700;font-size:56px;line-height:1.25;letter-spacing:0;
  color:#FFF8EA;white-space:nowrap;will-change:transform,opacity;transform-origin:0% 50%}
.scrubber{margin-top:34px;display:flex;align-items:center;gap:20px;max-width:560px}
.line{flex:1;height:1.5px;background:rgba(255,238,202,0.22);position:relative}
.line i{position:absolute;left:0;top:0;bottom:0;width:8%;background:#E8C478}
.line b{position:absolute;left:8%;top:50%;width:10px;height:10px;border-radius:50%;background:#E8C478;transform:translate(-50%,-50%)}
.tm{font:500 14px -apple-system,sans-serif;font-variant-numeric:tabular-nums;letter-spacing:.1em;color:rgba(255,238,202,0.68)}
</style></head><body>
<img class="bg" src="${yUrl}"/><div class="atm"></div><div class="sunwash" id="sun"></div>
<div class="motes">${dustHtml(20, '#F7DC9E')}</div>
<div class="brand"><img src="${logo}"/><span>VRINDOPNISHAD VAANI</span></div>
<div class="wrap">
  <div class="folio" id="folio">
    <div class="imgwrap"><img id="yimg" src="${yUrl}"/><div class="shimmer" id="shim"></div></div>
    <div class="cap"><span>यमुना सायंकाल · युगल छवि</span><span class="no">FOLIO · 03</span></div>
  </div>
  <div class="poem">
    <div class="eyebrow">श्री राधा कृपा कटाक्ष</div>
    <div class="lstage" id="lstage"></div>
    <div class="scrubber"><div class="line"><i id="pfill"></i><b id="knob"></b></div><div class="tm" id="tm">0:13 / 2:55</div></div>
  </div>
</div>
<script>
const FFT = ${JSON.stringify(fft)};
const LINES = ${JSON.stringify(lines)};
const lstage=document.getElementById('lstage');
const lEls=LINES.map(l=>{const d=document.createElement('div');d.className='ly';d.textContent=l.text;lstage.appendChild(d);return d;});
const folio=document.getElementById('folio'), yimg=document.getElementById('yimg'), shim=document.getElementById('shim');
const sun=document.getElementById('sun'), pfill=document.getElementById('pfill'), knob=document.getElementById('knob'), tm=document.getElementById('tm');
const motes=[...document.querySelectorAll('.mote')].map(el=>({el,sp:+el.dataset.sp,ph:+el.dataset.ph}));
const fmt=s=>{const k=Math.max(0,Math.floor(s));return Math.floor(k/60)+':'+String(k%60).padStart(2,'0');};
const ss=x=>{const c=Math.max(0,Math.min(1,x));return c*c*(3-2*c);};
window.__setFrame=function(f){
  const i=Math.min(FFT.mid.length-1,f), mid=FFT.mid[i], high=FFT.high[i], t=f/FFT.fps, abs=FFT.start_s+t;
  // Serene museum print levitation breath
  folio.style.transform='translate3d(0,'+(Math.sin(t*0.58)*4.5).toFixed(2)+'px,0) rotate('+(-2.2+Math.sin(t*0.42)*0.32).toFixed(3)+'deg)';
  // Ultra-slow golden-hour Yamuna river drift inside matte print (always stays watermark-free >=1.18!)
  yimg.style.transform='scale('+(1.18+0.04*(t/23)).toFixed(4)+') translate3d('+(Math.sin(t*0.2)*6).toFixed(1)+'px,'+(Math.cos(t*0.18)*3).toFixed(1)+'px,0)';
  // Gentle water-sunlight sweep across the Yamuna surface
  shim.style.transform='translate3d('+(Math.sin(t*0.44)*100).toFixed(1)+'%,0,0)';
  shim.style.opacity=(0.30+high*0.42).toFixed(3);
  sun.style.opacity=(0.55+mid*0.40).toFixed(3);
  for(const m of motes){
    m.el.style.transform='translate3d('+(Math.sin(t*0.36*m.sp+m.ph)*22).toFixed(1)+'px,'+((-t*14*m.sp)%180).toFixed(1)+'px,0)';
  }
  // Smooth Apple-Music-style Devanagari verse glide
  let pos=0;
  for(let k=1;k<LINES.length;k++) pos+=ss((abs-(LINES[k].t-0.36))/0.72);
  for(let k=0;k<LINES.length;k++){
    const d=k-pos, ad=Math.abs(d);
    const y=d*86;
    const sc=1.0 - Math.min(0.28, ad*0.22);
    const op=d<0 ? Math.max(0, 1 - ad*0.84) : Math.max(0, 1 - ad*0.62);
    lEls[k].style.transform='translate3d(0,calc(-50% + '+y.toFixed(1)+'px),0) scale('+sc.toFixed(3)+')';
    lEls[k].style.opacity=op.toFixed(3);
    lEls[k].style.color=ad<0.35?'#FFF8EA':'rgba(244,228,196,0.74)';
  }
  const pct=Math.min(1,abs/175.21);
  pfill.style.width=(pct*100).toFixed(2)+'%';
  knob.style.left=(pct*100).toFixed(2)+'%';
  tm.textContent=fmt(abs)+' / 2:55';
};
window.__setFrame(0);
</script></body></html>`;
}

async function encode(page, audio, startS, durS, outMp4) {
  const totalF = Math.round(durS * FPS);
  const ff = spawn('ffmpeg', [
    '-y', '-hide_banner', '-loglevel', 'warning',
    '-f', 'image2pipe', '-framerate', String(FPS), '-vcodec', 'mjpeg', '-i', 'pipe:0',
    '-ss', String(startS), '-t', String(durS), '-i', audio,
    '-map', '0:v:0', '-map', '1:a:0',
    '-vf', 'scale=in_range=full:out_range=tv,format=yuv420p,noise=alls=2:allf=t',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-profile:v', 'high', '-level', '4.1',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-af', `treble=g=-2.5:f=6500,loudnorm=I=-14.5:TP=-1.5:LRA=9,alimiter=limit=0.84:level=false,afade=t=in:st=0:d=0.45,afade=t=out:st=${durS - 0.9}:d=0.9`,
    '-ar', '48000', '-ac', '2', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart',
    outMp4,
  ], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((res, rej) => ff.on('close', c => c === 0 ? res() : rej(new Error(`ffmpeg ${c}`))));
  const t0 = Date.now();
  for (let f = 0; f < totalF; f++) {
    await page.evaluate(fi => window.__setFrame(fi), f);
    const buf = await page.screenshot({ type: 'jpeg', quality: 92 });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if ((f + 1) % 160 === 0 || f === totalF - 1) console.log(`[MP4] ${path.basename(outMp4)} ${f + 1}/${totalF} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  }
  ff.stdin.end();
  await done;
  console.log(`[DONE] ${path.basename(outMp4)} (${(fs.statSync(outMp4).size / (1024 * 1024)).toFixed(2)} MB)`);
}

async function main() {
  const fc = loadFontCss(), logo = du(LOGO);
  const fRasa = JSON.parse(fs.readFileSync(FFT_RASA, 'utf8'));
  const fVu = JSON.parse(fs.readFileSync(FFT_VU, 'utf8'));
  const fRkk = JSON.parse(fs.readFileSync(FFT_RKK, 'utf8'));
  const jobs = [
    { name: 'v3_1_gatefold_shyam_sakhi_16s.mp4', html: htmlDiptych(fc, du(IMG_RADHA), du(IMG_KRISHNA), logo, fRasa), audio: AUD_RASA, start: 16.0, dur: 16.0, snap: 9.0 },
    { name: 'v3_2_reel_mangla_darshan_16s.mp4', html: htmlReelDeck(fc, du(IMG_MAHARAJ), du(IMG_DIYA), logo, fVu), audio: AUD_YAMUNA, start: 14.0, dur: 16.0, snap: 8.0 },
    { name: 'v3_3_folio_rkk_lyrics_23s.mp4', html: htmlFolio(fc, du(IMG_YUGAL), logo, fRkk), audio: AUD_RKK, start: 13.0, dur: 23.0, snap: 12.0 },
  ];
  const req = createRequire(import.meta.url);
  const pw = req(path.join(ROOT, 'node_modules/playwright'));
  const br = await pw.chromium.launch({ args: ['--no-sandbox'] });
  try {
    for (const j of jobs) {
      const ctx = await br.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
      const p = await ctx.newPage();
      await p.setContent(j.html, { waitUntil: 'load' });
      const loaded = await p.evaluate(async () => {
        await document.fonts.ready;
        return [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family);
      });
      if (!loaded.includes('Rozha One') || !loaded.includes('Laila')) throw new Error(`Missing font ${j.name}: ${loaded}`);
      const mp4 = path.join(OUT, j.name);
      await encode(p, j.audio, j.start, j.dur, mp4);
      // Extract 1 mid-motion audit frame
      const apng = path.join(OUT, `${j.name}.png`), awebp = path.join(OUT, `${j.name.replace('.mp4', '_mid.webp')}`);
      execFileSync('ffmpeg', ['-y', '-v', 'error', '-ss', String(j.snap), '-i', mp4, '-frames:v', '1', apng]);
      execFileSync('cwebp', ['-quiet', '-q', '84', apng, '-o', awebp]);
      fs.unlinkSync(apng);
      await ctx.close();
    }
  } finally {
    await br.close();
  }
}
main().catch(e => { console.error(e); process.exit(1); });
