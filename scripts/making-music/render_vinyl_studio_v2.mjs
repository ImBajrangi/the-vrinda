#!/usr/bin/env node
/**
 * Vrindopnisad Vaani — Vinyl / CD Listening-Room Studio v2
 * Three creative, audience-engaging, ZERO-AI-slop flagship editions:
 *   A. Turntable Sanctuary (Vinyl + Brushed-Brass Tonearm + Dust Motes + Phase Rail + Up Next)
 *   B. Iridescent Linen CD Digipak (Collector's Compact Disc + Prismatic Foil + Mini Tracklist)
 *   C. Live-Lyrics Vocal Vinyl Split (Rotating LP + Apple-Music-style Live Devanagari Lyrics)
 * Plus D. Prem Mandir Turntable Check (verifies tourist-free top-biased crop).
 *
 * Strict Standards:
 *   - Real local Laila-Bold.ttf + Rozha One embedded & font-gate asserted
 *   - letter-spacing: 0 on ALL Devanagari
 *   - Zero neon/AI-slop, zero eyebrow pills, zero duplicate watermarks
 *   - Real Hann-windowed 64-band FFT audio reactivity
 *   - TV-range yuv420p, BT.709, 48 kHz AAC 160k, linear alimiter=limit=0.84:level=false
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = '/Users/sakhi/code/vrindopnisad';
const BG_ROOT = path.join(ROOT, 'scratch/making-music/assets/backgrounds');
const OUT_DIR = path.join(ROOT, 'scratch/making-music/vinyl-studio-v2');
const FFT_YAMUNA = path.join(ROOT, 'scratch/making-music/visualizer-gallery/fft_data.json');
const FFT_RKK = path.join(OUT_DIR, 'fft_rkk.json');
const FONTS_DIR = '/Users/sakhi/code/vrindopnisad-release-pack/.fonts';
const LAILA_TTF = '/Users/sakhi/Downloads/naam_sab_kuch/code/horizontal_circle_loop/assets/Laila-Bold.ttf';
const LOGO_PATH = '/Users/sakhi/code/PosterMaking/assets/vrindopnishad-white-logo.png';
const AUDIO_YAMUNA = '/Users/sakhi/Downloads/Indian_Symphony_Orchestra_Suite/01_Dawn_Over_Yamuna_Bansuri_Concerto.m4a';
const AUDIO_RKK = path.join(ROOT, 'public/audio/albums/radha-kripa-kataksh.mp3');

const W = 1920, H = 1080, FPS = 30;
fs.mkdirSync(OUT_DIR, { recursive: true });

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

function dataUrl(fp) {
  const ext = path.extname(fp).toLowerCase();
  return `data:${ext === 'webp' ? 'image/webp' : 'image/png'};base64,${fs.readFileSync(fp).toString('base64')}`;
}

function fmt(sec) {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/* Precision SVG Brushed-Brass Turntable Tonearm (pivots around gimbal center 74,48) */
function tonearmSvg(idSuffix, accent) {
  return `<svg class="tonearm" id="arm-${idSuffix}" viewBox="0 0 120 340" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="brass-${idSuffix}" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#8A6932"/>
      <stop offset="32%" stop-color="#F2D794"/>
      <stop offset="56%" stop-color="#CFA252"/>
      <stop offset="86%" stop-color="#765624"/>
      <stop offset="100%" stop-color="#D9B467"/>
    </linearGradient>
    <radialGradient id="gimbal-${idSuffix}" cx="38%" cy="34%" r="64%">
      <stop offset="0%" stop-color="#FFF0C9"/>
      <stop offset="48%" stop-color="#B98E45"/>
      <stop offset="100%" stop-color="#2D2212"/>
    </radialGradient>
    <filter id="ashadow-${idSuffix}" x="-80%" y="-60%" width="260%" height="220%">
      <feDropShadow dx="4" dy="10" stdDeviation="11" flood-color="#000" flood-opacity="0.34"/>
    </filter>
  </defs>
  <g filter="url(#ashadow-${idSuffix})">
    <!-- Counterweight -->
    <rect x="64" y="6" width="22" height="24" rx="5" fill="url(#brass-${idSuffix})" stroke="rgba(255,244,210,0.35)" stroke-width="0.8"/>
    <rect x="67" y="10" width="16" height="4" rx="1.5" fill="rgba(20,14,6,0.45)"/>
    <!-- Precision S-curve tube -->
    <path d="M75 30 L75 112 C75 154, 96 176, 86 218 C78 248, 56 266, 44 288" stroke="url(#brass-${idSuffix})" stroke-width="6.5" stroke-linecap="round"/>
    <!-- Highlight ridge -->
    <path d="M73.5 34 L73.5 112 C73.5 154, 94 176, 84 218 C76 248, 54 266, 42.5 288" stroke="rgba(255,250,232,0.52)" stroke-width="1.3" stroke-linecap="round"/>
    <!-- Headshell + cartridge -->
    <g transform="translate(39 286) rotate(28)">
      <rect x="-8" y="-3" width="16" height="32" rx="3.5" fill="#1D1813" stroke="url(#brass-${idSuffix})" stroke-width="1.6"/>
      <rect x="-3" y="4" width="6" height="16" rx="1.5" fill="#2F271F"/>
      <path d="M8 6 L16 2" stroke="url(#brass-${idSuffix})" stroke-width="1.6" stroke-linecap="round"/>
      <!-- Warm ruby stylus indicator -->
      <circle cx="0" cy="25" r="2.2" fill="${accent}" opacity="0.95"/>
    </g>
    <!-- Gimbal base housing -->
    <circle cx="75" cy="52" r="24" fill="#15110E" stroke="rgba(255,236,190,0.22)" stroke-width="1.2"/>
    <circle cx="75" cy="52" r="16" fill="url(#gimbal-${idSuffix})"/>
    <circle cx="75" cy="52" r="6" fill="#20180F" stroke="rgba(255,245,214,0.45)" stroke-width="1"/>
  </g>
</svg>`;
}

/* Soft floating dust/incense motes (deterministic seeded) */
function dustMotesHtml(count, color) {
  let html = '';
  for (let i = 0; i < count; i++) {
    const x = ((i * 197 + 61) % 100);
    const y = ((i * 131 + 29) % 100);
    const sz = (1.6 + (i % 4) * 0.9).toFixed(1);
    const op = (0.09 + (i % 5) * 0.045).toFixed(3);
    html += `<span class="mote" data-bx="${x}" data-by="${y}" data-sp="${(0.45 + (i % 6) * 0.14).toFixed(2)}" data-ph="${(i * 1.13).toFixed(2)}" style="left:${x}%;top:${y}%;width:${sz}px;height:${sz}px;background:${color};opacity:${op}"></span>`;
  }
  return html;
}

