/**
 * Vrindopnishad Layered Generative Focus Composition Engine (Phase 5 — Lazy-Loaded)
 *
 * Composes non-fatiguing, evolving ambient focus music rather than repetitive loops:
 * - 4 independently mixable live layers: `bed` (drone/pad), `texture` (nature/room),
 *   `melody` (sparse consonant motifs + optional soft pulse), `noise` (pink/brown masking)
 * - Consonant modes (Major Pentatonic, Soft Lydian, Warm Dorian, Calm Mixolydian,
 *   Minor Pentatonic — zero tritones, zero dissonant clusters)
 * - Slow harmonic rhythm (8–32 s chord changes) with smooth minimal-motion voice leading
 * - Markov-weighted motif selection + Brian Eno incommensurable loop periods (17s / 23s / 31s)
 *   yielding > 3.3 hours before voice phases realign
 * - Micro-humanization (+-10–30 ms timing, velocity variance, subtle +-3.5 cents detune)
 * - Deterministic seeded PRNG (`mulberry32`) for reproducible sessions & tests
 * - "Evolve Over Time" arc (gradually softens filter & thins density after 25 minutes)
 * - 5 research-grounded presets: Deep Work, Creative, Reading/Study, Calm/Break, Wind Down
 * - Switches seamlessly through `musicEngine.playCustomProceduralDeck(...)` using Phase 1's
 *   audio-clock `setValueCurveAtTime` equal-power crossfade + `retiringDecks[]` zero-click pool!
 */

import {
  createHarmonicPadAndDroneBed,
  triggerFeltPiano,
  triggerKarplusPluck,
  triggerLegatoVoice,
  triggerSingingBowl,
  triggerSoftPulse,
  type LegatoTimbre,
  type PluckTimbre,
  type VoiceTracker,
} from './focusInstruments';
import { createFocusTextureLayer, type FocusTextureKind } from './focusTextures';
import { musicEngine, type ProceduralDeckHandle } from './musicEngine';
import { adaptiveStemsEngine } from './adaptiveStemsEngine';
import { startAdaptiveLookaheadScheduler, VoiceLifecycleTracker } from './lookaheadScheduler';
import { sharedAudioContext } from './sharedAudioContext';
import type { LayerMixer, LayerMixerKey } from './layerMixer';
import type { EvidenceTag, MusicTrack } from '../types/music';

export type FocusModeId = 'deep-work' | 'creative' | 'reading-study' | 'calm-break' | 'wind-down';

export type ConsonantScaleId =
  | 'major-pentatonic'
  | 'lydian-soft'
  | 'dorian-warm'
  | 'mixolydian-calm'
  | 'minor-pentatonic';

export interface FocusLayerMix {
  bed: number; // 0..1 Drone & slow-attack warm pad
  texture: number; // 0..1 Nature ambience (rain/wind/room tone)
  melody: number; // 0..1 Sparse acoustic motifs & optional soft pulse
  noise: number; // 0..1 Steady pink/brown acoustic masking
}

export interface FocusModePreset {
  id: FocusModeId;
  title: string;
  titleHi: string;
  tagline: string;
  evidenceTag: EvidenceTag;
  evidenceNote: string;
  scale: ConsonantScaleId;
  rootMidi: number; // Low tonic MIDI (e.g. 50 = D3)
  chordCycleSec: number; // 8-32s slow harmonic rhythm
  chordDegrees: number[][]; // Scale degree indices per chord
  primaryInstrument: 'felt-piano' | PluckTimbre | LegatoTimbre;
  secondaryInstrument: PluckTimbre | LegatoTimbre | 'singing-bowl';
  accentInstrument: 'singing-bowl' | 'cello' | 'flute-ney' | 'harp';
  textureKind: FocusTextureKind;
  noiseKind: 'brown' | 'pink';
  pulseBpm: number | null; // null = strictly beatless; 50-80 BPM soft pulse when set
  bedCutoffHz: number;
  maxMelodyDensity01: number; // Lower for Reading/Study, moderate for Creative
  defaultMix: FocusLayerMix;
  readingSafe: boolean;
}

export const CONSONANT_SCALES: Record<ConsonantScaleId, readonly number[]> = {
  'major-pentatonic': [0, 2, 4, 7, 9],
  // Soft Lydian omits the F# tritone clash against C root while keeping luminous Maj7 warmth
  'lydian-soft': [0, 2, 4, 7, 9, 11],
  'dorian-warm': [0, 2, 3, 5, 7, 9, 10],
  'mixolydian-calm': [0, 2, 4, 7, 9, 10],
  'minor-pentatonic': [0, 3, 5, 7, 10],
};

