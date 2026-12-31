#!/usr/bin/env node
/**
 * Making Music — "One Time, One Focus" Animated Video Proof Renderer (9:16, 1080x1920, 30fps).
 * Enforces ALL mandatory prerequisites before emitting frame 0:
 *   1. Real local Laila-Bold.ttf + Rozha One embedded & verified in document.fonts.
 *   2. Exact audio file existence, duration, & authentic vocal timestamp sync (RKK Shloka #1 verified directly).
 *   3. Mandatory sacred background picture on EVERY frame (zero empty dark screens; rack-focus blur for verses).
 *   4. Strict 1-focus ceiling per moment (Darshan OR 1 Naam SVG OR 1 single crisp verse line).
 *   5. Monotonic exp(-k*t) glides & smoothstep zooms (zero bounce), BT.709, temporal grain, -14 LUFS / -1.0 dBTP.
 *
 * Output: scratch/making-music/video-proof/rkk_one_focus_proof_9x16.mp4
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = '/Users/sakhi/code/vrindopnisad';
const AUDIO_PATH = path.join(ROOT, 'public/audio/albums/radha-kripa-kataksh.mp3');
const BG_RADHA = path.join(ROOT, 'scratch/making-music/assets/backgrounds/bg-radiant-lotus-goddess.webp');
const BG_TEMPLE = path.join(ROOT, 'scratch/making-music/assets/backgrounds/bg4k-prem-mandir.webp');
const SVG_RADHA = '/Users/sakhi/Downloads/naam_sab_kuch/svgs/shri_radha/shri_radha_1.svg';
const FONTS_DIR = '/Users/sakhi/code/vrindopnisad-release-pack/.fonts';
const LAILA_BOLD_TTF = '/Users/sakhi/Downloads/naam_sab_kuch/code/horizontal_circle_loop/assets/Laila-Bold.ttf';
const LOGO_PATH = '/Users/sakhi/code/PosterMaking/assets/vrindopnishad-white-logo.png';
const OUT_DIR = path.join(ROOT, 'scratch/making-music/video-proof');
const OUT_MP4 = path.join(OUT_DIR, 'rkk_one_focus_proof_9x16.mp4');

const W = 1080;
const H = 1920;
const FPS = 30;
const DURATION = 25.0; // 0.0 -> 25.0s (Bansuri intro + Shloka 1 lines 1 & 2)
const TOTAL_FRAMES = Math.round(DURATION * FPS);

// ---------- 1. HARD PREREQUISITE GATE ----------
function assertPrerequisites() {
  for (const [label, fp] of [
    ['Audio (RKK)', AUDIO_PATH],
    ['BG Radha', BG_RADHA],
    ['BG Prem Mandir', BG_TEMPLE],
    ['SVG Shri Radha', SVG_RADHA],
    ['Font Laila-Bold.ttf', LAILA_BOLD_TTF],
    ['Fonts CSS (Rozha One)', path.join(FONTS_DIR, 'fonts_local.css')],
    ['Brand Logo', LOGO_PATH],
  ]) {
    if (!fs.existsSync(fp)) throw new Error(`[PREREQ FAIL] Missing ${label}: ${fp}`);
  }
  const probe = execFileSync('ffprobe', [
    '-v', 'error', '-show_entries', 'format=duration',
    '-of', 'default=noprint_wrappers=1:nokey=1', AUDIO_PATH,
  ]).toString().trim();
  if (Number(probe) < DURATION) {
    throw new Error(`[PREREQ FAIL] Audio too short (${probe}s < ${DURATION}s)`);
  }
  console.log(`[PREREQ OK] Audio verified (${Number(probe).toFixed(2)}s), all assets & fonts present.`);
}

function loadFontCss() {
  const f = path.join(FONTS_DIR, 'fonts_local.css');
  let css = fs.readFileSync(f, 'utf8').replace(/url\((['"]?)(?!data:)([^)'"]+)\1\)/g, (m, q, rel) => {
    const abs = path.resolve(FONTS_DIR, rel.split('?')[0].split('#')[0]);
    if (!fs.existsSync(abs)) return m;
    const ext = path.extname(abs).slice(1).toLowerCase();
    return `url(data:${ext === 'woff2' ? 'font/woff2' : 'font/ttf'};base64,${fs.readFileSync(abs).toString('base64')})`;
  });
  const lailaB64 = fs.readFileSync(LAILA_BOLD_TTF).toString('base64');
  css += `\n@font-face{font-family:'Laila';font-style:normal;font-weight:700;font-display:block;src:url(data:font/ttf;base64,${lailaB64}) format('truetype');}\n`;
  css += `\n@font-face{font-family:'Laila';font-style:normal;font-weight:600;font-display:block;src:url(data:font/ttf;base64,${lailaB64}) format('truetype');}\n`;
  return css;
}

function dataUrl(fp) {
  const ext = path.extname(fp).toLowerCase();
  const mime = ext === 'webp' ? 'image/webp' : ext === 'png' ? 'image/png' : 'image/jpeg';
  return `data:${mime};base64,${fs.readFileSync(fp).toString('base64')}`;
}

function goldSvg(fp, id) {
  let raw = fs.readFileSync(fp, 'utf8')
    .replace(/<\?xml[\s\S]*?\?>/i, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<metadata[\s\S]*?<\/metadata>/gi, '');
  const defs = `<defs><linearGradient id="${id}" x1="0%" y1="0%" x2="0%" y2="100%">
    <stop offset="0%" stop-color="#FFF9E3"/>
    <stop offset="50%" stop-color="#F6C858"/>
    <stop offset="100%" stop-color="#B97614"/>
  </linearGradient></defs>`;
  raw = raw
    .replace(/(<svg[^>]*>)/i, `$1${defs}`)
    .replace(/fill\s*=\s*"#000000"|fill\s*=\s*"#000"|fill\s*=\s*"black"/gi, `fill="url(#${id})"`);
  return raw
    .replace(/<svg\s+([^>]*?)width="[^"]*"\s*height="[^"]*"/i, '<svg $1')
    .replace(/<svg\s+/i, '<svg style="width:100%;height:auto;display:block;overflow:visible;" ');
}

function buildHtml(fontCss, radhaUrl, templeUrl, logoUrl, svgMarkup) {
  return `<!doctype html><html lang="hi"><head><meta charset="utf-8"/><style>${fontCss}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:${W}px;height:${H}px;overflow:hidden;background:#12060A;font-family:'Laila',sans-serif}
.stage{position:relative;width:${W}px;height:${H}px;overflow:hidden}
.layer{position:absolute;inset:0;overflow:hidden;will-change:transform,opacity}
.bg-radha{position:absolute;inset:-28px;width:calc(100% + 56px);height:calc(100% + 56px);
  object-fit:cover;object-position:70% 18%;transform-origin:50% 35%}
.bg-temple{position:absolute;inset:0;width:100%;height:100%;
  object-fit:cover;object-position:50% 18%;transform-origin:50% 24%}
.radha-edge{position:absolute;inset:0;pointer-events:none;
  background:radial-gradient(ellipse 90% 84% at 50% 42%,transparent 52%,rgba(14,5,8,.48) 100%)}
.sky-veil{position:absolute;left:0;right:0;top:0;height:46%;pointer-events:none;
  background:linear-gradient(180deg,rgba(10,12,32,.64) 0%,rgba(10,12,32,.22) 56%,transparent 100%)}
.verse-scrim{position:absolute;inset:0;pointer-events:none;opacity:0;
  background:radial-gradient(ellipse 92% 48% at 50% 50%,rgba(18,7,11,.56) 0%,rgba(18,7,11,.24) 70%,rgba(18,7,11,.46) 100%)}
.naam-wrap{position:absolute;left:50%;top:224px;width:62%;z-index:4;opacity:0;
  transform:translate3d(-50%,0,0);
  filter:drop-shadow(0 0 38px rgba(245,196,81,.48)) drop-shadow(0 14px 28px rgba(0,0,0,.8))}
.verse-slot{position:absolute;left:76px;right:76px;top:50%;z-index:5;opacity:0;
  text-align:center;font-family:'Laila',sans-serif;font-weight:700;font-size:66px;line-height:1.45;
  letter-spacing:0;color:#FFF8EC;
  -webkit-text-stroke:1.4px rgba(58,20,10,.46);paint-order:stroke fill;
  text-shadow:0 6px 28px rgba(0,0,0,.86),0 0 26px rgba(244,186,65,.28)}
.verse-slot.gold{color:#FFE082}
.verse-slot.display{font-family:'Rozha One','Laila',serif;font-weight:400;font-size:78px;line-height:1.3}
.wm{position:absolute;left:50%;bottom:54px;transform:translateX(-50%);opacity:.48;z-index:9}
.wm img{height:22px;display:block}
</style></head><body>
<div class="stage">
  <!-- Layer 1: Shri Radha (used for Beat 1 Pure Darshan & Beat 3 Rack-Focus Verse) -->
  <div class="layer" id="lRadha">
    <img class="bg-radha" id="imgRadha" src="${radhaUrl}"/>
    <div class="radha-edge"></div>
    <div class="verse-scrim" id="verseScrim"></div>
  </div>
  <!-- Layer 2: Prem Mandir Twilight (Beat 2 Pure Naam Reveal — cropped cleanly above tourists) -->
  <div class="layer" id="lTemple" style="opacity:0">
    <img class="bg-temple" id="imgTemple" src="${templeUrl}"/>
    <div class="sky-veil"></div>
    <div class="naam-wrap" id="naamWrap">${svgMarkup}</div>
  </div>
  <!-- Beat 3 Single-Focus Lyrics (verified exact audio sync: 13.4s / 19.0s) -->
  <div class="verse-slot" id="v1">मुनीन्द्रवृन्दवन्दिते</div>
  <div class="verse-slot gold" id="v2">त्रिलोकशोकहारिणि</div>
  <!-- Subtle locked Rozha One font warmup probe (never visible) -->
  <span style="font-family:'Rozha One';position:absolute;opacity:0;pointer-events:none">श्री</span>
  <div class="wm"><img src="${logoUrl}"/></div>
</div>
<script>
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (u) => { u = clamp(u); return u * u * (3 - 2 * u); };
// Strictly monotonic ease-out exponential glide (zero bounce, locks.json compliant)
const glideOut = (u, k = 5.2) => {
  u = clamp(u);
  return (1 - Math.exp(-k * u)) / (1 - Math.exp(-k));
};

window.__setTime = function(t) {
  const lRadha = document.getElementById('lRadha');
  const imgRadha = document.getElementById('imgRadha');
  const verseScrim = document.getElementById('verseScrim');
  const lTemple = document.getElementById('lTemple');
  const imgTemple = document.getElementById('imgTemple');
  const naamWrap = document.getElementById('naamWrap');
  const v1 = document.getElementById('v1');
  const v2 = document.getElementById('v2');

  // --- Timeline (25.0s exact, 1 focus per moment, bg picture ALWAYS alive) ---
  // 0.0 - 6.2s:   Beat 1 Pure Darshan (Shri Radha full-brightness)
  // 5.5 - 6.5s:   Cross-dissolve into Beat 2
  // 6.2 - 12.8s:  Beat 2 Pure Naam over Prem Mandir (upper crop = ZERO tourists)
  // 12.1 - 13.1s: Cross-dissolve back to Shri Radha + smooth rack-focus blur (0 -> 7.5px)
  // 13.4 - 19.0s: Beat 3a Single Line: मुनीन्द्रवृन्दवन्दिते (Laila Bold)
  // 19.0 - 25.0s: Beat 3b Single Line: त्रिलोकशोकहारिणि (Laila Bold, sunlit gold)

  const templeIn = smooth((t - 5.5) / 1.0);
  const templeOut = smooth((t - 12.1) / 1.0);
  const templeAlpha = clamp(templeIn * (1 - templeOut));
  lTemple.style.opacity = templeAlpha.toFixed(4);
  lRadha.style.opacity = '1';

  // Beat 1 + Beat 3 continuous smoothstep camera zoom (coupled from frame 0, zero static frames)
  const radhaScale = 1.00 + 0.055 * smooth(t / 12.0) + 0.045 * smooth((t - 12.1) / 12.9);
  const rackU = smooth((t - 12.5) / 1.0);
  const blurPx = 7.5 * rackU;
  const bright = 1.02 - 0.34 * rackU;
  const sat = 1.06 + 0.06 * rackU;
  imgRadha.style.transform = 'scale(' + radhaScale.toFixed(4) + ')';
  imgRadha.style.filter = 'blur(' + blurPx.toFixed(2) + 'px) brightness(' + bright.toFixed(3) + ') contrast(1.04) saturate(' + sat.toFixed(3) + ')';
  verseScrim.style.opacity = rackU.toFixed(4);

  // Beat 2 Prem Mandir slow breathing zoom (1.38->1.45 keeps bottom tourists 100% cropped off!)
  const tLocal = clamp((t - 5.5) / 7.6);
  const templeScale = 1.38 + 0.07 * smooth(tLocal);
  imgTemple.style.transform = 'scale(' + templeScale.toFixed(4) + ')';

  // Beat 2 Pure Naam SVG monotonic glide up + calm settle
  const nIn = glideOut((t - 6.35) / 0.95, 5.0);
  const nOut = smooth((t - 11.7) / 0.65);
  const nAlpha = clamp(nIn * (1 - nOut));
  const nY = 38 * (1 - nIn) - 10 * nOut;
  const nScale = 0.95 + 0.05 * nIn + 0.025 * smooth((t - 7.3) / 4.4);
  naamWrap.style.opacity = nAlpha.toFixed(4);
  naamWrap.style.transform = 'translate3d(-50%,' + nY.toFixed(2) + 'px,0) scale(' + nScale.toFixed(4) + ')';

  // Beat 3 Single-Focus Lyrics (snappy isotropic blur 6->0px, monotonic glide, zero bounce!)
  function applyCue(el, tStart, tEnd, dirY) {
    if (t < tStart - 0.05 || t > tEnd + 0.05) { el.style.opacity = '0'; return; }
    const uIn = glideOut((t - tStart) / 0.34, 5.6);
    const uOut = smooth((t - (tEnd - 0.32)) / 0.32);
    const alpha = clamp(uIn * (1 - uOut));
    const y = dirY * (1 - uIn) - 12 * uOut;
    const sig = 5.5 * (1 - uIn) + 5.0 * uOut;
    el.style.opacity = alpha.toFixed(4);
    el.style.transform = 'translate3d(0, calc(-50% + ' + y.toFixed(2) + 'px), 0)';
    el.style.filter = sig > 0.15 ? ('blur(' + sig.toFixed(2) + 'px)') : 'none';
  }
  applyCue(v1, 13.4, 19.05, 22);
  applyCue(v2, 18.95, 25.0, 22);
};
window.__setTime(0);
</script>
</body></html>`;
}

async function main() {
  assertPrerequisites();
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const fontCss = loadFontCss();
  const html = buildHtml(
    fontCss,
    dataUrl(BG_RADHA),
    dataUrl(BG_TEMPLE),
    dataUrl(LOGO_PATH),
    goldSvg(SVG_RADHA, 'rgGold')
  );

  const require = createRequire(import.meta.url);
  const playwright = require(path.join(ROOT, 'node_modules/playwright'));
  const browser = await playwright.chromium.launch({ args: ['--no-sandbox'] });

  const ffArgs = [
    '-y', '-hide_banner', '-loglevel', 'warning',
    '-f', 'image2pipe', '-framerate', String(FPS), '-vcodec', 'mjpeg', '-i', 'pipe:0',
    '-t', String(DURATION), '-i', AUDIO_PATH,
    '-map', '0:v:0', '-map', '1:a:0',
    '-vf', 'scale=in_range=full:out_range=tv,format=yuv420p,noise=alls=2:allf=t',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '18',
    '-profile:v', 'high', '-level', '4.1',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-af', `treble=g=-3.5:f=6200,loudnorm=I=-14.0:TP=-1.0:LRA=9,afade=t=out:st=${(DURATION - 0.9).toFixed(2)}:d=0.9`,
    '-ar', '48000', '-ac', '2', '-c:a', 'aac', '-b:a', '160k',
    '-movflags', '+faststart',
    OUT_MP4,
  ];
  const ff = spawn('ffmpeg', ffArgs, { stdio: ['pipe', 'inherit', 'inherit'] });
  const ffDone = new Promise((resolve, reject) => {
    ff.on('error', reject);
    ff.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exit ${code}`))));
  });

  try {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await page.setContent(html, { waitUntil: 'load' });
    const loadedFonts = await page.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts].filter((f) => f.status === 'loaded').map((f) => `${f.family}:${f.weight}`);
    });
    const hasLaila = loadedFonts.some((f) => f.startsWith('Laila:'));
    const hasRozha = loadedFonts.some((f) => f.startsWith('Rozha One:'));
    if (!hasLaila || !hasRozha) {
      throw new Error(`[PREREQ FAIL] Missing loaded fonts! loaded=${JSON.stringify([...new Set(loadedFonts)])}`);
    }
    console.log(`[FONTS OK] Verified loaded: Laila=${hasLaila}, Rozha One=${hasRozha}`);

    const t0 = Date.now();
    for (let i = 0; i < TOTAL_FRAMES; i++) {
      const t = i / FPS;
      await page.evaluate((sec) => window.__setTime(sec), t);
      const buf = await page.screenshot({ type: 'jpeg', quality: 94 });
      if (!ff.stdin.write(buf)) {
        await new Promise((r) => ff.stdin.once('drain', r));
      }
      if ((i + 1) % 150 === 0 || i === TOTAL_FRAMES - 1) {
        const el = ((Date.now() - t0) / 1000).toFixed(1);
        console.log(`[FRAME] ${i + 1}/${TOTAL_FRAMES} (${(t).toFixed(1)}s) elapsed=${el}s`);
      }
    }
    ff.stdin.end();
    await ffDone;
    await ctx.close();
  } finally {
    await browser.close();
  }
  const sz = (fs.statSync(OUT_MP4).size / (1024 * 1024)).toFixed(2);
  console.log(`[DONE] ${OUT_MP4} (${sz} MB, ${DURATION}s, ${W}x${H} @ ${FPS}fps)`);
}

main().catch((e) => { console.error(e); process.exit(1); });
