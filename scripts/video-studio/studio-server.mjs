#!/usr/bin/env node
/**
 * Vrindopnishad Vaani Studio — Native Local Creative Suite Server (127.0.0.1:4321)
 *
 * All-in-one software for:
 *   - Drop ANY size/aspect image -> automatic palette extraction & seamless 1920x1080 WebP autofill
 *   - Auto-compose high-CTR Devanagari YouTube posters, titles, invocations & SEO metadata
 *   - Full native customization (7 living poster styles, fonts, sizes, alignment, colors, veil, trim)
 *   - Live real-time 1920x1080 Cinema & Sing-Along Captions studio synced to audio playback
 *   - Bidirectional .SRT editor + Apple M1 Metal Whisper vocal auto-alignment
 *   - 1-click Poster Export (JPG/PNG/WebP) and Full 1080p H.264 MP4 + .SRT Video Rendering
 *
 * Launch:
 *   npm run studio
 *   node scripts/video-studio/studio-server.mjs --port 4321 --open
 */

import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import {
  REPO_ROOT,
  POSTER_STYLES,
  VIDEO_MOODS,
  DEVANAGARI_FONTS,
  SACRED_INVOCATIONS,
  analyzeImagePalette,
  masterImageToPlate,
  buildPosterHtml,
  autoComposeFromInput,
  parseSrt,
  serializeSrt,
  buildStudioRecipe,
  probeAudioDuration,
  wrapDevanagari,
} from './studio-core.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const UI_DIR = path.join(__dirname, 'studio-ui');
const STUDIO_DATA_DIR = path.join(REPO_ROOT, 'scratch/studio-projects');
const RAW_UPLOADS_DIR = path.join(STUDIO_DATA_DIR, 'uploads');
const MASTERED_PLATES_DIR = path.join(STUDIO_DATA_DIR, 'studio-plates');
const EXPORTS_DIR = path.join(STUDIO_DATA_DIR, 'exports');
const SAVED_PROJECTS_DIR = path.join(STUDIO_DATA_DIR, 'saved');
const RECIPES_DIR = path.join(__dirname, 'recipes');
const TIMINGS_DIR = path.join(__dirname, 'timings');
const PACK_PATH = path.join(REPO_ROOT, 'scratch/production-videos/youtube-seo-pack.json');
const RENDER_SCRIPT = path.join(__dirname, 'render-video.mjs');
const WHISPER_MODEL = path.join(process.env.HOME || '', '.cache/whisper/ggml-large-v3-turbo-q5_0.bin');

for (const d of [STUDIO_DATA_DIR, RAW_UPLOADS_DIR, MASTERED_PLATES_DIR, EXPORTS_DIR, SAVED_PROJECTS_DIR]) {
  fs.mkdirSync(d, { recursive: true });
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.mp4': 'video/mp4',
  '.srt': 'text/plain; charset=utf-8',
};

