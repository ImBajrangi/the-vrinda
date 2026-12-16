/**
 * Vrindopnishad In-House Music System — Canonical Domain Models
 * Strictly enforces copyright/licensing metadata, multi-bitrate delivery,
 * hierarchical content-to-music rules, and deterministic audio FSM typing.
 */

export type MusicLicenseType =
  | 'original'
  | 'cc0'
  | 'cc-by'
  | 'royalty-free-commercial'
  | 'commissioned';

export type MusicMood =
  | 'devotional'
  | 'meditation'
  | 'morning'
  | 'evening'
  | 'kirtan'
  | 'focus'
  | 'night'
  | 'peaceful';

export type AshtayamaPraharSlot =
  | 'mangala'
  | 'shringar'
  | 'gwal'
  | 'rajbhog'
  | 'utthapan'
  | 'bhog'
  | 'sandhya'
  | 'shayan';

export type MusicPublicationStatus = 'draft' | 'published';

export type EvidenceTag = 'RESEARCH-SUPPORTED' | 'TRADITIONAL' | 'EXPERIMENTAL';

export type SoundProfile = 'calm' | 'focus' | 'devotional_uplift' | 'sleep';

export type LoopCodec = 'opus' | 'ogg' | 'wav' | 'procedural' | 'aac' | 'mp3';

export type ReferencePitchHz = 432 | 440;

export type ChromaticSaKey = 'C' | 'C#' | 'D' | 'D#' | 'E' | 'F' | 'F#' | 'G' | 'G#' | 'A' | 'A#' | 'B';

export type StemChannelName = 'drone' | 'pad' | 'ambience' | 'soft_melody' | 'pulse';

export interface TrackStemsSpec {
  drone?: string;
  pad?: string;
  ambience?: string;
  soft_melody?: string;
  pulse?: string;
  procedural?: boolean;
}

