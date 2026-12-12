/**
 * FocusSanctuaryView — Calm, Minimal, Focus-First Generative Audio Sanctuary (Phase 2)
 *
 * Strictly ordered top-to-bottom default view:
 * 1. State pill (role="status", aria-live="polite", debounced ~400 ms)
 * 2. One big Play/Pause hero button (+ contrast-aware spinner)
 * 3. Five Focus Modes in a matte sliding capsule strip (sound-character descriptions only)
 * 4. Master volume + 4 live LayerMixer sliders (Bed / Texture / Melody / Noise)
 * 5. Session timer (Pomodoro / Custom / Open-ended) + optional Keep-Screen-On Wake Lock
 * 6. Side-tap AnalyserNode visualizer toggle (off by default, <= 30 fps, visibility-gated)
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Eye,
  EyeOff,
  Music2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Sliders,
  Sun,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  FOCUS_MODE_PRESETS,
  FOCUS_PRESETS_BY_ID,
  generativeFocusEngine,
  loadPersistedFocusSettings,
  savePersistedFocusSettings,
  type FocusLayerMix,
  type FocusModeId,
  type GenerativeFocusSnapshot,
} from '../../audio/generativeFocusEngine';
import type { LayerMixer, LayerMixerKey } from '../../audio/layerMixer';
import { musicEngine } from '../../audio/musicEngine';
import { sharedAudioContext } from '../../audio/sharedAudioContext';
import { useSlidingIndicator } from '../../hooks/useSlidingIndicator';
import { IOSSpinner } from '../common/IOSActivityIndicator';
import type { MusicEngineSnapshot, MusicTrack } from '../../types/music';

export interface FocusSanctuaryViewProps {
  musicSnap: MusicEngineSnapshot;
  layerMixer?: LayerMixer;
  quickTracks?: MusicTrack[];
  onPlayQuickTrack?: (trackId: string) => void;
  busyTrackId?: string | null;
}

type TimerPresetKind = 'open' | '25' | '50' | '15' | 'custom';

function formatCountdown(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m.toString().padStart(2, '0')}:${r.toString().padStart(2, '0')}`;
}

export const FocusSanctuaryView: React.FC<FocusSanctuaryViewProps> = ({
  musicSnap,
  layerMixer = generativeFocusEngine,
  quickTracks = [],
  onPlayQuickTrack,
  busyTrackId = null,
}) => {
  if (typeof window !== 'undefined') (window as unknown as { __vrindTrackRender?: (k: string) => void }).__vrindTrackRender?.('FocusSanctuaryView');
  const [showCustomMix, setShowCustomMix] = useState(false);
  const [showTimerOptions, setShowTimerOptions] = useState(false);
  const [genSnap, setGenSnap] = useState<GenerativeFocusSnapshot>(() => generativeFocusEngine.getSnapshot());
  const [pendingModeReq, setPendingModeReq] = useState(0);
  const modeReqCounterRef = useRef(0);
  const [visualizerEnabled, setVisualizerEnabled] = useState<boolean>(
    () => loadPersistedFocusSettings().visualizerEnabled
  );
  const [wakeLockEnabled, setWakeLockEnabled] = useState<boolean>(
    () => loadPersistedFocusSettings().wakeLockEnabled
  );
  const [wakeLockHint, setWakeLockHint] = useState<string | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);

  // Unified Session Timer wired onto musicEngine.sleepTimer / sleepGain
  const [timerPreset, setTimerPreset] = useState<TimerPresetKind>(() => loadPersistedFocusSettings().timerMode || '25');
  const [customMinutes, setCustomMinutes] = useState<number>(() => loadPersistedFocusSettings().pomodoroWorkMin || 25);
  const [fadeSec, setFadeSec] = useState<number>(() => loadPersistedFocusSettings().timerFadeSec || 12);
  const timerDisplayRef = useRef<HTMLSpanElement | null>(null);

  // Scoped container & Play button refs for strict keyboard shortcut scoping
  const sanctuaryRootRef = useRef<HTMLDivElement | null>(null);
  const heroPlayBtnRef = useRef<HTMLButtonElement | null>(null);
  const wakeLockSentinelRef = useRef<{ release: () => Promise<void> } | null>(null);

  // Direct DOM refs for 0-React-re-render drag readouts & <=30fps AnalyserNode visualizer
  const outerRingRef = useRef<HTMLDivElement | null>(null);
  const innerRingRef = useRef<HTMLDivElement | null>(null);
  const masterPctRef = useRef<HTMLSpanElement | null>(null);
  const masterInputRef = useRef<HTMLInputElement | null>(null);
  const masterPersistTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const layerPctRefs = useRef<Partial<Record<LayerMixerKey, HTMLSpanElement | null>>>({});
  const layerInputRefs = useRef<Partial<Record<LayerMixerKey, HTMLInputElement | null>>>({});
  const layerPersistTimersRef = useRef<Partial<Record<LayerMixerKey, ReturnType<typeof setTimeout>>>>({});

  const { containerRef: modeBarRef, setItemRef: setModeRef, pillStyle: modePill } = useSlidingIndicator<FocusModeId>(
    genSnap.modeId,
    [FOCUS_MODE_PRESETS.length]
  );

  useEffect(() => {
    const unsub = generativeFocusEngine.subscribe(setGenSnap);
    return unsub;
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    return () => {
      if (masterPersistTimerRef.current) clearTimeout(masterPersistTimerRef.current);
      Object.values(layerPersistTimersRef.current).forEach((t) => {
        if (t) clearTimeout(t);
      });
    };
  }, []);

  const activePreset = FOCUS_PRESETS_BY_ID[genSnap.modeId] || FOCUS_MODE_PRESETS[0];
  const isPlayingFocus = genSnap.active && musicSnap.isPlaying;
  const isInterrupted = musicSnap.audioContextState === 'interrupted';
  const isAutoplayBlocked = Boolean(musicSnap.autoplayBlocked && !musicSnap.isPlaying);
  const isTransitioning = musicSnap.state === 'CROSSFADING' || pendingModeReq > 0;
  const isLoading = musicSnap.state === 'LOADING' || musicSnap.state === 'BUFFERING';
  const isError = musicSnap.state === 'ERROR';
  const isPaused = !isPlayingFocus && !isTransitioning && !isLoading && !isError && !isInterrupted && !isAutoplayBlocked && musicSnap.state === 'PAUSED';

  // Side-tap AnalyserNode visualizer (<= 30 fps, visibility & IntersectionObserver gated, transform/opacity only)
  useEffect(() => {
    if (!visualizerEnabled || reducedMotion || !isPlayingFocus) {
      if (outerRingRef.current) {
        outerRingRef.current.style.transform = 'scale(1)';
        outerRingRef.current.style.opacity = visualizerEnabled ? '0.32' : '0.25';
      }
      if (innerRingRef.current) {
        innerRingRef.current.style.transform = 'scale(1)';
        innerRingRef.current.style.opacity = '0.38';
      }
      return;
    }

    let rafId: number | null = null;
    let isInView = true;
    let lastDrawMs = 0;

    const resetRings = () => {
      if (outerRingRef.current) {
        outerRingRef.current.style.transform = 'scale(1)';
        outerRingRef.current.style.opacity = '0.28';
      }
      if (innerRingRef.current) {
        innerRingRef.current.style.transform = 'scale(1)';
        innerRingRef.current.style.opacity = '0.38';
      }
    };

    const tick = (nowMs: number) => {
      rafId = null;
      if (!isInView || (typeof document !== 'undefined' && document.hidden)) {
        resetRings();
        return;
      }
      if (nowMs - lastDrawMs >= 33) {
        lastDrawMs = nowMs;
        const energy = sharedAudioContext.getMusicBusRmsEnergy01();
        if (outerRingRef.current) {
          outerRingRef.current.style.transform = `scale(${(0.96 + energy * 0.18).toFixed(4)})`;
          outerRingRef.current.style.opacity = (0.22 + energy * 0.36).toFixed(3);
        }
        if (innerRingRef.current) {
          innerRingRef.current.style.transform = `scale(${(0.98 + energy * 0.1).toFixed(4)})`;
          innerRingRef.current.style.opacity = (0.3 + energy * 0.3).toFixed(3);
        }
      }
      if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const startLoop = () => {
      if (rafId === null && isInView && typeof document !== 'undefined' && !document.hidden && typeof window.requestAnimationFrame === 'function') {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    const stopLoop = () => {
      if (rafId !== null && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      resetRings();
    };

    let io: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined' && sanctuaryRootRef.current) {
      io = new IntersectionObserver((entries) => {
        isInView = Boolean(entries[0]?.isIntersecting);
        if (isInView) startLoop();
        else stopLoop();
      });
      io.observe(sanctuaryRootRef.current);
    }

    const onVisChange = () => {
      if (document.hidden) stopLoop();
      else startLoop();
    };
    document.addEventListener('visibilitychange', onVisChange);
    startLoop();

    return () => {
      stopLoop();
      io?.disconnect();
      document.removeEventListener('visibilitychange', onVisChange);
    };
  }, [visualizerEnabled, reducedMotion, isPlayingFocus]);

  // Optional "Keep screen on" Wake Lock (default OFF, re-acquired on visibilitychange, released on pause/stop)
  useEffect(() => {
    const releaseLock = async () => {
      const sentinel = wakeLockSentinelRef.current;
      wakeLockSentinelRef.current = null;
      if (sentinel) {
        try {
          await sentinel.release();
        } catch {}
      }
    };

    if (!wakeLockEnabled || !musicSnap.isPlaying) {
      void releaseLock();
      return;
    }

    const nav = typeof navigator !== 'undefined'
      ? (navigator as Navigator & { wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> } })
      : null;

    if (!nav?.wakeLock || typeof nav.wakeLock.request !== 'function') {
      setWakeLockHint('Screen wake lock unavailable in this browser.');
      return;
    }

    let cancelled = false;
    const acquireLock = async () => {
      if (cancelled || (typeof document !== 'undefined' && document.hidden)) return;
      try {
        wakeLockSentinelRef.current = await nav.wakeLock!.request('screen');
        if (!cancelled) setWakeLockHint(null);
      } catch {
        if (!cancelled) setWakeLockHint('Screen wake lock was declined by device policy.');
      }
    };

    void acquireLock();
    const onVis = () => {
      if (!document.hidden && wakeLockEnabled && musicSnap.isPlaying) {
        void acquireLock();
      }
    };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      void releaseLock();
    };
  }, [wakeLockEnabled, musicSnap.isPlaying]);

  // DOM-ref countdown at <= 1 Hz + visibilitychange sync (0 React state ticks per second!)
  useEffect(() => {
    const sleep = musicSnap.sleepTimer;
    const renderRemaining = () => {
      if (!timerDisplayRef.current) return;
      if (timerPreset === 'open' || !sleep.active) {
        timerDisplayRef.current.textContent = timerPreset === 'open' ? 'Open' : formatCountdown(customMinutes * 60);
        return;
      }
      const remMs = !sleep.paused && sleep.endsAt !== null
        ? Math.max(0, sleep.endsAt - Date.now())
        : Math.max(0, sleep.remainingMs ?? sleep.remainingSec * 1000);
      timerDisplayRef.current.textContent = formatCountdown(Math.ceil(remMs / 1000));
    };
    renderRemaining();
    const onVis = () => renderRemaining();
    document.addEventListener('visibilitychange', onVis);
    if (sleep.active && sleep.mode === 'minutes' && !sleep.paused) {
      const iv = setInterval(renderRemaining, 1000);
      return () => {
        document.removeEventListener('visibilitychange', onVis);
        clearInterval(iv);
      };
    }
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [musicSnap.sleepTimer.active, musicSnap.sleepTimer.paused, musicSnap.sleepTimer.endsAt, musicSnap.sleepTimer.remainingMs, timerPreset, customMinutes]);

  const statusMeta = isError
    ? { label: 'Error', tone: 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200' }
    : isInterrupted
      ? { label: 'Interrupted · Tap to Resume', tone: 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200' }
      : isAutoplayBlocked
        ? { label: 'Tap to start', tone: 'bg-[#FEF08A] text-[#422006] vrind-on-gold' }
        : isLoading
          ? { label: 'Loading', tone: 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200' }
          : isTransitioning
            ? { label: 'Transitioning', tone: 'bg-[#FEF08A] text-[#422006] vrind-on-gold' }
            : isPlayingFocus
              ? { label: 'Playing', tone: 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200' }
              : isPaused
                ? { label: 'Paused', tone: 'bg-[#F3ECE0] dark:bg-[#2A221A] text-[#5C4B3B] dark:text-[#C4B9A8]' }
                : { label: 'Tap to start', tone: 'bg-[#F3ECE0] dark:bg-[#2A221A] text-[#5C4B3B] dark:text-[#C4B9A8]' };

  // Debounce aria-live screen reader status updates by 400 ms so rapid mode switching never spams
  const [announcedStatus, setAnnouncedStatus] = useState(statusMeta.label);
  useEffect(() => {
    if (statusMeta.label === 'Error' || statusMeta.label.startsWith('Interrupted')) {
      setAnnouncedStatus(statusMeta.label);
      return;
    }
    const timer = setTimeout(() => {
      setAnnouncedStatus(statusMeta.label);
    }, 400);
    return () => clearTimeout(timer);
  }, [statusMeta.label]);

  const handlePlayPause = async () => {
    const reqId = ++modeReqCounterRef.current;
    const willPauseSync = generativeFocusEngine.getSnapshot().active && musicEngine.getSnapshot().isPlaying;
    if (!willPauseSync) setPendingModeReq(reqId);
    try {
      await generativeFocusEngine.togglePlayPause();
    } finally {
      if (modeReqCounterRef.current === reqId) {
        setPendingModeReq(0);
      }
    }
  };

  const handleSelectMode = async (modeId: FocusModeId) => {
    const reqId = ++modeReqCounterRef.current;
    setPendingModeReq(reqId);
    try {
      await generativeFocusEngine.startMode(modeId, { resetMixToPreset: true });
    } finally {
      if (modeReqCounterRef.current === reqId) {
        setPendingModeReq(0);
      }
    }
  };

  const toggleVisualizer = () => {
    setVisualizerEnabled((prev) => {
      const next = !prev;
      savePersistedFocusSettings({ visualizerEnabled: next });
      return next;
    });
  };

  const toggleWakeLock = () => {
    setWakeLockEnabled((prev) => {
      const next = !prev;
      if (!next) setWakeLockHint(null);
      savePersistedFocusSettings({ wakeLockEnabled: next });
      return next;
    });
  };

  const applyTimerPreset = (preset: TimerPresetKind, mins: number) => {
    setTimerPreset(preset);
    if (preset === 'open') {
      musicEngine.setSleepTimer('off');
      savePersistedFocusSettings({ timerMode: 'open' });
      if (timerDisplayRef.current) timerDisplayRef.current.textContent = 'Open';
    } else {
      setCustomMinutes(mins);
      musicEngine.setSleepTimer('minutes', mins, { fadeSec, startPaused: true });
      savePersistedFocusSettings({ timerMode: preset, pomodoroWorkMin: mins });
      if (timerDisplayRef.current) timerDisplayRef.current.textContent = formatCountdown(mins * 60);
    }
  };

  const handleToggleTimerRun = () => {
    if (timerPreset === 'open') return;
    const sleep = musicEngine.getSnapshot().sleepTimer;
    if (!sleep.active || sleep.mode !== 'minutes') {
      musicEngine.setSleepTimer('minutes', customMinutes, { fadeSec });
    } else if (sleep.paused) {
      musicEngine.resumeSleepTimer();
    } else {
      musicEngine.pauseSleepTimer();
    }
  };

  const handleFadeSecChange = (nextFade: number) => {
    const clean = Math.max(8, Math.min(20, Math.round(nextFade)));
    setFadeSec(clean);
    savePersistedFocusSettings({ timerFadeSec: clean });
    musicEngine.setSleepTimerFadeSec(clean);
  };

  const handleSanctuaryKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (!target || !e.currentTarget.contains(target)) return;
    if (
      target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.tagName === 'SELECT' ||
      target.isContentEditable
    ) {
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    if (e.code === 'Space') {
      if (target === e.currentTarget || target === heroPlayBtnRef.current) {
        e.preventDefault();
        void handlePlayPause();
      }
      return;
    }
    if (e.key >= '1' && e.key <= '5') {
      const idx = Number(e.key) - 1;
      const preset = FOCUS_MODE_PRESETS[idx];
      if (preset) {
        e.preventDefault();
        void handleSelectMode(preset.id);
      }
      return;
    }
    if (e.key === 'm' || e.key === 'M') {
      e.preventDefault();
      void musicEngine.setVoiceOnly(!musicSnap.preferences.voiceOnly);
    }
  };

  const layerSliders: Array<{ key: keyof FocusLayerMix; label: string; sub: string }> = [
    { key: 'bed', label: 'Bed', sub: 'Drone & pad' },
    { key: 'texture', label: 'Texture', sub: activePreset.textureKind.replace('-', ' ') },
    { key: 'melody', label: 'Melody', sub: activePreset.primaryInstrument.replace('-', ' ') },
    { key: 'noise', label: 'Noise', sub: `${activePreset.noiseKind} masking` },
  ];

  useEffect(() => {
    layerSliders.forEach(({ key }) => {
      const val = genSnap.layerMix[key];
      const inp = layerInputRefs.current[key];
      const pct = layerPctRefs.current[key];
      if (inp && document.activeElement !== inp) inp.value = String(val);
      if (pct) pct.textContent = `${Math.round(val * 100)}%`;
    });
  }, [genSnap.layerMix]);

  useEffect(() => {
    if (masterInputRef.current && document.activeElement !== masterInputRef.current) {
      masterInputRef.current.value = String(musicSnap.preferences.musicVolume);
    }
    if (masterPctRef.current) {
      masterPctRef.current.textContent = `${Math.round(musicSnap.preferences.musicVolume * 100)}%`;
    }
  }, [musicSnap.preferences.musicVolume]);

  const handleLayerInput = (key: LayerMixerKey, rawVal: number) => {
    const val = Math.max(0, Math.min(1, rawVal));
    if (layerPctRefs.current[key]) {
      layerPctRefs.current[key]!.textContent = `${Math.round(val * 100)}%`;
    }
    layerMixer.setLayerLevel(key, val, { persist: false });
    const prevTimer = layerPersistTimersRef.current[key];
    if (prevTimer) clearTimeout(prevTimer);
    layerPersistTimersRef.current[key] = setTimeout(() => {
      layerMixer.setLayerLevel(key, val, { persist: true });
    }, 200);
  };

  const commitLayerValue = (key: LayerMixerKey, rawVal: number) => {
    const prevTimer = layerPersistTimersRef.current[key];
    if (prevTimer) clearTimeout(prevTimer);
    layerMixer.setLayerLevel(key, Math.max(0, Math.min(1, rawVal)), { persist: true });
  };

  const handleMasterInput = (rawVal: number) => {
    const val = Math.max(0, Math.min(1, rawVal));
    if (masterPctRef.current) {
      masterPctRef.current.textContent = `${Math.round(val * 100)}%`;
    }
    musicEngine.setMusicVolumeLive(val);
    if (masterPersistTimerRef.current) clearTimeout(masterPersistTimerRef.current);
    masterPersistTimerRef.current = setTimeout(() => {
      void musicEngine.setMusicVolume(val);
    }, 200);
  };

  const commitMasterValue = (rawVal: number) => {
    if (masterPersistTimerRef.current) clearTimeout(masterPersistTimerRef.current);
    void musicEngine.setMusicVolume(Math.max(0, Math.min(1, rawVal)));
  };

  return (
    <div
      ref={sanctuaryRootRef}
      tabIndex={-1}
      onKeyDown={handleSanctuaryKeyDown}
      data-testid="focus-sanctuary-view"
      className="space-y-3 focus:outline-none"
    >
      {/* 1. State Pill (debounced aria-live polite) + 2. One Big Play/Pause + 6. Visualizer Toggle */}
      <div className="rounded-[20px] bg-white dark:bg-[#191410] border border-amber-900/10 dark:border-[#3A3024] p-3.5 space-y-3">
        <div className="flex items-center gap-3.5">
          {/* Hero Play/Pause */}
          <div className="relative w-16 h-16 flex items-center justify-center shrink-0">
            {visualizerEnabled && (
              <>
                <div
                  ref={outerRingRef}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full border border-amber-500/40 dark:border-[#FACC15]/35 pointer-events-none will-change-transform"
                  style={{ transform: 'scale(1)', opacity: 0.25 }}
                />
                <div
                  ref={innerRingRef}
                  aria-hidden="true"
                  className="absolute inset-1.5 rounded-full bg-[#FEF08A]/35 dark:bg-[#FACC15]/15 pointer-events-none will-change-transform"
                  style={{ transform: 'scale(1)', opacity: 0.35 }}
                />
              </>
            )}
            <button
              ref={heroPlayBtnRef}
              type="button"
              data-testid="focus-hero-play-btn"
              onClick={() => void handlePlayPause()}
              disabled={isLoading}
              aria-busy={isLoading || isTransitioning}
              aria-label={isPlayingFocus ? `Pause ${activePreset.title} focus soundscape` : `Play ${activePreset.title} focus soundscape`}
              className="relative z-10 w-[52px] h-[52px] rounded-full bg-[#FACC15] hover:bg-[#FDE047] text-[#1C140D] vrind-on-gold flex items-center justify-center cursor-pointer active:scale-95 transition-transform disabled:opacity-60 shadow-xs"
            >
              {isLoading || isTransitioning ? (
                <IOSSpinner size="sm" theme="current" />
              ) : isPlayingFocus ? (
                <Pause className="w-5 h-5 fill-current" />
              ) : (
                <Play className="w-5 h-5 fill-current ml-0.5" />
              )}
            </button>
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h3 className="font-serif font-bold text-sm text-[#1C140D] dark:text-[#F5EFE6] leading-[1.6] truncate">
                {activePreset.title} · {activePreset.titleHi}
              </h3>
              <span
                data-testid="focus-audio-status"
                className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-mono font-bold ${statusMeta.tone}`}
              >
                {statusMeta.label}
              </span>
              <span role="status" aria-live="polite" className="sr-only">
                Focus audio status: {announcedStatus}
              </span>
            </div>
            <p className="text-[11.5px] text-[#5C4B3B] dark:text-[#B8AE9F] leading-[1.6]">
              {activePreset.tagline}
            </p>
          </div>

          {/* 6. Side-Tap AnalyserNode Visualizer Toggle (off by default, >= 44x44 CSS px) */}
          <button
            type="button"
            data-testid="focus-visualizer-toggle"
            onClick={toggleVisualizer}
            aria-pressed={visualizerEnabled}
            aria-label={visualizerEnabled ? 'Hide audio visualizer' : 'Show audio visualizer'}
            title="Audio Visualizer"
            className="w-11 h-11 rounded-full bg-[#FAF6EE] dark:bg-[#221B14] border border-amber-900/10 dark:border-[#3A3024] text-[#5C4B3B] dark:text-[#C4B9A8] flex items-center justify-center cursor-pointer shrink-0"
          >
            {visualizerEnabled ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
          </button>
        </div>

        {isError && (
          <div
            role="alert"
            className="rounded-[12px] bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 px-3 py-2 flex items-center justify-between gap-2"
          >
            <span className="text-[11px] font-serif text-rose-800 dark:text-rose-200">
              {musicSnap.errorMessage || 'Audio could not start. Tap retry.'}
            </span>
            <button
              type="button"
              onClick={() => void handleSelectMode(genSnap.modeId)}
              className="min-h-[44px] px-3.5 rounded-full bg-rose-700 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry
            </button>
          </div>
        )}

        {/* 3. Five Focus Modes — Sliding Matte Capsule Strip */}
        <div
          ref={modeBarRef}
          role="tablist"
          aria-label="Focus Soundscape Mode"
          className="relative flex items-center gap-1 p-1 rounded-full bg-[#FAF6EE] dark:bg-[#221B14] border border-amber-900/10 dark:border-[#3A3024] overflow-x-auto no-scrollbar"
        >
          {modePill.ready && (
            <span
              aria-hidden="true"
              className="absolute top-1 bottom-1 left-0 rounded-full bg-[#1C140D] dark:bg-[#FEF08A] pointer-events-none transition-[transform,width] duration-[300ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
              style={{
                width: `${modePill.width}px`,
                transform: `translate3d(${modePill.left}px, 0, 0)`,
              }}
            />
          )}
          {FOCUS_MODE_PRESETS.map((preset) => {
            const active = genSnap.modeId === preset.id;
            return (
              <button
                key={preset.id}
                ref={setModeRef(preset.id)}
                type="button"
                role="tab"
                data-testid={`focus-mode-${preset.id}`}
                aria-selected={active}
                onClick={() => void handleSelectMode(preset.id)}
                className={`relative z-10 min-h-[44px] px-3.5 py-2 rounded-full text-[11.5px] font-serif font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? `${!modePill.ready ? 'bg-[#1C140D] dark:bg-[#FEF08A] ' : ''}text-[#FEF08A] dark:text-[#422006] font-bold`
                    : 'text-[#5C4B3B] dark:text-[#C4B9A8]'
                }`}
              >
                {preset.title}
              </button>
            );
          })}
        </div>

        {/* Single Clean Volume Control right upfront (no hunting through mixer tabs) */}
        <div className="flex items-center gap-2.5 pt-0.5">
          <button
            type="button"
            onClick={() => void musicEngine.setVoiceOnly(!musicSnap.preferences.voiceOnly)}
            aria-label={musicSnap.preferences.voiceOnly ? 'Unmute focus audio' : 'Mute focus audio'}
            className="w-11 h-11 rounded-full bg-[#FAF6EE] dark:bg-[#221B14] border border-amber-900/10 dark:border-[#3A3024] text-[#5C4B3B] dark:text-[#C4B9A8] flex items-center justify-center cursor-pointer shrink-0"
          >
            {musicSnap.preferences.voiceOnly || musicSnap.preferences.musicVolume <= 0.005 ? (
              <VolumeX className="w-4 h-4" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between text-[11px] font-serif text-[#5C4B3B] dark:text-[#B8AE9F]">
              <span>ध्वनि स्तर · Volume</span>
              <span ref={masterPctRef} className="font-mono tabular-nums font-semibold">
                {Math.round(musicSnap.preferences.musicVolume * 100)}%
              </span>
            </div>
            <input
              ref={masterInputRef}
              type="range"
              min={0}
              max={1}
              step={0.01}
              aria-label="Master focus volume"
              aria-valuetext={`${Math.round(musicSnap.preferences.musicVolume * 100)} percent master volume`}
              defaultValue={musicSnap.preferences.musicVolume}
              onChange={(e) => handleMasterInput(Number(e.target.value))}
              onPointerUp={(e) => commitMasterValue(Number((e.target as HTMLInputElement).value))}
              onKeyUp={(e) => commitMasterValue(Number((e.target as HTMLInputElement).value))}
              onBlur={(e) => commitMasterValue(Number((e.target as HTMLInputElement).value))}
              className="w-full h-6 accent-[#B45309] dark:accent-[#FACC15] cursor-pointer"
            />
          </div>
        </div>
      </div>

      {/* Quick Curated Sacred Sounds — Effortless 1-Tap Listen Right Upfront */}
      {quickTracks.length > 0 && onPlayQuickTrack && (
        <div className="rounded-[20px] bg-white dark:bg-[#191410] border border-amber-900/10 dark:border-[#3A3024] p-3 space-y-2">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <span className="text-xs font-serif font-bold text-[#1C140D] dark:text-[#F5EFE6] inline-flex items-center gap-1.5">
              <Music2 className="w-3.5 h-3.5 text-amber-700 dark:text-[#FACC15]" />
              <span>त्वरित शांत धुनें · Quick Sounds</span>
            </span>
            <span className="text-[10px] font-mono text-[#6B5B4B] dark:text-[#A39686]">1-Tap Play</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {quickTracks.slice(0, 4).map((t) => {
              const isActive = musicSnap.currentTrack?.id === t.id && musicSnap.isPlaying;
              const isBusy = busyTrackId === `play:${t.id}`;
              return (
                <button
                  key={t.id}
                  type="button"
                  data-testid={`quick-sound-${t.id}`}
                  disabled={isBusy}
                  aria-busy={isBusy}
                  onClick={() => onPlayQuickTrack(t.id)}
                  className={`min-h-[44px] rounded-[14px] px-2.5 py-2 border flex items-center gap-2.5 text-left cursor-pointer transition-colors ${
                    isActive
                      ? 'bg-[#FEF9C3]/85 dark:bg-[#2C2316] border-amber-500/50'
                      : 'bg-[#FAF6EE] dark:bg-[#221B14] border-amber-900/10 dark:border-[#3A3024]'
                  }`}
                >
                  <span
                    className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                      isActive
                        ? 'bg-[#FACC15] text-[#1C140D] vrind-on-gold'
                        : 'bg-white dark:bg-[#14100C] text-[#78350F] dark:text-[#FEF08A] border border-amber-900/10 dark:border-[#3A3024]'
                    }`}
                  >
                    {isBusy ? (
                      <IOSSpinner size="xs" theme="current" />
                    ) : isActive ? (
                      <Pause className="w-3.5 h-3.5 fill-current" />
                    ) : (
                      <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-serif font-bold text-[12px] text-[#1C140D] dark:text-[#F5EFE6] truncate">
                      {t.titleDevanagari}
                    </p>
                    <p className="text-[10px] text-[#6B5B4B] dark:text-[#A39686] truncate">
                      {t.raga ? `राग ${t.raga}` : t.mood} · {t.instruments[0] || 'Tanpura'}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 5. Compact Session Timer (Advanced fade & wake lock tucked cleanly behind toggle) */}
      <div className="rounded-[20px] bg-white dark:bg-[#191410] border border-amber-900/10 dark:border-[#3A3024] p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Timer className="w-3.5 h-3.5 text-amber-700 dark:text-[#FACC15]" />
            <span className="text-xs font-serif font-bold text-[#1C140D] dark:text-[#F5EFE6]">
              टाइमर · Sleep Timer
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span
              ref={timerDisplayRef}
              data-testid="focus-timer-display"
              className="font-mono font-bold text-sm text-[#1C140D] dark:text-[#FEF08A] tabular-nums"
            >
              {timerPreset === 'open' ? 'Open' : formatCountdown(customMinutes * 60)}
            </span>
            <button
              type="button"
              onClick={() => setShowTimerOptions((v) => !v)}
              aria-expanded={showTimerOptions}
              aria-label="Toggle timer options"
              className="min-h-[36px] px-2.5 rounded-full bg-[#FAF6EE] dark:bg-[#221B14] border border-amber-900/10 dark:border-[#3A3024] text-[10.5px] font-serif text-[#5C4B3B] dark:text-[#C4B9A8] inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Options</span>
              <ChevronDown className={`w-3 h-3 transition-transform ${showTimerOptions ? 'rotate-180' : ''}`} />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {(
            [
              { id: 'open', label: 'Open', mins: 0 },
              { id: '25', label: '25/5', mins: 25 },
              { id: '50', label: '50/10', mins: 50 },
              { id: '15', label: '15m', mins: 15 },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              data-testid={`focus-timer-preset-${p.id}`}
              onClick={() => applyTimerPreset(p.id, p.mins)}
              className={`min-h-[44px] px-3 rounded-full text-[11px] font-mono cursor-pointer border ${
                timerPreset === p.id
                  ? 'bg-[#1C140D] text-[#FEF08A] border-[#1C140D] dark:bg-[#FEF08A] dark:text-[#422006] font-bold'
                  : 'bg-[#FAF6EE] dark:bg-[#221B14] text-[#5C4B3B] dark:text-[#C4B9A8] border-amber-900/10 dark:border-[#3A3024]'
              }`}
            >
              {p.label}
            </button>
          ))}
          {timerPreset !== 'open' && (
            <>
              <button
                type="button"
                data-testid="focus-timer-toggle-btn"
                onClick={handleToggleTimerRun}
                className="min-h-[44px] px-3.5 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold text-[11px] font-serif font-bold cursor-pointer"
              >
                {musicSnap.sleepTimer.active && !musicSnap.sleepTimer.paused ? 'Pause Timer' : 'Start Timer'}
              </button>
              {musicSnap.sleepTimer.active && (
                <button
                  type="button"
                  data-testid="focus-timer-extend-btn"
                  onClick={() => musicEngine.extendSleepTimer(5)}
                  className="min-h-[44px] px-3 rounded-full bg-[#FAF6EE] dark:bg-[#221B14] border border-amber-900/10 dark:border-[#3A3024] text-[11px] font-mono text-[#5C4B3B] dark:text-[#FEF08A] cursor-pointer"
                >
                  +5m
                </button>
              )}
              <button
                type="button"
                onClick={() => applyTimerPreset(timerPreset, customMinutes)}
                aria-label="Reset focus timer"
                className="w-11 h-11 rounded-full bg-[#FAF6EE] dark:bg-[#221B14] text-[#5C4B3B] dark:text-[#C4B9A8] flex items-center justify-center cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </>
          )}
        </div>

        {showTimerOptions && (
          <div className="pt-2 border-t border-amber-900/10 dark:border-[#322920] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <label className="text-[10.5px] font-serif text-[#5C4B3B] dark:text-[#B8AE9F] flex items-center gap-1.5">
                <span>Custom mins:</span>
                <input
                  type="number"
                  min={5}
                  max={120}
                  aria-label="Custom focus timer minutes"
                  value={customMinutes}
                  onChange={(e) => {
                    const v = Math.max(5, Math.min(120, Number(e.target.value) || 25));
                    applyTimerPreset('custom', v);
                  }}
                  className="w-16 h-9 px-2 rounded-full bg-[#FAF6EE] dark:bg-[#221B14] border border-amber-900/10 dark:border-[#3A3024] text-xs font-mono text-center text-[#1C140D] dark:text-[#F5EFE6]"
                />
              </label>
              <button
                type="button"
                data-testid="focus-wakelock-toggle"
                onClick={toggleWakeLock}
                aria-pressed={wakeLockEnabled}
                title="Keep screen awake while playing"
                className={`min-h-[36px] px-2.5 rounded-full text-[10.5px] font-serif inline-flex items-center gap-1 cursor-pointer border whitespace-nowrap shrink-0 ${
                  wakeLockEnabled
                    ? 'bg-[#FEF08A] text-[#422006] vrind-on-gold border-amber-400 font-semibold'
                    : 'bg-[#FAF6EE] dark:bg-[#221B14] text-[#5C4B3B] dark:text-[#C4B9A8] border-amber-900/10 dark:border-[#3A3024]'
                }`}
              >
                <Sun className="w-3 h-3 shrink-0" />
                <span>Keep screen on</span>
              </button>
            </div>
            {timerPreset !== 'open' && (
              <div className="flex items-center gap-1.5">
                <span className="text-[10.5px] font-serif text-[#5C4B3B] dark:text-[#B8AE9F]">End fade:</span>
                {[8, 12, 20].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => handleFadeSecChange(sec)}
                    className={`min-h-[36px] px-2.5 rounded-full text-[10.5px] font-mono cursor-pointer ${
                      fadeSec === sec
                        ? 'bg-[#1C140D] text-[#FEF08A] dark:bg-[#FEF08A] dark:text-[#422006] font-bold'
                        : 'bg-[#FAF6EE] dark:bg-[#221B14] text-[#5C4B3B] dark:text-[#C4B9A8]'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {wakeLockHint && (
          <p className="text-[10px] text-[#6B5B4B] dark:text-[#9E9282] font-serif">
            {wakeLockHint}
          </p>
        )}
      </div>

      {/* 4. Collapsible Custom Layer Mixer (Hidden by default so casual listeners never feel overwhelmed) */}
      <div className="rounded-[20px] bg-white dark:bg-[#191410] border border-amber-900/10 dark:border-[#3A3024] overflow-hidden">
        <button
          type="button"
          onClick={() => setShowCustomMix((prev) => !prev)}
          aria-expanded={showCustomMix}
          className="w-full min-h-[44px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5 text-xs font-serif font-bold text-[#1C140D] dark:text-[#F5EFE6]">
            <Sliders className="w-3.5 h-3.5 text-amber-700 dark:text-[#FACC15]" />
            <span>कस्टम ध्वनि स्तर · Customize Layers</span>
          </span>
          <ChevronDown className={`w-4 h-4 text-[#5C4B3B] dark:text-[#C4B9A8] transition-transform ${showCustomMix ? 'rotate-180' : ''}`} />
        </button>

        {showCustomMix && (
          <div className="px-3.5 pb-3.5 pt-1 border-t border-amber-900/10 dark:border-[#322920] space-y-2.5">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => layerMixer.resetLayers({ ...activePreset.defaultMix })}
                className="min-h-[36px] px-3 rounded-full bg-[#FAF6EE] dark:bg-[#221B14] text-[11px] font-serif font-semibold text-[#78350F] dark:text-[#FEF08A] cursor-pointer"
              >
                Reset Mix
              </button>
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
              {layerSliders.map(({ key, label, sub }) => (
                <label key={key} className="block space-y-0.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-serif font-semibold text-[#1C140D] dark:text-[#F5EFE6] truncate">
                      {label}{' '}
                      <span className="font-normal text-[10px] text-[#6B5B4B] dark:text-[#A39686] capitalize">
                        · {sub}
                      </span>
                    </span>
                    <span
                      ref={(el) => {
                        layerPctRefs.current[key] = el;
                      }}
                      className="font-mono text-[10.5px] text-[#6B5B4B] dark:text-[#A39686] tabular-nums shrink-0"
                    >
                      {Math.round(genSnap.layerMix[key] * 100)}%
                    </span>
                  </div>
                  <input
                    ref={(el) => {
                      layerInputRefs.current[key] = el;
                    }}
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    data-testid={`layer-slider-${key}`}
                    aria-label={`${label} layer level`}
                    aria-valuetext={`${Math.round(genSnap.layerMix[key] * 100)} percent — ${sub}`}
                    defaultValue={genSnap.layerMix[key]}
                    onChange={(e) => handleLayerInput(key, Number(e.target.value))}
                    onPointerUp={(e) => commitLayerValue(key, Number((e.target as HTMLInputElement).value))}
                    onKeyUp={(e) => commitLayerValue(key, Number((e.target as HTMLInputElement).value))}
                    onBlur={(e) => commitLayerValue(key, Number((e.target as HTMLInputElement).value))}
                    className="w-full h-6 accent-[#B45309] dark:accent-[#FACC15] cursor-pointer"
                  />
                </label>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
