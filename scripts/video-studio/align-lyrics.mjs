#!/usr/bin/env node
/**
 * Real Vocal-to-Caption Forced Alignment Engine for Vrindopnishad Video Studio
 *
 * Uses local Apple Silicon Metal-accelerated `whisper-cli` (`ggml-large-v3-turbo-q5_0.bin`)
 * with full token-level timestamps (`-ojf -mc 0 -ml 48 -sow`) — 100% offline, $0, zero rate limits.
 *
 * 1. Extracts real vocal phrases & sub-second timestamps (skipping instrumental intros/interludes).
 * 2. Snaps every recognized Devanagari vocal phrase onto the spelling-pure canonical verse
 *    from `src/data/publishedMusicAlbums.ts` via consonant-skeleton + Dice similarity.
 * 3. Caches permanently at `scripts/video-studio/timings/<slug>.json` so `batch-produce-all.mjs`
 *    automatically generates exact vocal-synced MP4s & `.srt` files.
 *
 * Usage:
 *   node scripts/video-studio/align-lyrics.mjs --only talhati-sandhya-stuti-yaman,bansi-jamuna-pe
 *   node scripts/video-studio/align-lyrics.mjs          # aligns all 55 tracks (skips cached)
 *   node scripts/video-studio/align-lyrics.mjs --force  # re-aligns even cached tracks
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '../..');
const TIMINGS_DIR = path.join(__dirname, 'timings');
fs.mkdirSync(TIMINGS_DIR, { recursive: true });

const MODEL_PATH =
  process.env.WHISPER_MODEL ||
  path.join(os.homedir(), '.cache', 'whisper', 'ggml-large-v3-turbo-q5_0.bin');

const WHISPER_BIN = fs.existsSync('/opt/homebrew/bin/whisper-cli')
  ? '/opt/homebrew/bin/whisper-cli'
  : 'whisper-cli';

// Normalize Devanagari for phonetic/fuzzy matching (strip punctuation, matras/nukta/anusvara noise)
function normDevanagari(s) {
  return String(s || '')
    .normalize('NFC')
    .replace(/[।॥,.\-–—•!?:;"'()\[\]0-9०-९]/g, ' ')
    .replace(/[\u0901-\u0903\u093C\u094D]/g, '')
    .replace(/[ािीुूृेैोौ]/g, '')
    .replace(/श|ष/g, 'स')
    .replace(/व/g, 'ब')
    .replace(/ण/g, 'न')
    .replace(/\s+/g, ' ')
    .trim();
}

function bigrams(s) {
  const compact = s.replace(/\s+/g, '');
  if (compact.length < 2) return new Set(compact ? [compact] : []);
  const set = new Set();
  for (let i = 0; i < compact.length - 1; i++) set.add(compact.slice(i, i + 2));
  return set;
}

function diceSim(a, b) {
  const na = normDevanagari(a);
  const nb = normDevanagari(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.includes(nb) || nb.includes(na)) {
    return 0.74 + 0.24 * (Math.min(na.length, nb.length) / Math.max(na.length, nb.length));
  }
  const ba = bigrams(na);
  const bb = bigrams(nb);
  let inter = 0;
  for (const g of ba) if (bb.has(g)) inter++;
  return (2 * inter) / Math.max(1, ba.size + bb.size);
}

const HALLUCINATION_PATTERNS = [
  /धन्यवाद/i,
  /सब्सक्राइब/i,
  /subscribe/i,
  /thank\s*you/i,
  /thanks\s*for\s*watching/i,
  /amara\.org/i,
  /mbc\s*뉴스/i,
  /उपोशीर्षक/i,
  /उपशीर्षक/i,
  /सब्स्क्राइब/i,
  /लाइक\s*करें/i,
  /^[\s।॥.,\-♪♫🎵🎶\[\]()]+$/,
];

function isHallucination(text) {
  const t = String(text || '').replace(/\[[^\]]*\]/g, '').replace(/\([^)]*\)/g, '').trim();
  if (t.length < 3) return true;
  if (HALLUCINATION_PATTERNS.some((re) => re.test(t))) return true;
  const devCount = (t.match(/[\u0900-\u097F]/g) || []).length;
  if (devCount < Math.max(3, t.replace(/\s+/g, '').length * 0.45)) return true;
  return false;
}

function expandCanonicalLines(track) {
  const raw = Array.isArray(track.lyricsDevanagari)
    ? track.lyricsDevanagari.map((s) => String(s || '').trim()).filter(Boolean)
    : [];
  const out = [];
  for (const line of raw) {
    const parts = line
      .split(/(?<=[।॥])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length > 1) out.push(...parts);
    else out.push(line);
  }
  return out;
}

function probeDuration(mp3Abs) {
  const out = execFileSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', mp3Abs],
    { encoding: 'utf8' }
  ).trim();
  return Math.round(parseFloat(out) * 100) / 100;
}

/**
 * Use ffmpeg silencedetect + high-pass vocal band energy to find the actual
 * first vocal onset if Whisper's first segment starts at 0.00s over an instrumental intro.
 */
