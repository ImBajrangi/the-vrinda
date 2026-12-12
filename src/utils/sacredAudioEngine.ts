import { get, set } from 'idb-keyval';
import type { SacredPad } from '../types/devotional';
import { loadStoredRepeatMode, resolvePadAudioSrc, saveStoredLastAudioPadId } from './chaurasiAudio';
import {
  computeTtsCacheHash,
  extractMainSpeakableVerseLines,
  extractMainSpeakableVerseText,
} from './gnaniTtsHelper';
import {
  getLoadedNaadAcoustics,
  preloadNaadAcousticsNow,
  subscribeNaadAcousticsLazy,
  withNaadAcoustics,
} from './naadAcousticsLoader';
import { isSafariWebKit, sharedAudioContext } from '../audio/sharedAudioContext';
import {
  getAudioGestureMeta,
  getSharedSacredAudioElement,
  primeSacredAudioOnGesture,
  unlockWebAudioOnGesture,
} from '../audio/audioGesturePrimer';
import {
  computeLatencyCompensatedTime,
  computeStanzaRanges,
  getSeekTargetForStanza,
  normalizePlaybackPaceOption,
  playbackPaceToRate,
  resolveStanzaIndexFromTimeline,
} from './audioSync';

export interface AudioEngineSnapshot {
  mode: 'idle' | 'audio' | 'speech' | 'naad';
  padId: string | null;
  src: string | null;
  isPlaying: boolean;
  isBuffering: boolean;
  autoplayBlocked?: boolean;
  currentTime: number;
  previewTime: number | null;
  duration: number;
  playbackRate: number;
  lastSeekSeq: number;
  error: boolean;
}

type EngineListener = (snap: AudioEngineSnapshot) => void;

const listeners = new Set<EngineListener>();
let singletonAudio: HTMLAudioElement | null = null;
let onTrackEndedCallback: (() => void) | null = null;

// Multi-tier Gnani TTS Cache (L1 Memory ObjectURLs + L2 IndexedDB Blobs + In-flight Dedup)
const ttsObjectUrlCache = new Map<string, string>();
const inFlightTtsRequests = new Map<string, Promise<string | null>>();

// 1-sample silent PCM WAV data URI used solely to unlock iOS/Safari HTMLAudioElement inside user gesture
const SILENT_UNLOCK_WAV =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

let speechLines: string[] = [];
let speechLineIdx = 0;
let speechRunToken = 0;
let speechRagaRef: string | undefined;
let speechBridgeTimer: number | null = null;
let asyncAudioRequestToken = 0;
let isPrimingGesture = false;
let speechPrimed = false;
let activeAudioIsTts = false;
let audioClockTimer: number | null = null;
let audioClockRafId: number | null = null;
let activeBluetoothOffsetMs = 0;
let naadClockTimer: number | null = null;
let naadLastTickMs = 0;
let naadBansuriAccumSec = 0;
let naadStepIdx = 0;
let pendingSeekSeconds: number | null = null;
let activePadRef: SacredPad | null = null;
const NAAD_RAGA_MOTIF = [0, 2, 4, 2, 5, 4, 3, 1, 0, 4, 6, 7, 5, 4, 2, 0];

function readInitialPlaybackRate(): number {
  if (typeof window === 'undefined') return 1.0;
  try {
    const saved = window.localStorage.getItem('vrind_reader_playbackPace');
    if (saved) return playbackPaceToRate(normalizePlaybackPaceOption(saved));
  } catch {}
  return 1.0;
}

function readInitialBluetoothOffsetMs(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem('vrindopnisad_music_prefs_v1');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed?.bluetoothOffsetMs === 'number' && Number.isFinite(parsed.bluetoothOffsetMs)) {
        return Math.max(-300, Math.min(400, Math.round(parsed.bluetoothOffsetMs)));
      }
    }
  } catch {}
  return 0;
}

activeBluetoothOffsetMs = readInitialBluetoothOffsetMs();

export function setSacredBluetoothOffsetMs(offsetMs: number): void {
  if (!Number.isFinite(offsetMs)) return;
  activeBluetoothOffsetMs = Math.max(-300, Math.min(400, Math.round(offsetMs)));
}

export function getSacredBluetoothOffsetMs(): number {
  return activeBluetoothOffsetMs;
}

// Live cadence sync: adjust active audio speed ONLY when user changes speechSpeed in naadAcoustics
let prevNaadSpeechSpeed: number | null = null;
let naadSpeedBound = false;
function ensureNaadSpeedSyncBound(): void {
  if (naadSpeedBound || typeof window === 'undefined') return;
  naadSpeedBound = true;
  subscribeNaadAcousticsLazy((ns) => {
    if (prevNaadSpeechSpeed === null) {
      prevNaadSpeechSpeed = ns.speechSpeed;
      return;
    }
    if (ns.speechSpeed !== prevNaadSpeechSpeed) {
      prevNaadSpeechSpeed = ns.speechSpeed;
      if (activeAudioIsTts && state.mode === 'audio') {
        setAudioPlaybackRate(ns.speechSpeed);
      }
    }
  });
}

function pickBestHindiVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  try {
    const voices = window.speechSynthesis.getVoices() || [];
    const hindiVoices = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith('hi'));
    if (hindiVoices.length === 0) return null;
    const ranked = [
      hindiVoices.find((v) => /google|natural|enhanced/i.test(v.name)),
      hindiVoices.find((v) => /lekha|kiyara|kalpana|swara|heera/i.test(v.name)),
      hindiVoices.find((v) => v.lang.toLowerCase() === 'hi-in'),
      hindiVoices[0],
    ];
    return ranked.find(Boolean) || null;
  } catch {
    return null;
  }
}

function isSameOriginMediaSrc(src: string): boolean {
  if (!src || typeof window === 'undefined') return false;
  return (
    src.startsWith('blob:') ||
    src.startsWith('data:') ||
    src.startsWith('/') ||
    src.startsWith(window.location.origin)
  );
}

function stopAudioClockOnly() {
  if (typeof window === 'undefined') return;
  if (audioClockTimer !== null) {
    window.clearInterval(audioClockTimer);
    audioClockTimer = null;
  }
  if (audioClockRafId !== null && typeof window.cancelAnimationFrame === 'function') {
    window.cancelAnimationFrame(audioClockRafId);
    audioClockRafId = null;
  }
}

function syncAudioClockTick() {
  const audio = singletonAudio;
  if (!audio || state.mode !== 'audio' || !state.isPlaying || state.isBuffering || audio.paused || isPrimingGesture) {
    if (!state.isPlaying || state.mode !== 'audio') stopAudioClockOnly();
    return false;
  }
  const rawTime = Number.isFinite(audio.currentTime) ? audio.currentTime : state.currentTime;
  const nextDur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : state.duration;
  // Only subtract Web Audio baseLatency + outputLatency when the narration <audio> element
  // is actually routed through sharedAudioContext (same-origin MP3s & TTS blobs).
  const routedThroughSharedContext =
    sharedAudioContext.isNarrationElementAttached(audio) ||
    Boolean(getLoadedNaadAcoustics()?.isElementAttachedToSharedContext(audio));
  const hwLatencySec = routedThroughSharedContext ? sharedAudioContext.getHardwareOutputLatencySec() : 0;
  const compensatedTime = computeLatencyCompensatedTime(
    rawTime,
    hwLatencySec,
    activeBluetoothOffsetMs,
    state.playbackRate,
    nextDur > 0 ? nextDur : undefined
  );
  // 16 ms granularity keeps read-along highlight drift well below the <= 100 ms perceptual budget
  if (Math.abs(compensatedTime - state.currentTime) >= 0.016 || Math.abs(nextDur - state.duration) >= 0.1) {
    setState({
      currentTime: compensatedTime,
      duration: nextDur,
    });
  }
  return true;
}

function startAudioClockLoop() {
  if (typeof window === 'undefined') return;
  stopAudioClockOnly();
  if (typeof window.requestAnimationFrame === 'function' && !document.hidden) {
    const step = () => {
      const keepGoing = syncAudioClockTick();
      if (keepGoing && !document.hidden) {
        audioClockRafId = window.requestAnimationFrame(step);
      } else if (keepGoing) {
        audioClockRafId = null;
        audioClockTimer = window.setInterval(syncAudioClockTick, 32);
      }
    };
    audioClockRafId = window.requestAnimationFrame(step);
    return;
  }
  audioClockTimer = window.setInterval(syncAudioClockTick, 32);
}

function stopNaadLoopOnly() {
  if (typeof window === 'undefined') return;
  if (naadClockTimer !== null) {
    window.clearInterval(naadClockTimer);
    naadClockTimer = null;
  }
  naadLastTickMs = 0;
  naadBansuriAccumSec = 0;
}

let state: AudioEngineSnapshot = {
  mode: 'idle',
  padId: null,
  src: null,
  isPlaying: false,
  isBuffering: false,
  autoplayBlocked: false,
  currentTime: 0,
  previewTime: null,
  duration: 0,
  playbackRate: readInitialPlaybackRate(),
  lastSeekSeq: 0,
  error: false,
};

function emit() {
  const snapshot = { ...state };
  listeners.forEach((fn) => {
    try {
      fn(snapshot);
    } catch {}
  });
}

function setState(patch: Partial<AudioEngineSnapshot>) {
  state = { ...state, ...patch };
  emit();
}

function isPrimingActiveNow(audio?: HTMLAudioElement | null): boolean {
  return isPrimingGesture || Boolean(audio && getAudioGestureMeta(audio).vrindPriming);
}

function getOrCreateAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (singletonAudio) return singletonAudio;

  const audio = getSharedSacredAudioElement() || new Audio();
  audio.preload = 'auto';
  audio.crossOrigin = 'anonymous';
  try {
    audio.setAttribute?.('playsinline', 'true');
    audio.setAttribute?.('webkit-playsinline', 'true');
  } catch {}

  audio.addEventListener('loadedmetadata', () => {
    if (isPrimingActiveNow(audio) || state.mode !== 'audio') return;
    try {
      audio.defaultPlaybackRate = state.playbackRate;
      audio.playbackRate = state.playbackRate;
    } catch {}
    const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
    if (pendingSeekSeconds !== null && dur > 0) {
      const clamped = Math.min(dur, Math.max(0, pendingSeekSeconds));
      pendingSeekSeconds = null;
      try {
        audio.currentTime = clamped;
      } catch {}
      setState({
        currentTime: clamped,
        duration: dur,
        isBuffering: false,
      });
      return;
    }
    setState({
      duration: dur,
      isBuffering: false,
    });
  });

  audio.addEventListener('durationchange', () => {
    if (isPrimingActiveNow(audio) || state.mode !== 'audio') return;
    if (Number.isFinite(audio.duration) && audio.duration > 0 && Math.abs(audio.duration - state.duration) >= 0.05) {
      setState({ duration: audio.duration });
    }
  });

  audio.addEventListener('timeupdate', () => {
    if (isPrimingActiveNow(audio) || state.mode !== 'audio') return;
    const t = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
    const d = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : state.duration;
    setState({
      currentTime: t,
      duration: d,
      autoplayBlocked: false,
    });
  });

  audio.addEventListener('seeking', () => {
    if (isPrimingActiveNow(audio) || state.mode !== 'audio') return;
    const t = Number.isFinite(audio.currentTime) ? audio.currentTime : state.currentTime;
    setState({
      currentTime: t,
      isBuffering: audio.readyState < 3 && state.isPlaying,
    });
  });

  audio.addEventListener('seeked', () => {
    if (isPrimingActiveNow(audio) || state.mode !== 'audio') return;
    const t = Number.isFinite(audio.currentTime) ? audio.currentTime : state.currentTime;
    setState({
      currentTime: t,
      isBuffering: false,
    });
    if (state.isPlaying && !audio.paused) {
      startAudioClockLoop();
    }
  });

  audio.addEventListener('waiting', () => {
    if (isPrimingActiveNow(audio)) return;
    if (state.mode === 'audio' && state.isPlaying && !audio.paused) {
      stopAudioClockOnly();
      setState({ isBuffering: true });
    }
  });

  audio.addEventListener('stalled', () => {
    if (isPrimingActiveNow(audio)) return;
    if (state.mode === 'audio' && state.isPlaying && !audio.paused && audio.readyState < 3) {
      stopAudioClockOnly();
      setState({ isBuffering: true });
    }
  });

  audio.addEventListener('canplay', () => {
    if (isPrimingActiveNow(audio) || state.mode !== 'audio') return;
    setState({ isBuffering: false });
    if (state.isPlaying && !audio.paused) {
      startAudioClockLoop();
    }
  });

  audio.addEventListener('canplaythrough', () => {
    if (isPrimingActiveNow(audio) || state.mode !== 'audio') return;
    setState({ isBuffering: false });
  });

  audio.addEventListener('playing', () => {
    if (isPrimingActiveNow(audio) || state.mode !== 'audio') return;
    try {
      if (Math.abs(audio.playbackRate - state.playbackRate) > 0.01) {
        audio.defaultPlaybackRate = state.playbackRate;
        audio.playbackRate = state.playbackRate;
      }
    } catch {}
    setState({
      isPlaying: true,
      isBuffering: false,
      autoplayBlocked: false,
      error: false,
      currentTime: Number.isFinite(audio.currentTime) ? audio.currentTime : state.currentTime,
      duration: Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : state.duration,
    });
    startAudioClockLoop();
    if (activeAudioIsTts) {
      withNaadAcoustics((n) => n.setVoiceDucking(true));
    }
  });

  audio.addEventListener('pause', () => {
    if (isPrimingActiveNow(audio)) return;
    if (state.mode === 'audio' && !audio.ended && audio.paused) {
      stopAudioClockOnly();
      setState({
        isPlaying: false,
        isBuffering: false,
        currentTime: Number.isFinite(audio.currentTime) ? audio.currentTime : state.currentTime,
      });
      getLoadedNaadAcoustics()?.setVoiceDucking(false);
    }
  });

  audio.addEventListener('error', () => {
    if (isPrimingActiveNow(audio)) return;
    if (state.mode === 'audio') {
      stopAudioClockOnly();
      pendingSeekSeconds = null;
      setState({ isPlaying: false, isBuffering: false, previewTime: null, error: true });
      getLoadedNaadAcoustics()?.stopTtsAmbienceBed();
    }
  });

  audio.addEventListener('ended', () => {
    if (isPrimingActiveNow(audio)) return;
    if (state.mode !== 'audio') return;
    stopAudioClockOnly();
    pendingSeekSeconds = null;
    if (loadStoredRepeatMode() === 'one') {
      audio.currentTime = 0;
      setState({ currentTime: 0, previewTime: null, isBuffering: false });
      audio.play().catch(() => {
        setState({ isPlaying: false });
      });
      return;
    }
    if (activeAudioIsTts) {
      withNaadAcoustics((n) => {
        n.setVoiceDucking(false);
        n.playStanzaTransitionCue(speechRagaRef, 0, 'complete');
        n.stopTtsAmbienceBed();
      });
    }
    setState({ previewTime: null });
    if (onTrackEndedCallback) {
      onTrackEndedCallback();
    } else {
      setState({ isPlaying: false, isBuffering: false, currentTime: 0 });
    }
  });

  singletonAudio = audio;
  return audio;
}

