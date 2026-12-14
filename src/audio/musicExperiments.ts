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

import { isMusicApiUnavailable, markMusicApiStatus } from './musicApiClient';
import { getMusicPreferencesSync } from './musicPreferences';
import {
  PRE_REGISTERED_EXPERIMENTS,
  assignExperimentArm,
  canExperimentControlDefaultAudio,
  evaluateExperimentGuardrails,
  fnv1aNormalized,
  resolveExperimentAudioDecision,
  validateExperimentSpec,
  type ExperimentArmStats,
  type GuardrailEvaluationResult,
} from './musicExperimentRules';

export {
  PRE_REGISTERED_EXPERIMENTS,
  assignExperimentArm,
  canExperimentControlDefaultAudio,
  evaluateExperimentGuardrails,
  fnv1aNormalized,
  resolveExperimentAudioDecision,
  validateExperimentSpec,
  type ExperimentArmStats,
  type GuardrailEvaluationResult,
};

const SUBJECT_STORAGE_KEY = 'vrindopnisad_music_experiment_subject_v1';
const ASSIGNMENTS_STORAGE_KEY = 'vrindopnisad_music_experiment_assignments_v1';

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
