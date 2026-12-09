/**
 * Vrindopnishad Silence-Controlled A/B Experimentation & Guardrail Framework (Part B)
 *
 * Guarantees:
 * 1. Mandatory `silence_control` arm in EVERY experiment (validated before activation).
 * 2. Deterministic privacy-respecting FNV-1a bucketing using a local deletable anonymous ID.
 * 3. Strictly opt-in (`experimentTelemetryOptIn && !analyticsOptOut`).
 * 4. Automated guardrail evaluation: halts any variant that raises music-off rate,
 *    user distraction/complaint rate, or lowers reading completion beyond thresholds.
 * 5. Optional 1-tap focus/calm ratings + Epic/Scripture-only comprehension micro-quizzes
 *    (never interrupting pure devotional Padavali contemplation).
 */

import type {
  ExperimentArmSpec,
  MusicExperimentSpec,
  UserMusicPreferences,
} from '../types/music';
import { isMusicApiUnavailable, markMusicApiStatus } from './musicApiClient';
import { getMusicPreferencesSync } from './musicPreferences';

const SUBJECT_STORAGE_KEY = 'vrindopnisad_music_experiment_subject_v1';
const ASSIGNMENTS_STORAGE_KEY = 'vrindopnisad_music_experiment_assignments_v1';

export const PRE_REGISTERED_EXPERIMENTS: MusicExperimentSpec[] = [
  {
    id: 'exp-h1-reading-drone-vs-silence',
    slug: 'reading-drone-vs-silence',
    title: 'H1: Beatless Tanpura Drone vs. Silence in Reading Mode',
    hypothesis:
      'Optional beatless Tanpura drone (-22 LUFS) maintains chapter completion and micro-quiz comprehension within non-inferiority bounds of Silence while improving opt-in calm ratings.',
    evidenceFeatureKey: 'reading_silence_first',
    arms: [
      { id: 'silence_control', label: 'Silence (Control)', weight: 0.5, isControl: true },
      { id: 'beatless_drone_opt_in', label: 'Opt-in Beatless Drone (-22 LUFS)', weight: 0.5 },
    ],
    guardrails: {
      maxMusicOffRateDelta: 0.15,
      maxComplaintRate: 0.03,
      maxCompletionDrop: 0.08,
      minSamplePerArm: 100,
    },
    status: 'running',
    startedAt: '2026-12-08T00:00:00Z',
  },
  {
    id: 'exp-h2-lufs-15-vs-18-ducking',
    slug: 'lufs-15-vs-18-ducking',
    title: 'H2: 15 LU + 1–4 kHz Carving vs. 18 LU Ducking vs. Silence',
    hypothesis:
      '15 LU separation paired with 1–4 kHz vocal carving achieves equivalent speech-clarity ratings and no rise in Clear Voice overrides compared to 18 LU.',
    evidenceFeatureKey: 'lufs_ducking_carving',
    arms: [
      { id: 'silence_control', label: 'Voice Only / Silence (Control)', weight: 0.34, isControl: true },
      { id: 'duck_15lu_carve', label: '15 LU + 1–4 kHz Carve', weight: 0.33, config: { targetLu: 15 } },
      { id: 'duck_18lu_carve', label: '18 LU + 1–4 kHz Carve', weight: 0.33, config: { targetLu: 18 } },
    ],
    guardrails: {
      maxMusicOffRateDelta: 0.15,
      maxComplaintRate: 0.03,
      maxCompletionDrop: 0.08,
      minSamplePerArm: 100,
    },
    status: 'running',
    startedAt: '2026-12-08T00:00:00Z',
  },
  {
    id: 'exp-h3-prahar-matching',
    slug: 'ashtayama-prahar-matching',
    title: 'H3: Traditional Ashtayama Prahar Matching vs. Fixed Calm vs. Silence',
    hypothesis:
      'Presenting traditional Ashtayama time-of-day raga suggestions raises listener satisfaction and 7-day return rate compared to fixed neutral calm beds.',
    evidenceFeatureKey: 'raga_prahar_timing',
    arms: [
      { id: 'silence_control', label: 'Silence (Control)', weight: 0.34, isControl: true },
      { id: 'traditional_prahar', label: 'Traditional Ashtayama Prahar', weight: 0.33 },
      { id: 'fixed_calm_bed', label: 'Fixed Neutral Calm Bed', weight: 0.33 },
    ],
    guardrails: {
      maxMusicOffRateDelta: 0.15,
      maxComplaintRate: 0.03,
      maxCompletionDrop: 0.08,
      minSamplePerArm: 100,
    },
    status: 'running',
    startedAt: '2026-12-08T00:00:00Z',
  },
  {
    id: 'exp-h4-breath-pacer-01hz',
    slug: 'breath-pacer-01hz-chanting',
    title: 'H4: Breath-Paced 0.1 Hz Stanza Guide vs. Standard vs. Silence',
    hypothesis:
      'Optional 10-second (~6 breaths/min) visual breathing guide aligned to stanzas raises calm self-ratings and recitation completion on Stotras and Padavali.',
    evidenceFeatureKey: 'breath_paced_chanting',
    arms: [
      { id: 'silence_control', label: 'Silent Reading (Control)', weight: 0.34, isControl: true },
      { id: 'standard_highlight', label: 'Audio Highlight Only', weight: 0.33 },
      { id: 'breath_pacer_10s', label: 'Audio + 10s Breath Guide', weight: 0.33 },
    ],
    guardrails: {
      maxMusicOffRateDelta: 0.15,
      maxComplaintRate: 0.03,
      maxCompletionDrop: 0.08,
      minSamplePerArm: 100,
    },
    status: 'running',
    startedAt: '2026-12-08T00:00:00Z',
  },
  {
    id: 'exp-h5-adaptive-stems-thinning',
    slug: 'adaptive-stems-thinning',
    title: 'H5: Adaptive 5-Stem Reading Thinning vs. Static Loop vs. Silence',
    hypothesis:
      'Thinning melody and pad stems dynamically during active reading lowers music-off rate compared to static instrumental loops.',
    evidenceFeatureKey: 'adaptive_stems',
    arms: [
      { id: 'silence_control', label: 'Silence (Control)', weight: 0.34, isControl: true },
      { id: 'static_instrumental', label: 'Static Instrumental Loop', weight: 0.33 },
      { id: 'adaptive_stems_5ch', label: 'Adaptive 5-Stem Mixer', weight: 0.33 },
    ],
    guardrails: {
      maxMusicOffRateDelta: 0.15,
      maxComplaintRate: 0.03,
      maxCompletionDrop: 0.08,
      minSamplePerArm: 100,
    },
    status: 'draft',
  },
];