function primeAudioElementGesture(audio: HTMLAudioElement): void {
  if (typeof window === 'undefined') return;
  try {
    isPrimingGesture = true;
    audio.src = SILENT_UNLOCK_WAV;
    const p = audio.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        try {
          if (audio.src === SILENT_UNLOCK_WAV) audio.pause();
        } catch {}
      })
        .catch(() => {})
        .finally(() => {
          isPrimingGesture = false;
        });
    } else {
      isPrimingGesture = false;
    }
  } catch {
    isPrimingGesture = false;
  }
}

function primeSpeechSynthesisGesture(): void {
  if (speechPrimed || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  speechPrimed = true;
  try {
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    u.rate = 1;
    window.speechSynthesis.speak(u);
  } catch {}
}

function cancelSpeechOnly() {
  speechRunToken += 1;
  if (typeof window !== 'undefined') {
    if (speechBridgeTimer !== null) {
      window.clearTimeout(speechBridgeTimer);
      speechBridgeTimer = null;
    }
    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
  }
}

function speakNextLine(token: number, padId: string) {
  if (token !== speechRunToken || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  if (speechLineIdx >= speechLines.length) {
    if (loadStoredRepeatMode() === 'one' && speechLines.length > 0) {
      speechLineIdx = 0;
      setState({ currentTime: 0 });
      speakNextLine(token, padId);
      return;
    }
    withNaadAcoustics((n) => {
      n.setVoiceDucking(false);
      n.playStanzaTransitionCue(speechRagaRef, 0, 'complete');
      n.stopTtsAmbienceBed();
    });
    speechLineIdx = 0;
    setState({ isPlaying: false, isBuffering: false, currentTime: 0 });
    if (onTrackEndedCallback) onTrackEndedCallback();
    return;
  }

  const text = speechLines[speechLineIdx];
  const utterance = new SpeechSynthesisUtterance(text);
  const preferredVoice = pickBestHindiVoice();
  if (preferredVoice) {
    utterance.voice = preferredVoice;
  }
  utterance.lang = 'hi-IN';
  const naadSpeed = getLoadedNaadAcoustics()?.getSnapshot().speechSpeed ?? 1.0;
  utterance.rate = Math.min(2.0, Math.max(0.5, state.playbackRate || naadSpeed || 1.0));
  utterance.pitch = 0.98;

  utterance.onstart = () => {
    if (token !== speechRunToken) return;
    withNaadAcoustics((n) => n.setVoiceDucking(true));
  };

  utterance.onend = () => {
    if (token !== speechRunToken) return;
    const completedIdx = speechLineIdx;
    speechLineIdx += 1;
    setState({ currentTime: Math.min(speechLines.length, speechLineIdx) });

    if (speechLineIdx >= speechLines.length) {
      speakNextLine(token, padId);
      return;
    }

    // Unduck BGM briefly + whisper Kartal & Raga breath pause between verses (scaled with speed)
    withNaadAcoustics((n) => {
      n.setVoiceDucking(false);
      n.playStanzaTransitionCue(speechRagaRef, completedIdx, 'bridge');
    });
    const bridgeMs = Math.max(160, Math.round(420 / Math.max(0.5, state.playbackRate || 1.0)));
    speechBridgeTimer = window.setTimeout(() => {
      speechBridgeTimer = null;
      if (token !== speechRunToken) return;
      withNaadAcoustics((n) => n.setVoiceDucking(true));
      speakNextLine(token, padId);
    }, bridgeMs);
  };

  utterance.onerror = () => {
    if (token !== speechRunToken) return;
    getLoadedNaadAcoustics()?.stopTtsAmbienceBed();
    setState({ isPlaying: false, isBuffering: false, error: true });
  };

  try {
    window.speechSynthesis.speak(utterance);
  } catch {
    getLoadedNaadAcoustics()?.stopTtsAmbienceBed();
    setState({ isPlaying: false, isBuffering: false, error: true });
  }
}

function startBrowserSpeechFallback(pad: SacredPad): void {
  const lines = extractMainSpeakableVerseLines(pad);
  if (lines.length === 0 || typeof window === 'undefined' || !('speechSynthesis' in window)) {
    getLoadedNaadAcoustics()?.stopTtsAmbienceBed();
    setState({
      mode: 'idle',
      padId: pad.id,
      src: null,
      isPlaying: false,
      isBuffering: false,
      currentTime: 0,
      previewTime: null,
      duration: 0,
      error: true,
    });
    return;
  }

  const isResumingSame = state.mode === 'speech' && state.padId === pad.id && speechLineIdx < lines.length;
  cancelSpeechOnly();
  speechLines = lines;
  speechRagaRef = pad.rag;
  activeAudioIsTts = true;
  if (!isResumingSame) {
    speechLineIdx = 0;
  }
  withNaadAcoustics((n) => n.startTtsAmbienceBed(pad.rag, { introChime: !isResumingSame, duck: true }));
  const token = speechRunToken;
  setState({
    mode: 'speech',
    padId: pad.id,
    src: null,
    isPlaying: true,
    isBuffering: false,
    currentTime: speechLineIdx,
    previewTime: null,
    duration: lines.length,
    error: false,
  });
  speakNextLine(token, pad.id);
}

const syncedTtsR2Keys = new Set<string>();

async function resolveOrSynthesizeGnaniAudio(pad: SacredPad, cleanVerseText: string): Promise<string | null> {
  const cacheHash = await computeTtsCacheHash(`gnani:v1:${cleanVerseText}`);
  const idbKey = `vrind_gnani_tts_v1_${cacheHash}`;
  const edgeText = cleanVerseText
    .replace(/[\r\n]+/g, ' ')
    .replace(/\|\|\s*[०-९\d]+\s*\|\|/g, '')
    .replace(/॥\s*[०-९\d]+\s*॥/g, '')
    .replace(/\[\s*[०-९\d]+\s*\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const edgeHash = await computeTtsCacheHash(`gnani:v1:timbre-v3.0:Shivani:${edgeText}`);
  const edgeR2Key = `tts/${edgeHash}.mp3`;

  const memUrl = ttsObjectUrlCache.get(idbKey);
  if (memUrl) return memUrl;

  const existingFlight = inFlightTtsRequests.get(idbKey);
  if (existingFlight) return existingFlight;

  const promise = (async (): Promise<string | null> => {
    try {
      // L2: Check persistent client IndexedDB before touching Edge/Gnani API
      try {
        const cached = await get<{ bytes: Uint8Array | ArrayBuffer; mime?: string } | Blob | ArrayBuffer>(idbKey);
        if (cached) {
          const blob =
            cached instanceof Blob
              ? cached
              : cached instanceof ArrayBuffer
              ? new Blob([cached], { type: 'audio/mpeg' })
              : cached.bytes
              ? new Blob([cached.bytes as BlobPart], { type: cached.mime || 'audio/mpeg' })
              : null;
          if (blob && blob.size > 64) {
            const url = URL.createObjectURL(blob);
            ttsObjectUrlCache.set(idbKey, url);
            // Quietly backfill global R2 bucket if older IndexedDB audio was created before R2 cache
            if (!syncedTtsR2Keys.has(edgeR2Key) && (blob.type || 'audio/mpeg').includes('mpeg')) {
              syncedTtsR2Keys.add(edgeR2Key);
              void import('../services/r2ArtifactCache')
                .then(async ({ headR2Artifact, uploadGeneratedArtifactToR2 }) => {
                  if (!(await headR2Artifact(edgeR2Key))) {
                    await uploadGeneratedArtifactToR2(edgeR2Key, blob);
                  }
                })
                .catch(() => {});
            }
            return url;
          }
        }
      } catch {}

      // L2.5: Probe global Cloudflare R2 / Edge POP cache before waking /api/tts
      try {
        const { tryFetchR2Artifact } = await import('../services/r2ArtifactCache');
        const r2AudioBlob = await tryFetchR2Artifact(edgeR2Key, 'audio/');
        if (r2AudioBlob && r2AudioBlob.size > 64) {
          syncedTtsR2Keys.add(edgeR2Key);
          const url = URL.createObjectURL(r2AudioBlob);
          ttsObjectUrlCache.set(idbKey, url);
          const buf = await r2AudioBlob.arrayBuffer();
          await set(idbKey, { bytes: new Uint8Array(buf), mime: r2AudioBlob.type || 'audio/mpeg' }).catch(() => {});
          return url;
        }
      } catch {}

      // L3: Fetch via Cloudflare Pages /api/tts (checks Edge Cache + R2 + KV before spending Gnani tokens)
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: cleanVerseText,
          padId: pad.id,
        }),
      });

      if (!res.ok) return null;
      const contentType = (res.headers.get('Content-Type') || '').toLowerCase();
      if (!contentType.includes('audio/') && !contentType.includes('application/octet-stream')) {
        return null;
      }

      const buf = await res.arrayBuffer();
      if (!buf || buf.byteLength < 64) return null;

      const mime = contentType.includes('wav') ? 'audio/wav' : 'audio/mpeg';
      const bytes = new Uint8Array(buf);
      const blob = new Blob([bytes], { type: mime });
      const url = URL.createObjectURL(blob);
      ttsObjectUrlCache.set(idbKey, url);
      await set(idbKey, { bytes, mime }).catch(() => {});
      return url;
    } catch {
      return null;
    } finally {
      inFlightTtsRequests.delete(idbKey);
    }
  })();

  inFlightTtsRequests.set(idbKey, promise);
  return promise;
}

