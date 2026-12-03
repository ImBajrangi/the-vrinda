// NaadAcoustics — Classical Raga Tanpura, Swaramandal & Breath-Sculpted Venu Engine
// SSR-safe, zero external audio downloads, lazy AudioContext inside user gesture, zero idle timers.

export type NaadPitchKey = 'C#' | 'D' | 'E' | 'G#';

export const NAAD_PITCH_CONFIG: Record<NaadPitchKey, { label: string; sargam: string; hz: number }> = {
  'C#': { label: 'काली १ (C#)', sargam: 'C#', hz: 138.59 },
  D: { label: 'सफेद २ (D)', sargam: 'D', hz: 146.83 },
  E: { label: 'सफेद ३ (E)', sargam: 'E', hz: 164.81 },
  'G#': { label: 'काली ४ (G#)', sargam: 'G#', hz: 207.65 },
};

const STORAGE_PITCH_KEY = 'vrind_naad_pitch';
const STORAGE_VOL_KEY = 'vrind_naad_volume';

interface RagaScaleSpec {
  tokens: string[];
  display: string;
  semitones: number[];
  droneFirstRatio: number; // Pa (~1.498) vs Ma (~1.335) vs Ni
}

const RAGA_TABLE: RagaScaleSpec[] = [
  { tokens: ['विभास', 'vibhas'], display: 'राग विभास', semitones: [0, 1, 4, 7, 8, 12, 13, 16], droneFirstRatio: 1.498 },
  { tokens: ['भैरव', 'bhairav', 'आसावरी'], display: 'राग भैरव', semitones: [0, 1, 4, 5, 7, 8, 11, 12], droneFirstRatio: 1.498 },
  { tokens: ['बिलावल', 'bilaval'], display: 'राग बिलावल', semitones: [0, 2, 4, 5, 7, 9, 11, 12], droneFirstRatio: 1.498 },
  { tokens: ['देवगंधार', 'devgandhar'], display: 'राग देवगंधार', semitones: [0, 2, 4, 5, 7, 8, 10, 12], droneFirstRatio: 1.498 },
  { tokens: ['सारंग', 'sarang'], display: 'राग सारंग', semitones: [0, 2, 5, 7, 10, 11, 12, 14], droneFirstRatio: 1.498 },
  { tokens: ['तोड़ी', 'तोड़ी', 'todi'], display: 'राग तोड़ी', semitones: [0, 1, 3, 6, 7, 8, 11, 12], droneFirstRatio: 1.498 },
  { tokens: ['धनाश्री', 'भीमपलासी', 'dhanashri', 'bhimpalasi'], display: 'राग धनाश्री', semitones: [0, 3, 5, 7, 10, 12, 15, 17], droneFirstRatio: 1.498 },
  { tokens: ['गौरी', 'gauri', 'श्रीराग'], display: 'राग गौरी', semitones: [0, 1, 4, 5, 7, 8, 11, 12], droneFirstRatio: 1.498 },
  { tokens: ['यमन', 'कल्याण', 'कल्यान', 'yaman', 'kalyan'], display: 'राग कल्याण', semitones: [0, 2, 4, 6, 7, 9, 11, 12], droneFirstRatio: 1.498 },
  { tokens: ['केदार', 'kedar'], display: 'राग केदार', semitones: [0, 4, 5, 6, 7, 9, 11, 12], droneFirstRatio: 1.335 },
  { tokens: ['बिहाग', 'विहाग', 'bihag'], display: 'राग बिहाग', semitones: [0, 4, 5, 6, 7, 11, 12, 16], droneFirstRatio: 1.498 },
  { tokens: ['बागेश्री', 'bageshri'], display: 'राग बागेश्री', semitones: [0, 3, 5, 9, 10, 12, 15, 17], droneFirstRatio: 1.335 },
  { tokens: ['कान्हरौ', 'कान्हरा', 'दरबारी', 'kanhara', 'darbari'], display: 'राग कान्हरा', semitones: [0, 2, 3, 5, 7, 8, 10, 12], droneFirstRatio: 1.498 },
  { tokens: ['भोपाली', 'भूपाली', 'bhopali'], display: 'राग भोपाली', semitones: [0, 2, 4, 7, 9, 12, 14, 16], droneFirstRatio: 1.498 },
  { tokens: ['सोरठ', 'sorath', 'मल्हार', 'desh'], display: 'राग सोरठ', semitones: [0, 2, 5, 7, 9, 10, 12, 14], droneFirstRatio: 1.498 },
  { tokens: ['मालकौंस', 'malkauns'], display: 'राग मालकौंस', semitones: [0, 3, 5, 8, 10, 12, 15, 17], droneFirstRatio: 1.335 },
];

