/**
 * FocusSanctuaryView — Calm, Minimal, Focus-First Generative Audio Sanctuary (Phase 2)
 *
 * Designed to minimize cognitive load during deep work, reading, and calm breaks:
 * - One big, obvious Play/Pause button (52x52 px touch target, contrast-aware spinner)
 * - Unambiguous live state pill: Loading / Transitioning / Playing / Paused / Error (+ Retry)
 * - 5 research-grounded Focus Modes (Deep Work, Creative, Reading/Study, Calm/Break, Wind Down)
 *   switching seamlessly via Phase 1's audio-clock equal-power crossfade
 * - Pomodoro (25/5, 50/10) & Custom focus timer with gentle auto-stop fade-out
 * - Master volume + smooth 4-layer live mixer (Bed / Texture / Melody / Noise)
 * - Optional toggleable low-motion GPU visualizer (transform + opacity via DOM ref -> 0 React re-renders)
 * - Keyboard shortcuts (Space: Play/Pause, [/]: Mode, M: Mute, V: Visualizer)
 * - Persisted settings, full dark/light consistency, zero backdrop-blur, zero hover translateY
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  Eye,
  EyeOff,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Shuffle,
  Sparkles,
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
import { musicEngine } from '../../audio/musicEngine';
import { useSlidingIndicator } from '../../hooks/useSlidingIndicator';
import { IOSSpinner } from '../common/IOSActivityIndicator';
import type { MusicEngineSnapshot } from '../../types/music';

export interface FocusSanctuaryViewProps {
  musicSnap: MusicEngineSnapshot;
}

type TimerPresetKind = '25' | '50' | '15' | 'custom';

function formatCountdown(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m.toString().padStart(2, '0')}:${r.toString().padStart(2, '0')}`;
}

export const FocusSanctuaryView: React.FC<FocusSanctuaryViewProps> = ({ musicSnap }) => {
  const [genSnap, setGenSnap] = useState<GenerativeFocusSnapshot>(() => generativeFocusEngine.getSnapshot());
  const [switchingModeId, setSwitchingModeId] = useState<FocusModeId | null>(null);
  const [visualizerEnabled, setVisualizerEnabled] = useState<boolean>(
    () => loadPersistedFocusSettings().visualizerEnabled
  );
  const [reducedMotion, setReducedMotion] = useState(false);

  // Pomodoro / Custom Focus Timer State
  const [timerPreset, setTimerPreset] = useState<TimerPresetKind>('25');
  const [customMinutes, setCustomMinutes] = useState<number>(() => loadPersistedFocusSettings().pomodoroWorkMin || 25);
  const [timerPhase, setTimerPhase] = useState<'focus' | 'break'>('focus');
  const [timerRemainingSec, setTimerRemainingSec] = useState<number>(() => (loadPersistedFocusSettings().pomodoroWorkMin || 25) * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [autoStopFade, setAutoStopFade] = useState(true);

  // Direct DOM refs for 0-React-re-render low-motion visualizer
  const outerRingRef = useRef<HTMLDivElement | null>(null);
  const innerRingRef = useRef<HTMLDivElement | null>(null);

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

  // Low-motion GPU-only visualizer (transform + opacity driven via DOM ref -> zero React re-renders)
  useEffect(() => {
    const isPlayingFocus = genSnap.active && musicSnap.isPlaying;
    if (!visualizerEnabled || reducedMotion || !isPlayingFocus) {
      if (outerRingRef.current) {
        outerRingRef.current.style.transform = 'scale(1)';
        outerRingRef.current.style.opacity = '0.28';
      }
      if (innerRingRef.current) {
        innerRingRef.current.style.transform = 'scale(1)';
        innerRingRef.current.style.opacity = '0.4';
      }
      return;
    }

    let rafId: number | null = null;
    const startMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const tick = () => {
      const elapsedSec = ((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startMs) / 1000;
      // Gentle ~0.1 Hz (10 s) calm breathing pulse — strictly non-distracting
      const wave = 0.5 + 0.5 * Math.sin(elapsedSec * 0.628);
      const energy = generativeFocusEngine.getSnapshot().visualPulseEnergy;
      const outerScale = 0.96 + wave * 0.14 + energy * 0.04;
      const innerScale = 0.98 + wave * 0.08;
      if (outerRingRef.current) {
        outerRingRef.current.style.transform = `scale(${outerScale.toFixed(4)})`;
        outerRingRef.current.style.opacity = (0.18 + wave * 0.24).toFixed(3);
      }
      if (innerRingRef.current) {
        innerRingRef.current.style.transform = `scale(${innerScale.toFixed(4)})`;
        innerRingRef.current.style.opacity = (0.28 + wave * 0.22).toFixed(3);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      rafId = window.requestAnimationFrame(tick);
    }
    return () => {
      if (rafId !== null && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [visualizerEnabled, reducedMotion, genSnap.active, musicSnap.isPlaying]);

  // Pomodoro / Custom Focus Timer countdown with gentle auto-stop fade-out
  useEffect(() => {
    if (!timerRunning) return;
    const id = setInterval(() => {
      setTimerRemainingSec((prev) => {
        if (prev <= 1) {
          if (timerPhase === 'focus') {
            if (autoStopFade && musicEngine.getSnapshot().isPlaying) {
              musicEngine.pause({ softFadeSec: 4.0 });
            }
            const breakMins = timerPreset === '50' ? 10 : 5;
            setTimerPhase('break');
            setTimerRunning(false);
            return breakMins * 60;
          }
          setTimerPhase('focus');
          setTimerRunning(false);
          return customMinutes * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning, timerPhase, autoStopFade, timerPreset, customMinutes]);

  // Keyboard shortcuts (ignored inside text inputs/textareas)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.code === 'Space' && target?.tagName !== 'BUTTON') {
        e.preventDefault();
        void handlePlayPause();
      } else if (e.key === '[' || e.key === ']') {
        const idx = FOCUS_MODE_PRESETS.findIndex((p) => p.id === genSnap.modeId);
        const delta = e.key === ']' ? 1 : -1;
        const nextPreset = FOCUS_MODE_PRESETS[(idx + delta + FOCUS_MODE_PRESETS.length) % FOCUS_MODE_PRESETS.length];
        if (nextPreset) {
          e.preventDefault();
          void handleSelectMode(nextPreset.id);
        }
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        void musicEngine.setVoiceOnly(!musicSnap.preferences.voiceOnly);
      } else if (e.key.toLowerCase() === 'v') {
        e.preventDefault();
        toggleVisualizer();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [genSnap.modeId, musicSnap.preferences.voiceOnly, visualizerEnabled]);

  const activePreset = FOCUS_PRESETS_BY_ID[genSnap.modeId] || FOCUS_MODE_PRESETS[0];
  const isPlayingFocus = genSnap.active && musicSnap.isPlaying;
  const isInterrupted = musicSnap.audioContextState === 'interrupted';
  const isTransitioning = musicSnap.state === 'CROSSFADING' || switchingModeId !== null;
  const isLoading = musicSnap.state === 'LOADING' || musicSnap.state === 'BUFFERING';
  const isError = musicSnap.state === 'ERROR';

  const statusMeta = isError
    ? { label: 'Error', tone: 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200' }
    : isInterrupted
      ? { label: 'Interrupted · Tap to Resume', tone: 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200' }
      : isLoading
        ? { label: 'Loading', tone: 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200' }
        : isTransitioning
          ? { label: 'Transitioning', tone: 'bg-[#FEF08A] text-[#422006] vrind-on-gold' }
          : isPlayingFocus
            ? { label: 'Playing', tone: 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200' }
            : { label: 'Ready', tone: 'bg-[#F3ECE0] dark:bg-[#2A221A] text-[#5C4B3B] dark:text-[#C4B9A8]' };

  const handlePlayPause = async () => {
    setSwitchingModeId(genSnap.modeId);
    try {
      await generativeFocusEngine.togglePlayPause();
    } finally {
      setSwitchingModeId(null);
    }
  };

  const handleSelectMode = async (modeId: FocusModeId) => {
    setSwitchingModeId(modeId);
    try {
      await generativeFocusEngine.startMode(modeId, { resetMixToPreset: true });
    } finally {
      setSwitchingModeId(null);
    }
  };

  const toggleVisualizer = () => {
    setVisualizerEnabled((prev) => {
      const next = !prev;
      savePersistedFocusSettings({ visualizerEnabled: next });
      return next;
    });
  };

  const applyTimerPreset = (preset: TimerPresetKind, mins: number) => {
    setTimerPreset(preset);
    setCustomMinutes(mins);
    setTimerPhase('focus');
    setTimerRemainingSec(mins * 60);
    setTimerRunning(false);
    savePersistedFocusSettings({ pomodoroWorkMin: mins });
  };

  const layerSliders: Array<{ key: keyof FocusLayerMix; label: string; sub: string }> = [
    { key: 'bed', label: 'Bed', sub: 'Drone & warm pad' },
    { key: 'texture', label: 'Texture', sub: activePreset.textureKind.replace('-', ' ') },
    { key: 'melody', label: 'Melody', sub: activePreset.primaryInstrument.replace('-', ' ') },
    { key: 'noise', label: 'Noise', sub: `${activePreset.noiseKind} masking` },
  ];

  return (
    <div data-testid="focus-sanctuary-view" className="space-y-3 max-h-[340px] overflow-y-auto pr-0.5">
      {/* Calm Core Focus Card: Big Play/Pause + Clear State + Optional Low-Motion Visualizer */}
      <div className="rounded-[20px] bg-white dark:bg-[#191410] border border-amber-900/10 dark:border-[#3A3024] p-3.5 space-y-3">
        <div className="flex items-center gap-3.5">
          {/* Big Obvious Play/Pause Orb with Optional GPU Transform/Opacity Halo */}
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
              type="button"
              data-testid="focus-hero-play-btn"
              onClick={() => void handlePlayPause()}
              disabled={isLoading}
              aria-busy={isLoading || isTransitioning}
              aria-label={isPlayingFocus ? `Pause ${activePreset.title} focus soundscape` : `Play ${activePreset.title} focus soundscape`}
              className="relative z-10 w-[52px] h-[52px] rounded-full bg-[#FACC15] hover:bg-[#FDE047] text-[#1C140D] vrind-on-gold flex items-center justify-center cursor-pointer active:scale-95 transition-transform disabled:opacity-60 shadow-xs"
            >
              {isLoading || switchingModeId !== null ? (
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
              <h3 className="font-serif font-bold text-sm text-[#1C140D] dark:text-[#F5EFE6] truncate">
                {activePreset.title} · {activePreset.titleHi}
              </h3>
              <span
                role="status"
                aria-live="polite"
                data-testid="focus-audio-status"
                className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${statusMeta.tone}`}
              >
                {statusMeta.label}
              </span>
            </div>
            <p className="text-[11px] text-[#5C4B3B] dark:text-[#B8AE9F] leading-snug">
              {activePreset.tagline}
            </p>
            <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
              <span className="px-2 py-0.5 rounded-full bg-[#FAF6EE] dark:bg-[#221B14] border border-amber-900/10 dark:border-[#3A3024] text-[9.5px] font-mono text-[#78350F] dark:text-[#FEF08A]">
                {activePreset.evidenceTag === 'RESEARCH-SUPPORTED' ? 'Research-supported' : 'Experimental'}
              </span>
              <span className="text-[10px] font-mono text-[#6B5B4B] dark:text-[#A39686]">
                {activePreset.pulseBpm ? `${activePreset.pulseBpm} BPM soft pulse` : 'Beatless · Instrumental'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleVisualizer}
            aria-pressed={visualizerEnabled}
            aria-label={visualizerEnabled ? 'Hide calm breathing visualizer' : 'Show calm breathing visualizer'}
            title="Toggle Low-Motion Visualizer (V)"
            className="w-10 h-10 rounded-full bg-[#FAF6EE] dark:bg-[#221B14] border border-amber-900/10 dark:border-[#3A3024] text-[#5C4B3B] dark:text-[#C4B9A8] flex items-center justify-center cursor-pointer shrink-0"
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
              className="min-h-[32px] px-2.5 rounded-full bg-rose-700 text-white text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
            >
              <RefreshCw className="w-3 h-3" />
              Retry
            </button>
          </div>
        )}

        {/* 5 Focus Modes — Sliding Matte Capsule Strip */}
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
                className={`relative z-10 min-h-[34px] px-3 py-1 rounded-full text-[11px] font-serif font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'text-[#FEF08A] dark:text-[#422006] font-bold'
                    : 'text-[#5C4B3B] dark:text-[#C4B9A8]'
                }`}
              >
                {preset.title}
              </button>
            );
          })}
        </div>

        {/* Master Focus Volume Row */}
        <div className="flex items-center gap-2.5 pt-0.5">
          <button
            type="button"
            onClick={() => void musicEngine.setVoiceOnly(!musicSnap.preferences.voiceOnly)}
            aria-label={musicSnap.preferences.voiceOnly ? 'Unmute focus audio' : 'Mute focus audio'}
            className="w-9 h-9 rounded-full bg-[#FAF6EE] dark:bg-[#221B14] border border-amber-900/10 dark:border-[#3A3024] text-[#5C4B3B] dark:text-[#C4B9A8] flex items-center justify-center cursor-pointer shrink-0"
          >
            {musicSnap.preferences.voiceOnly || musicSnap.preferences.musicVolume <= 0.005 ? (
              <VolumeX className="w-4 h-4" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between text-[10.5px] font-serif text-[#5C4B3B] dark:text-[#B8AE9F]">
              <span>Master Level</span>
              <span className="font-mono tabular-nums">{Math.round(musicSnap.preferences.musicVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              aria-label="Master focus volume"
              value={musicSnap.preferences.musicVolume}
              onChange={(e) => void musicEngine.setMusicVolume(Number(e.target.value))}
              className="w-full h-5 accent-[#D97706] cursor-pointer"
            />
          </div>
        </div>
      </div>

      {/* 4-Layer Live Soundscape Mixer (Bed / Texture / Melody / Noise) */}
      <div className="rounded-[20px] bg-white dark:bg-[#191410] border border-amber-900/10 dark:border-[#3A3024] p-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[11.5px] font-serif font-bold text-[#1C140D] dark:text-[#F5EFE6]">
            Soundscape Layer Mixer
          </span>
          <button
            type="button"
            onClick={() => generativeFocusEngine.setLayerMix({ ...activePreset.defaultMix })}
            className="min-h-[28px] px-2.5 rounded-full bg-[#FAF6EE] dark:bg-[#221B14] text-[10px] font-serif font-semibold text-[#78350F] dark:text-[#FEF08A] cursor-pointer"
          >
            Reset Mix
          </button>
        </div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-2">
          {layerSliders.map(({ key, label, sub }) => (
            <label key={key} className="block space-y-0.5">
              <div className="flex items-center justify-between text-[10.5px]">
                <span className="font-serif font-semibold text-[#1C140D] dark:text-[#F5EFE6]">
                  {label}{' '}
                  <span className="font-normal text-[9.5px] text-[#6B5B4B] dark:text-[#A39686] capitalize">
                    · {sub}
                  </span>
                </span>
                <span className="font-mono text-[10px] text-[#6B5B4B] dark:text-[#A39686] tabular-nums">
                  {Math.round(genSnap.layerMix[key] * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                data-testid={`layer-slider-${key}`}
                aria-label={`${label} layer volume`}
                value={genSnap.layerMix[key]}
                onChange={(e) => generativeFocusEngine.setLayerMix({ [key]: Number(e.target.value) })}
                className="w-full h-5 accent-[#D97706] cursor-pointer"
              />
            </label>
          ))}
        </div>
      </div>

      {/* Pomodoro / Custom Focus Timer with Smooth Auto-Stop Fade-Out */}
      <div className="rounded-[20px] bg-white dark:bg-[#191410] border border-amber-900/10 dark:border-[#3A3024] p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Timer className="w-3.5 h-3.5 text-amber-700 dark:text-[#FACC15]" />
            <span className="text-[11.5px] font-serif font-bold text-[#1C140D] dark:text-[#F5EFE6]">
              Focus Timer ({timerPhase === 'focus' ? 'Focus Block' : 'Calm Break'})
            </span>
          </div>
          <span
            data-testid="focus-timer-display"
            className="font-mono font-bold text-sm text-[#1C140D] dark:text-[#FEF08A] tabular-nums"
          >
            {formatCountdown(timerRemainingSec)}
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {(
            [
              { id: '25', label: '25/5', mins: 25 },
              { id: '50', label: '50/10', mins: 50 },
              { id: '15', label: '15m', mins: 15 },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyTimerPreset(p.id, p.mins)}
              className={`min-h-[32px] px-2.5 rounded-full text-[10.5px] font-mono cursor-pointer border ${
                timerPreset === p.id
                  ? 'bg-[#1C140D] text-[#FEF08A] border-[#1C140D] dark:bg-[#FEF08A] dark:text-[#422006] font-bold'
                  : 'bg-[#FAF6EE] dark:bg-[#221B14] text-[#5C4B3B] dark:text-[#C4B9A8] border-amber-900/10 dark:border-[#3A3024]'
              }`}
            >
              {p.label}
            </button>
          ))}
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
            className="w-14 h-8 px-2 rounded-full bg-[#FAF6EE] dark:bg-[#221B14] border border-amber-900/10 dark:border-[#3A3024] text-[11px] font-mono text-center text-[#1C140D] dark:text-[#F5EFE6]"
          />
          <button
            type="button"
            onClick={() => setTimerRunning((r) => !r)}
            className="min-h-[32px] px-3 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold text-[11px] font-serif font-bold cursor-pointer"
          >
            {timerRunning ? 'Pause Timer' : 'Start Timer'}
          </button>
          <button
            type="button"
            onClick={() => {
              setTimerRunning(false);
              setTimerPhase('focus');
              setTimerRemainingSec(customMinutes * 60);
            }}
            aria-label="Reset focus timer"
            className="w-8 h-8 rounded-full bg-[#FAF6EE] dark:bg-[#221B14] text-[#5C4B3B] dark:text-[#C4B9A8] flex items-center justify-center cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Auto-Fade + Evolve Over Time + Reproducible Seed */}
        <div className="flex items-center justify-between gap-2 flex-wrap pt-1 border-t border-amber-900/10 dark:border-[#3A3024]">
          <label className="inline-flex items-center gap-1.5 text-[10.5px] font-serif text-[#5C4B3B] dark:text-[#B8AE9F] cursor-pointer">
            <input
              type="checkbox"
              checked={autoStopFade}
              onChange={(e) => setAutoStopFade(e.target.checked)}
              className="accent-[#D97706]"
            />
            <span>Gentle fade-out on finish</span>
          </label>

          <label className="inline-flex items-center gap-1.5 text-[10.5px] font-serif text-[#5C4B3B] dark:text-[#B8AE9F] cursor-pointer">
            <input
              type="checkbox"
              checked={genSnap.evolveOverTime}
              onChange={(e) => generativeFocusEngine.setEvolveOverTime(e.target.checked)}
              className="accent-[#D97706]"
            />
            <Sparkles className="w-3 h-3 text-amber-700 dark:text-[#FACC15]" />
            <span>Evolve over time (25m+)</span>
          </label>

          <button
            type="button"
            onClick={() => {
              const nextSeed = generativeFocusEngine.randomizeSeed();
              if (genSnap.active) {
                void generativeFocusEngine.startMode(genSnap.modeId, { seed: nextSeed });
              }
            }}
            title="Generate new deterministic composition seed"
            className="min-h-[28px] px-2.5 rounded-full bg-[#FAF6EE] dark:bg-[#221B14] text-[10px] font-mono text-[#5C4B3B] dark:text-[#C4B9A8] inline-flex items-center gap-1 cursor-pointer"
          >
            <Shuffle className="w-3 h-3" />
            <span>Seed #{genSnap.seed}</span>
          </button>
        </div>

        <p className="text-[10px] text-[#6B5B4B] dark:text-[#9E9282] leading-snug">
          {activePreset.evidenceNote} Keys: <kbd className="font-mono">Space</kbd> Play · <kbd className="font-mono">[ ]</kbd> Mode · <kbd className="font-mono">M</kbd> Mute · <kbd className="font-mono">V</kbd> Visuals.
        </p>
      </div>
    </div>
  );
};
