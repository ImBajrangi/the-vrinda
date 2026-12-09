/**
 * Bluetooth & Wireless Audio Latency Calibrator (Part A4)
 *
 * Plays a gentle, steady 4-pulse temple chime at 800 ms intervals while flashing a
 * synchronized visual cue. The user taps in rhythm with the audible pulse; the median
 * timing delta locks in their Bluetooth SBC/AAC/LDAC offset (-300..+400 ms) so
 * read-along verse highlighting stays well inside the <= 100 ms perceptibility budget.
 */

import { sharedAudioContext } from './sharedAudioContext';
import { getMusicPreferencesSync, updateMusicPreferences } from './musicPreferences';

export interface CalibrationSnapshot {
  running: boolean;
  beatIndex: number;
  totalBeats: number;
  samplesMs: number[];
  measuredOffsetMs: number | null;
  savedOffsetMs: number;
  hardwareLatencyMs: number;
  lastPulseVisualAtMs: number;
}

type CalibrationListener = (snap: CalibrationSnapshot) => void;

const BEAT_INTERVAL_MS = 800;
const TOTAL_BEATS = 6;

export function computeMedianOffsetMs(samplesMs: number[]): number {
  const clean = samplesMs
    .filter((n) => Number.isFinite(n))
    .map((n) => Math.max(-300, Math.min(400, n)))
    .sort((a, b) => a - b);
  if (clean.length === 0) return 0;
  const mid = Math.floor(clean.length / 2);
  const med = clean.length % 2 === 1 ? clean[mid] : (clean[mid - 1] + clean[mid]) / 2;
  return Math.round(med);
}

class BluetoothLatencyCalibrator {
  private listeners = new Set<CalibrationListener>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;
  private beatIndex = 0;
  private beatTimestampsMs: number[] = [];
  private samplesMs: number[] = [];
  private measuredOffsetMs: number | null = null;
  private lastPulseVisualAtMs = 0;

  public getSnapshot(): CalibrationSnapshot {
    const prefs = getMusicPreferencesSync();
    return {
      running: this.running,
      beatIndex: this.beatIndex,
      totalBeats: TOTAL_BEATS,
      samplesMs: [...this.samplesMs],
      measuredOffsetMs: this.measuredOffsetMs,
      savedOffsetMs: prefs.bluetoothOffsetMs || 0,
      hardwareLatencyMs: Math.round(sharedAudioContext.getHardwareOutputLatencySec() * 1000),
      lastPulseVisualAtMs: this.lastPulseVisualAtMs,
    };
  }

  public subscribe(listener: CalibrationListener): () => void {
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

  private playPulseClick(): void {
    const ctx = sharedAudioContext.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.18, now + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    osc.connect(env);
    env.connect(sharedAudioContext.getEffectsBus() || ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public async start(): Promise<void> {
    this.stop();
    await sharedAudioContext.unlock();
    this.running = true;
    this.beatIndex = 0;
    this.beatTimestampsMs = [];
    this.samplesMs = [];
    this.measuredOffsetMs = null;

    const fireBeat = () => {
      if (!this.running) return;
      this.beatIndex += 1;
      const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now();
      this.lastPulseVisualAtMs = nowPerf;
      this.beatTimestampsMs.push(nowPerf);
      this.playPulseClick();
      this.emit();

      if (this.beatIndex >= TOTAL_BEATS) {
        setTimeout(() => {
          if (this.running) this.finish();
        }, BEAT_INTERVAL_MS);
      }
    };

    fireBeat();
    this.timer = setInterval(fireBeat, BEAT_INTERVAL_MS);
    (this.timer as unknown as { unref?: () => void })?.unref?.();
  }

  /**
   * Called each time the user taps when they HEAR the chime pulse.
   * Positive delta means sound arrived AFTER the visual pulse (typical Bluetooth lag).
   */
  public recordTap(): number | null {
    if (!this.running || this.beatTimestampsMs.length === 0) return null;
    const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now();
    // Match nearest beat within [-300ms, +450ms]
    let nearestDelta = Infinity;
    for (const beatMs of this.beatTimestampsMs) {
      const delta = nowPerf - beatMs;
      if (Math.abs(delta) < Math.abs(nearestDelta)) {
        nearestDelta = delta;
      }
    }
    if (!Number.isFinite(nearestDelta) || nearestDelta < -320 || nearestDelta > 480) {
      return null;
    }
    const clamped = Math.max(-300, Math.min(400, Math.round(nearestDelta)));
    this.samplesMs.push(clamped);
    this.measuredOffsetMs = computeMedianOffsetMs(this.samplesMs);
    this.emit();
    return clamped;
  }

  public finish(): number {
    this.stop();
    if (this.samplesMs.length > 0) {
      const offset = computeMedianOffsetMs(this.samplesMs);
      this.measuredOffsetMs = offset;
      void updateMusicPreferences({ bluetoothOffsetMs: offset });
      this.emit();
      return offset;
    }
    return getMusicPreferencesSync().bluetoothOffsetMs || 0;
  }

  public stop(): void {
    this.running = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.emit();
  }
}

export const bluetoothCalibrator = new BluetoothLatencyCalibrator();
