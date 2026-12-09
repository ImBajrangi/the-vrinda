/**
 * Vrindopnishad Experimental Sound Lab (Part A7 & A9 — Strictly Opt-In, Off by Default)
 *
 * Evidence Classification: `EXPERIMENTAL`
 * 1. Binaural / Auditory Beats Synthesizer:
 *    - Garcia-Argibay (2019) reported medium behavioral effects (g = 0.45), whereas
 *      Ingendoh et al. (2023, PLOS ONE) EEG review found 5 supporting, 8 contradicting,
 *      and 1 mixed. Presented strictly as "Experimental — scientific results are mixed."
 *    - Hard safety invariants:
 *      • Stereo headphone confirmation mandatory
 *      • Carrier tone strictly < 1000 Hz (recommended 200-500 Hz)
 *      • Beat frequency strictly 1-30 Hz
 *      • Hard volume ceiling (<= 0.25 linear / ~-18 dBFS) & instant 1-tap exit
 * 2. Local-First Biometric Adaptation Bridge:
 *    - Optional Web Bluetooth Heart Rate (0x180D) or manual breathing cadence
 *    - Processed 100% locally in-browser; zero raw biometric PII uploaded to servers
 *    - Explicit consent + 1-click full deletion
 *
 * Lazy-loaded only when the user opens Experimental Lab -> 0 bytes on initial load.
 */

import { sharedAudioContext } from './sharedAudioContext';
import type { BiometricReading } from '../types/music';

export type AuditoryBeatMode = 'binaural' | 'isochronic';

export interface BinauralConfig {
  mode?: AuditoryBeatMode;
  carrierHz: number;
  beatHz: number;
  headphonesConfirmed: boolean;
  volume01: number;
}

export const BINAURAL_MAX_CARRIER_HZ = 999; // Strictly < 1000 Hz
export const BINAURAL_MIN_CARRIER_HZ = 120;
export const BINAURAL_RECOMMENDED_MIN_HZ = 200;
export const BINAURAL_RECOMMENDED_MAX_HZ = 500;
export const BINAURAL_MIN_BEAT_HZ = 1;
export const BINAURAL_MAX_BEAT_HZ = 30;
export const BINAURAL_MAX_SAFE_VOLUME = 0.25; // Hard hearing protection ceiling

export function validateBinauralParams(cfg: Partial<BinauralConfig>): {
  valid: boolean;
  errors: string[];
  sanitized: BinauralConfig;
} {
  const errors: string[] = [];
  const mode: AuditoryBeatMode = cfg.mode === 'isochronic' ? 'isochronic' : 'binaural';
  const headphonesConfirmed = Boolean(cfg.headphonesConfirmed);
  if (mode === 'binaural' && !headphonesConfirmed) {
    errors.push('Stereo headphones confirmation is required before starting binaural beats.');
  }
  const carrierHz = Number(cfg.carrierHz ?? 360);
  if (!Number.isFinite(carrierHz) || carrierHz < BINAURAL_MIN_CARRIER_HZ || carrierHz >= 1000) {
    errors.push('Carrier tone must be between 120 Hz and strictly below 1000 Hz (200–500 Hz recommended).');
  }
  const beatHz = Number(cfg.beatHz ?? 6);
  if (!Number.isFinite(beatHz) || beatHz < BINAURAL_MIN_BEAT_HZ || beatHz > BINAURAL_MAX_BEAT_HZ) {
    errors.push('Beat frequency must be between 1 Hz and 30 Hz.');
  }
  const volume01 = Number(cfg.volume01 ?? 0.14);
  if (!Number.isFinite(volume01) || volume01 < 0) {
    errors.push('Volume must be a non-negative finite number.');
  }
  const sanitized: BinauralConfig = {
    mode,
    carrierHz: Math.max(BINAURAL_MIN_CARRIER_HZ, Math.min(BINAURAL_MAX_CARRIER_HZ, Number.isFinite(carrierHz) ? carrierHz : 360)),
    beatHz: Math.max(BINAURAL_MIN_BEAT_HZ, Math.min(BINAURAL_MAX_BEAT_HZ, Number.isFinite(beatHz) ? beatHz : 6)),
    headphonesConfirmed,
    volume01: Math.max(0.01, Math.min(BINAURAL_MAX_SAFE_VOLUME, Number.isFinite(volume01) ? volume01 : 0.14)),
  };
  return { valid: errors.length === 0, errors, sanitized };
}

/**
 * Pure local calm-index estimator from heart-rate / breathing rate (never diagnostic).
 * Maps lower settled HR (<= 68 BPM) or slow breathing (~6 bpm) toward 1.0, higher arousal toward 0.2.
 */
