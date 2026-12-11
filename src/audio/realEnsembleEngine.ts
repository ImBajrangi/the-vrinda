/**
 * Vrindopnishad Real Acoustic Ensemble & Autonomous Music Engine (Lazy-Loaded)
 *
 * Orchestrates 5 synchronized musical layers executing full Sthayi -> Antara -> Taan -> Tihai forms:
 *   1. Soft Background Cushion: Subtle Just-Intonation Tanpura Sa/Pa bed (0.26 ratio — warm support, never overpowers)
 *   2. Moving Melodic Bassline: Rhythmic root/fifth bass notes synchronized to chord changes on Sam & Khali pockets
 *   3. Rhythmic Accompaniment Comping: Multi-string Acoustic Guitar strums/arpeggios OR Harmonium bellows chord pulses
 *   4. Authentic Tabla / Dholak Theka + Pre-Sam Turnaround Fills (`tir-kit-ge`) with Bayan bends & Khali lifts
 *   5. Expressive Lead Bandish / Gat Melody (Sitar / Shehnai / Harmonium / Bansuri) following composed rhythms
 *
 * Zero bytes in main entry bundle; mounts lazily through musicEngine.ts.
 */

import type { MusicSynthesisPreset } from '../types/music';
import type { ProceduralDeckHandle } from './musicEngine';
import { startAdaptiveLookaheadScheduler, VoiceLifecycleTracker } from './lookaheadScheduler';
import { createHarmonicPadAndDroneBed, triggerHandpanModalVoice, triggerLegatoVoice, type VoiceTracker } from './focusInstruments';
import {
  SHRUTI_SCALE_GRAMMARS,
  degreeToJustHz,
  type ConsonantScaleId,
} from './musicalGrammar';
import {
  composeNextAvartan,
  type ComposedAvartan,
} from './autonomousComposer';
import {
  triggerRealAcousticGuitar,
  triggerRealDholakStroke,
  triggerRealHarmoniumReed,
  triggerRealShehnaiReed,
  triggerRealSitarPluck,
  triggerRealTablaStroke,
  type DholakStrokeKind,
  type TablaStrokeKind,
} from './realAcousticInstruments';

function createSeededRng(seed: number): () => number {
  let a = (seed | 0) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function resolveScaleGrammarForRaga(ragaName: string): ConsonantScaleId {
  const txt = (ragaName || '').toLowerCase();
  if (txt.includes('yaman') || txt.includes('यमन') || txt.includes('कल्याण')) return 'lydian-soft';
  if (txt.includes('kafi') || txt.includes('काफी') || txt.includes('केदार')) return 'dorian-warm';
  if (txt.includes('desh') || txt.includes('देश') || txt.includes('bilaval') || txt.includes('बिलावल')) {
    return 'mixolydian-calm';
  }
  return 'major-pentatonic';
}

function triggerWarmAcousticBass(
  ctx: AudioContext,
  dest: AudioNode,
  opts: { freqHz: number; startTime: number; durationSec: number; velocity01: number; tracker: VoiceTracker }
): void {
  const t = Math.max(ctx.currentTime, opts.startTime);
  const dur = Math.max(0.25, Math.min(1.8, opts.durationSec));
  const freq = Math.max(55, Math.min(196, opts.freqHz));
  const vel = Math.max(0.1, Math.min(0.85, opts.velocity01));

  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq * 1.015, t);
  osc.frequency.exponentialRampToValueAtTime(freq, t + 0.025);

  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.frequency.setValueAtTime(420, t);
  lpf.frequency.exponentialRampToValueAtTime(190, t + dur * 0.7);
  lpf.Q.setValueAtTime(0.8, t);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(0.32 * vel, t + 0.014);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  osc.connect(lpf);
  lpf.connect(env);
  env.connect(dest);

  const nodes: AudioNode[] = [osc, lpf, env];
  const release = opts.tracker.register({ sources: [osc], nodes });
  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    release();
    for (const n of nodes) {
      try {
        n.disconnect();
      } catch {}
    }
  };
  const stopAt = t + dur + 0.04;
  osc.onended = cleanup;
  osc.start(t);
  osc.stop(stopAt);
  const timer = setTimeout(cleanup, Math.max(120, Math.round((stopAt - ctx.currentTime) * 1000) + 120));
  (timer as unknown as { unref?: () => void })?.unref?.();
}

interface ThekaSubStep {
  bol: TablaStrokeKind | DholakStrokeKind;
  vel: number;
  microSec: number;
}

