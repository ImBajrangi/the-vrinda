/**
 * Media Session API Bridge — Lock-Screen, Notification & Bluetooth Controls
 *
 * Coordinates metadata and hardware transport buttons cleanly between:
 *  1. Active Narration (`sacredAudioEngine.ts`) — takes priority when recitation/TTS is active
 *  2. Ambient Reading Music (`musicEngine.ts`) — takes over smoothly in Reading Mode
 */

import type { MusicTrack } from '../types/music';

export interface MediaSessionBindingState {
  activeChannel: 'narration' | 'music' | 'none';
  title: string;
  artist: string;
  album: string;
  artworkUrl?: string;
  isPlaying: boolean;
  /** True ONLY for finite recorded/streaming tracks; false for procedural/generative beds. */
  isFiniteTrack?: boolean;
  durationSec: number;
  positionSec: number;
  playbackRate: number;
}

export interface MediaSessionHandlers {
  onPlay: () => void;
  onPause: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onSeekTo?: (seconds: number) => void;
  onStop?: () => void;
}

function toAbsoluteArtworkUrl(url?: string): string {
  const fallback = '/android-chrome-512x512.png';
  const raw = (url || fallback).trim();
  if (typeof window === 'undefined') return raw;
  try {
    return new URL(raw, window.location.origin).toString();
  } catch {
    return fallback;
  }
}

export function updateMediaSessionMetadata(
  state: MediaSessionBindingState,
  handlers: MediaSessionHandlers
): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  const ms = navigator.mediaSession;

  if (state.activeChannel === 'none') {
    try {
      ms.playbackState = 'none';
    } catch {}
    return;
  }

  try {
    if (typeof MediaMetadata !== 'undefined') {
      const art = toAbsoluteArtworkUrl(state.artworkUrl);
      const mime = art.endsWith('.webp') ? 'image/webp' : art.endsWith('.jpg') ? 'image/jpeg' : 'image/png';
      ms.metadata = new MediaMetadata({
        title: state.title || 'वृन्दोपनिषद् • Vrindopnishad',
        artist: state.artist || 'Vrindopnishad Sanctuary',
        album: state.album || 'Sacred Vrindavan Reading & Listening',
        artwork: [
          { src: art, sizes: '512x512', type: mime },
          { src: toAbsoluteArtworkUrl('/android-chrome-192x192.png'), sizes: '192x192', type: 'image/png' },
        ],
      });
    }

    ms.playbackState = state.isPlaying ? 'playing' : 'paused';

    const allowFiniteControls = Boolean(
      state.isFiniteTrack !== false &&
        state.durationSec > 0 &&
        Number.isFinite(state.durationSec)
    );

    if (typeof ms.setPositionState === 'function' && allowFiniteControls) {
      const pos = Math.max(0, Math.min(state.durationSec, Number.isFinite(state.positionSec) ? state.positionSec : 0));
      const rate = state.playbackRate > 0 && Number.isFinite(state.playbackRate) ? state.playbackRate : 1;
      ms.setPositionState({
        duration: state.durationSec,
        playbackRate: rate,
        position: pos,
      });
    }
  } catch {
    // Some browsers reject setPositionState when duration is Infinity or transitioning
  }

  const safeSet = (action: MediaSessionAction, fn: MediaSessionActionHandler | null) => {
    try {
      ms.setActionHandler(action, fn);
    } catch {
      // Unsupported action in this browser
    }
  };

  safeSet('play', () => handlers.onPlay());
  safeSet('pause', () => handlers.onPause());
  safeSet('stop', handlers.onStop ? () => handlers.onStop?.() : null);

  const allowFinite = Boolean(state.isFiniteTrack !== false && state.durationSec > 0 && Number.isFinite(state.durationSec));
  if (allowFinite) {
    safeSet('nexttrack', () => handlers.onNext());
    safeSet('previoustrack', () => handlers.onPrevious());
  } else {
    safeSet('nexttrack', null);
    safeSet('previoustrack', null);
  }

  if (allowFinite && handlers.onSeekTo) {
    safeSet('seekto', (details) => {
      if (typeof details.seekTime === 'number' && Number.isFinite(details.seekTime)) {
        handlers.onSeekTo?.(Math.max(0, details.seekTime));
      }
    });
    safeSet('seekbackward', (details) => {
      const offset = details.seekOffset || 10;
      handlers.onSeekTo?.(Math.max(0, state.positionSec - offset));
    });
    safeSet('seekforward', (details) => {
      const offset = details.seekOffset || 10;
      const maxD = state.durationSec > 0 ? state.durationSec : state.positionSec + offset;
      handlers.onSeekTo?.(Math.min(maxD, state.positionSec + offset));
    });
  } else {
    safeSet('seekto', null);
    safeSet('seekbackward', null);
    safeSet('seekforward', null);
  }
}

export function buildMusicTrackMediaState(
  track: MusicTrack,
  isPlaying: boolean,
  currentTime: number,
  duration: number
): MediaSessionBindingState {
  const isProceduralOrInfinite = Boolean(track.synthesisPreset || track.id.startsWith('focus-gen-'));
  const resolvedDuration = duration || track.durationSec || 0;
  const isFiniteTrack = Boolean(!isProceduralOrInfinite && resolvedDuration > 0 && Number.isFinite(resolvedDuration));
  return {
    activeChannel: 'music',
    title: track.titleDevanagari || track.title,
    artist: track.artist || 'Vrindopnishad',
    album: track.album || 'Vrindopnishad Sanctuary',
    artworkUrl: track.coverArtUrl,
    isPlaying,
    isFiniteTrack,
    durationSec: isFiniteTrack ? resolvedDuration : 0,
    positionSec: isFiniteTrack ? currentTime : 0,
    playbackRate: 1,
  };
}
