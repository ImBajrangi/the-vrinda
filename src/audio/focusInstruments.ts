/**
 * Vrindopnishad Focus Instrument Synthesis Library (Phase 4 — Lazy-Loaded)
 *
 * Psychoacoustically engineered Web Audio voices grounded in docs/MUSIC_RESEARCH.md:
 * - Soft felt piano / Rhodes (warm damped harmonics, low centroid, mid-low register)
 * - Warm slow-attack harmonic pad + tonic/fifth evolving drone (smooth voice-led glides)
 * - Soft plucked instruments via Karplus-Strong physical modeling (harp, kalimba, handpan,
 *   marimba, fingerpicked nylon guitar) with near-zero playback CPU
 * - Sparse Tibetan / singing bowls (authentic inharmonic additive partials + slow beating)
 * - Airy legato cello / strings & breathy flute / ney
 * - Optional muted felt frame-pulse (no harsh snare, hi-hat, or bright transients)
 *
 * Reliability invariants:
 * - Every transient voice attaches `onended` + fallback GC timer to disconnect ALL nodes
 *   so 2+ hours of continuous playback leaks 0 Web Audio nodes.
 * - All voices respect spectral ceiling (<= 6.5 kHz LPF), soft attacks, narrow dynamic range,
 *   and gentle stereo placement.
 */

export type PluckTimbre = 'harp' | 'kalimba' | 'handpan' | 'marimba' | 'nylon-guitar';
export type LegatoTimbre = 'cello' | 'flute-ney';

export interface VoiceTracker {
  register: (entry: { sources: AudioScheduledSourceNode[]; nodes: AudioNode[] }) => () => void;
}

export interface NoteVoiceOptions {
  freqHz: number;
  startTime: number;
  durationSec: number;
  velocity01: number; // 0.1 .. 0.9
  pan?: number; // -0.55 .. +0.55 (subtle width, never harsh hard-pan)
  detuneCents?: number;
  reverbSend?: AudioNode | null;
  reverbAmount?: number;
  tracker?: VoiceTracker;
}

function createOptionalPanner(ctx: AudioContext, pan: number, startTime: number): AudioNode | null {
  if (typeof ctx.createStereoPanner !== 'function') return null;
  const p = ctx.createStereoPanner();
  p.pan.setValueAtTime(Math.max(-0.55, Math.min(0.55, pan)), startTime);
  return p;
}

function attachVoiceCleanup(
  ctx: AudioContext,
  primarySource: AudioScheduledSourceNode,
  sources: AudioScheduledSourceNode[],
  nodes: AudioNode[],
  stopAtSec: number,
  tracker?: VoiceTracker
): void {
  let cleaned = false;
  const unregister = tracker?.register({ sources, nodes });

  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    unregister?.();
    for (const n of nodes) {
      try {
        n.disconnect();
      } catch {}
    }
  };

  primarySource.onended = cleanup;
  const ms = Math.max(120, Math.round((stopAtSec - ctx.currentTime) * 1000) + 140);
  const timer = setTimeout(cleanup, ms);
  (timer as unknown as { unref?: () => void })?.unref?.();
}

function routeWithPanAndReverb(
  ctx: AudioContext,
  sourceOut: AudioNode,
  dest: AudioNode,
  pan: number,
  startTime: number,
  reverbSend: AudioNode | null | undefined,
  reverbAmount: number,
  nodes: AudioNode[]
): void {
  const panner = createOptionalPanner(ctx, pan, startTime);
  const finalDrySource = panner || sourceOut;
  if (panner) {
    sourceOut.connect(panner);
    nodes.push(panner);
  }
  finalDrySource.connect(dest);

  if (reverbSend && reverbAmount > 0.01) {
    const wet = ctx.createGain();
    wet.gain.setValueAtTime(Math.max(0.01, Math.min(0.65, reverbAmount)), startTime);
    finalDrySource.connect(wet);
    wet.connect(reverbSend);
    nodes.push(wet);
  }
}

