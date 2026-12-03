import React, { useState, useEffect, useRef, useMemo } from 'react';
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
  Video,
} from 'lucide-react';
import { SacredPad } from '../../types/devotional';
import { extractPurePadaTitle } from '../../utils/padaTitle';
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
  getAudioEngineSnapshot,
  pauseAudioNow,
  playPadNow,
  seekAudioNow,
  startNaadMeditation,
  subscribeAudioEngine,
  type AudioEngineSnapshot,
} from '../../utils/sacredAudioEngine';
import {
  FALLBACK_PLAYABLE_VIDEOS,
  loadVerifiedKirtanVideos,
  resolveBestVideoForPad,
  type NaadKirtanVideo,
} from '../../utils/naadVideoCatalog';
import { VerifiedKirtanStage } from './VerifiedKirtanStage';
import {
  NAAD_PITCH_CONFIG,
  naadAcoustics,
  type NaadAcousticsSnapshot,
  type NaadPitchKey,
  type NaadSpeechSpeed,
  type NaadVoiceStyle,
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
  onTogglePlay: () => void;
  onClose: () => void;
  onNext?: () => void;
  onPrev?: () => void;
  onSelectPad?: (pad: SacredPad) => void;
  onToggleBookmark?: (pad: SacredPad) => void;
  onOpenLyrics?: (pad?: SacredPad) => void;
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
  onTogglePlay,
  onClose,
  onNext,
  onPrev,
  onSelectPad,
  onToggleBookmark,
  onOpenLyrics,
}) => {
  const [isClosing, setIsClosing] = useState(false);
  const [isQueueOpen, setIsQueueOpen] = useState(false);
  const [queueFilter, setQueueFilter] = useState('');
  const [selectedRaga, setSelectedRaga] = useState<string>('ALL');
  const [repeatMode, setRepeatMode] = useState<AudioRepeatMode>(() => loadStoredRepeatMode());
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubOverrideTime, setScrubOverrideTime] = useState(0);
  const [engineSnap, setEngineSnap] = useState<AudioEngineSnapshot>(() => getAudioEngineSnapshot());
  const [videoModeActive, setVideoModeActive] = useState(false);
  const [kirtanVideos, setKirtanVideos] = useState<NaadKirtanVideo[]>(FALLBACK_PLAYABLE_VIDEOS);
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(null);
  const [videosLoading, setVideosLoading] = useState(false);
  const [naadSnap, setNaadSnap] = useState<NaadAcousticsSnapshot>({
    tanpuraActive: false,
    ttsBedActive: false,
    duckingActive: false,
    pitchKey: 'D',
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
    return () => {
      unsubAudio();
      unsubNaad();
    };
  }, []);

  useEffect(() => {
    if (currentPad?.rag) {
      naadAcoustics.updateTuning(currentPad.rag);
    }
  }, [currentPad?.rag]);

  useEffect(() => {
    if (currentPad?.id) {
      saveStoredLastAudioPadId(currentPad.id);
    }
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
    const q = queueFilter.trim().toLowerCase();
    return queue.filter((pad) => {
      if (selectedRaga === 'FAV') {
        if (!bookmarkedIds?.has(pad.id)) return false;
      } else if (selectedRaga !== 'ALL') {
        if ((pad.rag || '').trim() !== selectedRaga) return false;
      }
      if (!q) return true;
      const num = getHitChaurasiPadNumber(pad);
      const title = extractPurePadaTitle(pad.titleDevanagari).title.toLowerCase();
      const rag = (pad.rag || '').toLowerCase();
      const translit = (pad.titleEnglish || '').toLowerCase();
      return (
        (num !== null && (String(num) === q || String(num).includes(q) || toDevanagariDigits(num).includes(q))) ||
        title.includes(q) ||
        rag.includes(q) ||
        translit.includes(q)
      );
    });
  }, [queue, queueFilter, selectedRaga, bookmarkedIds]);

  const isCurrentSnap = engineSnap.padId === currentPad?.id;
  const duration = isCurrentSnap ? engineSnap.duration : 0;
  const liveTime = isCurrentSnap ? engineSnap.currentTime : 0;
  const currentTime = isScrubbing ? scrubOverrideTime : liveTime;
  const isBuffering = isCurrentSnap ? engineSnap.isBuffering : false;
  const audioError = isCurrentSnap ? engineSnap.error : false;
  const isNaadMode = isCurrentSnap && engineSnap.mode === 'naad';
  const isSpeechMode = isCurrentSnap ? engineSnap.mode === 'speech' : !audioSrc;
  const activePlayMode: 'vocal' | 'naad' | 'video' = videoModeActive ? 'video' : isNaadMode ? 'naad' : 'vocal';

  const activeKirtanVideo = useMemo(() => {
    if (selectedVideoId) {
      const picked = kirtanVideos.find((v) => v.id === selectedVideoId);
      if (picked) return picked;
    }
    return resolveBestVideoForPad(currentPad, kirtanVideos);
  }, [selectedVideoId, kirtanVideos, currentPad]);

  const filteredKirtanVideos = useMemo(() => {
    const q = queueFilter.trim().toLowerCase();
    if (!q) return kirtanVideos;
    return kirtanVideos.filter(
      (v) =>
        v.title.toLowerCase().includes(q) ||
        v.raga.toLowerCase().includes(q) ||
        v.author.toLowerCase().includes(q) ||
        v.grantha.toLowerCase().includes(q)
    );
  }, [kirtanVideos, queueFilter]);

  const handleOpenVideoMode = async () => {
    pauseAudioNow();
    setVideoModeActive(true);
    setVideosLoading(true);
    try {
      const full = await loadVerifiedKirtanVideos();
      setKirtanVideos(full);
    } finally {
      setVideosLoading(false);
    }
  };

  const {
    containerRef: modeTabRef,
    setItemRef: setModeTabRef,
    pillStyle: modePillStyle,
  } = useSlidingIndicator<'vocal' | 'naad' | 'video'>(isQueueOpen ? activePlayMode : null, [isQueueOpen]);

  const {
    containerRef: pitchTabRef,
    setItemRef: setPitchTabRef,
    pillStyle: pitchPillStyle,
  } = useSlidingIndicator<NaadPitchKey>(isQueueOpen ? naadSnap.pitchKey : null, [isQueueOpen]);

  const {
    containerRef: styleTabRef,
    setItemRef: setStyleTabRef,
    pillStyle: stylePillStyle,
  } = useSlidingIndicator<NaadVoiceStyle>(isQueueOpen ? naadSnap.voiceStyle : null, [isQueueOpen]);

  const {
    containerRef: speedTabRef,
    setItemRef: setSpeedTabRef,
    pillStyle: speedPillStyle,
  } = useSlidingIndicator<string>(isQueueOpen ? String(naadSnap.speechSpeed) : null, [isQueueOpen]);

  const handleClose = () => {
    if (isClosing) return;
    setVideoModeActive(false);
    setIsClosing(true);
    window.setTimeout(() => {
      onClose();
    }, 240);
  };

  const handleToggleRepeat = () => {
    const next: AudioRepeatMode = repeatMode === 'queue' ? 'one' : 'queue';
    setRepeatMode(next);
    saveStoredRepeatMode(next);
  };

  const updateSeekFromPointer = (clientX: number) => {
    const rail = scrubRailRef.current;
    if (!rail || duration <= 0) return;
    const rect = rail.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const nextTime = ratio * duration;
    setScrubOverrideTime(nextTime);
    seekAudioNow(nextTime);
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

  if (!currentPad) return null;

  const progressRatio = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;
  const pureTitle = extractPurePadaTitle(currentPad.titleDevanagari).title;
  const subtitleParts: string[] = [];
  if (currentPadNumber !== null) {
    subtitleParts.push(
      `पद ${toDevanagariDigits(currentPadNumber)}/${totalQueued > 0 ? toDevanagariDigits(totalQueued) : '८४'}`
    );
  } else if (isNaadMode) {
    subtitleParts.push('वेणु नाद व तानपूरा');
  } else if (isSpeechMode) {
    subtitleParts.push('पावन वाणी वाचन');
  }
  if (currentPad.rag) subtitleParts.push(currentPad.rag);
  const subtitleText = subtitleParts.join(' • ') || currentPad.author || 'वृन्दोपनिषद् नाद वाणी';
  const queueHeaderLabel =
    currentPadNumber !== null ? 'श्री हित चौरासी वाणी' : currentPad.chapterName || 'वृन्दोपनिषद् नाद वाणी';
  const hasPlayableVerses = Boolean(currentPad.verses && currentPad.verses.length > 0);
  const canPlay = Boolean(audioSrc || hasPlayableVerses || isNaadMode);

  const hideCollapsedForKeyboard = isKeyboardOpen && !isQueueOpen;
  const effectiveDockOffsetClass = hideCollapsedForKeyboard
    ? 'translate-y-[calc(100%+28px)] opacity-0 md:translate-y-0 md:opacity-100 duration-[220ms] ease-[cubic-bezier(0.4,0,0.2,1)]'
    : isNavVisible && !isKeyboardOpen
      ? '-translate-y-[64px] md:translate-y-0 opacity-100 duration-[320ms] ease-[cubic-bezier(0.22,1,0.36,1)]'
      : 'translate-y-0 opacity-100 duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)]';

  return (
    // Relative GPU anchor: 8px gap above FloatingNavbar when visible, hides or drops flush when mobile keyboard opens
    <aside
      aria-label="Floating Audio Player"
      data-nav-visible={isNavVisible && !isKeyboardOpen ? 'true' : 'false'}
      data-audio-src={audioSrc || (isSpeechMode ? 'speech:hi-IN' : '')}
      className={`fixed bottom-2.5 min-[380px]:bottom-3.5 md:bottom-5 left-3 right-3 sm:left-4 sm:right-4 md:left-auto md:right-[88px] max-w-[366px] md:max-w-[396px] md:w-[396px] mx-auto md:mx-0 z-40 pointer-events-none transform-gpu will-change-transform ${effectiveDockOffsetClass} transition-[transform,opacity]`}
    >
      <div
        className={`${hideCollapsedForKeyboard ? 'pointer-events-none md:pointer-events-auto' : 'pointer-events-auto'} relative bg-white border border-neutral-900/[0.06] shadow-[0_8px_28px_rgba(24,24,27,0.10),0_2px_6px_rgba(0,0,0,0.03)] text-[#18181B] overflow-hidden p-[6px] ${
          isQueueOpen ? 'rounded-[28px] max-h-[calc(100dvh-76px)] md:max-h-none flex flex-col' : 'rounded-full'
        } ${isClosing ? 'apple-view-exit' : 'apple-view-enter'}`}
      >
        {/* Soft Cylindrical / Circular Warm Sanctuary Queue & Controls Sheet */}
        {isQueueOpen && (
          <div className="mb-1.5 rounded-[22px] bg-[#FAF8F4] border border-amber-900/[0.07] p-2.5 space-y-2 flex flex-col min-h-0 flex-1 overflow-hidden">
            {/* Compact Header Row */}
            <div className="flex items-center justify-between gap-2 px-1 shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-serif font-bold text-[#78350F] truncate max-w-[165px]">
                    {queueHeaderLabel}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#FEF08A] text-[#78350F] text-[10px] font-bold tabular-nums">
                    {totalQueued > 0 ? `${toDevanagariDigits(totalQueued)} पद` : '८४ पद'}
                  </span>
                </div>
                {audioError && (
                  <p className="text-[10px] text-rose-600 mt-0.5">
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
                    className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                      isBookmarked
                        ? 'bg-rose-50 text-rose-600 border border-rose-200'
                        : 'bg-white text-neutral-500 hover:text-amber-700 border border-neutral-200/80'
                    }`}
                  >
                    <Heart className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleToggleRepeat}
                  aria-label={
                    repeatMode === 'one' ? 'Repeat current pad enabled' : 'Play queue sequentially in loop'
                  }
                  title={repeatMode === 'one' ? 'एक पद आवृत्ति (Loop One)' : 'क्रमशः पाठ (Loop All)'}
                  className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer border ${
                    repeatMode === 'one'
                      ? 'bg-[#FEF08A] text-[#78350F] border-amber-300'
                      : 'bg-white text-neutral-600 hover:text-[#18181B] border-neutral-200/80'
                  }`}
                >
                  {repeatMode === 'one' ? <Repeat1 className="w-3.5 h-3.5" /> : <Repeat className="w-3.5 h-3.5" />}
                </button>

                {onOpenLyrics && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenLyrics(currentPad);
                      setIsQueueOpen(false);
                    }}
                    className="h-8 px-3 rounded-full bg-[#1C140D] text-[#FEF08A] text-[11px] font-semibold flex items-center gap-1 cursor-pointer hover:opacity-90 transition-opacity"
                  >
                    <BookOpen className="w-3 h-3" />
                    <span>पाठ</span>
                  </button>
                )}
              </div>
            </div>

            {/* Expressive Material 3 Playbar Scrubber (0ms Flex-Split Handle & Gap — zero fill delay on drag) */}
            <div className="px-3 py-1.5 rounded-full bg-white border border-amber-900/[0.06] flex items-center gap-2.5 shrink-0">
              <span className="text-[10px] font-mono text-neutral-500 tabular-nums w-8 text-left shrink-0">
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
                  updateSeekFromPointer(e.clientX);
                }}
                onPointerMove={(e) => {
                  if (isScrubbing) updateSeekFromPointer(e.clientX);
                }}
                onPointerUp={() => setIsScrubbing(false)}
                onPointerCancel={() => setIsScrubbing(false)}
                className={`relative flex-1 h-7 flex items-center gap-1 touch-none select-none ${
                  duration > 0 ? 'cursor-pointer' : 'opacity-45 cursor-default'
                }`}
              >
                {/* Played Active Pill Segment (locked 1:1 with Material capsule handle at 0ms latency) */}
                <span
                  aria-hidden="true"
                  className="h-[6px] rounded-full bg-[#D97706] shrink-0"
                  style={{ width: `calc((100% - 12px) * ${progressRatio / 100})` }}
                />

                {/* Material 3 Vertical Capsule Handle */}
                <span
                  aria-hidden="true"
                  className={`rounded-full bg-[#1C140D] shrink-0 transition-[width,height] duration-150 ${
                    isScrubbing ? 'w-[6px] h-[20px]' : 'w-[4px] h-[16px]'
                  }`}
                />

                {/* Unplayed Remaining Track Segment + M3 End-Stop Dot */}
                <span
                  aria-hidden="true"
                  className="relative flex-1 h-[6px] rounded-full bg-[#EAE4D9] min-w-0 flex items-center justify-end pr-[1.5px]"
                >
                  {progressRatio < 96 && (
                    <span className="w-[3px] h-[3px] rounded-full bg-[#B45309]/55 shrink-0" />
                  )}
                </span>
              </div>

              <span className="text-[10px] font-mono text-neutral-500 tabular-nums w-8 text-right shrink-0">
                {isNaadMode ? 'नाद' : isSpeechMode ? 'वाचन' : formatAudioTime(duration)}
              </span>
            </div>

            {/* Classical Naad Sanctuary Controls: Tanpura Drone, Vocal/Venu Mode & Swar Tonic Scale */}
            <div className="rounded-[18px] bg-white border border-amber-900/[0.06] p-2 space-y-2 shrink-0">
              <div className="flex items-center justify-between gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => naadAcoustics.toggleTanpura(currentPad.rag)}
                  aria-pressed={naadSnap.tanpuraActive}
                  className={`h-7 px-2.5 rounded-full text-[10.5px] font-serif font-semibold flex items-center gap-1.5 transition-colors cursor-pointer active:scale-95 ${
                    naadSnap.tanpuraActive
                      ? 'bg-[#1C140D] text-[#FEF08A]'
                      : 'bg-[#FAF6EE] text-[#78350F] hover:bg-[#F5EFE3]'
                  }`}
                >
                  <Radio className="w-3 h-3 shrink-0" />
                  <span className="truncate max-w-[125px]">
                    {naadSnap.tanpuraActive ? `तानपूरा · ${naadSnap.ragaDisplay}` : 'तानपूरा शुरू करें'}
                  </span>
                </button>

                <div
                  ref={modeTabRef}
                  role="tablist"
                  aria-label="Audio accompaniment mode"
                  className="relative flex items-center p-0.5 rounded-full bg-[#FAF6EE] border border-amber-900/[0.06]"
                >
                  {modePillStyle.ready && (
                    <span
                      aria-hidden="true"
                      className="absolute top-0.5 bottom-0.5 left-0 rounded-full bg-[#1C140D] pointer-events-none transition-[transform,width] duration-[300ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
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
                      setVideoModeActive(false);
                      playPadNow(currentPad);
                    }}
                    className={`relative z-10 px-2.5 py-1 rounded-full text-[10px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      activePlayMode === 'vocal' ? 'text-[#FEF08A]' : 'text-[#5C4B3B] hover:text-[#1C140D]'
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
                      setVideoModeActive(false);
                      startNaadMeditation(currentPad);
                    }}
                    className={`relative z-10 px-2.5 py-1 rounded-full text-[10px] font-semibold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                      activePlayMode === 'naad' ? 'text-[#FEF08A]' : 'text-[#5C4B3B] hover:text-[#1C140D]'
                    }`}
                  >
                    <Music2 className="w-2.5 h-2.5" />
                    <span>वेणु नाद</span>
                  </button>
                  <button
                    ref={setModeTabRef('video')}
                    type="button"
                    role="tab"
                    aria-selected={activePlayMode === 'video'}
                    disabled={videosLoading}
                    aria-busy={videosLoading}
                    onClick={() => void handleOpenVideoMode()}
                    className={`relative z-10 px-2.5 py-1 rounded-full text-[10px] font-semibold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                      activePlayMode === 'video' ? 'text-[#FEF08A]' : 'text-[#5C4B3B] hover:text-[#1C140D]'
                    }`}
                  >
                    {videosLoading ? (
                      <Loader2 className="w-2.5 h-2.5 animate-spin" />
                    ) : (
                      <Video className="w-2.5 h-2.5" />
                    )}
                    <span>कीर्तन</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-serif text-neutral-500 whitespace-nowrap pl-1">
                  मन्द्र स्वर ({NAAD_PITCH_CONFIG[naadSnap.pitchKey].label})
                </span>
                <div
                  ref={pitchTabRef}
                  role="tablist"
                  aria-label="Tanpura root pitch"
                  className="relative flex items-center p-0.5 rounded-full bg-[#FAF6EE] border border-amber-900/[0.06]"
                >
                  {pitchPillStyle.ready && (
                    <span
                      aria-hidden="true"
                      className="absolute top-0.5 bottom-0.5 left-0 rounded-full bg-[#FEF08A] pointer-events-none transition-[transform,width] duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
                      style={{
                        width: `${pitchPillStyle.width}px`,
                        transform: `translate3d(${pitchPillStyle.left}px, 0, 0)`,
                      }}
                    />
                  )}
                  {(['C#', 'D', 'E', 'G#'] as const).map((pk) => (
                    <button
                      key={pk}
                      ref={setPitchTabRef(pk)}
                      type="button"
                      role="tab"
                      aria-selected={naadSnap.pitchKey === pk}
                      onClick={() => naadAcoustics.setPitchKey(pk)}
                      className={`relative z-10 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold transition-colors cursor-pointer ${
                        naadSnap.pitchKey === pk ? 'text-[#78350F]' : 'text-neutral-500 hover:text-[#18181B]'
                      }`}
                    >
                      {pk}
                    </button>
                  ))}
                </div>
              </div>

              {/* Studio Voice Background Sound & Reading Speed Row */}
              <div className="flex items-center justify-between gap-1.5 flex-wrap pt-1 border-t border-amber-900/[0.06]">
                <div
                  ref={styleTabRef}
                  role="tablist"
                  aria-label="Voice background ambience style"
                  className="relative flex items-center p-0.5 rounded-full bg-[#FAF6EE] border border-amber-900/[0.06]"
                >
                  {stylePillStyle.ready && (
                    <span
                      aria-hidden="true"
                      className="absolute top-0.5 bottom-0.5 left-0 rounded-full bg-[#1C140D] pointer-events-none transition-[transform,width] duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
                      style={{
                        width: `${stylePillStyle.width}px`,
                        transform: `translate3d(${stylePillStyle.left}px, 0, 0)`,
                      }}
                    />
                  )}
                  {(
                    [
                      ['mandir', 'मंदिर ध्वनि'],
                      ['tanpura', 'केवल तानपूरा'],
                      ['dry', 'शुद्ध वाचन'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      ref={setStyleTabRef(id)}
                      type="button"
                      role="tab"
                      aria-selected={naadSnap.voiceStyle === id}
                      onClick={() => naadAcoustics.setVoiceStyle(id)}
                      className={`relative z-10 px-2 py-0.5 rounded-full text-[9.5px] font-serif font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                        naadSnap.voiceStyle === id ? 'text-[#FEF08A]' : 'text-[#5C4B3B] hover:text-[#1C140D]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div
                  ref={speedTabRef}
                  role="tablist"
                  aria-label="Voice recitation cadence"
                  className="relative flex items-center p-0.5 rounded-full bg-[#FAF6EE] border border-amber-900/[0.06]"
                >
                  {speedPillStyle.ready && (
                    <span
                      aria-hidden="true"
                      className="absolute top-0.5 bottom-0.5 left-0 rounded-full bg-[#FEF08A] pointer-events-none transition-[transform,width] duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
                      style={{
                        width: `${speedPillStyle.width}px`,
                        transform: `translate3d(${speedPillStyle.left}px, 0, 0)`,
                      }}
                    />
                  )}
                  {(
                    [
                      [0.8, '०.८×'],
                      [0.9, '०.९×'],
                      [1.05, '१×'],
                    ] as [NaadSpeechSpeed, string][]
                  ).map(([spd, lbl]) => (
                    <button
                      key={spd}
                      ref={setSpeedTabRef(String(spd))}
                      type="button"
                      role="tab"
                      aria-selected={naadSnap.speechSpeed === spd}
                      onClick={() => naadAcoustics.setSpeechSpeed(spd)}
                      className={`relative z-10 px-1.5 py-0.5 rounded-full text-[9.5px] font-mono font-bold whitespace-nowrap transition-colors cursor-pointer ${
                        naadSnap.speechSpeed === spd ? 'text-[#78350F]' : 'text-neutral-500 hover:text-[#18181B]'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Verified Streaming Kirtan Stage when Video Tab is Selected */}
            {videoModeActive && (
              <div className="shrink-0">
                <VerifiedKirtanStage
                  videoId={activeKirtanVideo.id}
                  title={activeKirtanVideo.title}
                  subtitle={activeKirtanVideo.raga}
                />
              </div>
            )}

            {/* Pill Search Capsule */}
            <div className="relative shrink-0">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={queueFilterInputRef}
                type="text"
                value={queueFilter}
                onChange={(e) => setQueueFilter(e.target.value)}
                placeholder={videoModeActive ? '७४ कीर्तन, राग या संत खोजें...' : 'पद नं. (1–84) या राग खोजें...'}
                aria-label="Filter audio or kirtan queue"
                className="w-full h-9 sm:h-8 pl-8 pr-7 rounded-full bg-white border border-amber-900/[0.08] text-base sm:text-xs text-[#18181B] placeholder:text-neutral-400 focus:outline-none focus:border-amber-600"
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
            {!videoModeActive && ragaOptions.length > 0 && (
              <div
                ref={ragaTabListRef}
                role="tablist"
                aria-label="Filter queue by Raga"
                className="relative flex items-center gap-1 p-1 rounded-full bg-white border border-amber-900/[0.06] overflow-x-auto no-scrollbar shrink-0"
              >
                {ragaPillStyle.ready && (
                  <span
                    aria-hidden="true"
                    className="absolute top-1 bottom-1 left-0 rounded-full bg-[#1C140D] pointer-events-none transition-[transform,width] duration-[300ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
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
                    selectedRaga === 'ALL' ? 'text-[#FFFDF9]' : 'text-[#5C4B3B] hover:text-[#1C140D]'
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
                      selectedRaga === 'FAV' ? 'text-[#FEF08A]' : 'text-rose-700 hover:text-rose-900'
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
                      selectedRaga === raga ? 'text-[#FFFDF9] font-semibold' : 'text-[#5C4B3B] hover:text-[#1C140D]'
                    }`}
                  >
                    {raga} · {toDevanagariDigits(count)}
                  </button>
                ))}
              </div>
            )}

            {/* Concentric Pill Queue Rows (Show Verified 74 Playable Kirtans in Video mode, else Hit Chaurasi Pad Queue) */}
            <div
              role="list"
              aria-label={videoModeActive ? 'Verified Playable Kirtans' : 'Shri Hit Chaurasi Ji Audio Queue'}
              className={`${isKeyboardOpen ? 'max-h-[min(22dvh,136px)]' : videoModeActive ? 'max-h-[min(22dvh,148px)]' : 'max-h-[min(34dvh,225px)]'} flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-1.5 pr-0.5`}
            >
              {videoModeActive ? (
                filteredKirtanVideos.length === 0 ? (
                  <div className="py-4 text-center text-xs text-neutral-500">कोई कीर्तन नहीं मिला।</div>
                ) : (
                  filteredKirtanVideos.map((kv, idx) => {
                    const isActive = kv.id === activeKirtanVideo.id;
                    return (
                      <button
                        key={kv.id}
                        type="button"
                        role="listitem"
                        onClick={() => setSelectedVideoId(kv.id)}
                        className={`w-full flex items-center gap-2.5 p-1.5 pr-3 rounded-full text-left transition-colors cursor-pointer ${
                          isActive ? 'bg-[#FEF08A] text-[#18181B]' : 'bg-white hover:bg-amber-50/70 text-[#18181B]'
                        }`}
                      >
                        <span
                          className={`w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-[10px] font-bold tabular-nums ${
                            isActive ? 'bg-[#1C140D] text-[#FEF08A]' : 'bg-[#FAF6EE] text-[#78350F]'
                          }`}
                        >
                          {toDevanagariDigits(idx + 1)}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="font-serif font-semibold text-xs truncate text-[#18181B]">
                            {kv.title}
                          </div>
                          <div className="text-[10px] text-neutral-500 truncate">
                            {kv.raga} {kv.lines.length > 0 ? '• पद्यावली सहित' : ''}
                          </div>
                        </div>
                      </button>
                    );
                  })
                )
              ) : queueLoading && queue.length === 0 ? (
                <div className="py-5 flex items-center justify-center gap-2 text-xs text-neutral-500">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-700" />
                  <span>चौरासी जी क्रम लोड हो रहा है...</span>
                </div>
              ) : filteredQueue.length === 0 ? (
                <div className="py-4 text-center text-xs text-neutral-500">कोई पद नहीं मिला।</div>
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
                          ? 'bg-[#FEF08A] text-[#18181B]'
                          : 'bg-white hover:bg-amber-50/70 text-[#18181B]'
                      }`}
                    >
                      <span
                        className={`w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-[11px] font-bold tabular-nums ${
                          isActive
                            ? 'bg-[#1C140D] text-[#FEF08A]'
                            : 'bg-[#FAF6EE] text-[#78350F]'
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
                        <div className="font-serif font-semibold text-xs truncate text-[#18181B]">
                          {rowTitle}
                        </div>
                        <div className="text-[10px] text-neutral-500 truncate">
                          {pad.rag || 'राग'} {padNum !== null ? `• पद ${toDevanagariDigits(padNum)}` : ''}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Calm Primary Cylindrical Bar (Exact 56px sibling to bottom nav dock) */}
        <div className="flex items-center justify-between gap-2 h-[44px] shrink-0">
          {/* Material 3 Circular Progress Track Framing Inner Sunlit Coin -> Tap opens Full Pad Lyrics */}
          <button
            type="button"
            onClick={() => onOpenLyrics?.(currentPad)}
            title="Open Pad & Lyrics"
            aria-label="Open Pad Lyrics"
            className="w-[44px] h-[44px] rounded-full bg-[#FAF6EE] flex items-center justify-center shrink-0 relative cursor-pointer select-none active:scale-95 transition-transform"
          >
            <svg
              viewBox="0 0 44 44"
              className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
              aria-hidden="true"
            >
              {/* Material 3 Circular Track Underlay */}
              <circle cx="22" cy="22" r="19" fill="none" stroke="#E8DFCD" strokeWidth="3" />
              {/* Material 3 Rounded Active Indicator Arc */}
              {duration > 0 && currentTime > 0 && (
                <circle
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
            <span className="relative z-10 w-[32px] h-[32px] rounded-full bg-[#FEF08A] flex items-center justify-center">
              {isPlaying ? (
                <span className="flex items-end gap-[2.5px] h-3.5" aria-hidden="true">
                  <span className="w-[2.5px] bg-amber-800 rounded-full animate-apple-eq-1" />
                  <span className="w-[2.5px] bg-[#D97706] rounded-full animate-apple-eq-2" />
                  <span className="w-[2.5px] bg-amber-800 rounded-full animate-apple-eq-3" />
                </span>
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
            className="flex flex-col flex-1 min-w-0 pr-0.5 text-left cursor-pointer select-none"
            aria-label={isQueueOpen ? 'Collapse queue' : 'Expand Shri Hit Chaurasi queue'}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-[10px] font-bold tracking-wide text-[#B45309] truncate tabular-nums">
                {subtitleText}
              </span>
              {duration > 0 && !isSpeechMode && (
                <span className="hidden sm:inline text-[10px] font-mono text-neutral-400 tabular-nums shrink-0">
                  {formatAudioTime(currentTime)}
                </span>
              )}
            </div>
            <span className="font-serif font-bold text-[13px] sm:text-sm truncate text-[#18181B] mt-0.5">
              {pureTitle}
            </span>
          </button>

          {/* Clean Uncluttered Circular Controls */}
          <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
            {onPrev && (
              <button
                type="button"
                onClick={onPrev}
                aria-label="Previous Hit Chaurasi pad"
                className="w-8 h-8 rounded-full flex items-center justify-center text-neutral-600 hover:text-[#18181B] hover:bg-[#FAF8F4] active:scale-95 transition-colors cursor-pointer"
              >
                <SkipBack className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={onTogglePlay}
              disabled={!canPlay || isBuffering}
              aria-busy={isBuffering}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="w-10 h-10 rounded-full bg-[#FACC15] hover:bg-[#FDE047] text-[#18181B] flex items-center justify-center font-bold active:scale-95 transition-colors cursor-pointer disabled:opacity-50"
            >
              {isBuffering ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#18181B]" />
              ) : isPlaying ? (
                <Pause className="w-4 h-4 fill-current text-[#18181B]" />
              ) : (
                <Play className="w-4 h-4 fill-current text-[#18181B] ml-0.5" />
              )}
            </button>

            {onNext && (
              <button
                type="button"
                onClick={onNext}
                aria-label="Next Hit Chaurasi pad"
                className="w-8 h-8 rounded-full flex items-center justify-center text-neutral-600 hover:text-[#18181B] hover:bg-[#FAF8F4] active:scale-95 transition-colors cursor-pointer"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsQueueOpen((prev) => !prev)}
              aria-expanded={isQueueOpen}
              aria-label={isQueueOpen ? 'Hide Hit Chaurasi Queue' : 'Open Hit Chaurasi Queue'}
              className={`w-8 h-8 rounded-full flex items-center justify-center active:scale-95 transition-colors cursor-pointer ${
                isQueueOpen
                  ? 'bg-[#1C140D] text-[#FEF08A]'
                  : 'text-neutral-600 hover:text-[#18181B] hover:bg-[#FAF8F4]'
              }`}
            >
              {isQueueOpen ? <ChevronDown className="w-4 h-4" /> : <ListMusic className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={handleClose}
              aria-label="Close audio player"
              className="w-8 h-8 rounded-full flex items-center justify-center text-neutral-400 hover:text-[#18181B] hover:bg-[#FAF8F4] active:scale-95 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
};
