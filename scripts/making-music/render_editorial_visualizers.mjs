#!/usr/bin/env node
/**
 * 4 Timeless, Streamable, ZERO-AI-SLOP Editorial Audio Visualizers (1920x1080 WebP + 2x2 Sheet).
 * Inspired by Criterion Collection, Japanese audiophile VU amps, vinyl listening rooms & temple water:
 *   A · Analog Vinyl LP (matte obsidian disc, subtle brass label, steady 33 RPM spin, tiny bass groove breathe)
 *   B · Audiophile Analog VU Meter (hairline brushed-ivory arc, real ballistic stereo needle swing)
 *   C · Minimal Beat-Triggered Water Ripples (single hairline circles expanding on real drum/flute transients)
 *   D · Editorial Film-Score Line (razor-thin hairline progress + quiet micro-ticks + Laila title + timer)
 *
 * ZERO neon cyan/magenta/purple, ZERO spiky bars, ZERO wireframes, ZERO plasma blobs, ZERO pill badges.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = '/Users/sakhi/code/vrindopnisad';
const FFT_PATH = path.join(ROOT, 'scratch/making-music/visualizer-gallery/fft_data.json');
const OUT_DIR = path.join(ROOT, 'scratch/making-music/editorial-visualizers');
const BG_LAKE = path.join(ROOT, 'scratch/making-music/assets/backgrounds/bg-moonlit-krishna-lake.webp');
const BG_PREM = path.join(ROOT, 'scratch/making-music/assets/backgrounds/bg4k-prem-mandir.webp');
const FONTS_DIR = '/Users/sakhi/code/vrindopnisad-release-pack/.fonts';
const LAILA_TTF = '/Users/sakhi/Downloads/naam_sab_kuch/code/horizontal_circle_loop/assets/Laila-Bold.ttf';
const W = 1920, H = 1080;

fs.mkdirSync(OUT_DIR, { recursive: true });

function loadFontCss() {
  const f = path.join(FONTS_DIR, 'fonts_local.css');
  let css = fs.readFileSync(f, 'utf8').replace(/url\((['"]?)(?!data:)([^)'"]+)\1\)/g, (m, q, rel) => {
    const abs = path.resolve(FONTS_DIR, rel.split('?')[0].split('#')[0]);
    if (!fs.existsSync(abs)) return m;
    const ext = path.extname(abs).slice(1).toLowerCase();
    return `url(data:${ext === 'woff2' ? 'font/woff2' : 'font/ttf'};base64,${fs.readFileSync(abs).toString('base64')})`;
  });
  css += `\n@font-face{font-family:'Laila';font-weight:700;src:url(data:font/ttf;base64,${fs.readFileSync(LAILA_TTF).toString('base64')}) format('truetype');}\n`;
  return css;
}
function dataUrl(fp) { return `data:image/webp;base64,${fs.readFileSync(fp).toString('base64')}`; }

function buildHtml(fontCss, lakeUrl, premUrl, fft) {
  const b = fft.bands[fft.peak_f];
  const rms = Math.min(0.95, fft.bass[fft.peak_f] * 0.52 + fft.mid[fft.peak_f] * 0.48);

  // Subtle hairline ticks for Editorial D (72 quiet acoustic ticks from real FFT)
  const ticks = Array.from({ length: 72 }, (_, i) => {
    const bi = Math.min(63, Math.floor((i / 72) * 64));
    const h = Math.round(4 + b[bi] * 26);
    const active = i <= 26;
    return `<span style="width:2px;height:${h}px;border-radius:1px;background:${active ? 'rgba(255,244,214,0.88)' : 'rgba(255,244,214,0.26)'}"></span>`;
  }).join('');

  return {
    A_analog_vinyl: `<!doctype html><html><head><meta charset="utf-8"/><style>${fontCss}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;overflow:hidden;background:#0F0B08;font-family:'Laila',sans-serif}
.bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 24%;filter:blur(18px) brightness(0.42) saturate(0.82);transform:scale(1.08)}
.warm{position:absolute;inset:0;background:radial-gradient(circle at 50% 48%,rgba(120,76,28,0.18),rgba(10,7,4,0.84) 72%)}
.deck{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:110px}
.vinyl{position:relative;width:620px;height:620px;border-radius:50%;
  background:
    conic-gradient(from 25deg,rgba(255,240,210,0.09),transparent 18%,transparent 48%,rgba(255,240,210,0.07) 64%,transparent 82%),
    repeating-radial-gradient(circle,#14110F 0px,#14110F 2px,#1D1814 3px,#14110F 4px);
  box-shadow:0 36px 90px rgba(0,0,0,0.82),inset 0 0 0 1px rgba(255,235,190,0.10)}
.grooves{position:absolute;inset:42px;border-radius:50%;border:1px solid rgba(255,230,180,0.08)}
.pulse{position:absolute;inset:198px;border-radius:50%;border:1.5px solid rgba(235,192,106,0.48)}
.label{position:absolute;inset:210px;border-radius:50%;overflow:hidden;border:2px solid rgba(235,192,106,0.35);box-shadow:0 0 24px rgba(0,0,0,0.65)}
.label img{width:100%;height:100%;object-fit:cover;object-position:50% 25%}
.spindle{position:absolute;left:50%;top:50%;width:16px;height:16px;border-radius:50%;transform:translate(-50%,-50%);background:#E8D2A4;box-shadow:0 0 0 4px #1B1510}
.meta{max-width:520px;color:#F8EED8}
.t{font-family:'Rozha One','Laila',serif;font-size:82px;font-weight:400;line-height:1.12;color:#FFF5DE}
.s{margin-top:14px;font-size:28px;font-weight:700;color:rgba(240,202,120,0.92)}
.line{margin-top:34px;height:1.5px;width:360px;background:rgba(255,240,205,0.22);position:relative}
.line i{display:block;height:100%;width:38%;background:#EBC46B}
.time{margin-top:10px;font:500 16px/1 -apple-system,sans-serif;letter-spacing:.12em;color:rgba(255,240,205,0.56)}
.cap{position:absolute;left:54px;top:40px;font:500 14px -apple-system,sans-serif;letter-spacing:.18em;color:rgba(255,240,205,0.58)}
</style></head><body>
<img class="bg" src="${premUrl}"/><div class="warm"></div>
<div class="cap">A · ANALOG VINYL LISTENING ROOM</div>
<div class="deck">
  <div class="vinyl">
    <div class="grooves"></div><div class="pulse"></div>
    <div class="label"><img src="${premUrl}"/></div><div class="spindle"></div>
  </div>
  <div class="meta">
    <div class="t">यमुना प्रभात</div>
    <div class="s">बंसी की मधुर धुन</div>
    <div class="line"><i></i></div>
    <div class="time">0:38 &nbsp;/&nbsp; 1:30 &nbsp;·&nbsp; 33⅓ RPM</div>
  </div>
</div></body></html>`,

    B_analog_vu_meter: `<!doctype html><html><head><meta charset="utf-8"/><style>${fontCss}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;overflow:hidden;background:#0A0806;font-family:'Laila',sans-serif}
.bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 45%;filter:brightness(0.95) contrast(1.04)}
.scrim{position:absolute;left:0;right:0;bottom:0;height:280px;background:linear-gradient(180deg,transparent,rgba(8,6,4,0.82))}
.hud{position:absolute;left:64px;right:64px;bottom:48px;display:flex;align-items:flex-end;justify-content:space-between}
.info .t{font-family:'Rozha One',serif;font-size:48px;font-weight:400;color:#FFF5DE;line-height:1.1;text-shadow:0 3px 16px rgba(0,0,0,0.8)}
.info .s{margin-top:4px;font-size:20px;font-weight:700;color:rgba(244,208,128,0.92);text-shadow:0 2px 12px rgba(0,0,0,0.85)}
.vu{width:290px;height:142px;border-radius:10px;background:rgba(20,15,10,0.72);border:1px solid rgba(242,208,136,0.32);padding:12px 16px;position:relative;overflow:hidden}
.vu-lbl{font:600 10px -apple-system,sans-serif;letter-spacing:.22em;color:rgba(255,236,192,0.58);text-align:center}
.cap{position:absolute;left:54px;top:40px;font:500 14px -apple-system,sans-serif;letter-spacing:.18em;color:rgba(255,244,218,0.82);text-shadow:0 2px 10px rgba(0,0,0,0.9)}
</style></head><body>
<img class="bg" src="${lakeUrl}"/><div class="scrim"></div>
<div class="cap">B · STUDIO ANALOG VU METER</div>
<div class="hud">
  <div class="info"><div class="t">यमुना प्रभात</div><div class="s">बंसी की मधुर धुन</div></div>
  <div class="vu">
    <div class="vu-lbl">OUTPUT · dB VU</div>
    <svg viewBox="0 0 260 112" style="width:100%;height:auto;display:block;margin-top:4px">
      <path d="M 28 96 A 118 118 0 0 1 232 96" fill="none" stroke="rgba(255,236,190,0.28)" stroke-width="1.6"/>
      <path d="M 192 52 A 118 118 0 0 1 232 96" fill="none" stroke="rgba(220,96,64,0.85)" stroke-width="2.4"/>
      <text x="26" y="78" fill="rgba(255,236,190,0.62)" font-size="10" font-family="sans-serif">-20</text>
      <text x="122" y="34" fill="rgba(255,236,190,0.72)" font-size="10" font-family="sans-serif">-3</text>
      <text x="190" y="42" fill="#E87A5A" font-size="10" font-family="sans-serif">0</text>
      <text x="224" y="78" fill="#E87A5A" font-size="10" font-family="sans-serif">+3</text>
      <!-- Real ballistic stereo needle angled straight from live FFT RMS -->
      <line x1="130" y1="126" x2="${(130 + Math.sin((-0.78 + rms * 1.18)) * 108).toFixed(1)}" y2="${(126 - Math.cos((-0.78 + rms * 1.18)) * 108).toFixed(1)}" stroke="#FFF2CC" stroke-width="2.2" stroke-linecap="round"/>
      <circle cx="130" cy="108" r="10" fill="#1C150E" stroke="rgba(242,208,136,0.45)" stroke-width="1.4"/>
    </svg>
  </div>
</div></body></html>`,

    C_temple_water_ripples: `<!doctype html><html><head><meta charset="utf-8"/><style>${fontCss}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;overflow:hidden;background:#07080F;font-family:'Laila',sans-serif}
.bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 45%;filter:brightness(0.96) contrast(1.04)}
svg{position:absolute;inset:0;width:100%;height:100%}
.cap{position:absolute;left:54px;top:40px;font:500 14px -apple-system,sans-serif;letter-spacing:.18em;color:rgba(255,244,218,0.82);text-shadow:0 2px 10px rgba(0,0,0,0.9)}
</style></head><body>
<img class="bg" src="${lakeUrl}"/>
<div class="cap">C · BEAT-TRIGGERED WATER RIPPLES (ZERO BARS)</div>
<svg viewBox="0 0 1920 1080">
  <!-- Single hairline ripples anchored directly on the Yamuna water surface around Krishna's lotus foot -->
  <ellipse cx="1276" cy="952" rx="92" ry="18" fill="none" stroke="rgba(255,244,210,0.72)" stroke-width="2"/>
  <ellipse cx="1276" cy="952" rx="185" ry="34" fill="none" stroke="rgba(255,232,175,0.46)" stroke-width="1.4"/>
  <ellipse cx="1276" cy="952" rx="295" ry="52" fill="none" stroke="rgba(255,224,158,0.24)" stroke-width="1.0"/>
  <ellipse cx="1276" cy="952" rx="420" ry="70" fill="none" stroke="rgba(255,224,158,0.11)" stroke-width="0.9"/>
</svg></body></html>`,

    D_editorial_film_bar: `<!doctype html><html><head><meta charset="utf-8"/><style>${fontCss}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;overflow:hidden;background:#08060A;font-family:'Laila',sans-serif}
.bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 45%;filter:brightness(0.97) contrast(1.04)}
.scrim{position:absolute;left:0;right:0;bottom:0;height:210px;background:linear-gradient(180deg,transparent,rgba(6,8,16,0.78))}
.bar{position:absolute;left:64px;right:64px;bottom:44px;display:flex;align-items:center;justify-content:space-between;gap:42px}
.left{white-space:nowrap}
.left .t{font-family:'Rozha One',serif;font-size:38px;font-weight:400;color:#FFF5DE;line-height:1}
.left .s{margin-top:4px;font-size:17px;font-weight:700;color:rgba(244,208,128,0.88)}
.mid{flex:1;display:flex;align-items:center;justify-content:center;gap:6px;height:36px}
.tm{font:500 15px -apple-system,sans-serif;font-variant-numeric:tabular-nums;letter-spacing:.08em;color:rgba(255,244,218,0.72);white-space:nowrap}
.cap{position:absolute;left:54px;top:40px;font:500 14px -apple-system,sans-serif;letter-spacing:.18em;color:rgba(255,244,218,0.82);text-shadow:0 2px 10px rgba(0,0,0,0.9)}
</style></head><body>
<img class="bg" src="${lakeUrl}"/><div class="scrim"></div>
<div class="cap">D · EDITORIAL FILM-SCORE WAVEFORM (APPLE MUSIC CLASSICAL STYLE)</div>
<div class="bar">
  <div class="left"><div class="t">यमुना प्रभात</div><div class="s">बंसी की मधुर धुन</div></div>
  <div class="mid">${ticks}</div>
  <div class="tm">0:38 / 1:30</div>
</div></body></html>`,
  };
}

async function main() {
  const fft = JSON.parse(fs.readFileSync(FFT_PATH, 'utf8'));
  const pages = buildHtml(loadFontCss(), dataUrl(BG_LAKE), dataUrl(BG_PREM), fft);
  const require = createRequire(import.meta.url);
  const playwright = require(path.join(ROOT, 'node_modules/playwright'));
  const browser = await playwright.chromium.launch({ args: ['--no-sandbox'] });
  const pngs = [];
  try {
    for (const [id, html] of Object.entries(pages)) {
      const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await page.setContent(html, { waitUntil: 'load' });
      await page.evaluate(() => document.fonts && document.fonts.ready);
      const png = path.join(OUT_DIR, `${id}.png`);
      const webp = path.join(OUT_DIR, `${id}.webp`);
      await page.screenshot({ path: png, type: 'png' });
      execFileSync('cwebp', ['-quiet', '-q', '88', png, '-o', webp]);
      pngs.push(png);
      await ctx.close();
      console.log(`[EDITORIAL] ${id}.webp (${(fs.statSync(webp).size / 1024).toFixed(1)} KB)`);
    }
  } finally {
    await browser.close();
  }
  const gridPng = path.join(OUT_DIR, 'editorial_4_grid.png');
  const gridWebp = path.join(OUT_DIR, 'editorial_4_grid.webp');
  execFileSync('ffmpeg', [
    '-y', '-hide_banner', '-loglevel', 'error',
    ...pngs.flatMap(p => ['-i', p]),
    '-filter_complex',
    '[0:v]scale=960:540[v0];[1:v]scale=960:540[v1];[2:v]scale=960:540[v2];[3:v]scale=960:540[v3];[v0][v1]hstack=2[r0];[v2][v3]hstack=2[r1];[r0][r1]vstack=2[out]',
    '-map', '[out]', '-frames:v', '1', gridPng,
  ]);
  execFileSync('cwebp', ['-quiet', '-q', '88', gridPng, '-o', gridWebp]);
  fs.unlinkSync(gridPng);
  for (const p of pngs) fs.unlinkSync(p);
  console.log(`[GRID] editorial_4_grid.webp`);
}
main().catch(e => { console.error(e); process.exit(1); });
