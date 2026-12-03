import { get, set } from 'idb-keyval';
import type { SacredPad } from '../types/devotional';
import { loadStoredRepeatMode, resolvePadAudioSrc, saveStoredLastAudioPadId } from './chaurasiAudio';
import {
  computeTtsCacheHash,
  extractMainSpeakableVerseLines,
  extractMainSpeakableVerseText,
} from './gnaniTtsHelper';
import { naadAcoustics } from './naadAcoustics';

export interface AudioEngineSnapshot {
  mode: 'idle' | 'audio' | 'speech' | 'naad';
  padId: string | null;
  src: string | null;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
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
let naadClockTimer: number | null = null;
let naadBansuriTimer: number | null = null;
let naadStepIdx = 0;
const NAAD_RAGA_MOTIF = [0, 2, 4, 2, 5, 4, 3, 1, 0, 4, 6, 7, 5, 4, 2, 0];

// Live cadence sync: adjust Gnani TTS playbackRate immediately when user taps speed slider
naadAcoustics.subscribe((ns) => {
  if (singletonAudio && activeAudioIsTts && state.mode === 'audio') {
    try {
      singletonAudio.playbackRate = ns.speechSpeed;
    } catch {}
  }
});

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

function stopNaadLoopOnly() {
  if (typeof window === 'undefined') return;
  if (naadClockTimer !== null) {
    window.clearInterval(naadClockTimer);
    naadClockTimer = null;
  }
  if (naadBansuriTimer !== null) {
    window.clearInterval(naadBansuriTimer);
    naadBansuriTimer = null;
  }
}

let state: AudioEngineSnapshot = {
  mode: 'idle',
  padId: null,
  src: null,
  isPlaying: false,
  isBuffering: false,
  currentTime: 0,
  duration: 0,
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

function getOrCreateAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (singletonAudio) return singletonAudio;

  const audio = new Audio();
  audio.preload = 'metadata';

  audio.addEventListener('loadedmetadata', () => {
    if (isPrimingGesture) return;
    setState({
      duration: Number.isFinite(audio.duration) ? audio.duration : 0,
      isBuffering: false,
    });
  });

  audio.addEventListener('timeupdate', () => {
    if (isPrimingGesture) return;
    setState({
      currentTime: Number.isFinite(audio.currentTime) ? audio.currentTime : 0,
      duration: Number.isFinite(audio.duration) ? audio.duration : state.duration,
    });
  });

  audio.addEventListener('waiting', () => {
    if (isPrimingGesture) return;
    if (state.mode === 'audio' && state.isPlaying) {
      setState({ isBuffering: true });
    }
  });

  audio.addEventListener('canplay', () => {
    if (isPrimingGesture) return;
    setState({ isBuffering: false });
  });

  audio.addEventListener('playing', () => {
    if (isPrimingGesture) return;
    setState({ isPlaying: true, isBuffering: false, error: false });
    if (activeAudioIsTts) {
      naadAcoustics.setVoiceDucking(true);
    }
  });

  audio.addEventListener('pause', () => {
    if (isPrimingGesture) return;
    if (state.mode === 'audio' && !audio.ended && !state.isBuffering) {
      setState({ isPlaying: false, isBuffering: false });
      naadAcoustics.setVoiceDucking(false);
    }
  });

  audio.addEventListener('error', () => {
    if (isPrimingGesture) return;
    if (state.mode === 'audio') {
      setState({ isPlaying: false, isBuffering: false, error: true });
      naadAcoustics.stopTtsAmbienceBed();
    }
  });

  audio.addEventListener('ended', () => {
    if (isPrimingGesture) return;
    if (state.mode !== 'audio') return;
    if (loadStoredRepeatMode() === 'one') {
      audio.currentTime = 0;
      audio.play().catch(() => {
        setState({ isPlaying: false });
      });
      return;
    }
    if (activeAudioIsTts) {
      naadAcoustics.setVoiceDucking(false);
      naadAcoustics.playStanzaTransitionCue(speechRagaRef, 0, 'complete');
      naadAcoustics.stopTtsAmbienceBed();
    }
    if (onTrackEndedCallback) {
      onTrackEndedCallback();
    } else {
      setState({ isPlaying: false });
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
    naadAcoustics.setVoiceDucking(false);
    naadAcoustics.playStanzaTransitionCue(speechRagaRef, 0, 'complete');
    naadAcoustics.stopTtsAmbienceBed();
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
  utterance.rate = naadAcoustics.getSnapshot().speechSpeed;
  utterance.pitch = 0.98;

  utterance.onstart = () => {
    if (token !== speechRunToken) return;
    naadAcoustics.setVoiceDucking(true);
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

    // Unduck BGM briefly + whisper Kartal & Raga breath pause between verses
    naadAcoustics.setVoiceDucking(false);
    naadAcoustics.playStanzaTransitionCue(speechRagaRef, completedIdx, 'bridge');
    speechBridgeTimer = window.setTimeout(() => {
      speechBridgeTimer = null;
      if (token !== speechRunToken) return;
      naadAcoustics.setVoiceDucking(true);
      speakNextLine(token, padId);
    }, 420);
  };

  utterance.onerror = () => {
    if (token !== speechRunToken) return;
    naadAcoustics.stopTtsAmbienceBed();
    setState({ isPlaying: false, isBuffering: false, error: true });
  };

  try {
    window.speechSynthesis.speak(utterance);
  } catch {
    naadAcoustics.stopTtsAmbienceBed();
    setState({ isPlaying: false, isBuffering: false, error: true });
  }
}

function startBrowserSpeechFallback(pad: SacredPad): void {
  const lines = extractMainSpeakableVerseLines(pad);
  if (lines.length === 0 || typeof window === 'undefined' || !('speechSynthesis' in window)) {
    naadAcoustics.stopTtsAmbienceBed();
    setState({
      mode: 'idle',
      padId: pad.id,
      src: null,
      isPlaying: false,
      isBuffering: false,
      currentTime: 0,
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
  naadAcoustics.startTtsAmbienceBed(pad.rag, { introChime: !isResumingSame, duck: true });
  const token = speechRunToken;
  setState({
    mode: 'speech',
    padId: pad.id,
    src: null,
    isPlaying: true,
    isBuffering: false,
    currentTime: speechLineIdx,
    duration: lines.length,
    error: false,
  });
  speakNextLine(token, pad.id);
}

async function resolveOrSynthesizeGnaniAudio(pad: SacredPad, cleanVerseText: string): Promise<string | null> {
  const cacheHash = await computeTtsCacheHash(`gnani:v1:${cleanVerseText}`);
  const idbKey = `vrind_gnani_tts_v1_${cacheHash}`;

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
            return url;
          }
        }
      } catch {}

      // L3: Fetch via Cloudflare Pages /api/tts (checks Edge Cache + KV before spending Gnani tokens)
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

  if (isTts && isSameOriginMediaSrc(src)) {
    naadAcoustics.attachVoiceMasteringChain(audio);
  }

  const isSameSrc = state.padId === padId && state.src === src && state.mode === 'audio';
  if (!isSameSrc) {
    audio.src = src;
    audio.currentTime = 0;
  }
  try {
    audio.playbackRate = isTts ? naadAcoustics.getSnapshot().speechSpeed : 1.0;
  } catch {}

  if (isTts) {
    naadAcoustics.setVoiceDucking(true);
  }

  setState({
    mode: 'audio',
    padId,
    src,
    isPlaying: true,
    isBuffering: audio.readyState < 2,
    currentTime: isSameSrc ? audio.currentTime || 0 : 0,
    duration: isSameSrc && Number.isFinite(audio.duration) ? audio.duration : 0,
    error: false,
  });

  const p = audio.play();
  if (p && typeof p.catch === 'function') {
    const targetPadId = padId;
    p.catch((err: any) => {
      if (state.padId !== targetPadId) return;
      if (err?.name === 'AbortError') return;
      if (isTts) naadAcoustics.stopTtsAmbienceBed();
      setState({
        isPlaying: false,
        isBuffering: false,
        error: err?.name !== 'NotAllowedError',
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
  if (pad.id) saveStoredLastAudioPadId(pad.id);
  speechRagaRef = pad.rag;
  naadAcoustics.updateTuning(pad.rag);
  stopNaadLoopOnly();

  asyncAudioRequestToken += 1;
  const reqToken = asyncAudioRequestToken;

  const staticSrc = resolvePadAudioSrc(pad);
  const audio = getOrCreateAudio();

  // 1. Free Static CDN Audio (Hit Chaurasi 1..84 — already recorded acoustically, no synth BGM overlap)
  if (staticSrc && audio) {
    cancelSpeechOnly();
    naadAcoustics.stopTtsAmbienceBed();
    playResolvedUrlOnAudioElement(audio, pad.id, staticSrc, { isVoiceTts: false });
    return;
  }

  // 2. Existing synthesized Gnani audio already attached for this Pad -> resume synchronously with studio BGM
  if (audio && state.mode === 'audio' && state.padId === pad.id && state.src && state.src.startsWith('blob:')) {
    cancelSpeechOnly();
    naadAcoustics.startTtsAmbienceBed(pad.rag, { introChime: false, duck: true });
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
      duration: 0,
      error: false,
    });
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
  naadAcoustics.startTtsAmbienceBed(pad.rag, { introChime: true, duck: true });

  // Put UI immediately in deterministic loading/playing state with double-click lock
  cancelSpeechOnly();
  setState({
    mode: 'audio',
    padId: pad.id,
    src: null,
    isPlaying: true,
    isBuffering: true,
    currentTime: 0,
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
  if (pad.id) saveStoredLastAudioPadId(pad.id);

  asyncAudioRequestToken += 1;
  cancelSpeechOnly();
  naadAcoustics.stopTtsAmbienceBed();
  stopNaadLoopOnly();
  activeAudioIsTts = false;

  if (singletonAudio && !singletonAudio.paused) {
    try {
      singletonAudio.pause();
    } catch {}
  }

  naadAcoustics.startTanpura(pad.rag);

  const stanzaCount = Math.max(1, pad.verses?.length || 4);
  const targetDuration = Math.max(32, stanzaCount * 8);
  const resumingSame = state.mode === 'naad' && state.padId === pad.id && state.currentTime < targetDuration - 1;
  const startSec = resumingSame ? state.currentTime : 0;
  naadStepIdx = 0;

  setState({
    mode: 'naad',
    padId: pad.id,
    src: null,
    isPlaying: true,
    isBuffering: false,
    currentTime: startSec,
    duration: targetDuration,
    error: false,
  });

  naadAcoustics.playBansuriNote(pad.rag, NAAD_RAGA_MOTIF[0]);

  naadBansuriTimer = window.setInterval(() => {
    if (state.mode !== 'naad' || !state.isPlaying) {
      stopNaadLoopOnly();
      return;
    }
    naadStepIdx = (naadStepIdx + 1) % NAAD_RAGA_MOTIF.length;
    naadAcoustics.playBansuriNote(pad.rag, NAAD_RAGA_MOTIF[naadStepIdx]);
  }, 2500);

  naadClockTimer = window.setInterval(() => {
    if (state.mode !== 'naad' || !state.isPlaying) {
      stopNaadLoopOnly();
      return;
    }
    const next = state.currentTime + 0.5;
    if (next >= targetDuration) {
      if (loadStoredRepeatMode() === 'one') {
        setState({ currentTime: 0 });
      } else {
        stopNaadLoopOnly();
        setState({ isPlaying: false, currentTime: 0 });
        if (onTrackEndedCallback) onTrackEndedCallback();
      }
      return;
    }
    setState({ currentTime: next });
  }, 500);
}

export function pauseAudioNow(): void {
  asyncAudioRequestToken += 1;
  if (singletonAudio && !singletonAudio.paused) {
    try {
      singletonAudio.pause();
    } catch {}
  }
  cancelSpeechOnly();
  stopNaadLoopOnly();
  naadAcoustics.stopTtsAmbienceBed();
  setState({ isPlaying: false, isBuffering: false });
}

export function seekAudioNow(seconds: number): void {
  if (!Number.isFinite(seconds) || seconds < 0) return;
  if (state.mode === 'audio' && singletonAudio) {
    singletonAudio.currentTime = seconds;
    setState({ currentTime: seconds });
  } else if (state.mode === 'naad') {
    const dur = Math.max(1, state.duration || 32);
    setState({ currentTime: Math.min(dur, seconds) });
  } else if (state.mode === 'speech' && speechLines.length > 0 && state.padId) {
    const nextIdx = Math.min(speechLines.length - 1, Math.max(0, Math.floor(seconds)));
    const wasPlaying = state.isPlaying;
    cancelSpeechOnly();
    speechLineIdx = nextIdx;
    setState({ currentTime: nextIdx });
    if (wasPlaying) {
      speakNextLine(speechRunToken, state.padId);
    }
  }
}

export function resolveActiveStanzaIndex(
  snap: AudioEngineSnapshot,
  padId: string | undefined | null,
  totalStanzas: number
): number {
  if (!padId || snap.padId !== padId || !snap.isPlaying || totalStanzas <= 0 || snap.duration <= 0) {
    return -1;
  }
  if (snap.mode === 'speech') {
    const ratio = Math.max(0, Math.min(0.999, snap.currentTime / snap.duration));
    return Math.min(totalStanzas - 1, Math.floor(ratio * totalStanzas));
  }
  if (snap.mode === 'naad') {
    const ratio = Math.max(0, Math.min(0.999, snap.currentTime / snap.duration));
    return Math.min(totalStanzas - 1, Math.floor(ratio * totalStanzas));
  }
  // Gentle 4% opening allowance for sung Padavali instrumental intro
  const intro = snap.duration > 30 ? Math.min(8, snap.duration * 0.04) : 0;
  const effective = Math.max(1, snap.duration - intro);
  const ratio = Math.max(0, Math.min(0.999, (snap.currentTime - intro) / effective));
  return Math.min(totalStanzas - 1, Math.floor(ratio * totalStanzas));
}

export function seekPadToStanza(pad: SacredPad, stanzaIdx: number, totalStanzas: number): void {
  if (!pad?.id || totalStanzas <= 0 || state.padId !== pad.id) return;
  const safeIdx = Math.max(0, Math.min(totalStanzas - 1, stanzaIdx));
  const dur = state.duration > 0 ? state.duration : totalStanzas * 8;
  const intro = state.mode === 'audio' && dur > 30 ? Math.min(8, dur * 0.04) : 0;
  const effective = Math.max(1, dur - intro);
  const target = intro + (safeIdx / totalStanzas) * effective + 0.05;
  seekAudioNow(target);
}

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
