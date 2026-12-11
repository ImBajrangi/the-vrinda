/**
 * Vrindopnishad Musical Grammar Engine: Just-Intonation Shruti, Raga Gravity, Taal Cycles & A–A'–B–A Phrasing
 *
 * Transforms raw synthesized frequencies into expressive music anchored in Indian & modal craft:
 * - Pure Just Intonation frequency ratios anchored to tonic Sa (eliminates 12-TET +13.7c major-third beating)
 * - Per-mode Vadi (king note), Samvadi (queen 4th/5th), Aroh/Avroh directional bias, and Nyas cadence resting points
 * - Authentic Taal cycles (Kaherva 8, Dadra 6, Rupak 7, Soft 4/4) with asymmetric Sam bayan bass vs dry Khali lift
 * - Structured 4-bar Call-and-Response (`A - A' - B - A_resolve`) phrases with intentional breathing silence (Viram)
 */

export type ConsonantScaleId =
  | 'major-pentatonic'
  | 'lydian-soft'
  | 'dorian-warm'
  | 'mixolydian-calm'
  | 'minor-pentatonic';

export type TaalId = 'kaherva-8' | 'dadra-6' | 'rupak-7' | 'calm-4';

export type TaalBolKind = 'sam' | 'bayan' | 'tali' | 'khali' | 'na' | 'ghost';

export interface TaalBeatSpec {
  beatIndex: number; // 0-based inside Avartan cycle
  bol: TaalBolKind;
  hasBass: boolean; // True = open bayan low sweep (~68-115 Hz); False = dry upper tap / Khali lift
  accent01: number; // Dynamic weight 0.2 .. 1.0
  bright01: number; // Upper resonance color 0.1 .. 1.0
  microTimingSec: number; // Subtle organic pocket (-0.012 .. +0.016 s)
}

export interface TaalCycleSpec {
  id: TaalId;
  name: string;
  nameHi: string;
  totalBeats: number;
  samBeat: number; // Primary resolution beat (usually 0)
  khaliBeats: readonly number[];
  beats: readonly TaalBeatSpec[];
}

