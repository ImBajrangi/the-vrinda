/**
 * Vrindopnishad Real Acoustic Ensemble & BG Music Engine (Lazy-Loaded)
 *
 * Orchestrates 4 synchronized acoustic layers grounded in measured Indian/world instruments:
 *   1. Tanpura / Swara Drone Foundation (continuous Just-Intonation Sa + Pa/Ma anchor)
 *   2. BG Harmonic Accompaniment Bed (Harmonium chord sustains OR fingerpicked Acoustic Guitar arpeggio)
 *   3. Authentic Percussion Theka (Tabla Kaherva/Dadra OR Dholak Bhajani with Bayan bends & Khali lifts)
 *   4. Expressive Lead Voice (Sitar / Shehnai / Harmonium / Bansuri / Guitar) with A–A'–B–A phrasing & Meend
 *
 * Zero bytes in main entry; mounts lazily via musicEngine when an ensemble or kirtan track starts.
 */

import type { MusicSynthesisPreset } from '../types/music';
import type { ProceduralDeckHandle } from './musicEngine';
import { startAdaptiveLookaheadScheduler, VoiceLifecycleTracker } from './lookaheadScheduler';
import { createHarmonicPadAndDroneBed, triggerLegatoVoice, type VoiceTracker } from './focusInstruments';
import {
  SHRUTI_SCALE_GRAMMARS,
  degreeToJustHz,
  generateStructuredBarPhrase,
  type ConsonantScaleId,
  type PhraseNoteEvent,
} from './musicalGrammar';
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

interface EnsembleThekaStep {
  bol: TablaStrokeKind | DholakStrokeKind;
  vel: number;
  microSec: number;
}

const TABLA_KAHERVA_THEKA: readonly EnsembleThekaStep[] = [
  { bol: 'dha', vel: 0.78, microSec: 0 },
  { bol: 'ge', vel: 0.44, microSec: 0.008 },
  { bol: 'na', vel: 0.56, microSec: -0.003 },
  { bol: 'tir', vel: 0.34, microSec: 0.009 },
  { bol: 'na', vel: 0.62, microSec: 0.003 }, // Khali lift (no bayan)
  { bol: 'ka', vel: 0.36, microSec: 0.008 },
  { bol: 'dhin', vel: 0.68, microSec: -0.002 },
  { bol: 'na', vel: 0.52, microSec: 0.006 },
];

const TABLA_DADRA_THEKA: readonly EnsembleThekaStep[] = [
  { bol: 'dha', vel: 0.76, microSec: 0 },
  { bol: 'dhin', vel: 0.52, microSec: 0.007 },
  { bol: 'na', vel: 0.48, microSec: 0.003 },
  { bol: 'tin', vel: 0.58, microSec: 0.002 }, // Khali lift
  { bol: 'tun', vel: 0.44, microSec: 0.008 },
  { bol: 'na', vel: 0.46, microSec: -0.002 },
];

const DHOLAK_BHAJANI_THEKA: readonly EnsembleThekaStep[] = [
  { bol: 'dha', vel: 0.80, microSec: 0 },
  { bol: 'ge', vel: 0.48, microSec: 0.006 },
  { bol: 'na', vel: 0.50, microSec: -0.002 },
  { bol: 'thap', vel: 0.64, microSec: 0.005 },
  { bol: 'dhin', vel: 0.66, microSec: 0.002 },
  { bol: 'na', vel: 0.46, microSec: 0.008 },
  { bol: 'dha', vel: 0.70, microSec: -0.002 },
  { bol: 'ta', vel: 0.48, microSec: 0.005 },
];