/* EDITION A & D: Turntable Sanctuary (Vinyl + Brass Tonearm + Motes + Phase Guide + Up Next) */
function buildTurntableHtml(ed, fontCss, bgUrl, logoUrl, fft) {
  const totalDur = ed.totalDur || 89.62;
  const phasesHtml = ed.phases.map((p, idx) => `<div class="ph" id="ph-${idx}"><span class="pdot"></span><span>${p.label}</span></div>`).join('');
  return `<!doctype html><html lang="hi"><head><meta charset="utf-8"/><style>${fontCss}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;overflow:hidden;background:#06060A;font-family:'Laila',sans-serif}
.bg{position:absolute;inset:-46px;width:calc(100% + 92px);height:calc(100% + 92px);
  object-fit:cover;object-position:${ed.bgPos};filter:blur(28px) brightness(0.44) saturate(0.96);transform:scale(1.07)}
.atm{position:absolute;inset:0;background:radial-gradient(ellipse 84% 86% at 36% 50%,${ed.tint} 0%,rgba(8,10,16,0.56) 44%,rgba(4,6,12,0.78) 72%,${ed.darkEdge} 100%)}
.motes{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.mote{position:absolute;border-radius:50%;filter:blur(0.5px);will-change:transform,opacity}
.lightbeam{position:absolute;inset:0;pointer-events:none;
  background:radial-gradient(ellipse 56% 86% at 28% 12%,rgba(255,238,196,0.06) 0%,rgba(255,238,196,0.022) 48%,rgba(255,238,196,0) 84%)}
.deck{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:92px;padding:0 96px}
.media{position:relative;width:820px;height:520px;flex-shrink:0}
/* Matte collector's sleeve (R=16px outer) */
.sleeve{position:absolute;left:0;top:32px;width:456px;height:456px;border-radius:16px;overflow:hidden;z-index:3;background:#0B0A0C;
  box-shadow:0 20px 52px -12px rgba(0,0,0,0.34),0 48px 134px -20px rgba(0,0,0,0.54),0 0 0 1px rgba(255,244,218,0.16),inset -14px 0 34px rgba(0,0,0,0.30)}
.sleeve img{width:100%;height:100%;object-fit:cover;object-position:${ed.sleevePos};
  transform:scale(${ed.sleeveScale || 1.0});transform-origin:${ed.sleeveOrigin || '50% 14%'};
  filter:brightness(0.97) contrast(1.05) saturate(1.07)}
.sleeve::before{content:'';position:absolute;inset:0;z-index:2;border-radius:16px;pointer-events:none;
  background:linear-gradient(132deg,rgba(255,255,255,0.13) 0%,transparent 36%,rgba(0,0,0,0.22) 100%)}
.sleeve::after{content:'';position:absolute;left:16px;top:0;bottom:0;width:1px;z-index:2;
  background:linear-gradient(180deg,transparent,rgba(255,244,210,0.16) 20%,rgba(255,244,210,0.16) 80%,transparent)}
/* Far-exposed spinning LP: center label sits 100% clear outside right sleeve edge! */
.disc-wrap{position:absolute;left:328px;top:44px;width:432px;height:432px;z-index:2}
.breath{position:absolute;inset:-14px;border-radius:50%;border:1px solid ${ed.accent};opacity:0.24;will-change:transform,opacity}
.platter-glow{position:absolute;inset:-46px;border-radius:50%;background:radial-gradient(circle,${ed.halo} 0%,rgba(255,236,190,0.04) 48%,rgba(255,236,190,0) 78%);opacity:0.45}
.vinyl{position:relative;width:100%;height:100%;border-radius:50%;overflow:hidden;will-change:transform;
  background:
    conic-gradient(from 0deg,transparent 0deg,rgba(255,246,220,0.09) 24deg,rgba(255,246,220,0.14) 36deg,rgba(255,246,220,0.08) 48deg,transparent 74deg,transparent 180deg,rgba(255,246,220,0.08) 204deg,rgba(255,246,220,0.11) 216deg,rgba(255,246,220,0.06) 228deg,transparent 254deg,transparent 360deg),
    repeating-radial-gradient(circle,#110F0D 0px,#110F0D 2px,#1D1915 3.0px,#110F0D 4.1px);
  box-shadow:0 18px 46px -12px rgba(0,0,0,0.34),0 42px 118px -18px rgba(0,0,0,0.54),inset 0 0 0 1px rgba(255,236,196,0.16)}
.ring-a{position:absolute;inset:24px;border-radius:50%;border:1px solid rgba(255,236,196,0.08)}
.ring-b{position:absolute;inset:76px;border-radius:50%;border:1px solid rgba(255,236,196,0.06)}
.ring-c{position:absolute;inset:126px;border-radius:50%;border:1px solid rgba(255,236,196,0.07)}
.label{position:absolute;left:50%;top:50%;width:154px;height:154px;transform:translate(-50%,-50%);
  border-radius:50%;overflow:hidden;border:2px solid ${ed.accent};box-shadow:0 0 0 4px #14110E,0 0 22px rgba(0,0,0,0.72)}
.label img{width:100%;height:100%;object-fit:cover;object-position:${ed.labelPos};transform:scale(${ed.labelScale || 1.12})}
.spindle{position:absolute;left:50%;top:50%;width:15px;height:15px;border-radius:50%;transform:translate(-50%,-50%);
  background:radial-gradient(circle at 34% 34%,#FFF7E0,#B2883F);box-shadow:0 0 0 3px #181410}
/* Brushed-brass tonearm resting on outer->inner black vinyl grooves (never touching label!) */
.tonearm{position:absolute;left:667px;top:10px;width:120px;height:340px;z-index:4;
  transform-origin:75px 52px;transform:rotate(-4deg);will-change:transform}
/* Right editorial column */
.meta{flex:1;max-width:720px;color:#FFF6E2;position:relative}
.brand{display:flex;align-items:center;gap:12px;opacity:0.72;margin-bottom:26px}
.brand img{height:20px}
.brand span{font:600 13px -apple-system,sans-serif;letter-spacing:.22em;color:#FFF4DC}
.brand .cat{margin-left:auto;font:500 12px -apple-system,sans-serif;letter-spacing:.18em;color:rgba(255,244,218,0.48)}
.title{font-family:'Rozha One','Laila',serif;font-weight:400;font-size:94px;line-height:1.08;letter-spacing:0;color:#FFF8E6}
.sub{margin-top:12px;font-family:'Laila',sans-serif;font-weight:700;font-size:30px;line-height:1.3;letter-spacing:0;color:${ed.accent}}
/* Quiet musical-phase guide */
.phases{margin-top:34px;display:flex;align-items:center;gap:28px;border-top:1px solid rgba(255,244,218,0.12);padding-top:20px}
.ph{display:flex;align-items:center;gap:9px;font-family:'Laila',sans-serif;font-weight:700;font-size:18px;letter-spacing:0;
  color:rgba(255,244,218,0.34);transition:none}
.ph .pdot{width:6px;height:6px;border-radius:50%;background:rgba(255,244,218,0.24)}
.ph.on{color:#FFF5DE}
.ph.on .pdot{background:${ed.accent};box-shadow:0 0 10px ${ed.accent}}
.ticks{margin-top:34px;display:flex;align-items:center;gap:5px;height:40px}
.tk{width:3px;height:6px;border-radius:2px;background:rgba(255,244,218,0.22);will-change:height,background}
.prog-row{margin-top:20px;display:flex;align-items:center;gap:18px}
.prog{flex:1;max-width:520px;height:2px;background:rgba(255,244,218,0.18);position:relative;border-radius:2px}
.prog i{position:absolute;left:0;top:0;bottom:0;width:30%;background:${ed.accent};border-radius:2px}
.tm{font:500 15px -apple-system,sans-serif;font-variant-numeric:tabular-nums;letter-spacing:.08em;color:rgba(255,244,218,0.68);white-space:nowrap}
/* Up Next whisper teaser (eases in smoothly in final 5.5s!) */
.upnext{margin-top:28px;display:flex;align-items:center;gap:14px;opacity:0;transform:translateY(10px);
  font-family:'Laila',sans-serif;font-weight:700;font-size:19px;letter-spacing:0;color:rgba(255,244,218,0.72)}
.upnext .k{font:600 12px -apple-system,sans-serif;letter-spacing:.2em;color:${ed.accent};text-transform:uppercase}
.upnext .sep{width:28px;height:1px;background:rgba(255,244,218,0.28)}
</style></head><body>
<img class="bg" src="${bgUrl}"/><div class="atm"></div><div class="lightbeam"></div>
<div class="motes" id="motes">${dustMotesHtml(20, ed.accent)}</div>
<div class="deck">
  <div class="media">
    <div class="disc-wrap">
      <div class="platter-glow" id="pglow"></div>
      <div class="breath" id="breath"></div>
      <div class="vinyl" id="vinyl">
        <div class="ring-a"></div><div class="ring-b"></div><div class="ring-c"></div>
        <div class="label"><img src="${bgUrl}"/></div>
        <div class="spindle"></div>
      </div>
    </div>
    <div class="sleeve"><img src="${bgUrl}"/></div>
    ${tonearmSvg(ed.id, ed.accent)}
  </div>
  <div class="meta">
    <div class="brand"><img src="${logoUrl}"/><span>VRINDOPNISHAD VAANI</span><span class="cat">${ed.catalog}</span></div>
    <div class="title">${ed.title}</div>
    <div class="sub">${ed.sub}</div>
    <div class="phases">${phasesHtml}</div>
    <div class="ticks" id="ticks"></div>
    <div class="prog-row">
      <div class="prog"><i id="pfill"></i></div>
      <div class="tm" id="tm">0:14 / ${ed.totalLabel}</div>
    </div>
    <div class="upnext" id="upnext"><span class="k">आगे सुनें</span><span class="sep"></span><span>${ed.upNext}</span></div>
  </div>
</div>
<script>
const FFT = ${JSON.stringify({ bands: fft.bands, bass: fft.bass, start_s: fft.start_s, fps: fft.fps })};
const ACCENT = "${ed.accent}";
const TOTAL_DUR = ${totalDur};
const PHASES = ${JSON.stringify(ed.phases)};
const TEASER_AT = ${ed.teaserAt ?? 15.0};
const N_TICKS = 64;
const ticksEl = document.getElementById('ticks'), tEls = [];
for (let i = 0; i < N_TICKS; i++) { const s = document.createElement('span'); s.className = 'tk'; ticksEl.appendChild(s); tEls.push(s); }
const vinyl = document.getElementById('vinyl');
const breath = document.getElementById('breath');
const pglow = document.getElementById('pglow');
const arm = document.getElementById('arm-${ed.id}');
const pfill = document.getElementById('pfill');
const tm = document.getElementById('tm');
const upnext = document.getElementById('upnext');
const phEls = PHASES.map((_, i) => document.getElementById('ph-' + i));
const motes = [...document.querySelectorAll('.mote')].map(el => ({
  el, sp: parseFloat(el.dataset.sp), ph: parseFloat(el.dataset.ph)
}));
function fmt(sec){ const s=Math.max(0,Math.floor(sec)); return Math.floor(s/60)+':'+String(s%60).padStart(2,'0'); }
window.__setFrame = function(fIdx) {
  const i = fIdx % FFT.bands.length;
  const b = FFT.bands[i], bass = FFT.bass[i];
  const t = fIdx / FFT.fps;
  // Smooth continuous LP spin + subtle bass resonance halo
  vinyl.style.transform = 'rotate(' + (t * 46).toFixed(2) + 'deg)';
  breath.style.transform = 'scale(' + (1 + bass * 0.036).toFixed(4) + ')';
  breath.style.opacity = (0.14 + bass * 0.34).toFixed(3);
  pglow.style.opacity = (0.30 + bass * 0.28).toFixed(3);
  // Real tonearm tracking inward across black vinyl grooves (-4deg -> +11deg, clear of label!)
  const absSec = FFT.start_s + t;
  const pct = Math.min(1, absSec / TOTAL_DUR);
  const armDeg = -4.0 + pct * 15.0 + bass * 0.14;
  arm.style.transform = 'rotate(' + armDeg.toFixed(2) + 'deg)';
  pfill.style.width = (pct * 100).toFixed(2) + '%';
  tm.textContent = fmt(absSec) + ' / ${ed.totalLabel}';
  const playedTick = Math.floor(pct * N_TICKS);
  for (let k = 0; k < N_TICKS; k++) {
    const h = Math.round(5 + b[k] * 32);
    tEls[k].style.height = h + 'px';
    tEls[k].style.background = k <= playedTick ? ACCENT : 'rgba(255,244,218,0.22)';
  }
  // Active musical phase highlight
  let activePh = 0;
  for (let p = 0; p < PHASES.length; p++) if (t >= PHASES[p].at) activePh = p;
  phEls.forEach((el, idx) => el.classList.toggle('on', idx === activePh));
  // Soft diagonal floating incense/dust motes
  for (const m of motes) {
    const dx = Math.sin(t * 0.42 * m.sp + m.ph) * 26;
    const dy = -t * 14 * m.sp;
    m.el.style.transform = 'translate3d(' + dx.toFixed(1) + 'px,' + (dy % 180).toFixed(1) + 'px,0)';
  }
  // Gentle "Up Next" teaser in final 5s
  const fade = Math.max(0, Math.min(1, (t - TEASER_AT) / 1.1));
  const ease = 1 - Math.pow(1 - fade, 3);
  upnext.style.opacity = (ease * 0.92).toFixed(3);
  upnext.style.transform = 'translateY(' + ((1 - ease) * 10).toFixed(1) + 'px)';
};
window.__setFrame(0);
</script></body></html>`;
}