export interface ExperimentArmStats {
  armId: string;
  sessions: number;
  completions: number;
  musicOffEvents: number;
  skipEvents: number;
  complaints: number;
  calmRatingSum: number;
  calmRatingCount: number;
  focusRatingSum: number;
  focusRatingCount: number;
  quizCorrect: number;
  quizTotal: number;
}

export interface GuardrailEvaluationResult {
  shouldHalt: boolean;
  haltedArms: string[];
  reasons: string[];
  sufficientSample: boolean;
}

/**
 * Mandatory Experiment Policy Validator (Part B):
 * Rejects any experiment lacking a `silence_control` arm, pre-registered hypothesis, or guardrails.
 */
export function validateExperimentSpec(spec: Partial<MusicExperimentSpec>): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!spec.id || !spec.title) errors.push('Experiment requires id and title.');
  if (!spec.hypothesis || spec.hypothesis.trim().length < 15) {
    errors.push('Pre-registered hypothesis (>= 15 chars) is mandatory.');
  }
  if (!spec.evidenceFeatureKey) {
    errors.push('Experiment must link to a registered docs/evidence.md feature key.');
  }
  const arms = Array.isArray(spec.arms) ? spec.arms : [];
  if (arms.length < 2) {
    errors.push('Experiment must have at least 2 arms (including silence_control).');
  }
  const controlArm = arms.find((a) => a.id === 'silence_control');
  if (!controlArm) {
    errors.push('Mandatory silence_control arm is missing.');
  } else if (controlArm.weight < 0.25) {
    errors.push('silence_control arm weight must be at least 0.25 (25% minimum allocation).');
  }
  const totalWeight = arms.reduce((sum, a) => sum + (Number.isFinite(a.weight) ? a.weight : 0), 0);
  if (Math.abs(totalWeight - 1.0) > 0.02) {
    errors.push(`Arm weights must sum to 1.0 (got ${totalWeight.toFixed(2)}).`);
  }
  if (!spec.guardrails || spec.guardrails.maxComplaintRate <= 0 || spec.guardrails.maxMusicOffRateDelta <= 0) {
    errors.push('Guardrail stop thresholds (maxMusicOffRateDelta, maxComplaintRate) are mandatory.');
  }
  return { valid: errors.length === 0, errors };
}

