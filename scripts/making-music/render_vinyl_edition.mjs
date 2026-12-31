#!/usr/bin/env node
/**
 * Boutique Vinyl / CD Listening-Room Template — Perfectly Matched Deity & Mood Graphics.
 * Clean, timeless, zero-AI-slop, 24/7 streamable design:
 *   - Matched blurred full-bleed background + peeking matte album sleeve + crisp center disc label
 *     (ALL 3 from the EXACT track's audited sacred artwork — zero mismatches, zero tourists!)
 *   - Satin matte vinyl LP with concentric grooves, subtle specular sheen, whisper-thin brass
 *     bass-breath rim, steady continuous rotation, and brushed spindle cap
 *   - Rozha One title + Laila Bold subtitle + quiet real-FFT hairline ticks + live progress & timer
 *   - Hard font gate: embeds REAL local Laila-Bold.ttf + Rozha One & verifies loaded
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = '/Users/sakhi/code/vrindopnisad';
const BG_ROOT = path.join(ROOT, 'scratch/making-music/assets/backgrounds');
const FFT_PATH = path.join(ROOT, 'scratch/making-music/visualizer-gallery/fft_data.json');
const OUT_DIR = path.join(ROOT, 'scratch/making-music/vinyl-editions');
const FONTS_DIR = '/Users/sakhi/code/vrindopnisad-release-pack/.fonts';
const LAILA_TTF = '/Users/sakhi/Downloads/naam_sab_kuch/code/horizontal_circle_loop/assets/Laila-Bold.ttf';
const LOGO_PATH = '/Users/sakhi/code/PosterMaking/assets/vrindopnishad-white-logo.png';
const AUDIO = '/Users/sakhi/Downloads/Indian_Symphony_Orchestra_Suite/01_Dawn_Over_Yamuna_Bansuri_Concerto.m4a';
const W = 1920, H = 1080, FPS = 30;

fs.mkdirSync(OUT_DIR, { recursive: true });

const EDITIONS = [
  {
    id: '01_yamuna_prabhat',
    bg: 'bg-moonlit-krishna-lake.webp',
    bgPos: '50% 45%',
    sleevePos: '78% 35%',
    labelPos: '76% 32%',
    title: 'यमुना प्रभात',
    sub: 'बंसी की मधुर धुन',
    accent: '#F2C96B',
    tint: 'rgba(14,32,78,0.44)',
    darkEdge: 'rgba(3,7,20,0.88)',
    totalLabel: '1:30',
  },
  {
    id: '02_mayur_sinhasan',
    bg: 'bg4k-prem-mandir.webp',
    bgPos: '50% 22%',
    sleevePos: '50% 18%',
    labelPos: '46% 22%',
    labelScale: '1.38',
    title: 'मयूर सिंहासन',
    sub: 'श्री राधा वन्दना',
    accent: '#F4C65E',
    tint: 'rgba(92,50,16,0.34)',
    darkEdge: 'rgba(10,6,4,0.88)',
    totalLabel: '1:28',
  },
  {
    id: '03_kadamba_kunj',
    bg: 'bg-radha-vallabh-laal.webp',
    bgPos: '50% 35%',
    sleevePos: '50% 36%',
    labelPos: '49% 40%',
    labelScale: '1.25',
    title: 'कदम्ब कुंज',
    sub: 'राधे राधे',
    accent: '#F7B7C4',
    tint: 'rgba(84,18,46,0.36)',
    darkEdge: 'rgba(12,4,8,0.88)',
    totalLabel: '1:29',
  },
];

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

function buildHtml(ed, fontCss, bgUrl, logoUrl, fft) {
  return `<!doctype html><html lang="hi"><head><meta charset="utf-8"/><style>${fontCss}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;overflow:hidden;background:#07060A;font-family:'Laila',sans-serif}
.bg{position:absolute;inset:-40px;width:calc(100% + 80px);height:calc(100% + 80px);
  object-fit:cover;object-position:${ed.bgPos};filter:blur(26px) brightness(0.46) saturate(0.95);transform:scale(1.06)}
.atm{position:absolute;inset:0;background:radial-gradient(ellipse 84% 86% at 38% 50%,${ed.tint} 0%,rgba(6,8,14,0.56) 44%,rgba(4,6,12,0.78) 72%,${ed.darkEdge} 100%)}
.deck{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:124px;padding:0 96px}
.media{position:relative;width:880px;height:600px;flex-shrink:0}
/* Peeking matte album sleeve (concentric R=20px outer) */
.sleeve{position:absolute;left:0;top:10px;width:580px;height:580px;border-radius:18px;overflow:hidden;
  box-shadow:0 20px 52px -12px rgba(0,0,0,0.34),0 48px 134px -20px rgba(0,0,0,0.54),0 0 0 1px rgba(255,244,218,0.14);z-index:2;background:#0B0A0C}
.sleeve img{width:100%;height:100%;object-fit:cover;object-position:${ed.sleevePos};transform:scale(${ed.id === '02_mayur_sinhasan' ? '1.24' : '1.0'});transform-origin:50% 14%;filter:brightness(0.96) contrast(1.04) saturate(1.06)}
.sleeve::after{content:'';position:absolute;inset:0;border-radius:18px;
  background:linear-gradient(135deg,rgba(255,255,255,0.12) 0%,transparent 38%,rgba(0,0,0,0.22) 100%)}
.sleeve-wm{position:absolute;left:24px;bottom:22px;z-index:4;display:flex;align-items:center;gap:8px;opacity:0.86}
.sleeve-wm img{height:18px}.sleeve-wm span{font:600 12px -apple-system,sans-serif;letter-spacing:.2em;color:#FFF5DE}
/* Rotating obsidian vinyl LP emerging cleanly from right side of sleeve */
.disc-wrap{position:absolute;left:328px;top:24px;width:552px;height:552px;z-index:1}
.breath{position:absolute;inset:-10px;border-radius:50%;border:1.5px solid ${ed.accent};opacity:0.28;will-change:transform,opacity}
.vinyl{position:relative;width:100%;height:100%;border-radius:50%;overflow:hidden;
  background:
    conic-gradient(from 18deg,rgba(255,246,220,0.12) 0deg,transparent 48deg,transparent 162deg,rgba(255,246,220,0.10) 206deg,transparent 254deg,transparent 360deg),
    repeating-radial-gradient(circle,#12100E 0px,#12100E 2px,#1C1815 3.1px,#12100E 4.2px);
  box-shadow:0 18px 46px -12px rgba(0,0,0,0.34),0 42px 118px -18px rgba(0,0,0,0.52),inset 0 0 0 1px rgba(255,238,200,0.14);
  will-change:transform}
.ring-edge{position:absolute;inset:36px;border-radius:50%;border:1px solid rgba(255,236,196,0.08)}
.label{position:absolute;left:50%;top:50%;width:196px;height:196px;transform:translate(-50%,-50%);
  border-radius:50%;overflow:hidden;border:2px solid ${ed.accent};box-shadow:0 0 0 5px #14110E,0 0 24px rgba(0,0,0,0.68)}
.label img{width:100%;height:100%;object-fit:cover;object-position:${ed.labelPos};transform:scale(${ed.labelScale || '1.08'})}
.spindle{position:absolute;left:50%;top:50%;width:18px;height:18px;border-radius:50%;transform:translate(-50%,-50%);
  background:radial-gradient(circle at 35% 35%,#FFF6DF,#B89144);box-shadow:0 0 0 4px #181410}
/* Right editorial metadata column */
.meta{flex:1;max-width:600px;color:#FFF6E2}
.brand{display:flex;align-items:center;gap:10px;opacity:0.68;margin-bottom:28px}
.brand img{height:20px}.brand span{font:600 13px -apple-system,sans-serif;letter-spacing:.24em;color:#FFF4DC}
.title{font-family:'Rozha One','Laila',serif;font-weight:400;font-size:88px;line-height:1.12;letter-spacing:0;color:#FFF7E4}
.sub{margin-top:14px;font-family:'Laila',sans-serif;font-weight:700;font-size:32px;line-height:1.3;letter-spacing:0;color:${ed.accent}}
.ticks{margin-top:44px;display:flex;align-items:center;gap:5px;height:38px}
.tk{width:3px;height:6px;border-radius:2px;background:rgba(255,244,218,0.22);will-change:height,background}
.prog-row{margin-top:24px;display:flex;align-items:center;gap:16px}
.prog{flex:1;max-width:410px;height:2px;background:rgba(255,244,218,0.18);position:relative;border-radius:2px}
.prog i{position:absolute;left:0;top:0;bottom:0;width:30%;background:${ed.accent};border-radius:2px}
.tm{font:500 15px -apple-system,sans-serif;font-variant-numeric:tabular-nums;letter-spacing:.08em;color:rgba(255,244,218,0.62);white-space:nowrap}
</style></head><body>
<img class="bg" src="${bgUrl}"/><div class="atm"></div>
<div class="deck">
  <div class="media">
    <div class="disc-wrap">
      <div class="breath" id="breath"></div>
      <div class="vinyl" id="vinyl">
        <div class="ring-edge"></div>
        <div class="label"><img src="${bgUrl}"/></div>
        <div class="spindle"></div>
      </div>
    </div>
    <div class="sleeve">
      <img src="${bgUrl}"/>
    </div>
  </div>
  <div class="meta">
    <div class="brand"><img src="${logoUrl}"/><span>VRINDOPNISHAD VAANI</span></div>
    <div class="title">${ed.title}</div>
    <div class="sub">${ed.sub}</div>
    <div class="ticks" id="ticks"></div>
    <div class="prog-row">
      <div class="prog"><i id="pfill"></i></div>
      <div class="tm" id="tm">0:14 / ${ed.totalLabel}</div>
    </div>
  </div>
</div>
<script>
const FFT = ${JSON.stringify({ bands: fft.bands, bass: fft.bass, start_s: fft.start_s, fps: fft.fps })};
const ACCENT = "${ed.accent}";
const N_TICKS = 54;
const ticksEl = document.getElementById('ticks');
const tEls = [];
for (let i = 0; i < N_TICKS; i++) {
  const s = document.createElement('span'); s.className = 'tk'; ticksEl.appendChild(s); tEls.push(s);
}
const vinyl = document.getElementById('vinyl');
const breath = document.getElementById('breath');
const pfill = document.getElementById('pfill');
const tm = document.getElementById('tm');
function fmt(sec){ const s=Math.floor(sec); return Math.floor(s/60)+':'+String(s%60).padStart(2,'0'); }
window.__setFrame = function(fIdx) {
  const i = fIdx % FFT.bands.length;
  const b = FFT.bands[i];
  const bass = FFT.bass[i];
  const t = fIdx / FFT.fps;
  // Calm physical 33 1/3 RPM disc spin (200 deg/sec * 0.28 serene aesthetic speed)
  vinyl.style.transform = 'rotate(' + (t * 48).toFixed(2) + 'deg)';
  // Subtle physical bass resonance ring (never flashy, never neon)
  breath.style.transform = 'scale(' + (1 + bass * 0.032).toFixed(4) + ')';
  breath.style.opacity = (0.16 + bass * 0.34).toFixed(3);
  const absSec = FFT.start_s + t;
  const pct = Math.min(1, absSec / 89.62);
  pfill.style.width = (pct * 100).toFixed(2) + '%';
  tm.textContent = fmt(absSec) + ' / ${ed.totalLabel}';
  const playedTick = Math.floor(pct * N_TICKS);
  for (let k = 0; k < N_TICKS; k++) {
    const bi = Math.min(63, Math.floor((k / N_TICKS) * 64));
    const h = Math.round(5 + b[bi] * 30);
    tEls[k].style.height = h + 'px';
    tEls[k].style.background = k <= playedTick ? ACCENT : 'rgba(255,244,218,0.24)';
  }
};
window.__setFrame(0);
</script></body></html>`;
}

async function main() {
  const fft = JSON.parse(fs.readFileSync(FFT_PATH, 'utf8'));
  const fontCss = loadFontCss();
  const logoUrl = dataUrl(LOGO_PATH);
  const require = createRequire(import.meta.url);
  const playwright = require(path.join(ROOT, 'node_modules/playwright'));
  const browser = await playwright.chromium.launch({ args: ['--no-sandbox'] });

  try {
    // 1. Render all 3 matched WebP editions at a lively musical moment (frame 360 = t=26s)
    const pngs = [];
    for (const ed of EDITIONS) {
      const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await page.setContent(buildHtml(ed, fontCss, dataUrl(path.join(BG_ROOT, ed.bg)), logoUrl, fft), { waitUntil: 'load' });
      const loaded = await page.evaluate(async () => {
        await document.fonts.ready;
        return [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family);
      });
      if (!loaded.includes('Rozha One') || !loaded.includes('Laila')) {
        throw new Error(`[PREREQ FAIL] Fonts missing on ${ed.id}: ${loaded}`);
      }
      await page.evaluate(() => window.__setFrame(360));
      const png = path.join(OUT_DIR, `vinyl_${ed.id}.png`);
      const webp = path.join(OUT_DIR, `vinyl_${ed.id}.webp`);
      await page.screenshot({ path: png, type: 'png' });
      execFileSync('cwebp', ['-quiet', '-q', '88', png, '-o', webp]);
      pngs.push(png);
      console.log(`[EDITION] vinyl_${ed.id}.webp (${(fs.statSync(webp).size / 1024).toFixed(1)} KB)`);
      await ctx.close();
    }
    for (const p of pngs) fs.unlinkSync(p);

    // 2. Render playable 20s animated MP4 proof for Edition 01 (Yamuna Prabhat)
    const ed0 = EDITIONS[0];
    const durS = 20.0;
    const totalF = Math.round(durS * FPS);
    const outMp4 = path.join(OUT_DIR, 'vinyl_yamuna_proof_16x9.mp4');
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await page.setContent(buildHtml(ed0, fontCss, dataUrl(path.join(BG_ROOT, ed0.bg)), logoUrl, fft), { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);

    const ff = spawn('ffmpeg', [
      '-y', '-hide_banner', '-loglevel', 'warning',
      '-f', 'image2pipe', '-framerate', String(FPS), '-vcodec', 'mjpeg', '-i', 'pipe:0',
      '-ss', String(fft.start_s), '-t', String(durS), '-i', AUDIO,
      '-map', '0:v:0', '-map', '1:a:0',
      '-vf', 'scale=in_range=full:out_range=tv,format=yuv420p,noise=alls=2:allf=t',
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-profile:v', 'high', '-level', '4.1',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
      '-af', `treble=g=-2.5:f=6500,loudnorm=I=-14.5:TP=-1.5:LRA=9,alimiter=limit=0.84:level=false,afade=t=in:st=0:d=0.45,afade=t=out:st=${durS - 0.9}:d=0.9`,
      '-ar', '48000', '-ac', '2', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart',
      outMp4,
    ], { stdio: ['pipe', 'inherit', 'inherit'] });
    const ffDone = new Promise((res, rej) => ff.on('close', c => c === 0 ? res() : rej(new Error(`ffmpeg ${c}`))));
    const t0 = Date.now();
    for (let f = 0; f < totalF; f++) {
      await page.evaluate(fi => window.__setFrame(fi), f);
      const buf = await page.screenshot({ type: 'jpeg', quality: 93 });
      if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
      if ((f + 1) % 150 === 0) console.log(`[FRAME] ${f + 1}/${totalF} ${((Date.now() - t0) / 1000).toFixed(1)}s`);
    }
    ff.stdin.end();
    await ffDone;
    await ctx.close();
    console.log(`[DONE] ${outMp4} (${(fs.statSync(outMp4).size / (1024 * 1024)).toFixed(2)} MB, ${durS}s)`);
  } finally {
    await browser.close();
  }
}

main().catch(e => { console.error(e); process.exit(1); });
