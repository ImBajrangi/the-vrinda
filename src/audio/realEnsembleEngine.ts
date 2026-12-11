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

// 16 eighth-note slots = 8 beats of Kaherva (spacious Sufi/Devotional heartbeat pocket — never machine clatter!)
const TABLA_KAHERVA_16: ReadonlyArray<ThekaSubStep | null> = [
  { bol: 'dha', vel: 0.74, microSec: 0 },       // 1 (Sam - warm downbeat)
  null,
  null,
  null,
  { bol: 'na', vel: 0.42, microSec: 0.008 },    // 3 (soft finger breath)
  null,
  { bol: 'ge', vel: 0.28, microSec: 0.012 },    // 4 (muted bayan ghost)
  null,
  { bol: 'tin', vel: 0.48, microSec: 0.004 },   // 5 (Khali open breath - zero bass)
  null,
  null,
  null,
  { bol: 'dhin', vel: 0.56, microSec: -0.004 }, // 7 (soft bayan return)
  null,
  null,
  { bol: 'ge', vel: 0.3, microSec: 0.01 },      // 8& soft pickup into Sam
];

// 12 eighth-note slots = 6 beats of Dadra (slow swaying 3+3 breathing pulse)
const TABLA_DADRA_12: ReadonlyArray<ThekaSubStep | null> = [
  { bol: 'dha', vel: 0.72, microSec: 0 },       // 1 (Sam)
  null,
  null,
  null,
  { bol: 'dhin', vel: 0.44, microSec: 0.008 },  // 3
  null,
  { bol: 'tin', vel: 0.48, microSec: 0.004 },   // 4 (Khali)
  null,
  null,
  null,
  { bol: 'na', vel: 0.42, microSec: 0.005 },    // 6
  { bol: 'ge', vel: 0.28, microSec: 0.01 },     // 6&
];