/**
 * Deterministic 32-bit FNV-1a hash normalized to [0, 1) for stable zero-flicker arm bucketing.
 */
export function fnv1aNormalized(seed: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return ((hash >>> 0) % 100000) / 100000;
}

export function assignExperimentArm(
  experiment: MusicExperimentSpec,
  subjectId: string
): ExperimentArmSpec | null {
  if (!validateExperimentSpec(experiment).valid) return null;
  if (experiment.status === 'halted_guardrail') {
    return experiment.arms.find((a) => a.id === 'silence_control') || null;
  }
  const bucket = fnv1aNormalized(`${experiment.id}:${subjectId}`);
  let cursor = 0;
  for (const arm of experiment.arms) {
    cursor += arm.weight;
    if (bucket < cursor) return arm;
  }
  return experiment.arms[experiment.arms.length - 1] || null;
}

/**
 * Evaluates live arm metrics against pre-registered stop guardrails.
 * Any treatment arm violating music-off delta, complaint ceiling, or completion drop triggers auto-halt.
 */
export function evaluateExperimentGuardrails(
  experiment: MusicExperimentSpec,
  statsByArm: Record<string, ExperimentArmStats>
): GuardrailEvaluationResult {
  const control = statsByArm['silence_control'];
  const minN = Math.max(1, experiment.guardrails.minSamplePerArm || 100);
  if (!control || control.sessions < minN) {
    return { shouldHalt: false, haltedArms: [], reasons: [], sufficientSample: false };
  }

  const controlMusicOffRate = control.musicOffEvents / Math.max(1, control.sessions);
  const controlCompletionRate = control.completions / Math.max(1, control.sessions);
  const haltedArms: string[] = [];
  const reasons: string[] = [];

  for (const arm of experiment.arms) {
    if (arm.id === 'silence_control') continue;
    const st = statsByArm[arm.id];
    if (!st || st.sessions < minN) continue;

    const musicOffRate = st.musicOffEvents / st.sessions;
    const complaintRate = st.complaints / st.sessions;
    const completionRate = st.completions / st.sessions;

    const musicOffDelta =
      controlMusicOffRate > 0 ? (musicOffRate - controlMusicOffRate) / controlMusicOffRate : musicOffRate;
    const completionDrop = controlCompletionRate - completionRate;

    if (complaintRate > experiment.guardrails.maxComplaintRate) {
      haltedArms.push(arm.id);
      reasons.push(
        `Arm "${arm.id}" complaint rate ${(complaintRate * 100).toFixed(1)}% exceeded guardrail ${(experiment.guardrails.maxComplaintRate * 100).toFixed(1)}%.`
      );
    } else if (musicOffDelta > experiment.guardrails.maxMusicOffRateDelta) {
      haltedArms.push(arm.id);
      reasons.push(
        `Arm "${arm.id}" music-off delta +${(musicOffDelta * 100).toFixed(1)}% exceeded guardrail +${(experiment.guardrails.maxMusicOffRateDelta * 100).toFixed(1)}%.`
      );
    } else if (completionDrop > experiment.guardrails.maxCompletionDrop) {
      haltedArms.push(arm.id);
      reasons.push(
        `Arm "${arm.id}" completion dropped ${(completionDrop * 100).toFixed(1)}% vs silence_control (max ${(experiment.guardrails.maxCompletionDrop * 100).toFixed(1)}%).`
      );
    }
  }

  return {
    shouldHalt: haltedArms.length > 0,
    haltedArms,
    reasons,
    sufficientSample: true,
  };
}