// 16 eighth-note slots = 8 beats of Kaherva (sparse ghost taps between beats keep genuine laya momentum!)
const TABLA_KAHERVA_16: ReadonlyArray<ThekaSubStep | null> = [
  { bol: 'dha', vel: 0.86, microSec: 0 },      // 1 (Sam)
  null,
  { bol: 'ge', vel: 0.48, microSec: 0.006 },   // 2
  { bol: 'ka', vel: 0.24, microSec: 0.008 },   // 2&
  { bol: 'na', vel: 0.60, microSec: -0.002 },  // 3
  null,
  { bol: 'tin', vel: 0.44, microSec: 0.004 },  // 4
  { bol: 'ge', vel: 0.36, microSec: 0.007 },   // 4&
  { bol: 'na', vel: 0.68, microSec: 0.002 },   // 5 (Khali lift - zero bass!)
  null,
  { bol: 'ka', vel: 0.34, microSec: 0.006 },   // 6
  { bol: 'tir', vel: 0.26, microSec: 0.008 },  // 6&
  { bol: 'dhin', vel: 0.74, microSec: -0.002 },// 7 (bayan returns)
  { bol: 'kit', vel: 0.30, microSec: 0.006 },  // 7&
  { bol: 'na', vel: 0.56, microSec: 0.003 },   // 8
  { bol: 'ge', vel: 0.42, microSec: 0.007 },   // 8& pickup into Sam!
];

// 12 eighth-note slots = 6 beats of Dadra (swaying 3+3 groove)
const TABLA_DADRA_12: ReadonlyArray<ThekaSubStep | null> = [
  { bol: 'dha', vel: 0.84, microSec: 0 },      // 1 (Sam)
  null,
  { bol: 'dhin', vel: 0.56, microSec: 0.005 }, // 2
  { bol: 'ka', vel: 0.26, microSec: 0.008 },   // 2&
  { bol: 'na', vel: 0.54, microSec: 0.002 },   // 3
  null,
  { bol: 'tin', vel: 0.64, microSec: 0.002 },  // 4 (Khali)
  null,
  { bol: 'tun', vel: 0.48, microSec: 0.006 },  // 5
  { bol: 'tir', vel: 0.28, microSec: 0.009 },  // 5&
  { bol: 'na', vel: 0.56, microSec: -0.001 },  // 6
  { bol: 'ge', vel: 0.38, microSec: 0.006 },   // 6&
];

// 16 eighth-note slots = Dholak Bhajani / Kaherva Groove
const DHOLAK_BHAJANI_16: ReadonlyArray<ThekaSubStep | null> = [
  { bol: 'dha', vel: 0.88, microSec: 0 },
  null,
  { bol: 'ge', vel: 0.52, microSec: 0.005 },
  { bol: 'ta', vel: 0.30, microSec: 0.008 },
  { bol: 'na', vel: 0.54, microSec: -0.002 },
  { bol: 'ge', vel: 0.34, microSec: 0.006 },
  { bol: 'thap', vel: 0.68, microSec: 0.003 }, // Crisp palm slap!
  null,
  { bol: 'dhin', vel: 0.72, microSec: 0.002 },
  null,
  { bol: 'na', vel: 0.50, microSec: 0.006 },
  { bol: 'ta', vel: 0.32, microSec: 0.008 },
  { bol: 'dha', vel: 0.76, microSec: -0.002 },
  { bol: 'ge', vel: 0.38, microSec: 0.006 },
  { bol: 'ta', vel: 0.52, microSec: 0.003 },
  { bol: 'ge', vel: 0.44, microSec: 0.007 },
];

