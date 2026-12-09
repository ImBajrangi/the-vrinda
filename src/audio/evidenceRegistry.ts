/**
 * Vrindopnishad Audio Science — Typed Evidence Register & Strict Implied-Claims Guard
 *
 * Mirrors `docs/evidence.md` at runtime so every UI badge, tooltip, and A/B experiment
 * carries a verified classification (`RESEARCH-SUPPORTED`, `TRADITIONAL`, `EXPERIMENTAL`)
 * and zero clinical, cognitive-hype, or pseudoscientific claims ever ship to production.
 */

export type EvidenceTag = 'RESEARCH-SUPPORTED' | 'TRADITIONAL' | 'EXPERIMENTAL';

export type EvidenceFeatureKey =
  | 'reading_silence_first'
  | 'lufs_ducking_carving'
  | 'clear_voice_20db'
  | 'read_along_sync'
  | 'calm_profile'
  | 'focus_profile'
  | 'breath_paced_chanting'
  | 'raga_prahar_timing'
  | 'tanpura_sa_tuning'
  | 'devotional_uplift'
  | 'sleep_sound_fade'
  | 'tempo_entrainment'
  | 'adaptive_stems'
  | 'binaural_beats_lab'
  | 'biometric_adaptation';

export interface EvidenceRegistryEntry {
  key: EvidenceFeatureKey;
  name: string;
  tag: EvidenceTag;
  shortLabel: string;
  shortLabelHi: string;
  userWording: string;
  basis: string;
  optInRequired: boolean;
  defaultEnabled: boolean;
  lastReviewed: string;
}

export const EVIDENCE_TAG_LABELS: Record<EvidenceTag, { en: string; hi: string }> = {
  'RESEARCH-SUPPORTED': { en: 'Research-supported', hi: 'शोध-आधारित' },
  TRADITIONAL: { en: 'Traditional', hi: 'पारंपरिक' },
  EXPERIMENTAL: { en: 'Experimental', hi: 'प्रयोगात्मक' },
};

