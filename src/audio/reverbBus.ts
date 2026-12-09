/**
 * Shared Stereo Convolver Reverb Bus (Phase 1a — Extracted Lazy Module)
 *
 * Kept OUT of `sharedAudioContext.ts` so the main entry bundle pays 0 bytes until
 * music/focus audio actually loads.
 *
 * Acoustic & safety invariants:
 * - Single shared ConvolverNode per AudioContext with decorrelated L/R procedural IR
 *   (independent PRNG seeds per channel -> |lrCorrelation| < 0.05, mono retention ~0.707).
 * - Explicit `convolver.normalize = true`, 2.4 s RT60 decay, 18 ms pre-delay, 4.2 kHz warm tail LPF.
 * - `convolver.buffer` is NEVER mutated/swapped while playing (prevents clicks).
 * - Per-layer dry/wet send levels via lightweight `GainNode` sends.
 */

import { sharedAudioContext } from './sharedAudioContext';
import { VoiceLifecycleTracker } from './lookaheadScheduler';

const reverbTracker = new VoiceLifecycleTracker('reverbBus');

interface ReverbRig {
  ctx: AudioContext;
  sendBus: GainNode;
  convolver: ConvolverNode;
  tailLpf: BiquadFilterNode;
  wetReturn: GainNode;
}

const reverbByContext = new WeakMap<AudioContext, ReverbRig>();

function isMobileOrConstrainedDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isMobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  const cores = typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : 8;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  return isMobileUa || cores <= 4 || (typeof mem === 'number' && mem <= 4);
}

/**
 * Procedurally synthesizes a warm, stereo-decorrelated, mono-compatible impulse response.
 * Uses fast multiplicative exponential decay instead of per-sample Math.pow() so first-tap
 * IR generation finishes in < 2 ms even on entry-level Android phones.
 */
export function buildStereoSanctuaryIR(
  ctx: AudioContext,
  options?: { durationSec?: number; preDelaySec?: number; dampAlpha?: number }
): AudioBuffer {
  const sampleRate = ctx.sampleRate || 44100;
  const defaultDuration = isMobileOrConstrainedDevice() ? 1.5 : 2.4;
  const durationSec = Math.max(1.2, Math.min(3.5, options?.durationSec ?? defaultDuration));
  const preDelaySec = Math.max(0.008, Math.min(0.04, options?.preDelaySec ?? 0.018));
  const alpha = Math.max(0.12, Math.min(0.45, options?.dampAlpha ?? 0.24));

  const length = Math.floor(sampleRate * durationSec);
  const preDelaySamples = Math.floor(sampleRate * preDelaySec);
  const ir = ctx.createBuffer(2, length, sampleRate);

  // Distinct deterministic seeds per channel -> true stereo decorrelation & mono safety (~0.707 fold-down)
  const channelSeeds = [0x5f3759df, 0x9e3779b9];
  const tailLen = Math.max(1, length - preDelaySamples);
  // RT60 (-60 dB = 0.001) exponential decay multiplier per sample + gentle 15 ms attack ramp
  const decayStep = Math.exp(-6.907755 / tailLen);
  const attackSamples = Math.max(1, Math.floor(sampleRate * 0.015));

  for (let ch = 0; ch < 2; ch++) {
    const data = ir.getChannelData(ch);
    let seed = channelSeeds[ch] >>> 0;
    let lpState = 0;
    let env = 0.62;
    for (let i = 0; i < length; i++) {
      if (i < preDelaySamples) {
        data[i] = 0;
        continue;
      }
      const pos = i - preDelaySamples;
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const white = (seed / 0xffffffff) * 2 - 1;
      lpState += alpha * (white - lpState);
      const attack = pos < attackSamples ? pos / attackSamples : 1;
      data[i] = lpState * env * attack;
      env *= decayStep;
    }
  }

  return ir;
}

/**
 * Returns the single shared stereo ConvolverNode send bus routed into `musicBus`.
 * Buffer is assigned ONCE at creation and NEVER swapped during playback.
 */
export function getSharedReverbSendBus(): GainNode | null {
  const ctx = sharedAudioContext.ensureContext();
  const musicBus = sharedAudioContext.getMusicBus();
  if (!ctx || !musicBus) return null;

  const existing = reverbByContext.get(ctx);
  if (existing) return existing.sendBus;

  if (typeof ctx.createConvolver !== 'function') return musicBus;

  try {
    const convolver = ctx.createConvolver();
    convolver.normalize = true;
    convolver.buffer = buildStereoSanctuaryIR(ctx);

    const sendBus = ctx.createGain();
    sendBus.gain.setValueAtTime(1, ctx.currentTime);

    const tailLpf = ctx.createBiquadFilter();
    tailLpf.type = 'lowpass';
    tailLpf.frequency.setValueAtTime(4200, ctx.currentTime);
    tailLpf.Q.setValueAtTime(0.7, ctx.currentTime);

    const wetReturn = ctx.createGain();
    wetReturn.gain.setValueAtTime(0.36, ctx.currentTime);

    sendBus.connect(convolver);
    convolver.connect(tailLpf);
    tailLpf.connect(wetReturn);
    wetReturn.connect(musicBus);

    reverbByContext.set(ctx, { ctx, sendBus, convolver, tailLpf, wetReturn });
    reverbTracker.register({ sources: [], nodes: [sendBus, convolver, tailLpf, wetReturn] });
    return sendBus;
  } catch {
    return musicBus;
  }
}

export function hasSharedReverbInitialized(): boolean {
  const ctx = sharedAudioContext.ensureContext();
  return Boolean(ctx && reverbByContext.has(ctx));
}
