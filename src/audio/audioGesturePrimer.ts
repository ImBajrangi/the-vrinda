import { isSafariWebKit, sharedAudioContext } from './sharedAudioContext';
import { setWebAudioSessionPlaybackMode } from './iosAudioSessionKeepAlive';

export { isSafariWebKit };

const SILENT_UNLOCK_WAV =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

const GLOBAL_AUDIO_KEY = '__vrindSacredAudioEl';

export interface SacredAudioGestureMeta {
  vrindSrc?: string;
  vrindPriming?: boolean;
  vrindUnlocked?: boolean;
}

const audioGestureMetaMap = new WeakMap<HTMLAudioElement, SacredAudioGestureMeta>();

export function getAudioGestureMeta(audio: HTMLAudioElement): SacredAudioGestureMeta {
  let meta = audioGestureMetaMap.get(audio);
  if (!meta) {
    meta = {};
    audioGestureMetaMap.set(audio, meta);
  }
  return meta;
}

/**
 * Returns the single shared HTMLAudioElement used for sacred pad narration/recitation.
 * Stored on `window` so synchronous gesture priming in `App.tsx` and deferred `sacredAudioEngine`
 * chunks always share the exact same Apple WebKit user-unlocked media element.
 */
export function getSharedSacredAudioElement(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  const win = window as unknown as Record<string, unknown>;
  const existing = win[GLOBAL_AUDIO_KEY] as HTMLAudioElement | undefined;
  if (existing) return existing;

  const audio = new Audio();
  audio.preload = 'auto';
  audio.crossOrigin = 'anonymous';
  try {
    audio.setAttribute?.('playsinline', 'true');
    audio.setAttribute?.('webkit-playsinline', 'true');
  } catch {}
  win[GLOBAL_AUDIO_KEY] = audio;
  return audio;
}

/**
 * Must be called SYNCHRONOUSLY inside any Play / Audio button click handler BEFORE any
 * dynamic `import()` or `await`, preserving Safari / iOS user gesture activation across lazy chunks.
 */
export function unlockWebAudioOnGesture(): void {
  sharedAudioContext.unlockSync();
  setWebAudioSessionPlaybackMode(true);
}

/**
 * Synchronously unlocks BOTH the shared Web Audio context AND the shared `<audio>` element inside
 * the user's tap call stack before lazy-loading `sacredAudioEngine` or `naadAcoustics`.
 */
export function primeSacredAudioOnGesture(immediateSrc?: string | null): void {
  unlockWebAudioOnGesture();
  const audio = getSharedSacredAudioElement();
  if (!audio) return;
  const meta = getAudioGestureMeta(audio);

  if (immediateSrc) {
    try {
      const origin = typeof window !== 'undefined' && window.location ? window.location.origin : 'https://vrindopnishad.in';
      const normalized = new URL(immediateSrc, origin).href;
      if (meta.vrindSrc !== normalized) {
        meta.vrindPriming = false;
        meta.vrindSrc = normalized;
        audio.src = immediateSrc;
        if (typeof audio.load === 'function') audio.load();
      }
      meta.vrindUnlocked = true;
      const p = audio.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {}
    return;
  }

  if (meta.vrindUnlocked) return;
  try {
    meta.vrindPriming = true;
    audio.src = SILENT_UNLOCK_WAV;
    const p = audio.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        meta.vrindUnlocked = true;
        try {
          if (meta.vrindPriming && audio.src === SILENT_UNLOCK_WAV) {
            audio.pause();
          }
        } catch {}
      })
        .catch(() => {})
        .finally(() => {
          meta.vrindPriming = false;
        });
    } else {
      meta.vrindPriming = false;
    }
  } catch {
    meta.vrindPriming = false;
  }
}