export function mountRealEnsembleDeck(
  ctx: AudioContext,
  outputNode: AudioNode,
  preset: MusicSynthesisPreset,
  tuningHz: 432 | 440,
  tempoBpm = 78
): ProceduralDeckHandle {
  const now = ctx.currentTime;
  const sa = Math.max(110, Math.min(262, preset.baseHz * (tuningHz / 440)));
  const scaleId = resolveScaleGrammarForRaga(preset.ragaName);
  const grammar = SHRUTI_SCALE_GRAMMARS[scaleId];
  const rand = createSeededRng(Math.round(sa * 100) ^ preset.kind.length * 997);

  const deckGain = ctx.createGain();
  deckGain.gain.setValueAtTime(1.0, now);

  const masterLpf = ctx.createBiquadFilter();
  masterLpf.type = 'lowpass';
  masterLpf.frequency.setValueAtTime(Math.max(3200, Math.min(5600, preset.warmthCutoffHz * 4.2)), now);
  masterLpf.Q.setValueAtTime(0.65, now);

  // Mix Balance: Quiet velvety drone BG so Beat + Bass + Guitar + Melody jump out dynamically!
  const bedBus = ctx.createGain();
  bedBus.gain.setValueAtTime(0.2, now);

  const bassBus = ctx.createGain();
  bassBus.gain.setValueAtTime(0.68, now);

  const bgAccompBus = ctx.createGain();
  bgAccompBus.gain.setValueAtTime(0.54, now);

  const rhythmBus = ctx.createGain();
  rhythmBus.gain.setValueAtTime(0.84, now);

  const leadBus = ctx.createGain();
  leadBus.gain.setValueAtTime(0.88, now);

  bedBus.connect(masterLpf);
  bassBus.connect(masterLpf);
  bgAccompBus.connect(masterLpf);
  rhythmBus.connect(masterLpf);
  leadBus.connect(masterLpf);
  masterLpf.connect(deckGain);
  deckGain.connect(outputNode);

  // 1. Subtle Warm Tanpura Drone Foundation (never dominates music)
  const initialChordHz = [
    degreeToJustHz(sa, grammar.justRatios, 0, 0),
    degreeToJustHz(sa, grammar.justRatios, grammar.vadiDeg, 0),
    degreeToJustHz(sa, grammar.justRatios, 3, 0),
    degreeToJustHz(sa, grammar.justRatios, 0, 1),
  ];
  const bedHandle = createHarmonicPadAndDroneBed(ctx, bedBus, null, {
    tonicHz: sa,
    initialChordHz,
    cutoffHz: Math.min(1050, preset.warmthCutoffHz + 200),
    padAttackSec: 2.0,
    droneRatio: preset.droneRatio || grammar.droneFifthRatio,
  });

  const lifecycle = new VoiceLifecycleTracker('realEnsemble');
  const tracker: VoiceTracker = {
    register: (entry) => lifecycle.register(entry),
  };

  const kind = preset.kind;
  const isDholak = kind === 'ensemble-harmonium-dholak' || kind === 'kirtan-pulse';
  const isDadra = kind === 'ensemble-shehnai-tabla';
  const thekaGrid = isDholak ? DHOLAK_BHAJANI_16 : isDadra ? TABLA_DADRA_12 : TABLA_KAHERVA_16;
  const totalSteps = thekaGrid.length;

  const effBpm = Math.max(64, Math.min(116, tempoBpm));
  const stepSec = 60 / effBpm / 2; // True 8th-note rhythmic grid!

  let disposed = false;
  let globalStep = 0;
  let prevLeadHz = degreeToJustHz(sa, grammar.justRatios, 0, 1);
  let activeAvartan: ComposedAvartan = composeNextAvartan(0, grammar, totalSteps, rand);
  let nextStepTime = now + 0.25;

  const TARAF_NOTES = [0, grammar.vadiDeg, grammar.samvadiDeg].map((d) =>
    degreeToJustHz(sa, grammar.justRatios, d, 1)
  );

  const runScheduler = (horizon: number) => {
    if (disposed || ctx.state !== 'running') return;
    const nowSec = ctx.currentTime;
    if (nextStepTime < nowSec - 0.8) nextStepTime = nowSec + 0.06;

    while (nextStepTime < horizon) {
      const barIndex = Math.floor(globalStep / totalSteps);
      const stepInBar = globalStep % totalSteps;

      if (stepInBar === 0 && globalStep > 0) {
        activeAvartan = composeNextAvartan(barIndex, grammar, totalSteps, rand);
        // Move drone pad chord cleanly on Sam!
        const rDeg = activeAvartan.chordRootDeg;
        bedHandle.glideToChord(
          [
            degreeToJustHz(sa, grammar.justRatios, rDeg, 0),
            degreeToJustHz(sa, grammar.justRatios, rDeg + 2, 0),
            degreeToJustHz(sa, grammar.justRatios, rDeg + 3, 0),
            degreeToJustHz(sa, grammar.justRatios, rDeg, 1),
          ],
          Math.min(1.6, stepSec * 4)
        );
      }

      const tBase = Math.max(ctx.currentTime + 0.01, nextStepTime);

      // 1. Percussion Theka + Pre-Sam Turnaround Fills
      const thStep = thekaGrid[stepInBar];
      if (thStep) {
        const tHit = tBase + thStep.microSec;
        if (isDholak) {
          triggerRealDholakStroke(ctx, rhythmBus, {
            startTime: tHit,
            velocity01: thStep.vel,
            bol: thStep.bol as DholakStrokeKind,
            seed: globalStep * 17 + 3,
            tracker,
          });
        } else {
          triggerRealTablaStroke(ctx, rhythmBus, {
            startTime: tHit,
            velocity01: thStep.vel,
            bol: thStep.bol as TablaStrokeKind,
            dayanSaHz: sa * 2,
            seed: globalStep * 23 + 7,
            tracker,
          });
        }
      }

      for (const fill of activeAvartan.fillBols) {
        if (fill.stepFraction >= stepInBar && fill.stepFraction < stepInBar + 1) {
          const fracSec = (fill.stepFraction - stepInBar) * stepSec;
          if (isDholak) {
            triggerRealDholakStroke(ctx, rhythmBus, {
              startTime: tBase + fracSec,
              velocity01: fill.velocity,
              bol: fill.bolKind === 'ge' ? 'ge' : 'na',
              seed: globalStep * 31 + 11,
              tracker,
            });
          } else {
            triggerRealTablaStroke(ctx, rhythmBus, {
              startTime: tBase + fracSec,
              velocity01: fill.velocity,
              bol: fill.bolKind as TablaStrokeKind,
              dayanSaHz: sa * 2,
              seed: globalStep * 31 + 11,
              tracker,
            });
          }
        }
      }

      // 2. Rhythmic Moving Bassline
      for (const bEv of activeAvartan.bass) {
        if (bEv.stepOffset === stepInBar) {
          triggerWarmAcousticBass(ctx, bassBus, {
            freqHz: degreeToJustHz(sa, grammar.justRatios, bEv.degree, bEv.octaveOffset),
            startTime: tBase,
            durationSec: bEv.durationSteps * stepSec,
            velocity01: bEv.velocity,
            tracker,
          });
        }
      }

      // 3. Harmonic Accompaniment BG (Guitar Chord Strum/Arpeggio OR Harmonium Chord Pulses + Handpan Counter-Chime)
      const cDeg = activeAvartan.chordRootDeg;
      if (kind === 'ensemble-guitar-flute' || kind === 'ensemble-sitar-tabla') {
        // Acoustic Guitar arpeggio comping pattern across beat subdivisions
        const guitarPattern: Record<number, { offset: number; oct: number; vel: number; strum?: boolean }> = {
          0: { offset: 0, oct: 0, vel: 0.62, strum: true },
          2: { offset: 2, oct: 1, vel: 0.44 },
          3: { offset: 3, oct: 1, vel: 0.38 },
          4: { offset: 4, oct: 0, vel: 0.52 },
          6: { offset: 2, oct: 1, vel: 0.42 },
          8: { offset: 0, oct: 0, vel: 0.56, strum: true },
          10: { offset: 3, oct: 1, vel: 0.42 },
          11: { offset: 2, oct: 1, vel: 0.38 },
          12: { offset: 4, oct: 0, vel: 0.48 },
          14: { offset: 2, oct: 1, vel: 0.45 },
        };
        const gHit = guitarPattern[stepInBar];
        if (gHit) {
          const gVel = kind === 'ensemble-sitar-tabla' ? gHit.vel * 0.55 : gHit.vel;
          if (gHit.strum) {
            // Staggered 3-string acoustic down-strum (16ms spread) for genuine guitar lushness!
            [0, 2, 3].forEach((sOff, idx) => {
              triggerRealAcousticGuitar(ctx, bgAccompBus, {
                freqHz: degreeToJustHz(sa, grammar.justRatios, cDeg + sOff, idx === 0 ? 0 : 1),
                startTime: tBase + idx * 0.016,
                durationSec: stepSec * 4.5,
                velocity01: gVel * (0.95 - idx * 0.1),
                pan: -0.18 + idx * 0.14,
                brightAttack: idx === 2,
                seed: globalStep * 37 + idx,
                tracker,
              });
            });
          } else {
            triggerRealAcousticGuitar(ctx, bgAccompBus, {
              freqHz: degreeToJustHz(sa, grammar.justRatios, cDeg + gHit.offset, gHit.oct),
              startTime: tBase,
              durationSec: stepSec * 3.0,
              velocity01: gVel,
              pan: -0.22 + (stepInBar % 4) * 0.1,
              seed: globalStep * 41,
              tracker,
            });
          }
        }
      }

      if (kind !== 'ensemble-guitar-flute' && (stepInBar === 0 || stepInBar === Math.floor(totalSteps / 2))) {
        // Warm Harmonium bellows-breathing chord pulse & Modal Handpan on Beat 1 & Khali/Half-bar
        const pulseVel = stepInBar === 0 ? 0.38 : 0.28;
        triggerRealHarmoniumReed(ctx, bgAccompBus, {
          freqHz: degreeToJustHz(sa, grammar.justRatios, cDeg, 0),
          startTime: tBase,
          durationSec: stepSec * (totalSteps * 0.3),
          velocity01: pulseVel,
          pan: -0.24,
          tracker,
        });
        triggerRealHarmoniumReed(ctx, bgAccompBus, {
          freqHz: degreeToJustHz(sa, grammar.justRatios, cDeg + 3, 0),
          startTime: tBase + 0.015,
          durationSec: stepSec * (totalSteps * 0.28),
          velocity01: pulseVel * 0.82,
          pan: 0.22,
          tracker,
        });
        if (stepInBar === 0) {
          triggerHandpanModalVoice(ctx, bgAccompBus, {
            freqHz: degreeToJustHz(sa, grammar.justRatios, cDeg + 2, 1),
            cavityRootHz: sa * 0.5,
            startTime: tBase,
            durationSec: stepSec * 5.0,
            velocity01: 0.42,
            pan: 0.16,
            tracker,
          });
        }
      }

      // 4. Expressive Composed Lead Bandish / Gat Melody (with real rhythmic durations, Meend & Tihai!)
      for (const mEv of activeAvartan.melody) {
        if (mEv.stepOffset === stepInBar) {
          const targetHz = degreeToJustHz(sa, grammar.justRatios, mEv.degree, mEv.octaveOffset);
          const durSec = Math.max(0.22, mEv.durationSteps * stepSec);
          const mVel = Math.max(0.28, Math.min(0.84, 0.64 * mEv.velocityMul));
          const tNote = tBase + (mEv.isGraceTurn ? -0.018 : 0);

          const common = {
            freqHz: targetHz,
            prevFreqHz: mEv.useMeend ? prevLeadHz : undefined,
            glideSec: mEv.useMeend ? Math.min(0.11, durSec * 0.35) : undefined,
            startTime: Math.max(ctx.currentTime + 0.008, tNote),
            durationSec: Math.max(0.8, durSec * 1.15), // allow acoustic tail overlap like real resonance!
            velocity01: mVel,
            pan: (rand() * 2 - 1) * 0.12,
            sympatheticScaleHz: TARAF_NOTES,
            tracker,
          };

          if (kind === 'ensemble-sitar-tabla') {
            triggerRealSitarPluck(ctx, leadBus, common);
          } else if (kind === 'ensemble-shehnai-tabla') {
            triggerRealShehnaiReed(ctx, leadBus, common);
          } else if (kind === 'ensemble-harmonium-dholak' || kind === 'kirtan-pulse') {
            triggerRealHarmoniumReed(ctx, leadBus, common);
          } else {
            triggerLegatoVoice(ctx, leadBus, { ...common, timbre: 'flute-ney', durationSec: Math.max(2.6, durSec * 2.2) });
          }
          prevLeadHz = targetHz;
        }
      }

      globalStep += 1;
      nextStepTime += stepSec;
    }
  };

  const scheduler = startAdaptiveLookaheadScheduler(ctx, (horizonSec) => {
    runScheduler(horizonSec);
  });

  const allStatic: AudioNode[] = [deckGain, masterLpf, bedBus, bassBus, bgAccompBus, rhythmBus, leadBus];

  return {
    gainNode: deckGain,
    stepSchedulerNow: () => scheduler.pumpNow(),
    getDiagnostics: () => {
      const s = lifecycle.getStats();
      return {
        activeTransientNodes: s.liveNodes,
        scheduledNotes: s.scheduledVoices,
        createdNodes: s.createdNodes,
        disconnectedNodes: s.disconnectedNodes,
        peakLiveNodes: s.peakLiveNodes,
      };
    },
    stopImmediate: () => {
      disposed = true;
      scheduler.stop();
      bedHandle.stopImmediate();
      lifecycle.stopAndDisposeAll();
      for (const n of allStatic) {
        try {
          n.disconnect();
        } catch {}
      }
    },
  };
}
