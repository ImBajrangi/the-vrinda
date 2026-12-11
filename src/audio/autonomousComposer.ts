/**
 * Vrindopnishad Autonomous Algorithmic Music Composer (Sthayi -> Antara -> Taan -> Tihai -> Sam)
 *
 * Replaces static drone intervals with genuine evolving musical compositions across time:
 * - Multi-section 8-Avartan Song Form (Sthayi Hook -> Variation -> Antara Peak -> Vistar Taan -> 3x Tihai into Sam)
 * - Real rhythmic durations (8th-note pickups, syncopated off-beat pushes, dotted sustained holds, breathing rests)
 * - Harmonic progression & rhythmic moving Bassline locked to Avartan downbeats (Sam & Khali)
 * - Automated pre-Sam percussion fills (`tir-kit` turnaround) so phrases anticipate Beat 1 naturally
 */

import type { ShrutiScaleGrammar } from './musicalGrammar';

export type CompositionSection = 'sthayi' | 'sthayi-var' | 'antara' | 'taan' | 'tihai';

export interface ComposedMelodyNote {
  stepOffset: number; // 0-based 8th-note step inside the Avartan (0..totalSteps-1)
  degree: number; // Relative to Shruti scale (can exceed scale.length for Taar Saptak)
  octaveOffset: number; // 1 = Madhya Saptak lead
  durationSteps: number; // Duration in 8th-note steps (e.g. 0.5, 1, 1.5, 2, 3)
  velocityMul: number;
  useMeend: boolean;
  isGraceTurn?: boolean;
}

export interface ComposedChordProg {
  chordRootDeg: number; // Tonic = 0, Pa = vadi/fifth, Dha/Ma, etc.
  bassPattern: ReadonlyArray<{ step: number; degOffset: number; oct: number; vel: number }>;
}

export interface ComposedAvartan {
  barIndex: number;
  section: CompositionSection;
  totalSteps: number; // 16 (Kaherva 8 beats * 2 eighths) or 12 (Dadra 6 beats * 2)
  chordRootDeg: number;
  melody: ComposedMelodyNote[];
  bass: Array<{ stepOffset: number; degree: number; octaveOffset: number; durationSteps: number; velocity: number }>;
  fillBols: Array<{ stepFraction: number; bolKind: 'tir' | 'kit' | 'ge' | 'na' | 'thap'; velocity: number }>;
}

