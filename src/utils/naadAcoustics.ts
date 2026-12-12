// NaadAcoustics — Classical Raga Tanpura, Swaramandal & Breath-Sculpted Venu Engine
// SSR-safe, zero external audio downloads, unified shared AudioContext inside user gesture, zero idle timers.
import { isSafariWebKit, sharedAudioContext } from '../audio/sharedAudioContext';
import { VoiceLifecycleTracker } from '../audio/lookaheadScheduler';
import type { ChromaticSaKey, ReferencePitchHz } from '../types/music';

export type NaadPitchKey = ChromaticSaKey;
export type NaadVoiceStyle = 'mandir' | 'tanpura' | 'dry';
export type NaadSpeechSpeed = 0.8 | 0.9 | 1.05;

/**
 * Full 12-semitone chromatic Indian Sa table (C3..B3 at A4 = 440 Hz reference).
 * Scaled proportionally by `tuningHz / 440` when user selects 432 Hz preference.
 * Zero health/healing claims — strictly aesthetic vocal matching.
 */
export const NAAD_PITCH_CONFIG: Record<NaadPitchKey, { label: string; sargam: string; hz: number }> = {
  C: { label: 'सफेद १ (C)', sargam: 'C', hz: 130.81 },
  'C#': { label: 'काली १ (C#)', sargam: 'C#', hz: 138.59 },
  D: { label: 'सफेद २ (D)', sargam: 'D', hz: 146.83 },
  'D#': { label: 'काली २ (D#)', sargam: 'D#', hz: 155.56 },
  E: { label: 'सफेद ३ (E)', sargam: 'E', hz: 164.81 },
  F: { label: 'सफेद ४ (F)', sargam: 'F', hz: 174.61 },
  'F#': { label: 'काली ३ (F#)', sargam: 'F#', hz: 185.0 },
  G: { label: 'सफेद ५ (G)', sargam: 'G', hz: 196.0 },
  'G#': { label: 'काली ४ (G#)', sargam: 'G#', hz: 207.65 },
  A: { label: 'सफेद ६ (A)', sargam: 'A', hz: 220.0 },
  'A#': { label: 'काली ५ (A#)', sargam: 'A#', hz: 233.08 },
  B: { label: 'सफेद ७ (B)', sargam: 'B', hz: 246.94 },
};

export function computeSaFrequencyHz(pitchKey: NaadPitchKey, tuningHz: ReferencePitchHz = 440): number {
  const base = NAAD_PITCH_CONFIG[pitchKey]?.hz || NAAD_PITCH_CONFIG.D.hz;
  return Number((base * (tuningHz / 440)).toFixed(2));
}

const STORAGE_PITCH_KEY = 'vrind_naad_pitch';
const STORAGE_TUNING_KEY = 'vrind_naad_tuning_hz';
const STORAGE_VOL_KEY = 'vrind_naad_volume';
const STORAGE_VOICE_STYLE_KEY = 'vrind_naad_voice_style';
const STORAGE_SPEED_KEY = 'vrind_naad_rate';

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
  ttsBedActive: boolean;
  duckingActive: boolean;
  pitchKey: NaadPitchKey;
  tuningHz: ReferencePitchHz;
  saFrequencyHz: number;
  ragaRaw: string;
  ragaDisplay: string;
  volume: number;
  voiceStyle: NaadVoiceStyle;
  speechSpeed: NaadSpeechSpeed;
}

type NaadListener = (snap: NaadAcousticsSnapshot) => void;

function isLowTierDevice(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return true;
  if (document.documentElement.classList.contains('low-spec')) return true;
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
  return cores <= 2;
}

class NaadAcousticsEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeOscs: OscillatorNode[] = [];
  private activeNodes: AudioNode[] = [];
  private bedMasterGain: GainNode | null = null;
  private bedFilterNode: BiquadFilterNode | null = null;
  private bedOscs: OscillatorNode[] = [];
  private bedNodes: AudioNode[] = [];
  private reverbWetGain: GainNode | null = null;
  private attachedElements = new WeakSet<HTMLMediaElement>();
  private listeners = new Set<NaadListener>();
  private tracker = new VoiceLifecycleTracker('naadAcoustics');
  private releaseTanpuraRig: (() => void) | null = null;
  private releaseBedRig: (() => void) | null = null;
  private snap: NaadAcousticsSnapshot = {
    tanpuraActive: false,
    ttsBedActive: false,
    duckingActive: false,
    pitchKey: 'D',
    tuningHz: 440,
    saFrequencyHz: computeSaFrequencyHz('D', 440),
    ragaRaw: 'कल्याण',
    ragaDisplay: 'राग कल्याण',
    volume: 0.22,
    voiceStyle: 'mandir',
    speechSpeed: 0.9,
  };

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        const p = window.localStorage.getItem(STORAGE_PITCH_KEY) as NaadPitchKey | null;
        if (p && p in NAAD_PITCH_CONFIG) {
          this.snap.pitchKey = p;
        }
        const thz = Number(window.localStorage.getItem(STORAGE_TUNING_KEY));
        if (thz === 432 || thz === 440) {
          this.snap.tuningHz = thz;
        }
        this.snap.saFrequencyHz = computeSaFrequencyHz(this.snap.pitchKey, this.snap.tuningHz);
        const v = Number(window.localStorage.getItem(STORAGE_VOL_KEY));
        if (Number.isFinite(v) && v >= 0.04 && v <= 0.75) {
          this.snap.volume = v;
        }
        const vs = window.localStorage.getItem(STORAGE_VOICE_STYLE_KEY);
        if (vs === 'mandir' || vs === 'tanpura' || vs === 'dry') {
          this.snap.voiceStyle = vs;
        }
        const sp = Number(window.localStorage.getItem(STORAGE_SPEED_KEY));
        if (sp === 0.8 || sp === 0.9 || sp === 1.05) {
          this.snap.speechSpeed = sp;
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
    this.ctx = sharedAudioContext.ensureContext();
    if (!this.ctx) return null;
    if (this.ctx.state === 'suspended' || (this.ctx.state as string) === 'interrupted') {
      sharedAudioContext.unlockSync();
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
    this.releaseTanpuraRig?.();
    this.releaseTanpuraRig = null;
  }

  private retireActiveTanpuraSmoothly(fadeSec = 0.065) {
    const oscs = this.activeOscs;
    const nodes = this.activeNodes;
    const master = this.masterGain;
    const releaseRig = this.releaseTanpuraRig;
    this.activeOscs = [];
    this.activeNodes = [];
    this.masterGain = null;
    this.releaseTanpuraRig = null;

    if (oscs.length === 0 && nodes.length === 0) return;

    const disposeNow = () => {
      for (const osc of oscs) {
        try {
          osc.stop();
        } catch {
          // Already stopped
        }
      }
      for (const node of nodes) {
        try {
          node.disconnect();
        } catch {
          // Already disconnected
        }
      }
      releaseRig?.();
    };

    if (this.ctx && master && fadeSec > 0) {
      const now = this.ctx.currentTime;
      try {
        master.gain.cancelScheduledValues(now);
        master.gain.setValueAtTime(Math.max(0, master.gain.value), now);
        master.gain.linearRampToValueAtTime(0, now + fadeSec);
      } catch {
        // Fallback to direct dispose
      }
      const timer = setTimeout(disposeNow, Math.round(fadeSec * 1000) + 25);
      (timer as unknown as { unref?: () => void })?.unref?.();
    } else {
      disposeNow();
    }
  }

  public startTanpura(ragaRaw?: string): boolean {
    const ctx = this.ensureContext();
    if (!ctx) return false;

    const spec = resolveRagaScale(ragaRaw || this.snap.ragaRaw);
    this.retireActiveTanpuraSmoothly(0.065);

    this.snap.ragaRaw = ragaRaw || this.snap.ragaRaw;
    this.snap.ragaDisplay = spec.display;

    const saHz = computeSaFrequencyHz(this.snap.pitchKey, this.snap.tuningHz);
    this.snap.saFrequencyHz = saHz;
    const now = ctx.currentTime;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(this.snap.volume * 0.4, now + 0.6);

    const warmthFilter = ctx.createBiquadFilter();
    warmthFilter.type = 'lowpass';
    warmthFilter.frequency.setValueAtTime(480, now);
    warmthFilter.Q.setValueAtTime(1.05, now);

    warmthFilter.connect(master);
    // Route through unified musicBus so Tanpura shares 80Hz HPF, 1-4kHz speech carve, LUFS ducking & master limiter
    const musicBus = sharedAudioContext.getMusicBus();
    master.connect(musicBus || ctx.destination);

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
    this.releaseTanpuraRig = this.tracker.register({ sources: oscs, nodes });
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
    const releaseRig = this.releaseTanpuraRig;
    this.masterGain = null;
    this.activeOscs = [];
    this.activeNodes = [];
    this.releaseTanpuraRig = null;

    try {
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(Math.max(0, master.gain.value), now);
      master.gain.linearRampToValueAtTime(0, now + 0.32);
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
        releaseRig?.();
      }, 360);
    } catch {
      releaseRig?.();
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
    if (!(key in NAAD_PITCH_CONFIG)) return;
    this.snap.pitchKey = key;
    this.snap.saFrequencyHz = computeSaFrequencyHz(key, this.snap.tuningHz);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(STORAGE_PITCH_KEY, key);
      } catch {}
    }
    if (this.snap.tanpuraActive) {
      this.startTanpura(this.snap.ragaRaw);
    }
    if (this.snap.ttsBedActive) {
      this.startTtsAmbienceBed(this.snap.ragaRaw, { introChime: false, duck: this.snap.duckingActive });
    }
    if (!this.snap.tanpuraActive && !this.snap.ttsBedActive) {
      this.emit();
    }
    this.playSwaraForLine(this.snap.ragaRaw, 0);
  }

  public setTuningHz(tuningHz: ReferencePitchHz): void {
    const valid: ReferencePitchHz = tuningHz === 432 ? 432 : 440;
    this.snap.tuningHz = valid;
    this.snap.saFrequencyHz = computeSaFrequencyHz(this.snap.pitchKey, valid);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(STORAGE_TUNING_KEY, String(valid));
      } catch {}
    }
    if (this.snap.tanpuraActive) {
      this.startTanpura(this.snap.ragaRaw);
    }
    if (this.snap.ttsBedActive) {
      this.startTtsAmbienceBed(this.snap.ragaRaw, { introChime: false, duck: this.snap.duckingActive });
    }
    this.emit();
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
    if (this.ctx && this.bedMasterGain && this.snap.ttsBedActive) {
      const targetLevel = clamped * (this.snap.duckingActive ? 0.34 : 0.72);
      this.bedMasterGain.gain.setTargetAtTime(Math.max(0.015, targetLevel), this.ctx.currentTime, 0.08);
    }
    this.emit();
  }

  public playSwaraForLine(ragaRaw: string | undefined, lineIdx: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const spec = resolveRagaScale(ragaRaw || this.snap.ragaRaw);
    const saHz = computeSaFrequencyHz(this.snap.pitchKey, this.snap.tuningHz) * 2;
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

    const voiceNodes: AudioNode[] = [osc1, osc2, filter, harmonic, env];
    const release = this.tracker.register({ sources: [osc1, osc2], nodes: voiceNodes });
    osc1.onended = () => {
      for (const n of voiceNodes) {
        try {
          n.disconnect();
        } catch {}
      }
      release();
    };
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 1.1);
    osc2.stop(now + 1.1);
  }

  public playBansuriNote(ragaRaw: string | undefined, stepIdx: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const spec = resolveRagaScale(ragaRaw || this.snap.ragaRaw);
    const saHz = computeSaFrequencyHz(this.snap.pitchKey, this.snap.tuningHz) * 2;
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

    const voiceNodes: AudioNode[] = [osc, sub, vib, vibDepth, filter, subGain, env];
    const release = this.tracker.register({ sources: [osc, sub, vib], nodes: voiceNodes });
    osc.onended = () => {
      for (const n of voiceNodes) {
        try {
          n.disconnect();
        } catch {}
      }
      release();
    };
    osc.start(now);
    sub.start(now);
    vib.start(now);
    osc.stop(now + 1.95);
    sub.stop(now + 1.95);
    vib.stop(now + 1.95);
  }

  public setVoiceStyle(style: NaadVoiceStyle): void {
    this.snap.voiceStyle = style;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(STORAGE_VOICE_STYLE_KEY, style);
      } catch {}
    }
    if (this.ctx && this.reverbWetGain) {
      this.reverbWetGain.gain.setTargetAtTime(style === 'mandir' ? 0.11 : 0, this.ctx.currentTime, 0.08);
    }
    if (style === 'dry') {
      this.stopTtsAmbienceBed();
    } else if (this.snap.ttsBedActive) {
      this.startTtsAmbienceBed(this.snap.ragaRaw, { introChime: false });
    }
    this.emit();
  }

  public setSpeechSpeed(speed: NaadSpeechSpeed): void {
    this.snap.speechSpeed = speed;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(STORAGE_SPEED_KEY, String(speed));
      } catch {}
    }
    this.emit();
  }

  public playSoftMandirBell(gainScale = 0.11): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const fundamental = 528;
    const partials: [number, number, number][] = [
      [1.0, gainScale, 2.5],
      [2.0, gainScale * 0.55, 2.0],
      [2.43, gainScale * 0.36, 1.5],
      [3.88, gainScale * 0.2, 1.0],
    ];
    for (const [ratio, level, decay] of partials) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(fundamental * ratio, now);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(level, now + 0.009);
      g.gain.exponentialRampToValueAtTime(0.0001, now + decay);
      osc.connect(g);
      g.connect(ctx.destination);
      const pNodes: AudioNode[] = [osc, g];
      const release = this.tracker.register({ sources: [osc], nodes: pNodes });
      osc.onended = () => {
        for (const n of pNodes) {
          try {
            n.disconnect();
          } catch {}
        }
        release();
      };
      osc.start(now);
      osc.stop(now + decay + 0.08);
    }
  }

  public playStanzaTransitionCue(
    ragaRaw: string | undefined,
    lineIdx: number,
    kind: 'bridge' | 'complete' = 'bridge'
  ): void {
    if (this.snap.voiceStyle !== 'mandir') return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (kind === 'complete') {
      // Peaceful resolving motif Pa -> Ga -> Sa + soft closing bell
      const spec = resolveRagaScale(ragaRaw || this.snap.ragaRaw);
      const saHz = computeSaFrequencyHz(this.snap.pitchKey, this.snap.tuningHz) * 2;
      const steps = [spec.semitones[4] ?? 7, spec.semitones[2] ?? 4, spec.semitones[0] ?? 0];
      steps.forEach((semi, idx) => {
        const start = now + idx * 0.28;
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(saHz * Math.pow(2, semi / 12), start);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, start);
        g.gain.linearRampToValueAtTime(0.048, start + 0.05);
        g.gain.exponentialRampToValueAtTime(0.0001, start + 1.4);
        osc.connect(g);
        g.connect(ctx.destination);
        const sNodes: AudioNode[] = [osc, g];
        const release = this.tracker.register({ sources: [osc], nodes: sNodes });
        osc.onended = () => {
          for (const n of sNodes) {
            try {
              n.disconnect();
            } catch {}
          }
          release();
        };
        osc.start(start);
        osc.stop(start + 1.45);
      });
      this.playSoftMandirBell(0.08);
      return;
    }

    // Whisper Kartal shimmer + delicate single Raga note between verses
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(2100, now);
    const kartalEnv = ctx.createGain();
    kartalEnv.gain.setValueAtTime(0.0001, now);
    kartalEnv.gain.linearRampToValueAtTime(0.022, now + 0.006);
    kartalEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
    hp.connect(kartalEnv);
    kartalEnv.connect(ctx.destination);

    const kOscs: OscillatorNode[] = [];
    const kNodes: AudioNode[] = [hp, kartalEnv];
    for (const freq of [2340, 3520]) {
      const kOsc = ctx.createOscillator();
      kOsc.type = 'triangle';
      kOsc.frequency.setValueAtTime(freq, now);
      kOsc.connect(hp);
      kOsc.start(now);
      kOsc.stop(now + 0.22);
      kOscs.push(kOsc);
      kNodes.push(kOsc);
    }
    const releaseKartal = this.tracker.register({ sources: kOscs, nodes: kNodes });
    if (kOscs[0]) {
      kOscs[0].onended = () => {
        for (const n of kNodes) {
          try {
            n.disconnect();
          } catch {}
        }
        releaseKartal();
      };
    }

    this.playBansuriNote(ragaRaw, lineIdx);
  }

  private teardownBedImmediate() {
    for (const o of this.bedOscs) {
      try {
        o.stop();
      } catch {}
    }
    for (const n of this.bedNodes) {
      try {
        n.disconnect();
      } catch {}
    }
    this.bedOscs = [];
    this.bedNodes = [];
    this.bedMasterGain = null;
    this.bedFilterNode = null;
    this.releaseBedRig?.();
    this.releaseBedRig = null;
  }

  public startTtsAmbienceBed(ragaRaw?: string, options?: { introChime?: boolean; duck?: boolean }): void {
    if (this.snap.voiceStyle === 'dry') return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const spec = resolveRagaScale(ragaRaw || this.snap.ragaRaw);
    this.snap.ragaRaw = ragaRaw || this.snap.ragaRaw;
    this.snap.ragaDisplay = spec.display;

    if (options?.introChime !== false && this.snap.voiceStyle === 'mandir') {
      this.playSoftMandirBell(0.1);
    }

    this.teardownBedImmediate();

    const saHz = computeSaFrequencyHz(this.snap.pitchKey, this.snap.tuningHz);
    const now = ctx.currentTime;
    const isMandir = this.snap.voiceStyle === 'mandir';
    const isDucked = options?.duck ?? true;
    const targetLevel = this.snap.volume * (isDucked ? 0.34 : 0.72);

    const bedMaster = ctx.createGain();
    bedMaster.gain.setValueAtTime(0.0001, now);
    bedMaster.gain.linearRampToValueAtTime(Math.max(0.015, targetLevel), now + 0.48);

    const warmthFilter = ctx.createBiquadFilter();
    warmthFilter.type = 'lowpass';
    warmthFilter.frequency.setValueAtTime(isDucked ? 360 : 480, now);
    warmthFilter.Q.setValueAtTime(0.95, now);

    warmthFilter.connect(bedMaster);
    const musicBus = sharedAudioContext.getMusicBus();
    bedMaster.connect(musicBus || ctx.destination);

    // Rich Tanpura + Velvet Warm Fifth Choir layers
    const voices: { freq: number; type: OscillatorType; amp: number; lfoHz: number; depth: number }[] = [
      { freq: saHz, type: 'sine', amp: 0.36, lfoHz: 0.16, depth: 0.08 },
      { freq: saHz * spec.droneFirstRatio, type: 'triangle', amp: 0.22, lfoHz: 0.21, depth: 0.09 },
      { freq: saHz * 2.0, type: 'sine', amp: 0.26, lfoHz: 0.24, depth: 0.09 },
      ...(isMandir
        ? [
            { freq: saHz * 2.004, type: 'sine' as OscillatorType, amp: 0.16, lfoHz: 0.12, depth: 0.06 },
            { freq: saHz * 1.5, type: 'sine' as OscillatorType, amp: 0.12, lfoHz: 0.14, depth: 0.05 },
          ]
        : []),
    ];

    const oscs: OscillatorNode[] = [];
    const nodes: AudioNode[] = [bedMaster, warmthFilter];

    for (const v of voices) {
      const osc = ctx.createOscillator();
      osc.type = v.type;
      osc.frequency.setValueAtTime(v.freq, now);

      const vGain = ctx.createGain();
      vGain.gain.setValueAtTime(v.amp, now);

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(v.lfoHz, now);

      const lfoDepth = ctx.createGain();
      lfoDepth.gain.setValueAtTime(v.depth, now);

      lfo.connect(lfoDepth);
      lfoDepth.connect(vGain.gain);
      osc.connect(vGain);
      vGain.connect(warmthFilter);

      osc.start(now);
      lfo.start(now);
      oscs.push(osc, lfo);
      nodes.push(osc, lfo, lfoDepth, vGain);
    }

    this.bedMasterGain = bedMaster;
    this.bedFilterNode = warmthFilter;
    this.bedOscs = oscs;
    this.bedNodes = nodes;
    this.releaseBedRig = this.tracker.register({ sources: oscs, nodes });
    this.snap.ttsBedActive = true;
    this.snap.duckingActive = isDucked;
    this.emit();
  }

  public setVoiceDucking(isSpeaking: boolean): void {
    if (!this.ctx || !this.bedMasterGain || !this.snap.ttsBedActive) return;
    const now = this.ctx.currentTime;
    const nextVol = this.snap.volume * (isSpeaking ? 0.34 : 0.72);
    const nextCut = isSpeaking ? 360 : 500;
    this.bedMasterGain.gain.setTargetAtTime(Math.max(0.015, nextVol), now, isSpeaking ? 0.16 : 0.34);
    this.bedFilterNode?.frequency.setTargetAtTime(nextCut, now, 0.22);
    if (this.snap.duckingActive !== isSpeaking) {
      this.snap.duckingActive = isSpeaking;
      this.emit();
    }
  }

  public stopTtsAmbienceBed(): void {
    if (!this.snap.ttsBedActive && !this.bedMasterGain) return;
    this.snap.ttsBedActive = false;
    this.snap.duckingActive = false;
    this.emit();

    if (!this.ctx || !this.bedMasterGain) {
      this.teardownBedImmediate();
      return;
    }

    const now = this.ctx.currentTime;
    const master = this.bedMasterGain;
    const oscs = [...this.bedOscs];
    const nodes = [...this.bedNodes];
    const releaseBed = this.releaseBedRig;
    this.bedMasterGain = null;
    this.bedFilterNode = null;
    this.bedOscs = [];
    this.bedNodes = [];
    this.releaseBedRig = null;

    try {
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(Math.max(0, master.gain.value), now);
      master.gain.linearRampToValueAtTime(0, now + 0.42);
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
        releaseBed?.();
      }, 460);
    } catch {
      releaseBed?.();
    }
  }

  private buildMandirImpulse(ctx: AudioContext): AudioBuffer {
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * 0.85);
    const buffer = ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const decay = Math.pow(1 - i / length, 2.8);
        const white = Math.random() * 2 - 1;
        lp = lp * 0.72 + white * 0.28;
        data[i] = lp * decay;
      }
    }
    return buffer;
  }

  public isElementAttachedToSharedContext(audioEl: HTMLMediaElement | null | undefined): boolean {
    if (!audioEl) return false;
    return this.attachedElements.has(audioEl) || sharedAudioContext.isNarrationElementAttached(audioEl);
  }

  /**
   * Routes same-origin / blob HTMLAudioElement vocal playback (both recorded Hit Chaurasi MP3s
   * and TTS voices) into `sharedAudioContext.getNarrationBus()` so Narration and Music share the
   * exact same Web Audio output clock (`baseLatency + outputLatency`) and master soft limiter.
   */
  public attachVoiceMasteringChain(audioEl: HTMLAudioElement, options?: { passthroughClean?: boolean }): void {
    if (
      typeof window === 'undefined' ||
      isSafariWebKit() ||
      this.attachedElements.has(audioEl) ||
      sharedAudioContext.isNarrationElementAttached(audioEl)
    ) {
      return;
    }
    sharedAudioContext.unlockSync();
    const ctx = this.ensureContext();
    if (!ctx || ctx.state === 'closed') return;

    try {
      const source = ctx.createMediaElementSource(audioEl);
      this.attachedElements.add(audioEl);
      sharedAudioContext.markNarrationElementAttached(audioEl);

      const narOut = sharedAudioContext.getNarrationBus() || ctx.destination;
      if (options?.passthroughClean) {
        source.connect(narOut);
        return;
      }

      // Warm devotional chest presence + subtle clarity + anti-hiss smoothing
      const lowWarmth = ctx.createBiquadFilter();
      lowWarmth.type = 'lowshelf';
      lowWarmth.frequency.setValueAtTime(220, ctx.currentTime);
      lowWarmth.gain.setValueAtTime(2.1, ctx.currentTime);

      const presence = ctx.createBiquadFilter();
      presence.type = 'peaking';
      presence.frequency.setValueAtTime(2550, ctx.currentTime);
      presence.Q.setValueAtTime(0.9, ctx.currentTime);
      presence.gain.setValueAtTime(1.5, ctx.currentTime);

      const airSoft = ctx.createBiquadFilter();
      airSoft.type = 'highshelf';
      airSoft.frequency.setValueAtTime(7000, ctx.currentTime);
      airSoft.gain.setValueAtTime(-2.4, ctx.currentTime);

      const comp = ctx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-20, ctx.currentTime);
      comp.ratio.setValueAtTime(3.2, ctx.currentTime);
      comp.attack.setValueAtTime(0.012, ctx.currentTime);
      comp.release.setValueAtTime(0.18, ctx.currentTime);

      const dryGain = ctx.createGain();
      dryGain.gain.setValueAtTime(0.94, ctx.currentTime);

      source.connect(lowWarmth);
      lowWarmth.connect(presence);
      presence.connect(airSoft);
      airSoft.connect(comp);
      comp.connect(dryGain);
      dryGain.connect(narOut);

      if (!isLowTierDevice()) {
        const convolver = ctx.createConvolver();
        convolver.normalize = true;
        convolver.buffer = this.buildMandirImpulse(ctx);
        const wetGain = ctx.createGain();
        wetGain.gain.setValueAtTime(this.snap.voiceStyle === 'mandir' ? 0.11 : 0, ctx.currentTime);
        comp.connect(convolver);
        convolver.connect(wetGain);
        wetGain.connect(narOut);
        this.reverbWetGain = wetGain;
      }
    } catch {
      // Fallback safely to untouched direct HTMLAudioElement output
    }
  }
}

export const naadAcoustics = new NaadAcousticsEngine();
