#!/usr/bin/env node
/**
 * 8-Style Next-Gen 3D & Kinetic Audio Visualizer Gallery (+1 In-Scene Color-Matched Sample).
 * Renders via Playwright HTML5 Canvas2D with REAL 64-band FFT audio data from Dawn Over Yamuna:
 *   01_3d_terrain        — 3D perspective retro-sacred soundwave mountain grid
 *   02_3d_sphere         — 3D rotating Fibonacci particle sphere (Apple/Jarvis morphing core)
 *   03_chakra_ring       — Bold Trap-Nation / Monstercat radial frequency burst + lotus core
 *   04_sacred_yantra     — Counter-rotating sacred geometry polygons & breathing lotus petals
 *   05_3d_double_helix   — 3D intertwined gold & sapphire acoustic DNA ribbons + rungs
 *   06_liquid_plasma_orb — Multi-lobe iridescent fluid morph orb (modern Siri / glass aura)
 *   07_saturn_grooves    — Perspective-tilted 3D concentric planetary sound rings
 *   08_aurora_curtain    — High-contrast vertical adaptive northern-lights spectrum curtain
 *   09_in_scene_match    — Bonus: color-matched 3D halo ring blended cleanly BEHIND Krishna artwork!
 *
 * Output:
 *   - 9 full-res 1920x1080 WebPs in scratch/making-music/visualizer-gallery/
 *   - 1 crisp 3x3 numbered comparison sheet (all_9_visualizers_grid.webp)
 *   - 1 playable 24s animated showcase MP4 (viz_top4_3d_showcase_16x9.mp4: 01/02/03/06 × 6s each)
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = '/Users/sakhi/code/vrindopnisad';
const GAL_DIR = path.join(ROOT, 'scratch/making-music/visualizer-gallery');
const FFT_PATH = path.join(GAL_DIR, 'fft_data.json');
const KRISHNA_BG = path.join(ROOT, 'scratch/making-music/assets/backgrounds/bg5k-lord-krishna.webp');
const AUDIO = '/Users/sakhi/Downloads/Indian_Symphony_Orchestra_Suite/01_Dawn_Over_Yamuna_Bansuri_Concerto.m4a';
const W = 1920, H = 1080;

const STYLES = [
  { id: '01_3d_terrain',        label: '01 · 3D Soundwave Terrain' },
  { id: '02_3d_sphere',         label: '02 · 3D Particle Sphere' },
  { id: '03_chakra_ring',       label: '03 · 3D Chakra Burst Ring' },
  { id: '04_sacred_yantra',     label: '04 · Sacred Yantra Reactor' },
  { id: '05_3d_double_helix',   label: '05 · 3D Acoustic Helix' },
  { id: '06_liquid_plasma_orb', label: '06 · Liquid Aurora Plasma Orb' },
  { id: '07_saturn_grooves',    label: '07 · 3D Saturn Sound Rings' },
  { id: '08_aurora_curtain',    label: '08 · Adaptive Aurora Curtain' },
  { id: '09_in_scene_match',    label: '09 · In-Scene Matched Halo (Krishna)' },
];

function dataUrl(fp) {
  return `data:image/webp;base64,${fs.readFileSync(fp).toString('base64')}`;
}

function buildPageHtml(fftJson, krishnaUrl) {
  return `<!doctype html><html><head><meta charset="utf-8"/><style>
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;overflow:hidden;background:#040614}
canvas{display:block;width:${W}px;height:${H}px}
</style></head><body><canvas id="c" width="${W}" height="${H}"></canvas>
<script>
const W = ${W}, H = ${H}, CX = W/2, CY = H/2;
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const FFT = ${fftJson};
const kImg = new Image();
kImg.src = "${krishnaUrl}";
window.__imgReady = new Promise(r => { if (kImg.complete) r(); else kImg.onload = r; });

// Precompute Fibonacci 3D unit sphere (1,600 pts)
const SPHERE = [];
const SN = 1600, GA = Math.PI * (3 - Math.sqrt(5));
for (let i = 0; i < SN; i++) {
  const y = 1 - (i / (SN - 1)) * 2;
  const r = Math.sqrt(Math.max(0, 1 - y * y));
  const th = GA * i;
  SPHERE.push({ x: Math.cos(th) * r, y, z: Math.sin(th) * r, band: Math.floor(((y + 1) * 0.5) * 63) });
}
// Deterministic starfield
const STARS = [];
let sd = 42;
const rnd = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; };
for (let i = 0; i < 160; i++) STARS.push({ x: rnd() * W, y: rnd() * H, r: 0.7 + rnd() * 2.2, a: 0.25 + rnd() * 0.6 });

function bgDeep(tintA='#0E1842', tintB='#030510') {
  const g = ctx.createRadialGradient(CX, CY, 60, CX, CY, 1100);
  g.addColorStop(0, tintA); g.addColorStop(0.65, '#070B22'); g.addColorStop(1, tintB);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  for (const s of STARS) {
    ctx.fillStyle = 'rgba(220,235,255,' + s.a + ')';
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.283); ctx.fill();
  }
}

function drawBadge(text) {
  ctx.save();
  ctx.font = '600 26px -apple-system, BlinkMacSystemFont, sans-serif';
  const tw = ctx.measureText(text).width;
  ctx.fillStyle = 'rgba(6,10,28,0.78)';
  ctx.strokeStyle = 'rgba(255,214,102,0.52)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(48, 42, tw + 48, 54, 27); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#FFF4D0'; ctx.fillText(text, 72, 78);
  ctx.restore();
}

function p3d(x, y, z, fov=760, dist=900, oy=CY) {
  const s = fov / (fov + z + dist);
  return { x: CX + x * s, y: oy + y * s, s };
}

function drawFrame(style, fIdx, showLabel=true) {
  const b = FFT.bands[fIdx % FFT.bands.length];
  const bass = FFT.bass[fIdx % FFT.bass.length];
  const mid = FFT.mid[fIdx % FFT.mid.length];
  const high = FFT.high[fIdx % FFT.high.length];
  const t = fIdx / FFT.fps;
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, W, H);

  if (style === '01_3d_terrain') {
    bgDeep('#1B1142', '#030410');
    const sy = 340;
    const sg = ctx.createRadialGradient(CX, sy, 20, CX, sy, 340);
    sg.addColorStop(0, 'rgba(255,232,160,0.92)'); sg.addColorStop(0.35, 'rgba(244,114,182,0.45)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(CX, sy, 340, 0, 6.283); ctx.fill();
    ctx.fillStyle = 'rgba(255,224,130,' + (0.78 + 0.2 * bass) + ')';
    ctx.beginPath(); ctx.arc(CX, sy, 130 + bass * 24, 0, 6.283); ctx.fill();
    // Full edge-to-edge 3D perspective mountain ridges (zero cropped rectangle!)
    const rows = 28, cols = 64;
    for (let r = rows - 1; r >= 0; r--) {
      const zNorm = r / (rows - 1);
      const z = -260 + zNorm * 1450 - ((t * 160) % 52);
      const histIdx = Math.max(0, (fIdx - r + FFT.bands.length) % FFT.bands.length);
      const rb = FFT.bands[histIdx];
      const pts = [];
      for (let c = 0; c < cols; c++) {
        const u = c / (cols - 1) * 2 - 1;
        const bi = Math.floor(Math.abs(u) * 58);
        const valley = 0.22 + 0.85 * Math.pow(Math.abs(u), 0.72);
        const wave = rb[bi] * (200 + 230 * bass) * valley * (0.68 + 0.32 * Math.cos(u * 5 + r * 0.25));
        pts.push(p3d(u * 1850, 260 - wave, z, 640, 440, 430));
      }
      ctx.beginPath();
      ctx.moveTo(-20, H + 10); ctx.lineTo(-20, pts[0].y);
      for (let c = 0; c < cols; c++) ctx.lineTo(pts[c].x, pts[c].y);
      ctx.lineTo(W + 20, pts[cols - 1].y); ctx.lineTo(W + 20, H + 10); ctx.closePath();
      const fg = ctx.createLinearGradient(0, 260, 0, H);
      const a0 = Math.max(0.25, 0.92 - zNorm * 0.52);
      fg.addColorStop(0, 'rgba(22,12,48,' + a0 + ')');
      fg.addColorStop(1, 'rgba(4,5,18,0.98)');
      ctx.fillStyle = fg; ctx.fill();
      const lg = ctx.createLinearGradient(0, 0, W, 0);
      lg.addColorStop(0, 'rgba(56,189,248,' + (0.95 - zNorm * 0.62) + ')');
      lg.addColorStop(0.5, 'rgba(255,216,102,' + (1.0 - zNorm * 0.50) + ')');
      lg.addColorStop(1, 'rgba(244,114,182,' + (0.95 - zNorm * 0.62) + ')');
      ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
      for (let c = 1; c < cols; c++) ctx.lineTo(pts[c].x, pts[c].y);
      ctx.strokeStyle = lg; ctx.lineWidth = Math.max(1.4, 4.4 * (1 - zNorm * 0.65)); ctx.stroke();
    }
  }

  else if (style === '02_3d_sphere') {
    bgDeep('#0D1E4C', '#020410');
    // Outer ambient bloom
    const ag = ctx.createRadialGradient(CX, CY, 40, CX, CY, 490 + bass * 80);
    ag.addColorStop(0, 'rgba(56,189,248,0.42)'); ag.addColorStop(0.45, 'rgba(245,196,81,0.18)'); ag.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = ag; ctx.beginPath(); ctx.arc(CX, CY, 540, 0, 6.283); ctx.fill();
    const ry = t * 0.55, rx = 0.38 + Math.sin(t * 0.4) * 0.14;
    const cyr = Math.cos(ry), syr = Math.sin(ry), cxr = Math.cos(rx), sxr = Math.sin(rx);
    const proj = SPHERE.map(pt => {
      const amp = b[pt.band];
      const rad = 250 + bass * 42 + amp * 135;
      let x = pt.x * rad, y = pt.y * rad, z = pt.z * rad;
      const x1 = x * cyr - z * syr, z1 = x * syr + z * cyr;
      const y2 = y * cxr - z1 * sxr, z2 = y * sxr + z1 * cxr;
      const pr = p3d(x1, y2, z2, 820, 760, CY);
      return { ...pr, z: z2, amp };
    }).sort((a, b) => b.z - a.z);
    ctx.globalCompositeOperation = 'lighter';
    for (const pt of proj) {
      const depth = Math.max(0.14, Math.min(1, 1 - (pt.z + 320) / 760));
      const sz = (1.6 + pt.amp * 4.8) * pt.s * 1.45;
      if (pt.amp > 0.45) {
        ctx.fillStyle = 'rgba(255,222,120,' + (depth * 0.92) + ')';
      } else {
        ctx.fillStyle = 'rgba(86,204,255,' + (depth * 0.72) + ')';
      }
      ctx.beginPath(); ctx.arc(pt.x, pt.y, sz, 0, 6.283); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  else if (style === '03_chakra_ring') {
    bgDeep('#26122E', '#040512');
    const R = 210 + bass * 46;
    // Huge bass shock halo
    const rg = ctx.createRadialGradient(CX, CY, R * 0.6, CX, CY, R + 280);
    rg.addColorStop(0, 'rgba(255,212,96,0.55)'); rg.addColorStop(0.45, 'rgba(244,114,182,0.28)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(CX, CY, R + 280, 0, 6.283); ctx.fill();
    // 128 bold radial beveled bars (Trap Nation / Monstercat clarity!)
    const N = 128;
    ctx.save(); ctx.translate(CX, CY);
    // Outer pink echo burst
    ctx.beginPath();
    for (let i = 0; i <= N; i++) {
      const bi = Math.floor(Math.abs(((i % N) / N) * 2 - 1) * 58);
      const ang = (i / N) * 6.283 - Math.PI / 2;
      const rr = R + 18 + b[bi] * 240;
      if (i === 0) ctx.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
      else ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(244,114,182,0.24)'; ctx.fill();
    ctx.strokeStyle = 'rgba(244,114,182,0.85)'; ctx.lineWidth = 4; ctx.stroke();
    // Crisp molten-gold capsule bars
    for (let i = 0; i < N; i++) {
      const bi = Math.floor(Math.abs((i / N) * 2 - 1) * 58);
      const ang = (i / N) * 6.283 - Math.PI / 2;
      const len = 18 + b[bi] * 210;
      ctx.save(); ctx.rotate(ang);
      const bg = ctx.createLinearGradient(R, 0, R + len, 0);
      bg.addColorStop(0, '#F59E0B'); bg.addColorStop(0.55, '#FFE07A'); bg.addColorStop(1, '#FFFFFF');
      ctx.fillStyle = bg;
      ctx.beginPath(); ctx.roundRect(R + 4, -4, len, 8, 4); ctx.fill();
      ctx.restore();
    }
    // Clean sculpted center lotus core
    ctx.beginPath(); ctx.arc(0, 0, R - 8, 0, 6.283);
    ctx.fillStyle = '#09071A'; ctx.fill();
    ctx.strokeStyle = '#FFD666'; ctx.lineWidth = 5; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, R - 26, 0, 6.283);
    ctx.strokeStyle = 'rgba(244,114,182,0.65)'; ctx.lineWidth = 2; ctx.stroke();
    // Inner glowing bindi/om dot pulsing with sub-bass
    const ig = ctx.createRadialGradient(0, 0, 6, 0, 0, 80 + bass * 40);
    ig.addColorStop(0, 'rgba(255,244,200,0.95)'); ig.addColorStop(0.5, 'rgba(245,196,81,0.38)'); ig.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = ig; ctx.beginPath(); ctx.arc(0, 0, 120, 0, 6.283); ctx.fill();
    ctx.restore();
  }

  else if (style === '04_sacred_yantra') {
    bgDeep('#1F140A', '#040308');
    ctx.save(); ctx.translate(CX, CY);
    const ag = ctx.createRadialGradient(0, 0, 20, 0, 0, 480);
    ag.addColorStop(0, 'rgba(255,206,86,0.42)'); ag.addColorStop(0.6, 'rgba(180,83,9,0.14)'); ag.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = ag; ctx.beginPath(); ctx.arc(0, 0, 480, 0, 6.283); ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
    // 16 outer blooming lotus petals scaled by FFT bands
    for (let k = 0; k < 16; k++) {
      const ang = (k / 16) * 6.283 + t * 0.14;
      const amp = b[k * 3];
      const len = 190 + amp * 230 + bass * 38;
      const wid = 36 + amp * 26;
      ctx.save(); ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(95, 0);
      ctx.quadraticCurveTo(95 + len * 0.55, -wid, 95 + len, 0);
      ctx.quadraticCurveTo(95 + len * 0.55, wid, 95, 0);
      ctx.strokeStyle = 'rgba(255,214,102,' + (0.42 + amp * 0.55) + ')';
      ctx.fillStyle = 'rgba(245,158,11,' + (0.08 + amp * 0.22) + ')';
      ctx.lineWidth = 3; ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    // Counter-rotating sacred Sri Yantra polygons
    const polys = [
      { n: 6, r: 220 + mid * 95, rot: -t * 0.35, col: 'rgba(255,244,200,0.92)', lw: 4 },
      { n: 6, r: 220 + bass * 105, rot: t * 0.35 + Math.PI / 6, col: 'rgba(245,180,66,0.88)', lw: 4 },
      { n: 3, r: 145 + high * 115, rot: t * 0.65, col: 'rgba(255,140,180,0.82)', lw: 3 },
      { n: 3, r: 145 + bass * 95, rot: -t * 0.65 + Math.PI, col: 'rgba(56,189,248,0.82)', lw: 3 },
    ];
    for (const pl of polys) {
      ctx.beginPath();
      for (let i = 0; i <= pl.n; i++) {
        const a = pl.rot + (i / pl.n) * 6.283;
        const x = Math.cos(a) * pl.r, y = Math.sin(a) * pl.r;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = pl.col; ctx.lineWidth = pl.lw; ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(0, 0, 26 + bass * 22, 0, 6.283);
    ctx.fillStyle = '#FFF7D6'; ctx.fill();
    ctx.restore();
    ctx.globalCompositeOperation = 'source-over';
  }

  else if (style === '05_3d_double_helix') {
    bgDeep('#091A3A', '#020410');
    const N = 84;
    ctx.globalCompositeOperation = 'lighter';
    const A = [], B = [];
    for (let i = 0; i < N; i++) {
      const u = i / (N - 1);
      const bi = Math.floor(Math.abs(u * 2 - 1) * 58);
      const amp = b[bi];
      const x = -780 + u * 1560;
      const ph = u * Math.PI * 5.0 - t * 2.4;
      const R = 105 + amp * 195 + bass * 38;
      A.push(p3d(x, Math.sin(ph) * R, Math.cos(ph) * R, 860, 720, CY));
      B.push(p3d(x, Math.sin(ph + Math.PI) * R, Math.cos(ph + Math.PI) * R, 860, 720, CY));
    }
    // Harmonic glowing connecting rungs
    for (let i = 0; i < N; i += 2) {
      const amp = b[Math.floor(Math.abs((i / N) * 2 - 1) * 58)];
      ctx.beginPath(); ctx.moveTo(A[i].x, A[i].y); ctx.lineTo(B[i].x, B[i].y);
      ctx.strokeStyle = 'rgba(255,226,148,' + (0.22 + amp * 0.65) + ')';
      ctx.lineWidth = 1.8 + amp * 3.2; ctx.stroke();
    }
    // Twin liquid-light ribbons
    for (const [arr, col] of [[A, '#FFD86B'], [B, '#38BDF8']]) {
      ctx.beginPath(); ctx.moveTo(arr[0].x, arr[0].y);
      for (let i = 1; i < N; i++) ctx.lineTo(arr[i].x, arr[i].y);
      ctx.strokeStyle = col; ctx.lineWidth = 9; ctx.globalAlpha = 0.25; ctx.stroke();
      ctx.lineWidth = 4; ctx.globalAlpha = 1; ctx.stroke();
      for (let i = 0; i < N; i += 2) {
        const amp = b[Math.floor(Math.abs((i / N) * 2 - 1) * 58)];
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath(); ctx.arc(arr[i].x, arr[i].y, 3.2 + amp * 5.2, 0, 6.283); ctx.fill();
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  else if (style === '06_liquid_plasma_orb') {
    bgDeep('#100826', '#02030C');
    ctx.save(); ctx.translate(CX, CY);
    // Soft translucent glass halo (screen blend — ZERO white blowout!)
    const outer = ctx.createRadialGradient(0, 0, 40, 0, 0, 460 + bass * 45);
    outer.addColorStop(0, 'rgba(139,92,246,0.34)'); outer.addColorStop(0.55, 'rgba(56,189,248,0.14)'); outer.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = outer; ctx.beginPath(); ctx.arc(0, 0, 500, 0, 6.283); ctx.fill();
    // Smooth silky low-order Fourier morph lobes (no jagged spikes!)
    const layers = [
      { c1: 'rgba(56,189,248,0.52)', c2: 'rgba(14,165,233,0.12)', r0: 255, n: 3, sp: 1.1, off: 0.0, e: bass },
      { c1: 'rgba(236,72,153,0.48)', c2: 'rgba(192,38,211,0.10)', r0: 235, n: 4, sp: -0.9, off: 1.3, e: mid },
      { c1: 'rgba(139,92,246,0.46)', c2: 'rgba(99,102,241,0.12)', r0: 220, n: 5, sp: 1.4, off: 2.6, e: high },
      { c1: 'rgba(255,214,102,0.56)', c2: 'rgba(217,119,6,0.14)', r0: 195, n: 3, sp: -0.7, off: 4.1, e: (bass + mid) * 0.5 },
    ];
    ctx.globalCompositeOperation = 'screen';
    for (const ly of layers) {
      ctx.beginPath();
      const segs = 128;
      for (let i = 0; i <= segs; i++) {
        const ang = (i / segs) * 6.283;
        const w1 = Math.sin(ang * ly.n + t * ly.sp + ly.off) * (18 + ly.e * 42);
        const w2 = Math.cos(ang * (ly.n - 1) - t * ly.sp * 0.7 + ly.off) * (12 + mid * 24);
        const r = ly.r0 + bass * 28 + w1 + w2;
        const x = Math.cos(ang) * r, y = Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      const rg = ctx.createRadialGradient(-45, -55, 18, 0, 0, 320);
      rg.addColorStop(0, ly.c1); rg.addColorStop(1, ly.c2);
      ctx.fillStyle = rg; ctx.fill();
      ctx.strokeStyle = ly.c1; ctx.lineWidth = 2.6; ctx.stroke();
    }
    // Delicate translucent glass specular crescent (Apple Intelligence orb sheen)
    ctx.globalCompositeOperation = 'source-over';
    const cg = ctx.createRadialGradient(-58, -72, 10, 0, 0, 210);
    cg.addColorStop(0, 'rgba(255,255,255,0.68)');
    cg.addColorStop(0.28, 'rgba(255,232,168,0.22)');
    cg.addColorStop(0.7, 'rgba(96,165,250,0.06)');
    cg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(0, 0, 210, 0, 6.283); ctx.fill();
    ctx.restore();
  }

  else if (style === '07_saturn_grooves') {
    bgDeep('#0D1638', '#02040D');
    ctx.save(); ctx.translate(CX, CY + 20);
    // Glowing planetary core
    const pg = ctx.createRadialGradient(-30, -40, 15, 0, 0, 145);
    pg.addColorStop(0, '#FFF5D0'); pg.addColorStop(0.45, '#F59E0B'); pg.addColorStop(1, '#1E1B4B');
    ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(0, 0, 130 + bass * 18, 0, 6.283); ctx.fill();
    ctx.rotate(-0.22);
    ctx.globalCompositeOperation = 'lighter';
    // 14 tilted concentric planetary FFT rings
    for (let k = 0; k < 14; k++) {
      const amp = b[k * 4];
      const rx = 200 + k * 42 + amp * 26;
      const ry = rx * 0.28 + amp * 12;
      ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, 6.283);
      const col = k < 4 ? '255,214,102' : k < 9 ? '56,189,248' : '244,114,182';
      ctx.strokeStyle = 'rgba(' + col + ',' + (0.28 + amp * 0.72) + ')';
      ctx.lineWidth = 2.5 + amp * 9.5;
      ctx.stroke();
    }
    ctx.restore();
    ctx.globalCompositeOperation = 'source-over';
  }

  else if (style === '08_aurora_curtain') {
    bgDeep('#0A1C3B', '#020510');
    ctx.globalCompositeOperation = 'lighter';
    const cols = 64, span = 1680, x0 = (W - span) / 2;
    for (let i = 0; i < cols; i++) {
      const u = i / (cols - 1);
      const amp = b[Math.floor(Math.abs(u * 2 - 1) * 58)];
      const x = x0 + u * span;
      const h = 110 + amp * 680 + bass * 85;
      const g = ctx.createLinearGradient(x, H - 60, x, H - 60 - h);
      const rgb = u < 0.33 ? '56,189,248' : u < 0.66 ? '255,214,102' : '244,114,182';
      g.addColorStop(0, 'rgba(' + rgb + ',0.02)');
      g.addColorStop(0.25, 'rgba(' + rgb + ',' + (0.28 + amp * 0.62) + ')');
      g.addColorStop(0.75, 'rgba(255,250,230,' + (0.22 + amp * 0.55) + ')');
      g.addColorStop(1, 'rgba(' + rgb + ',0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - 10, H - 60 - h, 20, h);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  else if (style === '09_in_scene_match') {
    // BONUS: Exact in-scene harmony — Krishna foreground crisp, bold 3D sapphire/pink/gold
    // radial visualizer glowing cleanly AROUND his shoulders & halo with ZERO face obstruction!
    const bg = ctx.createRadialGradient(CX, CY, 60, CX, CY, 1100);
    bg.addColorStop(0, '#101F4D'); bg.addColorStop(0.7, '#04081A'); bg.addColorStop(1, '#02030A');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    // Draw bold color-matched radial visualizer FIRST (behind/halo framing Krishna)
    ctx.save(); ctx.translate(CX, CY - 20);
    ctx.globalCompositeOperation = 'lighter';
    const R = 340 + bass * 34;
    const N = 128;
    for (let i = 0; i < N; i++) {
      const bi = Math.floor(Math.abs((i / N) * 2 - 1) * 58);
      const ang = (i / N) * 6.283 - Math.PI / 2;
      const len = 24 + b[bi] * 210;
      ctx.save(); ctx.rotate(ang);
      const cg = ctx.createLinearGradient(R, 0, R + len, 0);
      const cA = (i % 2 === 0) ? '#38BDF8' : '#F472B6';
      cg.addColorStop(0, cA); cg.addColorStop(0.65, '#FFD86B'); cg.addColorStop(1, '#FFFFFF');
      ctx.fillStyle = cg;
      ctx.beginPath(); ctx.roundRect(R, -4, len, 8, 4); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    // Composite Krishna using 'screen' so dark bg melts seamlessly & glowing blue/pink/gold pops!
    ctx.globalCompositeOperation = 'screen';
    const sc = 1.06;
    ctx.drawImage(kImg, CX - (W * sc) / 2, CY - (H * sc) / 2, W * sc, H * sc);
    ctx.globalCompositeOperation = 'source-over';
  }

  if (showLabel) drawBadge(style.replace(/_/g, ' ').replace(/^(\d+) /, '$1 · ').toUpperCase());
}

window.__drawFrame = drawFrame;
</script></body></html>`;
}

async function main() {
  if (!fs.existsSync(FFT_PATH)) throw new Error('Run extract_fft_data.py first!');
  const fftJson = fs.readFileSync(FFT_PATH, 'utf8');
  const fftObj = JSON.parse(fftJson);
  const peakF = fftObj.peak_f;
  const require = createRequire(import.meta.url);
  const playwright = require(path.join(ROOT, 'node_modules/playwright'));
  const browser = await playwright.chromium.launch({ args: ['--no-sandbox'] });

  try {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await page.setContent(buildPageHtml(fftJson, dataUrl(KRISHNA_BG)), { waitUntil: 'load' });
    await page.evaluate(() => window.__imgReady);

    // 1. Render all 9 high-resolution 1920x1080 WebP samples at exact peak beat!
    const tmpPngs = [];
    for (const s of STYLES) {
      await page.evaluate(([id, pf]) => window.__drawFrame(id, pf, true), [s.id, peakF]);
      const png = path.join(GAL_DIR, `${s.id}.png`);
      const webp = path.join(GAL_DIR, `${s.id}.webp`);
      await page.screenshot({ path: png, type: 'png' });
      execFileSync('cwebp', ['-quiet', '-q', '86', png, '-o', webp]);
      tmpPngs.push(png);
      console.log(`[SAMPLE] ${s.id}.webp (${(fs.statSync(webp).size / 1024).toFixed(1)} KB)`);
    }

    // Build crisp 3x3 overview contact sheet WebP
    const gridPng = path.join(GAL_DIR, 'all_9_visualizers_grid.png');
    const gridWebp = path.join(GAL_DIR, 'all_9_visualizers_grid.webp');
    execFileSync('ffmpeg', [
      '-y', '-hide_banner', '-loglevel', 'error',
      ...tmpPngs.flatMap(p => ['-i', p]),
      '-filter_complex',
      tmpPngs.map((_, i) => `[${i}:v]scale=640:360[v${i}]`).join(';') + ';' +
      '[v0][v1][v2]hstack=inputs=3[r0];[v3][v4][v5]hstack=inputs=3[r1];[v6][v7][v8]hstack=inputs=3[r2];' +
      '[r0][r1][r2]vstack=inputs=3[out]',
      '-map', '[out]', '-frames:v', '1', gridPng,
    ]);
    execFileSync('cwebp', ['-quiet', '-q', '88', gridPng, '-o', gridWebp]);
    fs.unlinkSync(gridPng);
    for (const p of tmpPngs) fs.unlinkSync(p);
    console.log(`[GRID] all_9_visualizers_grid.webp (${(fs.statSync(gridWebp).size / 1024).toFixed(1)} KB)`);

    // 2. Render playable 24s animated MP4 cycling TOP 4 3D/kinetic styles × 6s each!
    const top4 = ['01_3d_terrain', '02_3d_sphere', '09_in_scene_match', '06_liquid_plasma_orb'];
    const outMp4 = path.join(GAL_DIR, 'viz_top4_3d_showcase_16x9.mp4');
    const totalFrames = fftObj.bands.length; // 720 (24.0s exact)
    const ff = spawn('ffmpeg', [
      '-y', '-hide_banner', '-loglevel', 'warning',
      '-f', 'image2pipe', '-framerate', '30', '-vcodec', 'mjpeg', '-i', 'pipe:0',
      '-ss', String(fftObj.start_s), '-t', String(fftObj.dur_s), '-i', AUDIO,
      '-map', '0:v:0', '-map', '1:a:0',
      '-vf', 'scale=in_range=full:out_range=tv,format=yuv420p,noise=alls=2:allf=t',
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-profile:v', 'high', '-level', '4.1',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
      '-af', `treble=g=-2.5:f=6500,loudnorm=I=-14.5:TP=-1.5:LRA=9,alimiter=limit=0.84:level=false,afade=t=in:st=0:d=0.4,afade=t=out:st=${fftObj.dur_s - 0.8}:d=0.8`,
      '-ar', '48000', '-ac', '2', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart',
      outMp4,
    ], { stdio: ['pipe', 'inherit', 'inherit'] });
    const ffDone = new Promise((res, rej) => { ff.on('close', c => c === 0 ? res() : rej(new Error(`ffmpeg ${c}`))); });
    const t0 = Date.now();
    for (let f = 0; f < totalFrames; f++) {
      const style = top4[Math.min(3, Math.floor(f / 180))];
      await page.evaluate(([st, fi]) => window.__drawFrame(st, fi, true), [style, f]);
      const buf = await page.screenshot({ type: 'jpeg', quality: 92 });
      if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
      if ((f + 1) % 180 === 0) console.log(`[VIDEO] ${f + 1}/${totalFrames} (${style}) ${((Date.now() - t0) / 1000).toFixed(1)}s`);
    }
    ff.stdin.end();
    await ffDone;
    console.log(`[DONE] ${outMp4} (${(fs.statSync(outMp4).size / (1024 * 1024)).toFixed(2)} MB)`);
    await ctx.close();
  } finally {
    await browser.close();
  }
}

main().catch(e => { console.error(e); process.exit(1); });