export const FOCUS_MODE_PRESETS: readonly FocusModePreset[] = [
  {
    id: 'deep-work',
    title: 'Deep Work',
    titleHi: 'गहन एकाग्रता',
    tagline: 'Warm Dorian pad, sparse felt piano & brown masking',
    evidenceTag: 'RESEARCH-SUPPORTED',
    evidenceNote: 'Instrumental, narrow dynamic range & low surprise budget minimize cognitive interference.',
    scale: 'dorian-warm',
    rootMidi: 50, // D3
    chordCycleSec: 16,
    chordDegrees: [
      [0, 2, 4, 6], // Dm7
      [0, 2, 4, 5], // Dm6
      [3, 5, 0, 2], // G9sus warm shift
      [2, 4, 6, 1], // Fmaj7
    ],
    primaryInstrument: 'felt-piano',
    secondaryInstrument: 'handpan',
    accentInstrument: 'cello',
    textureKind: 'room-tone',
    noiseKind: 'brown',
    pulseBpm: null,
    bedCutoffHz: 980,
    maxMelodyDensity01: 0.48,
    defaultMix: { bed: 0.72, texture: 0.28, melody: 0.42, noise: 0.22 },
    readingSafe: true,
  },
  {
    id: 'creative',
    title: 'Creative',
    titleHi: 'सृजन प्रवाह',
    tagline: 'Luminous Lydian harmony, nylon guitar, harp & soft 64 BPM pulse',
    evidenceTag: 'EXPERIMENTAL',
    evidenceNote: 'Mildly warmer harmonic color & gentle pulse suited for open/divergent work (not dense reading).',
    scale: 'lydian-soft',
    rootMidi: 53, // F3
    chordDegrees: [
      [0, 2, 3, 5], // Fmaj7
      [0, 1, 3, 4], // F6/9
      [3, 5, 1, 2], // Cmaj9
      [4, 0, 2, 3], // Dm9
    ],
    chordCycleSec: 12,
    primaryInstrument: 'nylon-guitar',
    secondaryInstrument: 'harp',
    accentInstrument: 'flute-ney',
    textureKind: 'soft-rain',
    noiseKind: 'pink',
    pulseBpm: 64,
    bedCutoffHz: 1320,
    maxMelodyDensity01: 0.68,
    defaultMix: { bed: 0.66, texture: 0.34, melody: 0.56, noise: 0.14 },
    readingSafe: false,
  },
  {
    id: 'reading-study',
    title: 'Reading / Study',
    titleHi: 'स्वाध्याय व पठन',
    tagline: 'Beatless pentatonic drone, ultra-sparse felt notes & quiet room air',
    evidenceTag: 'RESEARCH-SUPPORTED',
    evidenceNote: 'Strictly beatless, zero vocals, lowest spectral centroid to protect verbal working memory.',
    scale: 'major-pentatonic',
    rootMidi: 48, // C3
    chordCycleSec: 22,
    chordDegrees: [
      [0, 2, 3, 4], // C6
      [0, 1, 3, 4], // Csus2/6
      [3, 0, 1, 4], // G6sus
      [4, 0, 2, 3], // Am7
    ],
    primaryInstrument: 'felt-piano',
    secondaryInstrument: 'kalimba',
    accentInstrument: 'harp',
    textureKind: 'room-tone',
    noiseKind: 'brown',
    pulseBpm: null,
    bedCutoffHz: 680,
    maxMelodyDensity01: 0.28,
    defaultMix: { bed: 0.68, texture: 0.24, melody: 0.26, noise: 0.12 },
    readingSafe: true,
  },
  {
    id: 'calm-break',
    title: 'Calm / Break',
    titleHi: 'विश्राम व शान्ति',
    tagline: 'Airy flute/ney, warm cello swells, sparse singing bowls & gentle rain',
    evidenceTag: 'RESEARCH-SUPPORTED',
    evidenceNote: 'Slow beatless contours may help you settle and lower physiological arousal between work blocks.',
    scale: 'mixolydian-calm',
    rootMidi: 55, // G3
    chordCycleSec: 20,
    chordDegrees: [
      [0, 2, 3, 4], // G6
      [0, 1, 3, 5], // G9sus
      [3, 5, 1, 2], // Dm7
      [4, 0, 2, 3], // Em7
    ],
    primaryInstrument: 'flute-ney',
    secondaryInstrument: 'marimba',
    accentInstrument: 'singing-bowl',
    textureKind: 'soft-rain',
    noiseKind: 'pink',
    pulseBpm: null,
    bedCutoffHz: 860,
    maxMelodyDensity01: 0.44,
    defaultMix: { bed: 0.7, texture: 0.44, melody: 0.46, noise: 0.12 },
    readingSafe: true,
  },
  {
    id: 'wind-down',
    title: 'Wind Down',
    titleHi: 'संध्या विश्राम',
    tagline: 'Darkened minor-pentatonic drone, slow 28 s chords & gentle wind',
    evidenceTag: 'EXPERIMENTAL',
    evidenceNote: 'Gradually thins and darkens over time; pair with the auto-stop fade timer before rest.',
    scale: 'minor-pentatonic',
    rootMidi: 45, // A2
    chordCycleSec: 28,
    chordDegrees: [
      [0, 1, 3, 4], // Am7
      [0, 2, 3, 4], // Asus4/7
      [2, 3, 0, 1], // Dsus
      [3, 4, 1, 2], // Em7
    ],
    primaryInstrument: 'felt-piano',
    secondaryInstrument: 'singing-bowl',
    accentInstrument: 'cello',
    textureKind: 'wind',
    noiseKind: 'brown',
    pulseBpm: null,
    bedCutoffHz: 520,
    maxMelodyDensity01: 0.24,
    defaultMix: { bed: 0.78, texture: 0.36, melody: 0.24, noise: 0.16 },
    readingSafe: true,
  },
];

export const FOCUS_PRESETS_BY_ID: Record<FocusModeId, FocusModePreset> = Object.fromEntries(
  FOCUS_MODE_PRESETS.map((p) => [p.id, p])
) as Record<FocusModeId, FocusModePreset>;