function playResolvedUrlOnAudioElement(
  audio: HTMLAudioElement,
  padId: string,
  src: string,
  options?: { isVoiceTts?: boolean }
): void {
  const isTts = Boolean(options?.isVoiceTts);
  activeAudioIsTts = isTts;

  unlockWebAudioOnGesture();
  if (isSameOriginMediaSrc(src) && !isSafariWebKit()) {
    const loaded = getLoadedNaadAcoustics();
    if (!isTts) {
      // Synchronous clean routing onto sharedAudioContext narrationBus on Chromium/Firefox
      sharedAudioContext.attachCleanNarrationElement(audio);
    } else if (loaded) {
      loaded.attachVoiceMasteringChain(audio, { passthroughClean: false });
    } else {
      sharedAudioContext.attachCleanNarrationElement(audio);
      preloadNaadAcousticsNow();
    }
  } else if (isTts) {
    preloadNaadAcousticsNow();
  }

  let normalizedTargetSrc = src;
  try {
    const origin = typeof window !== 'undefined' && window.location ? window.location.origin : 'https://vrindopnishad.in';
    normalizedTargetSrc = new URL(src, origin).href;
  } catch {}
  const audioMeta = getAudioGestureMeta(audio);
  const alreadyPrestartedSrc = audioMeta.vrindSrc === normalizedTargetSrc;
  const isSameSrc = (state.padId === padId && state.src === src && state.mode === 'audio') || alreadyPrestartedSrc;
  const durNow = Number.isFinite(audio.duration) ? audio.duration : 0;
  const shouldReplayFromStart =
    !isSameSrc ||
    audio.ended ||
    (durNow > 0 && audio.currentTime >= durNow - 0.25);

  audioMeta.vrindPriming = false;
  isPrimingGesture = false;

  if (!alreadyPrestartedSrc) {
    pendingSeekSeconds = null;
    audioMeta.vrindSrc = normalizedTargetSrc;
    audio.src = src;
    audio.currentTime = 0;
    try {
      if (typeof audio.load === 'function') audio.load();
    } catch {}
  } else if (!state.padId || state.padId !== padId) {
    pendingSeekSeconds = null;
  } else if (shouldReplayFromStart) {
    pendingSeekSeconds = null;
    audio.currentTime = 0;
  }

  try {
    audio.defaultPlaybackRate = state.playbackRate;
    audio.playbackRate = state.playbackRate;
  } catch {}

  if (isTts) {
    withNaadAcoustics((n) => n.setVoiceDucking(true));
  }

  setState({
    mode: 'audio',
    padId,
    src,
    isPlaying: true,
    isBuffering: audio.readyState < 2,
    autoplayBlocked: false,
    currentTime: shouldReplayFromStart && !alreadyPrestartedSrc ? 0 : audio.currentTime || 0,
    previewTime: null,
    duration: Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0,
    error: false,
  });

  if (audio.readyState >= 2 && !audio.paused) {
    startAudioClockLoop();
  }

  const p = audio.paused ? audio.play() : Promise.resolve();
  if (p && typeof p.then === 'function') {
    const targetPadId = padId;
    p.then(() => {
      if (state.padId !== targetPadId) return;
      if (audio.paused && state.isPlaying && !isPrimingActiveNow(audio)) {
        // Watchdog for Safari stalling play() silently without throwing NotAllowedError
        setState({ isPlaying: false, isBuffering: false, autoplayBlocked: true });
      } else if (!audio.paused) {
        startAudioClockLoop();
      }
    }).catch((err: unknown) => {
      if (state.padId !== targetPadId) return;
      const e = err as { name?: string };
      if (e?.name === 'AbortError') return;
      if (isTts) getLoadedNaadAcoustics()?.stopTtsAmbienceBed();
      const blocked = e?.name === 'NotAllowedError';
      setState({
        isPlaying: false,
        isBuffering: false,
        autoplayBlocked: blocked,
        error: !blocked,
      });
    });
  }
}