/**
 * 1. Soft Felt Piano / Rhodes Voice
 * Warm fundamental + gently damped 2nd/3rd harmonics + felt filter rolloff.
 * Designed for sparse mid-low motifs (C3–E4) with soft attack and zero metallic harshness.
 */
export function triggerFeltPiano(
  ctx: AudioContext,
  dest: AudioNode,
  opts: NoteVoiceOptions
): void {
  const t = Math.max(ctx.currentTime, opts.startTime);
  const dur = Math.max(1.4, Math.min(7.0, opts.durationSec));
  const vel = Math.max(0.08, Math.min(0.85, opts.velocity01));
  const freq = Math.max(82, Math.min(988, opts.freqHz));
  const detune = opts.detuneCents ?? 0;

  const osc1 = ctx.createOscillator();
  osc1.type = 'sine';
  osc1.frequency.setValueAtTime(freq, t);
  osc1.detune.setValueAtTime(detune, t);

  const osc2 = ctx.createOscillator();
  osc2.type = 'triangle';
  osc2.frequency.setValueAtTime(freq * 2, t);
  osc2.detune.setValueAtTime(detune + 2.5, t);

  const osc3 = ctx.createOscillator();
  osc3.type = 'sine';
  osc3.frequency.setValueAtTime(freq * 3, t);

  const g2 = ctx.createGain();
  g2.gain.setValueAtTime(0.18 * vel, t);
  g2.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.55);

  const g3 = ctx.createGain();
  g3.gain.setValueAtTime(0.045 * vel, t);
  g3.gain.exponentialRampToValueAtTime(0.0005, t + dur * 0.25);

  // Warm felt low-pass filter closes smoothly like soft piano wool dampers
  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.frequency.setValueAtTime(Math.min(2200, freq * 4.5 + 420), t);
  lpf.frequency.exponentialRampToValueAtTime(Math.max(360, freq * 1.8), t + dur * 0.7);
  lpf.Q.setValueAtTime(0.6, t);

  const env = ctx.createGain();
  const peak = 0.24 * vel;
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(peak, t + 0.026);
  env.gain.exponentialRampToValueAtTime(peak * 0.32, t + Math.min(1.2, dur * 0.4));
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  osc1.connect(lpf);
  osc2.connect(g2);
  g2.connect(lpf);
  osc3.connect(g3);
  g3.connect(lpf);
  lpf.connect(env);

  const nodes: AudioNode[] = [osc1, osc2, osc3, g2, g3, lpf, env];
  routeWithPanAndReverb(ctx, env, dest, opts.pan ?? 0, t, opts.reverbSend, opts.reverbAmount ?? 0.34, nodes);

  const stopAt = t + dur + 0.08;
  osc1.start(t);
  osc2.start(t);
  osc3.start(t);
  osc1.stop(stopAt);
  osc2.stop(stopAt);
  osc3.stop(stopAt);

  attachVoiceCleanup(ctx, osc1, [osc1, osc2, osc3], nodes, stopAt, opts.tracker);
}

/**
 * 2. Karplus-Strong Physical-Model Soft Pluck (Harp / Kalimba / Handpan / Marimba / Nylon Guitar)
 * Synthesizes an organic waveguide buffer in < 0.15 ms so runtime CPU is virtually zero.
 */