export const TAAL_CYCLES: Record<TaalId, TaalCycleSpec> = {
  // Kaherva (4 + 4 = 8 beats): Dha Ge Na Ti | Na Ka Dhi Na
  'kaherva-8': {
    id: 'kaherva-8',
    name: 'Kaherva (8-Beat)',
    nameHi: 'कहरवा (८ मात्रा)',
    totalBeats: 8,
    samBeat: 0,
    khaliBeats: [4],
    beats: [
      { beatIndex: 0, bol: 'sam', hasBass: true, accent01: 1.0, bright01: 0.72, microTimingSec: 0 },
      { beatIndex: 1, bol: 'bayan', hasBass: true, accent01: 0.45, bright01: 0.35, microTimingSec: 0.008 },
      { beatIndex: 2, bol: 'na', hasBass: false, accent01: 0.56, bright01: 0.65, microTimingSec: -0.004 },
      { beatIndex: 3, bol: 'ghost', hasBass: false, accent01: 0.32, bright01: 0.48, microTimingSec: 0.009 },
      // Beat 5 (idx 4) = KHALI: intentionally drops low bass resonance for weightless inhale lift
      { beatIndex: 4, bol: 'khali', hasBass: false, accent01: 0.68, bright01: 0.85, microTimingSec: 0.004 },
      { beatIndex: 5, bol: 'ghost', hasBass: false, accent01: 0.30, bright01: 0.42, microTimingSec: 0.010 },
      { beatIndex: 6, bol: 'bayan', hasBass: true, accent01: 0.64, bright01: 0.52, microTimingSec: -0.003 },
      { beatIndex: 7, bol: 'na', hasBass: false, accent01: 0.48, bright01: 0.68, microTimingSec: 0.006 },
    ],
  },
  // Dadra (3 + 3 = 6 beats): Dha Dhi Na | Dha Tu Na
  'dadra-6': {
    id: 'dadra-6',
    name: 'Dadra (6-Beat Sway)',
    nameHi: 'दादरा (६ मात्रा)',
    totalBeats: 6,
    samBeat: 0,
    khaliBeats: [3],
    beats: [
      { beatIndex: 0, bol: 'sam', hasBass: true, accent01: 1.0, bright01: 0.70, microTimingSec: 0 },
      { beatIndex: 1, bol: 'bayan', hasBass: true, accent01: 0.48, bright01: 0.42, microTimingSec: 0.007 },
      { beatIndex: 2, bol: 'na', hasBass: false, accent01: 0.52, bright01: 0.72, microTimingSec: 0.004 },
      { beatIndex: 3, bol: 'khali', hasBass: false, accent01: 0.64, bright01: 0.82, microTimingSec: 0.003 },
      { beatIndex: 4, bol: 'ghost', hasBass: false, accent01: 0.34, bright01: 0.45, microTimingSec: 0.009 },
      { beatIndex: 5, bol: 'na', hasBass: false, accent01: 0.50, bright01: 0.68, microTimingSec: -0.002 },
    ],
  },
  // Rupak (3 + 2 + 2 = 7 beats): Tin Tin Na | Dhi Na | Dhi Na (Khali on Beat 1!)
  'rupak-7': {
    id: 'rupak-7',
    name: 'Rupak (7-Beat Asymmetric)',
    nameHi: 'रूपक (७ मात्रा)',
    totalBeats: 7,
    samBeat: 0,
    khaliBeats: [0],
    beats: [
      { beatIndex: 0, bol: 'khali', hasBass: false, accent01: 0.78, bright01: 0.86, microTimingSec: 0 },
      { beatIndex: 1, bol: 'na', hasBass: false, accent01: 0.46, bright01: 0.65, microTimingSec: 0.006 },
      { beatIndex: 2, bol: 'ghost', hasBass: false, accent01: 0.34, bright01: 0.52, microTimingSec: 0.009 },
      { beatIndex: 3, bol: 'tali', hasBass: true, accent01: 0.92, bright01: 0.68, microTimingSec: -0.002 },
      { beatIndex: 4, bol: 'na', hasBass: false, accent01: 0.48, bright01: 0.66, microTimingSec: 0.006 },
      { beatIndex: 5, bol: 'tali', hasBass: true, accent01: 0.80, bright01: 0.62, microTimingSec: 0.001 },
      { beatIndex: 6, bol: 'na', hasBass: false, accent01: 0.44, bright01: 0.60, microTimingSec: 0.005 },
    ],
  },
  // Gentle 4/4 ambient breath groove
  'calm-4': {
    id: 'calm-4',
    name: 'Calm 4/4 Breath',
    nameHi: 'शांत चौताल',
    totalBeats: 4,
    samBeat: 0,
    khaliBeats: [2],
    beats: [
      { beatIndex: 0, bol: 'sam', hasBass: true, accent01: 0.95, bright01: 0.62, microTimingSec: 0 },
      { beatIndex: 1, bol: 'ghost', hasBass: false, accent01: 0.28, bright01: 0.40, microTimingSec: 0.008 },
      { beatIndex: 2, bol: 'khali', hasBass: true, accent01: 0.62, bright01: 0.54, microTimingSec: 0.003 },
      { beatIndex: 3, bol: 'ghost', hasBass: false, accent01: 0.26, bright01: 0.38, microTimingSec: 0.010 },
    ],
  },
};

export interface ShrutiScaleGrammar {
  id: ConsonantScaleId;
  ragaFlavor: string;
  justRatios: readonly number[]; // Exact small-integer ratios >= 1.0 and < 2.0
  semitones: readonly number[];
  vadiDeg: number; // Primary gravitational pivot
  samvadiDeg: number; // Secondary 4th/5th pivot
  nyasDegs: readonly number[]; // Peaceful resting swaras (Sa, Pa, etc.)
  droneFifthRatio: number; // Pure Pa (1.5) or Ma (4/3 = 1.3333)
}