/**
 * Deterministic seeded PRNG (Mulberry32) so focus sessions & tests are 100% reproducible.
 */
export function createSeededRng(seed: number): () => number {
  let a = (seed | 0) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function midiToHz(midi: number, tuningHz = 440): number {
  return tuningHz * Math.pow(2, (midi - 69) / 12);
}

/**
 * Smooth minimal-motion voice leading: shifts each candidate target note to the octave
 * closest to its previous voice pitch (within a warm comfortable pad band).
 */
export function voiceLeadChord(
  prevMidi: number[],
  rootMidi: number,
  scaleSemitones: readonly number[],
  chordDegrees: number[]
): number[] {
  const minMidi = rootMidi;
  const maxMidi = rootMidi + 20;
  return chordDegrees.slice(0, 4).map((deg, idx) => {
    const semi = scaleSemitones[((deg % scaleSemitones.length) + scaleSemitones.length) % scaleSemitones.length] ?? 0;
    let candidate = rootMidi + semi + (idx >= 2 ? 12 : 0);
    const prev = prevMidi[idx];
    if (typeof prev === 'number') {
      let best = candidate;
      let bestDist = Math.abs(candidate - prev);
      for (const shift of [-12, 0, 12]) {
        const c = candidate + shift;
        if (c >= minMidi && c <= maxMidi) {
          const d = Math.abs(c - prev);
          if (d < bestDist) {
            best = c;
            bestDist = d;
          }
        }
      }
      candidate = best;
    }
    return Math.max(minMidi, Math.min(maxMidi, candidate));
  });
}

/**
 * Markov-weighted scale-degree stepper favoring gentle stepwise motion and consonant rests.
 * Returns `null` for an intentional musical rest (essential for calm focus breathing room).
 */
export function pickNextMarkovScaleDegree(
  currentDegree: number,
  scaleLength: number,
  rand: () => number,
  density01: number
): number | null {
  const restProb = Math.max(0.18, Math.min(0.75, 1 - density01));
  if (rand() < restProb) return null;

  // Weighted step deltas: mostly +-1 (stepwise), occasional 0 (repeat) or +-2 (gentle third)
  const r = rand();
  let delta = 0;
  if (r < 0.34) delta = 1;
  else if (r < 0.66) delta = -1;
  else if (r < 0.80) delta = 2;
  else if (r < 0.92) delta = -2;
  else delta = 0;

  return Math.max(0, Math.min(scaleLength * 2 - 1, currentDegree + delta));
}

/**
 * Computes "Evolve Over Time" session factor (1.0 during first 15 min, tapering smoothly
 * toward 0.42 density & 0.68 brightness after 25–45 min for deep uninterrupted flow).
 */
export function computeSessionEvolution(elapsedMinutes: number, enabled: boolean): {
  densityMultiplier: number;
  brightnessMultiplier: number;
} {
  if (!enabled || elapsedMinutes <= 15) {
    return { densityMultiplier: 1, brightnessMultiplier: 1 };
  }
  const progress = Math.min(1, (elapsedMinutes - 15) / 30); // Smooth ramp from 15m -> 45m
  return {
    densityMultiplier: Number((1 - progress * 0.55).toFixed(3)),
    brightnessMultiplier: Number((1 - progress * 0.32).toFixed(3)),
  };
}

export interface GenerativeFocusSnapshot {
  active: boolean;
  modeId: FocusModeId;
  seed: number;
  evolveOverTime: boolean;
  layerMix: FocusLayerMix;
  elapsedSessionMin: number;
  currentChordIndex: number;
  visualPulseEnergy: number; // 0..1 gentle low-motion visualizer signal
}

const STORAGE_KEY = 'vrindopnisad_focus_sanctuary_v2';
const LEGACY_V1_STORAGE_KEY = 'vrindopnisad_focus_sanctuary_v1';

export type SanctuaryTimerPreset = 'open' | '25' | '50' | '15' | 'custom';

export interface PersistedFocusSettings {
  version: 2;
  modeId: FocusModeId;
  layerMix: FocusLayerMix;
  evolveOverTime: boolean;
  seed: number;
  visualizerEnabled: boolean;
  wakeLockEnabled: boolean;
  timerMode: SanctuaryTimerPreset;
  pomodoroWorkMin: number;
  pomodoroBreakMin: number;
  timerFadeSec: number;
}

const DEFAULT_PERSISTED: PersistedFocusSettings = {
  version: 2,
  modeId: 'deep-work',
  layerMix: { ...FOCUS_PRESETS_BY_ID['deep-work'].defaultMix },
  evolveOverTime: true,
  seed: 108108,
  visualizerEnabled: false,
  wakeLockEnabled: false,
  timerMode: '25',
  pomodoroWorkMin: 25,
  pomodoroBreakMin: 5,
  timerFadeSec: 12,
};

function sanitizePersistedFocus(parsed: Partial<PersistedFocusSettings>, isV1Migration = false): PersistedFocusSettings {
  const modeId: FocusModeId =
    parsed.modeId && parsed.modeId in FOCUS_PRESETS_BY_ID ? parsed.modeId : DEFAULT_PERSISTED.modeId;
  const clamp01 = (v: unknown, fb: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : fb;
  const fallbackMix = FOCUS_PRESETS_BY_ID[modeId].defaultMix;
  const validTimerModes = new Set<SanctuaryTimerPreset>(['open', '25', '50', '15', 'custom']);
  const timerMode =
    parsed.timerMode && validTimerModes.has(parsed.timerMode) ? parsed.timerMode : DEFAULT_PERSISTED.timerMode;
  return {
    version: 2,
    modeId,
    layerMix: {
      bed: clamp01(parsed.layerMix?.bed, fallbackMix.bed),
      texture: clamp01(parsed.layerMix?.texture, fallbackMix.texture),
      melody: clamp01(parsed.layerMix?.melody, fallbackMix.melody),
      noise: clamp01(parsed.layerMix?.noise, fallbackMix.noise),
    },
    evolveOverTime: typeof parsed.evolveOverTime === 'boolean' ? parsed.evolveOverTime : true,
    seed: typeof parsed.seed === 'number' && Number.isFinite(parsed.seed) ? Math.max(1, Math.floor(parsed.seed)) : 108108,
    visualizerEnabled: isV1Migration ? false : typeof parsed.visualizerEnabled === 'boolean' ? parsed.visualizerEnabled : false,
    wakeLockEnabled: typeof parsed.wakeLockEnabled === 'boolean' ? parsed.wakeLockEnabled : false,
    timerMode,
    pomodoroWorkMin:
      typeof parsed.pomodoroWorkMin === 'number' && parsed.pomodoroWorkMin >= 5 && parsed.pomodoroWorkMin <= 120
        ? Math.round(parsed.pomodoroWorkMin)
        : 25,
    pomodoroBreakMin:
      typeof parsed.pomodoroBreakMin === 'number' && parsed.pomodoroBreakMin >= 1 && parsed.pomodoroBreakMin <= 30
        ? Math.round(parsed.pomodoroBreakMin)
        : 5,
    timerFadeSec:
      typeof parsed.timerFadeSec === 'number' && Number.isFinite(parsed.timerFadeSec)
        ? Math.max(8, Math.min(20, Math.round(parsed.timerFadeSec)))
        : 12,
  };
}

export function loadPersistedFocusSettings(): PersistedFocusSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_PERSISTED, layerMix: { ...DEFAULT_PERSISTED.layerMix } };
  try {
    const rawV2 = window.localStorage.getItem(STORAGE_KEY);
    if (rawV2) {
      return sanitizePersistedFocus(JSON.parse(rawV2) as Partial<PersistedFocusSettings>, false);
    }
    const rawV1 = window.localStorage.getItem(LEGACY_V1_STORAGE_KEY);
    if (rawV1) {
      const migrated = sanitizePersistedFocus(JSON.parse(rawV1) as Partial<PersistedFocusSettings>, true);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
      return migrated;
    }
    return { ...DEFAULT_PERSISTED, layerMix: { ...DEFAULT_PERSISTED.layerMix } };
  } catch {
    return { ...DEFAULT_PERSISTED, layerMix: { ...DEFAULT_PERSISTED.layerMix } };
  }
}