function buildKarplusStrongBuffer(
  ctx: AudioContext,
  freqHz: number,
  durationSec: number,
  timbre: PluckTimbre,
  seed: number
): AudioBuffer {
  const sr = ctx.sampleRate || 44100;
  const totalSamples = Math.max(2048, Math.floor(sr * Math.min(5.0, durationSec)));
  const buf = ctx.createBuffer(1, totalSamples, sr);
  const out = buf.getChannelData(0);

  const delayLen = Math.max(16, Math.round(sr / Math.max(65, Math.min(1400, freqHz))));
  const ring = new Float32Array(delayLen);

  // Deterministic lightweight noise excitation smoothed for soft wooden/finger attack
  let s = (seed ^ Math.round(freqHz * 100)) >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s / 0xffffffff) * 2 - 1;
  };

  let exciteLp = 0;
  const exciteSmooth = timbre === 'nylon-guitar' ? 0.32 : timbre === 'marimba' ? 0.22 : timbre === 'handpan' ? 0.26 : 0.38;
  for (let i = 0; i < delayLen; i++) {
    // Raised-cosine window removes harsh pluck click
    const win = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / delayLen);
    exciteLp += exciteSmooth * (rand() - exciteLp);
    ring[i] = exciteLp * (0.4 + 0.6 * win);
  }

  const damping =
    timbre === 'harp'
      ? 0.9968
      : timbre === 'handpan'
        ? 0.9974
        : timbre === 'nylon-guitar'
          ? 0.9958
          : timbre === 'kalimba'
            ? 0.9945
            : 0.9922; // marimba decays warmly faster

  const blend = timbre === 'marimba' || timbre === 'handpan' ? 0.42 : 0.5;
  let ptr = 0;
  const attackSamples = Math.min(Math.floor(sr * 0.014), totalSamples);
  const releaseStart = Math.floor(totalSamples * 0.85);

  for (let i = 0; i < totalSamples; i++) {
    const nextPtr = (ptr + 1) % delayLen;
    const sample = ring[ptr];
    ring[ptr] = damping * (blend * sample + (1 - blend) * ring[nextPtr]);
    ptr = nextPtr;

    let env = 1;
    if (i < attackSamples) {
      env = i / attackSamples;
    } else if (i > releaseStart) {
      env = Math.max(0, 1 - (i - releaseStart) / (totalSamples - releaseStart));
    }
    out[i] = sample * env;
  }

  return buf;
}

export function triggerKarplusPluck(
  ctx: AudioContext,
  dest: AudioNode,
  opts: NoteVoiceOptions & { timbre: PluckTimbre; seed?: number }
): void {
  const t = Math.max(ctx.currentTime, opts.startTime);
  const dur = Math.max(1.2, Math.min(5.2, opts.durationSec));
  const vel = Math.max(0.08, Math.min(0.8, opts.velocity01));
  const freq = Math.max(98, Math.min(1180, opts.freqHz));

  const buf = buildKarplusStrongBuffer(ctx, freq, dur, opts.timbre, opts.seed ?? 1337);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  if (opts.detuneCents) src.detune.setValueAtTime(opts.detuneCents, t);

  // Soft tonal filter keeps spectral centroid warm and below harsh presence zone
  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  const cutoff =
    opts.timbre === 'marimba'
      ? 1450
      : opts.timbre === 'nylon-guitar'
        ? 1850
        : opts.timbre === 'handpan'
          ? 2200
          : opts.timbre === 'kalimba'
            ? 2600
            : 2900; // harp
  lpf.frequency.setValueAtTime(cutoff, t);
  lpf.Q.setValueAtTime(0.65, t);

  const outGain = ctx.createGain();
  outGain.gain.setValueAtTime(0.32 * vel, t);

  src.connect(lpf);
  lpf.connect(outGain);

  const sources: AudioScheduledSourceNode[] = [src];
  const nodes: AudioNode[] = [src, lpf, outGain];

  // For handpan / marimba / kalimba, reinforce the resonant warm body harmonic
  if (opts.timbre === 'handpan' || opts.timbre === 'marimba' || opts.timbre === 'kalimba') {
    const body = ctx.createOscillator();
    body.type = 'sine';
    body.frequency.setValueAtTime(freq, t);
    const bodyEnv = ctx.createGain();
    bodyEnv.gain.setValueAtTime(0.0001, t);
    bodyEnv.gain.linearRampToValueAtTime(0.14 * vel, t + 0.018);
    bodyEnv.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(dur * 0.75, 2.8));
    body.connect(bodyEnv);
    bodyEnv.connect(outGain);
    body.start(t);
    body.stop(t + dur + 0.05);
    sources.push(body);
    nodes.push(body, bodyEnv);
  }

  routeWithPanAndReverb(ctx, outGain, dest, opts.pan ?? 0, t, opts.reverbSend, opts.reverbAmount ?? 0.36, nodes);

  const stopAt = t + dur + 0.06;
  src.start(t);
  src.stop(stopAt);
  attachVoiceCleanup(ctx, src, sources, nodes, stopAt, opts.tracker);
}

