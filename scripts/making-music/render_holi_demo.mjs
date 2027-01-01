#!/usr/bin/env node
/**
 * Vaani Demo 6 — Braj Holi & Rasiya Living Phag Edition (16s, 1920x1080 @ 30fps, BT.709).
 * Audio: w8c-04-aaj-biraj-mein-hori-huranga-dhamal.mp3 (0..16s, real "आज बिरज में होरी रे रसिया॥")
 * Visual: Real smiling Shri Radha Vallabh Lal Ji (bg-radha-vallabh-laal.webp) in magenta-marigold
 *         ambient color-world + spinning LP + gentle floating rose/gulal petals + REAL FFT hairline ticks
 *         + live borderless Laila Bold Devanagari lyrics!
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = '/Users/sakhi/Code/vrindopnisad';
const BG = path.join(ROOT, 'scratch/making-music/assets/backgrounds');
const SVG_ROOT = '/Users/sakhi/Downloads/naam_sab_kuch/svgs';
const LAILA = '/Users/sakhi/Downloads/naam_sab_kuch/code/horizontal_circle_loop/assets/Laila-Bold.ttf';
const FONTS_DIR = '/Users/sakhi/code/vrindopnisad-release-pack/.fonts';
const LOGO = '/Users/sakhi/Code/PosterMaking/assets/vrindopnishad-white-logo.png';
const AUDIO = path.join(ROOT, 'public/audio/braj-rasiya-mahadhamal/w8c-04-aaj-biraj-mein-hori-huranga-dhamal.mp3');
const OUT_DIR = '/Users/sakhi/Downloads/VAANI_GROWTH_WAVE_1/06_Video_Style_Demos';
const OUT_MP4 = path.join(OUT_DIR, 'demo_braj_holi_16s.mp4');
const FFT_JSON = '/Users/sakhi/Downloads/VAANI_GROWTH_WAVE_1/_work/fft_holi_demo.json';

const W = 1920, H = 1080, FPS = 30, DUR = 16.0;
const NFRAMES = Math.round(DUR * FPS);

// 1. Real 48 kHz Hann FFT via ~/naam-env numpy (36 bands per frame, cached!)
if (!fs.existsSync(FFT_JSON)) {
  console.log('[1/3] Computing real 48 kHz FFT for w8c-04 Holi (0..16s)...');
  execFileSync('/Users/sakhi/naam-env/bin/python', ['-c', `
import subprocess, json, numpy as np
sr = 48000; fps = ${FPS}; dur = ${DUR}; n_bands = 36
raw = subprocess.check_output(['ffmpeg','-v','error','-ss','0','-t',str(dur),'-i',${JSON.stringify(AUDIO)},'-ac','1','-ar',str(sr),'-f','f32le','-'])
sig = np.frombuffer(raw, dtype=np.float32)
hop = sr // fps; win_n = 2048; hann = np.hanning(win_n)
edges = np.geomspace(50, 7500, n_bands + 1)
freqs = np.fft.rfftfreq(win_n, 1.0/sr)
bins = [np.where((freqs >= edges[i]) & (freqs < edges[i+1]))[0] for i in range(n_bands)]
frames = []; prev = np.zeros(n_bands); bass_prev = 0.0
for fi in range(${NFRAMES}):
    s0 = fi * hop
    chunk = sig[s0:s0+win_n]
    if len(chunk) < win_n: chunk = np.pad(chunk, (0, win_n - len(chunk)))
    mag = np.abs(np.fft.rfft(chunk * hann))
    b = np.array([mag[idx].mean() if len(idx) else 0.0 for idx in bins])
    b = np.log1p(b * 0.25)
    # asymmetric liquid attack/release
    cur = np.where(b > prev, prev*0.42 + b*0.58, prev*0.80 + b*0.20)
    prev = cur
    bass = float(cur[:5].mean())
    bass_prev = bass_prev*0.65 + bass*0.35
    frames.append({'b': [round(float(x), 3) for x in cur], 'bass': round(bass_prev, 3)})
mx = max(max(f['b']) for f in frames) or 1.0
bmx = max(f['bass'] for f in frames) or 1.0
for f in frames:
    f['b'] = [round(x/mx, 3) for x in f['b']]
    f['bass'] = round(f['bass']/bmx, 3)
json.dump(frames, open(${JSON.stringify(FFT_JSON)},'w'))
`]);
}
const fft = JSON.parse(fs.readFileSync(FFT_JSON, 'utf8'));

const require = createRequire(import.meta.url);
const playwright = require(path.join(ROOT, 'node_modules/playwright'));

let fontCss = fs.readFileSync(path.join(FONTS_DIR, 'fonts_local.css'), 'utf8')
  .replace(/url\((['"]?)(?!data:)([^)'"]+)\1\)/g, (m, q, rel) => {
    const abs = path.resolve(FONTS_DIR, rel.split('?')[0].split('#')[0]);
    if (!fs.existsSync(abs)) return m;
    return `url(data:font/${path.extname(abs).slice(1)};base64,${fs.readFileSync(abs).toString('base64')})`;
  });
fontCss += `\n@font-face{font-family:'Laila';src:url(data:font/ttf;base64,${fs.readFileSync(LAILA).toString('base64')}) format('truetype');font-weight:700;font-display:block;}\n`;
const uri = (p) => `data:image/${path.extname(p).slice(1).toLowerCase() === 'jpg' ? 'jpeg' : path.extname(p).slice(1).toLowerCase()};base64,${fs.readFileSync(p).toString('base64')}`;

function goldSvg(rel, id) {
  let raw = fs.readFileSync(path.join(SVG_ROOT, rel), 'utf8')
    .replace(/<\?xml[\s\S]*?\?>/i, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<metadata[\s\S]*?<\/metadata>/gi, '');
  const defs = `<defs><linearGradient id="${id}" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#FFF8DF"/><stop offset="48%" stop-color="#FFDE59"/><stop offset="100%" stop-color="#E68A1E"/></linearGradient></defs>`;
  raw = raw.replace(/(<svg[^>]*>)/i, `$1${defs}`).replace(/fill\s*=\s*"(?:#000000|#000|black)"/gi, `fill="url(#${id})"`);
  raw = raw.replace(/<svg\s+([^>]*?)width="[^"]*"\s*height="[^"]*"/i, '<svg $1');
  raw = raw.replace(/<svg\s+/i, '<svg style="width:100%;height:auto;display:block;overflow:visible;" ');
  return raw;
}

// Verified w8c-04 lyrics from 96-aaj-biraj-mein-hori-huranga-dhamal.srt
const LYRICS = [
  { t0: 3.6, t1: 8.2, line: 'आज बिरज में होरी रे रसिया॥' },
  { t0: 8.6, t1: 16.0, line: 'आज बिरज में होरी रे रसिया॥' },
];

const PETALS = Array.from({ length: 18 }, (_, i) => ({
  x: (i * 113 + 60) % 1920,
  y0: (i * 179) % 1080,
  sz: 12 + (i % 4) * 7,
  sp: 34 + (i % 5) * 14,
  sw: 28 + (i % 3) * 18,
  col: i % 3 === 0 ? 'rgba(255,105,165,0.52)' : i % 3 === 1 ? 'rgba(255,204,72,0.44)' : 'rgba(255,142,188,0.40)',
  rot: (i * 47) % 360,
}));

const html = `<!doctype html><html><head><meta charset="utf-8"><style>${fontCss}
  *{box-sizing:border-box;margin:0;padding:0}
  body{width:${W}px;height:${H}px;overflow:hidden;background:#260414;position:relative;color:#FFF5DE}
  .bgblur{position:absolute;inset:-40px;width:2000px;height:1160px;object-fit:cover;filter:blur(52px) brightness(0.36) saturate(1.42);transform:scale(1.08)}
  .glow{position:absolute;left:260px;top:80px;width:900px;height:900px;background:radial-gradient(circle,rgba(255,112,168,0.22) 0%,rgba(255,190,64,0.10) 46%,rgba(0,0,0,0) 74%)}
  .petal{position:absolute;border-radius:55% 12% 55% 55%;pointer-events:none}
  .lp{position:absolute;left:386px;top:230px;width:600px;height:600px;border-radius:50%;
    background:repeating-radial-gradient(circle at center,#12090d 0px,#12090d 3px,#1e1116 4px,#150b10 6px);
    box-shadow:0 36px 96px rgba(0,0,0,0.72),inset 0 0 0 2px rgba(255,220,160,0.14);}
  .lpSheen{position:absolute;inset:0;border-radius:50%;background:conic-gradient(from 40deg,rgba(255,255,255,0) 0deg,rgba(255,216,180,0.14) 50deg,rgba(255,255,255,0) 110deg,rgba(255,168,200,0.10) 220deg,rgba(255,255,255,0) 290deg)}
  .lpLabel{position:absolute;left:50%;top:50%;width:210px;height:210px;transform:translate(-50%,-50%);border-radius:50%;overflow:hidden;border:4px solid #F2C95E;box-shadow:0 0 24px rgba(0,0,0,0.7)}
  .lpLabel img{width:100%;height:100%;object-fit:cover;object-position:50% 24%}
  .spindle{position:absolute;left:50%;top:50%;width:16px;height:16px;transform:translate(-50%,-50%);border-radius:50%;background:#12060b;border:2px solid #FFE288}
  .sleeve{position:absolute;left:110px;top:230px;width:540px;height:600px;border-radius:18px;overflow:hidden;box-shadow:26px 34px 86px rgba(0,0,0,0.78),0 0 0 1px rgba(255,230,190,0.22)}
  .sleeve img{width:100%;height:100%;object-fit:cover;object-position:52% 18%;filter:contrast(1.06) saturate(1.16)}
  .right{position:absolute;left:1080px;top:0;bottom:0;width:720px;display:flex;flex-direction:column;justify-content:center;gap:22px}
  .kicker{font-family:'Laila',serif;font-weight:700;font-size:24px;color:#FFE284;letter-spacing:0;opacity:0.92}
  .svgw{width:460px;filter:drop-shadow(0 12px 30px rgba(0,0,0,0.65))}
  .lyric{font-family:'Laila',serif;font-weight:700;font-size:50px;line-height:1.25;color:#FFF8E8;letter-spacing:0;min-height:126px;text-shadow:0 6px 26px rgba(0,0,0,0.85)}
  .bars{display:flex;align-items:center;gap:6px;height:44px}
  .bars i{display:block;width:3.5px;height:6px;border-radius:3px;background:linear-gradient(180deg,#FFF3BE,#F5B942)}
  .barline{height:2px;width:100%;background:rgba(255,236,190,0.18);border-radius:2px;overflow:hidden;margin-top:6px}
  .barline b{display:block;height:100%;width:0%;background:linear-gradient(90deg,#FF80B2,#FFE26B)}
  .tm{display:flex;justify-content:space-between;font-family:-apple-system,sans-serif;font-size:18px;font-variant-numeric:tabular-nums;color:rgba(255,238,200,0.66);margin-top:8px}
  .crest{position:absolute;left:54px;top:46px;width:42px;height:42px;opacity:0.82}
</style></head><body>
  <img class="bgblur" id="bgb" src="${uri(path.join(BG,'bg-radha-vallabh-laal.webp'))}"/>
  <div class="glow" id="gl"></div>
  <div id="petals">${PETALS.map((p,i)=>`<div class="petal" id="pt${i}" style="width:${p.sz}px;height:${p.sz}px;background:${p.col};filter:blur(${p.sz>18?4:2}px)"></div>`).join('')}</div>
  <div class="lp" id="lp"><div class="lpSheen"></div><div class="lpLabel"><img src="${uri(path.join(BG,'darshan-hq-25-55560308220.webp'))}"/></div><div class="spindle"></div></div>
  <div class="sleeve"><img src="${uri(path.join(BG,'bg-radha-vallabh-laal.webp'))}"/></div>
  <div class="right">
    <div class="kicker">ब्रज होली धमाल · 01 / 12</div>
    <div class="svgw">${goldSvg('holi_rasiya/holi_rasiya_1.svg','dh1')}</div>
    <div class="lyric" id="lyr">आज बिरज में होरी रे रसिया॥</div>
    <div class="bars" id="bars">${Array.from({length:36},()=>'<i></i>').join('')}</div>
    <div><div class="barline"><b id="prog"></b></div><div class="tm"><span id="cur">0:00</span><span>3:37</span></div></div>
  </div>
  <img class="crest" src="${uri(LOGO)}"/>
  <script>
    const PETALS = ${JSON.stringify(PETALS)};
    const LYRICS = ${JSON.stringify(LYRICS)};
    const lp = document.getElementById('lp');
    const gl = document.getElementById('gl');
    const lyr = document.getElementById('lyr');
    const prog = document.getElementById('prog');
    const cur = document.getElementById('cur');
    const bars = Array.from(document.querySelectorAll('#bars i'));
    window.setFrame = (t, frameData) => {
      lp.style.transform = 'rotate(' + (t * 28).toFixed(2) + 'deg)';
      gl.style.opacity = (0.72 + frameData.bass * 0.45).toFixed(3);
      gl.style.transform = 'scale(' + (1 + frameData.bass * 0.045).toFixed(3) + ')';
      for (let i = 0; i < bars.length; i++) {
        const h = Math.max(4, Math.round(44 * (0.12 + 0.88 * frameData.b[i])));
        bars[i].style.height = h + 'px';
      }
      for (let i = 0; i < PETALS.length; i++) {
        const p = PETALS[i];
        const y = (p.y0 + t * p.sp) % 1160 - 40;
        const x = p.x + Math.sin(t * 0.9 + i) * p.sw;
        const el = document.getElementById('pt' + i);
        el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) rotate(' + (p.rot + t * 22).toFixed(1) + 'deg)';
      }
      const active = LYRICS.find(l => t >= l.t0 && t <= l.t1);
      if (active) {
        const fade = Math.min(1, (t - active.t0) / 0.6);
        lyr.style.opacity = fade.toFixed(2);
        lyr.style.transform = 'translateY(' + ((1 - fade) * 10).toFixed(1) + 'px)';
        lyr.textContent = active.line;
      } else {
        lyr.style.opacity = '0.38';
        lyr.style.transform = 'translateY(0px)';
        lyr.textContent = 'आज बिरज में होरी रे रसिया॥';
      }
      prog.style.width = ((t / 217.6) * 100).toFixed(2) + '%';
      const s = Math.floor(t);
      cur.textContent = Math.floor(s/60) + ':' + String(s%60).padStart(2,'0');
    };
  </script>
</body></html>`;

async function run() {
  console.log('[2/3] Launching Playwright Chromium & streaming 480 frames -> ffmpeg BT.709...');
  const browser = await playwright.chromium.launch({ args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);

  const ff = spawn('ffmpeg', [
    '-v', 'error', '-y',
    '-f', 'image2pipe', '-vcodec', 'png', '-framerate', String(FPS), '-i', '-',
    '-ss', '0', '-t', String(DUR), '-i', AUDIO,
    '-vf', 'noise=alls=2:allf=t,format=yuv420p',
    '-af', 'loudnorm=I=-14.0:TP=-1.2:LRA=11,alimiter=limit=0.84:level=false,aresample=48000',
    '-c:v', 'h264_videotoolbox', '-b:v', '4200k', '-profile:v', 'high',
    '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart',
    OUT_MP4,
  ]);
  ff.stderr.on('data', d => process.stderr.write(d));

  for (let i = 0; i < NFRAMES; i++) {
    const t = i / FPS;
    await page.evaluate(([tt, fd]) => window.setFrame(tt, fd), [t, fft[i]]);
    const buf = await page.screenshot({ type: 'png' });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (i === 180) {
      const tmpMid = path.join('/Users/sakhi/Downloads/VAANI_GROWTH_WAVE_1/_work', 'd_holi.png');
      fs.writeFileSync(tmpMid, buf);
      execFileSync('/opt/homebrew/bin/cwebp', ['-quiet', '-q', '88', tmpMid, '-o', path.join(OUT_DIR, 'demo_braj_holi_16s_mid.webp')]);
      execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', tmpMid, '-q:v', '2', '/Users/sakhi/Downloads/VAANI_GROWTH_WAVE_1/_work/d_holi.jpg']);
      fs.unlinkSync(tmpMid);
    }
    if (i % 120 === 0) console.log(`  frame ${i}/${NFRAMES}`);
  }
  ff.stdin.end();
  await new Promise((res, rej) => ff.on('close', c => c === 0 ? res() : rej(new Error('ffmpeg exit ' + c))));
  await ctx.close();
  await browser.close();
  console.log(`[3/3] ✓ DONE -> ${OUT_MP4} (${(fs.statSync(OUT_MP4).size/1048576).toFixed(1)} MB)`);
}
run().catch(e => { console.error(e); process.exit(1); });