/**
 * Starts pad playback SYNCHRONOUSLY within the calling click/tap stack frame so strict
 * browser autoplay policies (iOS WebKit, macOS Safari, mobile Chrome) allow audio immediately.
 * Uses free static MP3s for Hit Chaurasi, and studio-mastered + BGM-bedded Gnani/Web Speech TTS for padas.
 */
export function playPadNow(pad: SacredPad): void {
  if (!pad) return;
  const staticSrc = resolvePadAudioSrc(pad);
  primeSacredAudioOnGesture(staticSrc || null);
  activePadRef = pad;
  if (pad.id) saveStoredLastAudioPadId(pad.id);
  speechRagaRef = pad.rag;
  ensureNaadSpeedSyncBound();
  preloadNaadAcousticsNow();
  getLoadedNaadAcoustics()?.updateTuning(pad.rag);
  stopAudioClockOnly();
  stopNaadLoopOnly();

  asyncAudioRequestToken += 1;
  const reqToken = asyncAudioRequestToken;

  const audio = getOrCreateAudio();

  // 1. Free Static CDN Audio (Hit Chaurasi 1..84 — already recorded acoustically, no synth BGM overlap)
  if (staticSrc && audio) {
    cancelSpeechOnly();
    getLoadedNaadAcoustics()?.stopTtsAmbienceBed();
    playResolvedUrlOnAudioElement(audio, pad.id, staticSrc, { isVoiceTts: false });
    return;
  }

  // 2. Existing synthesized Gnani audio already attached for this Pad -> resume synchronously with studio BGM
  if (audio && state.mode === 'audio' && state.padId === pad.id && state.src && state.src.startsWith('blob:')) {
    cancelSpeechOnly();
    withNaadAcoustics((n) => n.startTtsAmbienceBed(pad.rag, { introChime: false, duck: true }));
    playResolvedUrlOnAudioElement(audio, pad.id, state.src, { isVoiceTts: true });
    return;
  }

  // Wait for full verse hydration if this is an unhydrated catalog stub so we never waste tokens on stub titles
  if (pad.isStub && (!pad.verses || pad.verses.length === 0)) {
    setState({
      mode: 'audio',
      padId: pad.id,
      src: null,
      isPlaying: true,
      isBuffering: true,
      currentTime: 0,
      previewTime: null,
      duration: 0,
      error: false,
    });
    return;
  }

  // 2b. Resume active Web Speech recitation synchronously from exact paused line
  if (state.mode === 'speech' && state.padId === pad.id && speechLines.length > 0 && speechLineIdx < speechLines.length) {
    startBrowserSpeechFallback(pad);
    return;
  }

  if (audio) {
    try {
      if (!audio.paused) audio.pause();
    } catch {}
  }

  const cleanVerseText = extractMainSpeakableVerseText(pad);
  if (!cleanVerseText) {
    startBrowserSpeechFallback(pad);
    return;
  }

  // Unlock iOS/Safari HTMLAudioElement + Web Speech inside user tap gesture frame & start entrance BGM bed
  if (audio) {
    primeAudioElementGesture(audio);
  }
  primeSpeechSynthesisGesture();
  activeAudioIsTts = true;
  withNaadAcoustics((n) => n.startTtsAmbienceBed(pad.rag, { introChime: true, duck: true }));

  // Put UI immediately in deterministic loading/playing state with double-click lock
  cancelSpeechOnly();
  setState({
    mode: 'audio',
    padId: pad.id,
    src: null,
    isPlaying: true,
    isBuffering: true,
    currentTime: 0,
    previewTime: null,
    duration: 0,
    error: false,
  });

  void (async () => {
    try {
      const ttsUrl = await resolveOrSynthesizeGnaniAudio(pad, cleanVerseText);
      if (reqToken !== asyncAudioRequestToken) return;

      if (ttsUrl && audio) {
        playResolvedUrlOnAudioElement(audio, pad.id, ttsUrl, { isVoiceTts: true });
        return;
      }

      // Graceful automatic fallback to built-in Devanagari Web Speech with soft verse transitions
      startBrowserSpeechFallback(pad);
    } catch {
      if (reqToken === asyncAudioRequestToken) {
        startBrowserSpeechFallback(pad);
      }
    }
  })();
}