/**
 * Experiment Ethics Guard (Review Pass Item 5):
 * Experiments MUST NEVER override an explicit user music choice!
 * A user is only eligible for active experiment assignment when:
 *   1. They explicitly joined the listening study (`experimentTelemetryOptIn === true` and `!analyticsOptOut`), AND
 *   2. If they already made an explicit music on/off or profile choice (`hasExplicitMusicChoice === true`),
 *      their chosen playback state is strictly preserved (never forced into silence or forced into sound).
 */
export function canExperimentControlDefaultAudio(prefs: Partial<UserMusicPreferences>): boolean {
  if (!prefs.experimentTelemetryOptIn || prefs.analyticsOptOut) return false;
  if (prefs.hasExplicitMusicChoice) return false;
  if (prefs.musicEnabled === true || prefs.voiceOnly === true) return false;
  return true;
}

export function resolveExperimentAudioDecision(
  experiment: MusicExperimentSpec,
  subjectId: string,
  prefs: Partial<UserMusicPreferences>
): {
  arm: ExperimentArmSpec | null;
  respectUserOverride: boolean;
  effectiveMusicEnabled: boolean;
} {
  const userChose = Boolean(prefs.hasExplicitMusicChoice || prefs.musicEnabled || prefs.voiceOnly);
  const currentEnabled = Boolean(prefs.musicEnabled && !prefs.voiceOnly);
  if (!prefs.experimentTelemetryOptIn || prefs.analyticsOptOut) {
    return { arm: null, respectUserOverride: true, effectiveMusicEnabled: currentEnabled };
  }
  const arm = assignExperimentArm(experiment, subjectId);
  if (userChose) {
    // User explicitly turned music on or off -> NEVER let silence_control or treatment override their choice!
    return {
      arm,
      respectUserOverride: true,
      effectiveMusicEnabled: currentEnabled,
    };
  }
  return {
    arm,
    respectUserOverride: false,
    effectiveMusicEnabled: arm?.id === 'silence_control' ? false : currentEnabled,
  };
}

export function getOrCreateAnonymousSubjectId(): string | null {
  if (typeof window === 'undefined') return null;
  const prefs = getMusicPreferencesSync();
  if (!prefs.experimentTelemetryOptIn || prefs.analyticsOptOut) return null;
  try {
    let existing = window.localStorage.getItem(SUBJECT_STORAGE_KEY);
    if (!existing) {
      existing = `subj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      window.localStorage.setItem(SUBJECT_STORAGE_KEY, existing);
    }
    return existing;
  } catch {
    return null;
  }
}

export function getActiveExperimentAssignment(experimentId: string): { experimentId: string; armId: string } | null {
  const subjectId = getOrCreateAnonymousSubjectId();
  if (!subjectId) return null;
  const exp = PRE_REGISTERED_EXPERIMENTS.find((e) => e.id === experimentId && e.status === 'running');
  if (!exp) return null;
  const arm = assignExperimentArm(exp, subjectId);
  if (!arm) return null;
  try {
    const raw = window.localStorage.getItem(ASSIGNMENTS_STORAGE_KEY);
    const map = raw ? JSON.parse(raw) : {};
    map[experimentId] = arm.id;
    window.localStorage.setItem(ASSIGNMENTS_STORAGE_KEY, JSON.stringify(map));
  } catch {}
  return { experimentId, armId: arm.id };
}

/**
 * Optional comprehension micro-quizzes are strictly scoped to Epic/Scripture study surfaces
 * so pure devotional Padavali contemplation is never interrupted.
 */
export function isSurfaceEligibleForMicroQuiz(surface: string | undefined): boolean {
  return surface === 'epic' || surface === 'guide';
}

export async function recordExperimentMetric(payload: {
  experimentId: string;
  eventType: 'session_end' | 'focus_rating' | 'calm_rating' | 'micro_quiz' | 'music_off' | 'skip' | 'complaint';
  value?: number;
  surface?: string;
  readingMode?: boolean;
}): Promise<boolean> {
  if (typeof window === 'undefined' || isMusicApiUnavailable()) return false;
  const assignment = getActiveExperimentAssignment(payload.experimentId);
  if (!assignment) return false;
  try {
    const res = await fetch('/api/music/experiments/metrics', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        armId: assignment.armId,
        subjectHash: getOrCreateAnonymousSubjectId(),
      }),
      keepalive: true,
    });
    markMusicApiStatus(res.status);
    return res.ok;
  } catch {
    return false;
  }
}