export const EVIDENCE_REGISTER: Record<EvidenceFeatureKey, EvidenceRegistryEntry> = {
  reading_silence_first: {
    key: 'reading_silence_first',
    name: 'Silence-First Reading & Fail-Closed Instrumental Gate',
    tag: 'RESEARCH-SUPPORTED',
    shortLabel: 'Research-supported',
    shortLabelHi: 'शोध-आधारित',
    userWording: 'Silence by default for deep reading. Optional lyric-free, beatless instrumental ambience.',
    basis:
      'Vasilev et al. (2018) 65-study Bayesian meta-analysis; Jones Irrelevant Sound Effect. Thresholds (0.35/0.70) are ingest-measured platform heuristics.',
    optInRequired: true,
    defaultEnabled: false,
    lastReviewed: '2026-12-08',
  },
  lufs_ducking_carving: {
    key: 'lufs_ducking_carving',
    name: 'ITU-R BS.1770 LUFS Ducking & 1–4 kHz Spectral Carving',
    tag: 'RESEARCH-SUPPORTED',
    shortLabel: 'Research-supported',
    shortLabelHi: 'शोध-आधारित',
    userWording:
      'Balances background sound at least 15 LU below narration with gentle 1–4 kHz vocal carving for speech clarity.',
    basis: 'Torcoli et al. (2019/2020 AES >= 10–15 LU); ANSI S3.5 SII (1–4 kHz); ITU-R BS.1770 / EBU R128.',
    optInRequired: false,
    defaultEnabled: true,
    lastReviewed: '2026-12-08',
  },
  clear_voice_20db: {
    key: 'clear_voice_20db',
    name: 'Clear Voice Accessibility Mode (>= 20 dB)',
    tag: 'RESEARCH-SUPPORTED',
    shortLabel: 'Research-supported',
    shortLabelHi: 'शोध-आधारित',
    userWording: 'Clear Voice mode keeps narration at least 20 dB clearer than background sound.',
    basis: 'WCAG 2.1 / 2.2 Success Criterion 1.4.7 (Level AAA: >= 20 dB speech-over-background).',
    optInRequired: false,
    defaultEnabled: false,
    lastReviewed: '2026-12-08',
  },
  read_along_sync: {
    key: 'read_along_sync',
    name: 'Read-Along Sync (<= 100 ms) & Bluetooth Calibration',
    tag: 'RESEARCH-SUPPORTED',
    shortLabel: 'Research-supported',
    shortLabelHi: 'शोध-आधारित',
    userWording:
      'Highlights verses in sync with recitation so you can follow along while listening, with Bluetooth timing calibration.',
    basis:
      'Second-language reading-while-listening studies (beats listening-only; overall gains vs silent reading are mixed); ITU-R BT.1359-1 AV sync thresholds.',
    optInRequired: false,
    defaultEnabled: true,
    lastReviewed: '2026-12-08',
  },
  calm_profile: {
    key: 'calm_profile',
    name: 'Calm Low-Arousal Profile',
    tag: 'RESEARCH-SUPPORTED',
    shortLabel: 'Research-supported',
    shortLabelHi: 'शोध-आधारित',
    userWording: 'Soft, slow instrumental soundscapes that may help you relax while listening.',
    basis: 'de Witte et al. (2020) meta-analysis (HR d = 0.456); in healthy unstressed adults often similar to silence.',
    optInRequired: false,
    defaultEnabled: true,
    lastReviewed: '2026-12-08',
  },
  focus_profile: {
    key: 'focus_profile',
    name: 'Focus Steady Instrumental Profile',
    tag: 'EXPERIMENTAL',
    shortLabel: 'Experimental',
    shortLabelHi: 'प्रयोगात्मक',
    userWording:
      'Experimental — steady, lyric-free instrumental background for readers who prefer gentle sound over silence.',
    basis: 'Mixed cognitive literature comparing background focus music with silence.',
    optInRequired: true,
    defaultEnabled: false,
    lastReviewed: '2026-12-08',
  },
  breath_paced_chanting: {
    key: 'breath_paced_chanting',
    name: 'Stanza-Aligned Breath-Paced Chanting Guide (~6 breaths/min)',
    tag: 'EXPERIMENTAL',
    shortLabel: 'Experimental',
    shortLabelHi: 'प्रयोगात्मक',
    userWording:
      'Experimental — optional 10-second breathing guide aligned to stanzas. A gentle relaxation practice; breathe naturally and stop anytime if uncomfortable.',
    basis:
      'General slow breathing (~6 bpm) is research-supported (31-study meta-analysis; Bernardi 2001 BMJ), while stanza-aligned pacing is experimental.',
    optInRequired: true,
    defaultEnabled: false,
    lastReviewed: '2026-12-08',
  },
  raga_prahar_timing: {
    key: 'raga_prahar_timing',
    name: 'Ashtayama Raga Time-of-Day Suggestions',
    tag: 'TRADITIONAL',
    shortLabel: 'Traditional timing',
    shortLabelHi: 'पारंपरिक प्रहर',
    userWording: 'Traditional timing — inspired by Vrindavan Ashtayama raga heritage.',
    basis: 'Hindustani prahar musicology & Vrindavan Ashtayama Seva tradition.',
    optInRequired: false,
    defaultEnabled: true,
    lastReviewed: '2026-12-08',
  },
  tanpura_sa_tuning: {
    key: 'tanpura_sa_tuning',
    name: 'Chromatic 12-Sa Tanpura & 432 Hz / 440 Hz Preference',
    tag: 'TRADITIONAL',
    shortLabel: 'Traditional',
    shortLabelHi: 'पारंपरिक',
    userWording: 'Tune the tanpura to your vocal Sa and preferred concert pitch (432 Hz or 440 Hz).',
    basis: 'Indian classical drone tradition; controlled trials show no reliable physiological difference between 432 Hz and 440 Hz.',
    optInRequired: false,
    defaultEnabled: true,
    lastReviewed: '2026-12-08',
  },
  devotional_uplift: {
    key: 'devotional_uplift',
    name: 'Devotional Uplift (Listening-Only Kirtan Mode)',
    tag: 'TRADITIONAL',
    shortLabel: 'Traditional',
    shortLabelHi: 'पारंपरिक',
    userWording: 'Traditional kirtan atmosphere for devotional listening (disabled automatically during silent reading).',
    basis: 'Braj Sankirtan & Rasik tradition; Salimpoor predictive-coding reward swell (listening only).',
    optInRequired: false,
    defaultEnabled: false,
    lastReviewed: '2026-12-08',
  },
  sleep_sound_fade: {
    key: 'sleep_sound_fade',
    name: 'Sleep Mode (Slow-Down, Timed Pink Noise Cap, 20–40m Fade)',
    tag: 'EXPERIMENTAL',
    shortLabel: 'Experimental',
    shortLabelHi: 'प्रयोगात्मक',
    userWording:
      'Experimental — gentle 20–40 minute wind-down fade with optional capped soft pink noise (requires active fade timer).',
    basis:
      '2025 sleep audio meta-analysis (no objective sleep-efficiency gain); Penn 2026 Sleep lab study (N=25, 7 nights: continuous 50 dB pink noise linked to ~19-min REM decrease). Enforces mandatory fade timer & gain cap.',
    optInRequired: true,
    defaultEnabled: false,
    lastReviewed: '2026-12-08',
  },
  tempo_entrainment: {
    key: 'tempo_entrainment',
    name: 'Gradual Tempo Slow-Down',
    tag: 'EXPERIMENTAL',
    shortLabel: 'Experimental',
    shortLabelHi: 'प्रयोगात्मक',
    userWording: 'Experimental — gradually slows acoustic pacing during wind-down.',
    basis: 'Mixed tempo-entrainment literature outside explicit paced breathing.',
    optInRequired: true,
    defaultEnabled: false,
    lastReviewed: '2026-12-08',
  },
  adaptive_stems: {
    key: 'adaptive_stems',
    name: 'Adaptive 5-Stem Contextual Mixer',
    tag: 'EXPERIMENTAL',
    shortLabel: 'Experimental',
    shortLabelHi: 'प्रयोगात्मक',
    userWording:
      'Experimental — gently thins or enriches instrument layers to match reading pace and scholar-reviewed verse mood.',
    basis: 'Personalized soundscape & modulation trials (N = 677); validated via Silence-controlled in-house A/B tests.',
    optInRequired: true,
    defaultEnabled: false,
    lastReviewed: '2026-12-08',
  },
  binaural_beats_lab: {
    key: 'binaural_beats_lab',
    name: 'Binaural / Auditory Beats Lab',
    tag: 'EXPERIMENTAL',
    shortLabel: 'Experimental · mixed results',
    shortLabelHi: 'प्रयोगात्मक · मिश्रित परिणाम',
    userWording:
      'Experimental — scientific results are mixed. Lower your device volume first; stereo headphones required, 1-tap exit.',
    basis: 'Garcia-Argibay (2019, g = 0.45) vs. Ingendoh et al. (2023 PLOS ONE: 5 supporting, 8 contradicting, 1 mixed EEG).',
    optInRequired: true,
    defaultEnabled: false,
    lastReviewed: '2026-12-08',
  },
  biometric_adaptation: {
    key: 'biometric_adaptation',
    name: 'Opt-In Local Biometric Adaptation (HRV / Breathing)',
    tag: 'EXPERIMENTAL',
    shortLabel: 'Experimental · local only',
    shortLabelHi: 'प्रयोगात्मक · स्थानीय',
    userWording:
      'Experimental — optional on-device pace adaptation (Web Bluetooth HR on Chromium, or manual breathing pace on all browsers). Local only; delete anytime.',
    basis: 'Early closed-loop biofeedback studies; Web Bluetooth is Chromium-only (Safari/iOS uses manual pace fallback).',
    optInRequired: true,
    defaultEnabled: false,
    lastReviewed: '2026-12-08',
  },
};