const FALLBACK_RAGA: RagaScaleSpec = RAGA_TABLE[8]; // Kalyan

export function resolveRagaScale(rawRaga?: string): RagaScaleSpec {
  const txt = (rawRaga || '').trim().toLowerCase();
  if (!txt) return FALLBACK_RAGA;
  for (const spec of RAGA_TABLE) {
    if (spec.tokens.some((tok) => txt.includes(tok))) {
      return spec;
    }
  }
  return FALLBACK_RAGA;
}

export interface NaadAcousticsSnapshot {
  tanpuraActive: boolean;
  pitchKey: NaadPitchKey;
  ragaRaw: string;
  ragaDisplay: string;
  volume: number;
}

type NaadListener = (snap: NaadAcousticsSnapshot) => void;

class NaadAcousticsEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeOscs: OscillatorNode[] = [];
  private activeNodes: AudioNode[] = [];
  private listeners = new Set<NaadListener>();
  private snap: NaadAcousticsSnapshot = {
    tanpuraActive: false,
    pitchKey: 'D',
    ragaRaw: 'कल्याण',
    ragaDisplay: 'राग कल्याण',
    volume: 0.22,
  };

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        const p = window.localStorage.getItem(STORAGE_PITCH_KEY);
        if (p === 'C#' || p === 'D' || p === 'E' || p === 'G#') {
          this.snap.pitchKey = p;
        }
        const v = Number(window.localStorage.getItem(STORAGE_VOL_KEY));
        if (Number.isFinite(v) && v >= 0.04 && v <= 0.75) {
          this.snap.volume = v;
        }
      } catch {
        // Ignore private browsing storage restriction
      }
    }
  }

  private emit() {
    const copy = { ...this.snap };
    this.listeners.forEach((fn) => {
      try {
        fn(copy);
      } catch {
        // Ignore listener errors
      }
    });
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      try {
        this.ctx = new Ctor();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public getSnapshot(): NaadAcousticsSnapshot {
    return { ...this.snap };
  }

  public subscribe(listener: NaadListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private teardownImmediate() {
    for (const osc of this.activeOscs) {
      try {
        osc.stop();
      } catch {
        // Already stopped
      }
    }
    for (const node of this.activeNodes) {
      try {
        node.disconnect();
      } catch {
        // Already disconnected
      }
    }
    this.activeOscs = [];
    this.activeNodes = [];
    this.masterGain = null;
  }

  public startTanpura(ragaRaw?: string): boolean {
    const ctx = this.ensureContext();
    if (!ctx) return false;

    const spec = resolveRagaScale(ragaRaw || this.snap.ragaRaw);
    this.teardownImmediate();

    this.snap.ragaRaw = ragaRaw || this.snap.ragaRaw;
    this.snap.ragaDisplay = spec.display;

    const saHz = NAAD_PITCH_CONFIG[this.snap.pitchKey].hz;
    const now = ctx.currentTime;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(this.snap.volume * 0.4, now + 0.6);

    const warmthFilter = ctx.createBiquadFilter();
    warmthFilter.type = 'lowpass';
    warmthFilter.frequency.setValueAtTime(460, now);
    warmthFilter.Q.setValueAtTime(1.05, now);

    warmthFilter.connect(master);
    master.connect(ctx.destination);

    const strings: { freq: number; type: OscillatorType; amp: number; lfoHz: number; depth: number }[] = [
      { freq: saHz * spec.droneFirstRatio, type: 'sawtooth', amp: 0.27, lfoHz: 0.21, depth: 0.14 },
      { freq: saHz * 2.0, type: 'triangle', amp: 0.34, lfoHz: 0.26, depth: 0.16 },
      { freq: saHz * 2.0032, type: 'sawtooth', amp: 0.23, lfoHz: 0.31, depth: 0.12 },
      { freq: saHz, type: 'sine', amp: 0.42, lfoHz: 0.17, depth: 0.12 },
    ];

    const oscs: OscillatorNode[] = [];
    const nodes: AudioNode[] = [master, warmthFilter];

    for (const s of strings) {
      const osc = ctx.createOscillator();
      osc.type = s.type;
      osc.frequency.setValueAtTime(s.freq, now);

      const sGain = ctx.createGain();
      sGain.gain.setValueAtTime(s.amp, now);

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(s.lfoHz, now);

      const depthGain = ctx.createGain();
      depthGain.gain.setValueAtTime(s.depth, now);

      lfo.connect(depthGain);
      depthGain.connect(sGain.gain);
      osc.connect(sGain);
      sGain.connect(warmthFilter);

      osc.start(now);
      lfo.start(now);
      oscs.push(osc, lfo);
      nodes.push(osc, lfo, depthGain, sGain);
    }

    this.masterGain = master;
    this.activeOscs = oscs;
    this.activeNodes = nodes;
    this.snap.tanpuraActive = true;
    this.emit();
    return true;
  }

  public stopTanpura(): void {
    if (!this.snap.tanpuraActive && !this.masterGain) return;
    this.snap.tanpuraActive = false;
    this.emit();

    if (!this.ctx || !this.masterGain) {
      this.teardownImmediate();
      return;
    }

    const now = this.ctx.currentTime;
    const master = this.masterGain;
    const oscs = [...this.activeOscs];
    const nodes = [...this.activeNodes];
    this.masterGain = null;
    this.activeOscs = [];
    this.activeNodes = [];

    try {
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now);
      master.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
      window.setTimeout(() => {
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
      }, 360);
    } catch {
      // Fallback cleanup
    }
  }

  public toggleTanpura(ragaRaw?: string): boolean {
    if (this.snap.tanpuraActive) {
      this.stopTanpura();
      return false;
    }
    return this.startTanpura(ragaRaw);
  }

  public updateTuning(ragaRaw?: string): void {
    if (!ragaRaw) return;
    const spec = resolveRagaScale(ragaRaw);
    const changed = spec.display !== this.snap.ragaDisplay;
    this.snap.ragaRaw = ragaRaw;
    this.snap.ragaDisplay = spec.display;
    if (this.snap.tanpuraActive && changed) {
      this.startTanpura(ragaRaw);
    } else if (changed) {
      this.emit();
    }
  }

  public setPitchKey(key: NaadPitchKey): void {
    this.snap.pitchKey = key;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(STORAGE_PITCH_KEY, key);
      } catch {}
    }
    if (this.snap.tanpuraActive) {
      this.startTanpura(this.snap.ragaRaw);
    } else {
      this.emit();
    }
    this.playSwaraForLine(this.snap.ragaRaw, 0);
  }

  public setVolume(vol: number): void {
    const clamped = Math.max(0.04, Math.min(0.75, vol));
    this.snap.volume = clamped;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(STORAGE_VOL_KEY, String(clamped));
      } catch {}
    }
    if (this.ctx && this.masterGain && this.snap.tanpuraActive) {
      this.masterGain.gain.setTargetAtTime(clamped * 0.4, this.ctx.currentTime, 0.08);
    }
    this.emit();
  }

  public playSwaraForLine(ragaRaw: string | undefined, lineIdx: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const spec = resolveRagaScale(ragaRaw || this.snap.ragaRaw);
    const saHz = NAAD_PITCH_CONFIG[this.snap.pitchKey].hz * 2;
    const len = spec.semitones.length;
    const semitone = spec.semitones[((lineIdx % len) + len) % len];
    const freq = saHz * Math.pow(2, semitone / 12);
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, now);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, now);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1750, now);
    filter.frequency.exponentialRampToValueAtTime(420, now + 0.85);

    const harmonic = ctx.createGain();
    harmonic.gain.setValueAtTime(0.22, now);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.095, now + 0.014);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 1.05);

    osc1.connect(filter);
    osc2.connect(harmonic);
    harmonic.connect(filter);
    filter.connect(env);
    env.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 1.1);
    osc2.stop(now + 1.1);
  }

  public playBansuriNote(ragaRaw: string | undefined, stepIdx: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const spec = resolveRagaScale(ragaRaw || this.snap.ragaRaw);
    const saHz = NAAD_PITCH_CONFIG[this.snap.pitchKey].hz * 2;
    const len = spec.semitones.length;
    const semitone = spec.semitones[((stepIdx % len) + len) % len];
    const freq = saHz * Math.pow(2, semitone / 12);
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    const sub = ctx.createOscillator();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(freq, now);

    const vib = ctx.createOscillator();
    vib.type = 'sine';
    vib.frequency.setValueAtTime(4.5, now);

    const vibDepth = ctx.createGain();
    vibDepth.gain.setValueAtTime(freq * 0.004, now);
    vib.connect(vibDepth);
    vibDepth.connect(osc.frequency);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(840, now);
    filter.Q.setValueAtTime(0.7, now);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.15, now);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.05, now + 0.14);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 1.9);

    osc.connect(filter);
    sub.connect(subGain);
    subGain.connect(filter);
    filter.connect(env);
    env.connect(ctx.destination);

    osc.start(now);
    sub.start(now);
    vib.start(now);
    osc.stop(now + 1.95);
    sub.stop(now + 1.95);
    vib.stop(now + 1.95);
  }
}

export const naadAcoustics = new NaadAcousticsEngine();
