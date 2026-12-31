#!/usr/bin/env node
/**
 * Making Music — 4 Creative High-Impact Animated-Video Concept Frames.
 * Inspired directly by ~/Downloads/naam_sab_kuch/videos/ (harivansh_naam_circle,
 * naam_stardust_short, harivansh_naam_loop, galaxy_naam) upgraded with full-brightness
 * 4K/5K hero art, layered volumetric sunbeams, orbiting sacred Devanagari text-path rings,
 * scalloped Vrindavan temple arches, glowing diya rows, rising stardust, and kinetic gold lyrics.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = '/Users/sakhi/code/vrindopnisad';
const SVG_ROOT = '/Users/sakhi/Downloads/naam_sab_kuch/svgs';
const BG_DIR = path.join(ROOT, 'scratch/making-music/assets/backgrounds');
const OUT_DIR = path.join(ROOT, 'scratch/making-music/creative-concepts');
const FONTS_DIR = '/Users/sakhi/code/vrindopnisad-release-pack/.fonts';
const LOGO_PATH = '/Users/sakhi/code/PosterMaking/assets/vrindopnishad-white-logo.png';

fs.mkdirSync(OUT_DIR, { recursive: true });
const require = createRequire(import.meta.url);
const playwright = require(path.join(ROOT, 'node_modules/playwright'));

function loadFontCss() {
  const f = path.join(FONTS_DIR, 'fonts_local.css');
  return fs.readFileSync(f, 'utf8').replace(/url\((['"]?)(?!data:)([^)'"]+)\1\)/g, (m, q, rel) => {
    const abs = path.resolve(FONTS_DIR, rel.split('?')[0].split('#')[0]);
    if (!fs.existsSync(abs)) return m;
    const ext = path.extname(abs).slice(1).toLowerCase();
    return `url(data:${ext === 'woff2' ? 'font/woff2' : 'font/ttf'};base64,${fs.readFileSync(abs).toString('base64')})`;
  });
}
function dataUrl(fp) {
  const ext = path.extname(fp).toLowerCase();
  return `data:${ext === 'webp' ? 'image/webp' : ext === 'png' ? 'image/png' : 'image/jpeg'};base64,${fs.readFileSync(fp).toString('base64')}`;
}
function goldSvg(rel, id, c1 = '#FFF7DB', c2 = '#F5C451', c3 = '#C27E17') {
  let raw = fs.readFileSync(path.join(SVG_ROOT, rel), 'utf8')
    .replace(/<\?xml[\s\S]*?\?>/i, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<metadata[\s\S]*?<\/metadata>/gi, '');
  const defs = `<defs><linearGradient id="${id}" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="${c1}"/><stop offset="48%" stop-color="${c2}"/><stop offset="100%" stop-color="${c3}"/></linearGradient></defs>`;
  raw = raw.replace(/(<svg[^>]*>)/i, `$1${defs}`).replace(/fill\s*=\s*"#000000"|fill\s*=\s*"#000"|fill\s*=\s*"black"/gi, `fill="url(#${id})"`);
  return raw.replace(/<svg\s+([^>]*?)width="[^"]*"\s*height="[^"]*"/i, '<svg $1').replace(/<svg\s+/i, '<svg style="width:100%;height:auto;display:block;overflow:visible;" ');
}
function starDots(count, w, h, seedStart = 1, palette = ['#FFF4C2', '#F5C451', '#FFFFFF', '#FDE68A']) {
  let s = seedStart;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  let out = '';
  for (let i = 0; i < count; i++) {
    const x = (rnd() * w).toFixed(1);
    const y = (rnd() * h).toFixed(1);
    const r = (0.9 + rnd() * 3.4).toFixed(1);
    const op = (0.28 + rnd() * 0.68).toFixed(2);
    const col = palette[Math.floor(rnd() * palette.length)];
    out += `<circle cx="${x}" cy="${y}" r="${r}" fill="${col}" opacity="${op}"/>`;
  }
  return out;
}
function diyaRow(count, width) {
  let out = '';
  const step = width / (count + 1);
  for (let i = 1; i <= count; i++) {
    const cx = step * i;
    out += `<g transform="translate(${cx.toFixed(1)}, 0)">
      <ellipse cx="0" cy="-14" rx="56" ry="52" fill="url(#diyaHalo)" opacity="0.52"/>
      <ellipse cx="0" cy="14" rx="44" ry="12" fill="url(#diyaHalo)" opacity="0.48"/>
      <ellipse cx="0" cy="-18" rx="22" ry="26" fill="url(#diyaGlow)" opacity="0.88"/>
      <path d="M0 -42 C-9 -22 -7 -7 0 -3 C7 -7 9 -22 0 -42 Z" fill="#FF9F1C" opacity="0.9"/>
      <path d="M0 -34 C-6 -19 -5 -8 0 -4 C5 -8 6 -19 0 -34 Z" fill="#FFE88A"/>
      <path d="M0 -24 C-3 -16 -3 -10 0 -7 C3 -10 3 -16 0 -24 Z" fill="#FFFFFF"/>
      <circle cx="${(i % 2 === 0 ? -5 : 4)}" cy="${-52 - (i % 3) * 8}" r="1.6" fill="#FFE699" opacity="0.72"/>
      <circle cx="${(i % 2 === 0 ? 6 : -3)}" cy="${-68 - (i % 2) * 10}" r="1.1" fill="#FFD166" opacity="0.5"/>
      <path d="M-26 -2 Q0 15 26 -2 Q18 16 0 17 Q-18 16 -26 -2 Z" fill="url(#brassBowl)"/>
      <path d="M-24 -2 Q0 8 24 -2" fill="none" stroke="#FEF08A" stroke-width="1" opacity="0.55"/>
      <ellipse cx="0" cy="-2" rx="25" ry="4.5" fill="#4A2408"/>
    </g>`;
  }
  return out;
}
function softRaysSvg(cx, cy, rOuter, rays, color = '#FFD86B', op = 0.14, blurId = 'softRayBlur') {
  let paths = '';
  for (let i = 0; i < rays; i++) {
    const spread = 0.34 + (i % 3) * 0.08;
    const a1 = (i * 360 / rays) * Math.PI / 180;
    const a2 = ((i + spread) * 360 / rays) * Math.PI / 180;
    const x1 = cx + Math.cos(a1) * rOuter, y1 = cy + Math.sin(a1) * rOuter;
    const x2 = cx + Math.cos(a2) * rOuter, y2 = cy + Math.sin(a2) * rOuter;
    const rayOp = (op * (0.65 + (i % 2) * 0.55)).toFixed(3);
    paths += `<polygon points="${cx},${cy} ${x1.toFixed(1)},${y1.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}" fill="${color}" opacity="${rayOp}"/>`;
  }
  return `<g filter="url(#${blurId})">${paths}</g>`;
}

const CONCEPTS = [
  // CONCEPT 1: ORBITING NAAM MANDALA (16:9 Shiva Dusk — dual counter-rotating sacred text rings + feathered volumetric rays)
  {
    name: 'concept_01_orbiting_naam_mandala_16x9', w: 1920, h: 1080,
    html: (fc, logo) => `<!doctype html><html><head><meta charset="utf-8"/><style>${fc}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1920px;height:1080px;overflow:hidden;background:#090608;font-family:'Laila',sans-serif}
.s{position:relative;width:100%;height:100%;overflow:hidden}
.bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center 32%;filter:brightness(1.03) contrast(1.06) saturate(1.1)}
.fx{position:absolute;inset:0;pointer-events:none;z-index:4}
.left-glow{position:absolute;inset:0;z-index:5;background:linear-gradient(90deg,rgba(12,7,4,.66) 0%,rgba(12,7,4,.24) 37%,transparent 60%)}
.lock{position:absolute;left:86px;top:50%;transform:translateY(-50%);width:36%;z-index:8;display:flex;flex-direction:column;align-items:center;text-align:center}
.svgw{width:92%;filter:drop-shadow(0 0 28px rgba(245,196,81,.5)) drop-shadow(0 12px 26px rgba(0,0,0,.88))}
.lyric{margin-top:26px;font-size:32px;font-weight:700;color:#FFF8E6;text-shadow:0 4px 18px rgba(0,0,0,.92);line-height:1.45}
.lyric span{color:#FFD86B}
.sub{margin-top:8px;font-size:18px;font-weight:600;color:rgba(246,210,130,.92);letter-spacing:.06em}
.brnd{position:absolute;left:54px;top:40px;z-index:10;display:flex;align-items:center;gap:9px;opacity:.9}
.brnd img{height:24px}.brnd span{font-size:14px;font-weight:600;letter-spacing:.22em;color:#FFF4DC}
.tag{position:absolute;right:40px;top:36px;z-index:10;font:600 12px sans-serif;letter-spacing:.1em;color:#FFE29A;background:rgba(16,10,4,.62);padding:5px 12px;border-radius:9999px;border:1px solid rgba(246,210,130,.34)}
</style></head><body><div class="s">
<img class="bg" src="${dataUrl(path.join(BG_DIR, 'bg4k-lord-shiva-1.webp'))}"/>
<svg class="fx" viewBox="0 0 1920 1080">
  <defs>
    <filter id="softRayBlur1" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="20"/>
    </filter>
    <filter id="textShadow1" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="2" stdDeviation="3.5" flood-color="#000000" flood-opacity="0.82"/>
    </filter>
    <radialGradient id="halo1" cx="72%" cy="44%" r="42%">
      <stop offset="0%" stop-color="#FFE082" stop-opacity="0.48"/>
      <stop offset="44%" stop-color="#F59E0B" stop-opacity="0.16"/>
      <stop offset="100%" stop-color="#000" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="rayMaskGrad1" cx="1380" cy="465" r="680" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.95"/>
      <stop offset="52%" stop-color="#FFFFFF" stop-opacity="0.48"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
    </radialGradient>
    <mask id="rayFade1">
      <rect width="1920" height="780" fill="url(#rayMaskGrad1)"/>
    </mask>
    <linearGradient id="upperArcMaskGrad1" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="1"/>
      <stop offset="52%" stop-color="#FFFFFF" stop-opacity="0.96"/>
      <stop offset="68%" stop-color="#FFFFFF" stop-opacity="0"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
    </linearGradient>
    <mask id="upperHaloMask1">
      <rect x="780" y="0" width="1140" height="900" fill="url(#upperArcMaskGrad1)"/>
    </mask>
    <path id="ringOuter" d="M 1380,478 m -402,0 a 402,402 0 1,1 804,0 a 402,402 0 1,1 -804,0"/>
    <path id="ringInner" d="M 1380,478 m -334,0 a 334,334 0 1,1 668,0 a 334,334 0 1,1 -668,0"/>
  </defs>
  <rect width="1920" height="1080" fill="url(#halo1)"/>
  <g mask="url(#rayFade1)">
    ${softRaysSvg(1380, 465, 760, 18, '#FFE08A', 0.14, 'softRayBlur1')}
  </g>
  <g mask="url(#upperHaloMask1)">
    <circle cx="1380" cy="478" r="430" fill="none" stroke="#F6C95E" stroke-width="1.3" opacity="0.42" stroke-dasharray="6 11"/>
    <circle cx="1380" cy="478" r="365" fill="none" stroke="#FDE68A" stroke-width="1.4" opacity="0.3"/>
    <circle cx="1380" cy="478" r="302" fill="none" stroke="#F59E0B" stroke-width="1" opacity="0.24" stroke-dasharray="2 8"/>
    <text font-family="Laila" font-size="25" font-weight="600" fill="#FFF0BA" opacity="0.86" filter="url(#textShadow1)">
      <textPath href="#ringOuter" startOffset="9%">ॐ नमः शिवाय   ✦   हर हर महादेव   ✦   संध्या घण्टानाद   ✦   ॐ नमः शिवाय   ✦   शिवोहम्</textPath>
    </text>
    <text font-family="Laila" font-size="18" font-weight="600" fill="#FDE68A" opacity="0.62" filter="url(#textShadow1)">
      <textPath href="#ringInner" startOffset="14%">शिव शङ्कर शम्भु कैलाशपति   •   त्रिपुरारी महाकाल   •   नीलकण्ठ महादेव   •</textPath>
    </text>
  </g>
  ${starDots(58, 1920, 820, 17)}
</svg>
<div class="left-glow"></div>
<div class="lock">
  <div class="svgw">${goldSvg('shri_shiv/shri_shiv_1.svg', 'c1')}</div>
  <div class="lyric">संध्या <span>घण्टानाद</span> · महादेव</div>
  <div class="sub">ORBITING MANDALA RINGS + FEATHERED GOD-RAYS</div>
</div>
<div class="brnd"><img src="${logo}"/><span>VRINDOPNISHAD</span></div>
<div class="tag">CONCEPT 1 · COUNTER-ROTATING NAAM MANDALA</div>
</div></body></html>`
  },

  // CONCEPT 2: SANCTUM ARCH & LIVING DIYAS (9:16 inspired directly by naam_stardust_short!)
  {
    name: 'concept_02_sanctum_arch_diyas_9x16', w: 1080, h: 1920,
    html: (fc, logo) => `<!doctype html><html><head><meta charset="utf-8"/><style>${fc}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1080px;height:1920px;overflow:hidden;background:#14080C;font-family:'Laila',sans-serif}
.s{position:relative;width:100%;height:100%;overflow:hidden}
.bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:70% 18%;filter:brightness(1.0) contrast(1.05) saturate(1.09)}
.top-velvet{position:absolute;left:0;right:0;top:0;height:38%;background:linear-gradient(180deg,rgba(24,8,16,.88) 0%,rgba(24,8,16,.44) 56%,transparent 100%);z-index:4}
.bot-velvet{position:absolute;left:0;right:0;bottom:0;height:40%;background:linear-gradient(180deg,transparent 0%,rgba(18,6,10,.64) 40%,rgba(12,4,8,.96) 100%);z-index:4}
.fx{position:absolute;inset:0;z-index:6;pointer-events:none}
.svgw{position:absolute;left:50%;top:198px;transform:translateX(-50%);width:54%;z-index:9;filter:drop-shadow(0 0 26px rgba(245,196,81,.54)) drop-shadow(0 8px 20px rgba(0,0,0,.92))}
.ly{position:absolute;left:72px;right:72px;bottom:264px;z-index:9;text-align:center}
.line{font-size:48px;font-weight:700;line-height:1.38;color:#FFF9EC;text-shadow:0 4px 20px rgba(0,0,0,.95)}
.line span{color:#FFD666}
.sub{margin-top:10px;font-size:22px;font-weight:600;color:rgba(246,210,130,.92)}
.brnd{position:absolute;left:50%;bottom:44px;transform:translateX(-50%);z-index:10;display:flex;align-items:center;gap:8px;opacity:.92}
.brnd img{height:24px}.brnd span{font-size:14px;font-weight:600;letter-spacing:.2em;color:#FFF4DC}
.tag{position:absolute;left:50%;top:28px;transform:translateX(-50%);z-index:10;font:600 12px sans-serif;letter-spacing:.08em;color:#FFE29A;background:rgba(24,8,14,.72);padding:5px 14px;border-radius:9999px;border:1px solid rgba(246,210,130,.38);white-space:nowrap}
</style></head><body><div class="s">
<img class="bg" src="${dataUrl(path.join(BG_DIR, 'bg-radiant-lotus-goddess.webp'))}"/>
<div class="top-velvet"></div><div class="bot-velvet"></div>
<svg class="fx" viewBox="0 0 1080 1920">
  <defs>
    <linearGradient id="archGold" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FFF2C2"/><stop offset="50%" stop-color="#EAB308"/><stop offset="100%" stop-color="#A16207"/>
    </linearGradient>
    <radialGradient id="diyaHalo"><stop offset="0%" stop-color="#FFB703" stop-opacity="0.72"/><stop offset="45%" stop-color="#D97706" stop-opacity="0.22"/><stop offset="100%" stop-color="#D97706" stop-opacity="0"/></radialGradient>
    <radialGradient id="diyaGlow"><stop offset="0%" stop-color="#FFF3B0" stop-opacity="0.96"/><stop offset="50%" stop-color="#F59E0B" stop-opacity="0.38"/><stop offset="100%" stop-color="#F59E0B" stop-opacity="0"/></radialGradient>
    <linearGradient id="brassBowl" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#FDE68A"/><stop offset="45%" stop-color="#D97706"/><stop offset="100%" stop-color="#78350F"/></linearGradient>
    <radialGradient id="fountain" cx="50%" cy="18%" r="36%"><stop offset="0%" stop-color="#FDE68A" stop-opacity="0.36"/><stop offset="100%" stop-color="#000" stop-opacity="0"/></radialGradient>
    <linearGradient id="floorGlow" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#F59E0B" stop-opacity="0"/><stop offset="65%" stop-color="#F59E0B" stop-opacity="0.16"/><stop offset="100%" stop-color="#000" stop-opacity="0"/></linearGradient>
  </defs>
  <rect width="1080" height="720" fill="url(#fountain)"/>
  <rect x="0" y="1620" width="1080" height="260" fill="url(#floorGlow)"/>
  <!-- Scalloped Vrindavan Sanctuary Arch framing श्री राधा cleanly with zero stroke collision -->
  <path d="M 64 1765 L 64 460 C 64 310 158 248 228 196 C 306 138 416 140 540 72 C 664 140 774 138 852 196 C 922 248 1016 310 1016 460 L 1016 1765" fill="none" stroke="url(#archGold)" stroke-width="5" opacity="0.88"/>
  <path d="M 84 1750 L 84 468 C 84 328 172 268 240 216 C 314 160 420 162 540 96 C 660 162 766 160 840 216 C 908 268 996 328 996 468 L 996 1750" fill="none" stroke="#FDE68A" stroke-width="1.5" opacity="0.5"/>
  <circle cx="540" cy="72" r="9" fill="#FFF0B8"/>
  <circle cx="540" cy="72" r="19" fill="none" stroke="#FDE68A" stroke-width="1.2" opacity="0.45"/>
  ${starDots(90, 1080, 620, 42, ['#FFF7D6', '#FFD86B', '#FDBA74', '#FFFFFF'])}
  ${starDots(42, 1080, 1920, 99, ['#FFE8A3', '#F59E0B', '#FBCFE8'])}
  <!-- Living Luminous Brass Diya Row -->
  <g transform="translate(0, 1785)">${diyaRow(7, 1080)}</g>
</svg>
<div class="svgw">${goldSvg('shri_radha/shri_radha_1.svg', 'c2')}</div>
<div class="ly">
  <div class="line">कदा करिष्यसीह मां<br/><span>कृपाकटाक्षभाजनम्</span></div>
  <div class="sub">श्री राधा कृपा कटाक्ष स्तोत्रम्</div>
</div>
<div class="brnd"><img src="${logo}"/><span>VRINDOPNISHAD</span></div>
<div class="tag">CONCEPT 2 · SANCTUM ARCH + STARDUST + LIVING DIYAS</div>
</div></body></html>`
  },

  // CONCEPT 3: KINETIC FLORAL SUNBURST & ORBITING NAAM (16:9 inspired by harivansh_naam_loop!)
  {
    name: 'concept_03_floral_sunburst_16x9', w: 1920, h: 1080,
    html: (fc, logo) => `<!doctype html><html><head><meta charset="utf-8"/><style>${fc}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1920px;height:1080px;overflow:hidden;background:#1A0A04;font-family:'Laila',sans-serif}
.s{position:relative;width:100%;height:100%;overflow:hidden}
.bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center 22%;filter:brightness(1.0) contrast(1.06) saturate(1.12)}
.fx{position:absolute;inset:0;z-index:4;pointer-events:none}
.vign{position:absolute;inset:0;z-index:5;background:radial-gradient(ellipse 70% 72% at 50% 44%,transparent 32%,rgba(26,8,2,.7) 100%),linear-gradient(180deg,rgba(18,5,2,.48) 0%,transparent 28%,transparent 62%,rgba(16,5,2,.88) 100%)}
.svgw{position:absolute;right:78px;bottom:142px;width:30%;z-index:8;filter:drop-shadow(0 0 28px rgba(255,204,77,.58)) drop-shadow(0 10px 24px rgba(0,0,0,.9))}
.ly{position:absolute;left:76px;bottom:88px;z-index:9}
.line{font-size:44px;font-weight:700;color:#FFFDF2;text-shadow:0 4px 20px rgba(0,0,0,.94)}
.line span{color:#FFD666}
.sub{margin-top:6px;font-size:20px;font-weight:600;color:rgba(255,232,163,.92)}
.brnd{position:absolute;left:50%;bottom:32px;transform:translateX(-50%);z-index:10;display:flex;align-items:center;gap:8px;opacity:.92}
.brnd img{height:24px}.brnd span{font-size:16px;font-weight:600;color:#FFF4DC}
.tag{position:absolute;left:46px;top:36px;z-index:10;font:600 12px sans-serif;letter-spacing:.08em;color:#FFE29A;background:rgba(28,8,2,.68);padding:5px 14px;border-radius:9999px;border:1px solid rgba(246,210,130,.38)}
</style></head><body><div class="s">
<img class="bg" src="${dataUrl(path.join(BG_DIR, 'darshan-hq-07-55537389317.webp'))}"/>
<svg class="fx" viewBox="0 0 1920 1080">
  <defs>
    <filter id="softRayBlur3" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="24"/>
    </filter>
    <filter id="arcTextShadow3" x="-15%" y="-15%" width="130%" height="130%">
      <feDropShadow dx="0" dy="2" stdDeviation="4.5" flood-color="#1A0602" flood-opacity="0.96"/>
      <feDropShadow dx="0" dy="0" stdDeviation="8" flood-color="#1A0602" flood-opacity="0.8"/>
    </filter>
    <radialGradient id="bloom3" cx="50%" cy="38%" r="44%">
      <stop offset="0%" stop-color="#FFE08A" stop-opacity="0.32"/>
      <stop offset="55%" stop-color="#F59E0B" stop-opacity="0.08"/>
      <stop offset="100%" stop-color="#000" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="rayMaskGrad3" cx="960" cy="390" r="780" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.88"/>
      <stop offset="55%" stop-color="#FFFFFF" stop-opacity="0.4"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
    </radialGradient>
    <mask id="rayFade3"><rect width="1920" height="860" fill="url(#rayMaskGrad3)"/></mask>
    <path id="topArc3" d="M 430,455 a 530,385 0 0,1 1060,0"/>
  </defs>
  <rect width="1920" height="1080" fill="url(#bloom3)"/>
  <g mask="url(#rayFade3)">
    ${softRaysSvg(960, 390, 920, 20, '#FFD966', 0.14, 'softRayBlur3')}
  </g>
  <path d="M 430,455 a 530,385 0 0,1 1060,0" fill="none" stroke="#FFE599" stroke-width="1.3" opacity="0.36" stroke-dasharray="4 10"/>
  <text font-family="Laila" font-size="28" font-weight="700" fill="#FFF4C8" stroke="rgba(26,6,2,0.58)" stroke-width="4" paint-order="stroke fill" filter="url(#arcTextShadow3)">
    <textPath href="#topArc3" startOffset="50%" text-anchor="middle">श्री राधावल्लभ लाल   ✦   जय जय श्री हरिवंश   ✦   श्री राधावल्लभ लाल</textPath>
  </text>
  ${starDots(50, 1920, 1080, 77, ['#FFE8A3', '#F472B6', '#FDE68A', '#FFFFFF'])}
</svg>
<div class="vign"></div>
<div class="svgw">${goldSvg('shri_harivansh/1_flute.svg', 'c3')}</div>
<div class="ly">
  <div class="line"><span>जय जय राधावल्लभ</span> श्री हरिवंश</div>
  <div class="sub">LIVE CONCERT FILM · FEATHERED SUNBURST + FLOATING PETALS + ORBITING NAAM</div>
</div>
<div class="brnd"><img src="${logo}"/><span>वृन्दोपनिषद्</span></div>
<div class="tag">CONCEPT 3 · FLORAL SUNBURST &amp; LIVE SANKIRTAN</div>
</div></body></html>`
  },

  // CONCEPT 4: COSMIC GALAXY PORTAL (9:16 inspired directly by galaxy_naam.mp4 × 5K Cosmic Krishna!)
  {
    name: 'concept_04_cosmic_galaxy_portal_9x16', w: 1080, h: 1920,
    html: (fc, logo) => `<!doctype html><html><head><meta charset="utf-8"/><style>${fc}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1080px;height:1920px;overflow:hidden;background:#030514;font-family:'Laila',sans-serif}
.s{position:relative;width:100%;height:100%;overflow:hidden;background:radial-gradient(ellipse 92% 58% at 50% 54%,#0F1B46 0%,#050920 58%,#02030C 100%)}
.bg-wrap{position:absolute;left:50%;top:55%;transform:translate(-50%,-50%);width:1080px;height:940px;z-index:2;
  -webkit-mask-image:radial-gradient(ellipse 52% 48% at 50% 50%,#000 44%,rgba(0,0,0,.68) 68%,transparent 98%);
  mask-image:radial-gradient(ellipse 52% 48% at 50% 50%,#000 44%,rgba(0,0,0,.68) 68%,transparent 98%);}
.bg{width:100%;height:100%;object-fit:cover;object-position:center 38%;mix-blend-mode:screen;filter:brightness(1.1) contrast(1.08) saturate(1.2)}
.fx{position:absolute;inset:0;z-index:5;pointer-events:none}
.svgw{position:absolute;left:50%;top:104px;transform:translateX(-50%);width:48%;z-index:9;filter:drop-shadow(0 0 32px rgba(245,196,81,.55)) drop-shadow(0 10px 24px rgba(0,0,0,.9))}
.ly{position:absolute;left:70px;right:70px;bottom:218px;z-index:9;text-align:center}
.line{font-size:46px;font-weight:700;line-height:1.38;color:#FFFDF2;text-shadow:0 0 28px rgba(96,165,250,.55),0 4px 18px rgba(0,0,0,.95)}
.line span{color:#FFD86B}
.sub{margin-top:10px;font-size:22px;font-weight:600;color:#BFDBFE}
.brnd{position:absolute;left:50%;bottom:52px;transform:translateX(-50%);z-index:10;display:flex;align-items:center;gap:8px;opacity:.92}
.brnd img{height:24px}.brnd span{font-size:14px;font-weight:600;letter-spacing:.2em;color:#E0ECFF}
.tag{position:absolute;left:50%;top:30px;transform:translateX(-50%);z-index:10;font:600 12px sans-serif;letter-spacing:.08em;color:#BFDBFE;background:rgba(10,16,44,.76);padding:5px 14px;border-radius:9999px;border:1px solid rgba(147,197,253,.38);white-space:nowrap}
</style></head><body><div class="s">
<div class="bg-wrap"><img class="bg" src="${dataUrl(path.join(BG_DIR, 'bg5k-lord-krishna.webp'))}"/></div>
<svg class="fx" viewBox="0 0 1080 1920">
  <defs>
    <radialGradient id="neb4" cx="50%" cy="54%" r="46%"><stop offset="0%" stop-color="#3B82F6" stop-opacity="0.28"/><stop offset="55%" stop-color="#6366F1" stop-opacity="0.14"/><stop offset="100%" stop-color="#000" stop-opacity="0"/></radialGradient>
    <linearGradient id="orbLine" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#60A5FA" stop-opacity="0.08"/>
      <stop offset="22%" stop-color="#FDE68A" stop-opacity="0.82"/>
      <stop offset="50%" stop-color="#C084FC" stop-opacity="0.32"/>
      <stop offset="78%" stop-color="#FDE68A" stop-opacity="0.82"/>
      <stop offset="100%" stop-color="#60A5FA" stop-opacity="0.08"/>
    </linearGradient>
    <linearGradient id="orbMaskGrad4" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#000000" stop-opacity="0"/>
      <stop offset="28%" stop-color="#FFFFFF" stop-opacity="0.92"/>
      <stop offset="68%" stop-color="#FFFFFF" stop-opacity="0.7"/>
      <stop offset="88%" stop-color="#000000" stop-opacity="0"/>
    </linearGradient>
    <mask id="orbFade4"><rect x="0" y="560" width="1080" height="900" fill="url(#orbMaskGrad4)"/></mask>
    <path id="orb4" d="M 540,1045 m -438,0 a 438,438 0 1,1 876,0 a 438,438 0 1,1 -876,0"/>
  </defs>
  <rect width="1080" height="1920" fill="url(#neb4)"/>
  ${starDots(145, 1080, 1920, 303, ['#FFFFFF', '#BFDBFE', '#FDE68A', '#DDD6FE'])}
  <!-- Tilted Saturn-like cosmic stardust rings orbiting cleanly below Krishna's face -->
  <ellipse cx="540" cy="1158" rx="495" ry="128" transform="rotate(-12 540 1158)" fill="none" stroke="url(#orbLine)" stroke-width="2.6"/>
  <ellipse cx="540" cy="1158" rx="442" ry="102" transform="rotate(-12 540 1158)" fill="none" stroke="#93C5FD" stroke-width="1" opacity="0.42" stroke-dasharray="5 9"/>
  <g mask="url(#orbFade4)">
    <circle cx="540" cy="1045" r="438" fill="none" stroke="#FDE68A" stroke-width="1.1" opacity="0.3" stroke-dasharray="3 12"/>
    <text font-family="Laila" font-size="22" font-weight="600" fill="#E0ECFF" opacity="0.74">
      <textPath href="#orb4" startOffset="5%">श्री कृष्ण गोविन्द हरे मुरारे   ✦   रात्रि मुरली ध्यान   ✦   यमुना तट   ✦   हरे कृष्ण हरे मुरारे   ✦</textPath>
    </text>
  </g>
</svg>
<div class="svgw">${goldSvg('shri_krishna/shri_krishna_3.svg', 'c4')}</div>
<div class="ly">
  <div class="line"><span>अधर धरत हरि</span> मुरली<br/>बाजे मधुर तरंग</div>
  <div class="sub">रात्रि मुरली · ब्रह्माण्ड ध्यान</div>
</div>
<div class="brnd"><img src="${logo}"/><span>VRINDOPNISHAD</span></div>
<div class="tag">CONCEPT 4 · COSMIC GALAXY PORTAL + ORBIT RINGS</div>
</div></body></html>`
  },
];

async function main() {
  const fc = loadFontCss();
  const logo = dataUrl(LOGO_PATH);
  const browser = await playwright.chromium.launch({ args: ['--no-sandbox'] });
  try {
    for (const c of CONCEPTS) {
      const ctx = await browser.newContext({ viewport: { width: c.w, height: c.h }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await page.setContent(c.html(fc, logo), { waitUntil: 'load' });
      await page.evaluate(() => document.fonts && document.fonts.ready);
      const tmp = path.join(OUT_DIR, `${c.name}.png`);
      const out = path.join(OUT_DIR, `${c.name}.webp`);
      await page.screenshot({ path: tmp, type: 'png' });
      execFileSync('cwebp', ['-quiet', '-q', '88', tmp, '-o', out]);
      fs.unlinkSync(tmp);
      await ctx.close();
      console.log(`[CONCEPT] ${c.name}.webp (${c.w}x${c.h}, ${(fs.statSync(out).size / 1024).toFixed(1)} KB)`);
    }
  } finally {
    await browser.close();
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