export function mountRealEnsembleDeck(
  ctx: AudioContext,
  outputNode: AudioNode,
  preset: MusicSynthesisPreset,
  tuningHz: 432 | 440,
  tempoBpm = 76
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
  masterLpf.frequency.setValueAtTime(Math.max(2600, Math.min(5400, preset.warmthCutoffHz * 3.8)), now);
  masterLpf.Q.setValueAtTime(0.65, now);

  // Separate calibrated stem gains so percussion + BG chords never mask lead or vocal narration
  const bedBus = ctx.createGain();
  bedBus.gain.setValueAtTime(0.55, now);

  const bgAccompBus = ctx.createGain();
  bgAccompBus.gain.setValueAtTime(0.52, now);

  const rhythmBus = ctx.createGain();
  rhythmBus.gain.setValueAtTime(0.56, now);

  const leadBus = ctx.createGain();
  leadBus.gain.setValueAtTime(0.78, now);

  bedBus.connect(masterLpf);
  bgAccompBus.connect(masterLpf);
  rhythmBus.connect(masterLpf);
  leadBus.connect(masterLpf);
  masterLpf.connect(deckGain);
  deckGain.connect(outputNode);

  // 1. Tanpura + Warm Acoustic Swara Drone Foundation (BG)
  const initialChordHz = [
    degreeToJustHz(sa, grammar.justRatios, 0, 0),
    degreeToJustHz(sa, grammar.justRatios, grammar.vadiDeg, 0),
    degreeToJustHz(sa, grammar.justRatios, 3, 0),
    degreeToJustHz(sa, grammar.justRatios, 0, 1),
  ];
  const bedHandle = createHarmonicPadAndDroneBed(ctx, bedBus, null, {
    tonicHz: sa,
    initialChordHz,
    cutoffHz: Math.min(1150, preset.warmthCutoffHz + 240),
    padAttackSec: 2.2,
    droneRatio: preset.droneRatio || grammar.droneFifthRatio,
  });

  const lifecycle = new VoiceLifecycleTracker('realEnsemble');
  const tracker: VoiceTracker = {
    register: (entry) => lifecycle.register(entry),
  };

  const kind = preset.kind;
  const isDholak = kind === 'ensemble-harmonium-dholak' || kind === 'kirtan-pulse';
  const isDadra = kind === 'ensemble-shehnai-tabla';
  const theka = isDholak ? DHOLAK_BHAJANI_THEKA : isDadra ? TABLA_DADRA_THEKA : TABLA_KAHERVA_THEKA;

  const effBpm = Math.max(54, Math.min(118, tempoBpm));
  const beatSec = 60 / effBpm;
  // Sub-beat step = half-beat (eighths) for crisp flowing theka + guitar arpeggio groove
  const subStepSec = beatSec * 0.5;
  const avartanSec = subStepSec * theka.length;

  let disposed = false;
  let stepIdx = 0;
  let barIdx = 0;
  let chordStep = 0;
  let prevLeadHz = degreeToJustHz(sa, grammar.justRatios, 0, 1);

  let nextStepTime = now + 0.35;
  let nextBarTime = now + 0.35;
  let barPhrase: PhraseNoteEvent[] = generateStructuredBarPhrase(0, grammar, rand, 0.72);
  let phraseCursor = 0;
  let currentBarStart = nextBarTime;

  const CHORD_ROOT_DEGS = [0, grammar.vadiDeg, Math.max(0, grammar.justRatios.length - 2), 0];
  const TARAF_NOTES = [0, 2, 3].map((d) => degreeToJustHz(sa, grammar.justRatios, d, 1));

  const runScheduler = (horizon: number) => {
    if (disposed || ctx.state !== 'running') return;
    const nowSec = ctx.currentTime;

    if (nextStepTime < nowSec - 0.8) nextStepTime = nowSec + 0.08;
    if (nextBarTime < nowSec - 0.8) nextBarTime = nowSec + 0.08;

    // A. Rhythm Theka + BG Chordal Accompaniment (Guitar fingerpick OR Harmonium swell)
    while (nextStepTime < horizon) {
      const idxInTheka = stepIdx % theka.length;
      const stepSpec = theka[idxInTheka];
      const tHit = Math.max(ctx.currentTime + 0.01, nextStepTime + stepSpec.microSec);

      // 1. Real Tabla or Dholak stroke
      if (isDholak) {
        triggerRealDholakStroke(ctx, rhythmBus, {
          startTime: tHit,
          velocity01: stepSpec.vel,
          bol: stepSpec.bol as DholakStrokeKind,
          seed: stepIdx * 17 + 3,
          tracker,
        });
      } else {
        triggerRealTablaStroke(ctx, rhythmBus, {
          startTime: tHit,
          velocity01: stepSpec.vel,
          bol: stepSpec.bol as TablaStrokeKind,
          dayanSaHz: sa * 2,
          seed: stepIdx * 23 + 7,
          tracker,
        });
      }

      // 2. BG Harmonic Accompaniment:
      const rootDeg = CHORD_ROOT_DEGS[chordStep % CHORD_ROOT_DEGS.length] ?? 0;
      if (kind === 'ensemble-guitar-flute') {
        // Rich fingerpicked Acoustic Guitar broken chord every subdivision!
        const arpOffsets = [0, 2, 3, 2, 1, 3, 2, 4];
        const arpDeg = rootDeg + (arpOffsets[idxInTheka % arpOffsets.length] ?? 0);
        const oct = idxInTheka === 0 || idxInTheka === 4 ? 0 : 1;
        triggerRealAcousticGuitar(ctx, bgAccompBus, {
          freqHz: degreeToJustHz(sa, grammar.justRatios, arpDeg, oct),
          startTime: tHit,
          durationSec: Math.max(1.4, beatSec * 2.2),
          velocity01: idxInTheka === 0 ? 0.62 : 0.42 + (idxInTheka % 2 === 0 ? 0.08 : 0),
          pan: -0.22 + (idxInTheka % 3) * 0.14,
          brightAttack: idxInTheka === 0 || idxInTheka === 4,
          seed: stepIdx * 41,
          tracker,
        });
      } else if (idxInTheka === 0) {
        // Warm Harmonium chord dyad sustained smoothly across the Avartan behind the lead
        const rootHz = degreeToJustHz(sa, grammar.justRatios, rootDeg, 0);
        const fifthHz = degreeToJustHz(sa, grammar.justRatios, rootDeg + 3, 0);
        triggerRealHarmoniumReed(ctx, bgAccompBus, {
          freqHz: rootHz,
          startTime: tHit,
          durationSec: Math.max(1.8, avartanSec * 0.92),
          velocity01: 0.34,
          pan: -0.20,
          tracker,
        });
        triggerRealHarmoniumReed(ctx, bgAccompBus, {
          freqHz: fifthHz,
          startTime: tHit + 0.02,
          durationSec: Math.max(1.6, avartanSec * 0.85),
          velocity01: 0.28,
          pan: 0.22,
          tracker,
        });
      }

      // Sync drone pad progression every 2 Avartans right on Sam (idxInTheka === 0)
      if (idxInTheka === 0 && stepIdx > 0 && Math.floor(stepIdx / theka.length) % 2 === 0) {
        chordStep += 1;
        const cDeg = CHORD_ROOT_DEGS[chordStep % CHORD_ROOT_DEGS.length] ?? 0;
        bedHandle.glideToChord(
          [
            degreeToJustHz(sa, grammar.justRatios, cDeg, 0),
            degreeToJustHz(sa, grammar.justRatios, cDeg + 2, 0),
            degreeToJustHz(sa, grammar.justRatios, cDeg + 3, 0),
            degreeToJustHz(sa, grammar.justRatios, cDeg, 1),
          ],
          Math.min(3.5, avartanSec * 0.65)
        );
      }

      stepIdx += 1;
      nextStepTime += subStepSec;
    }

    // B. Expressive Lead Melody Voice (A - A' - B - A_resolve phrases over 4 slots per Avartan)
    const slotSec = avartanSec / 4;
    while (nextBarTime < horizon) {
      if (phraseCursor >= 4) {
        phraseCursor = 0;
        barIdx += 1;
        barPhrase = generateStructuredBarPhrase(barIdx, grammar, rand, 0.74);
        currentBarStart = nextBarTime;
      }
      const ev = barPhrase.find((e) => e.slotIndex === phraseCursor);
      if (ev) {
        const targetHz = degreeToJustHz(sa, grammar.justRatios, ev.degree, ev.octaveOffset);
        const tLead = Math.max(ctx.currentTime + 0.015, currentBarStart + phraseCursor * slotSec + (rand() * 2 - 1) * 0.014);
        const durLead = Math.max(1.2, ev.durationBeats * beatSec * 0.9);
        const velLead = Math.max(0.28, Math.min(0.82, 0.58 * ev.velocityMul));
        const commonOpts = {
          freqHz: targetHz,
          prevFreqHz: ev.useMeend ? prevLeadHz : undefined,
          glideSec: ev.useMeend ? 0.11 : undefined,
          startTime: tLead,
          durationSec: durLead,
          velocity01: velLead,
          pan: (rand() * 2 - 1) * 0.16,
          sympatheticScaleHz: TARAF_NOTES,
          tracker,
        };

        if (kind === 'ensemble-sitar-tabla') {
          triggerRealSitarPluck(ctx, leadBus, commonOpts);
        } else if (kind === 'ensemble-shehnai-tabla') {
          triggerRealShehnaiReed(ctx, leadBus, commonOpts);
        } else if (kind === 'ensemble-harmonium-dholak' || kind === 'kirtan-pulse') {
          triggerRealHarmoniumReed(ctx, leadBus, commonOpts);
        } else {
          // Guitar + Flute/Bansuri warm lead
          triggerLegatoVoice(ctx, leadBus, { ...commonOpts, timbre: 'flute-ney' });
        }
        prevLeadHz = targetHz;
      }
      phraseCursor += 1;
      nextBarTime += slotSec;
    }
  };

  const scheduler = startAdaptiveLookaheadScheduler(ctx, (horizonSec) => {
    runScheduler(horizonSec);
  });

  const allStatic: AudioNode[] = [deckGain, masterLpf, bedBus, bgAccompBus, rhythmBus, leadBus];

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