// Curated authentic Bandish Hook patterns (8th-note grid over 16 steps or 12 steps)
// Using scale degrees relative to Raga's ShrutiScaleGrammar (0=Sa, 1=Re, 2=Ga, 3=Ma/Pa, ...)
function buildSthayiHook16(grammar: ShrutiScaleGrammar, rand: () => number): ComposedMelodyNote[] {
  const v = grammar.vadiDeg;
  const s = grammar.samvadiDeg;
  const variant = Math.floor(rand() * 3);

  if (variant === 0) {
    // Classic uplifting Mukhda: S R G . | P . M/G R | G . R S | .N S - -
    return [
      { stepOffset: 0, degree: 0, octaveOffset: 1, durationSteps: 1.5, velocityMul: 0.96, useMeend: true },
      { stepOffset: 2, degree: 1, octaveOffset: 1, durationSteps: 1.0, velocityMul: 0.78, useMeend: false },
      { stepOffset: 3, degree: v, octaveOffset: 1, durationSteps: 2.2, velocityMul: 0.92, useMeend: true },
      { stepOffset: 6, degree: Math.min(grammar.justRatios.length - 1, v + 1), octaveOffset: 1, durationSteps: 1.5, velocityMul: 0.85, useMeend: true },
      { stepOffset: 8, degree: s, octaveOffset: 1, durationSteps: 2.0, velocityMul: 0.90, useMeend: true }, // Beat 5 (Khali) lift
      { stepOffset: 10, degree: v, octaveOffset: 1, durationSteps: 1.0, velocityMul: 0.74, useMeend: false },
      { stepOffset: 11, degree: 1, octaveOffset: 1, durationSteps: 1.2, velocityMul: 0.76, useMeend: false },
      { stepOffset: 13, degree: grammar.justRatios.length - 1, octaveOffset: 0, durationSteps: 0.9, velocityMul: 0.72, useMeend: false, isGraceTurn: true },
      { stepOffset: 14, degree: 0, octaveOffset: 1, durationSteps: 2.0, velocityMul: 0.88, useMeend: true },
    ];
  }
  if (variant === 1) {
    // Flowing devotional Bhajan phrase: G . P . | D P G R | S R G P | G R S .
    return [
      { stepOffset: 0, degree: v, octaveOffset: 1, durationSteps: 2.0, velocityMul: 0.95, useMeend: true },
      { stepOffset: 2, degree: s, octaveOffset: 1, durationSteps: 1.8, velocityMul: 0.88, useMeend: true },
      { stepOffset: 4, degree: Math.min(grammar.justRatios.length - 1, s + 1), octaveOffset: 1, durationSteps: 1.4, velocityMul: 0.84, useMeend: false },
      { stepOffset: 6, degree: s, octaveOffset: 1, durationSteps: 1.2, velocityMul: 0.78, useMeend: false },
      { stepOffset: 8, degree: v, octaveOffset: 1, durationSteps: 1.6, velocityMul: 0.88, useMeend: true },
      { stepOffset: 10, degree: 1, octaveOffset: 1, durationSteps: 1.0, velocityMul: 0.75, useMeend: false },
      { stepOffset: 11, degree: 0, octaveOffset: 1, durationSteps: 1.4, velocityMul: 0.84, useMeend: true },
      { stepOffset: 13, degree: 1, octaveOffset: 1, durationSteps: 1.0, velocityMul: 0.72, useMeend: false },
      { stepOffset: 14, degree: 0, octaveOffset: 1, durationSteps: 2.2, velocityMul: 0.90, useMeend: true },
    ];
  }
  // Syncopated rhythmic groove: S - G P | - D P - | M/G R G - | R S - -
  return [
    { stepOffset: 0, degree: 0, octaveOffset: 1, durationSteps: 2.2, velocityMul: 0.96, useMeend: false },
    { stepOffset: 3, degree: v, octaveOffset: 1, durationSteps: 1.0, velocityMul: 0.82, useMeend: true },
    { stepOffset: 4, degree: s, octaveOffset: 1, durationSteps: 2.5, velocityMul: 0.92, useMeend: true },
    { stepOffset: 7, degree: Math.min(grammar.justRatios.length - 1, s + 1), octaveOffset: 1, durationSteps: 1.8, velocityMul: 0.86, useMeend: true },
    { stepOffset: 10, degree: s, octaveOffset: 1, durationSteps: 1.0, velocityMul: 0.78, useMeend: false },
    { stepOffset: 11, degree: v, octaveOffset: 1, durationSteps: 1.5, velocityMul: 0.84, useMeend: true },
    { stepOffset: 13, degree: 1, octaveOffset: 1, durationSteps: 1.0, velocityMul: 0.74, useMeend: false },
    { stepOffset: 14, degree: 0, octaveOffset: 1, durationSteps: 2.2, velocityMul: 0.90, useMeend: true },
  ];
}

