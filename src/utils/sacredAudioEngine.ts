import type { SacredPad } from '../types/devotional';
import { extractPurePadaTitle } from './padaTitle';
import { loadStoredRepeatMode, resolvePadAudioSrc, saveStoredLastAudioPadId } from './chaurasiAudio';

export interface AudioEngineSnapshot {
  mode: 'idle' | 'audio' | 'speech';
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

let speechLines: string[] = [];
let speechLineIdx = 0;
let speechRunToken = 0;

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
    setState({
      duration: Number.isFinite(audio.duration) ? audio.duration : 0,
      isBuffering: false,
    });
  });

  audio.addEventListener('timeupdate', () => {
    setState({
      currentTime: Number.isFinite(audio.currentTime) ? audio.currentTime : 0,
      duration: Number.isFinite(audio.duration) ? audio.duration : state.duration,
    });
  });

  audio.addEventListener('waiting', () => {
    if (state.mode === 'audio' && state.isPlaying) {
      setState({ isBuffering: true });
    }
  });

  audio.addEventListener('canplay', () => {
    setState({ isBuffering: false });
  });

  audio.addEventListener('playing', () => {
    setState({ isPlaying: true, isBuffering: false, error: false });
  });

  audio.addEventListener('pause', () => {
    // Do not clear state if another track/speech took over
    if (state.mode === 'audio' && !audio.ended) {
      setState({ isPlaying: false, isBuffering: false });
    }
  });

  audio.addEventListener('error', () => {
    if (state.mode === 'audio') {
      setState({ isPlaying: false, isBuffering: false, error: true });
    }
  });

  audio.addEventListener('ended', () => {
    if (state.mode !== 'audio') return;
    if (loadStoredRepeatMode() === 'one') {
      audio.currentTime = 0;
      audio.play().catch(() => {
        setState({ isPlaying: false });
      });
      return;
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

function cancelSpeechOnly() {
  speechRunToken += 1;
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {}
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
    speechLineIdx = 0;
    setState({ isPlaying: false, currentTime: 0 });
    if (onTrackEndedCallback) onTrackEndedCallback();
    return;
  }

  const text = speechLines[speechLineIdx];
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'hi-IN';
  utterance.rate = 0.86;
  utterance.pitch = 1.0;

  utterance.onend = () => {
    if (token !== speechRunToken) return;
    speechLineIdx += 1;
    setState({ currentTime: Math.min(speechLines.length, speechLineIdx) });
    speakNextLine(token, padId);
  };

  utterance.onerror = () => {
    if (token !== speechRunToken) return;
    setState({ isPlaying: false, isBuffering: false, error: true });
  };

  try {
    window.speechSynthesis.speak(utterance);
  } catch {
    setState({ isPlaying: false, isBuffering: false, error: true });
  }
}

function buildSpeechLines(pad: SacredPad): string[] {
  const lines: string[] = [];
  const pure = extractPurePadaTitle(pad.titleDevanagari).title;
  if (pure) lines.push(pure);
  if (Array.isArray(pad.verses)) {
    for (const v of pad.verses) {
      if (Array.isArray(v.linesDevanagari)) {
        for (const l of v.linesDevanagari) {
          const clean = String(l || '').replace(/\|\|\s*[०-९\d]+\s*\|\|/g, '').trim();
          if (clean) lines.push(clean);
        }
      }
    }
  }
  return lines;
}

/**
 * Starts pad playback SYNCHRONOUSLY within the calling click/tap stack frame so strict
 * browser autoplay policies (iOS WebKit, macOS Safari, mobile Chrome) allow audio immediately
 * even before lazy player chunks finish mounting.
 */
export function playPadNow(pad: SacredPad): void {
  if (!pad) return;
  if (pad.id) saveStoredLastAudioPadId(pad.id);

  const src = resolvePadAudioSrc(pad);
  const audio = getOrCreateAudio();

  if (src && audio) {
    cancelSpeechOnly();
    const isSameSrc = state.padId === pad.id && state.src === src && state.mode === 'audio';
    if (!isSameSrc) {
      audio.src = src;
      audio.currentTime = 0;
    }
    setState({
      mode: 'audio',
      padId: pad.id,
      src,
      isPlaying: true,
      isBuffering: audio.readyState < 2,
      currentTime: isSameSrc ? audio.currentTime || 0 : 0,
      duration: isSameSrc && Number.isFinite(audio.duration) ? audio.duration : 0,
      error: false,
    });

    const p = audio.play();
    if (p && typeof p.catch === 'function') {
      const targetPadId = pad.id;
      p.catch((err: any) => {
        if (state.padId !== targetPadId) return;
        // AbortError occurs harmlessly when user taps Next quickly while loading
        if (err?.name === 'AbortError') return;
        setState({
          isPlaying: false,
          isBuffering: false,
          error: err?.name !== 'NotAllowedError',
        });
      });
    }
    return;
  }

  // Fallback for non-MP3 Sacred Padas: built-in Devanagari Speech Recitation (hi-IN, $0 zero API cost)
  if (audio) {
    try {
      audio.pause();
    } catch {}
  }

  const lines = buildSpeechLines(pad);
  if (lines.length === 0 || typeof window === 'undefined' || !('speechSynthesis' in window)) {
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
  if (!isResumingSame) {
    speechLineIdx = 0;
  }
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

export function pauseAudioNow(): void {
  if (singletonAudio && !singletonAudio.paused) {
    try {
      singletonAudio.pause();
    } catch {}
  }
  cancelSpeechOnly();
  setState({ isPlaying: false, isBuffering: false });
}

export function seekAudioNow(seconds: number): void {
  if (!Number.isFinite(seconds) || seconds < 0) return;
  if (state.mode === 'audio' && singletonAudio) {
    singletonAudio.currentTime = seconds;
    setState({ currentTime: seconds });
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
