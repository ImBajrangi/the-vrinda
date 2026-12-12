/**
 * User Music Preferences, Favorites, Recently Played & Personal Playlists Store
 *
 * - Guest users: Persisted locally in `localStorage` + IndexedDB (`idb-keyval`)
 *   with live cross-tab synchronization via `BroadcastChannel` + `storage` events.
 * - Authenticated users: Synced seamlessly across devices via `/api/music/preferences`
 *   (backed by Supabase `user_music_preferences` + `music_playlists` with RLS).
 */

import { isMusicApiUnavailable, markMusicApiStatus } from './musicApiClient';
import { get, set } from 'idb-keyval';
import type {
  ChromaticSaKey,
  MusicMood,
  MusicPlaylist,
  ReferencePitchHz,
  SoundProfile,
  UserMusicPreferences,
} from '../types/music';

export const MUSIC_PREFS_STORAGE_KEY = 'vrindopnisad_music_prefs_v1';
const MUSIC_SYNC_CHANNEL = 'vrindopnisad_music_sync';

export const DEFAULT_USER_MUSIC_PREFERENCES: UserMusicPreferences = {
  musicEnabled: false, // Silence-first reading default & strict autoplay compliance
  musicVolume: 0.48, // Serene yet clearly audible across iPhone/MacBook/Android speakers (ducked >= 15 LU under speech)
  narrationVolume: 0.95,
  effectsVolume: 0.45,
  voiceOnly: false,
  duckingDb: -15, // Legacy fallback aligned to >= 15 LU separation
  targetDuckingLu: 15.0, // AES ambience-under-speech target (>= 15 LU default, clamped >= 10 LU)
  allowDuckingOverride: false,
  clearVoiceMode: false, // WCAG 1.4.7 Level AAA (>= 20 dB) 1-tap accessibility toggle
  bluetoothOffsetMs: 0, // Calibrated wireless audio delay compensation (-300..+400 ms)
  soundProfile: 'calm', // Calm | Focus | Devotional Uplift (listening-only) | Sleep
  tuningHz: 440, // 432 Hz or 440 Hz aesthetic preference (no health claims)
  tanpuraSa: 'D', // Chromatic 12-Sa user-selectable vocal base note
  breathPacerEnabled: false, // Opt-in 10s (~6 bpm) relaxation guide
  breathBpm: 6.0, // Adjustable 5.0 - 7.0 breaths/min
  sleepPinkNoise: false, // Optional soft pink noise in Sleep mode (always timed fade)
  sleepFadeMinutes: 30, // Mandatory 20-40 min fade-out in Sleep mode
  adaptiveStemsEnabled: false, // Experimental opt-in, off by default
  experimentalBinauralOptIn: false, // Experimental opt-in, off by default
  experimentalBiometricsOptIn: false, // Experimental opt-in, off by default (local only)
  experimentTelemetryOptIn: false, // Explicit opt-in for A/B experiments & 1-tap ratings
  hasExplicitMusicChoice: false, // Set true once user explicitly picks music on/off or track/profile
  crossfadeSec: 3.0, // Configurable 0–8s equal-power crossfade
  idlePauseMinutes: 20, // Gentle idle pause in reading mode
  pauseOnTabHide: false, // Allows mobile lock-screen background playback
  useTimeOfDay: true, // Traditional Ashtayama Prahar suggestions
  dataSaver: false,
  analyticsOptOut: false,
  preferredMoods: ['devotional', 'peaceful'],
  favoriteTrackIds: [],
  recentTrackIds: [],
  lastTrackId: null,
  lastPlaylistId: null,
  lastPositionSec: 0,
  readingPromptDismissed: false,
  loopMode: 'playlist',
  userPlaylists: [],
  updatedAt: 0,
};

type PrefListener = (prefs: UserMusicPreferences) => void;

const listeners = new Set<PrefListener>();
let memoryPrefs: UserMusicPreferences | null = null;
let syncBound = false;
let broadcastChannel: BroadcastChannel | null = null;
const sourceTabId = `tab_${Math.random().toString(36).slice(2, 10)}`;
let cloudSyncTimer: ReturnType<typeof setTimeout> | null = null;

function clamp(v: number, min: number, max: number, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallback;
}