/**
 * 3. Sparse Tibetan / Singing Bowl (Inharmonic Additive Synthesis with Gentle Beating)
 * Authentic partial ratios (~1.0, 2.756, 5.404) with subtle beat pairs and long meditative tail.
 * Use sparsely (every 18-35 s) so it soothes without grabbing attention.
 */
export function triggerSingingBowl(
  ctx: AudioContext,
  dest: AudioNode,
  opts: NoteVoiceOptions
): void {
  const t = Math.max(ctx.currentTime, opts.startTime);
  const dur = Math.max(5.5, Math.min(13.0, opts.durationSec));
  const vel = Math.max(0.06, Math.min(0.6, opts.velocity01));
  const baseHz = Math.max(130, Math.min(520, opts.freqHz));

  const partials: Array<{ ratio: number; beatHz: number; amp: number; decayMul: number }> = [
    { ratio: 1.0, beatHz: 0.45, amp: 0.52, decayMul: 1.0 },
    { ratio: 2.756, beatHz: 0.95, amp: 0.24, decayMul: 0.68 },
    { ratio: 5.404, beatHz: 1.4, amp: 0.075, decayMul: 0.38 },
  ];

  const sumGain = ctx.createGain();
  sumGain.gain.setValueAtTime(0.24 * vel, t);

  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.frequency.setValueAtTime(3800, t);
  lpf.Q.setValueAtTime(0.6, t);
  sumGain.connect(lpf);

  const sources: AudioScheduledSourceNode[] = [];
  const nodes: AudioNode[] = [sumGain, lpf];

  const stopAt = t + dur + 0.1;

  for (const p of partials) {
    const f = baseHz * p.ratio;
    if (f > 4400) continue;

    const oscA = ctx.createOscillator();
    oscA.type = 'sine';
    oscA.frequency.setValueAtTime(f, t);

    const oscB = ctx.createOscillator();
    oscB.type = 'sine';
    oscB.frequency.setValueAtTime(f + p.beatHz, t);

    const pEnv = ctx.createGain();
    pEnv.gain.setValueAtTime(0.0001, t);
    pEnv.gain.linearRampToValueAtTime(p.amp, t + 0.095);
    pEnv.gain.exponentialRampToValueAtTime(0.0001, t + dur * p.decayMul);

    oscA.connect(pEnv);
    oscB.connect(pEnv);
    pEnv.connect(sumGain);

    oscA.start(t);
    oscB.start(t);
    oscA.stop(stopAt);
    oscB.stop(stopAt);

    sources.push(oscA, oscB);
    nodes.push(oscA, oscB, pEnv);
  }

  routeWithPanAndReverb(ctx, lpf, dest, opts.pan ?? 0, t, opts.reverbSend, opts.reverbAmount ?? 0.52, nodes);

  if (sources[0]) {
    attachVoiceCleanup(ctx, sources[0], sources, nodes, stopAt, opts.tracker);
  }
}

/**
 * 4. Warm Legato Cello / Strings OR Airy Flute / Ney
 * Slow human breath/bow swells with restrained vibrato and warm high rolloff.
 */