function sanitizeSlug(s) {
  return String(s || 'studio-item')
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'studio-item';
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

function readBody(req, maxBytes = 80 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error(`Payload exceeds ${Math.round(maxBytes / (1024 * 1024))} MB limit`));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function readJsonBody(req) {
  const buf = await readBody(req, 12 * 1024 * 1024);
  if (!buf.length) return {};
  return JSON.parse(buf.toString('utf8'));
}

// Persistent warm headless Chromium page for blazing-fast (~350ms) poster exports!
let warmBrowser = null;
let warmPosterPage = null;
async function getPosterExportPage() {
  if (warmPosterPage && !warmPosterPage.isClosed()) return warmPosterPage;
  try {
    warmBrowser = await chromium.launch({ headless: true });
  } catch {
    warmBrowser = await chromium.launch({ headless: true, channel: 'chrome' });
  }
  warmPosterPage = await warmBrowser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  return warmPosterPage;
}

// Safe static file path resolver restricted strictly inside REPO_ROOT
function resolveRepoFile(relPath) {
  const cleaned = decodeURIComponent(String(relPath || '').split('?')[0]).replace(/^\/+/, '');
  if (!cleaned || cleaned.includes('..')) return null;
  const candidates = [
    path.join(REPO_ROOT, cleaned),
    path.join(REPO_ROOT, 'public', cleaned),
  ];
  for (const abs of candidates) {
    const resolved = path.resolve(abs);
    if (!resolved.startsWith(REPO_ROOT)) continue;
    if (fs.existsSync(resolved) && !fs.statSync(resolved).isDirectory()) return resolved;
  }
  return null;
}

function listAllPlates() {
  const list = [];
  const dirs = [
    { rel: 'scratch/studio-projects/studio-plates', group: 'Your Studio Uploads' },
    { rel: 'scratch/production-videos/assets/pinterest-plates', group: 'Curated Museum Plates' },
    { rel: 'scratch/production-videos/assets/uhd', group: '4K Temple & Nature' },
    { rel: 'scratch/production-videos/assets', group: 'Braj Signature Scenes' },
  ];
  for (const d of dirs) {
    const abs = path.join(REPO_ROOT, d.rel);
    if (!fs.existsSync(abs)) continue;
    const files = fs.readdirSync(abs).filter((f) => /\.(webp|jpg|jpeg|png)$/i.test(f) && !f.includes('logo') && !f.includes('sheet') && !f.includes('audit')).sort().reverse();
    for (const f of files) {
      const relSrc = `${d.rel}/${f}`;
      const lower = f.toLowerCase();
      const isLight = lower.includes('dawn-halo') || lower.includes('sunlight') || lower.includes('meadow') || lower.includes('calves') || lower.includes('ghats-gold') || lower.includes('yashoda-calf') || lower.includes('pink-matki') || lower.includes('sunlit-yashoda') || lower.includes('ink-gold-dhyana') || lower.includes('kodanda-ochre') || lower.includes('barsana-shriji') || lower.includes('pink-lotus');
      list.push({
        id: f.replace(/\.[^.]+$/, ''),
        name: f.replace(/\.[^.]+$/, '').replace(/^pin-(b2|b3)-/, '').replace(/-/g, ' '),
        group: d.group,
        src: relSrc,
        textSide: lower.includes('ghats-gold') || lower.includes('clay-diyas') || lower.includes('prem-mandir') ? 'right' : 'left',
        textTone: isLight ? 'dark' : 'light',
      });
    }
  }
  return list;
}

function loadCatalogSummary() {
  if (!fs.existsSync(PACK_PATH)) return [];
  try {
    const pack = JSON.parse(fs.readFileSync(PACK_PATH, 'utf8'));
    return (pack.videos || []).map((v) => ({
      num: v.num,
      slug: v.slug,
      title: v.title,
      titleDevanagari: v.thumbnailHeadline || v.title,
      line1: v.thumbnailLine1 || '',
      line2: v.thumbnailLine2 || '',
      sub: v.thumbnailSubline || '',
      badge: v.thumbnailBadge || '',
      heroImage: v.heroImage || '',
      textSide: v.textSide || 'left',
      textTone: v.textTone || 'light',
      mood: v.mood || 'mehfil_shama',
      album: v.playlist || '',
      raga: v.raga || '',
      artist: v.artist || '',
    }));
  } catch {
    return [];
  }
}

function loadTrackDetail(slug) {
  const pack = fs.existsSync(PACK_PATH) ? JSON.parse(fs.readFileSync(PACK_PATH, 'utf8')) : { videos: [] };
  const v = (pack.videos || []).find((x) => x.slug === slug);
  if (!v) return null;

  // Load recipe if present for exact scenes, cues & audio path
  const recipeFile = fs.readdirSync(RECIPES_DIR).find((f) => f.endsWith(`-${slug}.json`));
  const recipe = recipeFile ? JSON.parse(fs.readFileSync(path.join(RECIPES_DIR, recipeFile), 'utf8')) : null;
  const scenes = (recipe?.scenes || [])
    .filter((s) => s.image?.path)
    .map((s) => ({
      src: s.image.path,
      textSide: s.textRegion?.side || 'left',
      textTone: s.textTone || 'light',
      objectPosition: s.image.objectPosition || '50% 15%',
    }));

  const audioPath = recipe?.audio?.primaryTrack?.path || '';
  let audioDurationSec = Number(recipe?.specs?.durationSeconds || 160) - 8.6;
  if (audioPath && fs.existsSync(path.join(REPO_ROOT, audioPath))) {
    try { audioDurationSec = probeAudioDuration(path.join(REPO_ROOT, audioPath)); } catch {}
  }

  return {
    slug: v.slug,
    num: v.num,
    titleDevanagari: v.thumbnailHeadline || `${v.thumbnailLine1 || ''} ${v.thumbnailLine2 || ''}`.trim(),
    artist: v.artist || v.thumbnailSubline || '',
    raga: v.raga || '',
    line1: v.thumbnailLine1 || '',
    line2: v.thumbnailLine2 || '',
    sub: v.thumbnailSubline || '',
    badge: v.thumbnailBadge || '',
    heroImage: v.heroImage || scenes[0]?.src || '',
    textSide: v.textSide || 'left',
    textTone: v.textTone || 'light',
    mood: recipe?.mood || v.mood || 'mehfil_shama',
    audioPath,
    audioDurationSec: Math.max(10, Number(audioDurationSec.toFixed(2))),
    scenes: scenes.length ? scenes : [{ src: v.heroImage, textSide: v.textSide || 'left', textTone: v.textTone || 'light' }],
    cues: recipe?.cues || [],
    seo: {
      title: v.title || '',
      description: v.description || '',
      tags: Array.isArray(v.tags) ? v.tags.join(', ') : String(v.tags || ''),
      hashtags: Array.isArray(v.hashtags) ? v.hashtags.join(' ') : String(v.hashtags || ''),
      pinnedComment: v.pinnedComment || '',
    },
  };
}

// Inline Apple M1 Metal Whisper aligner for ANY uploaded audio + lyrics (streams progress via SSE!)
async function runLiveWhisperAlign(audioAbsPath, canonicalLyrics, sendEvent) {
  if (!fs.existsSync(audioAbsPath)) throw new Error('Audio file not found on disk');
  if (!fs.existsSync(WHISPER_MODEL)) throw new Error(`Whisper model not found at ${WHISPER_MODEL}`);

  const id = crypto.randomBytes(5).toString('hex');
  const tmpWav = path.join(STUDIO_DATA_DIR, `whisper_${id}.wav`);
  const tmpPrefix = path.join(STUDIO_DATA_DIR, `whisper_${id}_out`);
  const tmpJson = `${tmpPrefix}.json`;

  sendEvent('progress', { pct: 12, message: 'Converting audio to 16 kHz mono WAV for Apple M1 Metal Whisper...' });
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', audioAbsPath, '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', tmpWav]);

  sendEvent('progress', { pct: 32, message: 'Running Whisper large-v3-turbo on Apple Silicon GPU...' });
  await new Promise((resolve, reject) => {
    const child = spawn('whisper-cli', [
      '-m', WHISPER_MODEL,
      '-f', tmpWav,
      '-l', 'hi',
      '-ojf',
      '-of', tmpPrefix,
      '-mc', '0',
      '-ml', '48',
      '-sow',
      '-t', '6',
    ], { stdio: ['ignore', 'pipe', 'pipe'] });
    let errTail = '';
    child.stderr.on('data', (d) => {
      const s = d.toString();
      errTail = (errTail + s).slice(-800);
      if (s.includes('-->')) sendEvent('progress', { pct: 68, message: 'Detecting vocal phrases & timestamps...' });
    });
    child.on('close', (code) => {
      if (code === 0 && fs.existsSync(tmpJson)) resolve();
      else reject(new Error(`whisper-cli failed (code ${code}): ${errTail}`));
    });
  });

  sendEvent('progress', { pct: 86, message: 'Snapping vocal timestamps to canonical Devanagari lyrics...' });
  const raw = JSON.parse(fs.readFileSync(tmpJson, 'utf8'));
  const segments = (raw.transcription || [])
    .map((s) => ({
      startSec: Number(((s.offsets?.from || 0) / 1000).toFixed(2)),
      endSec: Number(((s.offsets?.to || 0) / 1000).toFixed(2)),
      text: String(s.text || '').trim(),
    }))
    .filter((s) => s.text && s.endSec > s.startSec + 0.35 && !/^\[.*\]$/.test(s.text));

  // Clean up temporary whisper files
  try { fs.unlinkSync(tmpWav); } catch {}
  try { fs.unlinkSync(tmpJson); } catch {}

  const canonLines = String(canonicalLyrics || '')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

  // Consonant-skeleton fuzzy snapping when user provides canonical Devanagari lines
  const skel = (s) => String(s || '').replace(/[^\u0915-\u0939]/g, '');
  const sim = (a, b) => {
    const sa = skel(a), sb = skel(b);
    if (!sa || !sb) return 0;
    const setA = new Set();
    for (let i = 0; i < sa.length - 1; i++) setA.add(sa.slice(i, i + 2));
    let hit = 0;
    const total = Math.max(1, sb.length - 1);
    for (let i = 0; i < sb.length - 1; i++) if (setA.has(sb.slice(i, i + 2))) hit++;
    return hit / Math.max(total, setA.size || 1);
  };

  const audioOffset = 3.4; // standard Vrindopnishad silent logo intro offset
  const cues = [];
  for (const seg of segments) {
    let bestText = seg.text;
    if (canonLines.length > 0) {
      let bestScore = 0.24;
      for (const cl of canonLines) {
        const sc = sim(seg.text, cl);
        if (sc > bestScore) { bestScore = sc; bestText = cl; }
      }
    }
    cues.push({
      id: `cue-${String(cues.length + 1).padStart(2, '0')}`,
      startSec: Number((seg.startSec + audioOffset).toFixed(2)),
      endSec: Number((seg.endSec + audioOffset).toFixed(2)),
      devanagari: wrapDevanagari(bestText, 23),
    });
  }

  return cues;
}

// Track active MP4 render job so user gets live SSE stream
const activeJobs = new Map();

export function createStudioServer() {
  return http.createServer(async (req, res) => {
    try {
      const urlObj = new URL(req.url || '/', 'http://127.0.0.1');
      const pathname = decodeURIComponent(urlObj.pathname);

      // === API ROUTES ===
      if (pathname === '/api/bootstrap' && req.method === 'GET') {
        const saved = fs.readdirSync(SAVED_PROJECTS_DIR)
          .filter((f) => f.endsWith('.json'))
          .map((f) => {
            try {
              const j = JSON.parse(fs.readFileSync(path.join(SAVED_PROJECTS_DIR, f), 'utf8'));
              return { id: f.replace(/\.json$/, ''), name: j.projectName || j.titleDevanagari || f, updatedAt: j.updatedAt || '' };
            } catch { return null; }
          })
          .filter(Boolean)
          .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));

        return sendJson(res, 200, {
          styles: POSTER_STYLES,
          moods: VIDEO_MOODS,
          fonts: DEVANAGARI_FONTS,
          invocations: SACRED_INVOCATIONS,
          tracks: loadCatalogSummary(),
          plates: listAllPlates(),
          savedProjects: saved,
          whisperAvailable: fs.existsSync(WHISPER_MODEL),
        });
      }

      if (pathname.startsWith('/api/track/') && req.method === 'GET') {
        const slug = pathname.slice('/api/track/'.length);
        const detail = loadTrackDetail(slug);
        if (!detail) return sendJson(res, 404, { error: 'Track not found' });
        return sendJson(res, 200, detail);
      }

      // Drop ANY picture -> auto-analyze palette + auto-master 1920x1080 WebP plate!
      if (pathname === '/api/upload-image' && req.method === 'POST') {
        const origName = decodeURIComponent(req.headers['x-file-name'] || 'upload.jpg');
        const ext = (path.extname(origName) || '.jpg').toLowerCase();
        const safeBase = sanitizeSlug(path.basename(origName, ext));
        const stamp = Date.now().toString(36);
        const rawFilename = `${safeBase}-${stamp}${ext}`;
        const rawAbs = path.join(RAW_UPLOADS_DIR, rawFilename);
        const buf = await readBody(req, 50 * 1024 * 1024);
        if (!buf.length) return sendJson(res, 400, { error: 'Empty image payload' });
        fs.writeFileSync(rawAbs, buf);

        const analysis = analyzeImagePalette(rawAbs);
        const plateFilename = `studio-${safeBase}-${stamp}.webp`;
        const plateAbs = path.join(MASTERED_PLATES_DIR, plateFilename);
        const masterSettings = {
          heroSide: 'right',
          mode: 'auto',
          gradHex: analysis.autoGradHex,
          gradAlpha: analysis.textTone === 'dark' ? 0.88 : 0.91,
          bgBright: analysis.textTone === 'dark' ? 0.05 : -0.05,
          featherRatio: 0.36,
          focalY: 0.22,
          cropTopPct: 0,
          cropBottomPct: 0,
          cropLeftPct: 0,
          cropRightPct: 0,
        };
        const mastered = masterImageToPlate({ inputPath: rawAbs, outputPath: plateAbs, ...masterSettings });

        return sendJson(res, 200, {
          rawRelPath: `scratch/studio-projects/uploads/${rawFilename}`,
          plateRelPath: `scratch/studio-projects/studio-plates/${plateFilename}`,
          analysis,
          masterSettings,
          mastered,
          plates: listAllPlates(),
        });
      }

      // Live Re-Master existing uploaded raw image with user's gradient/feather/crop/side controls!
      if (pathname === '/api/remaster-plate' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const rawAbs = resolveRepoFile(body.rawRelPath);
        if (!rawAbs) return sendJson(res, 400, { error: 'Raw source image not found' });

        const base = sanitizeSlug(path.basename(rawAbs, path.extname(rawAbs)));
        const plateFilename = `studio-${base}-${Date.now().toString(36)}.webp`;
        const plateAbs = path.join(MASTERED_PLATES_DIR, plateFilename);
        const mastered = masterImageToPlate({
          inputPath: rawAbs,
          outputPath: plateAbs,
          heroSide: body.heroSide || 'right',
          mode: body.mode || 'auto',
          gradHex: body.gradHex || '#160C12',
          gradAlpha: body.gradAlpha ?? 0.90,
          bgBright: body.bgBright ?? -0.05,
          featherRatio: body.featherRatio ?? 0.36,
          focalY: body.focalY ?? 0.22,
          cropTopPct: body.cropTopPct ?? 0,
          cropBottomPct: body.cropBottomPct ?? 0,
          cropLeftPct: body.cropLeftPct ?? 0,
          cropRightPct: body.cropRightPct ?? 0,
        });

        return sendJson(res, 200, {
          plateRelPath: `scratch/studio-projects/studio-plates/${plateFilename}`,
          mastered,
        });
      }

      // Upload ANY MP3 / WAV / M4A audio file
      if (pathname === '/api/upload-audio' && req.method === 'POST') {
        const origName = decodeURIComponent(req.headers['x-file-name'] || 'audio.mp3');
        const ext = (path.extname(origName) || '.mp3').toLowerCase();
        const safeBase = sanitizeSlug(path.basename(origName, ext));
        const filename = `${safeBase}-${Date.now().toString(36)}${ext}`;
        const abs = path.join(RAW_UPLOADS_DIR, filename);
        const buf = await readBody(req, 80 * 1024 * 1024);
        if (!buf.length) return sendJson(res, 400, { error: 'Empty audio file' });
        fs.writeFileSync(abs, buf);
        const durationSec = probeAudioDuration(abs);
        return sendJson(res, 200, {
          audioRelPath: `scratch/studio-projects/uploads/${filename}`,
          fileName: origName,
          durationSec,
        });
      }

      if (pathname === '/api/auto-compose' && req.method === 'POST') {
        const body = await readJsonBody(req);
        return sendJson(res, 200, autoComposeFromInput(body));
      }

      if (pathname === '/api/poster/preview-html' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const origin = `http://${req.headers.host || '127.0.0.1:4321'}`;
        const html = buildPosterHtml(body, origin);
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        return res.end(html);
      }

      if (pathname === '/api/poster/export' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const format = body.format === 'png' ? 'png' : 'jpeg';
        const slug = sanitizeSlug(body.slug || body.line2 || body.line1 || 'vrindopnishad-poster');
        const origin = `http://${req.headers.host || '127.0.0.1:4321'}`;
        const html = buildPosterHtml(body, origin);

        const page = await getPosterExportPage();
        await page.setContent(html, { waitUntil: 'networkidle' });
        await page.evaluate(() => document.fonts.ready);

        const outFile = `${slug}-${Date.now().toString(36)}.${format === 'png' ? 'png' : 'jpg'}`;
        const outAbs = path.join(EXPORTS_DIR, outFile);
        await page.screenshot({
          path: outAbs,
          type: format,
          ...(format === 'jpeg' ? { quality: 93 } : {}),
        });
        const kb = Math.round(fs.statSync(outAbs).size / 1024);
        return sendJson(res, 200, {
          fileName: outFile,
          relPath: `scratch/studio-projects/exports/${outFile}`,
          absPath: outAbs,
          kb,
        });
      }

      if (pathname === '/api/srt/parse' && req.method === 'POST') {
        const body = await readJsonBody(req);
        return sendJson(res, 200, { cues: parseSrt(body.srtText || '') });
      }

      if (pathname === '/api/srt/serialize' && req.method === 'POST') {
        const body = await readJsonBody(req);
        return sendJson(res, 200, { srtText: serializeSrt(body.cues || []) });
      }

      if (pathname === '/api/recipe/build' && req.method === 'POST') {
        const body = await readJsonBody(req);
        return sendJson(res, 200, { recipe: buildStudioRecipe(body) });
      }

      // Live Whisper Vocal Auto-Alignment (SSE)
      if (pathname === '/api/align-whisper' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const audioAbs = resolveRepoFile(body.audioPath);
        if (!audioAbs) return sendJson(res, 400, { error: 'Please upload or select an audio track first.' });

        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
        });
        const sendEvent = (ev, data) => res.write(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`);
        try {
          const cues = await runLiveWhisperAlign(audioAbs, body.canonicalLyrics || '', sendEvent);
          sendEvent('done', { cues, srtText: serializeSrt(cues) });
        } catch (err) {
          sendEvent('error', { message: err.message });
        } finally {
          res.end();
        }
        return;
      }

      // Full 1080p MP4 + SRT Render (starts background job & streams live SSE progress!)
      if (pathname === '/api/video/render' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const recipe = buildStudioRecipe(body);
        const slug = sanitizeSlug(body.slug || body.line2 || 'studio-video');
        const jobId = `${slug}-${Date.now().toString(36)}`;
        const recipeAbs = path.join(STUDIO_DATA_DIR, `recipe-${jobId}.json`);
        const outMp4 = path.join(EXPORTS_DIR, `${jobId}.mp4`);
        const outSrt = path.join(EXPORTS_DIR, `${jobId}.srt`);
        fs.writeFileSync(recipeAbs, JSON.stringify(recipe, null, 2));

        const job = {
          id: jobId,
          status: 'running',
          pct: 0,
          message: 'Launching Chromium + Apple VideoToolbox H.264 encoder...',
          mp4RelPath: `scratch/studio-projects/exports/${jobId}.mp4`,
          srtRelPath: `scratch/studio-projects/exports/${jobId}.srt`,
          mp4AbsPath: outMp4,
          srtAbsPath: outSrt,
          listeners: new Set(),
        };
        activeJobs.set(jobId, job);

        const emit = (ev, data) => {
          for (const listener of job.listeners) {
            try { listener(ev, data); } catch {}
          }
        };

        const child = spawn(process.execPath, [RENDER_SCRIPT, '--recipe', recipeAbs, '--out', outMp4, '--srt', outSrt], {
          cwd: REPO_ROOT,
          stdio: ['ignore', 'pipe', 'pipe'],
        });
        job.pid = child.pid;

        const handleOutput = (chunk) => {
          const txt = chunk.toString();
          for (const line of txt.split('\n')) {
            const m = line.match(/frame\s+(\d+)\/(\d+)\s+\(([^)]+)\)\s+\|\s+([\d.]+)\s+fps\s+\|\s+ETA\s+~?(\d+)s/i);
            if (m) {
              const cur = Number(m[1]), tot = Math.max(1, Number(m[2]));
              job.pct = Math.min(99, Math.round((cur / tot) * 100));
              job.message = `Frame ${cur}/${tot} (${m[3]}) · ${m[4]} fps · ETA ~${m[5]}s`;
              emit('progress', { pct: job.pct, message: job.message });
            } else if (line.includes('[studio]')) {
              job.message = line.replace(/^\[studio\]\s*/, '').trim();
              emit('progress', { pct: job.pct, message: job.message });
            }
          }
        };
        child.stdout.on('data', handleOutput);
        child.stderr.on('data', handleOutput);
        child.on('close', (code) => {
          if (code === 0 && fs.existsSync(outMp4)) {
            job.status = 'done';
            job.pct = 100;
            job.mb = Number((fs.statSync(outMp4).size / (1024 * 1024)).toFixed(1));
            job.message = `Rendered ${job.mb} MB MP4 + synced .SRT!`;
            emit('done', { mp4RelPath: job.mp4RelPath, srtRelPath: job.srtRelPath, mp4AbsPath: outMp4, mb: job.mb });
          } else {
            job.status = 'error';
            job.message = `Render failed (exit code ${code})`;
            emit('error', { message: job.message });
          }
        });

        return sendJson(res, 200, { jobId, mp4RelPath: job.mp4RelPath, srtRelPath: job.srtRelPath });
      }

      if (pathname.startsWith('/api/video/job/') && req.method === 'GET') {
        const jobId = pathname.slice('/api/video/job/'.length);
        const job = activeJobs.get(jobId);
        if (!job) return sendJson(res, 404, { error: 'Render job not found' });

        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
        });
        const listener = (ev, data) => {
          res.write(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`);
          if (ev === 'done' || ev === 'error') {
            job.listeners.delete(listener);
            res.end();
          }
        };
        if (job.status === 'done') {
          listener('done', { mp4RelPath: job.mp4RelPath, srtRelPath: job.srtRelPath, mp4AbsPath: job.mp4AbsPath, mb: job.mb });
          return;
        }
        if (job.status === 'error') {
          listener('error', { message: job.message });
          return;
        }
        res.write(`event: progress\ndata: ${JSON.stringify({ pct: job.pct, message: job.message })}\n\n`);
        job.listeners.add(listener);
        req.on('close', () => job.listeners.delete(listener));
        return;
      }

      if (pathname === '/api/projects/save' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const id = sanitizeSlug(body.id || body.slug || body.titleDevanagari || 'project');
        const payload = { ...body, id, updatedAt: new Date().toISOString() };
        fs.writeFileSync(path.join(SAVED_PROJECTS_DIR, `${id}.json`), JSON.stringify(payload, null, 2));
        return sendJson(res, 200, { ok: true, id });
      }

      if (pathname.startsWith('/api/projects/') && req.method === 'GET') {
        const id = sanitizeSlug(pathname.slice('/api/projects/'.length));
        const fp = path.join(SAVED_PROJECTS_DIR, `${id}.json`);
        if (!fs.existsSync(fp)) return sendJson(res, 404, { error: 'Project not found' });
        return sendJson(res, 200, JSON.parse(fs.readFileSync(fp, 'utf8')));
      }

      // === STATIC UI & REPO ASSETS ===
      if (pathname === '/' || pathname === '/index.html') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        return fs.createReadStream(path.join(UI_DIR, 'index.html')).pipe(res);
      }
      if (pathname.startsWith('/studio-ui/')) {
        const fp = path.join(UI_DIR, pathname.slice('/studio-ui/'.length));
        if (fs.existsSync(fp) && !fs.statSync(fp).isDirectory()) {
          res.writeHead(200, { 'Content-Type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
          return fs.createReadStream(fp).pipe(res);
        }
      }

      const repoFile = resolveRepoFile(pathname);
      if (repoFile) {
        const ext = path.extname(repoFile).toLowerCase();
        const stat = fs.statSync(repoFile);
        // Support HTTP Range requests for smooth HTML5 <audio> & <video> scrubbing!
        if (req.headers.range && (ext === '.mp3' || ext === '.wav' || ext === '.m4a' || ext === '.mp4')) {
          const [startStr, endStr] = req.headers.range.replace(/bytes=/, '').split('-');
          const start = parseInt(startStr, 10) || 0;
          const end = endStr ? parseInt(endStr, 10) : stat.size - 1;
          res.writeHead(206, {
            'Content-Range': `bytes ${start}-${end}/${stat.size}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': end - start + 1,
            'Content-Type': MIME[ext] || 'application/octet-stream',
          });
          return fs.createReadStream(repoFile, { start, end }).pipe(res);
        }
        res.writeHead(200, {
          'Content-Type': MIME[ext] || 'application/octet-stream',
          'Content-Length': stat.size,
          'Accept-Ranges': 'bytes',
        });
        return fs.createReadStream(repoFile).pipe(res);
      }

      res.writeHead(404);
      res.end('Not found');
    } catch (err) {
      console.error('[Studio Server Error]', err);
      if (!res.headersSent) sendJson(res, 500, { error: err.message });
    }
  });
}

// Start server when run directly as CLI
if (process.argv[1] === __filename) {
  const args = process.argv.slice(2);
  const portIdx = args.indexOf('--port');
  const port = portIdx >= 0 ? Number(args[portIdx + 1]) : 4321;
  const shouldOpen = args.includes('--open');

  const server = createStudioServer();
  server.listen(port, '127.0.0.1', () => {
    const url = `http://127.0.0.1:${port}`;
    console.log(`\n🪷 Vrindopnishad Vaani Creative Studio running at ${url}`);
    console.log(`   Press Ctrl+C to stop.\n`);
    if (shouldOpen) {
      spawn('open', [url], { stdio: 'ignore', detached: true }).unref();
    }
  });

  process.on('SIGINT', async () => {
    if (warmBrowser) await warmBrowser.close().catch(() => {});
    process.exit(0);
  });
}