export const SHRUTI_SCALE_GRAMMARS: Record<ConsonantScaleId, ShrutiScaleGrammar> = {
  'major-pentatonic': {
    id: 'major-pentatonic',
    ragaFlavor: 'भूपाली (Bhupali)',
    justRatios: [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3], // Sa Re Ga Pa Dha
    semitones: [0, 2, 4, 7, 9],
    vadiDeg: 2, // Ga
    samvadiDeg: 4, // Dha
    nyasDegs: [0, 2, 3], // Sa, Ga, Pa
    droneFifthRatio: 1.5,
  },
  'lydian-soft': {
    id: 'lydian-soft',
    ragaFlavor: 'यमन / कल्याण आभास (Soft Yaman)',
    // Pure Just Yaman hexatonic omitting sustained tritone clash on drone while allowing passing beauty
    justRatios: [1, 9 / 8, 5 / 4, 3 / 2, 27 / 16, 15 / 8], // Sa Re Ga Pa Dha Ni
    semitones: [0, 2, 4, 7, 9, 11],
    vadiDeg: 2, // Ga (classic Yaman Vadi)
    samvadiDeg: 5, // Ni (classic Yaman Samvadi)
    nyasDegs: [0, 2, 3], // Sa, Ga, Pa
    droneFifthRatio: 1.5,
  },
  'dorian-warm': {
    id: 'dorian-warm',
    ragaFlavor: 'काफी (Kafi)',
    justRatios: [1, 9 / 8, 6 / 5, 4 / 3, 3 / 2, 5 / 3, 9 / 5], // Sa Re ga Ma Pa Dha ni
    semitones: [0, 2, 3, 5, 7, 9, 10],
    vadiDeg: 4, // Pa (Kafi Vadi)
    samvadiDeg: 0, // Sa
    nyasDegs: [0, 2, 4], // Sa, ga, Pa
    droneFifthRatio: 1.5,
  },
  'mixolydian-calm': {
    id: 'mixolydian-calm',
    ragaFlavor: 'खमाज / देश (Khamaj / Desh)',
    justRatios: [1, 9 / 8, 5 / 4, 4 / 3, 3 / 2, 5 / 3, 16 / 9], // Sa Re Ga Ma Pa Dha ni
    semitones: [0, 2, 4, 5, 7, 9, 10],
    vadiDeg: 2, // Ga (Khamaj Vadi)
    samvadiDeg: 6, // ni
    nyasDegs: [0, 3, 4], // Sa, Ma, Pa
    droneFifthRatio: 1.5,
  },
  'minor-pentatonic': {
    id: 'minor-pentatonic',
    ragaFlavor: 'मालकौंस / धानी (Dhani / Malkauns)',
    justRatios: [1, 6 / 5, 4 / 3, 3 / 2, 9 / 5], // Sa ga Ma Pa ni
    semitones: [0, 3, 5, 7, 10],
    vadiDeg: 2, // Ma (centered calm)
    samvadiDeg: 0, // Sa
    nyasDegs: [0, 2, 3],
    droneFifthRatio: 4 / 3, // Ma anchor deepens nocturnal serenity
  },
};

/**
 * Computes pure Just-Intonation frequency anchored directly to tonicHz, eliminating 12-TET beating.
 */
export function degreeToJustHz(
  tonicHz: number,
  ratios: readonly number[],
  degree: number,
  octaveOffset = 0
): number {
  const len = ratios.length;
  if (len === 0) return tonicHz;
  const octShift = Math.floor(degree / len) + octaveOffset;
  const idx = ((degree % len) + len) % len;
  const ratio = ratios[idx] ?? 1;
  return tonicHz * ratio * Math.pow(2, octShift);
}

/**
 * Generates a structured 4-slot musical phrase for the given bar inside a 4-bar A–A'–B–A cycle:
 * - Bar 0 (A - Question / Sthayi): Ascends gently from Sa/Nyas up toward Vadi/Pa, leaving breathing space.
 * - Bar 1 (A' - Echo / Variation): Ornamented variation resting near Vadi or Samvadi.
 * - Bar 2 (B - Peak / Antara): Reaches upper octave / Samvadi register gently, creating luminous lift.
 * - Bar 3 (A_resolve - Home / Sam): Descends gracefully step-by-step home to Tonic Sa on slot 0 or 2.
 */