export function sanitizeMusicPreferences(raw: unknown): UserMusicPreferences {
  const base = { ...DEFAULT_USER_MUSIC_PREFERENCES };
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<UserMusicPreferences>;

  const validMoods: MusicMood[] = [
    'devotional',
    'meditation',
    'morning',
    'evening',
    'kirtan',
    'focus',
    'night',
    'peaceful',
  ];

  const validProfiles: SoundProfile[] = ['calm', 'focus', 'devotional_uplift', 'sleep'];
  const validSaKeys: ChromaticSaKey[] = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const allowOverride =
    typeof obj.allowDuckingOverride === 'boolean' ? obj.allowDuckingOverride : base.allowDuckingOverride;
  const rawTargetLu = clamp(obj.targetDuckingLu as number, allowOverride ? 4 : 10, 26, base.targetDuckingLu);
  const tuningHz: ReferencePitchHz = obj.tuningHz === 432 ? 432 : 440;

  return {
    musicEnabled: typeof obj.musicEnabled === 'boolean' ? obj.musicEnabled : base.musicEnabled,
    musicVolume: clamp(obj.musicVolume as number, 0, 1, base.musicVolume),
    narrationVolume: clamp(obj.narrationVolume as number, 0, 1, base.narrationVolume),
    effectsVolume: clamp(obj.effectsVolume as number, 0, 1, base.effectsVolume),
    voiceOnly: typeof obj.voiceOnly === 'boolean' ? obj.voiceOnly : base.voiceOnly,
    duckingDb: clamp(obj.duckingDb as number, -26, -4, base.duckingDb),
    targetDuckingLu: rawTargetLu,
    allowDuckingOverride: allowOverride,
    clearVoiceMode: typeof obj.clearVoiceMode === 'boolean' ? obj.clearVoiceMode : base.clearVoiceMode,
    bluetoothOffsetMs: Math.round(clamp(obj.bluetoothOffsetMs as number, -300, 400, base.bluetoothOffsetMs)),
    soundProfile: validProfiles.includes(obj.soundProfile as SoundProfile)
      ? (obj.soundProfile as SoundProfile)
      : base.soundProfile,
    tuningHz,
    tanpuraSa: validSaKeys.includes(obj.tanpuraSa as ChromaticSaKey)
      ? (obj.tanpuraSa as ChromaticSaKey)
      : base.tanpuraSa,
    breathPacerEnabled:
      typeof obj.breathPacerEnabled === 'boolean' ? obj.breathPacerEnabled : base.breathPacerEnabled,
    breathBpm: Number(clamp(obj.breathBpm as number, 5.0, 7.0, base.breathBpm).toFixed(1)),
    sleepPinkNoise: typeof obj.sleepPinkNoise === 'boolean' ? obj.sleepPinkNoise : base.sleepPinkNoise,
    sleepFadeMinutes: Math.round(clamp(obj.sleepFadeMinutes as number, 20, 40, base.sleepFadeMinutes)),
    adaptiveStemsEnabled:
      typeof obj.adaptiveStemsEnabled === 'boolean' ? obj.adaptiveStemsEnabled : base.adaptiveStemsEnabled,
    experimentalBinauralOptIn:
      typeof obj.experimentalBinauralOptIn === 'boolean'
        ? obj.experimentalBinauralOptIn
        : base.experimentalBinauralOptIn,
    experimentalBiometricsOptIn:
      typeof obj.experimentalBiometricsOptIn === 'boolean'
        ? obj.experimentalBiometricsOptIn
        : base.experimentalBiometricsOptIn,
    experimentTelemetryOptIn:
      typeof obj.experimentTelemetryOptIn === 'boolean'
        ? obj.experimentTelemetryOptIn
        : base.experimentTelemetryOptIn,
    hasExplicitMusicChoice:
      typeof obj.hasExplicitMusicChoice === 'boolean'
        ? obj.hasExplicitMusicChoice
        : base.hasExplicitMusicChoice,
    crossfadeSec: clamp(obj.crossfadeSec as number, 0, 8, base.crossfadeSec),
    idlePauseMinutes: clamp(obj.idlePauseMinutes as number, 0, 120, base.idlePauseMinutes),
    pauseOnTabHide: typeof obj.pauseOnTabHide === 'boolean' ? obj.pauseOnTabHide : base.pauseOnTabHide,
    useTimeOfDay: typeof obj.useTimeOfDay === 'boolean' ? obj.useTimeOfDay : base.useTimeOfDay,
    dataSaver: typeof obj.dataSaver === 'boolean' ? obj.dataSaver : base.dataSaver,
    analyticsOptOut: typeof obj.analyticsOptOut === 'boolean' ? obj.analyticsOptOut : base.analyticsOptOut,
    preferredMoods: Array.isArray(obj.preferredMoods)
      ? obj.preferredMoods.filter((m): m is MusicMood => validMoods.includes(m as MusicMood))
      : [...base.preferredMoods],
    favoriteTrackIds: Array.isArray(obj.favoriteTrackIds)
      ? Array.from(new Set(obj.favoriteTrackIds.filter((x): x is string => typeof x === 'string' && x.length > 0))).slice(0, 200)
      : [],
    recentTrackIds: Array.isArray(obj.recentTrackIds)
      ? Array.from(new Set(obj.recentTrackIds.filter((x): x is string => typeof x === 'string' && x.length > 0))).slice(0, 30)
      : [],
    lastTrackId: typeof obj.lastTrackId === 'string' && obj.lastTrackId ? obj.lastTrackId : null,
    lastPlaylistId: typeof obj.lastPlaylistId === 'string' && obj.lastPlaylistId ? obj.lastPlaylistId : null,
    lastPositionSec: clamp(obj.lastPositionSec as number, 0, 86400, 0),
    readingPromptDismissed:
      typeof obj.readingPromptDismissed === 'boolean' ? obj.readingPromptDismissed : base.readingPromptDismissed,
    loopMode: obj.loopMode === 'track' ? 'track' : 'playlist',
    userPlaylists: Array.isArray(obj.userPlaylists)
      ? obj.userPlaylists.filter((p): p is MusicPlaylist => Boolean(p && p.id && p.title))
      : [],
    updatedAt: typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) ? obj.updatedAt : 0,
  };
}