export interface ContentMoodVector {
  id: string;
  scopeLevel: 'grantha' | 'chapter' | 'stanza_range' | 'content_item';
  granthaId?: string;
  chapterId?: string;
  contentId?: string;
  stanzaStart?: number;
  stanzaEnd?: number;
  /** Normalized 0..1 emotional dimensions set by scholars/editors (never unreviewed AI). */
  vector: {
    calm: number;
    devotion: number;
    contemplation: number;
    reverence: number;
    energy: number;
  };
  reviewStatus: 'draft' | 'scholar_reviewed';
  createdBy?: string;
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface BreathSegmentCue {
  stanzaIndex: number;
  lineIndex?: number;
  inhaleSec: number;
  exhaleSec: number;
  pauseSec?: number;
  label?: string;
}

export interface WordTimingCue {
  stanzaIndex: number;
  wordIndex: number;
  word: string;
  startSec: number;
  endSec: number;
}

export interface NarrationAudioMetadata {
  padId: string;
  integratedLufs: number;
  truePeakDbtp?: number;
  durationSec?: number;
  wordTimings?: WordTimingCue[];
  breathSegments?: BreathSegmentCue[];
  updatedAt?: string;
}

export interface ExperimentArmSpec {
  id: string;
  label: string;
  weight: number;
  isControl?: boolean;
  config?: Record<string, unknown>;
}

export interface ExperimentGuardrailSpec {
  maxMusicOffRateDelta: number;
  maxComplaintRate: number;
  maxCompletionDrop: number;
  minSamplePerArm: number;
}

export interface MusicExperimentSpec {
  id: string;
  slug: string;
  title: string;
  hypothesis: string;
  evidenceFeatureKey: string;
  arms: ExperimentArmSpec[];
  guardrails: ExperimentGuardrailSpec;
  status: 'draft' | 'running' | 'halted_guardrail' | 'concluded';
  conclusionSummary?: string;
  startedAt?: string;
  endedAt?: string;
}

export interface BiometricReading {
  heartRateBpm?: number;
  rmssdMs?: number;
  breathingBpm?: number;
  source: 'web-bluetooth' | 'manual';
  timestampMs: number;
}

export interface MusicAudioVariant {
  opus?: string;
  aac?: string;
  mp3?: string;
  kbps: number;
  bytes?: number;
}

export interface MusicAudioVariants {
  low?: MusicAudioVariant;
  standard?: MusicAudioVariant;
  high?: MusicAudioVariant;
}

/**
 * Built-in original Web Audio acoustic synthesis recipe (0 KB download,
 * seamless sample-accurate continuous ambient playback when no R2 audio file is attached).
 */
export interface MusicSynthesisPreset {
  kind:
    | 'tanpura-bansuri'
    | 'tanpura-deep'
    | 'venu-yamuna'
    | 'sandhya-choir'
    | 'kirtan-pulse'
    | 'shayan-drone'
    | 'ensemble-sitar-tabla'
    | 'ensemble-harmonium-dholak'
    | 'ensemble-shehnai-tabla'
    | 'ensemble-guitar-flute';
  baseHz: number;
  ragaName: string;
  semitones: number[];
  droneRatio: number;
  warmthCutoffHz: number;
  phraseIntervalSec: number;
  shimmerLevel: number;
}

export interface MusicTrack {
  id: string;
  slug: string;
  title: string;
  titleDevanagari: string;
  artist: string;
  album: string;
  durationSec: number;
  mood: MusicMood;
  raga?: string;
  instruments: string[];
  tempoBpm?: number;
  language: string;
  deityTheme?: string;
  tags: string[];
  loopable: boolean;
  loopStartSec?: number;
  loopEndSec?: number;
  /** Integrated loudness in LUFS (ITU-R BS.1770 / EBU R128, normalized toward -18 LUFS). */
  loudnessLufs: number;
  /** Psychoacoustic arousal score 0..1 (measured from audio features at ingest; NULL = unrated -> excluded from reading mode). */
  arousalScore?: number | null;
  /** Psychoacoustic predictability score 0..1 (measured from audio features at ingest; NULL = unrated -> excluded from reading mode). */
  predictabilityScore?: number | null;
  /** True if track contains sung vocals, lyrics, or spoken words (NULL = unrated -> excluded from reading mode). */
  hasLyrics?: boolean | null;
  /** True if track contains an explicit rhythmic percussion/beat pulse (NULL = unrated -> excluded from reading mode). */
  hasRhythmicPulse?: boolean | null;
  /** Listening/reading profile classification (`devotional_uplift` is strictly listening-only). */
  soundProfile?: SoundProfile;
  /** Reference concert pitch in Hz (432 or 440 — aesthetic preference, zero medical claims). */
  referencePitchHz?: ReferencePitchHz;
  /** Primary gapless loop codec (`mp3` is rejected for published `loopable` ambient beds). */
  loopCodec?: LoopCodec;
  /** Optional 5-stem breakdown for adaptive mixing. */
  stems?: TrackStemsSpec;
  /** Evidence policy classification. */
  evidenceTag?: EvidenceTag;
  /** Cultural & ethical AI-vocal safeguard: never allow unlabeled AI vocal chanting of sacred text. */
  containsAiVocals?: boolean;
  aiVocalApprovedBy?: string;
  aiVocalDisclosureLabel?: string;
  albumId?: string;
  albumSlug?: string;
  trackNumber?: number;
  taal?: string;
  editionBadge?: string;
  collectionCategory?: 'album' | 'ambient';
  linkedPadSlugs?: string[];
  linkedGranthaId?: string;
  lyricsDevanagari?: string[];
  audioVariants: MusicAudioVariants;
  synthesisPreset?: MusicSynthesisPreset;
  coverArtUrl: string;
  licenseType: MusicLicenseType;
  licenseSource: string;
  rightsHolder: string;
  licenseUrl?: string;
  status: MusicPublicationStatus;
  isDefaultFallback?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface PublishedMusicAlbum {
  id: string;
  slug: string;
  title: string;
  titleDevanagari: string;
  subtitle: string;
  description: string;
  accentHex: string;
  accentBgLight: string;
  accentBgDark: string;
  coverArtUrl: string;
  heroBannerUrl?: string;
  releaseYear: number;
  eraTag: string;
  ragaSummary: string;
  trackIds: string[];
  featuredTrackId: string;
}

export type MusicPlaylistKind = 'system' | 'admin' | 'user';

export interface MusicPlaylist {
  id: string;
  slug: string;
  title: string;
  titleDevanagari: string;
  description?: string;
  kind: MusicPlaylistKind;
  ownerId?: string;
  mood?: MusicMood;
  praharSlot?: AshtayamaPraharSlot;
  coverArtUrl: string;
  trackIds: string[];
  status: MusicPublicationStatus;
  createdAt?: string;
  updatedAt?: string;
}

export type MappingScopeLevel =
  | 'platform_default'
  | 'prahar'
  | 'mood_tag'
  | 'category'
  | 'grantha'
  | 'chapter'
  | 'stanza_range'
  | 'content_item';

export type ContentEntityType =
  | 'pad'
  | 'epic_verse'
  | 'grantha'
  | 'ritual'
  | 'story'
  | 'bio'
  | 'place'
  | 'guide'
  | 'dhyana'
  | 'home';

export interface ContentMusicMapping {
  id: string;
  name: string;
  scopeLevel: MappingScopeLevel;
  category?: string;
  granthaId?: string;
  chapterId?: string;
  contentType?: ContentEntityType;
  contentId?: string;
  stanzaStart?: number;
  stanzaEnd?: number;
  matchMood?: MusicMood;
  matchRaga?: string;
  matchTags?: string[];
  praharSlot?: AshtayamaPraharSlot;
  trackId?: string;
  playlistId?: string;
  /** When true, strictly suppresses background music on this sacred content. */
  isSilent: boolean;
  priority: number;
  version: number;
  status: 'draft' | 'published' | 'archived';
  updatedAt?: string;
}

export interface ContentMusicContext {
  surface: 'home' | 'music' | 'padavali' | 'dedicated' | 'epic' | 'ritual' | 'story' | 'bio' | 'place' | 'guide' | 'dhyana';
  category?: string;
  granthaId?: string;
  chapterId?: string;
  contentType?: ContentEntityType;
  contentId?: string;
  stanzaIndex?: number;
  raga?: string;
  moodHint?: MusicMood;
  tags?: string[];
  praharSlot?: AshtayamaPraharSlot;
  isExplicitSilent?: boolean;
}

export interface MusicRuleResolution {
  source:
    | 'silent_rule'
    | 'user_locked'
    | 'content_item'
    | 'stanza_range'
    | 'chapter'
    | 'grantha'
    | 'category'
    | 'mood_raga_tag'
    | 'prahar'
    | 'platform_default'
    | 'none';
  isSilent: boolean;
  mappingId?: string;
  mappingName?: string;
  playlistId?: string;
  trackId?: string;
  trackPoolIds: string[];
  reason: string;
  evidenceTag?: EvidenceTag;
  basisLabel?: string;
  filteredOutForReadingCount?: number;
}

export type MusicEngineState =
  | 'IDLE'
  | 'LOADING'
  | 'READY'
  | 'PLAYING'
  | 'CROSSFADING'
  | 'PAUSED'
  | 'BUFFERING'
  | 'RETRYING'
  | 'STOPPED'
  | 'ERROR';

export interface SleepTimerSnapshot {
  active: boolean;
  paused?: boolean;
  mode: 'off' | 'minutes' | 'end-of-track';
  totalMinutes: number;
  remainingSec: number;
  remainingMs?: number;
  endsAt: number | null;
  fadeSec?: number;
  fadingOut: boolean;
}

export interface UserMusicPreferences {
  musicEnabled: boolean;
  /** Quiet reading default (0..1 linear slider mapped perceptually). */
  musicVolume: number;
  narrationVolume: number;
  effectsVolume: number;
  voiceOnly: boolean;
  /** Auto-ducking attenuation in dB (legacy fallback; v2 computes from ITU-R BS.1770 LUFS target). */
  duckingDb: number;
  /** Target loudness separation below narration in LU (default 15 LU, clamped >= 10 LU unless explicitly overridden). */
  targetDuckingLu: number;
  /** Explicit user override allowing separation below 10 LU. */
  allowDuckingOverride: boolean;
  /** WCAG 1.4.7 Level AAA Clear Voice accessibility mode (>= 20 dB speech-over-music separation). */
  clearVoiceMode: boolean;
  /** Bluetooth / wireless audio output compensation in milliseconds (-300..+400 ms). */
  bluetoothOffsetMs: number;
  /** Active listening/reading sound profile (`devotional_uplift` automatically switches to calm/focus when reading). */
  soundProfile: SoundProfile;
  /** Concert pitch tuning preference (432 Hz or 440 Hz — aesthetic preference only, no medical claims). */
  tuningHz: ReferencePitchHz;
  /** User-selected vocal Sa for the chromatic 12-Sa tanpura/drone generator. */
  tanpuraSa: ChromaticSaKey;
  /** Breath-paced chanting guide (~6 breaths/min, relaxation practice). */
  breathPacerEnabled: boolean;
  /** Breath pacer tempo (5.0 - 7.0 breaths/min; 6.0 = 10s cycle / 0.1 Hz). */
  breathBpm: number;
  /** Optional gentle pink-noise layer during Sleep mode (always paired with 20-40 min fade timer). */
  sleepPinkNoise: boolean;
  /** Sleep fade-out duration in minutes (20-40 min). */
  sleepFadeMinutes: number;
  /** Experimental opt-in (off by default): 5-stem adaptive mixer. */
  adaptiveStemsEnabled: boolean;
  /** Experimental opt-in (off by default): Binaural beats lab (requires headphones). */
  experimentalBinauralOptIn: boolean;
  /** Experimental opt-in (off by default): Local-only biometric adaptation (HRV/breathing). */
  experimentalBiometricsOptIn: boolean;
  /** Opt-in for anonymous A/B experiment participation & 1-tap ratings. */
  experimentTelemetryOptIn: boolean;
  /** True once user has explicitly turned music on/off or selected a track/profile (experiments NEVER override explicit choice). */
  hasExplicitMusicChoice?: boolean;
  /** Crossfade duration in seconds (0..8). */
  crossfadeSec: number;
  /** Auto-pause ambient reading music after N minutes of inactivity (0 = disabled). */
  idlePauseMinutes: number;
  /** Pause ambient music when browser tab becomes hidden (false allows lock-screen playback). */
  pauseOnTabHide: boolean;
  /** Use Vrindavan Ashtayama time-of-day suggestions when no specific scripture mapping exists. */
  useTimeOfDay: boolean;
  /** Prefer 64kbps audio variant & disable next-track prefetch on metered/slow links. */
  dataSaver: boolean;
  /** Opt-out switch specifically for anonymous music usage metrics. */
  analyticsOptOut: boolean;
  preferredMoods: MusicMood[];
  favoriteTrackIds: string[];
  recentTrackIds: string[];
  lastTrackId: string | null;
  lastPlaylistId: string | null;
  lastPositionSec: number;
  readingPromptDismissed: boolean;
  loopMode: 'playlist' | 'track';
  userPlaylists: MusicPlaylist[];
  updatedAt: number;
}

export interface MusicCatalogBundle {
  version: string;
  tracks: MusicTrack[];
  playlists: MusicPlaylist[];
  mappings: ContentMusicMapping[];
  fetchedAt: number;
  source: 'builtin' | 'edge' | 'draft-preview';
}

export interface MusicEngineSnapshot {
  state: MusicEngineState;
  activeDeck: 'A' | 'B';
  currentTrack: MusicTrack | null;
  activePlaylistId: string | null;
  queueTrackIds: string[];
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  autoplayBlocked?: boolean;
  isBuffering: boolean;
  isDucked: boolean;
  isPinkNoiseActive?: boolean;
  activeDuckingAttenuationDb: number;
  effectiveLoudnessSeparationLu: number;
  activeNarrationLufs: number;
  isReadingModeContext: boolean;
  activeSoundProfile: SoundProfile;
  hardwareOutputLatencyMs: number;
  isMuted: boolean;
  isSilentContext: boolean;
  isOfflineTrack: boolean;
  usingWebAudio: boolean;
  audioContextState?: 'unavailable' | 'suspended' | 'running' | 'interrupted' | 'closed';
  activeBitrateKbps: number | null;
  userLockedTrack: boolean;
  suggestedResolution: MusicRuleResolution | null;
  lastResolution: MusicRuleResolution | null;
  sleepTimer: SleepTimerSnapshot;
  retryAttempt: number;
  errorMessage: string | null;
  preferences: UserMusicPreferences;
}

export interface MusicAnalyticsSummary {
  totalPlays: number;
  totalListenMinutes: number;
  totalSkips: number;
  skipRatePct: number;
  topTracks: Array<{ trackId: string; title: string; plays: number; listenMinutes: number; skips: number }>;
  topPlaylists: Array<{ playlistId: string; title: string; plays: number }>;
  unlicensedDraftCount: number;
}

export function validateTrackLicense(track: Partial<MusicTrack>): { valid: boolean; missingFields: string[] } {
  const missing: string[] = [];
  const validTypes: MusicLicenseType[] = [
    'original',
    'cc0',
    'cc-by',
    'royalty-free-commercial',
    'commissioned',
  ];
  if (!track.licenseType || !validTypes.includes(track.licenseType)) {
    missing.push('licenseType');
  }
  if (!track.licenseSource || !track.licenseSource.trim()) {
    missing.push('licenseSource');
  }
  if (!track.rightsHolder || !track.rightsHolder.trim()) {
    missing.push('rightsHolder');
  }
  return { valid: missing.length === 0, missingFields: missing };
}

/**
 * Reading Mode Fail-Closed Science Gate (A1):
 * - FAIL-CLOSED: Any track with unrated (`null` or `undefined`) `hasLyrics`, `hasRhythmicPulse`,
 *   `arousalScore`, or `predictabilityScore` is strictly EXCLUDED from reading mode.
 * - Note on thresholds: `READING_MODE_MAX_AROUSAL = 0.35` and `READING_MODE_MIN_PREDICTABILITY = 0.70`
 *   are platform engineering heuristics computed from objective ingest audio features (RMS crest,
 *   spectral centroid, onset density, frame-to-frame spectral flux variance), subject to ongoing
 *   blind listening-panel calibration rather than fixed constants from external papers.
 */
export const READING_MODE_MAX_AROUSAL = 0.35;
export const READING_MODE_MIN_PREDICTABILITY = 0.7;

export const GAPLESS_SAFE_LOOP_CODECS: ReadonlySet<LoopCodec> = new Set([
  'opus',
  'ogg',
  'wav',
  'procedural',
]);

export function isTrackEligibleForReadingMode(track: Partial<MusicTrack>): {
  eligible: boolean;
  reasons: string[];
} {
  const reasons: string[] = [];
  const lang = String(track.language || '').trim().toLowerCase();

  // FAIL-CLOSED checks: unrated tracks (null/undefined) never pass into reading mode
  if (typeof track.hasLyrics !== 'boolean') {
    reasons.push('unrated_lyrics_flag');
  } else if (track.hasLyrics === true) {
    reasons.push('contains_lyrics');
  }

  if (lang && lang !== 'instrumental' && lang !== 'none' && lang !== 'n/a') {
    reasons.push('non_instrumental_language');
  }

  if (typeof track.hasRhythmicPulse !== 'boolean') {
    reasons.push('unrated_pulse_flag');
  } else if (track.hasRhythmicPulse === true) {
    reasons.push('has_rhythmic_pulse');
  }

  if (track.soundProfile === 'devotional_uplift' || track.mood === 'kirtan') {
    reasons.push('listening_only_profile');
  }

  if (typeof track.arousalScore !== 'number' || !Number.isFinite(track.arousalScore)) {
    reasons.push('unrated_arousal_score');
  } else if (track.arousalScore > READING_MODE_MAX_AROUSAL) {
    reasons.push(`arousal_above_${READING_MODE_MAX_AROUSAL}`);
  }

  if (typeof track.predictabilityScore !== 'number' || !Number.isFinite(track.predictabilityScore)) {
    reasons.push('unrated_predictability_score');
  } else if (track.predictabilityScore < READING_MODE_MIN_PREDICTABILITY) {
    reasons.push(`predictability_below_${READING_MODE_MIN_PREDICTABILITY}`);
  }

  if (!validateTrackLicense(track).valid) {
    reasons.push('missing_license');
  }
  return { eligible: reasons.length === 0, reasons };
}

/**
 * Gapless Codec Guard (Part C):
 * Both MP3 (528-1105 sample LAME delay) and AAC (1024-2112 sample priming frames) introduce
 * encoder padding that can cause audible micro-gaps or clicks on loop boundaries across browsers.
 * Published `loopable` ambient beds MUST declare `loopCodec` in ('opus', 'ogg', 'wav', 'procedural')
 * and provide an Opus/OGG/WAV stream or procedural synthesis recipe.
 */
export function validateTrackGaplessCodec(track: Partial<MusicTrack>): { valid: boolean; reason?: string } {
  if (!track.loopable) return { valid: true };
  if (!track.loopCodec || !GAPLESS_SAFE_LOOP_CODECS.has(track.loopCodec)) {
    return {
      valid: false,
      reason:
        'Published loopable ambient tracks must specify a gapless-safe loopCodec (opus, ogg, wav, or procedural); MP3 and AAC are blocked due to encoder padding.',
    };
  }
  const variants = track.audioVariants || {};
  const tiers = [variants.low, variants.standard, variants.high].filter(Boolean);
  if (tiers.length > 0 && !track.synthesisPreset && track.loopCodec !== 'procedural') {
    const hasOpusOrGapless = tiers.some((v) => Boolean(v?.opus));
    if (!hasOpusOrGapless && track.loopCodec !== 'wav') {
      return {
        valid: false,
        reason: 'Loopable ambient tracks must include an Opus/OGG or WAV stream (MP3/AAC-only variants have encoder padding).',
      };
    }
  }
  return { valid: true };
}

/**
 * Cultural & Ethical AI-Vocal Guard (Part D):
 * Never allow AI-generated vocal chanting of sacred text without explicit approval & disclosure.
 */
export function validateTrackAiVocals(track: Partial<MusicTrack>): { valid: boolean; reason?: string } {
  if (!track.containsAiVocals) return { valid: true };
  if (!track.aiVocalApprovedBy || !track.aiVocalApprovedBy.trim()) {
    return { valid: false, reason: 'AI-generated sacred vocals require explicit scholar/admin approval.' };
  }
  if (!track.aiVocalDisclosureLabel || !track.aiVocalDisclosureLabel.trim()) {
    return { valid: false, reason: 'AI-generated sacred vocals require an explicit user-facing disclosure label.' };
  }
  return { valid: true };
}

export function validateTrackForPublish(track: Partial<MusicTrack>): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  const lic = validateTrackLicense(track);
  if (!lic.valid) {
    errors.push(`Missing required license fields: ${lic.missingFields.join(', ')}`);
  }
  const codec = validateTrackGaplessCodec(track);
  if (!codec.valid && codec.reason) errors.push(codec.reason);
  const ai = validateTrackAiVocals(track);
  if (!ai.valid && ai.reason) errors.push(ai.reason);
  if (track.soundProfile === 'focus') {
    if (
      track.hasLyrics !== false ||
      track.hasRhythmicPulse !== false ||
      typeof track.arousalScore !== 'number' ||
      typeof track.predictabilityScore !== 'number'
    ) {
      errors.push('Focus profile tracks must be explicitly rated and free of lyrics or rhythmic pulse.');
    }
  }
  return { valid: errors.length === 0, errors };
}