export function triggerLegatoVoice(
  ctx: AudioContext,
  dest: AudioNode,
  opts: NoteVoiceOptions & { timbre: LegatoTimbre }
): void {
  const t = Math.max(ctx.currentTime, opts.startTime);
  const dur = Math.max(2.6, Math.min(9.5, opts.durationSec));
  const vel = Math.max(0.08, Math.min(0.7, opts.velocity01));
  const freq = opts.timbre === 'cello'
    ? Math.max(73, Math.min(392, opts.freqHz))
    : Math.max(220, Math.min(1046, opts.freqHz));

  const mainOsc = ctx.createOscillator();
  const subOsc = ctx.createOscillator();
  const lpf = ctx.createBiquadFilter();
  const env = ctx.createGain();

  // Gentle delayed vibrato LFO for natural acoustic warmth
  const vibOsc = ctx.createOscillator();
  vibOsc.type = 'sine';
  vibOsc.frequency.setValueAtTime(opts.timbre === 'cello' ? 4.3 : 4.6, t);
  const vibGain = ctx.createGain();
  vibGain.gain.setValueAtTime(0.0001, t);
  vibGain.gain.linearRampToValueAtTime(opts.timbre === 'cello' ? 6.5 : 8.0, t + Math.min(1.6, dur * 0.45));
  vibOsc.connect(vibGain);

  if (opts.timbre === 'cello') {
    mainOsc.type = 'sawtooth';
    subOsc.type = 'triangle';
    mainOsc.frequency.setValueAtTime(freq, t);
    subOsc.frequency.setValueAtTime(freq * 1.0018, t);
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(860, t);
    lpf.frequency.linearRampToValueAtTime(1250, t + dur * 0.42);
    lpf.frequency.linearRampToValueAtTime(640, t + dur);
    lpf.Q.setValueAtTime(1.1, t);
  } else {
    mainOsc.type = 'sine';
    subOsc.type = 'triangle';
    // Gentle ney/bansuri pitch ornament into note
    mainOsc.frequency.setValueAtTime(freq * 0.993, t);
    mainOsc.frequency.linearRampToValueAtTime(freq, t + 0.32);
    subOsc.frequency.setValueAtTime(freq * 2, t);
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(2100, t);
    lpf.Q.setValueAtTime(0.7, t);
  }

  vibGain.connect(mainOsc.detune);

  const subGain = ctx.createGain();
  subGain.gain.setValueAtTime(opts.timbre === 'cello' ? 0.45 : 0.09, t);

  const attackSec = Math.min(dur * 0.35, opts.timbre === 'cello' ? 1.35 : 0.85);
  const releaseStart = Math.max(t + attackSec + 0.2, t + dur * 0.58);
  const peak = (opts.timbre === 'cello' ? 0.16 : 0.15) * vel;

  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(peak, t + attackSec);
  env.gain.setValueAtTime(peak * 0.92, releaseStart);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  mainOsc.connect(lpf);
  subOsc.connect(subGain);
  subGain.connect(lpf);
  lpf.connect(env);

  const sources: AudioScheduledSourceNode[] = [mainOsc, subOsc, vibOsc];
  const nodes: AudioNode[] = [mainOsc, subOsc, vibOsc, vibGain, subGain, lpf, env];

  routeWithPanAndReverb(ctx, env, dest, opts.pan ?? 0, t, opts.reverbSend, opts.reverbAmount ?? 0.44, nodes);

  const stopAt = t + dur + 0.1;
  mainOsc.start(t);
  subOsc.start(t);
  vibOsc.start(t);
  mainOsc.stop(stopAt);
  subOsc.stop(stopAt);
  vibOsc.stop(stopAt);

  attachVoiceCleanup(ctx, mainOsc, sources, nodes, stopAt, opts.tracker);
}

/**
 * 5. Optional Soft Felt Pulse (50-80 BPM gentle muted frame-drum / heart-pace thump)
 * Zero snare, zero hi-hat, zero sharp transients — strictly < 260 Hz warm low pulse.
 */