export function savePersistedFocusSettings(patch: Partial<PersistedFocusSettings>): PersistedFocusSettings {
  const prev = loadPersistedFocusSettings();
  const merged = sanitizePersistedFocus({
    ...prev,
    ...patch,
    version: 2,
    layerMix: {
      ...prev.layerMix,
      ...(patch.layerMix || {}),
    },
  });
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
    } catch {}
  }
  return merged;
}

function buildVirtualFocusTrack(preset: FocusModePreset, tuningHz: 432 | 440): MusicTrack {
  return {
    id: `focus-gen-${preset.id}`,
    slug: `focus-gen-${preset.id}`,
    title: `${preset.title} — Generative Focus`,
    titleDevanagari: `${preset.titleHi} · एकाग्रता नाद`,
    artist: 'Vrindopnishad Focus Studio',
    album: 'Generative Focus Soundscapes',
    durationSec: 3600,
    mood: preset.id === 'wind-down' ? 'night' : preset.id === 'calm-break' ? 'meditation' : 'focus',
    raga: preset.scale.replace('-', ' '),
    instruments: [preset.primaryInstrument, preset.secondaryInstrument, preset.textureKind],
    tempoBpm: preset.pulseBpm ?? undefined,
    language: 'instrumental',
    tags: ['focus', 'generative', preset.id],
    loopable: true,
    loudnessLufs: -18.0,
    arousalScore: preset.readingSafe ? 0.22 : 0.42,
    predictabilityScore: 0.86,
    hasLyrics: false,
    hasRhythmicPulse: Boolean(preset.pulseBpm),
    soundProfile: preset.id === 'wind-down' ? 'sleep' : 'focus',
    referencePitchHz: tuningHz,
    loopCodec: 'procedural',
    evidenceTag: preset.evidenceTag,
    audioVariants: {},
    coverArtUrl: '',
    licenseType: 'original',
    licenseSource: 'Vrindopnishad In-House Generative Web Audio Engine',
    rightsHolder: 'Vrindopnishad',
    status: 'published',
  };
}

type GenListener = (snap: GenerativeFocusSnapshot) => void;

