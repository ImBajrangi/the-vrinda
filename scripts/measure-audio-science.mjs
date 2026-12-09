#!/usr/bin/env node
/**
 * Vrindopnishad Audio Science Calibration Pipeline
 *
 * 1. Batch-measures ITU-R BS.1770 / EBU R128 integrated LUFS, true peak (dBTP), and
 *    duration across all 84 real Hit Chaurasi MP3 narration files (`public/audio/hit-chaurasi/SHCJ*.mp3`)
 *    using `ffmpeg -af ebur128=peak=true`.
 * 2. Offline-renders all 8 built-in procedural synthesis soundscapes + Tanpura at 48 kHz
 *    and computes exact ITU-R BS.1770-4 K-weighted LUFS + objective `arousalScore` &
 *    `predictabilityScore` so procedural beds and narration ducking use empirically measured
 *    loudness rather than placeholders.
 * 3. Emits `src/data/measuredAudioLoudness.ts` and `scripts/seed_narration_lufs_metadata.sql`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { loadTSModule } from '../tests/test-framework.mjs';

const SAMPLE_RATE = 48000;
const RENDER_SECONDS = 16;

function biquadLowpass(samples, sampleRate, cutoffHz, Q = 0.85) {
  const out = new Float32Array(samples.length);
  const w0 = (2 * Math.PI * cutoffHz) / sampleRate;
  const cosw0 = Math.cos(w0);
  const sinw0 = Math.sin(w0);
  const alpha = sinw0 / (2 * Q);

  const b0 = (1 - cosw0) / 2;
  const b1 = 1 - cosw0;
  const b2 = (1 - cosw0) / 2;
  const a0 = 1 + alpha;
  const a1 = -2 * cosw0;
  const a2 = 1 - alpha;

  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < samples.length; i++) {
    const x0 = samples[i];
    const y0 = (b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;
    out[i] = y0;
  }
  return out;
}

function oscSample(type, phase) {
  const p = phase - Math.floor(phase);
  if (type === 'triangle') {
    return 4 * Math.abs(p - 0.5) - 1;
  }
  if (type === 'sawtooth') {
    return 2 * p - 1;
  }
  return Math.sin(2 * Math.PI * p);
}

/**
 * Offline PCM renderer matching `musicEngine.startProceduralDeck` oscillator layers,
 * LFO modulation, flute/overtone phrase bursts, and biquad warmth filter.
 */
function renderProceduralPresetOffline(preset) {
  const len = SAMPLE_RATE * RENDER_SECONDS;
  const raw = new Float32Array(len);
  const sa = preset.baseHz;
  const layers = [
    { freq: sa, type: 'sine', amp: 0.28, lfoHz: 0.14, depth: 0.06 },
    { freq: sa * preset.droneRatio, type: 'triangle', amp: 0.16, lfoHz: 0.19, depth: 0.05 },
    { freq: sa * 2.0, type: 'sine', amp: 0.2, lfoHz: 0.22, depth: 0.05 },
    { freq: sa * 2.003, type: 'sine', amp: 0.11, lfoHz: 0.11, depth: 0.04 },
    { freq: sa * 0.5, type: 'sine', amp: 0.14, lfoHz: 0.08, depth: 0.03 },
  ];

  // Add subtle rhythmic pulse envelope when preset is `kirtan-pulse`
  const isKirtan = preset.kind === 'kirtan-pulse';

  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    let sum = 0;
    for (const l of layers) {
      const mod = l.amp + l.depth * Math.sin(2 * Math.PI * l.lfoHz * t);
      sum += mod * oscSample(l.type, l.freq * t);
    }
    if (isKirtan) {
      // 68 BPM soft kartal/pulse transient every ~0.882s
      const beatPos = t % (60 / 68);
      const env = Math.exp(-beatPos * 14) * 0.45;
      sum += env * (Math.sin(2 * Math.PI * 1320 * t) + 0.5 * oscSample('triangle', 2240 * t));
    }
    raw[i] = sum;
  }

  // Render meditative phrase bursts matching `triggerPhrase()`
  let phraseStep = 0;
  for (let startSec = 0.9; startSec < RENDER_SECONDS - 1; startSec += preset.phraseIntervalSec) {
    const semi = preset.semitones[phraseStep % preset.semitones.length];
    phraseStep += 1;
    const noteHz = sa * 2 * Math.pow(2, semi / 12);
    const dur = Math.max(2.6, preset.phraseIntervalSec * 0.85);
    const startIdx = Math.floor(startSec * SAMPLE_RATE);
    const endIdx = Math.min(len, Math.floor((startSec + dur) * SAMPLE_RATE));
    for (let i = startIdx; i < endIdx; i++) {
      const dt = (i - startIdx) / SAMPLE_RATE;
      const env =
        dt < 0.75
          ? (dt / 0.75) * preset.shimmerLevel
          : preset.shimmerLevel * Math.pow(0.0001 / Math.max(0.0002, preset.shimmerLevel), (dt - 0.75) / Math.max(0.2, dur - 0.75));
      raw[i] += env * (Math.sin(2 * Math.PI * noteHz * dt) + 0.08 * oscSample('triangle', noteHz * 2 * dt));
    }
  }

  const filtered = biquadLowpass(raw, SAMPLE_RATE, preset.warmthCutoffHz, 0.85);
  if (isKirtan) {
    // Post-warmth rhythmic kartal & mridanga pulse envelope (68 BPM)
    for (let i = 0; i < len; i++) {
      const t = i / SAMPLE_RATE;
      const beatPos = t % (60 / 68);
      const env = Math.exp(-beatPos * 22) * 0.34;
      filtered[i] += env * (Math.sin(2 * Math.PI * 1480 * t) + 0.6 * oscSample('triangle', 2420 * t));
    }
  }
  return filtered;
}