export function computeLocalBiometricCalmRatio(reading: BiometricReading | null | undefined): number | null {
  if (!reading) return null;
  const scores: number[] = [];
  if (typeof reading.heartRateBpm === 'number' && Number.isFinite(reading.heartRateBpm)) {
    const hr = Math.max(45, Math.min(130, reading.heartRateBpm));
    scores.push(Math.max(0.1, Math.min(1, (105 - hr) / 45)));
  }
  if (typeof reading.breathingBpm === 'number' && Number.isFinite(reading.breathingBpm)) {
    const br = Math.max(4, Math.min(24, reading.breathingBpm));
    scores.push(Math.max(0.1, Math.min(1, (18 - br) / 12)));
  }
  if (scores.length === 0) return null;
  return Number((scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(3));
}

export interface ExperimentalLabSnapshot {
  binauralActive: boolean;
  binauralConfig: BinauralConfig;
  leftFreqHz: number;
  rightFreqHz: number;
  biometricsConnected: boolean;
  latestReading: BiometricReading | null;
  calmRatio: number | null;
  errorMessage: string | null;
}

type LabListener = (snap: ExperimentalLabSnapshot) => void;

class ExperimentalSoundLab {
  private listeners = new Set<LabListener>();
  private binauralActive = false;
  private config: BinauralConfig = {
    carrierHz: 360,
    beatHz: 6,
    headphonesConfirmed: false,
    volume01: 0.14,
  };
  private leftOsc: OscillatorNode | null = null;
  private rightOsc: OscillatorNode | null = null;
  private masterGain: GainNode | null = null;
  private merger: ChannelMergerNode | null = null;
  private extraNodes: AudioNode[] = [];
  private biometricsConnected = false;
  private latestReading: BiometricReading | null = null;
  private btDevice: any = null;
  private errorMessage: string | null = null;

  public getSnapshot(): ExperimentalLabSnapshot {
    const leftFreqHz = Number((this.config.carrierHz - this.config.beatHz / 2).toFixed(2));
    const rightFreqHz = Number((this.config.carrierHz + this.config.beatHz / 2).toFixed(2));
    return {
      binauralActive: this.binauralActive,
      binauralConfig: { ...this.config },
      leftFreqHz,
      rightFreqHz,
      biometricsConnected: this.biometricsConnected,
      latestReading: this.latestReading ? { ...this.latestReading } : null,
      calmRatio: computeLocalBiometricCalmRatio(this.latestReading),
      errorMessage: this.errorMessage,
    };
  }

  public subscribe(listener: LabListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => {
      try {
        fn(snap);
      } catch {}
    });
  }

  public async startBinaural(cfg: Partial<BinauralConfig>): Promise<{ ok: boolean; error?: string }> {
    const check = validateBinauralParams({ ...this.config, ...cfg });
    if (!check.valid) {
      this.errorMessage = check.errors[0];
      this.emit();
      return { ok: false, error: check.errors[0] };
    }

    this.stopBinaural();
    await sharedAudioContext.unlock();
    const ctx = sharedAudioContext.ensureContext();
    const dest = sharedAudioContext.getMasterDestination();
    if (!ctx || !dest) {
      this.errorMessage = 'Web Audio unavailable in this browser.';
      this.emit();
      return { ok: false, error: this.errorMessage };
    }

    this.config = check.sanitized;
    this.errorMessage = null;
    const now = ctx.currentTime;
    const leftHz = this.config.carrierHz - this.config.beatHz / 2;
    const rightHz = this.config.carrierHz + this.config.beatHz / 2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(this.config.volume01, now + 1.2);
    gain.connect(dest);

    if (this.config.mode === 'isochronic') {
      // Smooth sine amplitude-modulated isochronic tone (zero harsh square clicks)
      const carrierOsc = ctx.createOscillator();
      carrierOsc.type = 'sine';
      carrierOsc.frequency.setValueAtTime(this.config.carrierHz, now);

      const modGain = ctx.createGain();
      modGain.gain.setValueAtTime(0.52, now);

      const lfoOsc = ctx.createOscillator();
      lfoOsc.type = 'sine';
      lfoOsc.frequency.setValueAtTime(this.config.beatHz, now);

      const lfoDepth = ctx.createGain();
      lfoDepth.gain.setValueAtTime(0.42, now);

      lfoOsc.connect(lfoDepth);
      lfoDepth.connect(modGain.gain);
      carrierOsc.connect(modGain);
      modGain.connect(gain);

      carrierOsc.start(now);
      lfoOsc.start(now);

      this.leftOsc = carrierOsc;
      this.rightOsc = lfoOsc;
      this.merger = null;
      this.extraNodes = [modGain, lfoDepth];
      this.masterGain = gain;
    } else {
      const leftOsc = ctx.createOscillator();
      leftOsc.type = 'sine';
      leftOsc.frequency.setValueAtTime(leftHz, now);

      const rightOsc = ctx.createOscillator();
      rightOsc.type = 'sine';
      rightOsc.frequency.setValueAtTime(rightHz, now);

      const merger = ctx.createChannelMerger(2);
      leftOsc.connect(merger, 0, 0);
      rightOsc.connect(merger, 0, 1);
      merger.connect(gain);

      leftOsc.start(now);
      rightOsc.start(now);

      this.leftOsc = leftOsc;
      this.rightOsc = rightOsc;
      this.merger = merger;
      this.extraNodes = [];
      this.masterGain = gain;
    }
    this.binauralActive = true;
    this.emit();
    return { ok: true };
  }

  public setBinauralVolume(vol01: number): void {
    const clamped = Math.max(0.01, Math.min(BINAURAL_MAX_SAFE_VOLUME, Number(vol01) || 0.1));
    this.config.volume01 = clamped;
    const ctx = sharedAudioContext.ensureContext();
    if (ctx && this.masterGain && this.binauralActive) {
      try {
        this.masterGain.gain.setTargetAtTime(clamped, ctx.currentTime, 0.08);
      } catch {}
    }
    this.emit();
  }

  public stopBinaural(): void {
    const ctx = sharedAudioContext.ensureContext();
    const gain = this.masterGain;
    const l = this.leftOsc;
    const r = this.rightOsc;
    const m = this.merger;
    const extras = [...this.extraNodes];
    this.binauralActive = false;
    this.leftOsc = null;
    this.rightOsc = null;
    this.merger = null;
    this.extraNodes = [];
    this.masterGain = null;

    if (ctx && gain) {
      const now = ctx.currentTime;
      try {
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      } catch {}
    }
    const cleanup = () => {
      try { l?.stop(); } catch {}
      try { r?.stop(); } catch {}
      try { l?.disconnect(); } catch {}
      try { r?.disconnect(); } catch {}
      try { m?.disconnect(); } catch {}
      for (const node of extras) {
        try { node.disconnect(); } catch {}
      }
      try { gain?.disconnect(); } catch {}
    };
    const timer = setTimeout(cleanup, 160);
    (timer as unknown as { unref?: () => void })?.unref?.();
    this.emit();
  }

  /**
   * Local-only opt-in Web Bluetooth Heart Rate sensor connection (service 0x180D).
   * Zero readings leave the browser.
   */
  public async connectLocalHeartRateSensor(): Promise<{ ok: boolean; error?: string }> {
    const nav = typeof navigator !== 'undefined' ? (navigator as any) : null;
    if (!nav?.bluetooth?.requestDevice) {
      this.errorMessage = 'Web Bluetooth is unavailable on this browser; you can enter manual breathing pace instead.';
      this.emit();
      return { ok: false, error: this.errorMessage };
    }
    try {
      const device = await nav.bluetooth.requestDevice({
        filters: [{ services: ['heart_rate'] }],
      });
      const server = await device.gatt.connect();
      const service = await server.getPrimaryService('heart_rate');
      const char = await service.getCharacteristic('heart_rate_measurement');
      await char.startNotifications();
      char.addEventListener('characteristicvaluechanged', (evt: any) => {
        const dv: DataView = evt.target.value;
        const flags = dv.getUint8(0);
        const is16Bit = (flags & 0x1) !== 0;
        const bpm = is16Bit ? dv.getUint16(1, true) : dv.getUint8(1);
        this.latestReading = {
          heartRateBpm: bpm,
          source: 'web-bluetooth',
          timestampMs: Date.now(),
        };
        this.emit();
      });
      this.btDevice = device;
      this.biometricsConnected = true;
      this.errorMessage = null;
      this.emit();
      return { ok: true };
    } catch (e: any) {
      this.errorMessage = e?.message || 'Bluetooth sensor connection cancelled.';
      this.emit();
      return { ok: false, error: this.errorMessage || undefined };
    }
  }

  public setManualBreathingPace(breathingBpm: number): void {
    this.latestReading = {
      breathingBpm: Math.max(4, Math.min(24, Number(breathingBpm) || 6)),
      source: 'manual',
      timestampMs: Date.now(),
    };
    this.biometricsConnected = true;
    this.errorMessage = null;
    this.emit();
  }

  public revokeAndClearBiometrics(): void {
    try {
      this.btDevice?.gatt?.disconnect?.();
    } catch {}
    this.btDevice = null;
    this.biometricsConnected = false;
    this.latestReading = null;
    this.errorMessage = null;
    this.emit();
  }

  public dispose(): void {
    this.stopBinaural();
    this.revokeAndClearBiometrics();
  }
}

export const experimentalSoundLab = new ExperimentalSoundLab();