function emitPrefs(prefs: UserMusicPreferences): void {
  const clone = { ...prefs };
  listeners.forEach((fn) => {
    try {
      fn(clone);
    } catch {}
  });
}

function bindCrossTabSync(): void {
  if (syncBound || typeof window === 'undefined') return;
  syncBound = true;

  window.addEventListener('storage', (e) => {
    if (e.key === MUSIC_PREFS_STORAGE_KEY && e.newValue) {
      try {
        memoryPrefs = sanitizeMusicPreferences(JSON.parse(e.newValue));
        emitPrefs(memoryPrefs);
      } catch {}
    }
  });

  if (typeof BroadcastChannel !== 'undefined') {
    try {
      broadcastChannel = new BroadcastChannel(MUSIC_SYNC_CHANNEL);
      (broadcastChannel as unknown as { unref?: () => void })?.unref?.();
      broadcastChannel.onmessage = (evt) => {
        const msg = evt?.data;
        if (!msg || msg.sourceTabId === sourceTabId || msg.type !== 'PREFS_UPDATED') return;
        memoryPrefs = sanitizeMusicPreferences(msg.payload);
        emitPrefs(memoryPrefs);
      };
    } catch {}
  }
}

export function getMusicPreferencesSync(): UserMusicPreferences {
  bindCrossTabSync();
  if (memoryPrefs) return { ...memoryPrefs };

  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(MUSIC_PREFS_STORAGE_KEY);
      if (raw) {
        memoryPrefs = sanitizeMusicPreferences(JSON.parse(raw));
        return { ...memoryPrefs };
      }
    } catch {}
  }

  memoryPrefs = { ...DEFAULT_USER_MUSIC_PREFERENCES };
  return { ...memoryPrefs };
}

export async function loadMusicPreferencesAsync(): Promise<UserMusicPreferences> {
  bindCrossTabSync();
  const local = getMusicPreferencesSync();
  try {
    const idbVal = await get<UserMusicPreferences>(MUSIC_PREFS_STORAGE_KEY);
    if (idbVal && (idbVal.updatedAt || 0) > (local.updatedAt || 0)) {
      memoryPrefs = sanitizeMusicPreferences(idbVal);
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(MUSIC_PREFS_STORAGE_KEY, JSON.stringify(memoryPrefs));
        } catch {}
      }
      emitPrefs(memoryPrefs);
      return { ...memoryPrefs };
    }
  } catch {}
  return local;
}