export function triggerSoftPulse(
  ctx: AudioContext,
  dest: AudioNode,
  opts: { startTime: number; velocity01: number; accent?: boolean; tracker?: VoiceTracker }
): void {
  const t = Math.max(ctx.currentTime, opts.startTime);
  const vel = Math.max(0.05, Math.min(0.6, opts.velocity01)) * (opts.accent ? 1.12 : 0.82);

  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(opts.accent ? 108 : 94, t);
  osc.frequency.exponentialRampToValueAtTime(52, t + 0.11);

  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.frequency.setValueAtTime(220, t);
  lpf.Q.setValueAtTime(0.7, t);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(0.16 * vel, t + 0.022);
  env.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);

  osc.connect(lpf);
  lpf.connect(env);
  env.connect(dest);

  const stopAt = t + 0.34;
  osc.start(t);
  osc.stop(stopAt);

  attachVoiceCleanup(ctx, osc, [osc], [osc, lpf, env], stopAt, opts.tracker);
}

/**
 * 6. Continuous Evolving Warm Pad + Tonic/Fifth Grounding Drone Bed
 * Uses slow 0.02-0.08 Hz LFOs for alive, fatigue-free warmth and smooth frequency glides
 * (`glideToChord`) for click-free voice-led chord changes every 8-32 seconds.
 */
export interface HarmonicBedHandle {
  glideToChord: (freqsHz: number[], glideSec?: number) => void;
  setCutoffHz: (cutoffHz: number, rampSec?: number) => void;
  stopImmediate: () => void;
}