/**
 * Strict Forbidden Clinical, Cognitive-Hype & Pseudoscientific Wording Linter.
 * Catches both direct medical verbs ("cures", "heals", "treats", "medical", "therapy")
 * AND implied wellness/hype claims ("boost", "improves memory", "anxiety", "insomnia",
 * "chakra", "brainwave", "DNA repair", "Mozart effect").
 */
export const FORBIDDEN_MEDICAL_CLAIM_PATTERNS: RegExp[] = [
  /\b(cures?|heals?|healing|treats?|treating|therapy|therapeutic|medical|prevents?\s+disease)\b/i,
  /\b(boosts?|boosting)\b/i,
  /\b(improves?\s+memory|enhances?\s+memory|increases?\s+iq|mozart\s+effect)\b/i,
  /\b(anxiety|insomnia|depression|adhd|ptsd)\b/i,
  /\b(chakras?|dna\s+repairs?)\b/i,
  /\b(brainwaves?|entrains?\s+(?:your\s+)?brain)\b/i,
  /\b(?:alpha|theta|beta|gamma|delta)[-\s]*(?:shift|waves?|sync|entrainment)\b/i,
  /\b(neural|coherence|detox(?:ify|ifies|ification)?)\b/i,
  /\d+\s*%\s*noise\s*reduction/i,
  /\b(guarantees?\s+(?:sleep|focus|memory|calm))\b/i,
];

export function findForbiddenMedicalClaims(text: string): string[] {
  const hits: string[] = [];
  for (const re of FORBIDDEN_MEDICAL_CLAIM_PATTERNS) {
    const match = text.match(re);
    if (match) hits.push(match[0]);
  }
  return hits;
}

export function getEvidenceEntry(key: EvidenceFeatureKey): EvidenceRegistryEntry {
  return EVIDENCE_REGISTER[key];
}