// 16 eighth-note slots = Dholak Spacious Bhajani Groove
const DHOLAK_BHAJANI_16: ReadonlyArray<ThekaSubStep | null> = [
  { bol: 'dha', vel: 0.74, microSec: 0 },
  null,
  null,
  null,
  { bol: 'na', vel: 0.40, microSec: 0.007 },
  null,
  { bol: 'thap', vel: 0.46, microSec: 0.004 },
  null,
  { bol: 'dhin', vel: 0.52, microSec: 0.003 },
  null,
  null,
  null,
  { bol: 'dha', vel: 0.58, microSec: -0.003 },
  null,
  { bol: 'ge', vel: 0.32, microSec: 0.009 },
  null,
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

  // Mix Balance: Hushed atmospheric bed & supportive percussion heartbeat so open space shines!
  const bedBus = ctx.createGain();
  bedBus.gain.setValueAtTime(0.13, now);

  const bassBus = ctx.createGain();
  bassBus.gain.setValueAtTime(0.58, now);

  const bgAccompBus = ctx.createGain();
  bgAccompBus.gain.setValueAtTime(0.56, now);

  const rhythmBus = ctx.createGain();
  rhythmBus.gain.setValueAtTime(0.46, now);

  // Soft room-tone filter on percussion so drum hits feel seated in acoustic wood air, not machine clatter
  const rhythmWarmth = ctx.createBiquadFilter();
  rhythmWarmth.type = 'lowpass';
  rhythmWarmth.frequency.setValueAtTime(2200, now);
  rhythmWarmth.Q.setValueAtTime(0.6, now);

  const leadBus = ctx.createGain();
  leadBus.gain.setValueAtTime(0.92, now);

  // Wide stereo courtyard echo taps (L: 280ms, R: 425ms, dark 1.25 kHz LPF so notes bloom organically in 3D space)
  const extraSpaceNodes: AudioNode[] = [];
  if (typeof ctx.createDelay === 'function') {
    const delayL = ctx.createDelay(1.0);
    delayL.delayTime.setValueAtTime(0.28, now);
    const delayR = ctx.createDelay(1.0);
    delayR.delayTime.setValueAtTime(0.425, now);

    const echoLpf = ctx.createBiquadFilter();
    echoLpf.type = 'lowpass';
    echoLpf.frequency.setValueAtTime(1250, now);
    echoLpf.Q.setValueAtTime(0.55, now);

    const retL = ctx.createGain();
    retL.gain.setValueAtTime(0.26, now);
    const retR = ctx.createGain();
    retR.gain.setValueAtTime(0.22, now);
    const fb = ctx.createGain();
    fb.gain.setValueAtTime(0.22, now);

    bgAccompBus.connect(delayL);
    leadBus.connect(delayL);
    leadBus.connect(delayR);
    delayL.connect(echoLpf);
    echoLpf.connect(retL);
    echoLpf.connect(fb);
    fb.connect(delayR);

    if (typeof ctx.createStereoPanner === 'function') {
      const panL = ctx.createStereoPanner();
      panL.pan.setValueAtTime(-0.62, now);
      const panR = ctx.createStereoPanner();
      panR.pan.setValueAtTime(0.62, now);
      retL.connect(panL);
      panL.connect(masterLpf);
      delayR.connect(retR);
      retR.connect(panR);
      panR.connect(masterLpf);
      extraSpaceNodes.push(panL, panR);
    } else {
      retL.connect(masterLpf);
      delayR.connect(retR);
      retR.connect(masterLpf);
    }
    extraSpaceNodes.push(delayL, delayR, echoLpf, retL, retR, fb);
  }

  bedBus.connect(masterLpf);
  bassBus.connect(masterLpf);
  bgAccompBus.connect(masterLpf);
  rhythmBus.connect(rhythmWarmth);
  rhythmWarmth.connect(masterLpf);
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

  const effBpm = Math.max(52, Math.min(68, Math.round(tempoBpm * 0.82)));
  const stepSec = 60 / effBpm / 2; // Spacious Vilambit/Madhyalaya 8th-note grid!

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
    // Strict anti-clutter catch-up guard: if main thread/tab was paused or throttled,
    // advance silently past stale steps instead of compressing overdue notes onto `now + 0.01`!
    if (nextStepTime < nowSec - 0.035) {
      const skipped = Math.max(1, Math.ceil((nowSec + 0.04 - nextStepTime) / stepSec));
      const prevBar = Math.floor(globalStep / totalSteps);
      globalStep += skipped;
      nextStepTime += skipped * stepSec;
      const newBar = Math.floor(globalStep / totalSteps);
      if (newBar !== prevBar) {
        activeAvartan = composeNextAvartan(newBar, grammar, totalSteps, rand);
      }
    }

    let stepsScheduledThisTick = 0;
    while (nextStepTime < horizon && stepsScheduledThisTick < 12) {
      stepsScheduledThisTick += 1;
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
      // Every 4th bar is a peaceful Viram breathing rest: drums step aside while notes blossom in silence!
      const isBreathBar = barIndex % 4 === 3;
      const sectionDyn =
        activeAvartan.section === 'tihai'
          ? 1.12
          : activeAvartan.section === 'taan'
            ? 1.08
            : activeAvartan.section === 'antara'
              ? 1.04
              : activeAvartan.section === 'sthayi-var'
                ? 0.96
                : 0.88;

      // 1. Spacious Percussion Heartbeat (silent on every 4th Breath Bar + turnarounds only before Cycle reset)
      const thStep = isBreathBar ? null : thekaGrid[stepInBar];
      if (thStep) {
        const tHit = tBase + thStep.microSec + (rand() - 0.5) * 0.01;
        if (isDholak) {
          triggerRealDholakStroke(ctx, rhythmBus, {
            startTime: tHit,
            velocity01: thStep.vel * sectionDyn,
            bol: thStep.bol as DholakStrokeKind,
            seed: globalStep * 17 + 3,
            tracker,
          });
        } else {
          triggerRealTablaStroke(ctx, rhythmBus, {
            startTime: tHit,
            velocity01: thStep.vel * sectionDyn,
            bol: thStep.bol as TablaStrokeKind,
            dayanSaHz: sa * 2,
            seed: globalStep * 23 + 7,
            tracker,
          });
        }
      }

      if (barIndex % 4 === 2) {
        for (const fill of activeAvartan.fillBols) {
          if (fill.stepFraction >= stepInBar && fill.stepFraction < stepInBar + 1) {
            const fracSec = (fill.stepFraction - stepInBar) * stepSec;
            if (isDholak) {
              triggerRealDholakStroke(ctx, rhythmBus, {
                startTime: tBase + fracSec,
                velocity01: fill.velocity * 0.72,
                bol: fill.bolKind === 'ge' ? 'ge' : 'na',
                seed: globalStep * 31 + 11,
                tracker,
              });
            } else {
              triggerRealTablaStroke(ctx, rhythmBus, {
                startTime: tBase + fracSec,
                velocity01: fill.velocity * 0.72,
                bol: fill.bolKind as TablaStrokeKind,
                dayanSaHz: sa * 2,
                seed: globalStep * 31 + 11,
                tracker,
              });
            }
          }
        }
      }

      // 2. Rhythmic Moving Bassline (grounded root on Sam & gentle fifth on Khali)
      for (const bEv of activeAvartan.bass) {
        if (bEv.stepOffset === stepInBar && (!isBreathBar || stepInBar === 0)) {
          triggerWarmAcousticBass(ctx, bassBus, {
            freqHz: degreeToJustHz(sa, grammar.justRatios, bEv.degree, bEv.octaveOffset),
            startTime: tBase,
            durationSec: bEv.durationSteps * stepSec * 1.25,
            velocity01: bEv.velocity * sectionDyn,
            tracker,
          });
        }
      }

      // 3. Open Fingerstyle Guitar Arpeggios / Gentle Harmonium Swell (spacious breathing, never mechanical strumming)
      const cDeg = activeAvartan.chordRootDeg;
      if (kind === 'ensemble-guitar-flute' || kind === 'ensemble-sitar-tabla') {
        const fingerpickSlots: Record<number, { offset: number; oct: number; vel: number }> = isBreathBar
          ? { 0: { offset: 0, oct: 0, vel: 0.44 }, 6: { offset: 3, oct: 1, vel: 0.34 } }
          : {
              0: { offset: 0, oct: 0, vel: 0.48 },
              4: { offset: 2, oct: 1, vel: 0.38 },
              10: { offset: 3, oct: 1, vel: 0.36 },
            };
        const gHit = fingerpickSlots[stepInBar];
        if (gHit) {
          const gVel = (kind === 'ensemble-sitar-tabla' ? gHit.vel * 0.65 : gHit.vel) * sectionDyn;
          triggerRealAcousticGuitar(ctx, bgAccompBus, {
            freqHz: degreeToJustHz(sa, grammar.justRatios, cDeg + gHit.offset, gHit.oct),
            startTime: tBase + (rand() - 0.5) * 0.012,
            durationSec: stepSec * 5.2,
            velocity01: gVel,
            pan: stepInBar === 0 ? -0.18 : stepInBar === 10 ? 0.22 : 0.04,
            brightAttack: false,
            seed: globalStep * 41,
            tracker,
          });
        }
      }

      if (kind !== 'ensemble-guitar-flute' && barIndex % 2 === 0 && stepInBar === 0) {
        // Gentle Harmonium bellows breath only every 2nd bar on Sam (lingers smoothly and exits cleanly)
        const pulseVel = 0.26 * sectionDyn;
        triggerRealHarmoniumReed(ctx, bgAccompBus, {
          freqHz: degreeToJustHz(sa, grammar.justRatios, cDeg, 0),
          startTime: tBase,
          durationSec: stepSec * 7.2,
          velocity01: pulseVel,
          pan: -0.22,
          tracker,
        });
        triggerRealHarmoniumReed(ctx, bgAccompBus, {
          freqHz: degreeToJustHz(sa, grammar.justRatios, cDeg + 3, 0),
          startTime: tBase + 0.025,
          durationSec: stepSec * 6.8,
          velocity01: pulseVel * 0.8,
          pan: 0.22,
          tracker,
        });
        triggerHandpanModalVoice(ctx, bgAccompBus, {
          freqHz: degreeToJustHz(sa, grammar.justRatios, cDeg + 2, 1),
          cavityRootHz: sa * 0.5,
          startTime: tBase + 0.04,
          durationSec: stepSec * 6.0,
          velocity01: 0.34,
          pan: 0.14,
          tracker,
        });
      }

      // 4. Expressive Breath-Spaced Lead Bandish / Gat Melody (leaves airy silence in second half of breath bars)
      for (const mEv of activeAvartan.melody) {
        if (mEv.stepOffset === stepInBar && (!isBreathBar || stepInBar <= 4)) {
          const targetHz = degreeToJustHz(sa, grammar.justRatios, mEv.degree, mEv.octaveOffset);
          const durSec = Math.max(0.45, mEv.durationSteps * stepSec);
          const mVel = Math.max(0.24, Math.min(0.84, 0.58 * mEv.velocityMul * sectionDyn));
          const tNote = tBase + (mEv.isGraceTurn ? -0.022 : 0) + (rand() - 0.5) * 0.012;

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

  const allStatic: AudioNode[] = [
    deckGain,
    masterLpf,
    bedBus,
    bassBus,
    bgAccompBus,
    rhythmBus,
    rhythmWarmth,
    leadBus,
    ...extraSpaceNodes,
  ];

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