export function subscribeMusicPreferences(listener: PrefListener): () => void {
  bindCrossTabSync();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function hasStoredSupabaseSession(): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    const len = typeof window.localStorage.length === 'number' ? window.localStorage.length : 0;
    for (let i = 0; i < len; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith('sb-') && k.endsWith('-auth-token')) {
        return true;
      }
    }
  } catch {}
  return false;
}

async function getSupabaseAccessToken(): Promise<string | null> {
  if (!hasStoredSupabaseSession()) return null;
  try {
    const { supabase } = await import('../services/supabaseClient');
    const { data } = await supabase.auth.getSession();
    return data?.session?.access_token || null;
  } catch {
    return null;
  }
}

function scheduleCloudPreferenceSync(prefs: UserMusicPreferences): void {
  if (typeof window === 'undefined' || !hasStoredSupabaseSession() || isMusicApiUnavailable()) return;
  if (cloudSyncTimer) clearTimeout(cloudSyncTimer);
  cloudSyncTimer = setTimeout(async () => {
    const token = await getSupabaseAccessToken();
    if (!token || isMusicApiUnavailable()) return;
    try {
      const res = await fetch('/api/music/preferences', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(prefs),
      });
      markMusicApiStatus(res.status);
    } catch {}
  }, 900);
  (cloudSyncTimer as unknown as { unref?: () => void })?.unref?.();
}

/**
 * Pulls authenticated user preferences from Supabase cloud and merges newest timestamp cleanly.
 */
export async function syncMusicPreferencesFromCloud(): Promise<UserMusicPreferences> {
  const local = await loadMusicPreferencesAsync();
  const token = await getSupabaseAccessToken();
  if (!token || isMusicApiUnavailable()) return local;

  try {
    const res = await fetch('/api/music/preferences', {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    });
    markMusicApiStatus(res.status);
    if (!res.ok) return local;
    const remoteRaw = await res.json();
    const remote = sanitizeMusicPreferences(remoteRaw?.preferences || remoteRaw);
    if ((remote.updatedAt || 0) > (local.updatedAt || 0)) {
      return updateMusicPreferences(remote, { skipCloudSync: true });
    }
    if ((local.updatedAt || 0) > (remote.updatedAt || 0)) {
      scheduleCloudPreferenceSync(local);
    }
  } catch {}
  return local;
}

export async function updateMusicPreferences(
  patch: Partial<UserMusicPreferences>,
  options?: { skipCloudSync?: boolean }
): Promise<UserMusicPreferences> {
  const current = getMusicPreferencesSync();
  const marksExplicitUserAudioChoice =
    patch.musicEnabled !== undefined ||
    patch.voiceOnly !== undefined ||
    patch.soundProfile !== undefined ||
    patch.lastTrackId !== undefined ||
    patch.lastPlaylistId !== undefined;
  const merged = sanitizeMusicPreferences({
    ...current,
    ...patch,
    ...(marksExplicitUserAudioChoice && patch.hasExplicitMusicChoice === undefined
      ? { hasExplicitMusicChoice: true }
      : {}),
    updatedAt: patch.updatedAt && options?.skipCloudSync ? patch.updatedAt : Date.now(),
  });
  memoryPrefs = merged;

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(MUSIC_PREFS_STORAGE_KEY, JSON.stringify(merged));
    } catch {}
  }

  // Emit synchronously (0ms UI responsiveness for sliders, Voice-Only, Favorites)
  emitPrefs(merged);

  if (broadcastChannel) {
    try {
      broadcastChannel.postMessage({ type: 'PREFS_UPDATED', sourceTabId, payload: merged });
    } catch {}
  }

  try {
    await set(MUSIC_PREFS_STORAGE_KEY, merged);
  } catch {}

  if (!options?.skipCloudSync) {
    scheduleCloudPreferenceSync(merged);
  }

  return { ...merged };
}

export async function toggleFavoriteTrack(trackId: string): Promise<{ isFavorite: boolean; prefs: UserMusicPreferences }> {
  const current = getMusicPreferencesSync();
  const exists = current.favoriteTrackIds.includes(trackId);
  const favoriteTrackIds = exists
    ? current.favoriteTrackIds.filter((id) => id !== trackId)
    : [trackId, ...current.favoriteTrackIds].slice(0, 200);
  const prefs = await updateMusicPreferences({ favoriteTrackIds });
  return { isFavorite: !exists, prefs };
}