export interface PhraseNoteEvent {
  slotIndex: number; // 0..3 within the bar
  degree: number;
  octaveOffset: number;
  velocityMul: number;
  useMeend: boolean;
  durationBeats: number;
}

export function generateStructuredBarPhrase(
  barIndex: number,
  grammar: ShrutiScaleGrammar,
  rand: () => number,
  density01: number
): PhraseNoteEvent[] {
  const section = ((barIndex % 4) + 4) % 4; // 0: A, 1: A', 2: B (Antara), 3: A_resolve
  const len = grammar.justRatios.length;
  const vadi = grammar.vadiDeg;
  const samvadi = grammar.samvadiDeg;
  const nyas = grammar.nyasDegs[Math.floor(rand() * grammar.nyasDegs.length)] ?? 0;

  let template: Array<{ deg: number; oct: number; dur: number; vel: number; meend: boolean } | null>;

  if (section === 0) {
    // Bar A (Question): rise toward Vadi / Samvadi with rest at end
    template = [
      { deg: 0, oct: 1, dur: 1.6, vel: 0.92, meend: true },
      rand() < 0.72 * density01 + 0.18
        ? { deg: Math.max(0, vadi - 1), oct: 1, dur: 1.2, vel: 0.78, meend: false }
        : null,
      { deg: vadi, oct: 1, dur: 2.2, vel: 0.88, meend: true },
      null, // Intentional Viram (breath)
    ];
  } else if (section === 1) {
    // Bar A' (Variation): answer touching Vadi -> Samvadi
    const stepUp = Math.min(len - 1, vadi + 1);
    template = [
      rand() < 0.82 ? { deg: vadi, oct: 1, dur: 1.4, vel: 0.84, meend: true } : null,
      rand() < 0.78 * density01 + 0.2 ? { deg: stepUp, oct: 1, dur: 1.3, vel: 0.76, meend: false } : null,
      { deg: samvadi, oct: 1, dur: 2.0, vel: 0.9, meend: true },
      rand() < 0.45 * density01 ? { deg: nyas, oct: 1, dur: 1.6, vel: 0.68, meend: true } : null,
    ];
  } else if (section === 2) {
    // Bar B (Antara peak): lifts gently into upper Samvadi / upper Sa'
    template = [
      { deg: samvadi, oct: 1, dur: 1.5, vel: 0.94, meend: true },
      rand() < 0.75 * density01 + 0.2 ? { deg: 0, oct: 2, dur: 1.8, vel: 0.96, meend: true } : null,
      rand() < 0.65 * density01 + 0.15
        ? { deg: Math.max(vadi, samvadi - 1), oct: 1, dur: 1.5, vel: 0.8, meend: true }
        : null,
      null,
    ];
  } else {
    // Bar A_resolve (Return home to Sa): calm descending resolution onto Nyas -> Sa
    template = [
      rand() < 0.8 ? { deg: Math.min(len - 1, vadi + 1), oct: 1, dur: 1.3, vel: 0.82, meend: true } : null,
      { deg: vadi, oct: 1, dur: 1.4, vel: 0.78, meend: true },
      { deg: Math.max(0, Math.min(1, vadi - 1)), oct: 1, dur: 1.1, vel: 0.7, meend: false },
      { deg: 0, oct: 1, dur: 2.8, vel: 0.9, meend: true }, // Settle cleanly onto Tonic Sa
    ];
  }

  const events: PhraseNoteEvent[] = [];
  for (let s = 0; s < template.length; s++) {
    const slot = template[s];
    if (!slot) continue;
    // Extra sparse gating when density is low (e.g., after 30 min Evolve Over Time)
    if (s > 0 && s < 3 && rand() > Math.min(0.95, density01 + 0.35)) continue;
    events.push({
      slotIndex: s,
      degree: slot.deg,
      octaveOffset: slot.oct,
      velocityMul: slot.vel,
      useMeend: slot.meend,
      durationBeats: slot.dur,
    });
  }
  return events;
}