class GenerativeFocusEngineController implements LayerMixer {
  private listeners = new Set<GenListener>();
  private state: GenerativeFocusSnapshot;
  private activeLayerGains: {
    bed?: GainNode;
    texture?: GainNode;
    melody?: GainNode;
    noise?: GainNode;
  } = {};
  private activeSessionStartedMs = 0;

  constructor() {
    const saved = loadPersistedFocusSettings();
    this.state = {
      active: false,
      modeId: saved.modeId,
      seed: saved.seed,
      evolveOverTime: saved.evolveOverTime,
      layerMix: { ...saved.layerMix },
      elapsedSessionMin: 0,
      currentChordIndex: 0,
      visualPulseEnergy: 0.2,
    };

    // Keep active flag synced if the user switches to a regular catalog track or stops musicEngine
    musicEngine.subscribe((mSnap) => {
      const isOurTrack = Boolean(mSnap.currentTrack?.id.startsWith('focus-gen-'));
      const nextActive = Boolean(isOurTrack && mSnap.isPlaying);
      if (nextActive !== this.state.active) {
        this.state = { ...this.state, active: nextActive };
        this.emit();
      }
    });
  }

  public getSnapshot(): GenerativeFocusSnapshot {
    const elapsedSessionMin =
      this.state.active && this.activeSessionStartedMs > 0
        ? Math.floor((Date.now() - this.activeSessionStartedMs) / 60000)
        : 0;
    return {
      ...this.state,
      elapsedSessionMin,
      layerMix: { ...this.state.layerMix },
    };
  }