export function startNaadMeditation(pad: SacredPad): void {
  if (!pad || typeof window === 'undefined') return;
  unlockWebAudioOnGesture();
  activePadRef = pad;
  if (pad.id) saveStoredLastAudioPadId(pad.id);

  asyncAudioRequestToken += 1;
  pendingSeekSeconds = null;
  cancelSpeechOnly();
  getLoadedNaadAcoustics()?.stopTtsAmbienceBed();
  stopAudioClockOnly();
  stopNaadLoopOnly();
  activeAudioIsTts = false;

  if (singletonAudio && !singletonAudio.paused) {
    try {
      singletonAudio.pause();
    } catch {}
  }

  preloadNaadAcousticsNow();
  withNaadAcoustics((n) => n.startTanpura(pad.rag));

  const stanzaCount = Math.max(1, pad.verses?.length || 4);
  const targetDuration = Math.max(32, stanzaCount * 8);
  const resumingSame = state.mode === 'naad' && state.padId === pad.id && state.currentTime < targetDuration - 0.5;
  const startSec = resumingSame ? state.currentTime : 0;
  if (!resumingSame) {
    naadStepIdx = 0;
  }
  naadLastTickMs = performance.now();
  naadBansuriAccumSec = 0;

  setState({
    mode: 'naad',
    padId: pad.id,
    src: null,
    isPlaying: true,
    isBuffering: false,
    currentTime: startSec,
    previewTime: null,
    duration: targetDuration,
    error: false,
  });

  withNaadAcoustics((n) => n.playBansuriNote(pad.rag, NAAD_RAGA_MOTIF[naadStepIdx]));

  naadClockTimer = window.setInterval(() => {
    if (state.mode !== 'naad' || !state.isPlaying) {
      stopNaadLoopOnly();
      return;
    }
    const now = performance.now();
    const rawDeltaSec = Math.min(0.4, Math.max(0, (now - naadLastTickMs) / 1000));
    naadLastTickMs = now;
    const rate = Math.max(0.5, state.playbackRate || 1.0);
    const scaledDelta = rawDeltaSec * rate;

    naadBansuriAccumSec += scaledDelta;
    if (naadBansuriAccumSec >= 2.5) {
      naadBansuriAccumSec = naadBansuriAccumSec % 2.5;
      naadStepIdx = (naadStepIdx + 1) % NAAD_RAGA_MOTIF.length;
      withNaadAcoustics((n) => n.playBansuriNote(pad.rag, NAAD_RAGA_MOTIF[naadStepIdx]));
    }

    const next = state.currentTime + scaledDelta;
    if (next >= targetDuration) {
      if (loadStoredRepeatMode() === 'one') {
        naadStepIdx = 0;
        setState({ currentTime: 0, previewTime: null });
      } else {
        stopNaadLoopOnly();
        setState({ isPlaying: false, currentTime: 0, previewTime: null });
        if (onTrackEndedCallback) onTrackEndedCallback();
      }
      return;
    }
    if (Math.abs(next - state.currentTime) >= 0.08) {
      setState({ currentTime: next });
    }
  }, 100);
}