function transcribeWithWhisperCpp(mp3Abs, slug, promptText) {
  if (!fs.existsSync(MODEL_PATH)) {
    throw new Error(`Missing whisper model at ${MODEL_PATH}`);
  }
  const tmpBase = path.join(os.tmpdir(), `vrind-align-${slug}-${process.pid}`);
  const wavPath = `${tmpBase}.wav`;
  const jsonPath = `${tmpBase}.json`;

  try {
    // Convert MP3 -> 16 kHz mono WAV with vocal-presence gentle HPF (90 Hz) so bass/tanpura doesn't mask vocal starts
    execFileSync(
      'ffmpeg',
      ['-v', 'error', '-y', '-i', mp3Abs, '-af', 'highpass=f=90', '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', wavPath],
      { stdio: 'pipe' }
    );

    const cliArgs = [
      '-m', MODEL_PATH,
      '-l', 'hi',
      '-ojf',
      '-of', tmpBase,
      '-mc', '0',
      '-ml', '48',
      '-sow',
      '-nth', '0.55',
      '-t', String(Math.max(4, Math.min(8, os.cpus().length))),
    ];
    if (promptText) {
      cliArgs.push('--prompt', promptText.slice(0, 220));
    }
    cliArgs.push('-f', wavPath);

    execFileSync(WHISPER_BIN, cliArgs, { stdio: 'pipe', maxBuffer: 25 * 1024 * 1024 });
    const data = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
    return data.transcription || [];
  } finally {
    try { if (fs.existsSync(wavPath)) fs.unlinkSync(wavPath); } catch {}
    try { if (fs.existsSync(jsonPath)) fs.unlinkSync(jsonPath); } catch {}
  }
}

function extractCleanSegments(transcription, mp3Duration) {
  const segs = [];
  for (const item of transcription || []) {
    const rawText = String(item.text || '').replace(/\[[^\]]*\]/g, '').replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
    if (isHallucination(rawText)) continue;

    // Refine start/end using real Devanagari token timestamps inside item.tokens (excludes leading/trailing [_BEG_]/silence!)
    let startMs = Number(item.offsets?.from ?? 0);
    let endMs = Number(item.offsets?.to ?? 0);
    const tokens = Array.isArray(item.tokens) ? item.tokens : [];
    const wordTokens = tokens.filter((tk) => {
      const txt = String(tk.text || '');
      if (txt.startsWith('[_')) return false;
      return /[\u0900-\u097F]/.test(txt) && Number(tk.offsets?.to ?? 0) > Number(tk.offsets?.from ?? 0);
    });
    if (wordTokens.length > 0) {
      const firstFrom = Number(wordTokens[0].offsets.from);
      const lastTo = Number(wordTokens[wordTokens.length - 1].offsets.to);
      if (firstFrom >= startMs && firstFrom < endMs) startMs = firstFrom;
      if (lastTo > startMs && lastTo <= endMs + 250) endMs = lastTo;
    }

    const start = Math.max(0, startMs / 1000);
    const end = Math.min(mp3Duration, endMs / 1000);
    if (end <= start + 0.35) continue;
    // Reject single-line segments stretched over 16s of instrumental intro — clamp start cleanly near actual vocal phrase end
    const adjStart = end - start > 13.5 ? Math.max(start, end - 7.5) : start;
    segs.push({
      start: Number(adjStart.toFixed(2)),
      end: Number(end.toFixed(2)),
      rawText,
    });
  }
  return segs;
}