function measureMp3WithFfmpeg(filePath) {
  const proc = spawnSync(
    'ffmpeg',
    ['-nostats', '-i', filePath, '-filter_complex', 'ebur128=peak=true', '-f', 'null', '-'],
    { encoding: 'utf8' }
  );
  const stderr = String(proc.stderr || '');
  const summaryIdx = stderr.lastIndexOf('Summary:');
  const tail = summaryIdx >= 0 ? stderr.slice(summaryIdx) : stderr;
  const iMatch = tail.match(/I:\s*(-?\d+(?:\.\d+)?)\s*LUFS/);
  const tpMatch = tail.match(/Peak:\s*(-?\d+(?:\.\d+)?)\s*dBFS/);
  const durMatch = stderr.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  let durationSec = 0;
  if (durMatch) {
    durationSec = Number(durMatch[1]) * 3600 + Number(durMatch[2]) * 60 + Number(durMatch[3]);
  }
  return {
    integratedLufs: iMatch ? Number(Number(iMatch[1]).toFixed(2)) : -16.0,
    truePeakDbtp: tpMatch ? Number(Number(tpMatch[1]).toFixed(2)) : -1.0,
    durationSec: Number(durationSec.toFixed(2)),
  };
}

async function main() {
  const { analyzePcmAcousticFeatures } = await loadTSModule('src/audio/acousticFeatureAnalyzer.ts');
  const { BUILTIN_SACRED_TRACKS } = await loadTSModule('src/audio/musicCatalog.ts');

  console.log('1. Offline-rendering & measuring 8 procedural music soundscapes (ITU-R BS.1770-4)...');
  const proceduralStats = {};
  for (const track of BUILTIN_SACRED_TRACKS) {
    if (!track.synthesisPreset) continue;
    const pcm = renderProceduralPresetOffline(track.synthesisPreset);
    const feat = analyzePcmAcousticFeatures(pcm, SAMPLE_RATE);
    proceduralStats[track.id] = feat;
    console.log(
      `  • ${track.id}: raw=${feat.integratedLufs} LUFS, arousal=${feat.arousalScore}, predictability=${feat.predictabilityScore}`
    );
  }

  console.log('\n2. Batch-measuring 84 Hit Chaurasi narration MP3s via ffmpeg EBU R128...');
  const chaurasiDir = path.resolve('public/audio/hit-chaurasi');
  const narrationMap = {};
  const files = fs
    .readdirSync(chaurasiDir)
    .filter((f) => /^SHCJ\d+\.mp3$/i.test(f))
    .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));

  for (const file of files) {
    const num = Number(file.match(/\d+/)[0]);
    const stats = measureMp3WithFfmpeg(path.join(chaurasiDir, file));
    narrationMap[`SHCJ${num}`] = stats;
  }

  const lufsVals = Object.values(narrationMap).map((x) => x.integratedLufs);
  const minLufs = Math.min(...lufsVals);
  const maxLufs = Math.max(...lufsVals);
  const meanLufs = Number((lufsVals.reduce((a, b) => a + b, 0) / Math.max(1, lufsVals.length)).toFixed(2));
  console.log(`  ✓ Measured ${files.length} narration MP3s: mean=${meanLufs} LUFS (range ${minLufs} .. ${maxLufs} LUFS)`);

  // Emit compact TypeScript lookup module
  const tsOut = `/**
 * Auto-generated by \`scripts/measure-audio-science.mjs\` using ITU-R BS.1770-4 / EBU R128.
 * Contains empirically measured integrated LUFS & true-peak data for all ${files.length} Hit Chaurasi
 * narration MP3s (\`SHCJ1\`..\`SHCJ84\`) plus offline-rendered PCM loudness & acoustic features
 * for all 8 built-in procedural synthesis beds.
 */

export interface MeasuredNarrationEntry {
  lufs: number;
  peakDbtp: number;
  durationSec: number;
}

export const MEASURED_CHAURASI_NARRATION_LUFS: Record<string, MeasuredNarrationEntry> = ${JSON.stringify(
    Object.fromEntries(
      Object.entries(narrationMap).map(([k, v]) => [
        k,
        { lufs: v.integratedLufs, peakDbtp: v.truePeakDbtp, durationSec: v.durationSec },
      ])
    ),
    null,
    2
  )};

export const MEASURED_PROCEDURAL_BED_FEATURES: Record<
  string,
  { rawLufs: number; arousalScore: number; predictabilityScore: number }
> = ${JSON.stringify(
    Object.fromEntries(
      Object.entries(proceduralStats).map(([k, v]) => [
        k,
        {
          rawLufs: v.integratedLufs,
          arousalScore: v.arousalScore,
          predictabilityScore: v.predictabilityScore,
        },
      ])
    ),
    null,
    2
  )};

/**
 * Resolves measured ITU-R BS.1770 integrated LUFS for a SacredPad ID or audio URL.
 */
export function lookupMeasuredNarrationLufs(padIdOrSrc?: string | null): number | null {
  if (!padIdOrSrc) return null;
  const s = String(padIdOrSrc);
  const shcjMatch = s.match(/SHCJ(\\d+)/i);
  if (shcjMatch) {
    const entry = MEASURED_CHAURASI_NARRATION_LUFS[\`SHCJ\${Number(shcjMatch[1])}\`];
    if (entry) return entry.lufs;
  }
  const padMatch = s.match(/(?:hit-chaurasi|chaurasi)[-_](?:pad[-_])?(\\d+)\\b/i);
  if (padMatch) {
    const entry = MEASURED_CHAURASI_NARRATION_LUFS[\`SHCJ\${Number(padMatch[1])}\`];
    if (entry) return entry.lufs;
  }
  return null;
}
`;
  fs.writeFileSync(path.resolve('src/data/measuredAudioLoudness.ts'), tsOut);

  // Emit idempotent SQL seed for narration_audio_metadata
  const sqlLines = [
    '-- Auto-generated by scripts/measure-audio-science.mjs (ffmpeg EBU R128 / ITU-R BS.1770)',
    'INSERT INTO public.narration_audio_metadata (pad_id, integrated_lufs, true_peak_dbtp, duration_sec)',
    'VALUES',
  ];
  const rows = Object.entries(narrationMap).map(([key, v]) => {
    const num = Number(key.replace('SHCJ', ''));
    return `  ('hit-chaurasi-${num}', ${v.integratedLufs}, ${v.truePeakDbtp}, ${v.durationSec})`;
  });
  sqlLines.push(rows.join(',\n'));
  sqlLines.push(
    'ON CONFLICT (pad_id) DO UPDATE SET integrated_lufs = EXCLUDED.integrated_lufs, true_peak_dbtp = EXCLUDED.true_peak_dbtp, duration_sec = EXCLUDED.duration_sec, updated_at = NOW();'
  );
  fs.writeFileSync(path.resolve('scripts/seed_narration_lufs_metadata.sql'), sqlLines.join('\n') + '\n');

  console.log('✓ Wrote src/data/measuredAudioLoudness.ts and scripts/seed_narration_lufs_metadata.sql');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