/* EDITION B: Iridescent Linen CD Digipak (Collector Compact Disc + Prismatic Foil + Tracklist) */
function buildCdDigipakHtml(ed, fontCss, bgUrl, logoUrl, fft) {
  const tracksHtml = ed.tracks.map(tr =>
    `<div class="tr ${tr.active ? 'on' : ''}"><span class="tn">${tr.active ? '▸' : tr.num}</span><span class="tt">${tr.name}</span><span class="td">${tr.dur}</span></div>`
  ).join('');
  return `<!doctype html><html lang="hi"><head><meta charset="utf-8"/><style>${fontCss}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;overflow:hidden;background:#080508;font-family:'Laila',sans-serif}
.bg{position:absolute;inset:-46px;width:calc(100% + 92px);height:calc(100% + 92px);
  object-fit:cover;object-position:${ed.bgPos};filter:blur(28px) brightness(0.45) saturate(0.96);transform:scale(1.06)}
.atm{position:absolute;inset:0;background:radial-gradient(ellipse 84% 86% at 35% 50%,${ed.tint} 0%,rgba(12,6,10,0.56) 44%,rgba(8,4,8,0.78) 72%,${ed.darkEdge} 100%)}
.deck{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:92px;padding:0 96px}
.media{position:relative;width:780px;height:520px;flex-shrink:0}
/* Matte linen digipak sleeve with semicircular right thumb-notch */
.sleeve{position:absolute;left:0;top:30px;width:454px;height:460px;border-radius:14px;overflow:hidden;z-index:3;background:#120B0E;
  box-shadow:0 20px 52px -12px rgba(0,0,0,0.34),0 48px 134px -20px rgba(0,0,0,0.56),0 0 0 1px rgba(255,236,240,0.18),inset -16px 0 34px rgba(0,0,0,0.28)}
.sleeve img{width:100%;height:100%;object-fit:cover;object-position:${ed.sleevePos};filter:brightness(0.96) contrast(1.04) saturate(1.08)}
.sleeve::before{content:'';position:absolute;inset:0;z-index:2;pointer-events:none;
  background:linear-gradient(128deg,rgba(255,255,255,0.14) 0%,transparent 34%,rgba(0,0,0,0.18) 100%),
             repeating-linear-gradient(90deg,rgba(255,255,255,0.018) 0px,rgba(255,255,255,0.018) 1px,transparent 1px,transparent 3px)}
.thumb-notch{position:absolute;right:-24px;top:50%;width:48px;height:48px;transform:translateY(-50%);
  border-radius:50%;background:radial-gradient(circle at 28% 50%,rgba(22,10,16,0.72),rgba(14,6,10,0.48));
  box-shadow:inset 2px 0 8px rgba(0,0,0,0.58),0 0 0 1px rgba(255,232,238,0.12);z-index:4}
.spine-fold{position:absolute;left:18px;top:0;bottom:0;width:1px;background:linear-gradient(180deg,transparent,rgba(255,240,244,0.22) 18%,rgba(255,240,244,0.22) 82%,transparent);z-index:4}
/* Mirror-Silver Compact Disc with authentic angular rainbow-pearl diffraction foil */
.cd-wrap{position:absolute;left:316px;top:40px;width:440px;height:440px;z-index:2}
.breath{position:absolute;inset:-14px;border-radius:50%;border:1px solid ${ed.accent};opacity:0.24;will-change:transform,opacity}
.cd{position:relative;width:100%;height:100%;border-radius:50%;overflow:hidden;will-change:transform;
  background:
    conic-gradient(from 8deg,
      rgba(255,255,255,0.68) 0deg,
      rgba(255,212,228,0.52) 26deg,
      rgba(255,246,204,0.48) 54deg,
      rgba(196,238,255,0.46) 88deg,
      rgba(232,232,240,0.20) 128deg,
      rgba(145,140,152,0.42) 168deg,
      rgba(255,255,255,0.72) 190deg,
      rgba(218,198,255,0.50) 220deg,
      rgba(196,240,255,0.44) 256deg,
      rgba(255,222,208,0.48) 292deg,
      rgba(165,158,172,0.38) 330deg,
      rgba(255,255,255,0.68) 360deg),
    radial-gradient(circle,#E8E5EC 0%,#C2BDC7 46%,#9D97A4 76%,#CFCBD4 100%);
  box-shadow:0 18px 46px -12px rgba(0,0,0,0.34),0 42px 118px -18px rgba(0,0,0,0.52),inset 0 0 0 1.5px rgba(255,255,255,0.68)}
/* Fine concentric data-track micro-texture */
.cd::after{content:'';position:absolute;inset:0;border-radius:50%;
  background:repeating-radial-gradient(circle,transparent 0px,transparent 2px,rgba(255,255,255,0.12) 2.5px,transparent 3.5px);pointer-events:none}
/* Center artwork disc print + clear polycarbonate clamping ring */
.cd-art{position:absolute;left:50%;top:50%;width:186px;height:186px;transform:translate(-50%,-50%);
  border-radius:50%;overflow:hidden;border:2px solid rgba(255,248,250,0.78);box-shadow:0 0 18px rgba(0,0,0,0.34);z-index:2}
.cd-art img{width:100%;height:100%;object-fit:cover;object-position:${ed.labelPos};transform:scale(1.22)}
.poly-ring{position:absolute;left:50%;top:50%;width:92px;height:92px;transform:translate(-50%,-50%);
  border-radius:50%;z-index:3;
  background:radial-gradient(circle,rgba(14,10,14,0.92) 0%,rgba(14,10,14,0.92) 28%,rgba(255,255,255,0.52) 30%,rgba(210,206,216,0.34) 68%,rgba(255,255,255,0.75) 100%);
  box-shadow:0 0 0 1px rgba(255,255,255,0.48),inset 0 0 8px rgba(0,0,0,0.3)}
/* Right editorial metadata + compact album tracklist */
.meta{flex:1;max-width:700px;color:#FFF6F0}
.brand{display:flex;align-items:center;gap:12px;opacity:0.72;margin-bottom:24px}
.brand img{height:20px}.brand span{font:600 13px -apple-system,sans-serif;letter-spacing:.22em;color:#FFF4EC}
.brand .cat{margin-left:auto;font:500 12px -apple-system,sans-serif;letter-spacing:.18em;color:rgba(255,240,242,0.5)}
.title{font-family:'Rozha One','Laila',serif;font-weight:400;font-size:94px;line-height:1.08;letter-spacing:0;color:#FFF8F2}
.sub{margin-top:10px;font-family:'Laila',sans-serif;font-weight:700;font-size:30px;line-height:1.3;letter-spacing:0;color:${ed.accent}}
.ticks{margin-top:34px;display:flex;align-items:center;gap:5px;height:38px}
.tk{width:3px;height:6px;border-radius:2px;background:rgba(255,240,242,0.22)}
.prog-row{margin-top:18px;display:flex;align-items:center;gap:18px}
.prog{flex:1;max-width:520px;height:2px;background:rgba(255,240,242,0.18);position:relative;border-radius:2px}
.prog i{position:absolute;left:0;top:0;bottom:0;width:30%;background:${ed.accent};border-radius:2px}
.tm{font:500 15px -apple-system,sans-serif;font-variant-numeric:tabular-nums;letter-spacing:.08em;color:rgba(255,240,242,0.68);white-space:nowrap}
/* Minimal collector mini-tracklist (drives binge & album cohesion!) */
.tracklist{margin-top:34px;border-top:1px solid rgba(255,240,242,0.12);padding-top:16px;max-width:520px;display:flex;flex-direction:column;gap:10px}
.tr{display:flex;align-items:center;gap:16px;font-family:'Laila',sans-serif;font-weight:700;font-size:19px;letter-spacing:0;color:rgba(255,240,242,0.34)}
.tr .tn{width:26px;font:500 14px -apple-system,sans-serif;font-variant-numeric:tabular-nums;color:rgba(255,240,242,0.34)}
.tr .tt{flex:1}
.tr .td{font:500 14px -apple-system,sans-serif;font-variant-numeric:tabular-nums;color:rgba(255,240,242,0.28)}
.tr.on{color:#FFF7F2}.tr.on .tn,.tr.on .td{color:${ed.accent}}
</style></head><body>
<img class="bg" src="${bgUrl}"/><div class="atm"></div>
<div class="deck">
  <div class="media">
    <div class="cd-wrap">
      <div class="breath" id="breath"></div>
      <div class="cd" id="cd">
        <div class="cd-art"><img src="${bgUrl}"/></div>
        <div class="poly-ring"></div>
      </div>
    </div>
    <div class="sleeve">
      <img src="${bgUrl}"/>
      <div class="spine-fold"></div>
      <div class="thumb-notch"></div>
    </div>
  </div>
  <div class="meta">
    <div class="brand"><img src="${logoUrl}"/><span>VRINDOPNISHAD VAANI</span><span class="cat">COLLECTOR CD · 03 / 05</span></div>
    <div class="title">${ed.title}</div>
    <div class="sub">${ed.sub}</div>
    <div class="ticks" id="ticks"></div>
    <div class="prog-row"><div class="prog"><i id="pfill"></i></div><div class="tm" id="tm">0:26 / 1:29</div></div>
    <div class="tracklist">${tracksHtml}</div>
  </div>
</div>
<script>
const FFT = ${JSON.stringify({ bands: fft.bands, bass: fft.bass, start_s: fft.start_s, fps: fft.fps })};
const ACCENT = "${ed.accent}";
const N_TICKS = 64, ticksEl = document.getElementById('ticks'), tEls = [];
for (let i = 0; i < N_TICKS; i++) { const s = document.createElement('span'); s.className = 'tk'; ticksEl.appendChild(s); tEls.push(s); }
const cd = document.getElementById('cd'), breath = document.getElementById('breath'), pfill = document.getElementById('pfill'), tm = document.getElementById('tm');
function fmt(sec){ const s=Math.max(0,Math.floor(sec)); return Math.floor(s/60)+':'+String(s%60).padStart(2,'0'); }
window.__setFrame = function(fIdx) {
  const i = fIdx % FFT.bands.length, b = FFT.bands[i], bass = FFT.bass[i], t = fIdx / FFT.fps;
  cd.style.transform = 'rotate(' + (t * 62).toFixed(2) + 'deg)';
  breath.style.transform = 'scale(' + (1 + bass * 0.032).toFixed(4) + ')';
  breath.style.opacity = (0.14 + bass * 0.30).toFixed(3);
  const absSec = FFT.start_s + t, pct = Math.min(1, absSec / 88.77);
  pfill.style.width = (pct * 100).toFixed(2) + '%';
  tm.textContent = fmt(absSec) + ' / 1:29';
  const playedTick = Math.floor(pct * N_TICKS);
  for (let k = 0; k < N_TICKS; k++) {
    tEls[k].style.height = Math.round(5 + b[k] * 30) + 'px';
    tEls[k].style.background = k <= playedTick ? ACCENT : 'rgba(255,240,242,0.22)';
  }
};
window.__setFrame(0);
</script></body></html>`;
}

