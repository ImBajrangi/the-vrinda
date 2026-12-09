/**
 * Breath-Paced Chanting & Recitation Guide Engine (Part A3)
 *
 * Evidence Tag: RESEARCH-SUPPORTED (slow-paced breathing near ~6 breaths/min / 0.1 Hz
 * aligns respiration with heart-rate/baroreflex resonance; Bernardi et al. 2001 BMJ
 * & 31-study slow-breathing meta-analyses).
 *
 * Wording policy: Strictly framed as "a relaxation practice that may help you settle",
 * never a medical treatment or clinical cure.
 */

import type { BreathSegmentCue } from '../types/music';

export interface BreathPhaseSnapshot {
  phase: 'inhale' | 'exhale' | 'pause';
  phaseProgress01: number;
  cycleProgress01: number;
  cycleDurationSec: number;
  inhaleSec: number;
  exhaleSec: number;
  pauseSec: number;
  bpm: number;
  remainingInPhaseSec: number;
  labelEn: string;
  labelHi: string;
}

export const DEFAULT_BREATH_BPM = 6.0; // 10.0-second cycle (~0.1 Hz)
export const MIN_BREATH_BPM = 5.0; // 12.0-second cycle
export const MAX_BREATH_BPM = 7.0; // ~8.57-second cycle

export function clampBreathBpm(bpm: number): number {
  if (!Number.isFinite(bpm)) return DEFAULT_BREATH_BPM;
  return Number(Math.max(MIN_BREATH_BPM, Math.min(MAX_BREATH_BPM, bpm)).toFixed(1));
}

/**
 * Computes inhale/exhale/pause durations for a natural recitation cycle:
 * ~38% gentle nasal inhale, ~57% calm chanting/reading exhale, ~5% soft settling pause.
 */
export function computeBreathCycleTimings(
  bpm: number,
  customCue?: Partial<BreathSegmentCue> | null
): { cycleDurationSec: number; inhaleSec: number; exhaleSec: number; pauseSec: number; bpm: number } {
  const cleanBpm = clampBreathBpm(bpm);
  if (
    customCue &&
    typeof customCue.inhaleSec === 'number' &&
    typeof customCue.exhaleSec === 'number' &&
    customCue.inhaleSec >= 2 &&
    customCue.exhaleSec >= 3
  ) {
    const pauseSec = Math.max(0, Math.min(2, customCue.pauseSec ?? 0.5));
    const total = Number((customCue.inhaleSec + customCue.exhaleSec + pauseSec).toFixed(2));
    return {
      cycleDurationSec: total,
      inhaleSec: Number(customCue.inhaleSec.toFixed(2)),
      exhaleSec: Number(customCue.exhaleSec.toFixed(2)),
      pauseSec: Number(pauseSec.toFixed(2)),
      bpm: Number((60 / total).toFixed(1)),
    };
  }
  const cycleDurationSec = Number((60 / cleanBpm).toFixed(2));
  const inhaleSec = Number((cycleDurationSec * 0.38).toFixed(2));
  const pauseSec = Number((cycleDurationSec * 0.05).toFixed(2));
  const exhaleSec = Number((cycleDurationSec - inhaleSec - pauseSec).toFixed(2));
  return { cycleDurationSec, inhaleSec, exhaleSec, pauseSec, bpm: cleanBpm };
}

/**
 * Pure deterministic phase calculation at any elapsed timeline timestamp.
 * Works identically when synced to stanza boundaries or running freestanding.
 */
export function computeBreathPhaseAtTime(
  elapsedSec: number,
  bpm: number = DEFAULT_BREATH_BPM,
  customCue?: Partial<BreathSegmentCue> | null
): BreathPhaseSnapshot {
  const timings = computeBreathCycleTimings(bpm, customCue);
  const safeElapsed = Number.isFinite(elapsedSec) && elapsedSec >= 0 ? elapsedSec : 0;
  const cyclePos = safeElapsed % timings.cycleDurationSec;
  const cycleProgress01 = cyclePos / timings.cycleDurationSec;

  if (cyclePos < timings.inhaleSec) {
    return {
      phase: 'inhale',
      phaseProgress01: cyclePos / timings.inhaleSec,
      cycleProgress01,
      ...timings,
      remainingInPhaseSec: Number((timings.inhaleSec - cyclePos).toFixed(1)),
      labelEn: 'Breathe in gently',
      labelHi: 'धीरे श्वास लें',
    };
  }

  const exhaleEnd = timings.inhaleSec + timings.exhaleSec;
  if (cyclePos < exhaleEnd) {
    const inExhale = cyclePos - timings.inhaleSec;
    return {
      phase: 'exhale',
      phaseProgress01: inExhale / timings.exhaleSec,
      cycleProgress01,
      ...timings,
      remainingInPhaseSec: Number((exhaleEnd - cyclePos).toFixed(1)),
      labelEn: 'Chant / read softly on exhale',
      labelHi: 'श्वास छोड़ते हुए पाठ करें',
    };
  }

  const inPause = cyclePos - exhaleEnd;
  return {
    phase: 'pause',
    phaseProgress01: timings.pauseSec > 0 ? Math.min(1, inPause / timings.pauseSec) : 1,
    cycleProgress01,
    ...timings,
    remainingInPhaseSec: Number(Math.max(0, timings.cycleDurationSec - cyclePos).toFixed(1)),
    labelEn: 'Rest gently',
    labelHi: 'सहज विश्राम',
  };
}

/**
 * Suggests default stanza-aligned breath segments for admins & readers so recitation
 * phrases comfortably fit ~6 breaths/min (~10s cycle) without straining breath length.
 */
export function suggestBreathSegmentsForStanzas(
  stanzaTexts: string[],
  bpm: number = DEFAULT_BREATH_BPM
): BreathSegmentCue[] {
  const base = computeBreathCycleTimings(bpm);
  return stanzaTexts.map((text, idx) => {
    const charLen = String(text || '').trim().length;
    // Slightly lengthen exhale (up to +1.2s) for denser couplets while staying within 5-7 bpm safety bounds
    const extraExhale = charLen > 90 ? 1.0 : charLen > 55 ? 0.5 : 0;
    const exhaleSec = Number(Math.min(7.4, base.exhaleSec + extraExhale).toFixed(1));
    const inhaleSec = Number(Math.max(3.2, Math.min(4.6, base.inhaleSec)).toFixed(1));
    return {
      stanzaIndex: idx,
      inhaleSec,
      exhaleSec,
      pauseSec: 0.5,
      label: `Stanza ${idx + 1} (${(inhaleSec + exhaleSec + 0.5).toFixed(1)}s cycle)`,
    };
  });
}
