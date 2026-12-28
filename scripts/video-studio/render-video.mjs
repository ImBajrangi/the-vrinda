#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn, execFileSync } from 'node:child_process';
import { chromium } from 'playwright';

const REPO_ROOT = '/Users/sakhi/code/vrindopnisad';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
};

function printHelp() {
  console.log(`Vrindopnishad Production Video Studio

Usage:
  node scripts/video-studio/render-video.mjs --recipe <path> --out <mp4> [options]

Options:
  --recipe <path>       Path to JSON recipe file (required)
  --out <path>          Output MP4 path (required unless --srt-only)
  --srt <path>          Output SRT path (default: <out-basename>.srt)
  --srt-only            Generate only the .srt subtitle file from recipe cues and exit
  --aspect <16:9|9:16>  Override recipe aspect ratio (1920x1080 or 1080x1920)
  --help                Show this help message
`);
}

function parseArgs(argv) {
  const args = { srtOnly: false };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--help' || k === '-h') args.help = true;
    else if (k === '--srt-only') args.srtOnly = true;
    else if (k === '--recipe') args.recipe = argv[++i];
    else if (k === '--out') args.out = argv[++i];
    else if (k === '--srt') args.srt = argv[++i];
    else if (k === '--aspect') args.aspect = argv[++i];
  }
  return args;
}

function formatSrtTime(sec) {
  const totalMs = Math.max(0, Math.round(sec * 1000));
  const hrs = Math.floor(totalMs / 3600000);
  const mins = Math.floor((totalMs % 3600000) / 60000);
  const secs = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  return (
    String(hrs).padStart(2, '0') + ':' +
    String(mins).padStart(2, '0') + ':' +
    String(secs).padStart(2, '0') + ',' +
    String(ms).padStart(3, '0')
  );
}

function buildSrtFromRecipe(recipe) {
  const cues = Array.isArray(recipe.cues) ? recipe.cues : [];
  if (cues.length === 0) return '';
  return cues
    .map((cue, idx) => {
      const start = formatSrtTime(Number(cue.startSec));
      const end = formatSrtTime(Number(cue.endSec));
      const lines = [cue.devanagari, cue.english].filter(Boolean).join('\n');
      return `${idx + 1}\n${start} --> ${end}\n${lines}\n`;
    })
    .join('\n');
}

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      let filePath = path.join(REPO_ROOT, urlPath);
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        const publicPath = path.join(REPO_ROOT, 'public', urlPath);
        if (fs.existsSync(publicPath) && !fs.statSync(publicPath).isDirectory()) {
          filePath = publicPath;
        } else {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, port });
    });
  });
}

function resolveAssetPath(raw) {
  if (!raw) return null;
  const cleaned = raw.replace(/^\/+/, '');
  const candidates = [
    path.isAbsolute(raw) ? raw : null,
    path.join(REPO_ROOT, cleaned),
    path.join(REPO_ROOT, 'public', cleaned),
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p)) || null;
}