/* EDITION C: Live-Lyrics Vocal Vinyl Split (Apple Music Live Lyrics x Vinyl Room) */
function buildLiveLyricsHtml(ed, fontCss, bgUrl, logoUrl, fft) {
  return `<!doctype html><html lang="hi"><head><meta charset="utf-8"/><style>${fontCss}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;overflow:hidden;background:#080506;font-family:'Laila',sans-serif}
.bg{position:absolute;inset:-48px;width:calc(100% + 96px);height:calc(100% + 96px);
  object-fit:cover;object-position:62% 38%;filter:blur(32px) brightness(0.38) saturate(0.95);transform:scale(1.08)}
.atm{position:absolute;inset:0;background:radial-gradient(ellipse 84% 88% at 28% 50%,rgba(128,42,38,0.28) 0%,rgba(64,20,18,0.48) 38%,rgba(18,6,8,0.78) 70%,rgba(10,4,5,0.92) 100%)}
.motes{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.mote{position:absolute;border-radius:50%;filter:blur(0.6px);will-change:transform,opacity}
.wrap{position:absolute;inset:0;display:flex;align-items:center;padding:0 96px;gap:92px}
/* Left compact vinyl console */
.left{width:596px;flex-shrink:0;display:flex;flex-direction:column}
.brand{display:flex;align-items:center;gap:10px;opacity:0.68;margin-bottom:28px}
.brand img{height:18px}.brand span{font:600 12px -apple-system,sans-serif;letter-spacing:.22em;color:#FFF3DE}
.media{position:relative;width:596px;height:368px}
.sleeve{position:absolute;left:0;top:16px;width:336px;height:336px;border-radius:14px;overflow:hidden;z-index:3;background:#0E0607;
  box-shadow:0 18px 46px -12px rgba(0,0,0,0.34),0 42px 118px -18px rgba(0,0,0,0.54),0 0 0 1px rgba(255,236,204,0.18)}
.sleeve img{width:100%;height:100%;object-fit:cover;object-position:66% 32%;filter:brightness(0.98) contrast(1.05) saturate(1.08)}
.disc-wrap{position:absolute;left:244px;top:25px;width:318px;height:318px;z-index:2}
.breath{position:absolute;inset:-10px;border-radius:50%;border:1px solid ${ed.accent};opacity:0.25;will-change:transform,opacity}
.vinyl{position:relative;width:100%;height:100%;border-radius:50%;overflow:hidden;will-change:transform;
  background:
    conic-gradient(from 0deg,transparent 0deg,rgba(255,244,218,0.09) 24deg,rgba(255,244,218,0.14) 36deg,rgba(255,244,218,0.08) 48deg,transparent 74deg,transparent 180deg,rgba(255,244,218,0.08) 204deg,rgba(255,244,218,0.11) 216deg,rgba(255,244,218,0.06) 228deg,transparent 254deg,transparent 360deg),
    repeating-radial-gradient(circle,#120E0D 0px,#120E0D 2px,#1E1816 3.0px,#120E0D 4.1px);
  box-shadow:0 16px 40px -10px rgba(0,0,0,0.34),0 38px 104px -16px rgba(0,0,0,0.52),inset 0 0 0 1px rgba(255,234,196,0.16)}
.label{position:absolute;left:50%;top:50%;width:116px;height:116px;transform:translate(-50%,-50%);
  border-radius:50%;overflow:hidden;border:2px solid ${ed.accent};box-shadow:0 0 0 3px #140F0D}
.label img{width:100%;height:100%;object-fit:cover;object-position:66% 28%;transform:scale(1.22)}
.spindle{position:absolute;left:50%;top:50%;width:12px;height:12px;border-radius:50%;transform:translate(-50%,-50%);
  background:radial-gradient(circle at 34% 34%,#FFF7E0,#B2883F);box-shadow:0 0 0 2.5px #18120F}
.tonearm{position:absolute;left:500px;top:-10px;width:96px;height:272px;z-index:4;
  transform-origin:60px 42px;transform:rotate(-1.5deg);will-change:transform}
.title{margin-top:34px;font-family:'Rozha One','Laila',serif;font-weight:400;font-size:52px;line-height:1.12;letter-spacing:0;color:#FFF7E6}
.sub{margin-top:6px;font-family:'Laila',sans-serif;font-weight:700;font-size:21px;letter-spacing:0;color:${ed.accent}}
.ticks{margin-top:26px;display:flex;align-items:center;gap:4px;height:26px}
.tk{width:2.5px;height:4px;border-radius:2px;background:rgba(255,244,218,0.2)}
.prog-row{margin-top:14px;display:flex;align-items:center;gap:14px}
.prog{flex:1;max-width:410px;height:2px;background:rgba(255,244,218,0.18);position:relative;border-radius:2px}
.prog i{position:absolute;left:0;top:0;bottom:0;width:12%;background:${ed.accent};border-radius:2px}
.tm{font:500 14px -apple-system,sans-serif;font-variant-numeric:tabular-nums;letter-spacing:.08em;color:rgba(255,244,218,0.62);white-space:nowrap}
/* Right bay: pure Apple-Music-caliber Live Devanagari Lyrics (ZERO boxes/cards!) */
.lyrics-bay{flex:1;min-width:0;position:relative;height:560px;display:flex;flex-direction:column;justify-content:center}
.shloka-tag{position:absolute;top:0;left:28px;font-family:'Laila',sans-serif;font-weight:700;font-size:18px;letter-spacing:0;color:${ed.accent};opacity:0.78}
.active-stem{position:absolute;left:0;top:50%;width:3px;height:78px;transform:translateY(-50%);border-radius:3px;
  background:linear-gradient(180deg,transparent,${ed.accent},transparent)}
.lyric-track{position:relative;height:420px;width:100%;padding-left:28px;overflow:hidden}
.ly{position:absolute;left:28px;right:0;top:50%;font-family:'Laila',sans-serif;font-weight:700;font-size:54px;line-height:1.28;letter-spacing:0;
  color:#FFF8EA;white-space:nowrap;will-change:transform,opacity;text-shadow:0 6px 26px rgba(0,0,0,0.45)}
</style></head><body>
<img class="bg" src="${bgUrl}"/><div class="atm"></div>
<div class="motes">${dustMotesHtml(14, ed.accent)}</div>
<div class="wrap">
  <div class="left">
    <div class="brand"><img src="${logoUrl}"/><span>VRINDOPNISHAD VAANI</span></div>
    <div class="media">
      <div class="disc-wrap">
        <div class="breath" id="breath"></div>
        <div class="vinyl" id="vinyl">
          <div class="label"><img src="${bgUrl}"/></div>
          <div class="spindle"></div>
        </div>
      </div>
      <div class="sleeve"><img src="${bgUrl}"/></div>
      ${tonearmSvg('rkk', ed.accent)}
    </div>
    <div class="title">श्री राधा कृपा कटाक्ष</div>
    <div class="sub">श्लोक १ · राग भैरवी भाव</div>
    <div class="ticks" id="ticks"></div>
    <div class="prog-row"><div class="prog"><i id="pfill"></i></div><div class="tm" id="tm">0:13 / 2:55</div></div>
  </div>
  <div class="lyrics-bay">
    <div class="shloka-tag" id="stag">श्लोक १ · पंक्ति १ / ४</div>
    <div class="active-stem" id="stem"></div>
    <div class="lyric-track" id="ltrack"></div>
  </div>
</div>
<script>
const FFT = ${JSON.stringify({ bands: fft.bands, bass: fft.bass, mid: fft.mid, start_s: fft.start_s, fps: fft.fps })};
const ACCENT = "${ed.accent}";
const LINES = ${JSON.stringify(ed.lines)};
const TOTAL_DUR = 175.21;
const ltrack = document.getElementById('ltrack');
const lEls = LINES.map(ln => {
  const d = document.createElement('div'); d.className = 'ly'; d.textContent = ln.text; ltrack.appendChild(d); return d;
});
const N_TICKS = 48, ticksEl = document.getElementById('ticks'), tEls = [];
for (let i = 0; i < N_TICKS; i++) { const s = document.createElement('span'); s.className = 'tk'; ticksEl.appendChild(s); tEls.push(s); }
const vinyl = document.getElementById('vinyl'), breath = document.getElementById('breath');
const arm = document.getElementById('arm-rkk'), pfill = document.getElementById('pfill');
const tm = document.getElementById('tm'), stag = document.getElementById('stag'), stem = document.getElementById('stem');
const motes = [...document.querySelectorAll('.mote')].map(el => ({ el, sp: parseFloat(el.dataset.sp), ph: parseFloat(el.dataset.ph) }));
function fmt(sec){ const s=Math.max(0,Math.floor(sec)); return Math.floor(s/60)+':'+String(s%60).padStart(2,'0'); }
function smoothstep(x){ const c = Math.max(0, Math.min(1, x)); return c*c*(3 - 2*c); }
window.__setFrame = function(fIdx) {
  const i = Math.min(FFT.bands.length - 1, fIdx);
  const b = FFT.bands[i], bass = FFT.bass[i], mid = FFT.mid[i];
  const t = fIdx / FFT.fps;
  const absSec = FFT.start_s + t;
  vinyl.style.transform = 'rotate(' + (t * 42).toFixed(2) + 'deg)';
  breath.style.transform = 'scale(' + (1 + bass * 0.036).toFixed(4) + ')';
  breath.style.opacity = (0.14 + mid * 0.34).toFixed(3);
  const pct = Math.min(1, absSec / TOTAL_DUR);
  arm.style.transform = 'rotate(' + (-1.5 + pct * 13.0).toFixed(2) + 'deg)';
  pfill.style.width = (pct * 100).toFixed(2) + '%';
  tm.textContent = fmt(absSec) + ' / 2:55';
  const playedTick = Math.floor(pct * N_TICKS);
  for (let k = 0; k < N_TICKS; k++) {
    const bi = Math.min(63, Math.floor((k / N_TICKS) * 64));
    tEls[k].style.height = Math.round(4 + b[bi] * 21) + 'px';
    tEls[k].style.background = k <= playedTick ? ACCENT : 'rgba(255,244,218,0.22)';
  }
  // Smooth continuous scroll position (eases cleanly over 0.65s between lines!)
  let pos = 0;
  for (let k = 1; k < LINES.length; k++) {
    pos += smoothstep((absSec - (LINES[k].t - 0.32)) / 0.64);
  }
  const activeIdx = Math.min(LINES.length - 1, Math.round(pos));
  stag.textContent = 'श्लोक १ · पंक्ति ' + (['१','२','३','४','५'][activeIdx] || (activeIdx+1)) + ' / ४';
  // Vocal-reactive subtle stem height
  stem.style.height = Math.round(62 + mid * 28) + 'px';
  stem.style.opacity = (0.62 + mid * 0.38).toFixed(3);
  for (let k = 0; k < LINES.length; k++) {
    const d = k - pos; // 0 = active center, -1 = previous above, +1 = next below
    const ad = Math.abs(d);
    const y = d * 108;
    const sc = 1.0 - Math.min(0.14, ad * 0.11);
    const op = d < 0 ? Math.max(0, 1 - ad * 0.68) : Math.max(0, 1 - ad * 0.56);
    lEls[k].style.transform = 'translate3d(0, calc(-50% + ' + y.toFixed(1) + 'px), 0) scale(' + sc.toFixed(3) + ')';
    lEls[k].style.transformOrigin = '0% 50%';
    lEls[k].style.opacity = (op * (ad < 0.25 ? 1 : 0.92)).toFixed(3);
    lEls[k].style.color = ad < 0.35 ? '#FFF9EC' : '#F4DFC4';
  }
  for (const m of motes) {
    m.el.style.transform = 'translate3d(' + (Math.sin(t*0.38*m.sp+m.ph)*22).toFixed(1) + 'px,' + ((-t*12*m.sp)%160).toFixed(1) + 'px,0)';
  }
};
window.__setFrame(0);
</script></body></html>`;
}