function buildAntara16(grammar: ShrutiScaleGrammar): ComposedMelodyNote[] {
  const s = grammar.samvadiDeg;
  const len = grammar.justRatios.length;
  const ni = len - 1;
  // Upper octave ascent: P . D N | S' . R' S' | N D P . | M/G R S .
  return [
    { stepOffset: 0, degree: s, octaveOffset: 1, durationSteps: 1.8, velocityMul: 0.95, useMeend: true },
    { stepOffset: 2, degree: Math.max(s, ni - 1), octaveOffset: 1, durationSteps: 1.0, velocityMul: 0.84, useMeend: false },
    { stepOffset: 3, degree: ni, octaveOffset: 1, durationSteps: 1.2, velocityMul: 0.88, useMeend: true },
    { stepOffset: 4, degree: 0, octaveOffset: 2, durationSteps: 2.8, velocityMul: 1.0, useMeend: true }, // Taar Sa' climax!
    { stepOffset: 8, degree: 1, octaveOffset: 2, durationSteps: 1.4, velocityMul: 0.90, useMeend: true },
    { stepOffset: 10, degree: 0, octaveOffset: 2, durationSteps: 1.4, velocityMul: 0.86, useMeend: false },
    { stepOffset: 12, degree: ni, octaveOffset: 1, durationSteps: 1.2, velocityMul: 0.80, useMeend: true },
    { stepOffset: 14, degree: s, octaveOffset: 1, durationSteps: 2.2, velocityMul: 0.88, useMeend: true },
  ];
}

function buildTaan16(grammar: ShrutiScaleGrammar): ComposedMelodyNote[] {
  const len = grammar.justRatios.length;
  const notes: ComposedMelodyNote[] = [];
  // Expressive cascading Sapat Taan across 8th-note steps climbing up then rolling down
  const runDegs: Array<{ deg: number; oct: number }> = [
    { deg: 0, oct: 1 },
    { deg: 1, oct: 1 },
    { deg: Math.min(len - 1, 2), oct: 1 },
    { deg: Math.min(len - 1, 3), oct: 1 },
    { deg: Math.min(len - 1, 4), oct: 1 },
    { deg: len - 1, oct: 1 },
    { deg: 0, oct: 2 },
    { deg: 1, oct: 2 },
    { deg: 0, oct: 2 },
    { deg: len - 1, oct: 1 },
    { deg: Math.min(len - 1, 4), oct: 1 },
    { deg: Math.min(len - 1, 3), oct: 1 },
    { deg: Math.min(len - 1, 2), oct: 1 },
    { deg: 1, oct: 1 },
  ];
  for (let i = 0; i < runDegs.length; i++) {
    const r = runDegs[i];
    const isPeak = i === 7;
    notes.push({
      stepOffset: i,
      degree: r.deg,
      octaveOffset: r.oct,
      durationSteps: isPeak ? 1.4 : 0.85,
      velocityMul: 0.72 + (isPeak ? 0.24 : (i % 4 === 0 ? 0.14 : 0)),
      useMeend: i % 4 === 0,
    });
  }
  notes.push({ stepOffset: 14, degree: 0, octaveOffset: 1, durationSteps: 2.0, velocityMul: 0.90, useMeend: true });
  return notes;
}

function buildTihai(grammar: ShrutiScaleGrammar, totalSteps: number): ComposedMelodyNote[] {
  // Authentic mathematical 3x Tihai calculated to land the 3rd resolution right after the last step (into next Sam Beat 0!)
  // For 16 steps: [rest 1 step] + 3 repetitions of a 4-step phrase with 1-step dam (gap):
  // Palla 1: steps 1,2,3 (hold 4) + gap 5 | Palla 2: steps 6,7,8,9 + gap 10 | Palla 3: steps 11,12,13,14 -> resolves into Beat 16 (Next Sam!)
  const v = grammar.vadiDeg;
  const s = grammar.samvadiDeg;
  const pattern = [s, v, 1, 0];
  const starts = totalSteps === 12 ? [0, 4, 8] : [1, 6, 11];
  const out: ComposedMelodyNote[] = [];

  for (let rep = 0; rep < starts.length; rep++) {
    const st = starts[rep];
    for (let k = 0; k < pattern.length; k++) {
      const step = st + k;
      if (step >= totalSteps) continue;
      out.push({
        stepOffset: step,
        degree: pattern[k],
        octaveOffset: 1,
        durationSteps: k === pattern.length - 1 ? 1.45 : 0.85,
        velocityMul: 0.78 + rep * 0.08 + (k === pattern.length - 1 ? 0.08 : 0),
        useMeend: k === pattern.length - 1,
      });
    }
  }
  return out;
}