export function createHarmonicPadAndDroneBed(
  ctx: AudioContext,
  dest: AudioNode,
  reverbSend: AudioNode | null,
  opts: {
    tonicHz: number;
    initialChordHz: number[];
    cutoffHz: number;
    padAttackSec?: number;
    droneRatio?: number;
  }
): HarmonicBedHandle {
  const now = ctx.currentTime;
  const tonic = Math.max(65, Math.min(262, opts.tonicHz));
  const attackSec = Math.max(1.8, Math.min(6.0, opts.padAttackSec ?? 3.4));
  const droneFifth = opts.droneRatio ?? 1.4983; // Just-ish pure fifth (Pa)

  const bedGain = ctx.createGain();
  bedGain.gain.setValueAtTime(0.0001, now);
  bedGain.gain.linearRampToValueAtTime(1.0, now + attackSec);

  const mainLpf = ctx.createBiquadFilter();
  mainLpf.type = 'lowpass';
  mainLpf.frequency.setValueAtTime(Math.max(280, Math.min(2400, opts.cutoffHz)), now);
  mainLpf.Q.setValueAtTime(0.65, now);

  // Slow 0.037 Hz filter breathing LFO (subtle life without noticeable movement)
  const filterLfo = ctx.createOscillator();
  filterLfo.type = 'sine';
  filterLfo.frequency.setValueAtTime(0.037, now);
  const filterLfoDepth = ctx.createGain();
  filterLfoDepth.gain.setValueAtTime(Math.min(180, opts.cutoffHz * 0.16), now);
  filterLfo.connect(filterLfoDepth);
  filterLfoDepth.connect(mainLpf.frequency);

  mainLpf.connect(bedGain);

  const nodes: AudioNode[] = [bedGain, mainLpf, filterLfo, filterLfoDepth];
  const oscs: OscillatorNode[] = [filterLfo];

  // Subtle slow stereo width drift (0.025 Hz, max +-0.22 pan)
  const panner = createOptionalPanner(ctx, 0, now);
  if (panner && 'pan' in panner) {
    const panLfo = ctx.createOscillator();
    panLfo.type = 'sine';
    panLfo.frequency.setValueAtTime(0.025, now);
    const panDepth = ctx.createGain();
    panDepth.gain.setValueAtTime(0.18, now);
    panLfo.connect(panDepth);
    panDepth.connect((panner as StereoPannerNode).pan);
    panLfo.start(now);
    oscs.push(panLfo);
    nodes.push(panLfo, panDepth, panner);

    bedGain.connect(panner);
    panner.connect(dest);
    if (reverbSend) {
      const wet = ctx.createGain();
      wet.gain.setValueAtTime(0.28, now);
      panner.connect(wet);
      wet.connect(reverbSend);
      nodes.push(wet);
    }
  } else {
    bedGain.connect(dest);
    if (reverbSend) {
      const wet = ctx.createGain();
      wet.gain.setValueAtTime(0.28, now);
      bedGain.connect(wet);
      wet.connect(reverbSend);
      nodes.push(wet);
    }
  }

  // Layer A: Grounding Tonic + Fifth Drone with slow incommensurable amplitude LFOs
  const droneSpec: Array<{ freq: number; type: OscillatorType; amp: number; lfoHz: number; depth: number }> = [
    { freq: tonic, type: 'sine', amp: 0.24, lfoHz: 0.031, depth: 0.035 },
    { freq: tonic * droneFifth, type: 'triangle', amp: 0.12, lfoHz: 0.047, depth: 0.028 },
    { freq: tonic * 2.0, type: 'sine', amp: 0.11, lfoHz: 0.061, depth: 0.025 },
    { freq: tonic * 0.5, type: 'sine', amp: 0.11, lfoHz: 0.023, depth: 0.02 },
  ];

  for (const d of droneSpec) {
    const o = ctx.createOscillator();
    o.type = d.type;
    o.frequency.setValueAtTime(d.freq, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(d.amp, now);
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(d.lfoHz, now);
    const ld = ctx.createGain();
    ld.gain.setValueAtTime(d.depth, now);
    lfo.connect(ld);
    ld.connect(g.gain);
    o.connect(g);
    g.connect(mainLpf);
    o.start(now);
    lfo.start(now);
    oscs.push(o, lfo);
    nodes.push(o, g, lfo, ld);
  }

  // Layer B: 4-Voice Smoothly Gliding Warm Pad (triangle + soft detuned sine pairs)
  const padVoicePairs: Array<{ a: OscillatorNode; b: OscillatorNode }> = [];
  const initFreqs = opts.initialChordHz.length >= 4
    ? opts.initialChordHz.slice(0, 4)
    : [tonic, tonic * 1.25, tonic * 1.5, tonic * 2.0];

  for (let i = 0; i < 4; i++) {
    const f = initFreqs[i] ?? tonic * 1.5;
    const oscA = ctx.createOscillator();
    oscA.type = 'triangle';
    oscA.frequency.setValueAtTime(f, now);

    const oscB = ctx.createOscillator();
    oscB.type = 'sine';
    oscB.frequency.setValueAtTime(f * 1.0022, now); // +3.8 cents lush chorus warmth

    const vGain = ctx.createGain();
    vGain.gain.setValueAtTime(0.072, now);

    oscA.connect(vGain);
    oscB.connect(vGain);
    vGain.connect(mainLpf);

    oscA.start(now);
    oscB.start(now);
    oscs.push(oscA, oscB);
    nodes.push(oscA, oscB, vGain);
    padVoicePairs.push({ a: oscA, b: oscB });
  }

  filterLfo.start(now);

  return {
    glideToChord: (freqsHz: number[], glideSec = 4.5) => {
      const t = ctx.currentTime;
      const tau = Math.max(0.6, glideSec / 3);
      for (let i = 0; i < padVoicePairs.length; i++) {
        const target = freqsHz[i];
        if (!target || !Number.isFinite(target)) continue;
        try {
          padVoicePairs[i].a.frequency.setTargetAtTime(target, t, tau);
          padVoicePairs[i].b.frequency.setTargetAtTime(target * 1.0022, t, tau);
        } catch {}
      }
    },
    setCutoffHz: (cutoffHz: number, rampSec = 3.0) => {
      const t = ctx.currentTime;
      const clamped = Math.max(240, Math.min(2800, cutoffHz));
      try {
        mainLpf.frequency.setTargetAtTime(clamped, t, Math.max(0.25, rampSec / 3));
      } catch {}
    },
    stopImmediate: () => {
      for (const o of oscs) {
        try {
          o.stop();
        } catch {}
      }
      for (const n of nodes) {
        try {
          n.disconnect();
        } catch {}
      }
    },
  };
}