async function assertFonts(page, tag) {
  const loaded = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family);
  });
  if (!loaded.includes('Rozha One') || !loaded.includes('Laila')) {
    throw new Error(`[PREREQ FAIL] Missing font on ${tag}: ${loaded}`);
  }
}

async function encodeMp4(page, audioPath, startS, durS, outMp4) {
  const totalF = Math.round(durS * FPS);
  const ff = spawn('ffmpeg', [
    '-y', '-hide_banner', '-loglevel', 'warning',
    '-f', 'image2pipe', '-framerate', String(FPS), '-vcodec', 'mjpeg', '-i', 'pipe:0',
    '-ss', String(startS), '-t', String(durS), '-i', audioPath,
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
    if ((f + 1) % 180 === 0 || f === totalF - 1) {
      console.log(`[MP4] ${path.basename(outMp4)} ${f + 1}/${totalF} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
    }
  }
  ff.stdin.end();
  await done;
  console.log(`[DONE] ${outMp4} (${(fs.statSync(outMp4).size / (1024 * 1024)).toFixed(2)} MB)`);
}

async function main() {
  const fftY = JSON.parse(fs.readFileSync(FFT_YAMUNA, 'utf8'));
  const fftR = JSON.parse(fs.readFileSync(FFT_RKK, 'utf8'));
  const fontCss = loadFontCss();
  const logoUrl = dataUrl(LOGO_PATH);

  const edA = {
    id: 'yamuna',
    bg: 'bg-moonlit-krishna-lake.webp',
    bgPos: '50% 45%',
    sleevePos: '78% 35%',
    labelPos: '74% 30%',
    labelScale: '1.18',
    title: 'यमुना प्रभात',
    sub: 'बंसी की मधुर धुन · राग भूपाली',
    catalog: 'LP 01 · SIDE A',
    accent: '#F3CB6E',
    halo: 'rgba(243,203,110,0.22)',
    tint: 'rgba(14,34,82,0.44)',
    darkEdge: 'rgba(3,7,18,0.90)',
    totalLabel: '1:30',
    totalDur: 89.62,
    teaserAt: 14.5,
    upNext: 'मयूर सिंहासन · श्री राधा वन्दना',
    phases: [
      { at: 0, label: 'आलाप' },
      { at: 6.5, label: 'बंसी प्रवेश' },
      { at: 13.5, label: 'ध्यान चरम' },
    ],
  };

  const edB = {
    id: 'kadamba',
    bg: 'bg-radha-vallabh-laal.webp',
    bgPos: '50% 35%',
    sleevePos: '50% 36%',
    labelPos: '49% 38%',
    title: 'कदम्ब कुंज',
    sub: 'राधे राधे · सरोद वत्सला',
    accent: '#F8BCC8',
    tint: 'rgba(84,18,46,0.36)',
    darkEdge: 'rgba(11,4,8,0.90)',
    tracks: [
      { num: '02', name: 'मयूर सिंहासन', dur: '1:28', active: false },
      { num: '03', name: 'कदम्ब कुंज', dur: '1:29', active: true },
      { num: '04', name: 'वर्षा रात्रि ध्यान', dur: '1:29', active: false },
    ],
  };

  const edC = {
    id: 'rkk',
    bg: 'bg-radiant-lotus-goddess.webp',
    accent: '#F6CA70',
    lines: [
      { t: 13.4, text: 'मुनीन्द्रवृन्दवन्दिते' },
      { t: 19.2, text: 'त्रिलोकशोकहारिणि' },
      { t: 24.9, text: 'प्रसन्नवक्त्रपङ्कजे' },
      { t: 30.6, text: 'निकुञ्जभूविलासिनि' },
    ],
  };

  const edD = {
    id: 'mayur',
    bg: 'bg4k-prem-mandir.webp',
    bgPos: '50% 18%',
    sleevePos: '50% 0%',
    sleeveScale: '1.46',
    sleeveOrigin: '50% 0%',
    labelPos: '46% 32%',
    labelScale: '1.42',
    title: 'मयूर सिंहासन',
    sub: 'श्री राधा वन्दना · सितार रास',
    catalog: 'LP 02 · SIDE A',
    accent: '#F4C65E',
    halo: 'rgba(244,198,94,0.20)',
    tint: 'rgba(88,46,16,0.34)',
    darkEdge: 'rgba(9,6,4,0.90)',
    totalLabel: '1:28',
    totalDur: 88.36,
    teaserAt: 14.5,
    upNext: 'कदम्ब कुंज · राधे राधे',
    phases: [
      { at: 0, label: 'मंगलाचरण' },
      { at: 6.5, label: 'सितार लय' },
      { at: 13.5, label: 'सन्ध्या आरती' },
    ],
  };

  const require = createRequire(import.meta.url);
  const playwright = require(path.join(ROOT, 'node_modules/playwright'));
  const browser = await playwright.chromium.launch({ args: ['--no-sandbox'] });
  const snapList = [];

  try {
    const jobs = [
      { name: 'v2_A_turntable_sanctuary', html: buildTurntableHtml(edA, fontCss, dataUrl(path.join(BG_ROOT, edA.bg)), logoUrl, fftY), frame: 480, mp4: { audio: AUDIO_YAMUNA, start: 14.0, dur: 20.0, file: 'v2_A_turntable_yamuna_20s.mp4' } },
      { name: 'v2_B_cd_digipak_kadamba', html: buildCdDigipakHtml(edB, fontCss, dataUrl(path.join(BG_ROOT, edB.bg)), logoUrl, fftY), frame: 360 },
      { name: 'v2_C_live_lyrics_rkk', html: buildLiveLyricsHtml(edC, fontCss, dataUrl(path.join(BG_ROOT, edC.bg)), logoUrl, fftR), frame: 255, mp4: { audio: AUDIO_RKK, start: 13.0, dur: 23.0, file: 'v2_C_live_lyrics_rkk_23s.mp4' } },
      { name: 'v2_D_prem_mandir_turntable', html: buildTurntableHtml(edD, fontCss, dataUrl(path.join(BG_ROOT, edD.bg)), logoUrl, fftY), frame: 240 },
    ];

    for (const j of jobs) {
      const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await page.setContent(j.html, { waitUntil: 'load' });
      await assertFonts(page, j.name);
      await page.evaluate(fi => window.__setFrame(fi), j.frame);
      const png = path.join(OUT_DIR, `${j.name}.png`);
      const webp = path.join(OUT_DIR, `${j.name}.webp`);
      await page.screenshot({ path: png, type: 'png' });
      execFileSync('cwebp', ['-quiet', '-q', '89', png, '-o', webp]);
      console.log(`[WEBP] ${j.name}.webp (${(fs.statSync(webp).size / 1024).toFixed(1)} KB)`);
      snapList.push(png);
      if (j.mp4 && !process.argv.includes('--webp-only')) {
        await encodeMp4(page, j.mp4.audio, j.mp4.start, j.mp4.dur, path.join(OUT_DIR, j.mp4.file));
      }
      await ctx.close();
    }

    // Build clean 3-up overview grid (A, B, C)
    const gridHtml = `<!doctype html><html><head><meta charset="utf-8"/><style>
*{margin:0;padding:0;box-sizing:border-box}
body{width:1920px;height:1080px;background:#0B090C;display:flex;align-items:center;justify-content:center;gap:24px;padding:36px;font-family:-apple-system,sans-serif}
.c{flex:1;display:flex;flex-direction:column;gap:14px}
.c img{width:100%;border-radius:12px;border:1px solid rgba(255,244,218,0.14);box-shadow:0 20px 50px rgba(0,0,0,0.7)}
.t{color:#FFF4DA;font-size:18px;font-weight:600;letter-spacing:.08em}
.s{color:rgba(255,244,218,0.58);font-size:13px;line-height:1.4}
</style></head><body>
<div class="c"><img src="${dataUrl(path.join(OUT_DIR, 'v2_A_turntable_sanctuary.png'))}"/><div class="t">A · TURNTABLE SANCTUARY</div><div class="s">Exposed LP + brushed-brass tonearm + incense motes + musical phase guide + Up Next teaser</div></div>
<div class="c"><img src="${dataUrl(path.join(OUT_DIR, 'v2_B_cd_digipak_kadamba.png'))}"/><div class="t">B · IRIDESCENT CD DIGIPAK</div><div class="s">Linen sleeve + thumb notch + prismatic silver CD foil + polycarbonate hub + album tracklist</div></div>
<div class="c"><img src="${dataUrl(path.join(OUT_DIR, 'v2_C_live_lyrics_rkk.png'))}"/><div class="t">C · LIVE-LYRICS VOCAL VINYL</div><div class="s">Rotating LP + Apple-Music-style live Devanagari lyrics gliding on real vocal timestamps</div></div>
</body></html>`;
    const gCtx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    const gPage = await gCtx.newPage();
    await gPage.setContent(gridHtml, { waitUntil: 'load' });
    const gPng = path.join(OUT_DIR, 'v2_3up_overview.png');
    const gWebp = path.join(OUT_DIR, 'v2_3up_overview.webp');
    await gPage.screenshot({ path: gPng, type: 'png' });
    execFileSync('cwebp', ['-quiet', '-q', '89', gPng, '-o', gWebp]);
    console.log(`[WEBP] v2_3up_overview.webp (${(fs.statSync(gWebp).size / 1024).toFixed(1)} KB)`);
    await gCtx.close();

    for (const p of [...snapList, gPng]) if (fs.existsSync(p)) fs.unlinkSync(p);
  } finally {
    await browser.close();
  }
}

main().catch(e => { console.error(e); process.exit(1); });