export function pauseAudioNow(): void {
  asyncAudioRequestToken += 1;
  stopAudioClockOnly();
  if (singletonAudio && !singletonAudio.paused) {
    try {
      singletonAudio.pause();
    } catch {}
  }
  cancelSpeechOnly();
  stopNaadLoopOnly();
  getLoadedNaadAcoustics()?.stopTtsAmbienceBed();
  setState({ isPlaying: false, isBuffering: false, previewTime: null });
}

export function resumeAudioNow(): void {
  if (state.isPlaying) return;
  if (activePadRef) {
    playPadNow(activePadRef);
  }
}

export function setNarrationVolume(vol01: number): void {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(vol01) ? vol01 : 1));
  if (singletonAudio) {
    try {
      singletonAudio.volume = clamped;
    } catch {}
  }
}

export function setAudioScrubPreview(seconds: number): void {
  if (!Number.isFinite(seconds)) return;
  const maxDur = state.duration > 0 ? state.duration : Math.max(0, seconds);
  const clamped = Math.min(maxDur, Math.max(0, seconds));
  setState({ previewTime: clamped });
}

export function cancelAudioScrubPreview(): void {
  if (state.previewTime !== null) {
    setState({ previewTime: null });
  }
}

export function commitAudioScrub(seconds?: number): void {
  const target = typeof seconds === 'number' && Number.isFinite(seconds) ? seconds : state.previewTime;
  if (target === null || target === undefined || !Number.isFinite(target)) {
    cancelAudioScrubPreview();
    return;
  }
  seekAudioNow(target);
}

export function setAudioPlaybackRate(rate: number): void {
  const nextRate = playbackPaceToRate(rate);
  if (Math.abs(nextRate - state.playbackRate) < 0.005) return;
  setState({ playbackRate: nextRate });

  if (singletonAudio && state.mode === 'audio') {
    try {
      singletonAudio.defaultPlaybackRate = nextRate;
      singletonAudio.playbackRate = nextRate;
    } catch {}
  }

  if (state.mode === 'speech' && state.isPlaying && speechLines.length > 0 && state.padId) {
    const curPadId = state.padId;
    cancelSpeechOnly();
    speakNextLine(speechRunToken, curPadId);
  }
}

export function getAudioPlaybackRate(): number {
  return state.playbackRate;
}

export function seekAudioNow(seconds: number): void {
  if (!Number.isFinite(seconds) || seconds < 0) return;
  const nextSeekSeq = state.lastSeekSeq + 1;

  if (state.mode === 'audio' && singletonAudio) {
    const dur = Number.isFinite(singletonAudio.duration) && singletonAudio.duration > 0
      ? singletonAudio.duration
      : state.duration;
    const clamped = dur > 0 ? Math.min(dur, Math.max(0, seconds)) : Math.max(0, seconds);
    if (singletonAudio.readyState >= 1 && Number.isFinite(singletonAudio.duration) && singletonAudio.duration > 0) {
      pendingSeekSeconds = null;
      try {
        singletonAudio.currentTime = clamped;
      } catch {}
    } else {
      pendingSeekSeconds = clamped;
    }
    setState({ currentTime: clamped, previewTime: null, lastSeekSeq: nextSeekSeq });
  } else if (state.mode === 'naad') {
    const dur = Math.max(1, state.duration || 32);
    const clamped = Math.min(dur, Math.max(0, seconds));
    naadLastTickMs = performance.now();
    setState({ currentTime: clamped, previewTime: null, lastSeekSeq: nextSeekSeq });
  } else if (state.mode === 'speech' && speechLines.length > 0 && state.padId) {
    const nextIdx = Math.min(speechLines.length - 1, Math.max(0, Math.floor(seconds)));
    const wasPlaying = state.isPlaying;
    cancelSpeechOnly();
    speechLineIdx = nextIdx;
    setState({ currentTime: nextIdx, previewTime: null, lastSeekSeq: nextSeekSeq });
    if (wasPlaying) {
      speakNextLine(speechRunToken, state.padId);
    }
  }
}

export function resolveActiveStanzaIndex(
  snap: AudioEngineSnapshot,
  padId: string | undefined | null,
  totalStanzas: number,
  pad?: SacredPad | null
): number {
  const padForRanges = pad || (activePadRef && activePadRef.id === padId ? activePadRef : null);
  return resolveStanzaIndexFromTimeline({
    snap,
    pad: padForRanges,
    padId,
    totalStanzas,
    includePaused: true,
  });
}

export function seekPadToStanza(pad: SacredPad, stanzaIdx: number, totalStanzas: number): void {
  if (!pad?.id || totalStanzas <= 0 || state.padId !== pad.id || state.mode === 'idle') return;
  activePadRef = pad;
  const target = getSeekTargetForStanza({
    pad,
    stanzaIdx,
    totalStanzas,
    duration: state.duration,
    mode: state.mode,
  });
  seekAudioNow(target);
}

export { computeStanzaRanges };

export function getAudioEngineSnapshot(): AudioEngineSnapshot {
  return { ...state };
}

export function subscribeAudioEngine(listener: EngineListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setAudioEndedHandler(handler: (() => void) | null): void {
  onTrackEndedCallback = handler;
}