export async function recordRecentTrack(trackId: string, playlistId?: string | null): Promise<UserMusicPreferences> {
  const current = getMusicPreferencesSync();
  const recentTrackIds = [trackId, ...current.recentTrackIds.filter((id) => id !== trackId)].slice(0, 30);
  return updateMusicPreferences({
    recentTrackIds,
    lastTrackId: trackId,
    ...(playlistId !== undefined ? { lastPlaylistId: playlistId } : {}),
  });
}

export async function createUserPlaylist(title: string, trackIds: string[] = []): Promise<MusicPlaylist> {
  const current = getMusicPreferencesSync();
  const cleanTitle = title.trim().slice(0, 64) || 'मेरी भक्ति सूची';
  const id = `user-pl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const playlist: MusicPlaylist = {
    id,
    slug: id,
    title: cleanTitle,
    titleDevanagari: cleanTitle,
    kind: 'user',
    coverArtUrl: '/assets/darshan/radhavallabh-phool.webp',
    trackIds: Array.from(new Set(trackIds)),
    status: 'published',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  await updateMusicPreferences({ userPlaylists: [playlist, ...current.userPlaylists] });

  const token = await getSupabaseAccessToken();
  if (token && !isMusicApiUnavailable()) {
    fetch('/api/music/playlists', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(playlist),
    })
      .then((res) => markMusicApiStatus(res.status))
      .catch(() => {});
  }
  return playlist;
}

export async function addTrackToUserPlaylist(playlistId: string, trackId: string): Promise<UserMusicPreferences> {
  const current = getMusicPreferencesSync();
  const userPlaylists = current.userPlaylists.map((pl) =>
    pl.id === playlistId
      ? { ...pl, trackIds: Array.from(new Set([...pl.trackIds, trackId])), updatedAt: new Date().toISOString() }
      : pl
  );
  return updateMusicPreferences({ userPlaylists });
}

export async function deleteUserPlaylist(playlistId: string): Promise<UserMusicPreferences> {
  const current = getMusicPreferencesSync();
  const userPlaylists = current.userPlaylists.filter((pl) => pl.id !== playlistId);
  const updated = await updateMusicPreferences({ userPlaylists });
  const token = await getSupabaseAccessToken();
  if (token && !isMusicApiUnavailable()) {
    fetch(`/api/music/playlists?id=${encodeURIComponent(playlistId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => markMusicApiStatus(res.status))
      .catch(() => {});
  }
  return updated;
}

export function resetMusicPreferencesMemoryForTest(): void {
  memoryPrefs = null;
}

/**
 * Part D Privacy Safeguard: 1-click complete deletion of local & cloud audio,
 * experiment, and biometric consent data.
 */
export async function purgeAllUserMusicData(): Promise<UserMusicPreferences> {
  let storedSubjectHash: string | null = null;
  if (typeof window !== 'undefined') {
    try {
      storedSubjectHash = window.localStorage.getItem('vrindopnisad_music_experiment_subject_v1');
    } catch {}
  }

  const fresh = sanitizeMusicPreferences({
    ...DEFAULT_USER_MUSIC_PREFERENCES,
    hasExplicitMusicChoice: false,
    updatedAt: Date.now(),
  });
  memoryPrefs = fresh;

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(MUSIC_PREFS_STORAGE_KEY);
      window.localStorage.removeItem('vrindopnisad_music_experiment_subject_v1');
      window.localStorage.removeItem('vrindopnisad_music_experiment_assignments_v1');
      window.localStorage.removeItem('vrindopnisad_music_biometric_consent_v1');
      window.localStorage.removeItem('vrind_naad_pitch');
      window.localStorage.removeItem('vrind_naad_tuning_hz');
    } catch {}
  }

  try {
    await set(MUSIC_PREFS_STORAGE_KEY, fresh);
  } catch {}

  emitPrefs(fresh);

  // Delete cloud rows for both authenticated users (preferences + playlists + experiments)
  // AND guest study participants (experiment assignments + metrics keyed by subjectHash)
  const token = await getSupabaseAccessToken();
  if (token || storedSubjectHash) {
    try {
      const qs = storedSubjectHash ? `?subjectHash=${encodeURIComponent(storedSubjectHash)}` : '';
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      await fetch(`/api/music/user-data${qs}`, {
        method: 'DELETE',
        headers,
      });
    } catch {}
  }

  return { ...fresh };
}
