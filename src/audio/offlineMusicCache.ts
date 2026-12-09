/**
 * Offline Music Cache (Cache Storage API + IndexedDB Manifest)
 *
 * Allows users to pin saved tracks and playlists for seamless offline devotional listening
 * without interfering with SSR HTML pages or Cloudflare Edge routing.
 */

import { get, set } from 'idb-keyval';
import type { MusicPlaylist, MusicTrack } from '../types/music';

export const OFFLINE_MUSIC_CACHE_NAME = 'vrind-music-offline-v1';
const OFFLINE_MANIFEST_KEY = 'vrindopnisad_offline_music_manifest_v1';

export interface OfflineTrackRecord {
  trackId: string;
  audioUrl: string;
  coverUrl?: string;
  bytes: number;
  cachedAt: number;
}

type OfflineListener = () => void;
const listeners = new Set<OfflineListener>();
let memoryManifest: Record<string, OfflineTrackRecord> | null = null;

function notifyOfflineListeners(): void {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {}
  });
}

export function subscribeOfflineMusicCache(listener: OfflineListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function isOfflineCacheSupported(): boolean {
  return typeof window !== 'undefined' && 'caches' in window;
}

export async function getOfflineManifest(): Promise<Record<string, OfflineTrackRecord>> {
  if (memoryManifest) return { ...memoryManifest };
  try {
    const saved = await get<Record<string, OfflineTrackRecord>>(OFFLINE_MANIFEST_KEY);
    memoryManifest = saved && typeof saved === 'object' ? saved : {};
  } catch {
    memoryManifest = {};
  }
  return { ...memoryManifest };
}

export function isTrackOfflineSync(trackId: string): boolean {
  return Boolean(memoryManifest && memoryManifest[trackId]);
}

export function pickPreferredOfflineUrl(track: MusicTrack): string | null {
  const v = track.audioVariants;
  if (!v) return null;
  const standard = v.standard || v.low || v.high;
  if (!standard) return null;
  if (typeof document !== 'undefined') {
    const probe = document.createElement('audio');
    if (standard.opus && probe.canPlayType('audio/webm; codecs="opus"')) return standard.opus;
    if (standard.aac && probe.canPlayType('audio/mp4; codecs="mp4a.40.2"')) return standard.aac;
  }
  return standard.aac || standard.mp3 || standard.opus || null;
}

export async function pinTrackOffline(track: MusicTrack): Promise<{ ok: boolean; bytes: number; reason?: string }> {
  const manifest = await getOfflineManifest();

  // Built-in procedural soundscapes are already 100% offline with 0 bytes!
  const audioUrl = pickPreferredOfflineUrl(track);
  if (!audioUrl) {
    manifest[track.id] = {
      trackId: track.id,
      audioUrl: 'builtin://procedural',
      coverUrl: track.coverArtUrl,
      bytes: 0,
      cachedAt: Date.now(),
    };
    memoryManifest = manifest;
    try {
      await set(OFFLINE_MANIFEST_KEY, manifest);
    } catch {}
    notifyOfflineListeners();
    return { ok: true, bytes: 0 };
  }

  if (!isOfflineCacheSupported()) {
    return { ok: false, bytes: 0, reason: 'Offline Cache Storage unavailable in this browser' };
  }

  try {
    const cache = await caches.open(OFFLINE_MUSIC_CACHE_NAME);
    const audioRes = await fetch(audioUrl, { credentials: 'same-origin' });
    if (!audioRes.ok) {
      return { ok: false, bytes: 0, reason: `HTTP ${audioRes.status}` };
    }
    const blob = await audioRes.clone().blob();
    await cache.put(audioUrl, audioRes);

    if (track.coverArtUrl) {
      try {
        const imgRes = await fetch(track.coverArtUrl, { credentials: 'same-origin' });
        if (imgRes.ok) await cache.put(track.coverArtUrl, imgRes);
      } catch {}
    }

    manifest[track.id] = {
      trackId: track.id,
      audioUrl,
      coverUrl: track.coverArtUrl,
      bytes: blob.size,
      cachedAt: Date.now(),
    };
    memoryManifest = manifest;
    try {
      await set(OFFLINE_MANIFEST_KEY, manifest);
    } catch {}
    notifyOfflineListeners();
    return { ok: true, bytes: blob.size };
  } catch (err) {
    return { ok: false, bytes: 0, reason: err instanceof Error ? err.message : 'Cache write failed' };
  }
}

export async function unpinTrackOffline(trackId: string): Promise<void> {
  const manifest = await getOfflineManifest();
  const entry = manifest[trackId];
  if (entry && isOfflineCacheSupported() && entry.audioUrl && !entry.audioUrl.startsWith('builtin://')) {
    try {
      const cache = await caches.open(OFFLINE_MUSIC_CACHE_NAME);
      await cache.delete(entry.audioUrl);
    } catch {}
  }
  delete manifest[trackId];
  memoryManifest = manifest;
  try {
    await set(OFFLINE_MANIFEST_KEY, manifest);
  } catch {}
  notifyOfflineListeners();
}

export async function pinPlaylistOffline(
  playlist: MusicPlaylist,
  tracksById: Map<string, MusicTrack>
): Promise<{ pinnedCount: number; totalBytes: number }> {
  let pinnedCount = 0;
  let totalBytes = 0;
  for (const tid of playlist.trackIds) {
    const track = tracksById.get(tid);
    if (!track) continue;
    const res = await pinTrackOffline(track);
    if (res.ok) {
      pinnedCount += 1;
      totalBytes += res.bytes;
    }
  }
  return { pinnedCount, totalBytes };
}

/**
 * Resolves a cached Blob URL when offline or cached locally so playback stays seamless.
 */
export async function resolveCachedOfflineAudioUrl(audioUrl: string): Promise<string | null> {
  if (!isOfflineCacheSupported() || !audioUrl) return null;
  try {
    const cache = await caches.open(OFFLINE_MUSIC_CACHE_NAME);
    const match = await cache.match(audioUrl);
    if (!match) return null;
    const blob = await match.blob();
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

export async function getOfflineStorageStats(): Promise<{ count: number; totalBytes: number }> {
  const manifest = await getOfflineManifest();
  const values = Object.values(manifest);
  return {
    count: values.length,
    totalBytes: values.reduce((acc, item) => acc + (item.bytes || 0), 0),
  };
}