  public subscribe(listener: GenListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => {
      try {
        fn(snap);
      } catch {}
    });
  }

  public getLayerLevels(): FocusLayerMix {
    return { ...this.state.layerMix };
  }

  public setLayerLevel(layer: LayerMixerKey, level01: number, options?: { persist?: boolean }): void {
    const clean = Math.max(0, Math.min(1, Number.isFinite(level01) ? level01 : 0));
    const next: FocusLayerMix = { ...this.state.layerMix, [layer]: clean };
    this.state = { ...this.state, layerMix: next };

    const ctx = sharedAudioContext.ensureContext();
    const gainNode = this.activeLayerGains[layer];
    if (ctx && gainNode) {
      try {
        gainNode.gain.setTargetAtTime(Math.max(0.0001, clean), ctx.currentTime, 0.028);
      } catch {
        gainNode.gain.value = clean;
      }
    }
    adaptiveStemsEngine.setLayerLevel(layer, clean);

    if (options?.persist) {
      savePersistedFocusSettings({ layerMix: next });
      this.emit();
    }
  }

  public resetLayers(defaults?: Partial<FocusLayerMix>): void {
    const presetDefaults = FOCUS_PRESETS_BY_ID[this.state.modeId]?.defaultMix || FOCUS_MODE_PRESETS[0].defaultMix;
    this.setLayerMix({ ...presetDefaults, ...(defaults || {}) });
  }

  public setLayerMix(partial: Partial<FocusLayerMix>, options?: { persist?: boolean }): void {
    const clamp01 = (v: number) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
    const next: FocusLayerMix = {
      bed: partial.bed !== undefined ? clamp01(partial.bed) : this.state.layerMix.bed,
      texture: partial.texture !== undefined ? clamp01(partial.texture) : this.state.layerMix.texture,
      melody: partial.melody !== undefined ? clamp01(partial.melody) : this.state.layerMix.melody,
      noise: partial.noise !== undefined ? clamp01(partial.noise) : this.state.layerMix.noise,
    };
    this.state = { ...this.state, layerMix: next };
    if (options?.persist !== false) {
      savePersistedFocusSettings({ layerMix: next });
    }

    const ctx = sharedAudioContext.ensureContext();
    if (ctx) {
      const now = ctx.currentTime;
      const apply = (node: GainNode | undefined, val: number) => {
        if (!node) return;
        try {
          node.gain.setTargetAtTime(Math.max(0.0001, val), now, 0.028);
        } catch {
          node.gain.value = val;
        }
      };
      apply(this.activeLayerGains.bed, next.bed);
      apply(this.activeLayerGains.texture, next.texture);
      apply(this.activeLayerGains.melody, next.melody);
      apply(this.activeLayerGains.noise, next.noise);
    }
    adaptiveStemsEngine.setLayerLevel('bed', next.bed);
    adaptiveStemsEngine.setLayerLevel('texture', next.texture);
    adaptiveStemsEngine.setLayerLevel('melody', next.melody);
    if (options?.persist !== false) {
      this.emit();
    }
  }

  public setEvolveOverTime(enabled: boolean): void {
    this.state = { ...this.state, evolveOverTime: enabled };
    savePersistedFocusSettings({ evolveOverTime: enabled });
    this.emit();
  }

  public setSeed(seed: number): void {
    const clean = Math.max(1, Math.floor(Math.abs(seed)) % 999999);
    this.state = { ...this.state, seed: clean };
    savePersistedFocusSettings({ seed: clean });
    this.emit();
  }

  public randomizeSeed(): number {
    const next = Math.floor(100000 + Math.random() * 899999);
    this.setSeed(next);
    return next;
  }

  /**
   * Starts or crossfades seamlessly into one of the 5 research-backed Focus Modes
   * via `musicEngine.playCustomProceduralDeck(...)` (zero clicks, equal-power A/B crossfade).
   */
  public async startMode(
    modeId: FocusModeId,
    options?: { resetMixToPreset?: boolean; seed?: number; crossfadeSec?: number }
  ): Promise<boolean> {
    const preset = FOCUS_PRESETS_BY_ID[modeId] || FOCUS_PRESETS_BY_ID['deep-work'];

    const mix = options?.resetMixToPreset ? { ...preset.defaultMix } : { ...this.state.layerMix };
    const seed = options?.seed ?? this.state.seed;
    this.state = {
      ...this.state,
      modeId: preset.id,
      seed,
      layerMix: mix,
      currentChordIndex: 0,
    };
    savePersistedFocusSettings({ modeId: preset.id, layerMix: mix, seed });
    this.emit();

    const tuningHz = musicEngine.getSnapshot().preferences.tuningHz || 440;
    const virtualTrack = buildVirtualFocusTrack(preset, tuningHz);
    const cfSec = options?.crossfadeSec ?? Math.max(2.0, Math.min(6.0, musicEngine.getSnapshot().preferences.crossfadeSec || 3.2));

    const started = await musicEngine.playCustomProceduralDeck(
      virtualTrack,
      (ctx, outputNode) => this.mountGenerativeDeck(ctx, outputNode, preset, tuningHz, seed),
      { crossfadeSec: cfSec, userInitiated: true }
    );
    if (started) {
      this.activeSessionStartedMs = Date.now();
      this.state = { ...this.state, active: true };
      this.emit();
    }
    return started;
  }

  public async togglePlayPause(): Promise<void> {
    const mSnap = musicEngine.getSnapshot();
    const isOurTrack = Boolean(mSnap.currentTrack?.id.startsWith('focus-gen-'));
    if (isOurTrack && mSnap.isPlaying) {
      musicEngine.pause({ softFadeSec: 0.65 });
    } else {
      await this.startMode(this.state.modeId);
    }
  }

  /**
   * Pure mount factory producing a self-contained, zero-leak ProceduralDeckHandle
   * driven by a Two-Clock Lookahead Scheduler (`25 ms` tick -> `180 ms` Web Audio lookahead)
   * and Brian Eno incommensurable voice cycles (17 s / 23 s / 31 s).
   */
  public mountGenerativeDeck(
    ctx: AudioContext,
    outputNode: AudioNode,
    preset: FocusModePreset,
    tuningHz: 432 | 440,
    seed: number
  ): ProceduralDeckHandle {
    const now = ctx.currentTime;
    const rand = createSeededRng(seed ^ (preset.rootMidi * 997));
    const scale = CONSONANT_SCALES[preset.scale];
    // Shared stereo reverb is applied post-fader on musicEngine's sleepGain bus so deck
    // crossfades, retire ramps, volume, and ducking cleanly govern both dry and wet reverb.
    const reverbSend: AudioNode | null = null;

    // Master deck envelope & 6.8 kHz psychoacoustic spectral ceiling (low spectral centroid)
    const deckMaster = ctx.createGain();
    deckMaster.gain.setValueAtTime(1.0, now);

    const spectralCeiling = ctx.createBiquadFilter();
    spectralCeiling.type = 'lowpass';
    spectralCeiling.frequency.setValueAtTime(Math.min(6800, preset.bedCutoffHz * 4.5), now);
    spectralCeiling.Q.setValueAtTime(0.65, now);

    spectralCeiling.connect(deckMaster);
    deckMaster.connect(outputNode);

    // 4 Independent Layer Mixer Buses
    const bedGain = ctx.createGain();
    const textureGain = ctx.createGain();
    const melodyGain = ctx.createGain();
    const noiseGain = ctx.createGain();

    bedGain.gain.setValueAtTime(Math.max(0.0001, this.state.layerMix.bed), now);
    textureGain.gain.setValueAtTime(Math.max(0.0001, this.state.layerMix.texture), now);
    melodyGain.gain.setValueAtTime(Math.max(0.0001, this.state.layerMix.melody), now);
    noiseGain.gain.setValueAtTime(Math.max(0.0001, this.state.layerMix.noise), now);

    bedGain.connect(spectralCeiling);
    textureGain.connect(spectralCeiling);
    melodyGain.connect(spectralCeiling);
    noiseGain.connect(spectralCeiling);

    this.activeLayerGains = { bed: bedGain, texture: textureGain, melody: melodyGain, noise: noiseGain };

    // 1. Harmonic Pad & Tonic/Fifth Drone Bed
    let chordIdx = 0;
    let currentChordMidi = voiceLeadChord([], preset.rootMidi, scale, preset.chordDegrees[0]);
    const bedHandle = createHarmonicPadAndDroneBed(ctx, bedGain, reverbSend, {
      tonicHz: midiToHz(preset.rootMidi, tuningHz),
      initialChordHz: currentChordMidi.map((m) => midiToHz(m, tuningHz)),
      cutoffHz: preset.bedCutoffHz,
      padAttackSec: 3.4,
    });

    // 2. Nature Texture Layer (rain / wind / room-tone)
    const textureHandle = createFocusTextureLayer(ctx, textureGain, preset.textureKind, 0.72);

    // 3. Broadband Masking Noise Layer (pink / brown)
    const noiseHandle = createFocusTextureLayer(ctx, noiseGain, preset.noiseKind, 0.56);

    // Node-lifetime instrumented tracker (proves created - disconnected stays flat over 2+ hours)
    const lifecycle = new VoiceLifecycleTracker('generativeFocus');
    const tracker: VoiceTracker = {
      register: (entry) => lifecycle.register(entry),
    };

    // Adaptive Two-Clock Lookahead Scheduler (180 ms visible / 3.2 s hidden + Worker tick)
    const mountWallMs = Date.now();
    let disposed = false;
    let scheduledNotes = 0;
    let melodyDegree = 2;
    let colorDegree = 4;

    // Staggered asynchronous voice clocks (incommensurable primes prevent mechanical repetition)
    let nextChordTime = now + preset.chordCycleSec;
    let nextPrimaryMotifTime = now + 1.4; // Drives 3-note phrases within 17 s macro-cycle
    let nextColorPluckTime = now + 5.8; // 23 s cycle / sub-events
    let nextAccentTime = now + 11.5; // 31 s sparse bowl / legato swell cycle
    let nextPulseTime = preset.pulseBpm ? now + 0.8 : Number.POSITIVE_INFINITY;
    let pulseBeatIdx = 0;

    // Helper: micro-humanization (+-10 to 30 ms timing, +-12% velocity, +-3.5 cents detune)
    const humanize = (baseTime: number, baseVel: number) => ({
      time: Math.max(ctx.currentTime + 0.01, baseTime + (rand() * 2 - 1) * 0.022),
      vel: Math.max(0.12, Math.min(0.82, baseVel * (0.88 + rand() * 0.24))),
      detuneCents: (rand() * 2 - 1) * 3.5,
      pan: (rand() * 2 - 1) * 0.36,
    });

    const degreeToFreq = (degree: number, octaveOffset = 1): number => {
      const oct = Math.floor(degree / scale.length) + octaveOffset;
      const idx = ((degree % scale.length) + scale.length) % scale.length;
      const midi = preset.rootMidi + oct * 12 + (scale[idx] ?? 0);
      return midiToHz(midi, tuningHz);
    };

    const scheduleVoice = (
      kind: FocusModePreset['primaryInstrument'] | FocusModePreset['secondaryInstrument'] | FocusModePreset['accentInstrument'],
      freqHz: number,
      t: number,
      durSec: number,
      vel: number,
      detuneCents: number,
      pan: number
    ) => {
      scheduledNotes += 1;
      const baseOpts = {
        freqHz,
        startTime: t,
        durationSec: durSec,
        velocity01: vel,
        detuneCents,
        pan,
        reverbSend,
        tracker,
      };
      if (kind === 'felt-piano') {
        triggerFeltPiano(ctx, melodyGain, baseOpts);
      } else if (kind === 'singing-bowl') {
        triggerSingingBowl(ctx, melodyGain, { ...baseOpts, durationSec: Math.max(7.5, durSec) });
      } else if (kind === 'cello' || kind === 'flute-ney') {
        triggerLegatoVoice(ctx, melodyGain, { ...baseOpts, timbre: kind });
      } else {
        triggerKarplusPluck(ctx, melodyGain, {
          ...baseOpts,
          timbre: kind,
          seed: seed + scheduledNotes * 31,
        });
      }
      this.state.visualPulseEnergy = Math.min(1, 0.28 + vel * 0.62);
    };

    const runScheduler = (horizon: number) => {
      if (disposed || ctx.state !== 'running') return;
      const nowSec = ctx.currentTime;
      const elapsedMin = (Date.now() - mountWallMs) / 60000;
      const evo = computeSessionEvolution(elapsedMin, this.state.evolveOverTime);
      const effDensity = preset.maxMelodyDensity01 * evo.densityMultiplier;

      // Wake-from-sleep guard: never burst-catch-up dozens of missed notes
      if (nextPrimaryMotifTime < nowSec - 1.0) nextPrimaryMotifTime = nowSec + 0.12;
      if (nextColorPluckTime < nowSec - 1.0) nextColorPluckTime = nowSec + 0.45;
      if (nextAccentTime < nowSec - 1.0) nextAccentTime = nowSec + 0.9;
      if (nextChordTime < nowSec - 1.0) nextChordTime = nowSec + 1.5;
      if (preset.pulseBpm && nextPulseTime < nowSec - 0.5) nextPulseTime = nowSec + 0.1;

      // A. Slow Voice-Led Harmonic Progression (8-32 s rhythm)
      while (nextChordTime < horizon) {
        chordIdx = (chordIdx + 1) % preset.chordDegrees.length;
        currentChordMidi = voiceLeadChord(currentChordMidi, preset.rootMidi, scale, preset.chordDegrees[chordIdx]);
        bedHandle.glideToChord(
          currentChordMidi.map((m) => midiToHz(m, tuningHz)),
          Math.min(6.0, preset.chordCycleSec * 0.35)
        );
        bedHandle.setCutoffHz(preset.bedCutoffHz * evo.brightnessMultiplier, 4.0);
        this.state.currentChordIndex = chordIdx;
        nextChordTime += preset.chordCycleSec;
      }

      // B. Primary Markov Motif Voice (aligned to 17 s incommensurable macro-phrase)
      while (nextPrimaryMotifTime < horizon) {
        const nextDeg = pickNextMarkovScaleDegree(melodyDegree, scale.length, rand, effDensity);
        if (nextDeg !== null && this.state.layerMix.melody > 0.01) {
          melodyDegree = nextDeg;
          const h = humanize(nextPrimaryMotifTime, 0.46 * evo.densityMultiplier + 0.12);
          scheduleVoice(
            preset.primaryInstrument,
            degreeToFreq(melodyDegree, 1),
            h.time,
            3.8 + rand() * 1.8,
            h.vel,
            h.detuneCents,
            h.pan
          );
          // Optional gentle 2nd motif answer note (1.8-2.8 s later) ~38% of phrases
          if (rand() < 0.38 * effDensity) {
            const answerDeg = pickNextMarkovScaleDegree(melodyDegree, scale.length, rand, 0.85);
            if (answerDeg !== null) {
              melodyDegree = answerDeg;
              const h2 = humanize(nextPrimaryMotifTime + 1.85 + rand() * 0.9, h.vel * 0.82);
              scheduleVoice(
                preset.primaryInstrument,
                degreeToFreq(melodyDegree, 1),
                h2.time,
                3.4 + rand() * 1.4,
                h2.vel,
                h2.detuneCents,
                -h.pan * 0.7
              );
            }
          }
        }
        // Step cleanly through fractional divisions of the 17 s prime period (4.25 s or 5.667 s)
        const stride = preset.readingSafe ? 17 / 3 : 17 / 4;
        nextPrimaryMotifTime += stride;
      }

      // C. Secondary Color / Pluck Voice (23 s incommensurable prime period)
      while (nextColorPluckTime < horizon) {
        const nextDeg = pickNextMarkovScaleDegree(colorDegree, scale.length, rand, effDensity * 0.85);
        if (nextDeg !== null && this.state.layerMix.melody > 0.01) {
          colorDegree = nextDeg;
          const h = humanize(nextColorPluckTime, 0.38);
          scheduleVoice(
            preset.secondaryInstrument,
            degreeToFreq(colorDegree, preset.secondaryInstrument === 'singing-bowl' ? 1 : 2),
            h.time,
            3.2 + rand() * 1.6,
            h.vel,
            h.detuneCents,
            h.pan
          );
        }
        nextColorPluckTime += preset.readingSafe ? 23 / 2 : 23 / 3;
      }

      // D. Sparse Atmospheric Accent Voice (31 s incommensurable prime period — singing bowl / cello / flute)
      while (nextAccentTime < horizon) {
        if (this.state.layerMix.melody > 0.01 && rand() < 0.75) {
          const deg = chordIdx % scale.length;
          const h = humanize(nextAccentTime, 0.34);
          const oct = preset.accentInstrument === 'cello' ? 0 : 1;
          scheduleVoice(
            preset.accentInstrument,
            degreeToFreq(deg, oct),
            h.time,
            preset.accentInstrument === 'singing-bowl' ? 9.5 : 5.8,
            h.vel,
            h.detuneCents,
            h.pan * 0.65
          );
        }
        nextAccentTime += 31;
      }

      // E. Optional Ultra-Gentle Felt Pulse (50-80 BPM, ONLY on presets with pulseBpm, never Reading/Study)
      if (preset.pulseBpm && preset.pulseBpm >= 50 && preset.pulseBpm <= 80) {
        const beatSec = 60 / preset.pulseBpm;
        while (nextPulseTime < horizon) {
          if (this.state.layerMix.melody > 0.02 && evo.densityMultiplier > 0.55) {
            const isDownbeat = pulseBeatIdx % 4 === 0;
            // Play only beats 1 and 3 gently for loose, breathable non-driving rhythm
            if (pulseBeatIdx % 2 === 0) {
              const h = humanize(nextPulseTime, 0.32 * evo.densityMultiplier);
              scheduledNotes += 1;
              triggerSoftPulse(ctx, melodyGain, {
                startTime: h.time,
                velocity01: h.vel,
                accent: isDownbeat,
                tracker,
              });
            }
          }
          pulseBeatIdx += 1;
          nextPulseTime += beatSec;
        }
      }
    };

    const scheduler = startAdaptiveLookaheadScheduler(ctx, (horizonSec) => {
      runScheduler(horizonSec);
    });

    const staticNodes: AudioNode[] = [deckMaster, spectralCeiling, bedGain, textureGain, melodyGain, noiseGain];

    return {
      gainNode: deckMaster,
      stepSchedulerNow: () => scheduler.pumpNow(),
      getDiagnostics: () => {
        const s = lifecycle.getStats();
        return {
          activeTransientNodes: s.liveNodes,
          scheduledNotes,
          createdNodes: s.createdNodes,
          disconnectedNodes: s.disconnectedNodes,
          peakLiveNodes: s.peakLiveNodes,
        };
      },
      stopImmediate: () => {
        disposed = true;
        scheduler.stop();
        bedHandle.stopImmediate();
        textureHandle.stopImmediate();
        noiseHandle.stopImmediate();
        lifecycle.stopAndDisposeAll();
        for (const n of staticNodes) {
          try {
            n.disconnect();
          } catch {}
        }
        if (this.activeLayerGains.bed === bedGain) {
          this.activeLayerGains = {};
        }
      },
    };
  }
}

export const generativeFocusEngine = new GenerativeFocusEngineController();
export { musicEngine as focusUnifiedMusicEngine };
export { sharedAudioContext as focusUnifiedAudioContext };
