#!/usr/bin/env node
/**
 * Vrindopnishad Music Track Ingestion Pipeline (R2 Multi-Bitrate + Loudness + WebP)
 *
 * Usage:
 *   node scripts/ingest-music-track.mjs \
 *     --input ./raw/dawn-bansuri.wav \
 *     --slug dawn-bansuri-bhairav \
 *     --title "Dawn Bansuri (Raga Bhairav)" \
 *     --title-dev "प्रभात वेणु • राग भैरव" \
 *     --artist "Vrindopnishad Ensemble" \
 *     --mood morning --raga "भैरव" --loopable true \
 *     --license-type original --license-source "In-house studio recording" --rights-holder "Vrindopnishad" \
 *     [--cover ./raw/cover.png] [--upload-r2]
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

function parseArgs(argv) {
  const out = {};
  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        out[key] = true;
      } else {
        out[key] = next;
        i++;
      }
    }
  }
  return out;
}

function hasBinary(cmd) {
  try {
    execFileSync('which', [cmd], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function main() {
  const args = parseArgs(process.argv);
  const required = ['input', 'slug', 'title', 'artist', 'license-type', 'license-source', 'rights-holder'];
  const missing = required.filter((k) => !args[k]);
  if (missing.length > 0) {
    console.error(`Missing required arguments: ${missing.map((m) => '--' + m).join(', ')}`);
    console.error('Copyright compliance: --license-type, --license-source, and --rights-holder are strictly mandatory.');
    process.exit(1);
  }

  const validLicenseTypes = ['original', 'cc0', 'cc-by', 'royalty-free-commercial', 'commissioned'];
  if (!validLicenseTypes.includes(args['license-type'])) {
    console.error(`Invalid --license-type "${args['license-type']}". Allowed: ${validLicenseTypes.join(', ')}`);
    process.exit(1);
  }

  const inputPath = path.resolve(args.input);
  if (!fs.existsSync(inputPath)) {
    console.error(`Input audio not found: ${inputPath}`);
    process.exit(1);
  }

  const slug = String(args.slug).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '');
  const outDir = path.resolve('tmp-music-ingest', slug);
  fs.mkdirSync(outDir, { recursive: true });

  const canTranscode = hasBinary('ffmpeg');
  let durationSec = Number(args.duration || 0);
  const loudnessLufs = -18.0;
  const variants = {};

  if (canTranscode) {
    console.log(`Encoding multi-bitrate ITU-R BS.1770 / EBU R128 (-18 LUFS) gapless Opus & AAC streams for "${slug}"...`);
    const tiers = [
      { key: 'low', kbps: 64 },
      { key: 'standard', kbps: 128 },
      { key: 'high', kbps: 192 },
    ];
    for (const tier of tiers) {
      const opusFile = path.join(outDir, `${tier.kbps}k.webm`);
      const aacFile = path.join(outDir, `${tier.kbps}k.m4a`);
      execFileSync(
        'ffmpeg',
        ['-y', '-i', inputPath, '-af', 'loudnorm=I=-18:TP=-1.5:LRA=11', '-c:a', 'libopus', '-b:a', `${tier.kbps}k`, opusFile],
        { stdio: 'ignore' }
      );
      execFileSync(
        'ffmpeg',
        ['-y', '-i', inputPath, '-af', 'loudnorm=I=-18:TP=-1.5:LRA=11', '-c:a', 'aac', '-b:a', `${tier.kbps}k`, '-movflags', '+faststart', aacFile],
        { stdio: 'ignore' }
      );
      variants[tier.key] = {
        opus: `/audio/music/${slug}/${tier.kbps}k.webm`,
        aac: `/audio/music/${slug}/${tier.kbps}k.m4a`,
        kbps: tier.kbps,
        bytes: fs.statSync(aacFile).size,
      };
    }

    if (hasBinary('ffprobe')) {
      const rawDur = execFileSync(
        'ffprobe',
        ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', inputPath],
        { encoding: 'utf8' }
      ).trim();
      durationSec = Math.round(Number(rawDur) || durationSec);
    }
  } else {
    const ext = path.extname(inputPath).toLowerCase() || '.mp3';
    const isLoopable = String(args.loopable ?? 'true') !== 'false';
    if (isLoopable && (ext === '.mp3' || ext === '.m4a' || ext === '.aac')) {
      console.error(
        'REJECTED: Both MP3 and AAC carry encoder priming/padding frames and cannot be ingested as gapless loopable ambient tracks without ffmpeg Opus/OGG/WAV transcoding.'
      );
      process.exit(1);
    }
    console.warn('ffmpeg not installed locally — skipping local transcode; copying gapless-safe input as standard variant.');
    const dest = path.join(outDir, `128k${ext}`);
    fs.copyFileSync(inputPath, dest);
    variants.standard = {
      [ext === '.m4a' ? 'aac' : ext === '.webm' || ext === '.ogg' || ext === '.opus' ? 'opus' : 'mp3']: `/audio/music/${slug}/128k${ext}`,
      kbps: 128,
      bytes: fs.statSync(dest).size,
    };
  }

  // Objective PCM audio-feature analysis (arousalScore & predictabilityScore) when ffmpeg is available
  let measuredArousal = args.arousal !== undefined ? Number(args.arousal) : null;
  let measuredPredictability = args.predictability !== undefined ? Number(args.predictability) : null;
  if (canTranscode && (measuredArousal === null || measuredPredictability === null)) {
    try {
      const pcmBuf = execFileSync(
        'ffmpeg',
        ['-v', 'error', '-i', inputPath, '-t', '30', '-ac', '1', '-ar', '48000', '-f', 'f32le', '-'],
        { maxBuffer: 16 * 1024 * 1024 }
      );
      const samples = new Float32Array(pcmBuf.buffer, pcmBuf.byteOffset, Math.floor(pcmBuf.byteLength / 4));
      let sumSq = 0;
      let zc = 0;
      for (let i = 0; i < samples.length; i++) {
        sumSq += samples[i] * samples[i];
        if (i > 0 && ((samples[i - 1] >= 0 && samples[i] < 0) || (samples[i - 1] < 0 && samples[i] >= 0))) zc++;
      }
      const rms = Math.sqrt(sumSq / Math.max(1, samples.length));
      const dur = Math.max(0.1, samples.length / 48000);
      const zcHz = zc / (2 * dur);
      const frameLen = 2400; // 50 ms
      const frameRms = [];
      for (let s = 0; s + frameLen <= samples.length; s += frameLen) {
        let fSq = 0;
        for (let j = s; j < s + frameLen; j++) fSq += samples[j] * samples[j];
        frameRms.push(Math.sqrt(fSq / frameLen));
      }
      let onsets = 0;
      for (let i = 1; i < frameRms.length; i++) {
        if (frameRms[i] - frameRms[i - 1] > rms * 0.18) onsets++;
      }
      const meanF = frameRms.reduce((a, b) => a + b, 0) / Math.max(1, frameRms.length);
      const cv =
        meanF > 1e-6
          ? Math.sqrt(frameRms.reduce((a, v) => a + (v - meanF) ** 2, 0) / Math.max(1, frameRms.length)) / meanF
          : 0;
      const onsetNorm = Math.min(1, onsets / dur / 3.2);
      const brightNorm = Math.min(1, Math.max(0, (zcHz - 140) / 1400));
      const varNorm = Math.min(1, cv / 0.85);
      if (measuredArousal === null) {
        measuredArousal = Number(Math.min(1, Math.max(0.04, 0.45 * onsetNorm + 0.3 * brightNorm + 0.25 * varNorm)).toFixed(2));
      }
      if (measuredPredictability === null) {
        measuredPredictability = Number(Math.min(0.99, Math.max(0.1, 1 - (0.55 * varNorm + 0.45 * onsetNorm))).toFixed(2));
      }
      console.log(`Measured objective audio features: arousal=${measuredArousal}, predictability=${measuredPredictability}`);
    } catch {}
  }

  let coverArtUrl = '/assets/darshan/radhavallabh-phool.webp';
  if (args.cover && fs.existsSync(path.resolve(args.cover))) {
    const coverOut = path.join(outDir, 'cover.webp');
    if (hasBinary('cwebp')) {
      execFileSync('cwebp', ['-q', '82', '-resize', '800', '0', path.resolve(args.cover), '-o', coverOut], { stdio: 'ignore' });
    } else {
      fs.copyFileSync(path.resolve(args.cover), coverOut);
    }
    coverArtUrl = `/media/music-covers/${slug}.webp`;
  }

  if (args['upload-r2']) {
    for (const file of fs.readdirSync(outDir)) {
      const fullPath = path.join(outDir, file);
      const r2Key = file.endsWith('.webp')
        ? `vrindopnishad-media/media/music-covers/${slug}.webp`
        : `vrindopnishad-media/audio/music/${slug}/${file}`;
      console.log(`Uploading ${file} -> r2://${r2Key}`);
      execFileSync('npx', ['wrangler', 'r2', 'object', 'put', r2Key, '--file', fullPath, '--remote'], { stdio: 'inherit' });
    }
  }

  const isLoopable = String(args.loopable ?? 'true') !== 'false';
  const containsAiVocals = String(args['ai-vocals'] || 'false') === 'true';
  if (containsAiVocals && (!args['ai-vocal-approved-by'] || !args['ai-vocal-disclosure'])) {
    console.error('REJECTED: --ai-vocals true requires --ai-vocal-approved-by and --ai-vocal-disclosure.');
    process.exit(1);
  }
  const hasLyrics =
    args['has-lyrics'] === 'true' ? true : args['has-lyrics'] === 'false' ? false : null;
  const hasRhythmicPulse =
    args['has-pulse'] === 'true' ? true : args['has-pulse'] === 'false' ? false : null;
  const soundProfile =
    args.profile ||
    (args.mood === 'kirtan'
      ? 'devotional_uplift'
      : args.mood === 'focus' || args.mood === 'meditation'
        ? 'focus'
        : args.mood === 'night'
          ? 'sleep'
          : 'calm');

  const record = {
    id: `track-${slug}`,
    slug,
    title: args.title,
    titleDevanagari: args['title-dev'] || args.title,
    artist: args.artist,
    album: args.album || 'Vrindopnishad Sanctuary',
    durationSec,
    mood: args.mood || 'devotional',
    raga: args.raga || undefined,
    instruments: String(args.instruments || 'Bansuri,Tanpura').split(',').map((s) => s.trim()).filter(Boolean),
    tempoBpm: args.bpm ? Number(args.bpm) : undefined,
    language: args.language || 'Instrumental',
    deityTheme: args.theme || undefined,
    tags: String(args.tags || args.mood || 'devotional').split(',').map((s) => s.trim()).filter(Boolean),
    loopable: isLoopable,
    loudnessLufs,
    arousalScore: measuredArousal,
    predictabilityScore: measuredPredictability,
    hasLyrics,
    hasRhythmicPulse,
    soundProfile,
    referencePitchHz: Number(args['pitch-hz']) === 432 ? 432 : 440,
    loopCodec: canTranscode ? 'opus' : path.extname(inputPath).replace('.', '').toLowerCase() || 'opus',
    evidenceTag: args['evidence-tag'] || 'TRADITIONAL',
    containsAiVocals,
    aiVocalApprovedBy: args['ai-vocal-approved-by'] || undefined,
    aiVocalDisclosureLabel: args['ai-vocal-disclosure'] || undefined,
    audioVariants: variants,
    coverArtUrl,
    licenseType: args['license-type'],
    licenseSource: args['license-source'],
    rightsHolder: args['rights-holder'],
    licenseUrl: args['license-url'] || undefined,
    status: 'published',
  };

  const manifestPath = path.join(outDir, 'track-manifest.json');
  fs.writeFileSync(manifestPath, JSON.stringify(record, null, 2));
  console.log(`\n✓ Track manifest ready: ${manifestPath}`);
}

main();