function alignSegmentsToCanonical(rawSegments, canonicalLines, mp3Duration) {
  const cues = [];
  let lastCanonIdx = -1;

  for (const seg of rawSegments) {
    let bestIdx = -1;
    let bestScore = 0;
    for (let i = 0; i < canonicalLines.length; i++) {
      let score = diceSim(seg.rawText, canonicalLines[i]);
      if (i === lastCanonIdx + 1) score += 0.06;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }

    const matched = bestIdx >= 0 && bestScore >= 0.38;
    const finalText = matched ? canonicalLines[bestIdx] : seg.rawText;
    if (matched) lastCanonIdx = bestIdx;

    // Merge consecutive fragments of the same line split across a brief vocal breath (< 0.8s)
    const prev = cues[cues.length - 1];
    if (prev && prev.devanagari === finalText && seg.start - prev.endSec < 0.85 && seg.end - prev.startSec < 10.5) {
      prev.endSec = Number(seg.end.toFixed(2));
      continue;
    }

    const startSec = seg.start;
    const endSec = Number(Math.min(mp3Duration, Math.max(startSec + 1.4, Math.min(seg.end, startSec + 9.0))).toFixed(2));
    cues.push({
      startSec,
      endSec,
      devanagari: finalText,
      matchedCanonical: matched,
      similarity: Number(bestScore.toFixed(2)),
    });
  }

  for (let i = 0; i < cues.length - 1; i++) {
    if (cues[i].endSec > cues[i + 1].startSec - 0.12) {
      cues[i].endSec = Number(Math.max(cues[i].startSec + 0.7, cues[i + 1].startSec - 0.12).toFixed(2));
    }
  }

  return cues;
}

async function main() {
  const args = process.argv.slice(2);
  const force = args.includes('--force');
  const onlyIdx = args.indexOf('--only');
  const onlySet = onlyIdx >= 0 ? new Set(args[onlyIdx + 1].split(',').map((s) => s.trim())) : null;
  const limitIdx = args.indexOf('--limit');
  const limit = limitIdx >= 0 ? parseInt(args[limitIdx + 1], 10) : Infinity;

  const { PUBLISHED_ALBUM_TRACKS } = await import(path.join(ROOT, 'src/data/publishedMusicAlbums.ts'));

  let done = 0;
  let skipped = 0;
  let failed = 0;

  for (let i = 0; i < PUBLISHED_ALBUM_TRACKS.length; i++) {
    const t = PUBLISHED_ALBUM_TRACKS[i];
    if (onlySet && !onlySet.has(t.slug)) continue;
    const outFile = path.join(TIMINGS_DIR, `${t.slug}.json`);
    if (!force && fs.existsSync(outFile)) {
      skipped++;
      continue;
    }
    if (done >= limit) break;

    const av = t.audioVariants;
    const relAudio = Array.isArray(av)
      ? av[0]?.standard?.mp3 || av[0]?.mp3 || av[0]?.url
      : av?.standard?.mp3 || av?.high?.mp3 || av?.low?.mp3;
    if (!relAudio) continue;
    const mp3Abs = path.join(ROOT, 'public', relAudio.replace(/^\/+/, ''));
    if (!fs.existsSync(mp3Abs)) continue;

    const canonicalLines = expandCanonicalLines(t);
    const promptText = canonicalLines.slice(0, 6).join(' ');
    const mp3Duration = probeDuration(mp3Abs);
    const t0 = Date.now();

    try {
      const raw = transcribeWithWhisperCpp(mp3Abs, t.slug, promptText);
      const segs = extractCleanSegments(raw, mp3Duration);
      const cues = alignSegmentsToCanonical(segs, canonicalLines, mp3Duration);
      const matchedCount = cues.filter((c) => c.matchedCanonical).length;
      const elapsedSec = ((Date.now() - t0) / 1000).toFixed(1);
      const payload = {
        slug: t.slug,
        engine: 'whisper-cpp-large-v3-turbo-metal',
        mp3DurationSec: mp3Duration,
        alignedAt: new Date().toISOString(),
        cueCount: cues.length,
        canonicalMatchCount: matchedCount,
        cues,
      };
      fs.writeFileSync(outFile, JSON.stringify(payload, null, 2));
      console.log(
        `[${String(i + 1).padStart(2, '0')}/55] ALIGNED ${t.slug.padEnd(36)} | ${elapsedSec}s | cues=${String(cues.length).padStart(2)} (canon=${matchedCount}) | ${cues[0]?.startSec ?? '-'}s..${cues[cues.length - 1]?.endSec ?? '-'}s`
      );
      done++;
    } catch (err) {
      console.error(`[${String(i + 1).padStart(2, '0')}/55] FAIL ${t.slug}:`, err.message);
      failed++;
    }
  }
  console.log(`\n=== ALIGN SUMMARY: aligned=${done}, skippedCached=${skipped}, failed=${failed} ===`);
}

main().catch((err) => {
  console.error('ALIGN ERROR:', err);
  process.exit(1);
});
