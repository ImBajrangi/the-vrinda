import React, { useState, useEffect, useRef, useMemo, lazy, Suspense } from 'react';
import {
  Play,
  Pause,
  X,
  SkipForward,
  SkipBack,
  Heart,
  ListMusic,
  ChevronDown,
  Repeat,
  Repeat1,
  BookOpen,
  Search,
  Loader2,
  Radio,
  Music2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { musicEngine } from '../../audio/musicEngine';
import { useMusicSelector } from '../../hooks/useMusicEngine';

const LazyMusicStudioPanel = lazy(() =>
  import('./MusicStudioPanel').then((m) => ({ default: m.MusicStudioPanel }))
);
import { SacredPad } from '../../types/devotional';
import { extractPurePadaTitle } from '../../utils/padaTitle';
import { matchesBilingualSearch } from '../../utils/searchPhonetics';
import {
  AudioRepeatMode,
  getHitChaurasiPadNumber,
  loadStoredRepeatMode,
  resolvePadAudioSrc,
  saveStoredLastAudioPadId,
  saveStoredRepeatMode,
  toDevanagariDigits,
} from '../../utils/chaurasiAudio';
import {
  cancelAudioScrubPreview,
  commitAudioScrub,
  getAudioEngineSnapshot,
  playPadNow,
  seekAudioNow,
  setAudioScrubPreview,
  startNaadMeditation,
  subscribeAudioEngine,
  type AudioEngineSnapshot,
} from '../../utils/sacredAudioEngine';
import { primeSacredAudioOnGesture, unlockWebAudioOnGesture } from '../../audio/audioGesturePrimer';
import {
  naadAcoustics,
  type NaadAcousticsSnapshot,
} from '../../utils/naadAcoustics';
import { useSlidingIndicator } from '../../hooks/useSlidingIndicator';
import { useKeyboardOpen } from '../../hooks/useKeyboardOpen';

interface FloatingAudioPlayerProps {
  currentPad: SacredPad | null;
  queue?: SacredPad[];
  queueLoading?: boolean;
  isPlaying: boolean;
  isNavVisible?: boolean;
  isBookmarked?: boolean;
  bookmarkedIds?: Set<string>;
  initialSheetView?: 'recitation' | 'music';
  openSheetNonce?: number;
  onTogglePlay: () => void;
  onClose: () => void;
  onNext?: () => void;
  onPrev?: () => void;
  onSelectPad?: (pad: SacredPad) => void;
  onToggleBookmark?: (pad: SacredPad) => void;
  onOpenLyrics?: (pad?: SacredPad) => void;
  onOpenAuthModal?: () => void;
  onOpenAdminCms?: () => void;
  onOpenMusicHub?: (albumSlug?: string) => void;
}

function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const FloatingAudioPlayer: React.FC<FloatingAudioPlayerProps> = ({
  currentPad,
  queue = [],
  queueLoading = false,
  isPlaying,
  isNavVisible = true,
  isBookmarked = false,
  bookmarkedIds,
  initialSheetView = 'recitation',
  openSheetNonce = 0,
  onTogglePlay,
  onClose,
  onNext,
  onPrev,
  onSelectPad,
  onToggleBookmark,
  onOpenLyrics,
  onOpenAuthModal,
  onOpenAdminCms,
  onOpenMusicHub,
}) => {
  if (typeof window !== 'undefined') (window as unknown as { __vrindTrackRender?: (k: string) => void }).__vrindTrackRender?.('FloatingAudioPlayer');
  const [isClosing, setIsClosing] = useState(false);
  const isClosingRef = useRef(false);
  isClosingRef.current = isClosing;
  const [isQueueOpen, setIsQueueOpen] = useState(false);
  const [sheetView, setSheetView] = useState<'recitation' | 'music'>(initialSheetView);
  // Selector-scoped useSyncExternalStore subscription:
  // Ignore 1 Hz `currentTime` ticks completely so expanded player & Focus Studio never flicker or re-render every second!
  const musicSnap = useMusicSelector(
    (s) => s,
    (a, b) => {
      const aSleepActive = a.sleepTimer.active && !a.sleepTimer.paused;
      const bSleepActive = b.sleepTimer.active && !b.sleepTimer.paused;
      if (isQueueOpen && sheetView === 'music' && (aSleepActive || bSleepActive)) {
        if (a.sleepTimer.remainingSec !== b.sleepTimer.remainingSec) return false;
      }
      return (
        a.state === b.state &&
        a.isPlaying === b.isPlaying &&
        a.isBuffering === b.isBuffering &&
        a.isDucked === b.isDucked &&
        a.autoplayBlocked === b.autoplayBlocked &&
        a.errorMessage === b.errorMessage &&
        a.audioContextState === b.audioContextState &&
        a.currentTrack?.id === b.currentTrack?.id &&
        a.activePlaylistId === b.activePlaylistId &&
        a.queueTrackIds.length === b.queueTrackIds.length &&
        a.duration === b.duration &&
        a.effectiveLoudnessSeparationLu === b.effectiveLoudnessSeparationLu &&
        a.sleepTimer.active === b.sleepTimer.active &&
        a.sleepTimer.paused === b.sleepTimer.paused &&
        a.sleepTimer.mode === b.sleepTimer.mode &&
        a.lastResolution?.trackId === b.lastResolution?.trackId &&
        a.preferences === b.preferences
      );
    }
  );
  const ambientArcRef = useRef<SVGCircleElement | null>(null);
  const [queueFilter, setQueueFilter] = useState('');
  const [selectedRaga, setSelectedRaga] = useState<string>('ALL');
  const [repeatMode, setRepeatMode] = useState<AudioRepeatMode>(() => loadStoredRepeatMode());
  const [isScrubbing, setIsScrubbing] = useState(false);
  const lastScrubTargetRef = useRef<number | null>(null);
  const [engineSnap, setEngineSnap] = useState<AudioEngineSnapshot>(() => getAudioEngineSnapshot());
  const [naadSnap, setNaadSnap] = useState<NaadAcousticsSnapshot>({
    tanpuraActive: false,
    ttsBedActive: false,
    duckingActive: false,
    pitchKey: 'D',
    tuningHz: 440,
    saFrequencyHz: 146.83,
    ragaRaw: 'कल्याण',
    ragaDisplay: 'राग कल्याण',
    volume: 0.22,
    voiceStyle: 'mandir',
    speechSpeed: 0.9,
  });
  const isKeyboardOpen = useKeyboardOpen();

  const activeRowRef = useRef<HTMLButtonElement | null>(null);
  const queueFilterInputRef = useRef<HTMLInputElement | null>(null);
  const scrubRailRef = useRef<HTMLDivElement | null>(null);

  const audioSrc = useMemo(() => resolvePadAudioSrc(currentPad), [currentPad]);
  const currentPadNumber = useMemo(() => getHitChaurasiPadNumber(currentPad), [currentPad]);
  const totalQueued = queue.length;

  useEffect(() => {
    setEngineSnap(getAudioEngineSnapshot());
    setNaadSnap(naadAcoustics.getSnapshot());
    const unsubAudio = subscribeAudioEngine((snap) => setEngineSnap(snap));
    const unsubNaad = naadAcoustics.subscribe((ns) => setNaadSnap(ns));
    // Update ambient circular progress SVG stroke-dashoffset directly via DOM ref (0 React re-renders!)
    let lastDashWritten = '';
    const unsubAmbientArc = musicEngine.subscribe((ms) => {
      if (!ambientArcRef.current || !ms.duration || ms.duration <= 0 || isClosingRef.current) return;
      const ratio = Math.min(100, Math.max(0, (ms.currentTime / ms.duration) * 100));
      const nextDash = (119.38 * (1 - ratio / 100)).toFixed(1);
      if (nextDash !== lastDashWritten) {
        lastDashWritten = nextDash;
        ambientArcRef.current.setAttribute('stroke-dashoffset', nextDash);
      }
    });
    return () => {
      unsubAudio();
      unsubNaad();
      unsubAmbientArc();
    };
  }, []);

  useEffect(() => {
    if (openSheetNonce > 0) {
      setSheetView(initialSheetView);
      setIsQueueOpen(true);
    }
  }, [openSheetNonce, initialSheetView]);

  const { containerRef: sheetTabRef, setItemRef: setSheetTabRef, pillStyle: sheetPillStyle } =
    useSlidingIndicator<'recitation' | 'music'>(sheetView, [isQueueOpen]);

  useEffect(() => {
    if (currentPad?.rag) {
      naadAcoustics.updateTuning(currentPad.rag);
    }
  }, [currentPad?.rag]);

  useEffect(() => {
    if (currentPad?.id) {
      saveStoredLastAudioPadId(currentPad.id);
    }
    setIsScrubbing(false);
    lastScrubTargetRef.current = null;
    cancelAudioScrubPreview();
  }, [currentPad?.id]);

  useEffect(() => {
    if (!isQueueOpen) return;
    const id = window.requestAnimationFrame(() => {
      activeRowRef.current?.scrollIntoView({ block: 'nearest' });
    });
    return () => window.cancelAnimationFrame(id);
  }, [isQueueOpen, currentPad?.id]);

  const ragaOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const pad of queue) {
      const raga = (pad.rag || '').trim();
      if (raga) counts.set(raga, (counts.get(raga) || 0) + 1);
    }
    return Array.from(counts.entries());
  }, [queue]);

  const favoriteCount = useMemo(() => {
    if (!bookmarkedIds || bookmarkedIds.size === 0) return 0;
    return queue.reduce((acc, p) => (bookmarkedIds.has(p.id) ? acc + 1 : acc), 0);
  }, [queue, bookmarkedIds]);

  const {
    containerRef: ragaTabListRef,
    setItemRef: setRagaTabRef,
    pillStyle: ragaPillStyle,
  } = useSlidingIndicator<string>(isQueueOpen ? selectedRaga : null, [
    isQueueOpen,
    ragaOptions.length,
    favoriteCount,
  ]);

  const filteredQueue = useMemo(() => {
    const q = queueFilter.trim();
    return queue.filter((pad) => {
      if (selectedRaga === 'FAV') {
        if (!bookmarkedIds?.has(pad.id)) return false;
      } else if (selectedRaga !== 'ALL') {
        if ((pad.rag || '').trim() !== selectedRaga) return false;
      }
      if (!q) return true;
      const num = getHitChaurasiPadNumber(pad);
      const title = extractPurePadaTitle(pad.titleDevanagari).title;
      return (
        (num !== null && (String(num) === q || String(num).includes(q) || toDevanagariDigits(num).includes(q))) ||
        matchesBilingualSearch(q, title, pad.rag, pad.titleEnglish, pad.author)
      );
    });
  }, [queue, queueFilter, selectedRaga, bookmarkedIds]);

  const isCurrentSnap = engineSnap.padId === currentPad?.id;
  const duration = isCurrentSnap ? engineSnap.duration : 0;
  const liveTime = isCurrentSnap
    ? typeof engineSnap.previewTime === 'number'
      ? engineSnap.previewTime
      : engineSnap.currentTime
    : 0;
  const currentTime = liveTime;
  const isBuffering = isCurrentSnap ? engineSnap.isBuffering : false;
  const audioError = isCurrentSnap ? engineSnap.error : false;
  const isNaadMode = isCurrentSnap && engineSnap.mode === 'naad';
  const isSpeechMode = isCurrentSnap ? engineSnap.mode === 'speech' : !audioSrc;
  const activePlayMode: 'vocal' | 'naad' = isNaadMode ? 'naad' : 'vocal';

  const {
    containerRef: modeTabRef,
    setItemRef: setModeTabRef,
    pillStyle: modePillStyle,
  } = useSlidingIndicator<'vocal' | 'naad'>(isQueueOpen ? activePlayMode : null, [isQueueOpen]);

  const handleClose = () => {
    if (isClosing) return;
    setIsClosing(true);
    window.setTimeout(() => {
      onClose();
    }, 180);
  };

  const handleToggleRepeat = () => {
    const next: AudioRepeatMode = repeatMode === 'queue' ? 'one' : 'queue';
    setRepeatMode(next);
    saveStoredRepeatMode(next);
  };

  const computeTimeFromPointer = (clientX: number): number | null => {
    const rail = scrubRailRef.current;
    if (!rail || duration <= 0) return null;
    const rect = rail.getBoundingClientRect();
    if (rect.width <= 0) return null;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    return ratio * duration;
  };

  const updateScrubPreviewFromPointer = (clientX: number) => {
    const nextTime = computeTimeFromPointer(clientX);
    if (nextTime === null) return;
    lastScrubTargetRef.current = nextTime;
    setAudioScrubPreview(nextTime);
  };

  const finishScrub = (commit: boolean, clientX?: number) => {
    const pointerTime = typeof clientX === 'number' ? computeTimeFromPointer(clientX) : null;
    const finalTime = pointerTime ?? lastScrubTargetRef.current;
    setIsScrubbing(false);
    lastScrubTargetRef.current = null;
    if (commit && finalTime !== null) {
      commitAudioScrub(finalTime);
    } else {
      cancelAudioScrubPreview();
    }
  };

  const handleScrubKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (duration <= 0) return;
    const step = isSpeechMode ? 1 : 5;
    let delta = 0;
    if (e.key === 'ArrowRight') delta = step;
    else if (e.key === 'ArrowLeft') delta = -step;
    else if (e.key === 'Home') delta = -duration;
    else if (e.key === 'End') delta = duration;
    if (delta !== 0) {
      e.preventDefault();
      const nextTime = Math.min(duration, Math.max(0, currentTime + delta));
      seekAudioNow(nextTime);
    }
  };

  const isAmbientPrimaryMode =
    (sheetView === 'music' && !isPlaying) ||
    ((!currentPad || !isPlaying) && Boolean(musicSnap.isPlaying || (musicSnap.currentTrack && !currentPad)));

  if (!currentPad && !musicSnap.currentTrack) return null;

  const displayCurrentTime = isAmbientPrimaryMode ? musicSnap.currentTime : currentTime;
  const displayDuration = isAmbientPrimaryMode ? musicSnap.duration : duration;
  const progressRatio = displayDuration > 0 ? Math.min(100, Math.max(0, (displayCurrentTime / displayDuration) * 100)) : 0;
  const pureTitle = isAmbientPrimaryMode && musicSnap.currentTrack
    ? musicSnap.currentTrack.titleDevanagari
    : currentPad
      ? extractPurePadaTitle(currentPad.titleDevanagari).title
      : musicSnap.currentTrack?.titleDevanagari || 'वृन्दोपनिषद् संगीत';
  const subtitleParts: string[] = [];
  if (isAmbientPrimaryMode && musicSnap.currentTrack) {
    if (musicSnap.autoplayBlocked) {
      subtitleParts.push('चलाने के लिए प्ले दबाएँ · Tap Play');
    } else {
      subtitleParts.push(musicSnap.isPlaying ? 'शांत पठन संगीत' : 'पठन संगीत (विराम)');
    }
    if (musicSnap.currentTrack.raga) subtitleParts.push(`राग ${musicSnap.currentTrack.raga}`);
  } else if (engineSnap.autoplayBlocked) {
    subtitleParts.push('चलाने के लिए प्ले दबाएँ · Tap Play');
  } else {
    if (currentPadNumber !== null) {
      subtitleParts.push(
        `पद ${toDevanagariDigits(currentPadNumber)}/${totalQueued > 0 ? toDevanagariDigits(totalQueued) : '८४'}`
      );
    } else if (isNaadMode) {
      subtitleParts.push('वेणु नाद व तानपूरा');
    } else if (isSpeechMode) {
      subtitleParts.push('पावन वाणी वाचन');
    }
    if (currentPad?.rag) subtitleParts.push(currentPad.rag);
  }
  const subtitleText = subtitleParts.join(' • ') || currentPad?.author || 'वृन्दोपनिषद् नाद वाणी';
  const queueHeaderLabel =
    currentPadNumber !== null ? 'श्री हित चौरासी वाणी' : currentPad?.chapterName || 'वृन्दोपनिषद् नाद वाणी';
  const hasPlayableVerses = Boolean(currentPad?.verses && currentPad.verses.length > 0);
  const canPlay = isAmbientPrimaryMode ? true : Boolean(audioSrc || hasPlayableVerses || isNaadMode);
  const activeTransportPlaying = isAmbientPrimaryMode ? musicSnap.isPlaying : isPlaying;
  const activeTransportBuffering = isAmbientPrimaryMode ? musicSnap.isBuffering : isBuffering;

  const hideCollapsedForKeyboard = isKeyboardOpen && !isQueueOpen;
  const dockBottomClass =
    isNavVisible && !isKeyboardOpen
      ? 'bottom-[74px] md:bottom-5'
      : 'bottom-2.5 min-[380px]:bottom-3.5 md:bottom-5';
  const expandedSheetHeightClass =
    isNavVisible && !isKeyboardOpen
      ? 'max-h-[min(560px,calc(100dvh-154px))]'
      : 'max-h-[min(590px,calc(100dvh-92px))]';
  const effectiveDockOffsetClass = hideCollapsedForKeyboard
    ? 'translate-y-[calc(100%+28px)] opacity-0 md:translate-y-0 md:opacity-100 duration-[220ms] ease-[cubic-bezier(0.4,0,0.2,1)]'
    : 'translate-y-0 opacity-100 duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)]';

  return (
    <>
      {isQueueOpen && (
        <div
          aria-hidden="true"
          onClick={() => setIsQueueOpen(false)}
          className="md:hidden fixed inset-0 bg-black/45 z-[44] vrind-sheet-backdrop"
        />
      )}
    {/* Relative GPU anchor: strict top-navbar (68px+) & bottom-dock (74px) clearance so expanded sheet NEVER clips at top */}
    <aside
      aria-label="Floating Audio Player"
      data-nosnippet="true"
      data-nav-visible={isNavVisible && !isKeyboardOpen ? 'true' : 'false'}
      data-audio-src={audioSrc || (isSpeechMode ? 'speech:hi-IN' : '')}
      className={`fixed ${dockBottomClass} left-2.5 right-2.5 sm:left-4 sm:right-4 md:left-auto md:right-5 max-w-[388px] md:max-w-[404px] md:w-[404px] mx-auto md:mx-0 z-[45] pointer-events-none transform-gpu will-change-transform ${effectiveDockOffsetClass} transition-[bottom,transform,opacity]`}
    >
      <div
        className={`${hideCollapsedForKeyboard ? 'pointer-events-none md:pointer-events-auto' : 'pointer-events-auto'} relative bg-white dark:bg-[#1E1914] border border-neutral-900/[0.08] dark:border-[#3A3024] shadow-[0_8px_28px_rgba(24,24,27,0.08),0_1px_4px_rgba(0,0,0,0.03)] dark:shadow-[0_10px_28px_rgba(0,0,0,0.32)] text-[#18181B] dark:text-[#F5EFE6] overflow-hidden p-[6px] transition-[opacity,transform] duration-[180ms] ease-out ${
          isQueueOpen ? `rounded-[26px] ${expandedSheetHeightClass} md:max-h-[min(78dvh,580px)] flex flex-col` : 'rounded-full'
        } ${isClosing ? 'opacity-0 translate-y-2 pointer-events-none' : 'opacity-100 translate-y-0'}`}
      >
        {/* Soft Concentric Warm Sanctuary Queue & Music Studio Sheet (R_inner = 26 - 6 = 20px) */}
        {isQueueOpen && (
          <div className="mb-1.5 rounded-[20px] bg-[#FAF8F4] dark:bg-[#14110E] border border-amber-900/[0.08] dark:border-[#2E251C] p-2.5 space-y-2 flex flex-col min-h-0 flex-1 overflow-hidden">
            {/* Compact Top Header: Sliding Mode Switcher + Single-Tap Collapse & Close */}
            <div className="flex items-center gap-1.5 shrink-0">
              <div
                ref={sheetTabRef}
                role="tablist"
                aria-label="ऑडियो पैनल चुनें"
                className="relative flex flex-1 min-w-0 p-0.5 rounded-full bg-white dark:bg-[#221B14] border border-amber-900/[0.08] dark:border-[#3A3024]"
              >
                {sheetPillStyle.ready && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0.5 bottom-0.5 left-0 rounded-full bg-[#FEF08A] pointer-events-none transition-[transform,width] duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                    style={{
                      width: `${sheetPillStyle.width}px`,
                      transform: `translate3d(${sheetPillStyle.left}px, 0, 0)`,
                    }}
                  />
                )}
                <button
                  ref={setSheetTabRef('recitation')}
                  type="button"
                  role="tab"
                  aria-selected={sheetView === 'recitation'}
                  onClick={() => setSheetView('recitation')}
                  className={`relative z-10 flex-1 py-2 px-2 rounded-full text-[12px] font-serif font-semibold cursor-pointer truncate ${
                    sheetView === 'recitation' ? 'text-[#422006] font-bold vrind-on-gold' : 'text-[#5C4B3B] dark:text-[#D6CCBE]'
                  }`}
                >
                  स्वर पाठ
                </button>
                <button
                  ref={setSheetTabRef('music')}
                  type="button"
                  role="tab"
                  aria-selected={sheetView === 'music'}
                  onClick={() => setSheetView('music')}
                  className={`relative z-10 flex-1 py-2 px-2 rounded-full text-[12px] font-serif font-semibold inline-flex items-center justify-center gap-1 cursor-pointer truncate ${
                    sheetView === 'music' ? 'text-[#422006] font-bold vrind-on-gold' : 'text-[#5C4B3B] dark:text-[#D6CCBE]'
                  }`}
                >
                  <Music2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">ध्यान संगीत</span>
                  {musicSnap.isPlaying && <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 shrink-0" />}
                </button>
              </div>
              <button
                type="button"
                onClick={() => setIsQueueOpen(false)}
                aria-label="ऑडियो पैनल संक्षिप्त करें"
                className="w-9 h-9 rounded-full bg-white dark:bg-[#221B14] border border-amber-900/[0.08] dark:border-[#3A3024] text-[#5C4B3B] dark:text-[#D6CCBE] flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-transform"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Close audio player"
                className="sm:hidden w-9 h-9 rounded-full bg-white dark:bg-[#221B14] border border-amber-900/[0.08] dark:border-[#3A3024] text-[#5C4B3B] dark:text-[#D6CCBE] flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-transform"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {sheetView === 'music' ? (
              <Suspense fallback={<div className="py-8 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-amber-700" /></div>}>
                <LazyMusicStudioPanel
                  musicSnap={musicSnap}
                  onOpenAuthModal={onOpenAuthModal}
                  onOpenAdminCms={onOpenAdminCms}
                  onOpenMusicHub={onOpenMusicHub}
                />
              </Suspense>
            ) : currentPad ? (
              <>
            {/* Compact Header Row */}
            <div className="flex items-center justify-between gap-2 px-1 shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-serif font-bold text-[#78350F] dark:text-[#FACC15] truncate max-w-[165px]">
                    {queueHeaderLabel}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#FEF08A] text-[#78350F] vrind-on-gold text-[10px] font-bold tabular-nums">
                    {totalQueued > 0 ? `${toDevanagariDigits(totalQueued)} पद` : '८४ पद'}
                  </span>
                </div>
                {audioError && (
                  <p className="text-[10px] text-rose-600 dark:text-rose-400 mt-0.5">
                    ऑडियो लोड नहीं हो सका — अगला पद चुनें
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {onToggleBookmark && (
                  <button
                    type="button"
                    onClick={() => onToggleBookmark(currentPad)}
                    aria-label={isBookmarked ? 'Remove pad from bookmarks' : 'Bookmark pad'}
                    aria-pressed={isBookmarked}
                    className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer active:scale-95 ${
                      isBookmarked
                        ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 border border-rose-200 dark:border-rose-800/50'
                        : 'bg-white dark:bg-[#221B14] text-neutral-500 dark:text-[#C7BBAE] hover:text-amber-700 border border-neutral-200/80 dark:border-[#3A3024]'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`} />
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleToggleRepeat}
                  aria-label={
                    repeatMode === 'one' ? 'Repeat current pad enabled' : 'Play queue sequentially in loop'
                  }
                  title={repeatMode === 'one' ? 'एक पद आवृत्ति (Loop One)' : 'क्रमशः पाठ (Loop All)'}
                  className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer border active:scale-95 ${
                    repeatMode === 'one'
                      ? 'bg-[#FEF08A] text-[#78350F] border-amber-300 vrind-on-gold'
                      : 'bg-white dark:bg-[#221B14] text-neutral-600 dark:text-[#C7BBAE] border-neutral-200/80 dark:border-[#3A3024]'
                  }`}
                >
                  {repeatMode === 'one' ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
                </button>

                {onOpenLyrics && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenLyrics(currentPad);
                      setIsQueueOpen(false);
                    }}
                    className="h-9 px-3 rounded-full bg-[#1C140D] dark:bg-[#FEF08A] text-[#FEF08A] dark:text-[#422006] dark:vrind-on-gold text-[11.5px] font-semibold flex items-center gap-1 cursor-pointer active:scale-95"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>पाठ</span>
                  </button>
                )}
              </div>
            </div>

            {/* Expressive Material 3 Playbar Scrubber (0ms Flex-Split Handle & Gap — zero fill delay on drag) */}
            <div className="px-3 py-1.5 rounded-full bg-white dark:bg-[#221B14] border border-amber-900/[0.06] dark:border-[#3A3024] flex items-center gap-2.5 shrink-0">
              <span className="text-[10.5px] font-mono text-neutral-500 dark:text-[#B8AE9F] tabular-nums w-8 text-left shrink-0">
                {isSpeechMode ? `${Math.round(currentTime)}/${Math.round(duration)}` : formatAudioTime(currentTime)}
              </span>

              <div
                ref={scrubRailRef}
                role="slider"
                tabIndex={duration > 0 ? 0 : -1}
                aria-label="Audio playback progress"
                aria-valuemin={0}
                aria-valuemax={Math.round(duration)}
                aria-valuenow={Math.round(currentTime)}
                onKeyDown={handleScrubKeyDown}
                onPointerDown={(e) => {
                  if (duration <= 0) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setIsScrubbing(true);
                  updateScrubPreviewFromPointer(e.clientX);
                }}
                onPointerMove={(e) => {
                  if (isScrubbing) updateScrubPreviewFromPointer(e.clientX);
                }}
                onPointerUp={(e) => {
                  if (isScrubbing) finishScrub(true, e.clientX);
                }}
                onPointerCancel={() => {
                  if (isScrubbing) finishScrub(false);
                }}
                className={`relative flex-1 h-8 flex items-center gap-1 touch-none select-none ${
                  duration > 0 ? 'cursor-pointer' : 'opacity-45 cursor-default'
                }`}
              >
                {/* Played Active Pill Segment (locked 1:1 with Material capsule handle at 0ms latency) */}
                <span
                  aria-hidden="true"
                  className="h-[6px] rounded-full bg-[#D97706] shrink-0"
                  style={{ width: `calc((100% - ${isScrubbing ? 14 : 12}px) * ${progressRatio / 100})` }}
                />

                {/* Material 3 Vertical Capsule Handle */}
                <span
                  aria-hidden="true"
                  className={`rounded-full bg-[#1C140D] dark:bg-[#FEF08A] shrink-0 transition-[width,height] duration-150 ${
                    isScrubbing ? 'w-[6px] h-[20px]' : 'w-[4px] h-[16px]'
                  }`}
                />

                {/* Unplayed Remaining Track Segment + M3 End-Stop Dot */}
                <span
                  aria-hidden="true"
                  className="relative flex-1 h-[6px] rounded-full bg-[#EAE4D9] dark:bg-[#3A3024] min-w-0 flex items-center justify-end pr-[1.5px]"
                >
                  {progressRatio < 96 && (
                    <span className="w-[3px] h-[3px] rounded-full bg-[#B45309]/55 dark:bg-[#FEF08A]/55 shrink-0" />
                  )}
                </span>
              </div>

              <span className="text-[10.5px] font-mono text-neutral-500 dark:text-[#B8AE9F] tabular-nums w-8 text-right shrink-0">
                {isNaadMode ? 'नाद' : isSpeechMode ? 'वाचन' : formatAudioTime(duration)}
              </span>
            </div>

            {/* Minimal Settled Audio Companion Row (Best Curated Tuning Active Automatically) */}
            <div className="flex items-center justify-between gap-2 px-0.5 shrink-0">
              <div
                ref={modeTabRef}
                role="tablist"
                aria-label="Audio accompaniment mode"
                className="relative flex items-center p-0.5 rounded-full bg-white dark:bg-[#221B14] border border-amber-900/[0.06] dark:border-[#3A3024]"
              >
                {modePillStyle.ready && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0.5 bottom-0.5 left-0 rounded-full bg-[#1C140D] dark:bg-[#FEF08A] pointer-events-none transition-[transform,width] duration-[300ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
                    style={{
                      width: `${modePillStyle.width}px`,
                      transform: `translate3d(${modePillStyle.left}px, 0, 0)`,
                    }}
                  />
                )}
                <button
                  ref={setModeTabRef('vocal')}
                  type="button"
                  role="tab"
                  aria-selected={activePlayMode === 'vocal'}
                  onClick={() => {
                    primeSacredAudioOnGesture(audioSrc || null);
                    playPadNow(currentPad);
                  }}
                  className={`relative z-10 px-3 py-1.5 rounded-full text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    activePlayMode === 'vocal' ? 'text-[#FEF08A] dark:text-[#422006] dark:vrind-on-gold' : 'text-[#5C4B3B] dark:text-[#C7BBAE]'
                  }`}
                >
                  स्वर पाठ
                </button>
                <button
                  ref={setModeTabRef('naad')}
                  type="button"
                  role="tab"
                  aria-selected={activePlayMode === 'naad'}
                  onClick={() => {
                    unlockWebAudioOnGesture();
                    startNaadMeditation(currentPad);
                  }}
                  className={`relative z-10 px-3 py-1.5 rounded-full text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                    activePlayMode === 'naad' ? 'text-[#FEF08A] dark:text-[#422006] dark:vrind-on-gold' : 'text-[#5C4B3B] dark:text-[#C7BBAE]'
                  }`}
                >
                  <Music2 className="w-3 h-3" />
                  <span>वेणु नाद</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  unlockWebAudioOnGesture();
                  naadAcoustics.toggleTanpura(currentPad.rag);
                }}
                aria-pressed={naadSnap.tanpuraActive}
                className={`h-8 px-3 rounded-full text-[11px] font-serif font-semibold flex items-center gap-1.5 transition-colors cursor-pointer active:scale-95 shrink-0 border ${
                  naadSnap.tanpuraActive
                    ? 'bg-[#1C140D] border-[#1C140D] text-[#FEF08A] dark:bg-[#FEF08A] dark:border-[#FEF08A] dark:text-[#422006]'
                    : 'bg-white dark:bg-[#221B14] border-amber-900/[0.06] dark:border-[#3A3024] text-[#78350F] dark:text-[#FACC15]'
                }`}
              >
                <Radio className="w-3 h-3 shrink-0" />
                <span>{naadSnap.tanpuraActive ? 'तानपूरा सक्रिय' : 'तानपूरा'}</span>
              </button>
            </div>

            {/* Pill Search Capsule */}
            <div className="relative shrink-0">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={queueFilterInputRef}
                type="text"
                value={queueFilter}
                onChange={(e) => setQueueFilter(e.target.value)}
                placeholder="पद नं. (1–84), शीर्षक या राग खोजें..."
                aria-label="Filter audio queue"
                className="w-full h-9 sm:h-8 pl-8 pr-7 rounded-full bg-white dark:bg-[#221B14] border border-amber-900/[0.08] dark:border-[#3A3024] text-base sm:text-xs text-[#18181B] dark:text-[#F5EFE6] placeholder:text-neutral-400 dark:placeholder:text-[#8E8273] focus:border-amber-600"
              />
              {queueFilter && (
                <button
                  type="button"
                  onClick={() => {
                    setQueueFilter('');
                    queueFilterInputRef.current?.focus();
                  }}
                  aria-label="Clear queue filter"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Sliding Matte Raga & Favorites Filter Strip */}
            {ragaOptions.length > 0 && (
              <div
                ref={ragaTabListRef}
                role="tablist"
                aria-label="Filter queue by Raga"
                className="relative flex items-center gap-1 p-1 rounded-full bg-white dark:bg-[#221B14] border border-amber-900/[0.06] dark:border-[#3A3024] overflow-x-auto no-scrollbar shrink-0"
              >
                {ragaPillStyle.ready && (
                  <span
                    aria-hidden="true"
                    className="absolute top-1 bottom-1 left-0 rounded-full bg-[#1C140D] dark:bg-[#FEF08A] pointer-events-none transition-[transform,width] duration-[300ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
                    style={{
                      width: `${ragaPillStyle.width}px`,
                      transform: `translate3d(${ragaPillStyle.left}px, 0, 0)`,
                    }}
                  />
                )}

                <button
                  ref={setRagaTabRef('ALL')}
                  type="button"
                  role="tab"
                  aria-selected={selectedRaga === 'ALL'}
                  onClick={() => setSelectedRaga('ALL')}
                  className={`relative z-10 px-2.5 py-1 rounded-full text-[10.5px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    selectedRaga === 'ALL' ? 'text-[#FFFDF9] dark:text-[#422006]' : 'text-[#5C4B3B] dark:text-[#C7BBAE]'
                  }`}
                >
                  सभी ({toDevanagariDigits(totalQueued)})
                </button>

                {favoriteCount > 0 && (
                  <button
                    ref={setRagaTabRef('FAV')}
                    type="button"
                    role="tab"
                    aria-selected={selectedRaga === 'FAV'}
                    onClick={() => setSelectedRaga((prev) => (prev === 'FAV' ? 'ALL' : 'FAV'))}
                    className={`relative z-10 px-2.5 py-1 rounded-full text-[10.5px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer flex items-center gap-1 ${
                      selectedRaga === 'FAV' ? 'text-[#FEF08A] dark:text-[#422006]' : 'text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    <Heart className="w-2.5 h-2.5 fill-current" />
                    <span>सहेजे ({toDevanagariDigits(favoriteCount)})</span>
                  </button>
                )}

                {ragaOptions.map(([raga, count]) => (
                  <button
                    key={raga}
                    ref={setRagaTabRef(raga)}
                    type="button"
                    role="tab"
                    aria-selected={selectedRaga === raga}
                    onClick={() => setSelectedRaga((prev) => (prev === raga ? 'ALL' : raga))}
                    className={`relative z-10 px-2.5 py-1 rounded-full text-[10.5px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      selectedRaga === raga ? 'text-[#FFFDF9] dark:text-[#422006] font-semibold' : 'text-[#5C4B3B] dark:text-[#C7BBAE]'
                    }`}
                  >
                    {raga} · {toDevanagariDigits(count)}
                  </button>
                ))}
              </div>
            )}

            {/* Concentric Pill Queue Rows (Hit Chaurasi / Pad Audio Queue) */}
            <div
              role="list"
              aria-label="Pad Audio Queue"
              className={`${isKeyboardOpen ? 'max-h-[min(22dvh,136px)]' : 'max-h-[min(34dvh,240px)]'} flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-1.5 pr-0.5`}
            >
              {queueLoading && queue.length === 0 ? (
                <div className="py-5 flex items-center justify-center gap-2 text-xs text-neutral-500 dark:text-[#B8AE9F]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-700" />
                  <span>चौरासी जी क्रम लोड हो रहा है...</span>
                </div>
              ) : filteredQueue.length === 0 ? (
                <div className="py-4 text-center text-xs text-neutral-500 dark:text-[#B8AE9F]">कोई पद नहीं मिला।</div>
              ) : (
                filteredQueue.map((pad) => {
                  const padNum = getHitChaurasiPadNumber(pad);
                  const isActive = pad.id === currentPad.id || (padNum !== null && padNum === currentPadNumber);
                  const rowTitle = extractPurePadaTitle(pad.titleDevanagari).title;

                  return (
                    <button
                      key={pad.id}
                      ref={isActive ? activeRowRef : null}
                      type="button"
                      role="listitem"
                      onClick={() => onSelectPad?.(pad)}
                      className={`w-full flex items-center gap-2.5 p-1.5 pr-3 rounded-full text-left transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#FEF08A] text-[#422006] vrind-on-gold'
                          : 'bg-white dark:bg-[#221B14] hover:bg-amber-50/70 dark:hover:bg-[#2D241C] text-[#18181B] dark:text-[#F5EFE6]'
                      }`}
                    >
                      <span
                        className={`w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-[11px] font-bold tabular-nums ${
                          isActive
                            ? 'bg-[#1C140D] text-[#FEF08A]'
                            : 'bg-[#FAF6EE] dark:bg-[#2D241C] text-[#78350F] dark:text-[#FACC15]'
                        }`}
                      >
                        {isActive && isPlaying ? (
                          <span className="flex items-end gap-[2px] h-3" aria-hidden="true">
                            <span className="w-[2px] bg-[#FEF08A] rounded-full animate-apple-eq-1" />
                            <span className="w-[2px] bg-[#FEF08A] rounded-full animate-apple-eq-2" />
                            <span className="w-[2px] bg-[#FEF08A] rounded-full animate-apple-eq-3" />
                          </span>
                        ) : padNum !== null ? (
                          padNum
                        ) : (
                          '•'
                        )}
                      </span>

                      <div className="flex-1 min-w-0">
                        <div className={`font-serif font-semibold text-xs truncate ${isActive ? 'text-[#422006]' : 'text-[#18181B] dark:text-[#F5EFE6]'}`}>
                          {rowTitle}
                        </div>
                        <div className={`text-[10px] truncate ${isActive ? 'text-[#78350F]' : 'text-neutral-500 dark:text-[#A39887]'}`}>
                          {pad.rag || 'राग'} {padNum !== null ? `• पद ${toDevanagariDigits(padNum)}` : ''}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
              </>
            ) : (
              <p className="text-xs font-serif text-center py-6 text-neutral-500 dark:text-[#B8AE9F]">
                स्वर पाठ सुनने के लिए कोई भी पद चुनें या ऊपर "ध्यान संगीत" खोलें।
              </p>
            )}
          </div>
        )}

        {/* Calm Primary Cylindrical Bar (Uncluttered on 360px Mobile: Art + Title + Play + Next + Queue) */}
        <div className="flex items-center justify-between gap-2 min-h-[44px] shrink-0 relative z-20">
          {/* Material 3 Circular Progress Track Framing Inner Sunlit Coin -> Tap opens Full Pad Lyrics */}
          <button
            type="button"
            onClick={() => {
              if (currentPad && !isAmbientPrimaryMode) {
                onOpenLyrics?.(currentPad);
              } else {
                setSheetView('music');
                setIsQueueOpen(true);
              }
            }}
            title={isAmbientPrimaryMode ? 'Open Music Studio & Mixer' : 'Open Pad & Lyrics'}
            aria-label={isAmbientPrimaryMode ? 'Open Music Studio' : 'Open Pad Lyrics'}
            className="w-[44px] h-[44px] rounded-full bg-[#FAF6EE] dark:bg-[#2A221A] flex items-center justify-center shrink-0 relative cursor-pointer select-none active:scale-95 transition-transform"
          >
            <svg
              viewBox="0 0 44 44"
              className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
              aria-hidden="true"
            >
              {/* Material 3 Circular Track Underlay */}
              <circle cx="22" cy="22" r="19" fill="none" stroke="currentColor" className="text-[#E8DFCD] dark:text-[#3E3328]" strokeWidth="3" />
              {/* Material 3 Rounded Active Indicator Arc (direct DOM ref for ambient -> 0 React re-renders) */}
              {displayDuration > 0 && (displayCurrentTime > 0 || isAmbientPrimaryMode) && (
                <circle
                  ref={isAmbientPrimaryMode ? ambientArcRef : null}
                  cx="22"
                  cy="22"
                  r="19"
                  fill="none"
                  stroke="#D97706"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeDasharray={119.38}
                  strokeDashoffset={119.38 * (1 - progressRatio / 100)}
                />
              )}
            </svg>
            <span className="relative z-10 w-[32px] h-[32px] rounded-full bg-[#FEF08A] overflow-hidden flex items-center justify-center">
              {isAmbientPrimaryMode && musicSnap.currentTrack?.collectionCategory === 'album' && musicSnap.currentTrack?.coverArtUrl ? (
                <img
                  src={musicSnap.currentTrack.coverArtUrl}
                  alt={musicSnap.currentTrack.titleDevanagari}
                  className="w-full h-full object-cover"
                />
              ) : activeTransportPlaying ? (
                <Music2 className="w-3.5 h-3.5 text-[#78350F]" />
              ) : isAmbientPrimaryMode ? (
                <Music2 className="w-3.5 h-3.5 text-[#78350F]" />
              ) : (
                <span className="font-serif font-bold text-[11px] text-[#78350F] tabular-nums">
                  {currentPadNumber !== null ? toDevanagariDigits(currentPadNumber) : 'राधे'}
                </span>
              )}
            </span>
          </button>

          {/* Pad Meta & Mukhda Title -> Tap toggles Queue Sheet */}
          <button
            type="button"
            onClick={() => setIsQueueOpen((prev) => !prev)}
            aria-expanded={isQueueOpen}
            title={isQueueOpen ? 'Collapse queue' : 'Expand queue'}
            className="flex flex-col flex-1 min-w-0 pr-0.5 text-left cursor-pointer select-none"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-[10.5px] font-bold tracking-wide text-[#B45309] dark:text-[#FACC15] truncate tabular-nums">
                {subtitleText}
              </span>
              {duration > 0 && !isSpeechMode && (
                <span className="hidden sm:inline text-[10px] font-mono text-neutral-600 dark:text-[#B8AE9F] tabular-nums shrink-0">
                  {formatAudioTime(currentTime)}
                </span>
              )}
            </div>
            <span className="font-serif font-bold text-[13.5px] sm:text-sm truncate text-[#18181B] dark:text-[#F5EFE6] mt-0.5">
              {pureTitle}
            </span>
          </button>

          {/* Uncluttered Circular Controls (3 crisp buttons on mobile; full row on sm+/desktop) */}
          <div className="flex items-center gap-1 shrink-0">
            {/* Quick Background Music Mute / Voice-Only Toggle (desktop / wide mobile) */}
            {!isAmbientPrimaryMode && (musicSnap.isPlaying || musicSnap.preferences.musicEnabled) && (
              <button
                type="button"
                onClick={() => void musicEngine.setVoiceOnly(!musicSnap.preferences.voiceOnly)}
                aria-label={musicSnap.preferences.voiceOnly ? 'पृष्ठभूमि संगीत चालू करें' : 'केवल स्वर — पृष्ठभूमि संगीत बंद करें'}
                title={musicSnap.preferences.voiceOnly ? 'Enable Background Music' : 'Voice Only (Mute Background Music)'}
                className={`hidden sm:flex w-8 h-8 rounded-full items-center justify-center transition-colors cursor-pointer ${
                  musicSnap.preferences.voiceOnly
                    ? 'bg-amber-100 text-[#78350F]'
                    : 'text-amber-700 dark:text-[#FACC15] hover:bg-[#FAF8F4] dark:hover:bg-[#2A221A]'
                }`}
              >
                {musicSnap.preferences.voiceOnly ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
            )}

            {(isAmbientPrimaryMode || onPrev) && (
              <button
                type="button"
                onClick={() => (isAmbientPrimaryMode ? void musicEngine.previousTrack() : onPrev?.())}
                aria-label={isAmbientPrimaryMode ? 'Previous ambient track' : 'Previous Hit Chaurasi pad'}
                className="hidden sm:flex w-8 h-8 rounded-full items-center justify-center text-neutral-600 dark:text-[#D6CCBE] hover:text-[#18181B] hover:bg-[#FAF8F4] dark:hover:bg-[#2A221A] active:scale-95 transition-colors cursor-pointer"
              >
                <SkipBack className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (isAmbientPrimaryMode) {
                  unlockWebAudioOnGesture();
                  void musicEngine.togglePlayPause();
                } else {
                  if (!activeTransportPlaying) primeSacredAudioOnGesture(audioSrc || null);
                  onTogglePlay();
                }
              }}
              disabled={!canPlay}
              aria-busy={activeTransportBuffering}
              aria-label={activeTransportPlaying ? 'Pause' : activeTransportBuffering ? 'Loading Audio — tap to pause' : 'Play'}
              className="w-10 h-10 rounded-full bg-[#FACC15] hover:bg-[#FDE047] text-[#18181B] flex items-center justify-center font-bold active:scale-95 transition-colors cursor-pointer disabled:opacity-50"
            >
              {activeTransportBuffering ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#18181B]" />
              ) : activeTransportPlaying ? (
                <Pause className="w-4 h-4 fill-current text-[#18181B]" />
              ) : (
                <Play className="w-4 h-4 fill-current text-[#18181B] ml-0.5" />
              )}
            </button>

            {(isAmbientPrimaryMode || onNext) && (
              <button
                type="button"
                onClick={() => (isAmbientPrimaryMode ? void musicEngine.nextTrack() : onNext?.())}
                aria-label={isAmbientPrimaryMode ? 'Next ambient track' : 'Next Hit Chaurasi pad'}
                className="w-9 h-9 rounded-full flex items-center justify-center text-neutral-600 dark:text-[#D6CCBE] hover:text-[#18181B] hover:bg-[#FAF8F4] dark:hover:bg-[#2A221A] active:scale-95 transition-colors cursor-pointer"
              >
                <SkipForward className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsQueueOpen((prev) => !prev)}
              aria-expanded={isQueueOpen}
              aria-label={isQueueOpen ? 'Hide Hit Chaurasi Queue' : 'Open Hit Chaurasi Queue'}
              className={`w-9 h-9 rounded-full flex items-center justify-center active:scale-95 transition-colors cursor-pointer ${
                isQueueOpen
                  ? 'bg-[#1C140D] dark:bg-[#FEF08A] text-[#FEF08A] dark:text-[#422006]'
                  : 'text-neutral-600 dark:text-[#D6CCBE] hover:text-[#18181B] hover:bg-[#FAF8F4] dark:hover:bg-[#2A221A]'
              }`}
            >
              {isQueueOpen ? <ChevronDown className="w-4 h-4" /> : <ListMusic className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={handleClose}
              aria-label="Close audio player"
              className="hidden sm:flex w-8 h-8 rounded-full items-center justify-center text-neutral-500 dark:text-[#B8AE9F] hover:text-[#18181B] hover:bg-[#FAF8F4] dark:hover:bg-[#2A221A] active:scale-95 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </aside>
    </>
  );
};