function adaptToSteps(notes: ComposedMelodyNote[], totalSteps: number): ComposedMelodyNote[] {
  if (totalSteps === 16) return notes;
  return notes
    .map((n) => ({
      ...n,
      stepOffset: Math.round((n.stepOffset / 16) * totalSteps),
    }))
    .filter((n, idx, arr) => n.stepOffset < totalSteps && (idx === 0 || n.stepOffset > arr[idx - 1].stepOffset));
}

// Harmonic Chord Cycle across 8 bars (e.g., I -> I -> V/vadi -> IV/Nyas -> IV -> V -> I -> V turnaround)
const BAR_CHORD_DEG_OFFSET = [0, 0, 2, 3, 3, 2, 1, 3];

export function composeNextAvartan(
  barIndex: number,
  grammar: ShrutiScaleGrammar,
  totalSteps: number,
  rand: () => number
): ComposedAvartan {
  const pos = ((barIndex % 8) + 8) % 8;
  const chordRootDeg = BAR_CHORD_DEG_OFFSET[pos] ?? 0;

  let section: CompositionSection = 'sthayi';
  let melody: ComposedMelodyNote[];

  if (pos === 0 || pos === 1) {
    section = pos === 0 ? 'sthayi' : 'sthayi-var';
    melody = adaptToSteps(buildSthayiHook16(grammar, rand), totalSteps);
  } else if (pos === 2 || pos === 3) {
    section = 'sthayi-var';
    melody = adaptToSteps(buildSthayiHook16(grammar, rand), totalSteps).map((n, i) =>
      pos === 3 && i % 2 === 1 ? { ...n, degree: Math.min(grammar.justRatios.length - 1, n.degree + 1) } : n
    );
  } else if (pos === 4 || pos === 5) {
    section = 'antara';
    melody = adaptToSteps(buildAntara16(grammar), totalSteps);
  } else if (pos === 6) {
    section = 'taan';
    melody = adaptToSteps(buildTaan16(grammar), totalSteps);
  } else {
    section = 'tihai';
    melody = buildTihai(grammar, totalSteps);
  }

  // Rhythmic Moving Bassline anchored cleanly on Sam, off-beat pickup, & mid-bar pocket
  const midStep = Math.floor(totalSteps / 2);
  const bass = [
    { stepOffset: 0, degree: chordRootDeg, octaveOffset: -1, durationSteps: 2.5, velocity: 0.78 },
    { stepOffset: Math.max(2, midStep - 2), degree: chordRootDeg + 3, octaveOffset: -1, durationSteps: 1.4, velocity: 0.52 },
    { stepOffset: midStep, degree: chordRootDeg, octaveOffset: -1, durationSteps: 2.0, velocity: 0.62 },
    { stepOffset: totalSteps - 2, degree: 0, octaveOffset: -1, durationSteps: 1.2, velocity: 0.58 },
  ];

  // Authentic Percussion Fills on turnaround bars (Bar 3 and Bar 7 before Sam!)
  const fillBols: ComposedAvartan['fillBols'] =
    pos === 3 || pos === 7
      ? [
          { stepFraction: totalSteps - 1.5, bolKind: 'tir', velocity: 0.42 },
          { stepFraction: totalSteps - 1.0, bolKind: 'kit', velocity: 0.46 },
          { stepFraction: totalSteps - 0.5, bolKind: 'ge', velocity: 0.56 },
        ]
      : pos === 1 || pos === 5
        ? [{ stepFraction: totalSteps - 0.5, bolKind: 'ge', velocity: 0.44 }]
        : [];

  return {
    barIndex,
    section,
    totalSteps,
    chordRootDeg,
    melody,
    bass,
    fillBols,
  };
}
