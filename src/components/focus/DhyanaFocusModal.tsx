import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, Play, Pause, Volume2, VolumeX, Sparkles, Brain, Wind, Heart, RotateCcw, ShieldCheck, Flame, Compass, Check, BookMarked, Feather } from 'lucide-react';
import {
  formatDevanagariNumerals,
  loadDhyanaImpactSync,
  recordDhyanaSession,
  saveSacredReflection,
  computeDhyanaFlowStage,
} from '../../services/cacheService';
import { DhyanaSessionRecord, SacredReflectionEntry } from '../../types/devotional';
import {
  getCachedDevotionalSummarySync,
  getDevotionalSummary,
  DevotionalSummaryRequest,
} from '../../services/devotionalSummaryService';
import { SacredDatabase } from '../../services/sacredDatabase';
import { IOSSpinner } from '../common/IOSActivityIndicator';
import { musicEngine } from '../../audio/musicEngine';
import { useMusicSelector } from '../../hooks/useMusicEngine';

interface DhyanaFocusModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddJapaMala?: (count: number) => void;
  onSessionComplete?: (session: DhyanaSessionRecord) => void;
  isLowSpec?: boolean;
}

type BreathPhase = 'inhale' | 'hold' | 'exhale' | 'pause';

export const DhyanaFocusModal: React.FC<DhyanaFocusModalProps> = ({
  isOpen,
  onClose,
  onAddJapaMala,
  onSessionComplete,
  isLowSpec = false,
}) => {
  // Session Timer State
  const [sessionSeconds, setSessionSeconds] = useState(0);
  const [isActive, setIsActive] = useState(false);
  const [japaInSession, setJapaInSession] = useState(0);

  // Breathing Guide State (4s Inhale, 4s Hold, 4s Exhale, 2s Rest)
  // Smooth ring scaling uses direct DOM refs when motion is allowed; reduced-motion uses phase opacity steps (0 rAF loop).
  const [breathPhase, setBreathPhase] = useState<BreathPhase>('inhale');
  const [reducedMotion, setReducedMotion] = useState(false);
  const outerHaloRef = useRef<HTMLDivElement | null>(null);
  const pulseRingRef = useRef<HTMLDivElement | null>(null);
  const dialogSurfaceRef = useRef<HTMLDivElement | null>(null);
  const triggerRestoreRef = useRef<HTMLElement | null>(null);

  // Unified Audio State via useSyncExternalStore selector (0 re-renders on clock ticks!)
  const isAudioEnabled = useMusicSelector((s) => s.isPlaying);
  const [isAudioBusy, setIsAudioBusy] = useState(false);

  // Real persisted Dhyana history (strictly local session counts, zero fabricated biometrics)
  const [dhyanaHistory, setDhyanaHistory] = useState(() => loadDhyanaImpactSync());

  // Focus Metric Tab: 'sanctuary' | 'impact'
  const [activeTab, setActiveTab] = useState<'sanctuary' | 'impact'>('sanctuary');

  // Sacred Reflection Journal State
  const [reflectionSentiment, setReflectionSentiment] = useState<'shanti' | 'bhava' | 'yugal' | 'sthirata'>('shanti');
  const [reflectionNote, setReflectionNote] = useState('');
  const [reflectionSaved, setReflectionSaved] = useState(false);
  const [activeAphorismIdx, setActiveAphorismIdx] = useState(0);

  const sentimentRefs = useRef<{ [key: string]: HTMLButtonElement | null }>({});
  const [sentimentPillStyle, setSentimentPillStyle] = useState<{ left: number; top: number; width: number; height: number; ready: boolean }>({
    left: 0,
    top: 0,
    width: 0,
    height: 0,
    ready: false,
  });

  useEffect(() => {
    const el = sentimentRefs.current[reflectionSentiment];
    if (el) {
      setSentimentPillStyle({
        left: el.offsetLeft,
        top: el.offsetTop,
        width: el.offsetWidth,
        height: el.offsetHeight,
        ready: true,
      });
    }
  }, [reflectionSentiment]);

  // Contemplative Devotional Summary State
  const [isQuoteSummaryOpen, setIsQuoteSummaryOpen] = useState(false);
  const [isQuoteSummaryLoading, setIsQuoteSummaryLoading] = useState(false);
  const [quoteSummaryMap, setQuoteSummaryMap] = useState<Record<number, string>>({});

  // Respect OS prefers-reduced-motion
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', handler);
    return () => mq.removeEventListener?.('change', handler);
  }, []);

  // Refresh persisted Dhyana history when modal opens
  useEffect(() => {
    if (isOpen) {
      setDhyanaHistory(loadDhyanaImpactSync());
    }
  }, [isOpen]);

  // Timer Effect (pauses background React increments when tab is hidden)
  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;
    if (isActive && isOpen) {
      interval = setInterval(() => {
        if (typeof document !== 'undefined' && document.hidden) return;
        setSessionSeconds((prev) => prev + 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isActive, isOpen]);

  // Zero-Jank Breathing Cycle Effect (14s loop; <=30fps GPU transform/opacity via DOM refs, paused on hidden tab)
  useEffect(() => {
    if (!isActive || !isOpen) {
      if (outerHaloRef.current) {
        outerHaloRef.current.style.transform = 'scale(0.92)';
        outerHaloRef.current.style.opacity = '0.32';
      }
      if (pulseRingRef.current) {
        pulseRingRef.current.style.transform = 'scale(0.94)';
      }
      return;
    }

    let rafId: number | null = null;
    const startMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    let lastPhase: BreathPhase = 'inhale';
    let lastDrawMs = 0;

    const tick = (rafNowMs?: number) => {
      rafId = null;
      if (typeof document !== 'undefined' && document.hidden) return;
      const now = typeof rafNowMs === 'number' ? rafNowMs : (typeof performance !== 'undefined' ? performance.now() : Date.now());
      const cycleTime = (((now - startMs) / 1000) % 14 + 14) % 14;
      let nextPhase: BreathPhase;
      let progress01: number;

      if (cycleTime < 4) {
        nextPhase = 'inhale';
        progress01 = cycleTime / 4;
      } else if (cycleTime < 8) {
        nextPhase = 'hold';
        progress01 = 1;
      } else if (cycleTime < 12) {
        nextPhase = 'exhale';
        progress01 = (12 - cycleTime) / 4;
      } else {
        nextPhase = 'pause';
        progress01 = 0;
      }

      if (nextPhase !== lastPhase) {
        lastPhase = nextPhase;
        setBreathPhase(nextPhase);
        if (reducedMotion && outerHaloRef.current) {
          outerHaloRef.current.style.transform = 'scale(0.95)';
          outerHaloRef.current.style.opacity = nextPhase === 'inhale' || nextPhase === 'hold' ? '0.52' : '0.26';
        }
      }

      if (!reducedMotion && !isLowSpec) {
        if (now - lastDrawMs >= 33) {
          lastDrawMs = now;
          if (outerHaloRef.current) {
            outerHaloRef.current.style.transform = `scale(${(0.86 + progress01 * 0.22).toFixed(4)})`;
            outerHaloRef.current.style.opacity = (0.28 + progress01 * 0.42).toFixed(3);
          }
          if (pulseRingRef.current) {
            pulseRingRef.current.style.transform = `scale(${(0.9 + progress01 * 0.14).toFixed(4)})`;
          }
        }
        if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
          rafId = window.requestAnimationFrame(tick);
        }
      }
    };

    if (reducedMotion || isLowSpec) {
      // Reduced-motion & low-spec use discrete phase updates (no continuous rAF motion loop)
      tick();
      const iv = window.setInterval(() => tick(), 500);
      return () => window.clearInterval(iv);
    }

    const onVisChange = () => {
      if (document.hidden) {
        if (rafId !== null && typeof window !== 'undefined') {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
      } else if (rafId === null && typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisChange);
    }

    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisChange);
      }
      if (rafId !== null && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [isActive, isOpen, reducedMotion, isLowSpec]);

  // Unified Focus Soundscape Toggle (uses lazy generativeFocusEngine via musicEngine — zero overlap!)
  const toggleSoundscape = async () => {
    if (isAudioBusy) return;
    setIsAudioBusy(true);
    try {
      if (musicEngine.getSnapshot().isPlaying) {
        musicEngine.pause({ softFadeSec: 0.65 });
      } else {
        const mod = await import('../../audio/generativeFocusEngine');
        await mod.generativeFocusEngine.startMode('calm-break');
      }
    } catch (e) {
      console.warn('Focus audio toggle failed:', e);
    } finally {
      setIsAudioBusy(false);
    }
  };

  // Smooth entrance & exit transition state
  const [isRendered, setIsRendered] = useState(isOpen);
  const [isClosing, setIsClosing] = useState(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (isOpen) {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      setIsRendered(true);
      setIsClosing(false);
    } else if (isRendered) {
      setIsClosing(true);
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
      }
      closeTimerRef.current = setTimeout(() => {
        setIsRendered(false);
        setIsClosing(false);
        closeTimerRef.current = null;
      }, 280);
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  const handleDismiss = () => {
    if (isClosing) return;
    onClose();
  };

  const formatTime = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const incrementChant = () => {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(12);
      } catch {
        // Safe vibration fallback
      }
    }
    setJapaInSession((prev) => {
      const next = prev + 1;
      if (next % 108 === 0 && onAddJapaMala) {
        onAddJapaMala(1);
      }
      return next;
    });
  };

  // Honest Local Practice Metrics (zero fabricated percentages, biometrics, or unverified claims)
  const minutesPracticed = Math.floor(sessionSeconds / 60);
  const realStreakDays = dhyanaHistory.metrics.unbrokenFocusStreakDays;
  const realTotalMinutes = dhyanaHistory.metrics.totalDhyanaMinutes + minutesPracticed;
  const realSessionCount = dhyanaHistory.recentSessions.length;
  const malaProgressPct = Math.min(100, Math.round((japaInSession / 108) * 100));

  const handleFinishSession = async () => {
    if (sessionSeconds > 0 || japaInSession > 0) {
      const record: DhyanaSessionRecord = {
        id: `dhyana_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: Date.now(),
        durationSeconds: sessionSeconds,
        japaCount: japaInSession,
        flowStageReached: computeDhyanaFlowStage(sessionSeconds),
        reflectionNote: reflectionNote.trim() || undefined,
        reflectionSentiment,
      };
      const updatedState = await recordDhyanaSession(record);
      setDhyanaHistory(updatedState);
      onSessionComplete?.(record);
    }
    handleDismiss();
  };

  const handleSaveReflection = async () => {
    const entry: SacredReflectionEntry = {
      id: `refl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      dateISO: new Date().toISOString(),
      sentiment: reflectionSentiment,
      note: reflectionNote.trim() || 'चित्त में असीम शांति व युगल ध्यान का अनुभव।',
      dhyanaMinutes: Math.max(1, minutesPracticed),
      mantraCount: japaInSession,
    };
    await saveSacredReflection(entry);
    setReflectionSaved(true);
    setTimeout(() => setReflectionSaved(false), 2500);
  };

  const rasikAphorisms = SacredDatabase.getRasikAphorisms();
  const currentAphorism = rasikAphorisms[activeAphorismIdx % rasikAphorisms.length];
  const aphorismCanonicalId = currentAphorism.id;

  const aphorismReq: DevotionalSummaryRequest = {
    id: aphorismCanonicalId,
    text: currentAphorism.verse,
    source: currentAphorism.source,
    type: 'quote',
    fallbackText: currentAphorism.meaning,
    sourceSlug:
      currentAphorism.id === 'quote-hit-chaurasi-0'
        ? 'hit-chaurasi'
        : currentAphorism.id === 'quote-radha-sudha-nidhi-1'
        ? 'radha-sudha-nidhi'
        : 'kelimal',
    quoteIndex: activeAphorismIdx,
  };

  useEffect(() => {
    // Synchronous 0ms peek check against pre-bundled and cached aphorisms
    const peek = getCachedDevotionalSummarySync(aphorismReq);
    if (peek) {
      setQuoteSummaryMap((prev) => ({ ...prev, [activeAphorismIdx]: peek }));
    }
  }, [activeAphorismIdx]);

  const handleToggleQuoteSummary = () => {
    const nextOpen = !isQuoteSummaryOpen;
    setIsQuoteSummaryOpen(nextOpen);

    if (nextOpen && !quoteSummaryMap[activeAphorismIdx]) {
      const peek = getCachedDevotionalSummarySync(aphorismReq);
      if (peek) {
        setQuoteSummaryMap((prev) => ({ ...prev, [activeAphorismIdx]: peek }));
        return;
      }
      setIsQuoteSummaryLoading(true);
      getDevotionalSummary(aphorismReq)
        .then((res) => {
          setQuoteSummaryMap((prev) => ({ ...prev, [activeAphorismIdx]: res.summary }));
        })
        .catch(() => {
          setQuoteSummaryMap((prev) => ({
            ...prev,
            [activeAphorismIdx]: currentAphorism.meaning,
          }));
        })
        .finally(() => {
          setIsQuoteSummaryLoading(false);
        });
    }
  };

  const getBreathLabel = () => {
    switch (breathPhase) {
      case 'inhale':
        return { action: 'श्वास ग्रहण (Inhale)', mantra: 'श्री', sub: 'शांत मन से दिव्य प्रकाश भरें' };
      case 'hold':
        return { action: 'कुम्भक (Hold)', mantra: 'रा', sub: 'हृदय में युगल छवि का ध्यान' };
      case 'exhale':
        return { action: 'श्वास त्याग (Exhale)', mantra: 'धा', sub: 'समस्त मानसिक तनाव व विक्षेप विसर्जित' };
      case 'pause':
      default:
        return { action: 'विश्राम (Rest)', mantra: 'ॐ', sub: 'परम शान्ति का अनुभव' };
    }
  };

  const breath = getBreathLabel();

  // Lock body scroll, trap Tab focus, handle Escape, and restore focus to trigger on close
  useEffect(() => {
    if (!isRendered || typeof document === 'undefined') return;
    triggerRestoreRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      const root = dialogSurfaceRef.current;
      if (!root) return;
      const focusable = root.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusable.length > 0) {
        focusable[0].focus();
      } else {
        root.focus();
      }
    }, 10);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleDismiss();
        return;
      }
      if (e.key === 'Tab') {
        const root = dialogSurfaceRef.current;
        if (!root) return;
        const focusable = Array.from(
          root.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleKeyDown);
      if (triggerRestoreRef.current && triggerRestoreRef.current.isConnected) {
        triggerRestoreRef.current.focus();
      }
    };
  }, [isRendered]);

  if (!isRendered) return null;
  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="गहन ध्यान व मानसिक एकाग्रता"
      onClick={handleDismiss}
      className={`fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-black/50 transition-opacity ${
        isClosing ? 'modal-backdrop-exit' : 'modal-backdrop-enter'
      }`}
    >
      <div
        ref={dialogSurfaceRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-2xl bg-white dark:bg-[#171411] text-[#111111] dark:text-[#F5EFE6] border border-amber-900/10 dark:border-[#3A3024] rounded-[32px] flex flex-col max-h-[92vh] overflow-hidden ${
          isClosing ? 'modal-dialog-exit' : 'modal-dialog-enter'
        }`}
      >
        
        {/* Modal Top Bar */}
        <div className="flex items-center justify-between px-4 sm:px-5 pt-4 sm:pt-5 pb-1.5 bg-white dark:bg-[#171411]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-amber-50 dark:bg-[#221B14] text-amber-800 dark:text-[#FEF08A] flex items-center justify-center font-bold text-lg shrink-0">
              🧘
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-serif font-bold text-base sm:text-xl text-[#18181B] dark:text-[#F5EFE6] truncate">
                  गहन ध्यान व चित्त एकाग्रता
                </h2>
                <span className="text-[10px] uppercase font-bold tracking-wider px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-[#221B14] text-amber-800 dark:text-[#FEF08A] font-mono shrink-0">
                  Dhyāna Focus
                </span>
              </div>
              <p className="text-xs text-[#71717A] dark:text-[#B8AE9F] truncate">
                Calm Focus Practice &amp; Paced Breathing
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Unified Ambient Focus Audio Toggle */}
            <button
              type="button"
              onClick={() => void toggleSoundscape()}
              disabled={isAudioBusy}
              aria-busy={isAudioBusy}
              aria-pressed={isAudioEnabled}
              aria-label={isAudioEnabled ? 'Pause ambient focus soundscape' : 'Play calm ambient focus soundscape'}
              title="Calm Focus Soundscape (Unified Audio Engine)"
              className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer disabled:opacity-60 ${
                isAudioEnabled
                  ? 'bg-[#FEF08A] text-[#422006] vrind-on-gold'
                  : 'bg-[#FAF6EE] dark:bg-[#221B14] text-[#71717A] dark:text-[#C4B9A8] hover:text-[#18181B]'
              }`}
            >
              {isAudioBusy ? (
                <IOSSpinner size="xs" theme="current" />
              ) : isAudioEnabled ? (
                <Volume2 className="w-4 h-4" />
              ) : (
                <VolumeX className="w-4 h-4" />
              )}
            </button>

            {/* Close Button */}
            <button
              type="button"
              onClick={handleFinishSession}
              aria-label="Close Focus Sanctuary"
              className="w-11 h-11 rounded-full bg-[#FAF6EE] dark:bg-[#221B14] hover:bg-[#FEFCE8] text-[#71717A] dark:text-[#C4B9A8] hover:text-[#18181B] flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Segmented Pill Navigation Tabs (Clean, Single-Line, Zero Wrapping) */}
        <div className="px-4 pt-1 pb-3 bg-white dark:bg-[#171411] flex items-center justify-center">
          <div className="relative w-full max-w-md grid grid-cols-2 p-1 bg-[#FAF6EE] dark:bg-[#221B14] rounded-full">
            {/* Dynamic Elastic Sliding Indicator Bar */}
            <span
              aria-hidden="true"
              className="absolute top-1 bottom-1 rounded-full bg-[#FEF08A] pointer-events-none transition-transform duration-[380ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
              style={{
                width: 'calc((100% - 8px) / 2)',
                left: '4px',
                transform: `translateX(${activeTab === 'sanctuary' ? '0%' : '100%'})`,
              }}
            />

            <button
              type="button"
              onClick={() => setActiveTab('sanctuary')}
              className={`relative z-10 min-h-[44px] py-2 px-3 rounded-full text-xs font-bold transition-colors duration-200 flex items-center justify-center gap-1.5 cursor-pointer leading-[1.6] ${
                activeTab === 'sanctuary'
                  ? 'text-[#422006] vrind-on-gold'
                  : 'text-[#52525B] dark:text-[#D6CBB8] hover:text-[#18181B]'
              }`}
            >
              <Wind className="w-3.5 h-3.5" />
              <span>ध्यान कक्ष (Sanctuary)</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('impact')}
              className={`relative z-10 min-h-[44px] py-2 px-3 rounded-full text-xs font-bold transition-colors duration-200 flex items-center justify-center gap-1.5 cursor-pointer leading-[1.6] ${
                activeTab === 'impact'
                  ? 'text-[#422006] vrind-on-gold'
                  : 'text-[#52525B] dark:text-[#D6CBB8] hover:text-[#18181B]'
              }`}
            >
              <Brain className="w-3.5 h-3.5" />
              <span>सत्र विवरण (Practice)</span>
            </button>
          </div>
        </div>

        {/* Modal Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {activeTab === 'sanctuary' ? (
            /* TAB 1: LIVE FOCUS SANCTUARY */
            <div className="flex flex-col items-center justify-center space-y-6 text-center">
              
              {/* Pranayama Breathing Circle with Concentric Rings (GPU transform/opacity only, zero GPU blur filters) */}
              <div className="relative w-64 h-64 sm:w-72 sm:h-72 flex items-center justify-center select-none">
                {/* Outer Halo */}
                <div
                  ref={outerHaloRef}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full border border-amber-300/45 dark:border-[#FACC15]/30 pointer-events-none will-change-transform"
                  style={{
                    transform: 'scale(0.92)',
                    opacity: 0.32,
                    background: 'radial-gradient(circle, rgba(217,119,6,0.14) 0%, rgba(217,119,6,0) 70%)',
                  }}
                />

                {/* Concentric Pulse Ring */}
                <div
                  ref={pulseRingRef}
                  aria-hidden="true"
                  className="absolute w-52 h-52 sm:w-60 sm:h-60 rounded-full border border-amber-400/35 dark:border-[#FACC15]/25 pointer-events-none will-change-transform"
                  style={{ transform: 'scale(0.94)' }}
                />

                {/* Inner Sacred Center Core (Native <button> for Enter/Space keyboard access!) */}
                <button
                  type="button"
                  onClick={incrementChant}
                  title="Tap or press Space to count one chant"
                  className="relative z-10 w-36 h-36 sm:w-40 sm:h-40 rounded-full bg-white dark:bg-[#221B14] border border-neutral-200/90 dark:border-[#3A3024] shadow-[0_12px_36px_rgba(0,0,0,0.06)] flex flex-col items-center justify-center cursor-pointer active:scale-95 transition-transform select-none p-2"
                >
                  <span className="text-[11px] text-amber-700 dark:text-[#FACC15] font-bold tracking-wider uppercase">
                    {breath.action}
                  </span>
                  <span className="font-serif font-bold text-3xl sm:text-4xl text-[#18181B] dark:text-[#F5EFE6] my-0.5">
                    {breath.mantra}
                  </span>
                  <span className="text-[10px] text-[#71717A] dark:text-[#B8AE9F] font-mono">
                    स्पर्श करें (+१ जप)
                  </span>
                </button>
              </div>

              {/* Breath Guidance Subtitle */}
              <div className="space-y-1">
                <p className="text-xs sm:text-sm font-serif text-[#52525B] dark:text-[#C4B9A8] leading-[1.6]">
                  {breath.sub}
                </p>
                <p className="text-[11px] text-[#71717A] dark:text-[#B8AE9F] font-mono leading-[1.6]">
                  ४-४-४ समवृत्ति अभ्यास · Traditional / aesthetic, not clinical
                </p>
              </div>

              {/* Session Live Controls (>= 44x44 CSS px Apple HIG hit areas) */}
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setIsActive(!isActive)}
                  className={`min-h-[44px] px-5 py-2.5 rounded-full text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-amber-100 dark:bg-[#2E251B] text-amber-800 dark:text-[#FEF08A]'
                      : 'bg-[#FEF08A] hover:bg-[#FDE047] text-[#422006] vrind-on-gold'
                  }`}
                >
                  {isActive ? (
                    <>
                      <Pause className="w-3.5 h-3.5 fill-current" />
                      <span>विराम दें (Pause)</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                      <span>ध्यान प्रारंभ (Begin Focus)</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsActive(false);
                    setSessionSeconds(0);
                    setJapaInSession(0);
                  }}
                  aria-label="Reset session timer and chant count"
                  title="Reset Timer"
                  className="w-11 h-11 rounded-full bg-neutral-100 dark:bg-[#221B14] hover:bg-neutral-200 dark:hover:bg-[#2E251B] text-[#71717A] dark:text-[#C4B9A8] hover:text-[#18181B] transition-colors cursor-pointer flex items-center justify-center"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>

              {/* Real-time Session Metrics (Strictly Real Local Counts) */}
              <div className="grid grid-cols-3 gap-3 w-full max-w-md pt-2">
                <div className="p-3.5 rounded-2xl bg-white dark:bg-[#221B14] border border-neutral-200/80 dark:border-[#3A3024] shadow-2xs">
                  <span className="text-[10px] text-[#71717A] dark:text-[#B8AE9F] font-medium block">समय अवधि</span>
                  <span className="font-doto text-xl font-bold text-[#18181B] dark:text-[#F5EFE6] mt-0.5 block">
                    {formatTime(sessionSeconds)}
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl bg-white dark:bg-[#221B14] border border-neutral-200/80 dark:border-[#3A3024] shadow-2xs">
                  <span className="text-[10px] text-[#71717A] dark:text-[#B8AE9F] font-medium block">सत्र जप संख्या</span>
                  <span className="font-doto text-xl font-bold text-amber-700 dark:text-[#FACC15] mt-0.5 block">
                    {formatDevanagariNumerals(japaInSession)}
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl bg-white dark:bg-[#221B14] border border-neutral-200/80 dark:border-[#3A3024] shadow-2xs">
                  <span className="text-[10px] text-[#71717A] dark:text-[#B8AE9F] font-medium block">संचित सत्र</span>
                  <span className="font-doto text-xl font-bold text-amber-700 dark:text-[#FEF08A] mt-0.5 block">
                    {formatDevanagariNumerals(realSessionCount)}
                  </span>
                </div>
              </div>

            </div>
          ) : (
            /* TAB 2: HONEST LOCAL PRACTICE LOG & REFLECTION (Zero Fabricated Biometrics) */
            <div className="space-y-5">
              
              {/* Honest Practice Context Card */}
              <div className="p-3.5 sm:p-4 rounded-2xl bg-amber-50/50 dark:bg-[#221B14] border border-amber-200/60 dark:border-[#3A3024] space-y-2 shadow-2xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Brain className="w-4 h-4 text-amber-700 dark:text-[#FACC15] shrink-0" />
                    <h3 className="font-serif font-bold text-xs sm:text-sm text-[#18181B] dark:text-[#F5EFE6]">
                      साधना व अभ्यास विवरण (Practice Summary)
                    </h3>
                  </div>
                  <span className="text-[10px] font-mono font-bold text-amber-800 dark:text-[#FEF08A] bg-amber-100/80 dark:bg-[#2E251B] px-2 py-0.5 rounded-full shrink-0">
                    Relaxation Practice
                  </span>
                </div>
                <p className="text-[11.5px] text-[#52525B] dark:text-[#C4B9A8] leading-relaxed font-serif">
                  "योगश्चित्तवृत्तिनिरोधः" — Slow paced breathing and quiet contemplation may help you settle before reading or work. Pause anytime if you feel lightheaded.
                </p>
              </div>

              {/* 4 Honest Real Local Metrics (No fabricated EEG/HRV or fake streaks) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                
                {/* 1. Current Session Duration */}
                <div className="p-3 sm:p-3.5 rounded-2xl bg-white dark:bg-[#221B14] border border-neutral-200/80 dark:border-[#3A3024] shadow-2xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#18181B] dark:text-[#F5EFE6] flex items-center gap-1.5 truncate">
                      <ShieldCheck className="w-3.5 h-3.5 text-amber-700 dark:text-[#FACC15] shrink-0" />
                      वर्तमान सत्र समय
                    </span>
                    <span className="font-mono text-xs font-bold text-amber-800 dark:text-[#FEF08A] bg-amber-50 dark:bg-[#2E251B] px-2 py-0.5 rounded-full shrink-0 tabular-nums">
                      {formatTime(sessionSeconds)}
                    </span>
                  </div>
                  <div className="w-full bg-neutral-100 dark:bg-[#14100C] h-1.5 rounded-full overflow-hidden">
                    <div
                      className="bg-amber-600 dark:bg-[#FACC15] h-full rounded-full transition-[width] duration-300"
                      style={{ width: `${Math.min(100, Math.round((sessionSeconds / 900) * 100))}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-[#71717A] dark:text-[#B8AE9F]">
                    15-minute quiet contemplation goal ({minutesPracticed} min completed).
                  </p>
                </div>

                {/* 2. Mala Progress (Real Chant Count) */}
                <div className="p-3 sm:p-3.5 rounded-2xl bg-white dark:bg-[#221B14] border border-neutral-200/80 dark:border-[#3A3024] shadow-2xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#18181B] dark:text-[#F5EFE6] flex items-center gap-1.5 truncate">
                      <Compass className="w-3.5 h-3.5 text-amber-700 dark:text-[#FACC15] shrink-0" />
                      सत्र माला प्रगति
                    </span>
                    <span className="font-mono text-xs font-bold text-amber-800 dark:text-[#FEF08A] bg-amber-50 dark:bg-[#2E251B] px-2 py-0.5 rounded-full shrink-0 tabular-nums">
                      {japaInSession}/108
                    </span>
                  </div>
                  <div className="w-full bg-neutral-100 dark:bg-[#14100C] h-1.5 rounded-full overflow-hidden">
                    <div
                      className="bg-amber-600 dark:bg-[#FACC15] h-full rounded-full transition-[width] duration-300"
                      style={{ width: `${malaProgressPct}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-[#71717A] dark:text-[#B8AE9F]">
                    Traditional/aesthetic cycle: 108 chants = 1 mala ({japaInSession}/108 counted).
                  </p>
                </div>

                {/* 3. Total Recorded Practice Time */}
                <div className="p-3 sm:p-3.5 rounded-2xl bg-white dark:bg-[#221B14] border border-neutral-200/80 dark:border-[#3A3024] shadow-2xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#18181B] dark:text-[#F5EFE6] flex items-center gap-1.5 truncate">
                      <Heart className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                      कुल संचित अभ्यास
                    </span>
                    <span className="font-mono text-xs font-bold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 px-2 py-0.5 rounded-full shrink-0 tabular-nums">
                      {realTotalMinutes} min
                    </span>
                  </div>
                  <div className="w-full bg-neutral-100 dark:bg-[#14100C] h-1.5 rounded-full overflow-hidden">
                    <div
                      className="bg-rose-500 h-full rounded-full transition-[width] duration-300"
                      style={{ width: `${Math.min(100, realSessionCount * 10)}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-[#71717A] dark:text-[#B8AE9F]">
                    {realSessionCount === 0
                      ? 'No saved sessions yet — finish a quiet session to start your local log.'
                      : `Saved locally across ${realSessionCount} completed session${realSessionCount === 1 ? '' : 's'}.`}
                  </p>
                </div>

                {/* 4. Real Saved Daily Streak */}
                <div className="p-3 sm:p-3.5 rounded-2xl bg-white dark:bg-[#221B14] border border-neutral-200/80 dark:border-[#3A3024] shadow-2xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#18181B] dark:text-[#F5EFE6] flex items-center gap-1.5 truncate">
                      <Flame className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      नित्य अभ्यास क्रम
                    </span>
                    <span className="font-mono text-xs font-bold text-amber-700 dark:text-[#FEF08A] bg-amber-50 dark:bg-[#2E251B] px-2 py-0.5 rounded-full shrink-0 tabular-nums">
                      {formatDevanagariNumerals(realStreakDays)} दिवस
                    </span>
                  </div>
                  <div className="w-full bg-neutral-100 dark:bg-[#14100C] h-1.5 rounded-full overflow-hidden">
                    <div
                      className="bg-amber-500 h-full rounded-full transition-[width] duration-300"
                      style={{ width: `${Math.min(100, realStreakDays * 14)}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-[#71717A] dark:text-[#B8AE9F]">
                    Practice day = ≥ 5 min session or ≥ 108 chants (local calendar days, 0 if none recorded).
                  </p>
                </div>

              </div>

              {/* Contemplative Affirmation Banner */}
              <div className="p-3.5 rounded-2xl bg-[#FFFBF0] dark:bg-[#221B14] border border-amber-200/80 dark:border-[#3A3024] flex items-center gap-3 shadow-xs">
                <Sparkles className="w-5 h-5 text-[#B45309] dark:text-[#FACC15] shrink-0" />
                <p className="text-xs font-devanagari text-[#78350F] dark:text-[#E5D3B3] leading-[1.6]">
                  "मन को जब संसार से हटाकर श्री राधा नाम में लगाया जाता है, तो समस्त मानसिक संताप स्वयंमेव शांत हो जाते हैं।"
                </p>
              </div>

              {/* Canonical Rasik Aphorism Card */}
              <div className="p-4 sm:p-5 rounded-2xl bg-[#FFFDF9] dark:bg-[#221B14] border border-[#E9D8B4] dark:border-[#3A3024] space-y-3 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#92400E] dark:text-[#FEF08A] flex items-center gap-1.5">
                    <Feather className="w-4 h-4 text-[#B45309] dark:text-[#FACC15]" />
                    रसिक वाणी अनुशीलन ({currentAphorism.source})
                  </span>
                  <div className="flex items-center gap-1">
                    {rasikAphorisms.map((_, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setActiveAphorismIdx(i)}
                        className="w-11 h-11 rounded-full flex items-center justify-center cursor-pointer"
                        aria-label={`Aphorism ${i + 1}`}
                      >
                        <span
                          aria-hidden="true"
                          className={`w-2.5 h-2.5 rounded-full transition-colors ${
                            activeAphorismIdx === i ? 'bg-[#B45309] dark:bg-[#FEF08A]' : 'bg-black/20 dark:bg-white/25'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>

                <blockquote className="font-serif text-sm sm:text-base text-[#451A03] dark:text-[#F5EFE6] font-semibold italic border-l-2 border-[#B45309] dark:border-[#FACC15] pl-3 py-0.5 leading-[1.6]">
                  "{currentAphorism.verse}"
                </blockquote>
                <p className="text-xs text-[#78350F] dark:text-[#C4B9A8] font-devanagari leading-[1.6]">
                  {currentAphorism.meaning}
                </p>

                {/* Devotional Essence Action Button */}
                <div className="pt-2 border-t border-amber-900/10 dark:border-[#3A3024] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleToggleQuoteSummary}
                    disabled={isQuoteSummaryLoading}
                    aria-busy={isQuoteSummaryLoading}
                    title="भाव संक्षेप देखें • Divine Essence Summary"
                    className="min-h-[44px] px-4 rounded-full bg-[#FFF9EE] dark:bg-[#2E251B] border border-[#E9D8B4] dark:border-[#3A3024] text-[#92400E] dark:text-[#FEF08A] flex items-center gap-1.5 shadow-xs pressable font-semibold text-xs disabled:opacity-65 cursor-pointer"
                  >
                    {isQuoteSummaryLoading ? (
                      <IOSSpinner size="xs" theme="current" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5 text-[#D4A359] dark:text-[#FACC15]" />
                    )}
                    <span>{isQuoteSummaryLoading ? 'Loading Essence...' : 'दिव्य सार • Essence'}</span>
                  </button>
                  {isQuoteSummaryOpen && (
                    <span className="text-[11px] text-[#92400E] dark:text-[#FEF08A] font-medium">
                      ॥ दिव्य मर्म (Divine Purport) ॥
                    </span>
                  )}
                </div>

                {/* Contemplative Quote Essence Card */}
                {isQuoteSummaryOpen && (
                  <div className="p-3.5 rounded-2xl bg-amber-50/50 dark:bg-[#171411] border border-amber-200/80 dark:border-[#3A3024] shadow-2xs space-y-1.5 apple-view-enter">
                    <div className="flex items-center justify-between pb-1 mb-1 border-b border-amber-200/60 dark:border-[#3A3024]">
                      <span className="text-[11px] font-bold text-amber-900 dark:text-[#FEF08A] flex items-center gap-1">
                        <Sparkles className="w-3 h-3 text-amber-600 dark:text-[#FACC15]" />
                        <span>॥ दिव्य सार (Divine Essence) ॥</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsQuoteSummaryOpen(false)}
                        className="min-h-[44px] px-3 text-[11px] text-[#6B6F6B] dark:text-[#B8AE9F] hover:text-[#111111] dark:hover:text-[#F5EFE6] pressable font-medium cursor-pointer"
                      >
                        Dismiss ×
                      </button>
                    </div>
                    {isQuoteSummaryLoading && !quoteSummaryMap[activeAphorismIdx] ? (
                      <div role="status" aria-busy="true" className="flex items-center gap-2 py-2 text-xs text-[#B45309] dark:text-[#FACC15] font-medium min-h-[48px]">
                        <IOSSpinner size="xs" theme="amber" />
                        <span>Revealing divine essence and spiritual theme...</span>
                      </div>
                    ) : (
                      <p className="text-xs font-devanagari text-[#451A03] dark:text-[#E5D3B3] leading-[1.6] break-words">
                        {quoteSummaryMap[activeAphorismIdx] ||
                          getCachedDevotionalSummarySync(aphorismReq) ||
                          currentAphorism.meaning}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Post-Session Sacred Reflection Journal */}
              <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#221B14] border border-neutral-200/80 dark:border-[#3A3024] shadow-2xs space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <BookMarked className="w-4 h-4 text-amber-700 dark:text-[#FACC15]" />
                    <h4 className="text-xs sm:text-sm font-bold text-[#18181B] dark:text-[#F5EFE6] leading-[1.6]">
                      मानसी अनुभूति एवं रस विचार (Sacred Reflection Journal)
                    </h4>
                  </div>
                  <span className="text-[10px] text-[#71717A] dark:text-[#B8AE9F] font-mono">
                    १००% व्यक्तिगत व सुरक्षित
                  </span>
                </div>

                {/* Sentiment Selector with Elastic Sliding Pill */}
                <div>
                  <span className="text-[11px] text-[#71717A] dark:text-[#B8AE9F] block mb-1.5 font-medium">
                    ध्यानोपरांत मन की स्थिति:
                  </span>
                  <div className="relative grid grid-cols-2 sm:grid-cols-4 gap-2 p-1 bg-[#F4F4F5] dark:bg-[#14100C] rounded-2xl border border-neutral-200/60 dark:border-[#3A3024]">
                    {/* Dynamic Elastic Sliding Sentiment Pill */}
                    {sentimentPillStyle.ready && (
                      <span
                        aria-hidden="true"
                        className="absolute rounded-xl bg-[#FEF08A] pointer-events-none transition-[transform,width,height] duration-[320ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
                        style={{
                          transform: `translate(${sentimentPillStyle.left}px, ${sentimentPillStyle.top}px)`,
                          width: `${sentimentPillStyle.width}px`,
                          height: `${sentimentPillStyle.height}px`,
                          top: 0,
                          left: 0,
                        }}
                      />
                    )}

                    {(
                      [
                        { id: 'shanti', label: 'परम शान्ति', icon: '🕊️' },
                        { id: 'bhava', label: 'भाव अश्रु', icon: '💧' },
                        { id: 'yugal', label: 'युगल ध्यान', icon: '🌸' },
                        { id: 'sthirata', label: 'चित्त स्थिरता', icon: '💎' },
                      ] as const
                    ).map((s) => {
                      const isSelected = reflectionSentiment === s.id;
                      return (
                        <button
                          key={s.id}
                          ref={(el) => {
                            sentimentRefs.current[s.id] = el;
                          }}
                          type="button"
                          onClick={() => setReflectionSentiment(s.id)}
                          className={`relative z-10 min-h-[44px] py-2 px-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors duration-200 cursor-pointer ${
                            isSelected
                              ? 'text-[#422006] font-bold vrind-on-gold'
                              : 'text-[#71717A] dark:text-[#B8AE9F] hover:text-[#18181B]'
                          }`}
                        >
                          <span>{s.icon}</span>
                          <span>{s.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Reflection Notes Textarea */}
                <div>
                  <label htmlFor="dhyana-reflection-notes" className="text-[11px] text-[#71717A] block mb-1">
                    अन्तःकरण का भाव (Personal Contemplative Note):
                  </label>
                  <textarea
                    id="dhyana-reflection-notes"
                    rows={2}
                    value={reflectionNote}
                    onChange={(e) => setReflectionNote(e.target.value)}
                    placeholder="आज के ध्यान में युगल छवि का स्मरण, मन की शांति या कोई विशेष अनुभूति..."
                    className="w-full p-2.5 rounded-xl bg-[#FAFAFA] dark:bg-[#14100C] border border-neutral-200 dark:border-[#3A3024] text-xs text-[#18181B] dark:text-[#F5EFE6] placeholder:text-[#A1A1AA] focus:border-amber-500"
                  />
                </div>

                {/* Action Row */}
                <div className="flex items-center justify-between pt-1">
                  <div className="flex items-center gap-1.5 text-xs text-[#71717A]">
                    {reflectionSaved ? (
                      <span className="text-emerald-700 flex items-center gap-1 font-semibold text-xs">
                        <Check className="w-3.5 h-3.5" />
                        अनुभूति सुरक्षित हुई
                      </span>
                    ) : (
                      <span>सत्र: {formatDevanagariNumerals(minutesPracticed)} मिनट, {formatDevanagariNumerals(japaInSession)} जप</span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleSaveReflection}
                    className="min-h-[44px] px-4 py-2 rounded-full bg-[#FEF08A] hover:bg-[#FDE047] text-[#422006] vrind-on-gold text-xs font-bold cursor-pointer transition-colors flex items-center gap-1.5"
                  >
                    <span>अनुभूति संचित करें</span>
                  </button>
                </div>
              </div>

            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-3 sm:p-4 border-t border-neutral-100 dark:border-[#3A3024] bg-white dark:bg-[#171411] flex items-center justify-between text-xs text-[#71717A] dark:text-[#B8AE9F]">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-amber-500 motion-safe:animate-pulse" />
            <span>एकाग्रता साधना सक्रिय</span>
          </span>
          <button
            type="button"
            onClick={handleFinishSession}
            className="min-h-[44px] px-4 py-2 rounded-full bg-[#FEF08A] hover:bg-[#FDE047] text-[#422006] vrind-on-gold font-bold transition-colors cursor-pointer"
          >
            पूर्ण करें (Done)
          </button>
        </div>

      </div>
    </div>,
    document.body
  );
};
