/**
 * Zero-dependency Web Audio foley & devotional chime engine
 * Ported from REA analysis of adamperlis.com/sfx.Ek867b7k.js
 * Respects user toggle (localStorage `vrind_kinetic_sound`) and gesture unlock rules.
 */

const SOUND_KEY = 'vrind_kinetic_sound';
const PENTATONIC_HZ = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];

let ctx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;

export function getKineticSoundEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(SOUND_KEY) !== '0';
  } catch {
    return true;
  }
}

export function setKineticSoundEnabled(on: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SOUND_KEY, on ? '1' : '0');
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(new CustomEvent('vrind-kinetic-sound', { detail: { on } }));
}

function ensureAudio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    masterGain = ctx.createGain();
    masterGain.gain.value = 0.45;
    masterGain.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const ch = noiseBuf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) {
      ch[i] = Math.random() * 2 - 1;
    }
  }
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

function liveAudio(): AudioContext | null {
  if (!getKineticSoundEnabled()) return null;
  const c = ensureAudio();
  return c && c.state === 'running' ? c : null;
}

function makeEnv(c: AudioContext, peak: number, atk: number, rel: number, t0: number): GainNode {
  const g = c.createGain();
  g.gain.setValueAtTime(1e-4, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + atk);
  g.gain.exponentialRampToValueAtTime(1e-4, t0 + atk + rel);
  if (masterGain) g.connect(masterGain);
  return g;
}

/** Crisp tactile detent tick (1760 -> 2200 Hz sine sweep). */
export function sfxTick(): void {
  const c = liveAudio();
  if (!c) return;
  const t = c.currentTime;
  const osc = c.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(1760, t);
  osc.frequency.exponentialRampToValueAtTime(2200, t + 0.04);
  osc.connect(makeEnv(c, 0.042, 0.002, 0.045, t));
  osc.start(t);
  osc.stop(t + 0.06);
}

/** Subtle keystroke / rotary notch bandpass noise burst. */
export function sfxKey(): void {
  const c = liveAudio();
  if (!c || !noiseBuf) return;
  const t = c.currentTime;
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 2600 + Math.random() * 1400;
  bp.Q.value = 1.5;
  src.connect(bp).connect(makeEnv(c, 0.12, 0.002, 0.024, t));
  src.start(t, Math.random() * 0.4, 0.032);
}

/** Soft pentatonic chime for state confirmations & completed verses. */
export function sfxChime(index = 0): void {
  const c = liveAudio();
  if (!c) return;
  const t = c.currentTime;
  const osc = c.createOscillator();
  osc.type = 'triangle';
  osc.frequency.value = PENTATONIC_HZ[Math.abs(index) % PENTATONIC_HZ.length];
  osc.connect(makeEnv(c, 0.075, 0.004, 0.11, t));
  osc.start(t);
  osc.stop(t + 0.14);
}

/** Three-note ascending sparkle chord on audio unlock or discovery action. */
export function sfxSparkle(): void {
  const c = liveAudio();
  if (!c) return;
  const t = c.currentTime;
  [1318.51, 1567.98, 2093].forEach((hz, i) => {
    const osc = c.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = hz;
    osc.connect(makeEnv(c, 0.05, 0.003, 0.18, t + i * 0.045));
    osc.start(t + i * 0.045);
    osc.stop(t + i * 0.045 + 0.22);
  });
}

/** Five-partial modal bronze Temple Ghanta bell (always unlocks audio on user click). */
export function ringGhantaBell(): void {
  if (!getKineticSoundEnabled()) {
    setKineticSoundEnabled(true);
  }
  const c = ensureAudio();
  if (!c) return;
  const t = c.currentTime;
  const partials: Array<[number, number, number]> = [
    [432, 0.22, 3.4],
    [864, 0.11, 2.5],
    [1296, 0.06, 1.9],
    [1740, 0.035, 1.2],
    [2592, 0.018, 0.75],
  ];
  partials.forEach(([freq, peak, decay]) => {
    const osc = c.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    osc.connect(makeEnv(c, peak, 0.008, decay, t));
    osc.start(t);
    osc.stop(t + decay + 0.05);
  });
}