function buildAudioArgs(audioSpec, duration) {
  if (!audioSpec) return [];
  const trackList = [];
  if (Array.isArray(audioSpec.tracks)) trackList.push(...audioSpec.tracks);
  else {
    // Only play the song's authentic primary track — never inject synthetic intro bells/chimes
    if (audioSpec.primaryTrack) trackList.push(audioSpec.primaryTrack);
  }
  const resolved = trackList
    .map((tr) => ({ ...tr, resolvedPath: resolveAssetPath(tr.path || tr.src || tr.file) }))
    .filter((tr) => tr.resolvedPath);
  if (resolved.length === 0) return [];

  const inputs = [];
  const filters = [];
  const mixLabels = [];
  let inputIdx = 1;

  for (let i = 0; i < resolved.length; i++) {
    const tr = resolved[i];
    const startOffset = Number(tr.trackStartOffsetSeconds ?? 0);
    const tStart = Number(tr.timelineStartSeconds ?? 0);
    const tEnd = Number(tr.timelineEndSeconds ?? duration);
    const segDur = Math.max(0.2, Math.min(duration - tStart, tEnd - tStart));
    const gain = Number(tr.gain ?? 0.90);
    const fadeIn = Number(tr.fadeInSeconds ?? 0.8);
    const fadeOut = Number(tr.fadeOutSeconds ?? 1.8);
    const fadeOutStart = Math.max(0, segDur - fadeOut);
    const delayMs = Math.max(0, Math.round(tStart * 1000));
    const label = `a_tr_${i}`;

    inputs.push('-ss', String(startOffset), '-t', String(segDur), '-i', tr.resolvedPath);
    const chain = [
      `afade=t=in:st=0:d=${fadeIn}`,
      `afade=t=out:st=${fadeOutStart.toFixed(2)}:d=${fadeOut}`,
      `volume=${gain}`,
    ];
    if (delayMs > 0) chain.push(`adelay=${delayMs}|${delayMs}`);
    chain.push(`apad=whole_dur=${duration}`);
    filters.push(`[${inputIdx}:a]${chain.join(',')}[${label}]`);
    mixLabels.push(`[${label}]`);
    inputIdx++;
  }

  if (mixLabels.length > 1) {
    filters.push(`${mixLabels.join('')}amix=inputs=${mixLabels.length}:duration=first:dropout_transition=0:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=7[aout]`);
  } else {
    filters.push(`${mixLabels[0]}loudnorm=I=-14:TP=-1.5:LRA=7[aout]`);
  }

  return [
    ...inputs,
    '-filter_complex', filters.join(';'),
    '-map', '0:v:0',
    '-map', '[aout]',
    '-c:a', 'aac',
    '-ar', '48000',
    '-b:a', '192k',
    '-shortest',
  ];
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printHelp();
    process.exit(0);
  }
  if (!args.recipe) {
    console.error('Error: --recipe <path> is required');
    printHelp();
    process.exit(1);
  }

  const recipePath = path.isAbsolute(args.recipe) ? args.recipe : path.join(REPO_ROOT, args.recipe);
  const recipe = JSON.parse(fs.readFileSync(recipePath, 'utf8'));

  if (args.aspect === '9:16') {
    recipe.specs = { ...recipe.specs, width: 1080, height: 1920, aspectRatio: '9:16', anamorphicLetterbox: { enabled: false } };
  } else if (args.aspect === '16:9') {
    recipe.specs = { ...recipe.specs, width: 1920, height: 1080, aspectRatio: '16:9' };
  }

  const outMp4 = args.out
    ? (path.isAbsolute(args.out) ? args.out : path.join(REPO_ROOT, args.out))
    : path.join(REPO_ROOT, 'scratch', 'sample-video', `${recipe.project || 'output'}.mp4`);

  const outSrt = args.srt
    ? (path.isAbsolute(args.srt) ? args.srt : path.join(REPO_ROOT, args.srt))
    : outMp4.replace(/\.mp4$/i, '.srt');

  const srtContent = buildSrtFromRecipe(recipe);
  if (srtContent) {
    fs.mkdirSync(path.dirname(outSrt), { recursive: true });
    fs.writeFileSync(outSrt, srtContent, 'utf8');
    console.log(`[studio] Wrote SRT -> ${outSrt}`);
  }

  if (args.srtOnly) {
    process.exit(0);
  }

  if (!args.out) {
    console.error('Error: --out <mp4> is required unless --srt-only is set');
    process.exit(1);
  }

  fs.mkdirSync(path.dirname(outMp4), { recursive: true });
  const width = Number(recipe.specs?.width || 1920);
  const height = Number(recipe.specs?.height || 1080);
  const fps = Number(recipe.specs?.fps || 24);
  const duration = Number(recipe.specs?.durationSeconds || 24.0);
  const totalFrames = Math.round(duration * fps);
  const audioArgs = buildAudioArgs(recipe.audio, duration);

  console.log(`[studio] Rendering ${width}x${height} @ ${fps}fps, duration=${duration}s (${totalFrames} frames)`);

  const { server, port } = await startStaticServer();
  const launchOpts = {
    headless: true,
    args: [
      '--use-gl=angle',
      '--use-angle=metal',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--disable-gpu-vsync',
    ],
  };
  let browser;
  try {
    browser = await chromium.launch(launchOpts);
  } catch (err) {
    if (String(err?.message || '').includes("Executable doesn't exist")) {
      browser = await chromium.launch({ ...launchOpts, channel: 'chrome' });
    } else {
      throw err;
    }
  }

  try {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
    page.on('pageerror', (err) => console.error('[pageerror]', err));
    page.on('console', (msg) => {
      if (msg.type() === 'error') console.error('[console.error]', msg.text());
    });

    await page.goto(`http://127.0.0.1:${port}/scripts/video-studio/template.html`, { waitUntil: 'networkidle' });
    await page.evaluate(async (r) => {
      await window.__initRecipe(r);
    }, recipe);

    // Write atomically to a per-PID temp file so parallel or interrupted renders can never corrupt outMp4
    const tmpMp4 = `${outMp4}.${process.pid}.tmp.mp4`;
    const ffmpegArgs = [
      '-y',
      '-f', 'image2pipe',
      '-vcodec', 'mjpeg',
      '-r', String(fps),
      '-i', '-',
      ...audioArgs,
      ...(audioArgs.length === 0 ? ['-map', '0:v:0'] : []),
      '-c:v', 'h264_videotoolbox',
      '-b:v', '4500k',
      '-maxrate', '6500k',
      '-bufsize', '9000k',
      '-pix_fmt', 'yuv420p',
      '-r', String(fps),
      '-movflags', '+faststart',
      tmpMp4,
    ];

    const ffmpeg = spawn('ffmpeg', ffmpegArgs, { stdio: ['pipe', 'inherit', 'pipe'] });
    let ffmpegStderr = '';
    ffmpeg.stderr.on('data', (c) => { ffmpegStderr += c.toString(); });

    const ffmpegDone = new Promise((resolve, reject) => {
      ffmpeg.on('close', (code) => {
        if (code === 0) resolve();
        else {
          try { if (fs.existsSync(tmpMp4)) fs.unlinkSync(tmpMp4); } catch {}
          reject(new Error(`ffmpeg exited with code ${code}\n${ffmpegStderr.slice(-1600)}`));
        }
      });
      ffmpeg.on('error', reject);
    });

    const cdp = await page.context().newCDPSession(page);
    const startMs = Date.now();
    try {
      for (let frame = 0; frame < totalFrames; frame++) {
        const t = frame / fps;
        await page.evaluate((time) => window.__seekTo(time), t);
        const { data } = await cdp.send('Page.captureScreenshot', {
          format: 'jpeg',
          quality: 92,
          fromSurface: true,
          optimizeForSpeed: true,
        });
        const buf = Buffer.from(data, 'base64');
        if (!ffmpeg.stdin.write(buf)) {
          await new Promise((resolve) => ffmpeg.stdin.once('drain', resolve));
        }
        if ((frame + 1) % 300 === 0 || frame === totalFrames - 1) {
          const elapsedS = (Date.now() - startMs) / 1000;
          const fpsEff = (frame + 1) / Math.max(0.1, elapsedS);
          const etaS = Math.round((totalFrames - frame - 1) / Math.max(0.1, fpsEff));
          console.log(`[studio] frame ${frame + 1}/${totalFrames} (${t.toFixed(2)}s) | ${fpsEff.toFixed(1)} fps | ETA ~${etaS}s`);
        }
      }

      ffmpeg.stdin.end();
      await ffmpegDone;
      fs.renameSync(tmpMp4, outMp4);
    } catch (renderErr) {
      try { if (fs.existsSync(tmpMp4)) fs.unlinkSync(tmpMp4); } catch {}
      throw renderErr;
    }

    const probe = execFileSync('ffprobe', [
      '-v', 'error',
      '-show_entries', 'format=duration,size,bit_rate:stream=codec_name,width,height,r_frame_rate,sample_rate,channels',
      '-of', 'compact',
      outMp4,
    ], { encoding: 'utf8' });
    console.log(`[studio] Verified -> ${outMp4}\n${probe.trim()}`);
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
