import React, { useState, useEffect, useMemo, useRef, useCallback, startTransition, lazy, Suspense } from 'react';
import { createPortal } from 'react-dom';
import {
  Play,
  Pause,
  Bookmark,
  Search,
  BookOpen,
  Music,
  ChevronRight,
  ChevronDown,
  ScrollText,
  Feather,
  X,
  Sparkles,
  Wind,
  SlidersHorizontal,
  BookOpenCheck,
  Copy,
  Check,
  Share2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  RotateCcw,
} from 'lucide-react';
import { SacredDatabase } from '../../services/sacredDatabase';
import { extractPurePadaTitle } from '../../utils/padaTitle';
import { safeDecodeDeep, compactSaintKey } from '../../utils/saintSlug';
import { useSidebarState } from '../../hooks/useSidebarState';
import { VerseScrubberTrack } from './VerseScrubberTrack';
import { SacredPad, AuthorHierarchyInfo } from '../../types/devotional';
import { InlinePurportCard } from './InlinePurportCard';
import { DevotionalVersePresenter } from './DevotionalVersePresenter';
import { seo, getCanonicalOrigin } from '../../services/seoService';
import { getSaintPortrait } from '../../services/devotionalVisuals';
import { resolveDarshanVariations } from '../../config/darshanVisualRules';
import { SacredDarshanGallery } from '../common/SacredDarshanGallery';
import {
  getReaderStateSync,
  saveReaderState,
  getCachedBookmarks,
  initMultiTabSync,
  formatDevanagariNumerals,
} from '../../services/cacheService';
import {
  bookmarkMatchesPadId,
  consumePendingPositionRestore,
  getBookmarksAsync,
  getBookmarksSync,
  getLastReadingProgressSync,
  peekPendingPositionRestore,
  saveReadingProgress,
  subscribeSanctuaryLibrary,
  type SacredBookmarkRecord,
} from '../../services/readingProgressService';
import { IOSSpinner, navigationProgress } from '../common/IOSActivityIndicator';
import { PadStudioAudioStrip } from '../music/PadStudioAudioStrip';
import {
  getCachedDevotionalSummarySync,
  getDevotionalSummary,
  DevotionalSummaryRequest,
} from '../../services/devotionalSummaryService';
import { MobileReaderHeader } from './MobileReaderHeader';
import { ReaderAppearanceControls } from './ReaderAppearanceControls';
import { MobileScriptureDrawer } from './MobileScriptureDrawer';
import { useScrollDirection } from '../../hooks/useScrollDirection';
import { SacredDiscoveryShelf } from '../common/SacredDiscoveryShelf';
import { transliterateDevanagari, cleanVerseDisplayLines } from '../../utils/transliterate';
import { IndicScriptSwitcher } from '../common/IndicScriptSwitcher';
import { useIndicScript } from '../../hooks/useIndicScript';
import { formatNumeralsForScript } from '../../utils/indicScript';
import { matchesBilingualSearch } from '../../utils/searchPhonetics';
import {
  formatPadSeoTitle,
  formatPadSeoDescription,
  buildPadSeoKeywords,
} from '../../utils/seoTitleFormatter';
import { useSoftPresence } from '../../hooks/useSoftPresence';
import { useAudioStanzaAutoScroll } from '../../hooks/useAudioStanzaAutoScroll';
import {
  getAudioEngineSnapshot,
  resolveActiveStanzaIndex,
  seekPadToStanza,
  setAudioPlaybackRate,
  subscribeAudioEngine,
} from '../../utils/sacredAudioEngine';
import { playbackPaceToRate } from '../../utils/audioSync';
import { preloadNaadAcousticsOnIdle, withNaadAcoustics } from '../../utils/naadAcousticsLoader';

const LazyBrajWordStudyPanel = lazy(() =>
  import('./BrajWordStudyPanel').then((m) => ({ default: m.BrajWordStudyPanel }))
);
import { EntityOverviewBanner } from './EntityOverviewBanner';
import { FloatingEkalPaathBar } from './FloatingEkalPaathBar';
import type { SacredSharePayload } from '../../utils/sacredShareRenderer';

const LazySacredShareStudioModal = lazy(() =>
  import('../common/SacredShareStudioModal').then((m) => ({ default: m.SacredShareStudioModal }))
);

interface PadavaliReaderProps {
  isActiveTab?: boolean;
  isChromeVisible?: boolean;
  isAudioDockOpen?: boolean;
  onPlayPad: (pad: SacredPad) => void;
  activePlayingPadId?: string;
  isPlaying?: boolean;
  selectedGranthaId?: string;
  selectedSearchQuery?: string;
  selectedAuthor?: string | null;
  selectedPadId?: string;
  entityLanding?: 'saint' | 'grantha';
  continuousHandoff?: { pad: SacredPad; nonce: number } | null;
  onOpenPadPage?: (slug: string, pad?: SacredPad) => void;
  initialPadId?: string;
  onSelectGranthaId?: (granthaId: string) => void;
  onSelectAuthor?: (author: string | null) => void;
  onSelectPad?: (pad: SacredPad) => void;
  onSwitchToMahagranth?: () => void;
  onOpenSearch?: () => void;
  onOpenMusicHub?: (albumSlug?: string) => void;
}

type ReaderTheme = 'ivory' | 'mint' | 'chandan';
type ReaderFontSize = 'sm' | 'md' | 'lg' | 'xl';
type ReaderFontFamily = 'laila' | 'rozha' | 'native' | 'serif' | 'devanagari';
type ReaderTextAlign = 'left' | 'center' | 'justify';

const ENTITY_REGEX_MAP: [RegExp, string][] = [
  [/&(?:zwnj|zwj|#x200c|#x200C|#8204|#x200d|#x200D|#8205);?/gi, ''],
  [/&(?:ndash|#8211);/gi, '–'],
  [/&(?:mdash|#8212);/gi, '—'],
  [/&(?:lsquo|#8216);/gi, '‘'],
  [/&(?:rsquo|#8217);/gi, '’'],
  [/&(?:ldquo|#8220);/gi, '“'],
  [/&(?:rdquo|#8221);/gi, '”'],
  [/&(?:bull|#8226);/gi, '•'],
  [/&(?:nbsp|#160);/gi, ' '],
  [/&(?:quot|#34);/gi, '"'],
  [/&(?:apos|#39);/gi, "'"],
];

export const sanitizeSacredText = (text: string): string => {
  if (!text) return '';
  let res = String(text);
  res = res.replace(/&amp;/gi, '&');
  res = res.replace(/&(?:zwnj|zwj|#x200c|#x200C|#8204|#x200d|#x200D|#8205);?/gi, '');
  res = res.replace(/[\u200B-\u200D\uFEFF]/g, '');
  for (const [regex, replacement] of ENTITY_REGEX_MAP) {
    res = res.replace(regex, replacement);
  }
  res = res.replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)));
  res = res
    .replace(/&(?:zwnj|zwj|#x200c|#x200C|#8204|#x200d|#x200D|#8205);?/gi, '')
    .replace(/🥀/g, '');
  if (!/^॥\s*(?:दोहा|चौपाई|सोरठा|छन्द|छंद|श्लोक|सवैया|कवित्त)\s*॥$/u.test(res.trim())) {
    res = res.replace(/\s+([।॥])(?=(?:\s*[\d०-९]+\s*[।॥]*)?$)/gu, '$1');
  }
  return res;
};

/**
 * Defensive verse line sanitizer & stanza segmenter
 * Ensures unformatted commentary blobs or monolithic prose strings
 * gracefully decompose into authentic poetic verses for optimal reading cadence.
 */


const themeStyles: Record<
  ReaderTheme,
  {
    canvasBg: string;
    canvasText: string;
    cardActiveBg: string;
    cardHoverBg: string;
    cardDefaultBg: string;
    titleColor: string;
    metaColor: string;
    lineColor: string;
    translitColor: string;
    bhavarthBg: string;
    bhavarthText: string;
    borderColor: string;
    commentaryBg: string;
  }
> = {
  ivory: {
    canvasBg: 'bg-white',
    canvasText: 'text-[#18181B]',
    cardActiveBg: 'bg-[#FEF08A]/90 vrind-on-gold',
    cardHoverBg: 'hover:bg-[#FAF9F5]',
    cardDefaultBg: 'bg-transparent',
    titleColor: 'text-[#0F172A]',
    metaColor: 'text-[#B45309]',
    lineColor: 'text-[#0F172A]',
    translitColor: 'text-[#64748B]',
    bhavarthBg: 'bg-[#F8FAFC]',
    bhavarthText: 'text-[#334155]',
    borderColor: 'border-neutral-100',
    commentaryBg: 'bg-white',
  },
  mint: {
    canvasBg: 'bg-[#F0FDF4]',
    canvasText: 'text-[#14532D]',
    cardActiveBg: 'bg-[#DCFCE7]',
    cardHoverBg: 'hover:bg-[#DCFCE7]/50',
    cardDefaultBg: 'bg-transparent',
    titleColor: 'text-[#064E3B]',
    metaColor: 'text-[#15803D]',
    lineColor: 'text-[#064E3B]',
    translitColor: 'text-[#166534]',
    bhavarthBg: 'bg-[#DCFCE7]/70',
    bhavarthText: 'text-[#14532D]',
    borderColor: 'border-emerald-200/60',
    commentaryBg: 'bg-[#F0FDF4]',
  },
  chandan: {
    canvasBg: 'bg-[#FAF7EE]',
    canvasText: 'text-[#3D260F]',
    cardActiveBg: 'bg-[#FEF08A] vrind-on-gold',
    cardHoverBg: 'hover:bg-[#FEFCE8]/75',
    cardDefaultBg: 'bg-transparent',
    titleColor: 'text-[#291807]',
    metaColor: 'text-[#B45309]',
    lineColor: 'text-[#3D260F]',
    translitColor: 'text-[#78350F]',
    bhavarthBg: 'bg-[#FEF9C3]/75',
    bhavarthText: 'text-[#451A03]',
    borderColor: 'border-amber-200/60',
    commentaryBg: 'bg-[#FAF7EE]',
  },
};

export const PadavaliReader: React.FC<PadavaliReaderProps> = ({
  isActiveTab = true,
  isChromeVisible,
  isAudioDockOpen = false,
  onPlayPad,
  activePlayingPadId,
  isPlaying,
  selectedGranthaId,
  selectedSearchQuery,
  selectedAuthor: selectedAuthorProp,
  selectedPadId,
  entityLanding,
  continuousHandoff,
  onOpenPadPage,
  initialPadId,
  onSelectGranthaId,
  onSelectAuthor: onSelectAuthorProp,
  onSelectPad: onExternalSelectPad,
  onSwitchToMahagranth: _onSwitchToMahagranth,
  onOpenSearch,
  onOpenMusicHub,
}) => {
  const [allPadas, setAllPadas] = useState<SacredPad[]>(() => SacredDatabase.getAllPadas());
  const [audioSnap, setAudioSnap] = useState(() => getAudioEngineSnapshot());
  const allGranthas = useMemo(() => SacredDatabase.getAllPadavaliGranthas(), []);

  // Subscribe to dynamic sacred database hydration (IndexedDB / CDN) and audio buffering state
  useEffect(() => {
    preloadNaadAcousticsOnIdle();
    const unsubAudio = subscribeAudioEngine(setAudioSnap);
    const unsubDb = SacredDatabase.subscribe(() => {
      setAllPadas([...SacredDatabase.getAllPadas()]);
    });
    return () => {
      unsubAudio();
      unsubDb();
    };
  }, []);

  const initialPendingRestore = useMemo(() => peekPendingPositionRestore('padavali'), []);
  const initialLastProgress = useMemo(() => getLastReadingProgressSync(), []);
  const initialResolvedTargetPad = useMemo(() => {
    const candidateId =
      continuousHandoff?.pad?.id ||
      initialPadId ||
      initialPendingRestore?.targetPadId ||
      initialLastProgress?.padId ||
      getReaderStateSync().lastPadId;
    return (candidateId ? SacredDatabase.getPadById(candidateId) : undefined) || continuousHandoff?.pad;
  }, []);

  const [searchQuery, setSearchQuery] = useState(selectedSearchQuery || '');
  const [loadingGranthaId, setLoadingGranthaId] = useState<string | null>(null);
  const [loadingAuthor, setLoadingAuthor] = useState<boolean>(false);
  const [loadingPadId, setLoadingPadId] = useState<string | null>(null);
  const [padLoadError, setPadLoadError] = useState<string | null>(null);
  const [isRetryingPadLoad, setIsRetryingPadLoad] = useState<boolean>(false);
  const [selectedGrantha, setSelectedGrantha] = useState<string>(() => {
    if (selectedAuthorProp) return 'all';
    if (selectedGranthaId && selectedGranthaId !== 'all') return selectedGranthaId;
    if (initialPendingRestore?.granthaId && !SacredDatabase.isEpicGrantha(initialPendingRestore.granthaId)) {
      return initialPendingRestore.granthaId;
    }
    if (initialPadId && initialResolvedTargetPad?.collectionId && !SacredDatabase.isEpicGrantha(initialResolvedTargetPad.collectionId)) {
      return initialResolvedTargetPad.collectionId;
    }
    const savedState = getReaderStateSync();
    if (savedState.selectedCategory === 'authors' || savedState.selectedTradition === 'all') {
      return 'all';
    }
    if (savedState.selectedTradition) {
      return savedState.selectedTradition;
    }
    if (initialResolvedTargetPad?.collectionId && !SacredDatabase.isEpicGrantha(initialResolvedTargetPad.collectionId)) {
      return initialResolvedTargetPad.collectionId;
    }
    return 'hit-chaurasi';
  });
  type GranthaCategory = 'all' | 'rasik-vani' | 'kavya' | 'dham-leela' | 'authors';
  const [granthaCategory, setGranthaCategory] = useState<GranthaCategory>(() => {
    if (selectedAuthorProp) return 'authors';
    const savedState = getReaderStateSync();
    if (
      savedState.selectedCategory &&
      ['all', 'rasik-vani', 'kavya', 'dham-leela', 'authors'].includes(savedState.selectedCategory) &&
      (!selectedGranthaId || selectedGranthaId === 'all') &&
      !initialPadId
    ) {
      return savedState.selectedCategory as GranthaCategory;
    }
    const initialGId =
      selectedGranthaId && selectedGranthaId !== 'all'
        ? selectedGranthaId
        : initialPendingRestore?.granthaId
          ? initialPendingRestore.granthaId
          : initialResolvedTargetPad?.collectionId
            ? initialResolvedTargetPad.collectionId
            : savedState.selectedTradition || 'hit-chaurasi';
    if (initialGId && initialGId !== 'all') {
      const g = SacredDatabase.getGranthaById(initialGId);
      if (g?.category) return g.category as GranthaCategory;
    }
    return 'all';
  });

  const [selectedAuthor, setSelectedAuthor] = useState<string | null>(() => {
    if (selectedAuthorProp !== undefined) return selectedAuthorProp;
    const savedState = getReaderStateSync();
    if (savedState.selectedCategory === 'authors' && savedState.selectedAuthor) {
      return savedState.selectedAuthor;
    }
    return null;
  });
  const [selectedChapter, setSelectedChapter] = useState<string>(() => {
    const targetPad = initialResolvedTargetPad;
    const candidateCh = initialPendingRestore?.chapterId || targetPad?.chapterId;
    const candidateCol = initialPendingRestore?.granthaId || targetPad?.collectionId;
    if (candidateCol && candidateCh) {
      const chapters = SacredDatabase.getGranthaChapters(candidateCol);
      if (chapters.length > 1 && chapters.some((c) => c.id === candidateCh || c.name === candidateCh)) {
        return candidateCh;
      }
    }
    return 'all';
  });
  const [isChapterDropdownOpen, setIsChapterDropdownOpen] = useState<boolean>(false);
  const { isRendered: isChapterDropdownRendered, isClosing: isChapterDropdownClosing } = useSoftPresence(isChapterDropdownOpen, 220);
  const chapterDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isChapterDropdownOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (chapterDropdownRef.current && !chapterDropdownRef.current.contains(e.target as Node)) {
        setIsChapterDropdownOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsChapterDropdownOpen(false);
    };
    document.addEventListener('pointerdown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('pointerdown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isChapterDropdownOpen]);
  const [activeScrollerVerseId, setActiveScrollerVerseId] = useState<string>(() =>
    continuousHandoff?.pad?.id || initialPadId || ''
  );
  const getWindowForIdx = (idx: number, total: number): { start: number; end: number } => {
    const start = idx >= 24 ? Math.max(0, idx - 4) : 0;
    const end = Math.min(Math.max(20, total), start + 24);
    return { start, end };
  };
  const initialWindow = (() => {
    const targetPad =
      continuousHandoff?.pad ||
      (initialPadId ? SacredDatabase.getPadById(initialPadId) : undefined);
    if (targetPad?.collectionId) {
      const chapters = SacredDatabase.getGranthaChapters(targetPad.collectionId);
      const useChapter =
        chapters.length > 1 &&
        targetPad.chapterId &&
        chapters.some((c) => c.id === targetPad.chapterId || c.name === targetPad.chapterId);
      const list = useChapter
        ? SacredDatabase.getPadasByChapter(targetPad.collectionId, targetPad.chapterId!)
        : SacredDatabase.getPadasByGrantha(targetPad.collectionId);
      const idx = list.findIndex(
        (p) => p.id === targetPad.id || (targetPad.slug && p.slug === targetPad.slug)
      );
      if (idx >= 0) return getWindowForIdx(idx, list.length);
    }
    return { start: 0, end: 20 };
  })();
  const [streamStart, setStreamStart] = useState<number>(initialWindow.start);
  const [streamLimit, setStreamLimit] = useState<number>(initialWindow.end);
  const pendingCanvasRafRef = useRef<number>(0);
  const scrollSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isProgrammaticScrollRef = useRef<boolean>(false);
  const scrollTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState<boolean>(false);
  const [sharePayload, setSharePayload] = useState<SacredSharePayload | null>(null);
  const [drawerMode, setDrawerMode] = useState<'padas' | 'granthas' | 'authors'>('padas');
  const { showChrome } = useScrollDirection({ enabled: isChromeVisible === undefined });
  const effectiveChromeVisible = isChromeVisible ?? showChrome;
  const {
    leftCollapsed: isLeftCollapsed,
    rightCollapsed: isRightCollapsed,
    toggleLeft: toggleLeftSidebar,
    toggleRight: toggleRightSidebar,
    setLeftCollapsed,
  } = useSidebarState('padavali');
  const sidebarSearchInputRef = useRef<HTMLInputElement | null>(null);

  type ReadingMode = 'continuous' | 'single';
  const [readingMode, setReadingMode] = useState<ReadingMode>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('vrind_reading_mode') as ReadingMode;
      if (saved === 'single' || saved === 'continuous') return saved;
    }
    return 'continuous';
  });

  const handleSetReadingMode = (mode: ReadingMode) => {
    const activeIdx = filteredPads.findIndex((p) => p.id === selectedPad.id);
    if (mode === 'continuous' && activeIdx >= 0 && (activeIdx < streamStart || activeIdx >= streamLimit)) {
      const win = getWindowForIdx(activeIdx, filteredPads.length);
      setStreamStart(win.start);
      setStreamLimit(win.end);
    }
    setReadingMode(mode);
    if (typeof window !== 'undefined') {
      localStorage.setItem('vrind_reading_mode', mode);
    }
    if (mode === 'continuous') {
      isProgrammaticScrollRef.current = true;
      if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
      scrollTimeoutRef.current = setTimeout(() => {
        isProgrammaticScrollRef.current = false;
      }, 950);
      pendingScrollPadIdRef.current = selectedPad.id;
      pendingScrollInstantRef.current = false;
    }
  };

  const [expandedPurportPadIds, setExpandedPurportPadIds] = useState<Set<string>>(new Set());
  const toggleInlinePurport = (padId: string) => {
    setExpandedPurportPadIds((prev) => {
      const next = new Set(prev);
      if (next.has(padId)) next.delete(padId);
      else next.add(padId);
      return next;
    });
  };

  const [isAutoScrolling, setIsAutoScrolling] = useState<boolean>(false);
  const autoScrollRafRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isAutoScrolling) {
      if (autoScrollRafRef.current) cancelAnimationFrame(autoScrollRafRef.current);
      return;
    }

    let lastTime = performance.now();
    const speed = 0.65;

    const scrollStep = (currentTime: number) => {
      const elapsed = currentTime - lastTime;
      lastTime = currentTime;
      if (elapsed > 0 && elapsed < 100) {
        window.scrollBy({ top: speed * (elapsed / 16.6), behavior: 'auto' });
      }
      autoScrollRafRef.current = requestAnimationFrame(scrollStep);
    };

    autoScrollRafRef.current = requestAnimationFrame(scrollStep);
    return () => {
      if (autoScrollRafRef.current) cancelAnimationFrame(autoScrollRafRef.current);
    };
  }, [isAutoScrolling]);

  useEffect(() => {
    if (!isAutoScrolling) return;
    const handlePauseScroll = () => {
      setIsAutoScrolling(false);
    };
    window.addEventListener('wheel', handlePauseScroll, { passive: true });
    window.addEventListener('touchmove', handlePauseScroll, { passive: true });
    return () => {
      window.removeEventListener('wheel', handlePauseScroll);
      window.removeEventListener('touchmove', handlePauseScroll);
    };
  }, [isAutoScrolling]);

  const [hierarchyAuthors, setHierarchyAuthors] = useState<AuthorHierarchyInfo[]>(() =>
    SacredDatabase.getAllHierarchyAuthors()
  );

  useEffect(() => {
    if (granthaCategory !== 'authors' || hierarchyAuthors.length > 0) return;
    SacredDatabase.getScriptureHierarchy().then((h) => {
      if (h && h.authors) {
        setHierarchyAuthors(
          Object.values(h.authors)
            .filter((a) => (typeof a.rasVerseCount === 'number' ? a.rasVerseCount > 0 : a.verseCount > 0))
            .map((a) => ({
              ...a,
              verseCount: typeof a.rasVerseCount === 'number' ? a.rasVerseCount : a.verseCount,
            }))
            .sort((a, b) => b.verseCount - a.verseCount)
        );
      }
    });
  }, [granthaCategory, hierarchyAuthors.length]);

  const displayedGranthas = useMemo(() => {
    if (granthaCategory === 'all' || granthaCategory === 'authors') return allGranthas;
    return allGranthas.filter((g) => g.category === granthaCategory);
  }, [allGranthas, granthaCategory]);

  const [selectedRaga, setSelectedRaga] = useState<string>('all');
  const [sidebarQuery, setSidebarQuery] = useState('');

  // Scripture Category Pills Sliding Indicator
  const categoryRefs = useRef<{ [key: string]: HTMLButtonElement | null }>({});
  const [categoryPillStyle, setCategoryPillStyle] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  useEffect(() => {
    const updateCategoryPill = () => {
      const el = categoryRefs.current[granthaCategory];
      if (el) {
        setCategoryPillStyle({
          left: el.offsetLeft,
          width: el.offsetWidth,
          ready: true,
        });
      } else {
        setCategoryPillStyle((prev) => ({ ...prev, ready: false }));
      }
    };
    updateCategoryPill();
    const frame = requestAnimationFrame(updateCategoryPill);
    const timer = setTimeout(updateCategoryPill, 40);
    window.addEventListener('resize', updateCategoryPill);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      window.removeEventListener('resize', updateCategoryPill);
    };
  }, [granthaCategory]);

  // Main Grantha / Author Segmented Pill Track Sliding Indicator
  const granthaRefs = useRef<{ [key: string]: HTMLButtonElement | null }>({});
  const [granthaPillStyle, setGranthaPillStyle] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  useEffect(() => {
    const updateGranthaPill = () => {
      const activeKey = granthaCategory === 'authors' ? (selectedAuthor || 'all') : selectedGrantha;
      const el = granthaRefs.current[activeKey] || granthaRefs.current['all'];
      if (el) {
        setGranthaPillStyle({
          left: el.offsetLeft,
          width: el.offsetWidth,
          ready: true,
        });
      } else {
        setGranthaPillStyle((prev) => ({ ...prev, ready: false }));
      }
    };

    updateGranthaPill();
    const frame = requestAnimationFrame(updateGranthaPill);
    const timer = setTimeout(updateGranthaPill, 40);
    window.addEventListener('resize', updateGranthaPill);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      window.removeEventListener('resize', updateGranthaPill);
    };
  }, [selectedGrantha, displayedGranthas, granthaCategory, selectedAuthor]);

  useEffect(() => {
    const activeKey = granthaCategory === 'authors' ? (selectedAuthor || 'all') : selectedGrantha;
    const el = granthaRefs.current[activeKey];
    const parent = el?.parentElement;
    if (el && parent && parent.scrollWidth > parent.clientWidth) {
      const targetLeft = el.offsetLeft - parent.clientWidth / 2 + el.clientWidth / 2;
      parent.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
    }
  }, [selectedGrantha, selectedAuthor, granthaCategory]);

  // Base pool before search/raga filter so raga counts & availability always match filteredPads 1:1
  const ragaBasePool = useMemo(() => {
    if (selectedAuthor) {
      return SacredDatabase.getPadasByAuthor(selectedAuthor).filter((p) => !SacredDatabase.isEpicGrantha(p.collectionId));
    }
    if (selectedGrantha !== 'all') {
      if (SacredDatabase.isEpicGrantha(selectedGrantha)) {
        return allPadas.filter((p) => !SacredDatabase.isEpicGrantha(p.collectionId));
      }
      const list = selectedChapter !== 'all'
        ? SacredDatabase.getPadasByChapter(selectedGrantha, selectedChapter)
        : SacredDatabase.getPadasByGrantha(selectedGrantha);
      return list.filter((p) => !SacredDatabase.isEpicGrantha(p.collectionId));
    }
    if (granthaCategory !== 'all' && granthaCategory !== 'authors') {
      return SacredDatabase.getPadasByCategory(granthaCategory).filter((p) => !SacredDatabase.isEpicGrantha(p.collectionId));
    }
    return allPadas.filter((p) => !SacredDatabase.isEpicGrantha(p.collectionId));
  }, [allPadas, selectedAuthor, selectedGrantha, selectedChapter, granthaCategory]);

  // Dynamically compute available classical ragas + exact counts from active ragaBasePool
  const { availableRagas, ragaCountMap } = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of ragaBasePool) {
      const r = p.rag?.trim();
      if (r) counts.set(r, (counts.get(r) || 0) + 1);
    }
    const sorted = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([r]) => r);
    return { availableRagas: sorted, ragaCountMap: counts };
  }, [ragaBasePool]);

  // Retain rendered ragas during collapsing animation so items smoothly slide without disappearing abruptly
  const [renderedRagas, setRenderedRagas] = useState<string[]>(availableRagas);

  useEffect(() => {
    if (availableRagas.length > 0) {
      setRenderedRagas(availableRagas);
    }
  }, [availableRagas]);

  const hasRagas = availableRagas.length > 0;

  // Reset selected raga if current raga is no longer in the active collection
  useEffect(() => {
    if (selectedRaga !== 'all' && !availableRagas.includes(selectedRaga)) {
      setSelectedRaga('all');
    }
  }, [availableRagas, selectedRaga]);

  // Raga Sub-Filter Strip Elastic Indicator
  const ragaRefs = useRef<{ [key: string]: HTMLButtonElement | null }>({});
  const [ragaPillStyle, setRagaPillStyle] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  useEffect(() => {
    const updateRagaPill = () => {
      const el = ragaRefs.current[selectedRaga] || ragaRefs.current['all'];
      if (el) {
        setRagaPillStyle({
          left: el.offsetLeft,
          width: el.offsetWidth,
          ready: true,
        });
      } else {
        setRagaPillStyle((prev) => ({ ...prev, ready: false }));
      }
    };

    if (hasRagas) {
      updateRagaPill();
      const frame = requestAnimationFrame(updateRagaPill);
      const timer = setTimeout(updateRagaPill, 40);
      window.addEventListener('resize', updateRagaPill);
      return () => {
        cancelAnimationFrame(frame);
        clearTimeout(timer);
        window.removeEventListener('resize', updateRagaPill);
      };
    }
  }, [selectedRaga, hasRagas, renderedRagas]);

  // Automatically reset selectedChapter if it does not exist in the newly selected grantha
  useEffect(() => {
    if (selectedGrantha !== 'all' && selectedChapter !== 'all') {
      const chapters = SacredDatabase.getGranthaChapters(selectedGrantha);
      const exists = chapters.some((c) => c.id === selectedChapter);
      if (!exists) {
        setSelectedChapter('all');
      }
    }
  }, [selectedGrantha, selectedChapter]);

  // Desktop sidebar list refs for scrolling selected pad into view
  const sidebarItemRefs = useRef<{ [key: string]: HTMLElement | null }>({});

  // Mobile Horizontal Carousel Elastic Sliding Indicator
  const mobilePadRefs = useRef<{ [key: string]: HTMLElement | null }>({});
  const [mobilePillStyle, setMobilePillStyle] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  // Reading Mode Toggle Elastic Sliding Indicator
  const modeRefs = useRef<{ [key: string]: HTMLButtonElement | null }>({});
  const [modePillStyle, setModePillStyle] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  useEffect(() => {
    const updateModePill = () => {
      const el = modeRefs.current[readingMode];
      if (el) {
        setModePillStyle({
          left: el.offsetLeft,
          width: el.offsetWidth,
          ready: true,
        });
      } else {
        setModePillStyle((prev) => ({ ...prev, ready: false }));
      }
    };
    updateModePill();
    const frame = requestAnimationFrame(updateModePill);
    const timer = setTimeout(updateModePill, 40);
    window.addEventListener('resize', updateModePill);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      window.removeEventListener('resize', updateModePill);
    };
  }, [readingMode]);

  const initialReader = getReaderStateSync();
  const initialPad =
    continuousHandoff?.pad ||
    (initialPadId && SacredDatabase.getPadById(initialPadId)) ||
    initialResolvedTargetPad ||
    (initialReader.lastPadId && SacredDatabase.getPadById(initialReader.lastPadId)) ||
    allPadas[0] ||
    SacredDatabase.getFallbackPad();

  const [selectedPad, setSelectedPad] = useState<SacredPad>(initialPad);
  const activeMobileVerseKey = activeScrollerVerseId || selectedPad.id;
  const activeScrollerVerseIdRef = useRef<string>(activeScrollerVerseId);
  activeScrollerVerseIdRef.current = activeScrollerVerseId;
  const selectedPadRef = useRef<SacredPad>(selectedPad);
  selectedPadRef.current = selectedPad;
  const filteredPadsRef = useRef<SacredPad[]>([]);
  const handleSelectPadRef = useRef<(pad: SacredPad, options?: { scroll?: boolean }) => void>(() => {});
  const handleScrubberSelectPad = useCallback((pad: SacredPad) => {
    handleSelectPadRef.current(pad);
  }, []);
  const handleScrubberLoadMore = useCallback(() => {
    setStreamLimit((prev) => Math.min(filteredPadsRef.current.length, prev + 24));
  }, []);

  const lastExplicitGranthaIdRef = useRef<string | undefined>(selectedGranthaId);
  const initialAppliedRef = useRef(false);
  const lastExplicitPadIdRef = useRef<string | undefined>(selectedPadId || initialPadId);
  const lastHandoffNonceRef = useRef<number | null>(null);
  const userInteractedPadRef = useRef<boolean>(false);
  const onExternalSelectPadRef = useRef(onExternalSelectPad);
  onExternalSelectPadRef.current = onExternalSelectPad;
  const onSelectAuthorPropRef = useRef(onSelectAuthorProp);
  onSelectAuthorPropRef.current = onSelectAuthorProp;
  const selectedPadIdRef = useRef<string | undefined>(selectedPadId);
  selectedPadIdRef.current = selectedPadId;
  const initialPadIdRef = useRef<string | undefined>(initialPadId);
  initialPadIdRef.current = initialPadId;
  const continuousHandoffRef = useRef(continuousHandoff);
  continuousHandoffRef.current = continuousHandoff;
  const lastFetchedAuthorKeyRef = useRef<string | null>(null);
  const authorFetchSeqRef = useRef(0);
  const granthaFetchSeqRef = useRef(0);
  const lastSectionSwitchMsRef = useRef(0);
  const manualGranthaHandledSeqRef = useRef<string | null>(null);

  useEffect(() => {
    let isCancelled = false;
    if (selectedGranthaId && selectedGranthaId !== lastExplicitGranthaIdRef.current) {
      lastExplicitGranthaIdRef.current = selectedGranthaId;

      // Preserve saint-filtered reader state on /sant/:slug landing when selectedGranthaId is 'all'
      if (selectedGranthaId === 'all' && (selectedAuthorProp || entityLanding === 'saint')) {
        return;
      }

      // Strict boundary guard: Never allow Sanatan Epics to contaminate the Rasik Padavali Sanctuary
      if (SacredDatabase.isEpicGrantha(selectedGranthaId)) {
        setSelectedGrantha('all');
        setSelectedChapter('all');
        setSelectedRaga('all');
        setGranthaCategory('all');
        return;
      }

      // Default Rasik Padavali landing starts directly on first verse without restricting all-chapter view
      if (selectedGranthaId && selectedGranthaId !== 'all') {
        lastExplicitGranthaIdRef.current = selectedGranthaId;
      }
      const curSel = selectedPadRef.current;
      const curSelBelongsToTarget = Boolean(
        curSel && curSel.collectionId === selectedGranthaId &&
        (curSel.id === selectedPadIdRef.current || curSel.slug === selectedPadIdRef.current)
      );
      const handoff = continuousHandoffRef.current;
      const hasFreshHandoff = Boolean(handoff && handoff.nonce !== lastHandoffNonceRef.current);
      const targetId = hasFreshHandoff
        ? (handoff!.pad.slug || handoff!.pad.id)
        : curSelBelongsToTarget
          ? (curSel.slug || curSel.id)
          : (!initialAppliedRef.current ? initialPadIdRef.current : undefined);
      const targetPadObj =
        hasFreshHandoff && handoff?.pad?.collectionId === selectedGranthaId
          ? handoff.pad
          : curSelBelongsToTarget
            ? curSel
            : targetId
              ? SacredDatabase.getPadById(targetId)
              : undefined;
      const preservesTargetChapter = Boolean(
        targetPadObj &&
        targetPadObj.collectionId === selectedGranthaId &&
        targetPadObj.chapterId &&
        SacredDatabase.getGranthaChapters(selectedGranthaId).length > 1
      );

      setSelectedGrantha(selectedGranthaId);
      setSelectedChapter(preservesTargetChapter && targetPadObj?.chapterId ? targetPadObj.chapterId : 'all');
      setSelectedRaga('all');
      setSelectedAuthor(null);
      lastFetchedAuthorKeyRef.current = null;
      onSelectAuthorPropRef.current?.(null);
      if (targetId) {
        handoffStabilizeIdRef.current = targetId;
        handoffTimestampRef.current = Date.now();
        lastStabilizedCountRef.current = 0;
      } else {
        setStreamStart(0);
        setStreamLimit(20);
      }
      const g = SacredDatabase.getGranthaById(selectedGranthaId);
      if (g?.category) {
        setGranthaCategory(g.category as GranthaCategory);
      } else if (selectedGranthaId === 'all') {
        setGranthaCategory('all');
      }

      if (selectedGranthaId !== 'all') {
        const existing = SacredDatabase.getPadasByGrantha(selectedGranthaId);
        const expectedCount = SacredDatabase.getGranthaById(selectedGranthaId)?.count || 0;
        if (!existing || existing.length === 0 || (expectedCount > 0 && existing.length < expectedCount) || Boolean(existing[0]?.isStub)) {
          setLoadingGranthaId(selectedGranthaId);
        }
        SacredDatabase.fetchGranthaPadas(selectedGranthaId, targetPadObj?.slug || targetPadObj?.id || targetId)
          .then((loaded) => {
            if (isCancelled) return;
            setAllPadas([...SacredDatabase.getAllPadas()]);
            if (loaded && loaded.length > 0) {
              const curHandoff = continuousHandoffRef.current;
              const freshHandoffActive = Boolean(
                curHandoff && curHandoff.pad?.collectionId === selectedGranthaId && curHandoff.nonce !== lastHandoffNonceRef.current
              );
              const activeTargetId = freshHandoffActive
                ? (curHandoff!.pad.slug || curHandoff!.pad.id)
                : (handoffStabilizeIdRef.current ||
                   (curHandoff && curHandoff.pad?.collectionId === selectedGranthaId
                     ? (curHandoff.pad.slug || curHandoff.pad.id)
                     : undefined) ||
                   (selectedPadRef.current?.collectionId === selectedGranthaId
                     ? (selectedPadRef.current.slug || selectedPadRef.current.id)
                     : undefined) ||
                   (!initialAppliedRef.current ? (initialPadIdRef.current || selectedPadIdRef.current) : undefined));
              const activeTargetLower = activeTargetId ? activeTargetId.replace(/\.+$/, '').toLowerCase() : '';
              const targetPad = activeTargetId
                ? loaded.find(
                    (p) =>
                      p.id === activeTargetId ||
                      p.slug === activeTargetId ||
                      p.id.replace(/\.+$/, '').toLowerCase() === activeTargetLower ||
                      (p.slug && p.slug.replace(/\.+$/, '').toLowerCase() === activeTargetLower)
                  )
                : null;
              const chosenPad = targetPad || loaded[0];
              lastExplicitPadIdRef.current = chosenPad.id;
              setSelectedPad(chosenPad);
              setActiveScrollerVerseId(chosenPad.id);
              if (targetPad) {
                const chapters = SacredDatabase.getGranthaChapters(selectedGranthaId);
                const useChapter =
                  chapters.length > 1 &&
                  targetPad.chapterId &&
                  chapters.some((c) => c.id === targetPad.chapterId || c.name === targetPad.chapterId);
                if (useChapter && targetPad.chapterId) {
                  setSelectedChapter(targetPad.chapterId);
                }
                const scoped = useChapter && targetPad.chapterId
                  ? SacredDatabase.getPadasByChapter(selectedGranthaId, targetPad.chapterId)
                  : loaded;
                const idx = scoped.findIndex((p) => p.id === targetPad.id);
                if (idx >= 0) {
                  const win = getWindowForIdx(idx, scoped.length);
                  setStreamStart(win.start);
                  setStreamLimit(win.end);
                }
                pendingScrollPadIdRef.current = targetPad.id;
                pendingScrollInstantRef.current = true;
              } else {
                setStreamStart(0);
                setStreamLimit(Math.min(loaded.length, 20));
              }
              onExternalSelectPadRef.current?.(chosenPad);
            }
          })
          .finally(() => {
            if (!isCancelled) setLoadingGranthaId(null);
          });
      }
    }
    return () => {
      isCancelled = true;
    };
  }, [selectedGranthaId, selectedAuthorProp, entityLanding]);

  useEffect(() => {
    if (selectedAuthorProp === undefined) return;
    if (!selectedAuthorProp) {
      lastFetchedAuthorKeyRef.current = null;
      setSelectedAuthor(null);
      setLoadingAuthor(false);
      return;
    }

    const decodedAuthor = safeDecodeDeep(selectedAuthorProp).trim();
    const matchedSaint = SacredDatabase.getSaintBySlugOrName(decodedAuthor);
    const resolvedAuthor = matchedSaint ? matchedSaint.name : decodedAuthor;
    const authorKey = compactSaintKey(resolvedAuthor) || resolvedAuthor.toLowerCase();

    setSelectedAuthor(resolvedAuthor);
    setSelectedGrantha('all');
    setGranthaCategory('authors');
    setSelectedChapter('all');
    setSelectedRaga('all');

    const alreadyInMemory = SacredDatabase.getPadasByAuthor(resolvedAuthor).filter(
      (p) => !SacredDatabase.isEpicGrantha(p.collectionId)
    );
    if (alreadyInMemory.length >= 10 && lastFetchedAuthorKeyRef.current === authorKey) {
      setLoadingAuthor(false);
      return;
    }

    lastFetchedAuthorKeyRef.current = authorKey;
    const seq = ++authorFetchSeqRef.current;
    if (alreadyInMemory.length === 0) {
      setLoadingAuthor(true);
    }

    SacredDatabase.ensureAuthorPadasLoaded(resolvedAuthor)
      .then((loaded) => {
        if (authorFetchSeqRef.current !== seq) return;
        const freshList = SacredDatabase.getAllPadas();
        setAllPadas([...freshList]);
        if (loaded && loaded.length > 0) {
          setSelectedPad(loaded[0]);
          setActiveScrollerVerseId(loaded[0].id);
          onExternalSelectPadRef.current?.(loaded[0]);
        }
      })
      .finally(() => {
        if (authorFetchSeqRef.current === seq) {
          setLoadingAuthor(false);
        }
      });
  }, [selectedAuthorProp]);

  // On-Demand Single Pada Fetcher (Only fetches 0.65 KB for active verse)
  useEffect(() => {
    const targetId = selectedPadId || initialPadId;
    if (targetId) {
      SacredDatabase.fetchPadBySlug(targetId);
    }
  }, [selectedPadId, initialPadId]);

  useEffect(() => {
    if (!continuousHandoff || continuousHandoff.nonce === lastHandoffNonceRef.current) return;
    lastHandoffNonceRef.current = continuousHandoff.nonce;
    const p = SacredDatabase.getPadById(continuousHandoff.pad.slug || continuousHandoff.pad.id) || continuousHandoff.pad;
    if (!p || SacredDatabase.isEpicGrantha(p.collectionId)) return;

    isProgrammaticScrollRef.current = true;
    if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
    scrollTimeoutRef.current = setTimeout(() => {
      isProgrammaticScrollRef.current = false;
    }, 1100);

    setReadingMode('continuous');
    setSelectedAuthor(null);
    setSelectedRaga('all');
    setSearchQuery('');
    setSidebarQuery('');

    const colId = p.collectionId || 'all';
    setSelectedGrantha(colId);
    const g = SacredDatabase.getGranthaById(colId);
    if (g?.category) setGranthaCategory(g.category as GranthaCategory);

    const chapters = colId !== 'all' ? SacredDatabase.getGranthaChapters(colId) : [];
    const useChapter = Boolean(
      chapters.length > 1 &&
      p.chapterId &&
      chapters.some((c) => c.id === p.chapterId || c.name === p.chapterId)
    );
    const nextChapter = useChapter && p.chapterId ? p.chapterId : 'all';
    setSelectedChapter(nextChapter);

    const scopedList = useChapter && p.chapterId
      ? SacredDatabase.getPadasByChapter(colId, p.chapterId)
      : colId !== 'all'
        ? SacredDatabase.getPadasByGrantha(colId)
        : allPadas;
    const targetIdx = scopedList.findIndex((item) => item.id === p.id || (p.slug && item.slug === p.slug));
    if (targetIdx >= 0) {
      const win = getWindowForIdx(targetIdx, scopedList.length);
      setStreamStart(win.start);
      setStreamLimit(win.end);
    } else {
      setStreamStart(0);
      setStreamLimit(24);
    }

    setSelectedPad(p);
    setActiveScrollerVerseId(p.id);
    pendingScrollPadIdRef.current = p.id;
    pendingScrollInstantRef.current = true;
    handoffStabilizeIdRef.current = p.slug || p.id;
    handoffTimestampRef.current = Date.now();
    lastStabilizedCountRef.current = 0;
    initialAppliedRef.current = true;
    lastExplicitPadIdRef.current = p.id;
  }, [continuousHandoff?.nonce]);

  useEffect(() => {
    if ((selectedAuthorProp || entityLanding === 'saint') && !initialPadId) {
      initialAppliedRef.current = true;
      return;
    }
    const targetId = selectedPadId || initialPadId;
    if (!targetId) {
      initialAppliedRef.current = true;
      return;
    }

    const hasExplicitDeepLinkPad = Boolean(
      initialPadId ||
      (typeof window !== 'undefined' &&
        (window.location.pathname.startsWith('/pad/') ||
         new URLSearchParams(window.location.search).has('pad')))
    );
    const isSameCurrentPad = Boolean(
      selectedPad &&
      selectedPadId &&
      (selectedPad.id === selectedPadId || (selectedPad.slug && selectedPad.slug === selectedPadId))
    );
    const isInitialMount = !initialAppliedRef.current;
    const isExternalChange = Boolean(
      selectedPadId &&
      selectedPadId !== lastExplicitPadIdRef.current &&
      !isSameCurrentPad
    );

    if (isSameCurrentPad && selectedPadId) {
      lastExplicitPadIdRef.current = selectedPadId;
    }

    if (isInitialMount) {
      initialAppliedRef.current = true;
      if (!hasExplicitDeepLinkPad) {
        if (selectedPadId) lastExplicitPadIdRef.current = selectedPadId;
        return;
      }
    }

    if ((isInitialMount && hasExplicitDeepLinkPad) || isExternalChange) {
      const recentManualSwitch = Date.now() - lastSectionSwitchMsRef.current < 1600;
      if (isExternalChange && recentManualSwitch) {
        return;
      }
      const p = SacredDatabase.getPadById(targetId);
      if (p) {
        initialAppliedRef.current = true;
        lastExplicitPadIdRef.current = selectedPadId;

        const alreadyActive = selectedPad?.id === p.id;
        if (!alreadyActive) {
          setSelectedPad(p);
          setActiveScrollerVerseId(p.id);
        }
        // Only jump category/grantha when explicitly opening an initial deep link or switching external track outside 'all' / 'authors'
        const preserveBroadView = !isInitialMount && (selectedGrantha === 'all' || granthaCategory === 'authors');
        if (!preserveBroadView && p.collectionId && p.collectionId !== selectedGrantha) {
          setSelectedGrantha(p.collectionId);
          const g = SacredDatabase.getGranthaById(p.collectionId);
          if (g?.category) {
            setGranthaCategory(g.category as GranthaCategory);
          }
        }
        if (p.collectionId) {
          const chapters = SacredDatabase.getGranthaChapters(p.collectionId);
          const useChapter =
            chapters.length > 1 &&
            p.chapterId &&
            chapters.some((c) => c.id === p.chapterId || c.name === p.chapterId);
          if (useChapter && p.chapterId) {
            setSelectedChapter(p.chapterId);
          } else if (p.collectionId !== selectedGrantha) {
            setSelectedChapter('all');
          }
          const scopedList = useChapter && p.chapterId
            ? SacredDatabase.getPadasByChapter(p.collectionId, p.chapterId)
            : SacredDatabase.getPadasByGrantha(p.collectionId);
          const targetIdx = scopedList.findIndex((item) => item.id === p.id);
          if (targetIdx >= 0) {
            const win = getWindowForIdx(targetIdx, scopedList.length);
            setStreamStart(win.start);
            setStreamLimit(win.end);
          }
        }
        // Only auto-scroll if deep-linked via an explicit URL pad slug or externally changed to another pad
        const shouldScroll =
          (isInitialMount && Boolean(initialPadId)) ||
          (isExternalChange && !alreadyActive);
        if (shouldScroll) {
          pendingScrollPadIdRef.current = p.id;
          pendingScrollInstantRef.current = isInitialMount;
        }
      }
    }
  }, [selectedPadId, initialPadId, allPadas, selectedPad?.id]);

  useEffect(() => {
    if (selectedSearchQuery !== undefined) {
      setSearchQuery(selectedSearchQuery);
    }
  }, [selectedSearchQuery]);
  // Real-time Dynamic Verse SEO, Meta tags, and Schema.org synchronization
  useEffect(() => {
    if (!isActiveTab) return;

    const isExplicitPadRequested = typeof window !== 'undefined' && (
      window.location.pathname.startsWith('/pad/') ||
      new URLSearchParams(window.location.search).has('pad') ||
      userInteractedPadRef.current
    );

    if (isExplicitPadRequested && selectedPad) {
      const firstLine = selectedPad.verses?.[0]?.linesDevanagari?.[0] ? sanitizeSacredText(selectedPad.verses[0].linesDevanagari[0]) : '';
      const romanHook =
        selectedPad.verses?.[0]?.linesTransliteration?.[0] ||
        (selectedPad.slug || selectedPad.id || '').replace(/-/g, ' ');
      const titleClean = selectedPad.titleDevanagari.split(' - ')[0].trim();
      const granthaMeta = selectedPad.collectionId ? SacredDatabase.getGranthaById(selectedPad.collectionId) : null;
      const granthaLabel = granthaMeta ? granthaMeta.name : (selectedPad.collectionId || 'रसिक वाणी');

      seo.updateSEO({
        tab: 'padavali',
        pad: selectedPad,
        title: formatPadSeoTitle(titleClean, selectedPad.author || 'रसिक संत', granthaLabel),
        description: formatPadSeoDescription({
          firstLine,
          titleClean,
          romanTitle: romanHook,
          author: selectedPad.author || 'रसिक संत',
          granthaLabel,
          ragaName: selectedPad.rag,
        }),
        keywords: buildPadSeoKeywords({
          padTitle: titleClean,
          romanTitle: romanHook,
          author: selectedPad.author || 'रसिक संत',
          granthaLabel,
          ragaName: selectedPad.rag,
        }),
        canonicalUrl: `https://bhav.vrindopnishad.in/pad/${encodeURIComponent(selectedPad.slug || selectedPad.id)}`,
      });
    } else if (selectedGrantha && selectedGrantha !== 'all') {
      const g = SacredDatabase.getGranthaById(selectedGrantha);
      if (g) {
        const authorText = g.author ? ` (${g.author})` : '';
        seo.updateSEO({
          tab: 'padavali',
          title: `${g.name}${authorText} • मूल पाठ व पद संग्रह | वृन्दोपनिषद्`,
          description: `${g.description || g.name} के समस्त पावन पदों व श्लोकों का प्रामाणिक संग्रह। रचयिता: ${g.author || 'रसिक संत'}। वृन्दोपनिषद् 2.0`,
          canonicalUrl: `https://bhav.vrindopnishad.in/grantha/${encodeURIComponent(g.id)}`,
        });
      }
    }
  }, [isActiveTab, selectedPad, selectedGrantha]);

  const { script: indicScript, tamilSuperscripts } = useIndicScript();
  const [showTransliteration, setShowTransliteration] = useState(
    initialReader.showTransliteration ?? true
  );
  const [bookmarkRecords, setBookmarkRecords] = useState<SacredBookmarkRecord[]>(() => getBookmarksSync());
  const [bookmarkedPadIds, setBookmarkedPadIds] = useState<string[]>(() =>
    getBookmarksSync().map((r) => r.id)
  );
  const [busyBookmarkPadId, setBusyBookmarkPadId] = useState<string | null>(null);
  const [isCommentaryOpen, setIsCommentaryOpen] = useState(false);
  const [isCommentaryClosing, setIsCommentaryClosing] = useState(false);
  const [activeStanzaIndex, setActiveStanzaIndex] = useState(0);
  const [isFocusReadingMode, setIsFocusReadingMode] = useState<boolean>(false);
  const [isWordStudyOpen, setIsWordStudyOpen] = useState<boolean>(false);
  const [hasLoadedWordStudy, setHasLoadedWordStudy] = useState<boolean>(false);
  const wordStudyAnchorRef = useRef<HTMLDivElement>(null);

  const handleToggleWordStudy = () => {
    setIsWordStudyOpen((prev) => {
      const next = !prev;
      if (next) {
        setHasLoadedWordStudy(true);
        setIsSettingsOpen(false);
        setIsDesktopFloatingSettings(false);
        if (typeof window !== 'undefined' && window.innerWidth >= 768 && readingMode === 'continuous') {
          const rect = wordStudyAnchorRef.current?.getBoundingClientRect();
          // Never force-scroll user back up when reading deep down: float inline at viewport top instead
          setIsDesktopFloatingWordStudy(!rect || rect.top < 76);
        } else {
          setIsDesktopFloatingWordStudy(false);
        }
      } else {
        setIsDesktopFloatingWordStudy(false);
      }
      return next;
    });
  };
  const [visibleCount, setVisibleCount] = useState(30);

  // Reader Customizer States with Persistent LocalStorage
  const [readerTheme, setReaderTheme] = useState<ReaderTheme>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('vrind_reader_theme') as ReaderTheme;
      if (['ivory', 'mint', 'chandan'].includes(saved)) return saved;
    }
    return 'ivory';
  });
  const [fontSize, setFontSize] = useState<ReaderFontSize>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('vrind_reader_fontSize') as ReaderFontSize;
      if (['sm', 'md', 'lg', 'xl'].includes(saved)) return saved;
    }
    return 'md';
  });
  const [fontFamily, setFontFamily] = useState<ReaderFontFamily>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('vrind_reader_fontFamily') as ReaderFontFamily;
      if (['laila', 'rozha', 'native', 'serif', 'devanagari'].includes(saved)) {
        if (saved === 'serif') return 'laila';
        if (saved === 'devanagari') return 'native';
        return saved;
      }
    }
    return 'laila';
  });
  const [playbackPace, setPlaybackPace] = useState<'0.8x' | '1.0x' | '1.2x'>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('vrind_reader_playbackPace') as '0.8x' | '1.0x' | '1.2x';
      if (['0.8x', '1.0x', '1.2x'].includes(saved)) return saved;
    }
    return '1.0x';
  });
  const [textAlign, setTextAlign] = useState<ReaderTextAlign>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('vrind_reader_textAlign') as ReaderTextAlign;
      if (['left', 'center', 'justify'].includes(saved)) return saved;
    }
    return 'center';
  });

  const handleSetReaderTheme = (t: ReaderTheme) => {
    setReaderTheme(t);
    if (typeof window !== 'undefined') {
      localStorage.setItem('vrind_reader_theme', t);
    }
  };

  const handleSetFontSize = (s: ReaderFontSize) => {
    setFontSize(s);
    if (typeof window !== 'undefined') {
      localStorage.setItem('vrind_reader_fontSize', s);
    }
  };

  const handleSetFontFamily = (f: ReaderFontFamily) => {
    setFontFamily(f);
    if (typeof window !== 'undefined') {
      localStorage.setItem('vrind_reader_fontFamily', f);
    }
  };

  const handleSetPlaybackPace = (p: '0.8x' | '1.0x' | '1.2x') => {
    setPlaybackPace(p);
    setAudioPlaybackRate(playbackPaceToRate(p));
    if (typeof window !== 'undefined') {
      localStorage.setItem('vrind_reader_playbackPace', p);
    }
  };

  const handleSetTextAlign = (a: ReaderTextAlign) => {
    setTextAlign(a);
    if (typeof window !== 'undefined') {
      localStorage.setItem('vrind_reader_textAlign', a);
    }
  };

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isDesktopFloatingSettings, setIsDesktopFloatingSettings] = useState(false);
  const [isDesktopFloatingWordStudy, setIsDesktopFloatingWordStudy] = useState(false);
  const activePopoverMode: 'settings' | 'wordstudy' | null = isSettingsOpen
    ? 'settings'
    : isWordStudyOpen
    ? 'wordstudy'
    : null;
  const [mountedPopover, setMountedPopover] = useState<'settings' | 'wordstudy' | null>(null);
  const [popoverShown, setPopoverShown] = useState(false);

  useEffect(() => {
    if (activePopoverMode) {
      setMountedPopover(activePopoverMode);
      const raf1 = requestAnimationFrame(() => {
        requestAnimationFrame(() => setPopoverShown(true));
      });
      return () => cancelAnimationFrame(raf1);
    } else {
      setPopoverShown(false);
      const t = setTimeout(() => setMountedPopover(null), 220);
      return () => clearTimeout(t);
    }
  }, [activePopoverMode]);
  const settingsTrayRef = useRef<HTMLDivElement>(null);
  const mobileFloatingPanelRef = useRef<HTMLDivElement>(null);
  const desktopFloatingPanelRef = useRef<HTMLDivElement>(null);
  const settingsToggleTopRef = useRef<HTMLButtonElement>(null);
  const settingsToggleBottomRef = useRef<HTMLButtonElement>(null);
  const [drawerHeight, setDrawerHeight] = useState<number>(0);

  // Expert Measured Height Animation (Desktop Inline Tray)
  useEffect(() => {
    const el = settingsTrayRef.current;
    if (!el) return;

    if (isSettingsOpen && !isDesktopFloatingSettings) {
      setDrawerHeight(el.scrollHeight);

      const ro = new ResizeObserver(() => {
        if (settingsTrayRef.current) {
          setDrawerHeight(settingsTrayRef.current.scrollHeight);
        }
      });
      ro.observe(el);
      return () => ro.disconnect();
    } else {
      setDrawerHeight(0);
    }
  }, [isSettingsOpen, isDesktopFloatingSettings]);

  const handleToggleSettings = () => {
    setIsSettingsOpen((prev) => {
      const next = !prev;
      if (next) {
        setIsWordStudyOpen(false);
        setIsDesktopFloatingWordStudy(false);
        if (typeof window !== 'undefined' && window.innerWidth >= 768) {
          const rect = settingsTrayRef.current?.getBoundingClientRect();
          setIsDesktopFloatingSettings(!rect || rect.top < 40);
        } else {
          setIsDesktopFloatingSettings(false);
        }
      } else {
        setIsDesktopFloatingSettings(false);
      }
      return next;
    });
  };

  // Platform-wide consistent dismissal: close active settings / floating study drawer on outside tap or Escape
  useEffect(() => {
    if (!isSettingsOpen && !isDesktopFloatingWordStudy && !(isWordStudyOpen && typeof window !== 'undefined' && window.innerWidth < 768)) {
      return;
    }

    const handleOutsideClick = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      const elTarget = target instanceof Element ? target : null;
      if (elTarget?.closest('[data-reader-toggle="appearance"], [data-reader-toggle="wordstudy"]')) {
        return;
      }
      if (
        (!settingsTrayRef.current || !settingsTrayRef.current.contains(target)) &&
        (!mobileFloatingPanelRef.current || !mobileFloatingPanelRef.current.contains(target)) &&
        (!desktopFloatingPanelRef.current || !desktopFloatingPanelRef.current.contains(target)) &&
        (!settingsToggleTopRef.current || !settingsToggleTopRef.current.contains(target)) &&
        (!settingsToggleBottomRef.current || !settingsToggleBottomRef.current.contains(target))
      ) {
        setIsSettingsOpen(false);
        setIsDesktopFloatingSettings(false);
        if (isDesktopFloatingWordStudy || (typeof window !== 'undefined' && window.innerWidth < 768)) {
          setIsWordStudyOpen(false);
          setIsDesktopFloatingWordStudy(false);
        }
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsSettingsOpen(false);
        setIsDesktopFloatingSettings(false);
        setIsWordStudyOpen(false);
        setIsDesktopFloatingWordStudy(false);
      }
    };

    document.addEventListener('pointerdown', handleOutsideClick);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('pointerdown', handleOutsideClick);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSettingsOpen, isDesktopFloatingWordStudy, isWordStudyOpen]);

  const [isGlossaryOpen, setIsGlossaryOpen] = useState(false);
  const [isGlossaryClosing, setIsGlossaryClosing] = useState(false);
  const glossaryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [copiedStanzaIdx, setCopiedStanzaIdx] = useState<number | null>(null);

  // Devotional Summary States
  const [isSummaryOpen, setIsSummaryOpen] = useState(false);
  const [isSummaryLoading, setIsSummaryLoading] = useState(false);
  const [summaryText, setSummaryText] = useState<string>('');
  const summaryTrayRef = useRef<HTMLDivElement>(null);
  const [summaryHeight, setSummaryHeight] = useState<number>(0);

  useEffect(() => {
    const el = summaryTrayRef.current;
    if (!el) return;

    if (isSummaryOpen) {
      setSummaryHeight(el.scrollHeight);
      const ro = new ResizeObserver(() => {
        if (summaryTrayRef.current) {
          setSummaryHeight(summaryTrayRef.current.scrollHeight);
        }
      });
      ro.observe(el);
      return () => ro.disconnect();
    } else {
      setSummaryHeight(0);
    }
  }, [isSummaryOpen, summaryText, isSummaryLoading]);

  const commentaryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleCloseCommentary = () => {
    if (isCommentaryClosing) return;
    setIsCommentaryClosing(true);
    if (commentaryTimerRef.current) clearTimeout(commentaryTimerRef.current);
    commentaryTimerRef.current = setTimeout(() => {
      setIsCommentaryOpen(false);
      setIsCommentaryClosing(false);
      commentaryTimerRef.current = null;
    }, 280);
  };

  const handleCloseGlossary = () => {
    if (isGlossaryClosing) return;
    setIsGlossaryClosing(true);
    if (glossaryTimerRef.current) clearTimeout(glossaryTimerRef.current);
    glossaryTimerRef.current = setTimeout(() => {
      setIsGlossaryOpen(false);
      setIsGlossaryClosing(false);
      glossaryTimerRef.current = null;
    }, 280);
  };

  useEffect(() => {
    return () => {
      if (commentaryTimerRef.current) clearTimeout(commentaryTimerRef.current);
      if (glossaryTimerRef.current) clearTimeout(glossaryTimerRef.current);
    };
  }, []);

  // Lock body scroll and handle Escape key when either mobile commentary drawer or lexicon sheet modal is active
  useEffect(() => {
    if (isGlossaryOpen || isCommentaryOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';

      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          if (isCommentaryOpen) handleCloseCommentary();
          if (isGlossaryOpen) handleCloseGlossary();
        }
      };
      window.addEventListener('keydown', handleKeyDown);

      return () => {
        document.body.style.overflow = originalOverflow;
        window.removeEventListener('keydown', handleKeyDown);
      };
    }
  }, [isGlossaryOpen, isCommentaryOpen]);


  // Defensive parsing for clean title, accurate author attribution, and grantha pill
  const { cleanTitle, authorName, granthaRef } = useMemo(() => {
    if (!selectedPad) {
      return { cleanTitle: '', authorName: '', granthaRef: '' };
    }
    let clean = sanitizeSacredText(selectedPad.titleDevanagari || '');
    let author = sanitizeSacredText(selectedPad.author || '');
    let grantha = sanitizeSacredText((selectedPad as { grantha?: string }).grantha || '');

    if (clean.includes(' - ')) {
      const parts = clean.split(' - ');
      clean = parts[0].trim();
      const meta = parts.slice(1).join(' - ').trim();
      if (meta.includes(',')) {
        const sub = meta.split(',');
        if (!author || author.includes('परंपरा') || author.includes('ब्रज रसिक')) {
          author = sub[0].trim();
        }
        if (!grantha) {
          grantha = sub.slice(1).join(',').trim();
        }
      } else if (meta.startsWith('श्री') || meta.startsWith('जगद्गुरु') || /शरण|दास|देव|वल्लभ|हरिदास|हित|सूरदास|मीरा/.test(meta)) {
        if (!author || author.includes('परंपरा') || author.includes('ब्रज रसिक')) {
          author = meta.trim();
        }
      } else if (!grantha) {
        grantha = meta.trim();
      }
    }
    return { cleanTitle: clean, authorName: author, granthaRef: grantha };
  }, [selectedPad]);

  const granthaDisplayName = useMemo(() => {
    if (!selectedPad) return 'पावन वाणी संग्रह';
    const g = allGranthas.find((item) => item.id === selectedPad.collectionId);
    const mainName = g
      ? `${g.name} (${g.author})`
      : selectedPad.collectionId === 'stotras'
        ? 'स्तोत्रमाला संग्रह'
        : 'पावन वाणी संग्रह';

    if (granthaRef && !mainName.toLowerCase().includes(granthaRef.toLowerCase())) {
      return `${mainName} • ${granthaRef}`.toUpperCase();
    }
    return mainName.toUpperCase();
  }, [allGranthas, selectedPad, granthaRef]);

  const summaryReq: DevotionalSummaryRequest = useMemo(() => {
    if (!selectedPad) {
      return {
        id: 'fallback',
        text: '',
        source: '',
        author: '',
        type: 'pad',
        fallbackText: 'श्री युगल रस का यह पावन पद अंतःकरण में असीम शांति और दिव्य प्रेम का संचार करता है।',
        collectionId: '',
        padId: '',
        stanzaNumber: 1,
      };
    }
    const canonicalId =
      selectedPad.id === 'shri-radha-kripa-kataksha-stotram' || selectedPad.id === 'radha-kripa-kataksha'
        ? 'shri-radha-kripa-kataksha-stotram-1'
        : selectedPad.id.startsWith('hit-chaurasi-01')
          ? 'hit-chaurasi-01-1'
          : selectedPad.id;

    const verseText =
      selectedPad.verses?.map((v) => v.linesDevanagari?.join(' ')).filter(Boolean).join('\n') ||
      selectedPad.titleDevanagari;

    return {
      id: canonicalId,
      text: verseText,
      source: selectedPad.collectionId || selectedPad.rag,
      author: selectedPad.author,
      type: 'pad',
      fallbackText: 'श्री युगल रस का यह पावन पद अंतःकरण में असीम शांति और दिव्य प्रेम का संचार करता है।',
      collectionId: selectedPad.collectionId,
      padId: selectedPad.id,
      stanzaNumber: 1,
    };
  }, [selectedPad]);

  useEffect(() => {
    const directPurport = selectedPad.purport?.trim() || selectedPad.hindiMeaning?.trim();
    if (directPurport) {
      setSummaryText(directPurport);
      setIsSummaryLoading(false);
      return;
    }

    // Synchronous 0ms peek check against L1 cache and localStorage buffer
    const peek = getCachedDevotionalSummarySync(summaryReq);
    if (peek) {
      setSummaryText(peek);
      setIsSummaryLoading(false);
    } else {
      setSummaryText('');
      if (isSummaryOpen || isCommentaryOpen) {
        setIsSummaryLoading(true);
        getDevotionalSummary(summaryReq)
          .then((res) => {
            setSummaryText(res.summary);
          })
          .catch(() => {
            setSummaryText(
              summaryReq.fallbackText ||
              'श्री युगल रस का यह पावन पद अंतःकरण में असीम शांति और दिव्य प्रेम का संचार करता है।'
            );
          })
          .finally(() => {
            setIsSummaryLoading(false);
          });
      }
    }
  }, [summaryReq, isSummaryOpen, isCommentaryOpen]);

  const handleToggleSummary = () => {
    const nextState = !isSummaryOpen;
    setIsSummaryOpen(nextState);

    if (nextState && !summaryText) {
      const peek = getCachedDevotionalSummarySync(summaryReq);
      if (peek) {
        setSummaryText(peek);
      } else {
        setIsSummaryLoading(true);
        getDevotionalSummary(summaryReq)
          .then((res) => {
            setSummaryText(res.summary);
          })
          .catch(() => {
            setSummaryText(
              summaryReq.fallbackText ||
              'श्री युगल रस का यह पावन पद अंतःकरण में असीम शांति और दिव्य प्रेम का संचार करता है।'
            );
          })
          .finally(() => {
            setIsSummaryLoading(false);
          });
      }
    }
  };

  const openShareStudioRef = useRef<(targetPad: SacredPad) => void>(() => {});

  const openShareStudioForPad = useCallback((targetPad: SacredPad) => {
    openShareStudioRef.current(targetPad);
  }, []);

  const handleWhatsAppShare = useCallback(() => {
    if (!selectedPad) return;
    openShareStudioForPad(selectedPad);
  }, [selectedPad, openShareStudioForPad]);

  useEffect(() => {
    let isMounted = true;
    const applyRecords = (records: SacredBookmarkRecord[]) => {
      if (!isMounted) return;
      setBookmarkRecords(records);
      setBookmarkedPadIds(records.map((r) => r.id));
    };

    getBookmarksAsync()
      .then((records) => {
        applyRecords(records);
      })
      .catch(() => {
        getCachedBookmarks().then((bookmarks) => {
          if (isMounted && bookmarks) setBookmarkedPadIds(bookmarks);
        });
      });

    const unsubLib = subscribeSanctuaryLibrary(() => {
      applyRecords(getBookmarksSync());
    });

    const cleanupSync = initMultiTabSync((event) => {
      if (!isMounted) return;
      if (event.type === 'BOOKMARKS_UPDATED' && Array.isArray(event.payload)) {
        setBookmarkedPadIds(event.payload as string[]);
        applyRecords(getBookmarksSync());
      } else if (event.type === 'READER_STATE_UPDATED' && event.payload) {
        const payload = event.payload as {
          lastPadId?: string;
          showTransliteration?: boolean;
          bookmarkedPadIds?: string[];
          selectedTradition?: string;
        };
        if (payload.bookmarkedPadIds) {
          setBookmarkedPadIds(payload.bookmarkedPadIds);
        }
        if (typeof payload.showTransliteration === 'boolean') {
          setShowTransliteration(payload.showTransliteration);
        }
      }
    });

    return () => {
      isMounted = false;
      unsubLib();
      cleanupSync();
    };
  }, []);

  const isPadIdBookmarked = useCallback(
    (pad: SacredPad | null | undefined) => {
      if (!pad) return false;
      if (bookmarkMatchesPadId(bookmarkRecords, [pad.id, pad.slug])) return true;
      return bookmarkedPadIds.includes(pad.id) || (pad.slug ? bookmarkedPadIds.includes(pad.slug) : false);
    },
    [bookmarkRecords, bookmarkedPadIds]
  );

  const isBookmarked = isPadIdBookmarked(selectedPad);

  const toggleUnifiedPadBookmark = useCallback(
    async (targetPad: SacredPad, stanzaIdx?: number) => {
      if (!targetPad || busyBookmarkPadId === targetPad.id) return;
      setBusyBookmarkPadId(targetPad.id);
      try {
        await SacredDatabase.toggleBookmarkPad(targetPad.id, {
          kind: 'pad',
          surface: 'padavali',
          granthaId: targetPad.collectionId || selectedGrantha,
          chapterId: targetPad.chapterId || (selectedChapter !== 'all' ? selectedChapter : undefined),
          stanzaIndex: typeof stanzaIdx === 'number' ? stanzaIdx : activeStanzaIndex,
          scrollY: typeof window !== 'undefined' ? Math.round(window.scrollY) : 0,
          readingMode,
        });
        await saveReaderState({ lastPadId: targetPad.id });
      } finally {
        setBusyBookmarkPadId((curr) => (curr === targetPad.id ? null : curr));
      }
    },
    [busyBookmarkPadId, selectedGrantha, selectedChapter, activeStanzaIndex, readingMode]
  );

  const handleToggleBookmark = async () => {
    if (!selectedPad) return;
    await toggleUnifiedPadBookmark(selectedPad, activeStanzaIndex);
  };

  const pendingScrollPadIdRef = useRef<string | null>(null);
  const pendingScrollInstantRef = useRef<boolean>(false);
  const handoffStabilizeIdRef = useRef<string | null>(null);
  const handoffTimestampRef = useRef<number>(0);
  const lastStabilizedCountRef = useRef<number>(0);

  const performPadCanvasScroll = useCallback((padId: string, instant = false): boolean => {
    if (typeof window === 'undefined') return false;
    if (readingMode === 'continuous') {
      const el = document.getElementById(`verse-stream-${padId}`);
      if (!el) return false;
      const clearance = window.innerWidth >= 1024 ? 152 : window.innerWidth >= 768 ? 144 : 168;
      const rect = el.getBoundingClientRect();
      const targetY = Math.max(0, rect.top + window.scrollY - clearance);
      const dist = Math.abs(targetY - window.scrollY);
      window.scrollTo({ top: targetY, behavior: instant || dist > 1800 ? 'auto' : 'smooth' });
      return true;
    } else {
      const canvasEl = document.getElementById('reading-canvas-top');
      if (!canvasEl) return false;
      const rect = canvasEl.getBoundingClientRect();
      const targetY = Math.max(0, rect.top + window.scrollY - 96);
      const dist = Math.abs(targetY - window.scrollY);
      window.scrollTo({ top: targetY, behavior: instant || dist > 1800 ? 'auto' : 'smooth' });
      return true;
    }
  }, [readingMode]);

  const scrollToPadView = useCallback((padId: string, instant = false) => {
    isProgrammaticScrollRef.current = true;
    if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
    scrollTimeoutRef.current = setTimeout(() => {
      isProgrammaticScrollRef.current = false;
    }, 950);

    // Sync left sidebar cleanly via smooth bounded container scroll
    const sideEl = sidebarItemRefs.current[padId];
    if (sideEl && sideEl.offsetParent !== null) {
      const sideContainer = sideEl.closest('.overflow-y-auto') as HTMLElement | null;
      if (sideContainer) {
        const elTop = sideEl.offsetTop;
        const elBottom = elTop + sideEl.offsetHeight;
        if (elTop < sideContainer.scrollTop + 8) {
          sideContainer.scrollTo({ top: Math.max(0, elTop - 12), behavior: 'smooth' });
        } else if (elBottom > sideContainer.scrollTop + sideContainer.clientHeight - 8) {
          sideContainer.scrollTo({ top: elBottom - sideContainer.clientHeight + 12, behavior: 'smooth' });
        }
      }
    }

    if (pendingCanvasRafRef.current) {
      cancelAnimationFrame(pendingCanvasRafRef.current);
      pendingCanvasRafRef.current = 0;
    }

    if (instant) {
      if (!performPadCanvasScroll(padId, true)) {
        pendingScrollPadIdRef.current = padId;
        pendingScrollInstantRef.current = true;
      } else {
        pendingScrollPadIdRef.current = null;
        pendingScrollInstantRef.current = false;
      }
    } else {
      // Defer smooth window scroll by 1 rAF frame so the sliding counter pill initiates CSS transform cleanly on Frame 0
      pendingCanvasRafRef.current = requestAnimationFrame(() => {
        pendingCanvasRafRef.current = 0;
        if (!performPadCanvasScroll(padId, false)) {
          pendingScrollPadIdRef.current = padId;
          pendingScrollInstantRef.current = false;
        } else {
          pendingScrollPadIdRef.current = null;
          pendingScrollInstantRef.current = false;
        }
      });
    }
  }, [performPadCanvasScroll]);

  const handleSelectPad = async (pad: SacredPad, options: { scroll?: boolean } = { scroll: true }) => {
    handoffStabilizeIdRef.current = null;
    // 1. Immediately sync urgent active verse pill highlight on Frame 0
    lastExplicitPadIdRef.current = pad.id;
    setActiveScrollerVerseId(pad.id);

    // 2. Auto-switch grantha or chapter if content is not in current view
    if (pad.collectionId && selectedGrantha !== 'all' && pad.collectionId !== selectedGrantha) {
      setSelectedGrantha(pad.collectionId);
    }
    if (pad.chapterId && selectedChapter !== 'all' && pad.chapterId !== selectedChapter) {
      setSelectedChapter(pad.chapterId);
    }

    // 3. Keep bounded stream window covering this pad without mounting thousands of previous nodes
    const targetIdx = filteredPadsRef.current.findIndex((p) => p.id === pad.id);
    if (targetIdx >= 0 && (targetIdx < streamStart || targetIdx >= streamLimit)) {
      const win = getWindowForIdx(targetIdx, filteredPadsRef.current.length);
      setStreamStart(win.start);
      setStreamLimit(win.end);
    }

    // 4. Scroll screen to content according to active bar
    if (options.scroll !== false) {
      scrollToPadView(pad.id);
    }

    if (selectedPadRef.current?.id === pad.id && selectedPadRef.current?.verses && selectedPadRef.current.verses.length > 0) {
      return;
    }

    const hasVerses = Boolean(pad.verses && pad.verses.length > 0);
    userInteractedPadRef.current = true;
    setPadLoadError(null);
    if (!hasVerses) {
      navigationProgress.start();
      setLoadingPadId(pad.id);
    }

    startTransition(() => {
      setSelectedPad(pad);
      if (onExternalSelectPadRef.current) onExternalSelectPadRef.current(pad);
      setActiveStanzaIndex(0);
    });

    if (scrollSaveTimerRef.current) clearTimeout(scrollSaveTimerRef.current);
    scrollSaveTimerRef.current = setTimeout(() => {
      const cleanTitle = extractPurePadaTitle(pad.titleDevanagari).title || pad.titleDevanagari;
      const gName = allGranthas.find((g) => g.id === (pad.collectionId || selectedGrantha))?.name || '';
      saveReadingProgress({
        kind: 'pad',
        surface: 'padavali',
        padId: pad.id,
        slug: (pad.slug || pad.id || '').trim(),
        title: cleanTitle,
        subtitle: [pad.author, gName].filter(Boolean).join(' • '),
        granthaId: pad.collectionId || selectedGrantha,
        chapterId: pad.chapterId || (selectedChapter !== 'all' ? selectedChapter : undefined),
        stanzaIndex: 0,
        scrollY: typeof window !== 'undefined' ? Math.round(window.scrollY) : 0,
        readingMode,
      }).catch(() => {});
    }, 60);

    if (!hasVerses) {
      try {
        const slug = pad.slug || pad.id;
        if (slug) {
          const full = await SacredDatabase.fetchPadBySlug(slug);
          if (full && full.verses && full.verses.length > 0) {
            setSelectedPad(full);
            setPadLoadError(null);
          } else {
            setPadLoadError('इस पद का पूर्ण पाठ अभी उपलब्ध नहीं हो सका।');
          }
        }
      } catch (err) {
        console.warn('Error fetching full verses for pad:', err);
        setPadLoadError('नेटवर्क या सर्वर त्रुटि के कारण पद संकलित नहीं हो सका।');
      } finally {
        setLoadingPadId(null);
        requestAnimationFrame(() => {
          navigationProgress.done();
        });
      }
    }
  };
  handleSelectPadRef.current = handleSelectPad;

  const handleToggleTransliteration = () => {
    const next = !showTransliteration;
    setShowTransliteration(next);
    saveReaderState({ showTransliteration: next });
  };

  const handleSelectGrantha = async (
    granthaId: string,
    options?: { keepAuthor?: boolean; categoryOverride?: GranthaCategory; forceReload?: boolean }
  ) => {
    handoffStabilizeIdRef.current = null;
    pendingScrollPadIdRef.current = null;
    lastSectionSwitchMsRef.current = Date.now();
    manualGranthaHandledSeqRef.current = granthaId;
    initialAppliedRef.current = true;
    const effectiveCategory = options?.categoryOverride ?? granthaCategory;
    const seq = ++granthaFetchSeqRef.current;
    lastExplicitGranthaIdRef.current = granthaId;

    isProgrammaticScrollRef.current = true;
    if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
    scrollTimeoutRef.current = setTimeout(() => {
      isProgrammaticScrollRef.current = false;
    }, 800);

    if (
      !options?.forceReload &&
      granthaId === selectedGrantha &&
      !loadingGranthaId &&
      selectedChapter === 'all' &&
      (granthaId === 'all' || SacredDatabase.isGranthaFullyHydrated(granthaId))
    ) {
      return;
    }
    navigationProgress.start();
    setLoadingGranthaId(granthaId);
    setSelectedGrantha(granthaId);
    if (!options?.keepAuthor && effectiveCategory !== 'authors') {
      setSelectedAuthor(null);
      lastFetchedAuthorKeyRef.current = null;
      onSelectAuthorPropRef.current?.(null);
    }
    if (onSelectGranthaId) onSelectGranthaId(granthaId);
    setSelectedRaga('all');
    setSearchQuery('');
    setSidebarQuery('');
    setSelectedChapter('all');
    setVisibleCount(30);
    setStreamStart(0);
    setStreamLimit(20);
    saveReaderState({
      selectedTradition: granthaId,
      selectedCategory: effectiveCategory,
      selectedAuthor: effectiveCategory === 'authors' ? selectedAuthor : null,
    });

    const commitOpeningPad = (pad: SacredPad | undefined) => {
      if (!pad) return;
      lastExplicitPadIdRef.current = pad.id;
      setSelectedPad(pad);
      setActiveScrollerVerseId(pad.id);
      onExternalSelectPadRef.current?.(pad);
      saveReaderState({ lastPadId: pad.id });
    };

    try {
      if (granthaId !== 'all') {
        const cached = SacredDatabase.getPadasByGrantha(granthaId);
        if (cached && cached.length > 0 && cached[0].collectionId === granthaId) {
          commitOpeningPad(cached[0]);
        }
        // Always ensure full grantha chunk is hydrated
        const loaded = await SacredDatabase.fetchGranthaPadas(granthaId);
        if (granthaFetchSeqRef.current !== seq) return;
        setAllPadas([...SacredDatabase.getAllPadas()]);
        if (loaded && loaded.length > 0) {
          commitOpeningPad(loaded[0]);
        }
      } else {
        if (effectiveCategory && effectiveCategory !== 'all' && effectiveCategory !== 'authors') {
          const catLoaded = await SacredDatabase.ensureCategoryPadasLoaded(effectiveCategory);
          if (granthaFetchSeqRef.current !== seq) return;
          setAllPadas([...SacredDatabase.getAllPadas()]);
          const firstCatPad = catLoaded.find((p) => !SacredDatabase.isEpicGrantha(p.collectionId));
          if (firstCatPad) {
            commitOpeningPad(firstCatPad);
          }
        } else {
          const first = SacredDatabase.getAllPadas().find((p) => !SacredDatabase.isEpicGrantha(p.collectionId));
          if (first) {
            commitOpeningPad(first);
          }
        }
      }
      requestAnimationFrame(() => {
        const el = document.getElementById('reading-canvas-top');
        if (el && window.scrollY > el.offsetTop) {
          const clearance = window.innerWidth >= 768 ? 104 : 80;
          const targetY = Math.max(0, el.getBoundingClientRect().top + window.scrollY - clearance);
          window.scrollTo({ top: targetY, behavior: 'auto' });
        }
      });
    } catch (err) {
      console.warn('Error loading grantha chunk:', err);
    } finally {
      if (granthaFetchSeqRef.current === seq) {
        setLoadingGranthaId(null);
        requestAnimationFrame(() => {
          navigationProgress.done();
        });
      }
    }
  };

  // Ensure grantha padas are loaded whenever selectedGrantha changes externally/initially
  useEffect(() => {
    if (manualGranthaHandledSeqRef.current === selectedGrantha) {
      manualGranthaHandledSeqRef.current = null;
      return;
    }
    let isCancelled = false;
    if (selectedGrantha !== 'all') {
      const existing = SacredDatabase.getPadasByGrantha(selectedGrantha);
      const expectedCount = SacredDatabase.getGranthaById(selectedGrantha)?.count || 0;
      const needsHydration =
        !SacredDatabase.isGranthaFullyHydrated(selectedGrantha) &&
        (!existing ||
          existing.length === 0 ||
          (expectedCount > 0 && existing.length < expectedCount) ||
          Boolean(existing[0]?.isStub));
      if (needsHydration) {
        setLoadingGranthaId(selectedGrantha);
      }
      const priorityTarget =
        handoffStabilizeIdRef.current ||
        (selectedPadRef.current?.collectionId === selectedGrantha
          ? (selectedPadRef.current.slug || selectedPadRef.current.id)
          : undefined);
      SacredDatabase.fetchGranthaPadas(selectedGrantha, priorityTarget)
        .then((padas) => {
          if (!isCancelled) {
            setLoadingGranthaId((curr) => (curr === selectedGrantha ? null : curr));
            if (padas && padas.length > 0) {
              setAllPadas([...SacredDatabase.getAllPadas()]);
              const curHandoff = continuousHandoffRef.current;
              const targetLockKey =
                handoffStabilizeIdRef.current ||
                (curHandoff && curHandoff.pad?.collectionId === selectedGrantha
                  ? (curHandoff.pad.slug || curHandoff.pad.id)
                  : undefined) ||
                (selectedPadRef.current?.collectionId === selectedGrantha
                  ? (selectedPadRef.current.slug || selectedPadRef.current.id)
                  : undefined);
              const targetLower = targetLockKey ? targetLockKey.replace(/\.+$/, '').toLowerCase() : '';
              const lockedPad = targetLockKey
                ? padas.find(
                    (p) =>
                      p.id === targetLockKey ||
                      p.slug === targetLockKey ||
                      p.id.replace(/\.+$/, '').toLowerCase() === targetLower ||
                      (p.slug && p.slug.replace(/\.+$/, '').toLowerCase() === targetLower)
                  )
                : undefined;

              if (lockedPad) {
                isProgrammaticScrollRef.current = true;
                if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
                scrollTimeoutRef.current = setTimeout(() => {
                  isProgrammaticScrollRef.current = false;
                }, 1100);
                lastExplicitPadIdRef.current = lockedPad.id;
                handoffStabilizeIdRef.current = lockedPad.slug || lockedPad.id;
                handoffTimestampRef.current = Date.now();
                const chs = SacredDatabase.getGranthaChapters(selectedGrantha);
                const useCh = Boolean(
                  chs.length > 1 &&
                  lockedPad.chapterId &&
                  chs.some((c) => c.id === lockedPad.chapterId || c.name === lockedPad.chapterId)
                );
                if (useCh && lockedPad.chapterId) {
                  setSelectedChapter(lockedPad.chapterId);
                }
                const scoped = useCh && lockedPad.chapterId
                  ? SacredDatabase.getPadasByChapter(selectedGrantha, lockedPad.chapterId)
                  : padas;
                const lockedIdx = scoped.findIndex((item) => item.id === lockedPad.id);
                if (lockedIdx >= 0) {
                  const win = getWindowForIdx(lockedIdx, scoped.length);
                  setStreamStart(win.start);
                  setStreamLimit(win.end);
                }
                pendingScrollPadIdRef.current = lockedPad.id;
                pendingScrollInstantRef.current = true;
                setSelectedPad(lockedPad);
                setActiveScrollerVerseId(lockedPad.id);
              } else {
                setSelectedPad((curr) => {
                  if (targetLockKey && curr && (curr.id === targetLockKey || curr.slug === targetLockKey)) {
                    return curr;
                  }
                  if (!curr || curr.collectionId !== selectedGrantha) {
                    lastExplicitPadIdRef.current = padas[0].id;
                    return padas[0];
                  }
                  return curr;
                });
                setActiveScrollerVerseId((curr) => {
                  if (targetLockKey && selectedPadRef.current && (selectedPadRef.current.id === targetLockKey || selectedPadRef.current.slug === targetLockKey)) {
                    return selectedPadRef.current.id;
                  }
                  if (!curr || curr !== selectedPadRef.current?.id) return padas[0]?.id || curr;
                  return curr;
                });
              }
            }
          }
        })
        .catch(() => {
          if (!isCancelled) setLoadingGranthaId((curr) => (curr === selectedGrantha ? null : curr));
        });
    }
    return () => {
      isCancelled = true;
    };
  }, [selectedGrantha]);

  const handleSelectCategory = (catId: GranthaCategory) => {
    handoffStabilizeIdRef.current = null;
    pendingScrollPadIdRef.current = null;
    lastSectionSwitchMsRef.current = Date.now();
    initialAppliedRef.current = true;
    isProgrammaticScrollRef.current = true;
    if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
    scrollTimeoutRef.current = setTimeout(() => {
      isProgrammaticScrollRef.current = false;
    }, 800);

    setGranthaCategory(catId);
    setSelectedAuthor(null);
    lastFetchedAuthorKeyRef.current = null;
    onSelectAuthorPropRef.current?.(null);
    setSelectedChapter('all');
    setSelectedRaga('all');
    setSearchQuery('');
    setSidebarQuery('');

    if (catId === 'all') {
      void handleSelectGrantha('all', { categoryOverride: 'all', forceReload: true });
    } else if (catId === 'authors') {
      granthaFetchSeqRef.current++;
      lastExplicitGranthaIdRef.current = 'all';
      manualGranthaHandledSeqRef.current = 'all';
      setSelectedGrantha('all');
      onSelectGranthaId?.('all');
      saveReaderState({ selectedCategory: 'authors', selectedTradition: 'all', selectedAuthor: null });
      setLoadingGranthaId(null);
      navigationProgress.start();
      requestAnimationFrame(() => navigationProgress.done());
    } else {
      const catGranthas = allGranthas.filter((g) => g.category === catId);
      const isCurrentInCat = catGranthas.some((g) => g.id === selectedGrantha);
      const targetGrantha = isCurrentInCat ? selectedGrantha : catGranthas[0]?.id;
      if (targetGrantha) {
        void handleSelectGrantha(targetGrantha, {
          categoryOverride: catId,
          forceReload: true,
        });
      } else {
        void handleSelectGrantha('all', { categoryOverride: catId, forceReload: true });
      }
    }
  };

  const handleSelectAuthor = async (authorName: string | null) => {
    lastSectionSwitchMsRef.current = Date.now();
    isProgrammaticScrollRef.current = true;
    if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
    scrollTimeoutRef.current = setTimeout(() => {
      isProgrammaticScrollRef.current = false;
    }, 800);
    navigationProgress.start();
    const cleanAuthor = authorName ? safeDecodeDeep(authorName).trim() : null;
    const authorKey = cleanAuthor ? (compactSaintKey(cleanAuthor) || cleanAuthor.toLowerCase()) : null;
    lastFetchedAuthorKeyRef.current = authorKey;
    const seq = ++authorFetchSeqRef.current;

    setSelectedAuthor(cleanAuthor);
    onSelectAuthorPropRef.current?.(cleanAuthor);
    manualGranthaHandledSeqRef.current = 'all';
    setSelectedGrantha('all');
    saveReaderState({ selectedCategory: 'authors', selectedTradition: 'all', selectedAuthor: cleanAuthor });
    setSelectedChapter('all');
    setSelectedRaga('all');
    setVisibleCount(30);
    setStreamStart(0);
    setStreamLimit(20);
    if (cleanAuthor) {
      setLoadingAuthor(true);
      try {
        const loaded = await SacredDatabase.ensureAuthorPadasLoaded(cleanAuthor);
        if (authorFetchSeqRef.current !== seq) return;
        setAllPadas([...SacredDatabase.getAllPadas()]);
        if (loaded && loaded.length > 0) {
          setSelectedPad(loaded[0]);
          setActiveScrollerVerseId(loaded[0].id);
        }
      } catch (err) {
        console.warn('Failed to load author compositions:', err);
      } finally {
        if (authorFetchSeqRef.current === seq) {
          setLoadingAuthor(false);
        }
      }
    } else {
      setLoadingAuthor(false);
    }
    requestAnimationFrame(() => navigationProgress.done());
  };

  const handleSelectChapter = async (chapterId: string) => {
    handoffStabilizeIdRef.current = null;
    pendingScrollPadIdRef.current = null;
    navigationProgress.start();
    setSelectedChapter(chapterId);
    setVisibleCount(30);

    const targetGrantha = selectedGrantha !== 'all' ? selectedGrantha : (selectedPad?.collectionId || 'hit-chaurasi');
    if (selectedGrantha === 'all' && selectedPad?.collectionId) {
      setSelectedGrantha(selectedPad.collectionId);
    }

    if (targetGrantha !== 'all') {
      const existing = SacredDatabase.getPadasByGrantha(targetGrantha);
      const expected = SacredDatabase.getGranthaById(targetGrantha)?.count || 0;
      if (!existing || existing.length === 0 || (expected > 0 && existing.length < expected) || Boolean(existing[0]?.isStub)) {
        setLoadingGranthaId(targetGrantha);
      }
      try {
        await SacredDatabase.fetchGranthaPadas(targetGrantha);
        setAllPadas([...SacredDatabase.getAllPadas()]);
      } finally {
        setLoadingGranthaId(null);
      }
    }

    const chapterPads = chapterId === 'all'
      ? SacredDatabase.getPadasByGrantha(targetGrantha)
      : SacredDatabase.getPadasByChapter(targetGrantha, chapterId);

    if (chapterId !== 'all' && selectedRaga !== 'all' && !chapterPads.some((p) => p.rag === selectedRaga)) {
      setSelectedRaga('all');
    }

    const cleanTarget = chapterId.replace(/^(ch|leela|adhyay|sarga)-/, '').trim().toLowerCase();
    const target = chapterPads[0] || allPadas.find(
      (p) =>
        (targetGrantha === 'all' || p.collectionId === targetGrantha) &&
        (chapterId === 'all' ||
          p.chapterId === chapterId ||
          p.chapterName === chapterId ||
          (p.chapterId || '').replace(/^(ch|leela|adhyay|sarga)-/, '').trim().toLowerCase() === cleanTarget ||
          (p.chapterName || '').trim().toLowerCase() === cleanTarget)
    );
    if (target) {
      setSelectedPad(target);
      setActiveScrollerVerseId(target.id);
    }
    requestAnimationFrame(() => {
      navigationProgress.done();
      const el = document.getElementById('reading-canvas-top');
      if (el) {
        const clearance = window.innerWidth >= 768 ? 104 : 80;
        const targetY = Math.max(0, el.getBoundingClientRect().top + window.scrollY - clearance);
        window.scrollTo({ top: targetY, behavior: 'smooth' });
      }
    });
  };

  const availableChapters = useMemo(() => {
    if (!selectedGrantha || selectedGrantha === 'all') return [];
    return SacredDatabase.getGranthaChapters(selectedGrantha);
  }, [selectedGrantha, allPadas]);

  const currentChapter = useMemo(() => {
    if (selectedChapter === 'all') return null;
    return availableChapters.find((c) => c.id === selectedChapter || c.name === selectedChapter) || null;
  }, [availableChapters, selectedChapter]);

  const nextChapter = useMemo(() => {
    if (!currentChapter || availableChapters.length <= 1) return null;
    const idx = availableChapters.findIndex((c) => c.id === currentChapter.id);
    if (idx >= 0 && idx < availableChapters.length - 1) {
      return availableChapters[idx + 1];
    }
    return null;
  }, [availableChapters, currentChapter]);

  // Auto-heal selectedChapter if it doesn't exist in current grantha
  useEffect(() => {
    if (selectedChapter !== 'all' && availableChapters.length > 0) {
      const exists = availableChapters.some((c) => c.id === selectedChapter || c.name === selectedChapter);
      if (!exists) {
        setSelectedChapter('all');
      }
    }
  }, [availableChapters, selectedChapter]);

  const handleSelectRaga = (raga: string) => {
    navigationProgress.start();
    setSelectedRaga(raga);
    setSidebarQuery('');
    setVisibleCount(30);

    let activeChapter = selectedChapter;
    if (selectedChapter !== 'all' && selectedGrantha !== 'all' && raga !== 'all') {
      const chPads = SacredDatabase.getPadasByChapter(selectedGrantha, selectedChapter);
      if (!chPads.some((p) => p.rag === raga)) {
        activeChapter = 'all';
        setSelectedChapter('all');
      }
    }

    const basePool = selectedAuthor
      ? SacredDatabase.getPadasByAuthor(selectedAuthor).filter((p) => !SacredDatabase.isEpicGrantha(p.collectionId))
      : selectedGrantha !== 'all'
        ? (activeChapter !== 'all'
            ? SacredDatabase.getPadasByChapter(selectedGrantha, activeChapter)
            : SacredDatabase.getPadasByGrantha(selectedGrantha))
        : allPadas;
    const matching = basePool.filter((p) => raga === 'all' || p.rag === raga);
    if (matching.length > 0) {
      setSelectedPad(matching[0]);
      setActiveScrollerVerseId(matching[0].id);
    }
    requestAnimationFrame(() => {
      navigationProgress.done();
    });
  };

  // Memoized instantaneous search & filter engine (< 0.1ms using indexed lookups)
  const filteredPads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    // Step 1: Select smallest pre-indexed slice directly from SacredDatabase
    const baseList = ragaBasePool;

    // Step 2: Instant fast-path if no search query and no raga filter (0ms cold path)
    if (!q && selectedRaga === 'all') {
      return baseList;
    }

    // Defensive check: If query matches author name, do not filter out the author's own padas
    const isRedundantAuthorQuery = Boolean(
      selectedAuthor &&
      q &&
      (
        selectedAuthor.toLowerCase().includes(q) ||
        q.includes(selectedAuthor.toLowerCase().replace(/\(.*?\)/g, '').trim())
      )
    );

    if (isRedundantAuthorQuery && selectedRaga === 'all') {
      return baseList;
    }

    // Step 3: Fast filtered pass over only the targeted slice (e.g. 29 - 300 items)
    return baseList.filter((p) => {
      if (selectedRaga !== 'all' && p.rag !== selectedRaga) {
        return false;
      }
      if (!q) return true;

      // Check normalized bilingual Devanagari / IAST / Hinglish spelling variations first
      if (
        matchesBilingualSearch(
          q,
          p.titleDevanagari,
          p.titleEnglish,
          p.author,
          p.rag,
          ...(p.verses?.[0]?.linesDevanagari || [])
        )
      ) {
        return true;
      }

      // Check remaining verse lines when match is deep inside the pad
      return (
        p.verses?.some((v) =>
          v.linesDevanagari?.some((l) => matchesBilingualSearch(q, l))
        ) ?? false
      );
    });
  }, [
    ragaBasePool,
    searchQuery,
    selectedAuthor,
    selectedRaga,
  ]);

  useEffect(() => {
    openShareStudioRef.current = (targetPad: SacredPad) => {
      const cleanPadTitle = targetPad.titleDevanagari.split(' - ')[0].trim();
      const grantha =
        allGranthas.find((g) => g.id === targetPad.collectionId)?.name ||
        granthaRef ||
        targetPad.collectionId ||
        'रसिक वाणी';
      const lines = targetPad.verses?.flatMap((v) => v.linesDevanagari || []).filter(Boolean) || [];
      const slug = (targetPad.slug || targetPad.id || '').trim();
      const origin = getCanonicalOrigin();
      let domainLabel = 'bhav.vrindopnishad.in';
      try {
        domainLabel = new URL(origin).hostname;
      } catch {}

      setSharePayload({
        title: cleanPadTitle,
        scriptureName: grantha,
        subtitle: targetPad.rag ? `राग ${targetPad.rag}` : currentChapter?.name || undefined,
        author: targetPad.author || authorName || 'रसिक संत',
        verseLabel: targetPad.verseNumber
          ? `॥ पद ${formatDevanagariNumerals(targetPad.verseNumber)} ॥`
          : '॥ पावन पद ॥',
        lines: lines.length > 0 ? lines : [cleanPadTitle],
        meaning:
          targetPad.purport?.trim() ||
          targetPad.hindiMeaning?.trim() ||
          targetPad.verses?.flatMap((v) => v.linesEnglish || []).filter(Boolean).join(' ').trim() ||
          summaryText?.trim() ||
          undefined,
        shareUrl: `${origin}/pad/${encodeURIComponent(slug)}`,
        domainLabel,
        granthaId: targetPad.collectionId || selectedGrantha,
        category: granthaCategory !== 'all' ? granthaCategory : 'रसिक वाणी',
        raga: targetPad.rag,
        searchQuery,
        verseSeed: targetPad.id || targetPad.verseNumber,
        fullDocumentTitle: `${grantha}${currentChapter?.name ? ` • ${currentChapter.name}` : ''}`,
        fullDocumentVerses: filteredPads.slice(streamStart, Math.min(filteredPads.length, streamStart + 250)).map((entry, idx) => ({
          verseLabel: `॥ पद ${formatDevanagariNumerals(entry.verseNumber || streamStart + idx + 1)} ॥`,
          lines:
            entry.verses?.flatMap((v) => v.linesDevanagari || []).filter(Boolean) || [
              entry.titleDevanagari,
            ],
          meaning:
            entry.purport?.trim() ||
            entry.hindiMeaning?.trim() ||
            entry.verses?.flatMap((v) => v.linesEnglish || []).filter(Boolean).join(' ').trim() ||
            undefined,
        })),
      });
    };
  }, [allGranthas, granthaRef, currentChapter, authorName, filteredPads, streamStart, selectedGrantha, granthaCategory, searchQuery]);

  // Ensure selectedPad automatically syncs to active filtered subset without hijacking explicit search targets
  useEffect(() => {
    if (filteredPads.length === 0) return;
    const matchByIdentity = filteredPads.find(
      (p) => p.id === selectedPad.id || (selectedPad.slug && p.slug === selectedPad.slug)
    );
    if (matchByIdentity) {
      const matchIdx = filteredPads.indexOf(matchByIdentity);
      const lockId = handoffStabilizeIdRef.current;
      const isActiveHandoffTarget = Boolean(
        lockId &&
          (matchByIdentity.id === lockId ||
            matchByIdentity.slug === lockId ||
            matchByIdentity.id.toLowerCase() === lockId.toLowerCase() ||
            (matchByIdentity.slug && matchByIdentity.slug.toLowerCase() === lockId.toLowerCase()))
      );
      if (isActiveHandoffTarget && readingMode === 'continuous' && matchIdx >= 0 && (matchIdx < streamStart || matchIdx >= streamLimit)) {
        const win = getWindowForIdx(matchIdx, filteredPads.length);
        setStreamStart(win.start);
        setStreamLimit(win.end);
        isProgrammaticScrollRef.current = true;
        if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
        scrollTimeoutRef.current = setTimeout(() => {
          isProgrammaticScrollRef.current = false;
        }, 1100);
        pendingScrollPadIdRef.current = matchByIdentity.id;
        pendingScrollInstantRef.current = true;
      }
      if (selectedPad.isStub && !matchByIdentity.isStub) {
        setSelectedPad(matchByIdentity);
        setActiveScrollerVerseId(matchByIdentity.id);
      }
      return;
    }
    if (loadingGranthaId || loadingAuthor) return;
    if (handoffStabilizeIdRef.current) {
      const targetLower = handoffStabilizeIdRef.current.replace(/\.+$/, '').toLowerCase();
      const handoffMatch = filteredPads.find(
        (p) =>
          p.id === handoffStabilizeIdRef.current ||
          p.slug === handoffStabilizeIdRef.current ||
          p.id.replace(/\.+$/, '').toLowerCase() === targetLower ||
          (p.slug && p.slug.replace(/\.+$/, '').toLowerCase() === targetLower)
      );
      if (handoffMatch) {
        const winIdx = filteredPads.indexOf(handoffMatch);
        if (winIdx >= 0 && (winIdx < streamStart || winIdx >= streamLimit)) {
          const win = getWindowForIdx(winIdx, filteredPads.length);
          setStreamStart(win.start);
          setStreamLimit(win.end);
        }
        setSelectedPad(handoffMatch);
        setActiveScrollerVerseId(handoffMatch.id);
        return;
      }
      // Keep holding selectedPad while large collection or fallback hydration completes (never snap to verse #1 prematurely)
      if (
        !selectedGrantha ||
        selectedGrantha === 'all' ||
        !SacredDatabase.isGranthaFullyHydrated(selectedGrantha) ||
        Date.now() - handoffTimestampRef.current < 4500 ||
        SacredDatabase.getPadasByGrantha(selectedGrantha).length < 5
      ) {
        return;
      }
    }
    setStreamStart(0);
    setStreamLimit(Math.min(filteredPads.length, 20));
    setSelectedPad(filteredPads[0]);
  }, [filteredPads, selectedPad.id, selectedPad.slug, selectedPad.isStub, loadingGranthaId, loadingAuthor, selectedGrantha, streamStart, streamLimit]);

  // Sidebar instant bilingual quick-filter (handles Hinglish, IAST & Devanagari variants)
  const displayedSidebarPads = useMemo(() => {
    const q = sidebarQuery.trim();
    if (!q) return filteredPads;
    return filteredPads.filter((p) =>
      matchesBilingualSearch(
        q,
        p.titleDevanagari,
        p.titleEnglish,
        p.author,
        p.rag,
        p.verseNumber ? String(p.verseNumber) : undefined,
        ...(p.verses[0]?.linesDevanagari || [])
      )
    );
  }, [filteredPads, sidebarQuery]);

  // (Vertical sidebar sliding pill removed cleanly so multi-line rows never overlap)

  // Synchronize dynamic horizontal elastic sliding pill in mobile carousel
  useEffect(() => {
    const updateMobilePill = () => {
      const el = mobilePadRefs.current[selectedPad.id];
      if (el) {
        setMobilePillStyle({
          left: el.offsetLeft,
          width: el.offsetWidth,
          ready: true,
        });
      } else {
        setMobilePillStyle((prev) => ({ ...prev, ready: false }));
      }
    };

    updateMobilePill();
    const timer = setTimeout(updateMobilePill, 40);
    return () => clearTimeout(timer);
  }, [selectedPad.id, filteredPads, visibleCount]);

  filteredPadsRef.current = filteredPads;

  // Frame-accurate Passive rAF ScrollSpy: tracks finger scroll at 60/120fps with zero 110ms drop lockouts
  useEffect(() => {
    if (readingMode !== 'continuous' || typeof window === 'undefined') {
      return;
    }

    let rafId = 0;

    const evaluateActiveVerse = () => {
      rafId = 0;
      if (isProgrammaticScrollRef.current) return;

      const cards = document.querySelectorAll<HTMLElement>('[id^="verse-stream-"]');
      if (cards.length === 0) return;

      const readingAnchorY = Math.min(265, Math.max(176, Math.round(window.innerHeight * 0.28)));
      const curId = activeScrollerVerseIdRef.current;
      let bestId = '';
      let bestDist = Infinity;
      let curDist = Infinity;
      let curSpans = false;
      let bestSpans = false;

      // Single batched DOM measurement pass (zero interleaved writes)
      for (let i = 0; i < cards.length; i++) {
        const card = cards[i];
        const rect = card.getBoundingClientRect();
        const id = card.id.slice(13); // 'verse-stream-'.length === 13
        const spans = rect.top <= readingAnchorY && rect.bottom >= readingAnchorY;
        const gapDist = spans
          ? 0
          : rect.top > readingAnchorY
          ? rect.top - readingAnchorY
          : readingAnchorY - rect.bottom;

        if (id === curId) {
          curSpans = spans;
          curDist = gapDist;
        }
        if (spans) {
          if (!bestSpans || gapDist < bestDist) {
            bestSpans = true;
            bestDist = gapDist;
            bestId = id;
          }
        } else if (!bestSpans && gapDist < bestDist) {
          bestDist = gapDist;
          bestId = id;
        }
      }

      if (!bestId || bestId === curId) return;
      // Keep current verse if both sit in an ambiguous ~6px micro-gap tie
      if (curSpans || (!bestSpans && curDist <= bestDist + 6)) {
        if (curSpans) return;
        if (curDist <= bestDist + 6) return;
      }

      setActiveScrollerVerseId(bestId);
      const matched = filteredPadsRef.current.find((p) => p.id === bestId);
      if (matched && matched.id !== selectedPadRef.current.id) {
        startTransition(() => {
          setSelectedPad(matched);
        });
      }

      if (scrollSaveTimerRef.current) clearTimeout(scrollSaveTimerRef.current);
      const padToSave = bestId;
      scrollSaveTimerRef.current = setTimeout(() => {
        const target = filteredPadsRef.current.find((p) => p.id === padToSave);
        if (target) {
          const cleanTitle = extractPurePadaTitle(target.titleDevanagari).title || target.titleDevanagari;
          saveReadingProgress({
            kind: 'pad',
            surface: 'padavali',
            padId: target.id,
            slug: (target.slug || target.id || '').trim(),
            title: cleanTitle,
            subtitle: [target.author, target.rag ? `राग ${target.rag}` : ''].filter(Boolean).join(' • '),
            granthaId: target.collectionId || selectedGrantha,
            chapterId: target.chapterId,
            scrollY: Math.round(window.scrollY),
            readingMode: 'continuous',
          }).catch(() => {});
        } else {
          saveReaderState({ lastPadId: padToSave });
        }
      }, 320);
    };

    const scheduleSpy = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(evaluateActiveVerse);
    };

    window.addEventListener('scroll', scheduleSpy, { passive: true });
    return () => {
      window.removeEventListener('scroll', scheduleSpy);
      if (rafId) cancelAnimationFrame(rafId);
      if (scrollSaveTimerRef.current) clearTimeout(scrollSaveTimerRef.current);
      if (pendingCanvasRafRef.current) cancelAnimationFrame(pendingCanvasRafRef.current);
    };
  }, [readingMode]);

  // Clear continuity lock only on genuine user wheel/touch scroll (never synthetic scrollend from programmatic jumps)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const cancelStabilize = () => {
      if (Date.now() - handoffTimestampRef.current < 450) return;
      handoffStabilizeIdRef.current = null;
      if (isProgrammaticScrollRef.current) {
        isProgrammaticScrollRef.current = false;
        if (scrollTimeoutRef.current) {
          clearTimeout(scrollTimeoutRef.current);
          scrollTimeoutRef.current = null;
        }
      }
    };
    window.addEventListener('wheel', cancelStabilize, { passive: true });
    window.addEventListener('touchmove', cancelStabilize, { passive: true });
    return () => {
      window.removeEventListener('wheel', cancelStabilize);
      window.removeEventListener('touchmove', cancelStabilize);
    };
  }, []);

  // Re-arm bounded window & scroll landing cleanly if background grantha hydration expands the chapter list after handoff
  useEffect(() => {
    const targetId = handoffStabilizeIdRef.current;
    if (!targetId || !isActiveTab || readingMode !== 'continuous') return;
    if (filteredPads.length > lastStabilizedCountRef.current) {
      lastStabilizedCountRef.current = filteredPads.length;
      const targetLower = targetId.toLowerCase();
      const idx = filteredPads.findIndex(
        (p) =>
          p.id === targetId ||
          p.slug === targetId ||
          p.id.toLowerCase() === targetLower ||
          (p.slug && p.slug.toLowerCase() === targetLower)
      );
      if (idx >= 0) {
        if (idx < streamStart || idx >= streamLimit) {
          const win = getWindowForIdx(idx, filteredPads.length);
          setStreamStart(win.start);
          setStreamLimit(win.end);
        }
        pendingScrollPadIdRef.current = filteredPads[idx].id || targetId;
        pendingScrollInstantRef.current = true;
      }
    }
  }, [filteredPads.length, isActiveTab, readingMode, streamStart, streamLimit]);

  // Execute deferred scroll cleanly right after React commits filteredPads, chapter, or expanded streamLimit
  useEffect(() => {
    const targetId = pendingScrollPadIdRef.current;
    if (!targetId || !isActiveTab) return;
    if (readingMode === 'continuous') {
      const targetLower = targetId.toLowerCase();
      const idx = filteredPads.findIndex(
        (p) =>
          p.id === targetId ||
          p.slug === targetId ||
          p.id.toLowerCase() === targetLower ||
          (p.slug && p.slug.toLowerCase() === targetLower)
      );
      if (idx === -1) return;
      if (idx < streamStart || idx >= streamLimit) {
        const win = getWindowForIdx(idx, filteredPads.length);
        setStreamStart(win.start);
        setStreamLimit(win.end);
        return;
      }
      const scrollKey = filteredPads[idx].id || targetId;
      const raf = requestAnimationFrame(() => {
        const instant = pendingScrollInstantRef.current;
        scrollToPadView(scrollKey, instant);
      });
      return () => cancelAnimationFrame(raf);
    }
    const raf = requestAnimationFrame(() => {
      const instant = pendingScrollInstantRef.current;
      scrollToPadView(targetId, instant);
    });
    return () => cancelAnimationFrame(raf);
  }, [isActiveTab, streamStart, streamLimit, filteredPads, readingMode, selectedGrantha, selectedChapter, scrollToPadView]);

  // Current Pada Index in Filtered List for Prev/Next & Header Progress
  const currentIdx = filteredPads.findIndex((p) => p.id === selectedPad.id);
  const activeHeaderIdx = useMemo(() => {
    if (readingMode !== 'continuous') return currentIdx;
    const liveIdx = activeScrollerVerseId ? filteredPads.findIndex((p) => p.id === activeScrollerVerseId) : -1;
    return liveIdx >= 0 ? liveIdx : currentIdx;
  }, [readingMode, filteredPads, activeScrollerVerseId, currentIdx]);
  const activeHeaderPad = (activeHeaderIdx >= 0 ? filteredPads[activeHeaderIdx] : null) || selectedPad;
  const hasPrev = currentIdx > 0;
  const hasNext = currentIdx >= 0 && currentIdx < filteredPads.length - 1;

  const handlePrevPad = () => {
    if (hasPrev) handleSelectPad(filteredPads[currentIdx - 1]);
  };

  const handleNextPad = () => {
    if (hasNext) handleSelectPad(filteredPads[currentIdx + 1]);
  };

  const handleCopyVerse = (verse: SacredPad['verses'][0], vIdx: number) => {
    const text = [
      `॥ ${selectedPad.titleDevanagari} • पद पंक्ति ${verse.stanzaNumber} ॥`,
      ...(verse.linesDevanagari || []),
      `— रचयिता: ${selectedPad.author} (${selectedPad.collectionId})`,
      'स्रोत: वृन्दोपनिषद् २.० (Vrindopanishad)',
    ].join('\n');

    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text);
      setCopiedStanzaIdx(vIdx);
      setTimeout(() => setCopiedStanzaIdx(null), 2200);
    }
  };

  // Keyboard navigation for contemplative recitation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) return;
      if (e.key === 'ArrowLeft' && hasPrev) {
        handlePrevPad();
      } else if (e.key === 'ArrowRight' && hasNext) {
        handleNextPad();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [hasPrev, hasNext, currentIdx]);

  // One-shot restore of saved position (grantha, readingMode, stanza & exact scrollY) from Bookmarks / Continue Reading
  useEffect(() => {
    if (!isActiveTab || loadingGranthaId || loadingPadId) return;
    const pending = peekPendingPositionRestore('padavali');
    if (!pending) return;

    const targetLower = pending.targetPadId.toLowerCase();
    const matchesTarget =
      selectedPad &&
      (selectedPad.id.toLowerCase() === targetLower ||
        (selectedPad.slug && selectedPad.slug.toLowerCase() === targetLower));
    if (!matchesTarget || !selectedPad.verses || selectedPad.verses.length === 0) return;

    const consumed = consumePendingPositionRestore('padavali');
    if (!consumed) return;

    if (consumed.readingMode && consumed.readingMode !== readingMode) {
      setReadingMode(consumed.readingMode);
    }
    const targetStanza =
      typeof consumed.stanzaIndex === 'number' &&
      consumed.stanzaIndex >= 0 &&
      consumed.stanzaIndex < selectedPad.verses.length
        ? consumed.stanzaIndex
        : 0;
    setActiveStanzaIndex(targetStanza);

    isProgrammaticScrollRef.current = true;
    if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
    scrollTimeoutRef.current = setTimeout(() => {
      isProgrammaticScrollRef.current = false;
    }, 950);

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const stanzaEl =
          document.getElementById(`pad-${selectedPad.id}-stanza-${targetStanza}`) ||
          document.getElementById(`stanza-${targetStanza}`);
        if (stanzaEl && targetStanza > 0) {
          const clearance = window.innerWidth >= 768 ? 140 : 148;
          const rect = stanzaEl.getBoundingClientRect();
          window.scrollTo({ top: Math.max(0, rect.top + window.scrollY - clearance), behavior: 'auto' });
        } else if (typeof consumed.scrollY === 'number' && consumed.scrollY > 40) {
          window.scrollTo({ top: consumed.scrollY, behavior: 'auto' });
        } else {
          performPadCanvasScroll(selectedPad.id, true);
        }
      });
    });
  }, [isActiveTab, loadingGranthaId, loadingPadId, selectedPad, readingMode, performPadCanvasScroll]);

  // Ensure ScrollSpy stays serene during audio sync & persists reading progress on idle scroll/stanza focus
  useEffect(() => {
    if (!isActiveTab || !selectedPad?.id) return;
    const saveTimer = setTimeout(() => {
      const cleanTitle = extractPurePadaTitle(selectedPad.titleDevanagari).title || selectedPad.titleDevanagari;
      saveReadingProgress({
        kind: 'pad',
        surface: 'padavali',
        padId: selectedPad.id,
        slug: (selectedPad.slug || selectedPad.id || '').trim(),
        title: cleanTitle,
        subtitle: [selectedPad.author, selectedPad.rag ? `राग ${selectedPad.rag}` : ''].filter(Boolean).join(' • '),
        granthaId: selectedPad.collectionId || selectedGrantha,
        chapterId: selectedPad.chapterId || (selectedChapter !== 'all' ? selectedChapter : undefined),
        stanzaIndex: activeStanzaIndex,
        scrollY: typeof window !== 'undefined' ? Math.round(window.scrollY) : 0,
        readingMode,
      }).catch(() => {});
    }, 450);
    return () => clearTimeout(saveTimer);
  }, [isActiveTab, selectedPad?.id, activeStanzaIndex, selectedGrantha, selectedChapter, readingMode]);

  const isCurrentPadPlaying = activePlayingPadId === selectedPad.id && Boolean(isPlaying);
  const isCurrentPadBuffering = Boolean(selectedPad?.id && audioSnap.padId === selectedPad.id && audioSnap.isBuffering);

  const selectedPadTotalStanzas = selectedPad?.verses?.length || 0;
  const selectedPadAudioStanzaIdx = useMemo(
    () => resolveActiveStanzaIndex(audioSnap, selectedPad?.id, selectedPadTotalStanzas, selectedPad),
    [audioSnap, selectedPad, selectedPadTotalStanzas]
  );

  const activeStreamAudioPad = useMemo(() => {
    if (!audioSnap.padId || audioSnap.mode === 'idle') return null;
    if (selectedPad?.id === audioSnap.padId) return selectedPad;
    if (readingMode === 'continuous') {
      return filteredPads.find((p) => p.id === audioSnap.padId) || null;
    }
    return null;
  }, [audioSnap.padId, audioSnap.mode, selectedPad, readingMode, filteredPads]);

  const activeAutoScrollStanzaIdx = useMemo(() => {
    if (!activeStreamAudioPad) return -1;
    const total = activeStreamAudioPad.verses?.length || 0;
    return resolveActiveStanzaIndex(audioSnap, activeStreamAudioPad.id, total, activeStreamAudioPad);
  }, [audioSnap, activeStreamAudioPad]);

  // Keep Focus / Stanza Navigation index synchronized 1:1 with real audio timeline
  useEffect(() => {
    if (selectedPadAudioStanzaIdx >= 0) {
      setActiveStanzaIndex(selectedPadAudioStanzaIdx);
    } else {
      setActiveStanzaIndex(0);
    }
  }, [selectedPad?.id, selectedPadAudioStanzaIdx]);

  // Synchronize engine playback rate (static MP3s, Gnani TTS, Web Speech, Venu Naad) with reader pace
  useEffect(() => {
    setAudioPlaybackRate(playbackPaceToRate(playbackPace));
  }, [playbackPace]);

  const getAutoScrollStanzaElement = useCallback(
    (stanzaIdx: number): HTMLElement | null => {
      if (typeof document === 'undefined' || !activeStreamAudioPad) return null;
      if (readingMode === 'continuous') {
        return document.getElementById(`pad-${activeStreamAudioPad.id}-stanza-${stanzaIdx}`);
      }
      return document.getElementById(`stanza-${stanzaIdx}`);
    },
    [activeStreamAudioPad, readingMode]
  );

  const handleBeforeAudioAutoScroll = useCallback(() => {
    isProgrammaticScrollRef.current = true;
    if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
    scrollTimeoutRef.current = setTimeout(() => {
      isProgrammaticScrollRef.current = false;
    }, 850);
  }, []);

  useAudioStanzaAutoScroll({
    enabled: Boolean(isActiveTab && activeStreamAudioPad),
    activePadId: activeStreamAudioPad?.id,
    activeStanzaIdx: activeAutoScrollStanzaIdx,
    isPlaying: audioSnap.isPlaying,
    lastSeekSeq: audioSnap.lastSeekSeq,
    getStanzaElement: getAutoScrollStanzaElement,
    onBeforeProgrammaticScroll: handleBeforeAudioAutoScroll,
  });

  const currentTheme = themeStyles[readerTheme] || themeStyles.ivory;
  const fontClass =
    fontFamily === 'rozha'
      ? 'font-rozha'
      : fontFamily === 'native' || fontFamily === 'devanagari'
        ? 'font-native'
        : 'font-laila';
  const textAlignClass =
    textAlign === 'center'
      ? 'text-center'
      : textAlign === 'justify'
        ? 'text-justify'
        : 'text-left';

  const mobileDrawerItems = useMemo(() => {
    if (drawerMode === 'granthas') {
      return allGranthas.map((g) => ({
        id: g.id,
        name: g.name,
        count: g.count,
        type: 'grantha' as const,
      }));
    }
    if (drawerMode === 'authors') {
      return hierarchyAuthors.slice(0, 250).map((a) => ({
        id: a.name,
        name: a.name,
        count: a.verseCount,
        type: 'pada' as const,
      }));
    }
    const currentGranthaId = selectedGrantha !== 'all' ? selectedGrantha : selectedPad?.collectionId;
    const padasToDisplay = currentGranthaId && currentGranthaId !== 'all'
      ? SacredDatabase.getPadasByGrantha(currentGranthaId)
      : (displayedSidebarPads.length > 0 ? displayedSidebarPads : filteredPads);

    return padasToDisplay.slice(0, 600).map((p, idx) => ({
      id: p.id,
      name: `${p.index ? p.index : idx + 1}. ${p.titleDevanagari}`,
      section: p.author,
      type: 'pada' as const,
    }));
  }, [drawerMode, allGranthas, hierarchyAuthors, displayedSidebarPads, filteredPads, selectedGrantha, selectedPad?.collectionId, allPadas]);

  const activeStudyVerseText = useMemo(() => {
    const padToRead = readingMode === 'continuous' ? activeHeaderPad : selectedPad;
    if (padToRead?.verses?.length) {
      return padToRead.verses.flatMap((v) => v.linesDevanagari || []).join(' ');
    }
    return filteredPads
      .slice(0, 6)
      .flatMap((p) => p.verses?.flatMap((v) => v.linesDevanagari || []) || [])
      .join(' ');
  }, [readingMode, activeHeaderPad, selectedPad, filteredPads]);

  const renderFloatingPopoverContent = (onClose: () => void, mode: 'settings' | 'wordstudy') =>
    mode === 'settings' ? (
      <ReaderAppearanceControls
        readerTheme={readerTheme}
        fontSize={fontSize}
        fontFamily={fontFamily}
        textAlign={textAlign}
        playbackPace={playbackPace}
        onSetReaderTheme={handleSetReaderTheme}
        onSetFontSize={handleSetFontSize}
        onSetFontFamily={handleSetFontFamily}
        onSetTextAlign={handleSetTextAlign}
        onSetPlaybackPace={handleSetPlaybackPace}
        floating={true}
        onClose={onClose}
      />
    ) : (
      <Suspense fallback={null}>
        <LazyBrajWordStudyPanel verseText={activeStudyVerseText} onClose={onClose} />
      </Suspense>
    );

  return (
    <div className="w-full pb-20 sm:pb-24 md:pb-16 pt-0 sm:pt-4 px-1 sm:px-0">
      {/* Soft fade Backdrop Dimmer on Mobile when AA / Word Study is open in place (zero scroll shift) */}
      {mountedPopover && (
        <div
          data-testid="mobile-floating-backdrop"
          className={`md:hidden fixed inset-0 z-[34] bg-black/25 transition-opacity duration-200 ease-out ${
            popoverShown ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
          onClick={() => {
            setIsSettingsOpen(false);
            setIsWordStudyOpen(false);
          }}
          aria-hidden="true"
        />
      )}

      {/* Scrolled Desktop Floating Popover Layer with Soft Enter/Exit Fade+Glide */}
      {mountedPopover && (isDesktopFloatingSettings || isDesktopFloatingWordStudy || !activePopoverMode) && (isDesktopFloatingSettings || isDesktopFloatingWordStudy) && (
        <div
          ref={desktopFloatingPanelRef}
          data-testid={mountedPopover === 'settings' ? 'desktop-floating-appearance' : 'desktop-floating-wordstudy'}
          className={`hidden md:block fixed top-[134px] lg:top-[142px] left-1/2 -translate-x-1/2 w-[min(720px,calc(100vw-48px))] z-[42] max-h-[calc(100dvh-170px)] overflow-y-auto no-scrollbar rounded-[26px] transition-[opacity,transform] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
            popoverShown
              ? 'opacity-100 translate-y-0 scale-100 pointer-events-auto'
              : 'opacity-0 -translate-y-2 scale-[0.985] pointer-events-none'
          }`}
        >
          {renderFloatingPopoverContent(
            () => {
              if (mountedPopover === 'settings') {
                setIsSettingsOpen(false);
                setIsDesktopFloatingSettings(false);
              } else {
                setIsWordStudyOpen(false);
                setIsDesktopFloatingWordStudy(false);
              }
            },
            mountedPopover
          )}
        </div>
      )}

      {/* Mobile-Optimized Reader Header: Floating Sticky Top Bar with Progress & Typography */}
      <MobileReaderHeader
        sticky={true}
        drawerSlot={
          mountedPopover ? (
            <div
              ref={mobileFloatingPanelRef}
              data-testid={mountedPopover === 'settings' ? 'mobile-floating-appearance' : 'mobile-floating-wordstudy'}
              className={`absolute top-full left-1.5 right-1.5 z-[36] mt-1.5 max-h-[calc(100dvh-205px)] overflow-y-auto no-scrollbar rounded-[26px] transition-[opacity,transform] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                popoverShown
                  ? 'opacity-100 translate-y-0 scale-100 pointer-events-auto'
                  : 'opacity-0 -translate-y-2 scale-[0.985] pointer-events-none'
              }`}
            >
              {renderFloatingPopoverContent(
                () => {
                  setIsSettingsOpen(false);
                  setIsWordStudyOpen(false);
                },
                mountedPopover
              )}
            </div>
          ) : undefined
        }
        bottomSlot={
          readingMode === 'continuous' ? (
            <div
              data-testid="mobile-verse-scrubber-bar"
              className="pointer-events-auto mt-1.5 px-2"
            >
              <div className="flex items-center gap-1 rounded-full bg-[#FFFDF9] dark:bg-[#191410] p-1.5 border border-amber-900/[0.12] dark:border-[#3A3024]">
                <button
                  type="button"
                  data-reader-toggle="wordstudy"
                  onClick={handleToggleWordStudy}
                  aria-label="ब्रज शब्दार्थ"
                  title="ब्रज शब्दार्थ"
                  className={`h-8 rounded-full inline-flex items-center justify-center shrink-0 transition-[min-width,background-color,color,padding] duration-200 cursor-pointer active:scale-95 ${
                    isWordStudyOpen
                      ? 'min-w-[44px] px-3 bg-[#1C140D] text-[#FEF08A] dark:bg-[#FEF08A] dark:text-[#1C140D]'
                      : 'w-8 text-[#78350F] hover:bg-white dark:text-[#FDE68A] dark:hover:bg-[#241D15]'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5 shrink-0" />
                  <span className="sr-only">शब्दार्थ</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsAutoScrolling(!isAutoScrolling)}
                  aria-label={isAutoScrolling ? 'स्वाध्याय रोकें' : 'स्वाध्याय प्रवाह शुरू करें'}
                  title={isAutoScrolling ? 'स्वाध्याय प्रवाह रोकें' : 'स्वाध्याय प्रवाह (स्वचालित पाठ)'}
                  className={`h-8 rounded-full inline-flex items-center justify-center shrink-0 transition-[min-width,background-color,color,padding] duration-200 cursor-pointer active:scale-95 ${
                    isAutoScrolling
                      ? 'min-w-[44px] px-3 bg-amber-600 text-white'
                      : 'w-8 bg-[#FEF08A] text-[#78350F]'
                  }`}
                >
                  {isAutoScrolling ? <Pause className="w-3.5 h-3.5 fill-current shrink-0" /> : <Play className="w-3.5 h-3.5 fill-current ml-0.5 shrink-0" />}
                  <span className="sr-only">{isAutoScrolling ? 'विराम' : 'स्वाध्याय'}</span>
                </button>
                <div className="h-4 w-px bg-amber-900/[0.1] shrink-0 mx-0.5" aria-hidden="true" />
                <VerseScrubberTrack
                  pads={filteredPads}
                  startIndex={streamStart}
                  streamLimit={streamLimit}
                  activePadId={activeMobileVerseKey}
                  sliderTestId="mobile-verse-slider"
                  minButtonWidthClass="min-w-[36px]"
                  textSizeClass="text-[11px]"
                  inactiveBtnClass="text-neutral-600"
                  onSelectPad={handleScrubberSelectPad}
                  onLoadMore={handleScrubberLoadMore}
                />
              </div>
            </div>
          ) : undefined
        }
        scriptureTitle={
          selectedAuthor
            ? selectedAuthor
            : displayedGranthas.find((g) => g.id === selectedGrantha)?.name || 'पद संग्रह'
        }
        chapterTitle={
          currentChapter
            ? currentChapter.name
            : activeHeaderIdx >= 0
            ? `पद ${activeHeaderIdx + 1}`
            : activeHeaderPad?.verseNumber
            ? `पद ${activeHeaderPad.verseNumber}`
            : undefined
        }
        progressLabel={
          filteredPads.length > 0 && activeHeaderIdx >= 0
            ? `${activeHeaderIdx + 1}/${filteredPads.length}`
            : undefined
        }
        onOpenSelector={() => {
          const targetCol = selectedPad?.collectionId;
          if (targetCol && selectedGrantha === 'all') {
            setSelectedGrantha(targetCol);
            SacredDatabase.fetchGranthaPadas(targetCol);
          }
          setIsMobileDrawerOpen(true);
        }}
        onToggleAppearance={handleToggleSettings}
        isAppearanceOpen={isSettingsOpen}
        isPlayingAudio={isPlaying && activePlayingPadId === selectedPad.id}
        onToggleAudio={() => onPlayPad(selectedPad)}
        hasAudio={true}
        onOpenSearch={onOpenSearch}
        isVisible={effectiveChromeVisible}
      />

      {/* Mobile Scripture, Pada & Author Bottom Sheet Selector */}
      <MobileScriptureDrawer
        isOpen={isMobileDrawerOpen}
        onClose={() => setIsMobileDrawerOpen(false)}
        title={
          drawerMode === 'padas'
            ? 'पद चयन (Select Verse)'
            : drawerMode === 'granthas'
            ? 'ग्रंथ संग्रह (Select Scripture)'
            : 'संत व रचयिता (Select Saint)'
        }
        subtitle={`${mobileDrawerItems.length} उपलब्ध`}
        categories={[
          {
            id: 'padas',
            label: `पद (${
              (selectedGrantha !== 'all'
                ? SacredDatabase.getPadasByGrantha(selectedGrantha).length
                : (selectedPad?.collectionId
                  ? SacredDatabase.getPadasByGrantha(selectedPad.collectionId).length
                  : displayedSidebarPads.length)) || filteredPads.length
            })`,
          },
          { id: 'granthas', label: `ग्रंथ (${allGranthas.length})` },
          { id: 'authors', label: `संत (${hierarchyAuthors.length})` },
        ]}
        activeCategory={drawerMode}
        onCategoryChange={(cat) => setDrawerMode(cat as any)}
        items={mobileDrawerItems}
        selectedId={selectedPad.id}
        onSelect={(id) => {
          if (drawerMode === 'granthas') {
            handleSelectGrantha(id);
            setDrawerMode('padas');
          } else if (drawerMode === 'authors') {
            handleSelectAuthor(id);
            setDrawerMode('padas');
          } else {
            const p = SacredDatabase.getPadById(id) || allPadas.find((item) => item.id === id);
            if (p) {
              handleSelectPad(p);
            }
          }
        }}
      />

      {/* ========================================================================= */}
      {/* 1. Serene Light Header & Spotlight Search Bar (Desktop Only: hidden md:flex) */}
      {/* ========================================================================= */}
      <div className="hidden md:flex mb-4 flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4 bg-white border border-neutral-200/80 shadow-2xs rounded-2xl p-4 sm:p-5">
        <div>
          <div className="font-serif text-xl sm:text-2xl text-[#0F172A] font-bold flex items-center gap-2 leading-tight">
            <BookOpen className="w-5 h-5 text-[#FACC15] shrink-0" />
            <span>श्री वृन्दावन रसिक पद्यावली व स्तोत्र</span>
          </div>
          <p className="text-xs text-[#64748B] font-medium mt-0.5">
            प्रामाणिक रसिक वाणी व स्तोत्र संग्रह ({filteredPads.length} पद उपलब्ध)
          </p>
        </div>

        {/* Search Input, Reading Controls & IAST Toggle */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full md:w-auto">
          <div className="relative flex items-center w-full sm:w-60 px-3 py-1.5 rounded-full bg-[#FAF8F5] border border-amber-900/10 focus-within:border-amber-400/80 focus-within:bg-white transition-colors duration-200">
            <Search className="w-3.5 h-3.5 text-amber-800/50 shrink-0 pointer-events-none transition-colors" />
            <input
              type="text"
              placeholder="Search pad, stotra, saint, raga..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-2 pr-6 bg-transparent text-[16px] sm:text-xs text-[#18181B] placeholder:text-neutral-500 outline-none border-none focus:outline-none focus:ring-0 focus:border-none ring-0 select-text"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-neutral-600 hover:text-neutral-900 rounded-full hover:bg-neutral-100 transition-colors cursor-pointer"
                title="Clear search"
                aria-label="Clear search"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
            {/* Reader Customizer Toggle Button */}
            <button
              ref={settingsToggleTopRef}
              type="button"
              data-reader-toggle="appearance"
              onClick={handleToggleSettings}
              className={`h-8 px-3 rounded-full text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${isSettingsOpen
                  ? 'bg-[#FEF08A] text-[#78350F] font-bold'
                  : 'bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#334155]'
                }`}
              title="Appearance & Typography Controls"
            >
              <SlidersHorizontal className={`w-3.5 h-3.5 ${isSettingsOpen ? 'text-[#78350F]' : 'text-[#64748B]'}`} />
              <span>Appearance</span>
            </button>

            {/* Braj Sacred Lexicon Button */}
            <button
              type="button"
              onClick={() => setIsGlossaryOpen(true)}
              className="h-8 px-3 rounded-full text-xs font-medium bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#334155] flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
              title="Braj Sacred Glossary (शब्दकोश)"
            >
              <BookOpenCheck className="w-3.5 h-3.5 text-[#CA8A04]" />
              <span>Lexicon</span>
            </button>

            {/* Pan-India Script Switcher */}
            <IndicScriptSwitcher />

            {/* IAST Transliteration Toggle */}
            <button
              type="button"
              onClick={handleToggleTransliteration}
              className={`h-8 px-3 rounded-full text-xs font-medium transition-colors cursor-pointer shrink-0 ${showTransliteration
                  ? 'bg-[#FEF08A] text-[#422006] font-bold vrind-on-gold'
                  : 'bg-[#F1F5F9] dark:bg-[#241D15] hover:bg-[#E2E8F0] dark:hover:bg-[#31281E] text-[#334155] dark:text-[#C4BCAE]'
                }`}
              title="Toggle IAST Roman Transliteration"
            >
              {showTransliteration ? 'IAST: On' : 'IAST: Off'}
            </button>

            {/* Distraction-Free Reading Mode Toggle */}
            <button
              type="button"
              onClick={() => setIsFocusReadingMode(!isFocusReadingMode)}
              className={`h-8 px-3.5 rounded-full text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${isFocusReadingMode
                  ? 'bg-[#FEF08A] text-[#422006] font-bold vrind-on-gold'
                  : 'bg-[#F1F5F9] dark:bg-[#241D15] hover:bg-[#E2E8F0] dark:hover:bg-[#31281E] text-[#334155] dark:text-[#C4BCAE]'
                }`}
              title="Distraction-Free Reading Mode"
            >
              <Wind className="w-3.5 h-3.5" />
              <span>{isFocusReadingMode ? 'Standard' : 'Focus'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* Interactive Typography & Devotional Ambiance Customizer Inline Drawer     */}
      {/* Desktop inline drawer when at top of reader (mobile & scrolled use floating card) */}
      {/* ========================================================================= */}
      <div
        className="hidden md:block w-full overflow-hidden transition-[height,opacity] duration-[340ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[height,opacity]"
        style={{
          height: isSettingsOpen && !isDesktopFloatingSettings ? `${drawerHeight}px` : '0px',
          opacity: isSettingsOpen && !isDesktopFloatingSettings ? 1 : 0,
          pointerEvents: isSettingsOpen && !isDesktopFloatingSettings ? 'auto' : 'none',
        }}
        aria-hidden={!isSettingsOpen || isDesktopFloatingSettings}
        inert={!isSettingsOpen || isDesktopFloatingSettings ? true : undefined}
      >
        <div ref={settingsTrayRef} className="pb-5">
          <ReaderAppearanceControls
            readerTheme={readerTheme}
            fontSize={fontSize}
            fontFamily={fontFamily}
            textAlign={textAlign}
            playbackPace={playbackPace}
            onSetReaderTheme={handleSetReaderTheme}
            onSetFontSize={handleSetFontSize}
            onSetFontFamily={handleSetFontFamily}
            onSetTextAlign={handleSetTextAlign}
            onSetPlaybackPace={handleSetPlaybackPace}
          />
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. Scripture Bridge & Category Filter Shelf                               */}
      {/* ========================================================================= */}
      {!isFocusReadingMode && (
        <div className="hidden md:block mb-5 space-y-2.5">
          {/* Scripture Category Filter Strip (रसिक वाणी, काव्य व छंद, धाम व लीला, संत व रचयिता) */}
          <div className="relative flex items-center gap-1.5 overflow-x-auto no-scrollbar p-1 bg-white/95 border border-neutral-200/80 shadow-2xs rounded-full text-xs">
            {/* Dynamic Elastic Sliding Indicator Bar */}
            {categoryPillStyle.ready && (
              <span
                aria-hidden="true"
                className="absolute top-1 bottom-1 rounded-full bg-[#FEF08A] pointer-events-none transition-[transform,width] duration-[340ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[transform,width] z-0 shadow-2xs"
                style={{
                  transform: `translate3d(${categoryPillStyle.left}px, 0, 0)`,
                  width: `${categoryPillStyle.width}px`,
                  left: 0,
                }}
              />
            )}

            {[
              { id: 'all' as GranthaCategory, label: 'समस्त संग्रह' },
              { id: 'rasik-vani' as GranthaCategory, label: 'रसिक वाणी' },
              { id: 'kavya' as GranthaCategory, label: 'काव्य व छंद' },
              { id: 'dham-leela' as GranthaCategory, label: 'धाम व लीला' },
              { id: 'authors' as GranthaCategory, label: 'संत व रचयिता' },
            ].map((cat) => {
              const isActive = granthaCategory === cat.id;
              const count =
                cat.id === 'all'
                  ? (allGranthas.length || 24)
                  : cat.id === 'authors'
                    ? (hierarchyAuthors.length || SacredDatabase.getAllSaints().length)
                    : (allGranthas.filter((g) => g.category === cat.id).length ||
                       (cat.id === 'rasik-vani' ? 16 : cat.id === 'kavya' ? 6 : cat.id === 'dham-leela' ? 2 : 0));
              const isCatLoading =
                cat.id === 'authors'
                  ? loadingAuthor
                  : Boolean(
                      loadingGranthaId &&
                        (cat.id === 'all' ||
                          allGranthas.some((g) => g.id === loadingGranthaId && g.category === cat.id))
                    );
              return (
                <button
                  key={cat.id}
                  ref={(el) => {
                    categoryRefs.current[cat.id] = el;
                  }}
                  type="button"
                  aria-busy={isCatLoading}
                  onClick={() => {
                    handleSelectCategory(cat.id);
                  }}
                  className={`relative z-10 flex-1 min-w-max justify-center px-3.5 sm:px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors duration-150 cursor-pointer select-none inline-flex items-center gap-1 ${isActive
                      ? categoryPillStyle.ready
                        ? 'text-[#18181B] font-bold vrind-on-gold'
                        : 'bg-[#FEF08A] text-[#18181B] font-bold shadow-2xs vrind-on-gold'
                      : 'text-[#64748B] hover:text-[#0F172A] hover:bg-neutral-100/50'
                    }`}
                >
                  {isCatLoading && <IOSSpinner size="xs" theme="amber" />}
                  <span>{cat.label}</span>
                  <span
                    className={`ml-0.5 text-[10px] font-mono font-bold ${isActive ? 'text-[#78350F]' : 'text-[#475569]'
                      }`}
                  >
                    ({count})
                  </span>
                </button>
              );
            })}
          </div>

          {/* Main Grantha / Author Segmented Pill Track */}
          <div className="relative flex items-center gap-1 overflow-x-auto no-scrollbar p-1 bg-white/95 border border-neutral-200/80 shadow-2xs rounded-full">
            {/* Dynamic Elastic Sliding Indicator Bar */}
            {granthaPillStyle.ready && (
              <span
                aria-hidden="true"
                className="absolute top-1 bottom-1 rounded-full bg-[#FEF08A] pointer-events-none transition-[transform,width] duration-[340ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[transform,width] z-0 shadow-2xs"
                style={{
                  transform: `translate3d(${granthaPillStyle.left}px, 0, 0)`,
                  width: `${granthaPillStyle.width}px`,
                  left: 0,
                }}
              />
            )}

            {granthaCategory === 'authors' ? (
              <>
                <button
                  ref={(el) => {
                    granthaRefs.current['all'] = el;
                  }}
                  type="button"
                  onClick={() => handleSelectAuthor(null)}
                  className={`relative z-10 flex-1 min-w-max justify-center px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors duration-150 cursor-pointer select-none inline-flex items-center gap-1.5 ${!selectedAuthor
                      ? granthaPillStyle.ready
                        ? 'text-[#18181B] font-bold vrind-on-gold'
                        : 'bg-[#FEF08A] text-[#18181B] font-bold shadow-2xs vrind-on-gold'
                      : 'text-[#64748B] hover:text-[#0F172A] hover:bg-neutral-100/50'
                    }`}
                >
                  <span>समस्त संत / रचयिता</span>
                  <span className={`text-[10px] font-mono ml-0.5 ${!selectedAuthor ? 'text-[#78350F] font-bold' : 'text-[#475569]'}`}>
                    ({hierarchyAuthors.length || SacredDatabase.getAllSaints().length})
                  </span>
                </button>
                {hierarchyAuthors.slice(0, 80).map((a) => {
                  const isActive = selectedAuthor === a.name;
                  const isAuthorLoading = loadingAuthor && isActive;
                  return (
                    <button
                      key={a.name}
                      ref={(el) => {
                        granthaRefs.current[a.name] = el;
                      }}
                      type="button"
                      aria-busy={isAuthorLoading}
                      onClick={() => handleSelectAuthor(a.name)}
                      className={`relative z-10 flex-1 min-w-max justify-center px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors duration-150 cursor-pointer select-none inline-flex items-center gap-1.5 ${isActive
                          ? granthaPillStyle.ready
                            ? 'text-[#18181B] font-bold vrind-on-gold'
                            : 'bg-[#FEF08A] text-[#18181B] font-bold shadow-2xs vrind-on-gold'
                          : 'text-[#64748B] hover:text-[#0F172A] hover:bg-neutral-100/50'
                        }`}
                    >
                      {isAuthorLoading && <IOSSpinner size="xs" theme="amber" />}
                      <span>{a.name}</span>
                      <span className={`ml-1 text-[10px] font-mono font-bold ${isActive ? 'text-[#78350F]' : 'text-[#475569]'}`}>
                        ({a.verseCount})
                      </span>
                    </button>
                  );
                })}
              </>
            ) : (
              <>
                <button
                  ref={(el) => {
                    granthaRefs.current['all'] = el;
                  }}
                  type="button"
                  onClick={() => handleSelectGrantha('all')}
                  className={`relative z-10 flex-1 min-w-max justify-center px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors duration-150 cursor-pointer select-none inline-flex items-center gap-1.5 ${selectedGrantha === 'all'
                      ? granthaPillStyle.ready
                        ? 'text-[#18181B] font-bold vrind-on-gold'
                        : 'bg-[#FEF08A] text-[#18181B] font-bold shadow-2xs vrind-on-gold'
                      : 'text-[#64748B] hover:text-[#0F172A] hover:bg-neutral-100/50'
                    }`}
                >
                  {loadingGranthaId === 'all' && <IOSSpinner size="xs" theme="amber" />}
                  <span>समस्त ग्रंथ</span>
                  <span className={`text-[10px] font-mono ml-0.5 ${selectedGrantha === 'all' ? 'text-[#78350F] font-bold' : 'text-[#475569]'}`}>
                    ({displayedGranthas.reduce((acc, g) => acc + g.count, 0) || allPadas.length})
                  </span>
                </button>
                {displayedGranthas.map((g) => {
                  const isActive = selectedGrantha === g.id;
                  const isLoadingThis = loadingGranthaId === g.id;
                  return (
                    <button
                      key={g.id}
                      ref={(el) => {
                        granthaRefs.current[g.id] = el;
                      }}
                      type="button"
                      onClick={() => handleSelectGrantha(g.id)}
                      className={`relative z-10 flex-1 min-w-max justify-center px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors duration-150 cursor-pointer select-none inline-flex items-center gap-1.5 ${isActive
                          ? granthaPillStyle.ready
                            ? 'text-[#18181B] font-bold vrind-on-gold'
                            : 'bg-[#FEF08A] text-[#18181B] font-bold shadow-2xs vrind-on-gold'
                          : 'text-[#64748B] hover:text-[#0F172A] hover:bg-neutral-100/50'
                        }`}
                    >
                      {isLoadingThis && <IOSSpinner size="xs" theme="amber" />}
                      <span>{g.name}</span>
                      <span className={`ml-1 text-[10px] font-mono font-bold ${isActive ? 'text-[#78350F]' : 'text-[#475569]'}`}>
                        ({g.count})
                      </span>
                    </button>
                  );
                })}
              </>
            )}
          </div>

          {/* Raga Sub-Filter Strip: Fluid Relative Sliding Transition */}
          <div
            className={`grid transition-[grid-template-rows,opacity,margin] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] overflow-hidden ${hasRagas
                ? 'grid-rows-[1fr] opacity-100 mt-1'
                : 'grid-rows-[0fr] opacity-0 mt-0 pointer-events-none'
              }`}
            aria-hidden={!hasRagas}
          >
            <div className="min-h-0 overflow-hidden">
              <div className="relative flex items-center gap-1 overflow-x-auto no-scrollbar text-xs px-2 py-0.5">
                <span className="text-[10px] font-mono font-bold text-[#92400E] uppercase tracking-wider shrink-0 mr-1 flex items-center gap-1">
                  <Music className="w-3 h-3 text-[#92400E]" />
                  राग:
                </span>

                {/* Dynamic Elastic Sliding Indicator Bar */}
                {ragaPillStyle.ready && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0.5 bottom-0.5 rounded-full bg-[#FEF08A] pointer-events-none transition-[transform,width] duration-[340ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[transform,width] z-0 shadow-2xs"
                    style={{
                      transform: `translate3d(${ragaPillStyle.left}px, 0, 0)`,
                      width: `${ragaPillStyle.width}px`,
                      left: 0,
                    }}
                  />
                )}

                <button
                  ref={(el) => {
                    ragaRefs.current['all'] = el;
                  }}
                  type="button"
                  tabIndex={hasRagas ? 0 : -1}
                  onClick={() => handleSelectRaga('all')}
                  className={`relative z-10 px-3 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap transition-colors duration-150 cursor-pointer select-none ${selectedRaga === 'all'
                      ? ragaPillStyle.ready
                        ? 'text-[#18181B] font-bold vrind-on-gold'
                        : 'bg-[#FEF08A] text-[#18181B] font-bold shadow-2xs vrind-on-gold'
                      : 'text-[#64748B] hover:text-[#0F172A] hover:bg-neutral-100/50'
                    }`}
                >
                  सभी राग
                </button>
                {renderedRagas.map((r) => {
                  const count = ragaCountMap.get(r) || 0;
                  const isActive = selectedRaga === r;
                  return (
                    <button
                      key={r}
                      ref={(el) => {
                        ragaRefs.current[r] = el;
                      }}
                      type="button"
                      tabIndex={hasRagas ? 0 : -1}
                      onClick={() => handleSelectRaga(r)}
                      className={`relative z-10 px-3 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap transition-colors duration-150 cursor-pointer select-none inline-flex items-center gap-1 ${isActive
                          ? ragaPillStyle.ready
                            ? 'text-[#18181B] font-bold vrind-on-gold'
                            : 'bg-[#FEF08A] text-[#18181B] font-bold shadow-2xs vrind-on-gold'
                          : 'text-[#64748B] hover:text-[#0F172A] hover:bg-neutral-100/50'
                        }`}
                    >
                      <span>{r}</span>
                      <span className={`ml-1 text-[9.5px] font-mono font-bold ${isActive ? 'text-[#78350F]' : 'text-[#475569]'}`}>
                        ({count})
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Horizontal Carousel (Deprecated in favor of full MobileScriptureDrawer Bottom Sheet) */}
      {!isFocusReadingMode && (
        <div className="hidden">
          {/* Dynamic Elastic Sliding Bouncy Indicator Bar */}
          {mobilePillStyle.ready && (
            <span
              aria-hidden="true"
              className="absolute top-0 bottom-1 rounded-full bg-[#FEF08A] pointer-events-none transition-[transform,width] duration-[340ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[transform,width] z-0"
              style={{
                transform: `translate3d(${mobilePillStyle.left}px, 0, 0)`,
                width: `${mobilePillStyle.width}px`,
                left: 0,
              }}
            />
          )}

          {filteredPads.slice(0, visibleCount).map((pad, idx) => {
            const isSelected = selectedPad.id === pad.id;
            return (
              <a
                key={pad.id}
                ref={(el) => {
                  mobilePadRefs.current[pad.id] = el;
                }}
                href={`/pad/${encodeURIComponent(pad.slug || pad.id)}`}
                onClick={(e) => {
                  if (!e.metaKey && !e.ctrlKey) {
                    e.preventDefault();
                    handleSelectPad(pad);
                  }
                }}
                className={`relative z-10 shrink-0 h-8 px-3 rounded-full transition-colors duration-200 cursor-pointer select-none flex items-center gap-1.5 text-xs no-underline ${isSelected
                    ? 'text-[#422006] font-bold vrind-on-gold'
                    : 'bg-white text-[#1E293B] hover:bg-[#F8FAFC] font-medium'
                  }`}
              >
                {loadingPadId === pad.id ? (
                  <IOSSpinner size="xs" theme="amber" />
                ) : (
                  <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full transition-colors ${isSelected ? 'bg-white/90 text-[#854D0E] font-bold' : 'bg-[#F1F5F9] text-[#64748B]'
                    }`}>
                    #{idx + 1}
                  </span>
                )}
                <span className="font-serif truncate max-w-[130px]">
                  {extractPurePadaTitle(pad.titleDevanagari).title}
                </span>
              </a>
            );
          })}
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. Main Responsive Devotional Desk / Distraction-Free Sanctuary            */}
      {/* ========================================================================= */}
      <div className={isFocusReadingMode ? 'w-full max-w-3xl mx-auto' : 'w-full md:flex md:items-start gap-5 sm:gap-6 lg:gap-6 2xl:gap-8'}>

        {/* ========================================================================= */}
        {/* Left Column: Expandable/Shrinkable Pada Index Catalog                     */}
        {/* ========================================================================= */}
        {!isFocusReadingMode && (
          <aside
            aria-label="पद सूची"
            className={`hidden md:block shrink-0 sticky top-20 sm:top-24 self-start transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isLeftCollapsed ? 'w-12' : 'w-[clamp(245px,24%,320px)]'
            }`}
          >
            {isLeftCollapsed ? (
              <div className={`${currentTheme.commentaryBg} rounded-3xl border ${currentTheme.borderColor} shadow-xs py-3 flex flex-col items-center gap-3`}>
                <button
                  type="button"
                  onClick={toggleLeftSidebar}
                  aria-expanded="false"
                  aria-label="पद सूची खोलें (Expand Pad Index Sidebar)"
                  title="पद सूची खोलें (Expand)"
                  className="w-8 h-8 rounded-full bg-[#FEF08A] hover:bg-[#FDE047] text-[#1C140D] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <PanelLeftOpen className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLeftCollapsed(false);
                    setTimeout(() => sidebarSearchInputRef.current?.focus(), 60);
                  }}
                  aria-label="पद खोजें"
                  title="पद खोजें"
                  className="w-8 h-8 rounded-full bg-white/90 hover:bg-amber-50 text-neutral-600 hover:text-amber-900 border border-amber-900/10 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
                <span className="text-[10px] font-mono font-bold text-[#92400E] bg-[#FAF7F0] px-1.5 py-0.5 rounded-full">
                  {displayedSidebarPads.length}
                </span>
                <span
                  className={`text-[11px] font-serif font-semibold ${currentTheme.metaColor} select-none tracking-wider py-1`}
                  style={{ writingMode: 'vertical-rl' }}
                >
                  रस पदावली
                </span>
              </div>
            ) : (
              <div className={`${currentTheme.commentaryBg} rounded-3xl border ${currentTheme.borderColor} shadow-xs overflow-hidden flex flex-col max-h-[calc(100vh-7.5rem)]`}>
                {/* Header with Active Scripture Name, Counter & Shrink Control */}
                <div className={`p-4 border-b ${currentTheme.borderColor} space-y-2.5`}>
                  <div className="flex items-center justify-between gap-1.5 text-xs">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <BookOpen className="w-3.5 h-3.5 text-[#FACC15] shrink-0" />
                      <span className={`font-serif font-bold ${currentTheme.titleColor} truncate`}>
                        {selectedAuthor
                          ? selectedAuthor
                          : selectedGrantha === 'all'
                          ? 'समस्त पावन ग्रंथ'
                          : allGranthas.find((g) => g.id === selectedGrantha)?.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold px-2 py-0.5 rounded-full bg-[#FAF7F0] text-[#92400E]">
                        {(loadingGranthaId || loadingAuthor) && <IOSSpinner size="xs" theme="amber" />}
                        <span>{displayedSidebarPads.length} पद</span>
                      </span>
                      <button
                        type="button"
                        onClick={toggleLeftSidebar}
                        aria-expanded="true"
                        aria-label="पद सूची संक्षिप्त करें (Shrink Pad Index Sidebar)"
                        title="संक्षिप्त करें (Shrink)"
                        className="w-6 h-6 rounded-full hover:bg-amber-900/10 text-neutral-500 hover:text-neutral-900 flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <PanelLeftClose className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                    {/* Instant In-Sidebar Quick Filter */}
                    <div className="relative flex items-center w-full px-3 py-1.5 rounded-full bg-[#FAF8F5] border border-amber-900/10 focus-within:border-amber-400/80 focus-within:bg-white transition-colors duration-200">
                      <Search className="w-3.5 h-3.5 text-amber-800/50 shrink-0 pointer-events-none transition-colors" />
                      <input
                        ref={sidebarSearchInputRef}
                        type="text"
                        value={sidebarQuery}
                        onChange={(e) => setSidebarQuery(e.target.value)}
                        placeholder="पद, टेक या संत खोजें..."
                      className="w-full pl-2 pr-6 bg-transparent text-[16px] sm:text-xs text-[#18181B] font-laila placeholder:text-neutral-500 placeholder:font-laila outline-none border-none focus:outline-none focus:ring-0 focus:border-none ring-0 select-text"
                    />
                    {sidebarQuery && (
                      <button
                        type="button"
                        onClick={() => setSidebarQuery('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-neutral-600 hover:text-neutral-900 rounded-full hover:bg-neutral-100 transition-colors cursor-pointer"
                        title="साफ़ करें"
                        aria-label="Clear search"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Unified Scannable List (Zero-overlap direct active state) */}
                <div className="relative flex-1 overflow-y-auto p-2 flex flex-col gap-1 custom-scroll">

                  {displayedSidebarPads.length === 0 ? (
                    (loadingGranthaId || loadingAuthor) ? (
                      <div role="status" aria-busy="true" className="p-8 flex flex-col items-center justify-center text-center space-y-2.5">
                        <IOSSpinner size="sm" theme="amber" />
                        <p className="text-xs font-serif font-semibold text-[#78350F] dark:text-[#FEF08A]">
                          ग्रंथ के पद संकलित हो रहे हैं...
                        </p>
                      </div>
                    ) : (
                    <div className="p-6 text-center text-xs text-[#475569] font-serif space-y-2.5">
                      <p>
                        {sidebarQuery || searchQuery
                          ? `कोई पद नहीं मिला ("${sidebarQuery || searchQuery}")`
                          : 'इस चयन में कोई पद उपलब्ध नहीं है'}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setSidebarQuery('');
                          setSelectedRaga('all');
                          setSelectedGrantha('all');
                          setGranthaCategory('all');
                          setSelectedAuthor(null);
                          lastFetchedAuthorKeyRef.current = null;
                          onSelectAuthorPropRef.current?.(null);
                        }}
                        className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#FEF08A] text-[#78350F] hover:bg-[#FDE047] cursor-pointer transition-colors"
                      >
                        सभी पद देखें (फ़िल्टर हटाएं)
                      </button>
                    </div>
                    )
                  ) : (
                    <>
                    {displayedSidebarPads.slice(0, visibleCount).map((pad, idx) => {
                      const isSelected = selectedPad.id === pad.id;
                      const isCurrentlyPlaying = activePlayingPadId === pad.id && isPlaying;
                      return (
                        <a
                          key={pad.id}
                          ref={(el) => {
                            sidebarItemRefs.current[pad.id] = el;
                          }}
                          href={`/pad/${encodeURIComponent(pad.slug || pad.id)}`}
                          onClick={(e) => {
                            if (!e.metaKey && !e.ctrlKey) {
                              e.preventDefault();
                              handleSelectPad(pad);
                            }
                          }}
                          className={`group relative z-10 px-3 py-2.5 rounded-2xl flex items-start gap-2.5 cursor-pointer select-none transition-colors duration-200 ease-out no-underline ${isSelected
                              ? 'bg-[#FEF08A] text-[#422006] font-semibold vrind-on-gold'
                              : 'hover:bg-amber-900/[0.06] dark:hover:bg-white/[0.07] text-[#18181B] dark:text-[#E7E0D3]'
                            }`}
                        >
                          {/* Compact Slim Index Number / Equalizer */}
                          <div className="w-7 shrink-0 pt-0.5 text-right font-mono text-xs select-none flex items-center justify-end">
                            {loadingPadId === pad.id ? (
                              <IOSSpinner size="xs" theme="amber" />
                            ) : isCurrentlyPlaying ? (
                              <div className="flex items-end justify-end gap-0.5 h-3">
                                <span className="w-0.5 rounded-full animate-apple-eq-1 bg-[#CA8A04]" />
                                <span className="w-0.5 rounded-full animate-apple-eq-2 bg-[#CA8A04]" />
                                <span className="w-0.5 rounded-full animate-apple-eq-3 bg-[#CA8A04]" />
                              </div>
                            ) : (
                              <span className={`px-1.5 py-0.5 rounded-md text-[10.5px] font-mono transition-colors ${isSelected ? 'bg-white/90 text-[#78350F] font-bold' : 'text-[#475569]'
                                }`}>
                                #{idx + 1}
                              </span>
                            )}
                          </div>

                          {/* Verse Title & Meta */}
                          <div className="min-w-0 flex-1">
                            <div className={`font-serif text-[13.5px] leading-snug break-words ${isSelected ? 'font-semibold text-[#18181B]' : 'font-medium text-neutral-800'}`}>
                              {extractPurePadaTitle(pad.titleDevanagari).title}
                            </div>
                            <div className="flex items-center gap-x-1.5 gap-y-0.5 text-xs mt-0.5 flex-wrap text-[#64748B] font-normal">
                              <span className="truncate font-normal">{pad.author}</span>
                              {pad.rag && (
                                <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                                  <span className={isSelected ? 'text-[#92400E]' : 'text-[#64748B]'}>•</span>
                                  <span className={`font-mono text-[11px] font-normal ${isSelected ? 'text-[#92400E]' : 'text-[#475569]'}`}>
                                    {pad.rag}
                                  </span>
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Minimal Play Button */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onPlayPad(pad);
                            }}
                            aria-label={`Play ${pad.titleDevanagari}`}
                            className={`w-7 h-7 rounded-full shrink-0 flex items-center justify-center transition-colors cursor-pointer ${isCurrentlyPlaying || isSelected
                                ? 'bg-[#FACC15] hover:bg-[#FDE047] text-[#18181B] font-bold'
                                : 'bg-[#FAF6EE] text-[#6E675F] hover:text-[#1C140D] hover:bg-[#EFE7D8]'
                              }`}
                          >
                            {isCurrentlyPlaying ? (
                              <Pause className="w-3 h-3 fill-current" />
                            ) : (
                              <Play className="w-3 h-3 ml-0.5 fill-current" />
                            )}
                          </button>
                        </a>
                      );
                    })}
                    {(loadingGranthaId || loadingAuthor) && (
                      <div role="status" aria-busy="true" className="px-3 py-2.5 mt-1 rounded-2xl bg-[#FAF8F4] dark:bg-[#221B14] border border-amber-900/10 flex items-center justify-center gap-2 text-xs font-serif text-[#78350F] dark:text-[#FEF08A]">
                        <IOSSpinner size="xs" theme="amber" />
                        <span>अवशेष पद लोड हो रहे हैं...</span>
                      </div>
                    )}
                    </>
                  )}

                  {visibleCount < displayedSidebarPads.length && (
                    <button
                      type="button"
                      onClick={() => setVisibleCount((c) => c + 30)}
                      className="w-full py-2.5 text-xs font-semibold text-neutral-600 hover:text-[#18181B] cursor-pointer border-t border-neutral-100 mt-1 font-serif"
                    >
                      और पद लोड करें ({displayedSidebarPads.length - visibleCount} शेष)...
                    </button>
                  )}
                </div>
              </div>
            )}
            </aside>
          )}

        {/* ========================================================================= */}
        {/* Center Column: Serene Editorial Reading Canvas                             */}
        {/* ========================================================================= */}
        <article
          id="reading-canvas-top"
          className={`scroll-mt-24 sm:scroll-mt-28 min-w-0 ${
            isFocusReadingMode
              ? `w-full dhyana-reader-canvas p-4 sm:p-10 min-h-[calc(100vh-8rem)] ${currentTheme.canvasBg} ${currentTheme.canvasText}`
              : `w-full md:flex-1 ${isLeftCollapsed && isRightCollapsed ? 'max-w-4xl mx-auto' : ''} rounded-2xl sm:rounded-3xl p-3 sm:p-8 xl:p-9 2xl:p-10 min-h-[calc(100vh-8rem)] ${currentTheme.canvasBg} ${currentTheme.canvasText}`
          }`}
        >
          {/* Chapter Hierarchy & Continuous Reading Mode Bar (Desktop only, mobile uses MobileReaderHeader) */}
          <div className="hidden sm:flex sm:flex-row sm:items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-[#FAF8F5] border border-amber-900/10 mb-6">
            {/* Left: Chapter / Adhyaya Selector & Scripture Identity */}
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-amber-100/80 flex items-center justify-center text-amber-800 shrink-0">
                <ScrollText className="w-3.5 h-3.5" />
              </div>

              {availableChapters.length > 1 ? (
                <div ref={chapterDropdownRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setIsChapterDropdownOpen(!isChapterDropdownOpen)}
                    className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-white hover:bg-neutral-50 border border-neutral-200/80 text-amber-950 flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
                  >
                    <span>{currentChapter ? currentChapter.name.replace(/\s*\([^)]*पद[^)]*\)/g, '').trim() : 'समस्त अध्याय'}</span>
                    <span className="text-[10px] text-amber-800 font-serif font-bold">
                      ({currentChapter ? `${formatDevanagariNumerals(currentChapter.verseCount)} पद` : `${formatDevanagariNumerals(availableChapters.reduce((acc, c) => acc + c.verseCount, 0))} पद`})
                    </span>
                    <ChevronDown className={`w-3.5 h-3.5 text-amber-800 transition-transform duration-200 ${isChapterDropdownOpen ? 'rotate-180' : ''}`} />
                  </button>

                  {isChapterDropdownRendered && (
                    <div
                      className={`absolute left-0 top-full mt-1.5 z-40 w-72 sm:w-80 max-h-80 overflow-y-auto bg-white rounded-2xl border border-neutral-200 shadow-xl p-1.5 space-y-1 origin-top-left ${
                        isChapterDropdownClosing ? 'popover-exit' : 'popover-enter'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          handleSelectChapter('all');
                          setIsChapterDropdownOpen(false);
                        }}
                        className={`w-full text-left px-3 py-2 rounded-[10px] text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${selectedChapter === 'all'
                            ? 'bg-[#FEF08A] text-[#422006] font-bold vrind-on-gold'
                            : 'hover:bg-neutral-100 text-neutral-700'
                          }`}
                      >
                        <span>समस्त अध्याय</span>
                        <span className="text-[10px] font-mono text-neutral-400">
                          ({availableChapters.reduce((acc, c) => acc + c.verseCount, 0)})
                        </span>
                      </button>
                      {availableChapters.map((ch) => (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => {
                            handleSelectChapter(ch.id);
                            setIsChapterDropdownOpen(false);
                          }}
                          className={`w-full text-left px-3 py-2 rounded-[10px] text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${selectedChapter === ch.id
                              ? 'bg-[#FEF08A] text-[#422006] font-bold vrind-on-gold'
                              : 'hover:bg-neutral-100 text-neutral-700'
                            }`}
                        >
                          <span className="truncate pr-2">{ch.name.replace(/\s*\([^)]*पद[^)]*\)/g, '').trim()}</span>
                          <span className="text-[10px] font-mono text-amber-800 font-bold shrink-0">
                            ({ch.verseCount} पद)
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-2 min-w-0 flex-wrap">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-amber-800 bg-amber-100/60 px-2 py-0.5 rounded-md">
                    पावन संग्रह
                  </span>
                  <span className="text-xs sm:text-sm font-serif font-bold text-neutral-900 truncate">
                    {selectedAuthor ? `संत: ${selectedAuthor}` : (displayedGranthas.find((g) => g.id === selectedGrantha)?.name || 'समस्त ग्रंथ')}
                  </span>
                  <span className="text-xs text-neutral-500 font-mono hidden md:inline">
                    • कुल {formatDevanagariNumerals(displayedSidebarPads.length || filteredPads.length)} पद संकलित
                  </span>
                </div>
              )}
              {(loadingGranthaId || loadingAuthor) && (
                <span role="status" aria-busy="true" className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FEF08A]/85 text-[#422006] vrind-on-gold text-[11px] font-serif font-semibold shrink-0">
                  <IOSSpinner size="xs" theme="amber" />
                  <span>संकलन लोड हो रहा है...</span>
                </span>
              )}
            </div>

            {/* Right: Reading Mode Toggle (अखंड पाठ vs एकल पद) with Dynamic Elastic Sliding Pill */}
            <div className="relative flex items-center p-1 bg-white/95 border border-neutral-200/80 shadow-2xs rounded-full text-xs shrink-0 self-start sm:self-auto select-none">
              {/* Dynamic Elastic Sliding Indicator Bar */}
              {modePillStyle.ready && (
                <span
                  aria-hidden="true"
                  className="absolute top-1 bottom-1 rounded-full bg-[#FEF08A] pointer-events-none transition-[transform,width] duration-[340ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[transform,width] z-0 shadow-2xs"
                  style={{
                    transform: `translate3d(${modePillStyle.left}px, 0, 0)`,
                    width: `${modePillStyle.width}px`,
                    left: 0,
                  }}
                />
              )}
              <button
                ref={(el) => {
                  modeRefs.current['continuous'] = el;
                }}
                type="button"
                onClick={() => handleSetReadingMode('continuous')}
                className={`relative z-10 px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors duration-150 cursor-pointer select-none ${readingMode === 'continuous'
                    ? 'text-[#18181B] font-bold vrind-on-gold'
                    : 'text-[#64748B] hover:text-[#0F172A] hover:bg-neutral-100/40'
                  }`}
              >
                <BookOpen className="w-3.5 h-3.5 text-amber-800" />
                <span>अखंड पाठ</span>
              </button>
              <button
                ref={(el) => {
                  modeRefs.current['single'] = el;
                }}
                type="button"
                onClick={() => handleSetReadingMode('single')}
                className={`relative z-10 px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors duration-150 cursor-pointer select-none ${readingMode === 'single'
                    ? 'text-[#18181B] font-bold vrind-on-gold'
                    : 'text-[#64748B] hover:text-[#0F172A] hover:bg-neutral-100/40'
                  }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-800" />
                <span>एकल पद</span>
              </button>
            </div>
          </div>

          {/* ========================================================================= */}
          {/* Saint / Grantha Editorial Overview Header (clean /sant & /grantha)      */}
          {/* ========================================================================= */}
          {entityLanding === 'saint' && selectedAuthor && (
            <EntityOverviewBanner
              mode="saint"
              saintName={selectedAuthor}
              samplePadas={filteredPads}
              onSelectPadSlug={onOpenPadPage}
            />
          )}
          {entityLanding === 'grantha' && selectedGrantha && selectedGrantha !== 'all' && !selectedAuthor && (
            <EntityOverviewBanner
              mode="grantha"
              granthaId={selectedGrantha}
              samplePadas={filteredPads}
              onSelectPadSlug={onOpenPadPage}
            />
          )}

          {/* ========================================================================= */}
          {/* MODE A: Continuous Reading Stream (अखंड पाठ)                               */}
          {/* ========================================================================= */}
          {readingMode === 'continuous' ? (
            <div className="space-y-5 sm:space-y-6">
              {/* Mobile Story Context Card (< md) */}
              <div className="md:hidden">
                <div className="rounded-[24px] bg-[#FAF8F4] p-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-full overflow-hidden bg-[#EFE7D8] shrink-0">
                      <img
                        src={getSaintPortrait({ name: authorName })}
                        alt={authorName}
                        className="w-full h-full object-cover object-top"
                        loading="eager"
                      />
                    </div>
                    <div className="min-w-0">
                      <h2 className="font-rozha text-base font-bold text-neutral-900 truncate leading-tight">
                        {currentChapter
                          ? currentChapter.name.replace(/\s*\([^)]*पद[^)]*\)/g, '').trim()
                          : (cleanTitle && cleanTitle !== granthaDisplayName.replace(/\s*\([^)]*\)/g, '').trim()
                              ? cleanTitle
                              : granthaDisplayName.replace(/\s*\([^)]*\)/g, '').trim())}
                      </h2>
                      <div className="text-[11px] font-serif text-amber-800 font-semibold truncate">
                        {authorName} • {formatDevanagariNumerals(filteredPads.length)} पद
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSetReadingMode('single')}
                    className="px-3 py-1.5 rounded-full bg-white text-[#78350F] text-[11px] font-serif font-bold shrink-0 shadow-2xs cursor-pointer"
                    title="एकल कार्ड ध्यान पठन"
                  >
                    एकल कार्ड
                  </button>
                </div>
              </div>

              {/* Mobile counting scrubber renders inside unified sticky MobileReaderHeader bottomSlot above */}

              {/* Header Title for Chapter Stream (Desktop Only - MobileReaderHeader provides top chrome on mobile) */}
              <div className={`hidden sm:flex pb-3 sm:pb-5 border-b ${currentTheme.borderColor} items-center justify-between gap-3 flex-wrap`}>
                <div>
                  <nav aria-label="पद्यावली पथ" className={`flex flex-wrap items-center gap-1.5 text-[11px] font-serif ${currentTheme.metaColor}`}>
                    <button
                      type="button"
                      onClick={() => handleSelectGrantha('all')}
                      className="hover:underline cursor-pointer opacity-80 hover:opacity-100"
                    >
                      पद्यावली संग्रह
                    </button>
                    <span aria-hidden="true" className="opacity-45">›</span>
                    <button
                      type="button"
                      onClick={() => handleSelectChapter('all')}
                      className="font-bold hover:underline cursor-pointer"
                    >
                      {granthaDisplayName}
                    </button>
                    {currentChapter && (
                      <>
                        <span aria-hidden="true" className="opacity-45">›</span>
                        <span className="font-semibold text-neutral-700">{currentChapter.name}</span>
                      </>
                    )}
                  </nav>
                  {entityLanding === 'saint' || (entityLanding === 'grantha' && selectedGrantha !== 'all' && !selectedAuthor) ? (
                    <h2 className={`${fontFamily === 'native' ? 'font-native' : 'font-rozha'} font-bold text-2xl sm:text-3xl lg:text-[34px] text-neutral-900 mt-1 tracking-wide leading-snug`}>
                      {currentChapter ? currentChapter.name : cleanTitle}
                    </h2>
                  ) : (
                    <h1 className={`${fontFamily === 'native' ? 'font-native' : 'font-rozha'} font-bold text-2xl sm:text-3xl lg:text-[34px] text-neutral-900 mt-1 tracking-wide leading-snug`}>
                      {currentChapter ? currentChapter.name : cleanTitle}
                    </h1>
                  )}
                  <p className="text-[11px] sm:text-xs text-neutral-500 font-serif mt-0.5 sm:mt-1">
                    {authorName} • {formatDevanagariNumerals(filteredPads.length)} पद
                  </p>
                </div>

                <div className="hidden sm:flex items-center gap-2">
                  <button
                    ref={settingsToggleBottomRef}
                    type="button"
                    data-reader-toggle="appearance"
                    onClick={handleToggleSettings}
                    className="h-8 px-3 rounded-full bg-white hover:bg-neutral-100 text-neutral-600 hover:text-neutral-900 border border-neutral-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>फ़ॉन्ट व शैली</span>
                  </button>
                </div>
              </div>

              {/* Sticky Minimal Cylindrical Floating Bar (Desktop & Tablet >= md — sits purely over card without dark rectangle veil) */}
              <div className="pad-action-bar hidden md:flex sticky top-[76px] lg:top-[84px] z-20 p-1.5 rounded-full bg-[#FAF8F4] dark:bg-[#191410] border border-amber-900/[0.12] dark:border-[#3A3024] items-center gap-1.5 max-w-full">
                <span className="pl-2.5 pr-1 text-[10.5px] font-mono font-bold text-[#92400E] shrink-0 tracking-wide">
                  पद क्रम
                </span>
                <VerseScrubberTrack
                  pads={filteredPads}
                  startIndex={streamStart}
                  streamLimit={streamLimit}
                  activePadId={activeMobileVerseKey}
                  sliderTestId="desktop-verse-slider"
                  minButtonWidthClass="min-w-[38px]"
                  textSizeClass="text-xs"
                  inactiveBtnClass="text-[#6E675F] dark:text-[#B8AE9F] hover:text-[#1C140D] dark:hover:text-[#F4EFE6] hover:bg-amber-900/[0.06] dark:hover:bg-white/[0.08]"
                  enableWheelHorizontalScroll={true}
                  showTitleTooltip={true}
                  onSelectPad={handleScrubberSelectPad}
                  onLoadMore={handleScrubberLoadMore}
                />

                {/* Minimal Bg-Related Controls */}
                <div className="h-4 w-px bg-amber-900/[0.1] shrink-0 mx-0.5" aria-hidden="true" />
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    data-reader-toggle="wordstudy"
                    onClick={handleToggleWordStudy}
                    className={`pad-action-btn h-7 px-3 rounded-full text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer select-none active:scale-95 ${
                      isWordStudyOpen
                        ? 'bg-[#1C140D] text-[#FEF08A]'
                        : 'text-[#78350F] hover:bg-white/80'
                    }`}
                    aria-label="ब्रज शब्दकोश अध्ययन (शब्दार्थ)"
                    title="ब्रज शब्दकोश अध्ययन (शब्दार्थ)"
                  >
                    <BookOpen className="w-3.5 h-3.5 shrink-0" />
                    <span className="pad-action-label">शब्दार्थ</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsAutoScrolling(!isAutoScrolling)}
                    className={`pad-action-btn h-7 px-3.5 rounded-full text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer select-none active:scale-95 ${
                      isAutoScrolling
                        ? 'bg-[#1C140D] text-[#FEF08A] font-bold'
                        : 'bg-[#FEF08A] hover:bg-[#FDE047] text-[#78350F] font-bold'
                    }`}
                    aria-label={isAutoScrolling ? 'स्वाध्याय प्रवाह रोकें' : 'स्वाध्याय प्रवाह शुरू करें'}
                    title={isAutoScrolling ? 'स्वाध्याय प्रवाह रोकें (विराम)' : 'स्वाध्याय प्रवाह (स्वचालित पाठ)'}
                  >
                    {isAutoScrolling ? <Pause className="w-3.5 h-3.5 fill-current shrink-0" /> : <Play className="w-3.5 h-3.5 fill-current ml-0.5 shrink-0" />}
                    <span key={isAutoScrolling ? 'pause' : 'play'} className="pad-action-label">{isAutoScrolling ? 'विराम' : 'प्रवाह'}</span>
                  </button>
                </div>
              </div>

              {/* Interactive Braj Word Study Tray (Desktop inline when at top; mobile & scrolled use floating card) */}
              <div ref={wordStudyAnchorRef} className={isWordStudyOpen && !isDesktopFloatingWordStudy ? 'hidden md:block mb-6 scroll-mt-44' : 'hidden md:block scroll-mt-44 -mt-6'}>
                {hasLoadedWordStudy && (
                  <div
                    className={`accordion-slide-container ${isWordStudyOpen && !isDesktopFloatingWordStudy ? 'is-open' : 'is-closed'}`}
                    aria-hidden={!isWordStudyOpen || isDesktopFloatingWordStudy}
                    inert={!isWordStudyOpen || isDesktopFloatingWordStudy ? true : undefined}
                  >
                    <div className="accordion-slide-content">
                      <div className="accordion-slide-card">
                        <Suspense fallback={null}>
                          <LazyBrajWordStudyPanel
                            verseText={activeStudyVerseText}
                            onClose={() => {
                              setIsWordStudyOpen(false);
                              setIsDesktopFloatingWordStudy(false);
                            }}
                          />
                        </Suspense>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Continuous Stream of Verses */}
              <div className="space-y-6 sm:space-y-8">
                {filteredPads.length === 0 ? (
                  (loadingGranthaId || loadingAuthor) ? (
                    <div className="py-20 text-center space-y-3">
                      <IOSSpinner size="md" theme="amber" />
                      <p className="font-serif font-bold text-base text-neutral-700">
                        पावन वाणी पाठ संकलित हो रहा है...
                      </p>
                    </div>
                  ) : (
                    <div className="py-16 px-4 text-center space-y-3 bg-[#FAF8F5] rounded-2xl border border-amber-900/10">
                      <p className="font-serif font-bold text-base text-neutral-800">
                        चयनित अध्याय या फ़िल्टर में पद संकलित हो रहे हैं
                      </p>
                      <p className="text-xs text-neutral-500 font-serif">
                        कृपया समस्त अध्याय चुनें अथवा पुनः प्रयास करें
                      </p>
                      <button
                        type="button"
                        onClick={() => handleSelectChapter('all')}
                        className="px-4 py-2 rounded-full bg-[#FEF08A] hover:bg-amber-300 text-neutral-900 font-bold text-xs cursor-pointer transition-colors"
                      >
                        समस्त अध्याय देखें
                      </button>
                    </div>
                  )
                ) : (
                  <>
                  {streamStart > 0 && (
                    <div className="py-2 text-center">
                      <button
                        type="button"
                        onClick={() => setStreamStart((prev) => Math.max(0, prev - 40))}
                        className="px-4 py-2 rounded-full bg-[#FAF8F4] hover:bg-[#FEF08A] text-[#78350F] font-serif font-bold text-xs cursor-pointer transition-colors border border-amber-900/10"
                      >
                        ↑ पिछले {formatDevanagariNumerals(Math.min(40, streamStart))} पद देखें ({formatDevanagariNumerals(streamStart)} पूर्व पद उपलब्ध)
                      </button>
                    </div>
                  )}
                  {filteredPads.slice(streamStart, streamLimit).map((pad, sliceIdx) => {
                    const pIdx = streamStart + sliceIdx;
                    const isPadPlaying = activePlayingPadId === pad.id && Boolean(isPlaying);
                    const isPadBookmarked = isPadIdBookmarked(pad);
                    const isPurportOpen = expandedPurportPadIds.has(pad.id);

                    return (
                      <div
                        key={pad.id}
                        id={`verse-stream-${pad.id}`}
                        data-active={selectedPad.id === pad.id ? 'true' : undefined}
                        onClick={(e) => {
                          if ((e.target as HTMLElement).closest('button, a')) return;
                          if (selectedPad.id !== pad.id || activeScrollerVerseIdRef.current !== pad.id) {
                            handleSelectPad(pad, { scroll: false });
                          }
                        }}
                        className={`pad-stream-card scroll-mt-32 lg:scroll-mt-40 p-3.5 sm:p-7 rounded-[18px] sm:rounded-2xl border-0 sm:border transition-colors duration-200 cursor-pointer focus:outline-none ${
                          selectedPad.id === pad.id
                            ? 'bg-[#FFFDF9] sm:border-amber-900/[0.12] shadow-[0_2px_12px_rgba(251,191,36,0.06)]'
                            : `${currentTheme.cardHoverBg} sm:border-transparent hover:sm:border-amber-900/[0.08]`
                        }`}
                      >
                        {/* Verse Header Line (Breathable 2-Row Metadata — Zero Crushed Truncation) */}
                        <div className={`flex flex-col sm:flex-row sm:items-center sm:justify-between pb-3 mb-3.5 border-b ${currentTheme.borderColor} gap-2.5`}>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
                            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-serif font-bold shrink-0 whitespace-nowrap ${
                              selectedPad.id === pad.id
                                ? 'bg-[#FEF08A] text-[#422006] vrind-on-gold'
                                : 'bg-amber-100/50 dark:bg-white/[0.06] text-amber-900 dark:text-[#FACC15]'
                            }`}>
                              ॥ पद {pIdx + 1} ॥
                            </span>
                            {pad.author && (
                              <span className={`text-[12.5px] font-serif font-bold ${currentTheme.titleColor}`}>
                                {pad.author}
                              </span>
                            )}
                            {pad.rag && (
                              <span className="text-[11.5px] text-[#B45309] dark:text-[#FACC15]/90 font-laila whitespace-nowrap">
                                · राग {pad.rag}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => onPlayPad(pad)}
                              aria-label={isPadPlaying ? `विराम करें — ${pad.titleDevanagari}` : `श्रवण करें — ${pad.titleDevanagari}`}
                              aria-pressed={isPadPlaying}
                              className="w-8 h-8 rounded-full bg-[#FEF08A] hover:bg-amber-300 text-[#422006] vrind-on-gold flex items-center justify-center cursor-pointer active:scale-95"
                              title={isPadPlaying ? 'विराम करें' : 'पावन वाणी श्रवण'}
                            >
                              {isPadPlaying ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current ml-0.5" />}
                            </button>
                            <button
                              type="button"
                              disabled={busyBookmarkPadId === pad.id}
                              aria-busy={busyBookmarkPadId === pad.id}
                              onClick={() => toggleUnifiedPadBookmark(pad, 0)}
                              className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-colors disabled:opacity-60 ${isPadBookmarked ? 'bg-[#FEF08A] text-[#422006] vrind-on-gold' : 'bg-[#FAF6EE] dark:bg-white/[0.06] text-neutral-600 dark:text-[#D6CCBE]'}`}
                              title="Bookmark Verse"
                            >
                              {busyBookmarkPadId === pad.id ? (
                                <IOSSpinner size="xs" theme="current" />
                              ) : (
                                <Bookmark className={`w-3.5 h-3.5 ${isPadBookmarked ? 'fill-current' : ''}`} />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => openShareStudioForPad(pad)}
                              className="w-8 h-8 rounded-full bg-[#FAF6EE] dark:bg-white/[0.06] text-emerald-700 dark:text-emerald-400 flex items-center justify-center cursor-pointer transition-colors"
                              title="चित्र (JPG) या संपूर्ण PDF साझा करें"
                            >
                              <Share2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleInlinePurport(pad.id)}
                              className={`h-8 px-3 rounded-full text-xs font-serif font-semibold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                                isPurportOpen
                                  ? 'bg-[#FEF08A] text-[#422006] vrind-on-gold font-bold'
                                  : 'bg-[#FAF6EE] dark:bg-white/[0.06] text-neutral-700 dark:text-[#E5DCCF]'
                              }`}
                            >
                              <Sparkles className="w-3 h-3" />
                              <span>भावार्थ ▾</span>
                            </button>
                          </div>
                        </div>

                        <PadStudioAudioStrip
                          padSlug={pad.slug || pad.id}
                          directOnly
                          compact
                          onOpenMusicHub={onOpenMusicHub}
                        />

                        {/* Inherently Distributed Devotional Verses & Inherent Meaning */}
                        {pad.verses && pad.verses.length > 0 && pad.verses[0]?.linesDevanagari?.length > 0 ? (() => {
                          const totalStanzas = pad.verses.length;
                          const liveStanzaIdx = resolveActiveStanzaIndex(audioSnap, pad.id, totalStanzas, pad);

                          return pad.verses.map((v, vIdx) => {
                            const isLiveStanza = liveStanzaIdx === vIdx;
                            return (
                              <div
                                key={vIdx}
                                id={`pad-${pad.id}-stanza-${vIdx}`}
                                onClick={() => {
                                  if (typeof window !== 'undefined' && window.getSelection()?.toString()) return;
                                  withNaadAcoustics((n) => n.playSwaraForLine(pad.rag, vIdx));
                                  if (audioSnap.padId === pad.id && audioSnap.mode !== 'idle') {
                                    seekPadToStanza(pad, vIdx, totalStanzas);
                                  }
                                }}
                                title="चरण स्पर्श कर राग स्वर सुनें"
                                className={`${vIdx > 0 ? 'mt-3' : ''} cursor-pointer rounded-[14px] transition-colors px-3 py-2.5 ${
                                  isLiveStanza ? 'bg-amber-500/[0.08] ring-1 ring-amber-500/25' : ''
                                }`}
                              >
                                <DevotionalVersePresenter
                                  lines={cleanVerseDisplayLines(v.linesDevanagari || [])}
                                  fontClass={fontClass}
                                  fontSize={fontSize}
                                  textAlignClass={textAlignClass}
                                  currentTheme={currentTheme}
                                  hideToolbar={true}
                                  script={indicScript}
                                  tamilSuperscripts={tamilSuperscripts}
                                />
                                {showTransliteration && (v.linesDevanagari?.length ?? 0) > 0 && (
                                  <div className={`space-y-1 pt-2 mt-2 ${textAlignClass}`}>
                                    {((v.linesTransliteration?.length ?? 0) > 0
                                      ? cleanVerseDisplayLines(v.linesTransliteration!)
                                      : cleanVerseDisplayLines(v.linesDevanagari).map((l) => transliterateDevanagari(l))
                                    ).map((tl, tlIdx) => (
                                      <p key={tlIdx} className={`${fontClass} italic text-xs sm:text-sm ${currentTheme.translitColor} leading-relaxed`}>
                                        {sanitizeSacredText(tl)}
                                      </p>
                                    ))}
                                  </div>
                                )}
                                {pad.verses.length > 1 && (
                                  <div className="flex items-center justify-center my-3 select-none">
                                    <span
                                      className={`${fontClass} font-bold text-xs tracking-widest transition-colors ${
                                        isLiveStanza
                                          ? 'px-2.5 py-0.5 rounded-full bg-amber-500/15 text-[#B45309] ring-1 ring-amber-500/25'
                                          : currentTheme.metaColor
                                      }`}
                                    >
                                      ॥ {formatNumeralsForScript(v.stanzaNumber || vIdx + 1, indicScript)} ॥
                                    </span>
                                  </div>
                                )}
                              </div>
                            );
                          });
                        })() : (
                          <div
                            ref={() => {
                              if (pad.collectionId && (!loadingGranthaId || loadingGranthaId === pad.collectionId)) {
                                SacredDatabase.fetchGranthaPadas(pad.collectionId);
                              } else if (pad.slug) {
                                SacredDatabase.fetchPadBySlug(pad.slug);
                              }
                            }}
                            className="py-6 flex flex-col items-center justify-center text-center space-y-2 select-none"
                          >
                            <IOSSpinner size="sm" theme="amber" />
                            <p className="font-serif text-xs text-neutral-500">
                              श्लोक संकलित हो रहा है...
                            </p>
                          </div>
                        )}

                        {/* Inline Purport Drawer */}
                        <InlinePurportCard pad={pad} isOpen={isPurportOpen} />
                      </div>
                    );
                  })}
                  </>
                )}
                {(loadingGranthaId || loadingAuthor) && filteredPads.length > 0 && (
                  <div role="status" aria-busy="true" className="py-6 flex items-center justify-center gap-2.5 text-xs font-serif text-[#78350F] dark:text-[#FEF08A] bg-[#FAF8F4] dark:bg-[#221B14] rounded-2xl border border-amber-900/10">
                    <IOSSpinner size="sm" theme="amber" />
                    <span>ग्रंथ के सभी पद संकलित हो रहे हैं...</span>
                  </div>
                )}
                {filteredPads.length > streamLimit && (
                  <div className="py-4 text-center">
                    <button
                      type="button"
                      onClick={() => setStreamLimit((prev) => Math.min(filteredPads.length, prev + 50))}
                      className="px-5 py-2.5 rounded-full bg-[#FEF08A] hover:bg-[#FDE047] text-[#78350F] font-bold text-xs cursor-pointer shadow-2xs font-serif transition-colors"
                    >
                      और {filteredPads.length - streamLimit} पद लोड करें...
                    </button>
                  </div>
                )}
              </div>

              {/* Bottom Chapter Completion / Advance Card */}
              {filteredPads.length > 0 && nextChapter && (
                <div className="mt-8 p-5 rounded-2xl bg-[#FAF8F5] border border-amber-900/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-center sm:text-left">
                  <div>
                    <span className="text-[10px] font-mono uppercase tracking-wider text-amber-800 font-bold">
                      वर्तमान अध्याय सम्पन्न • अगला अध्याय
                    </span>
                    <h4 className="text-base sm:text-lg font-serif font-bold text-neutral-900 mt-0.5">
                      {nextChapter.name}
                    </h4>
                    <p className="text-xs text-neutral-500">
                      कुल {nextChapter.verseCount} पावन पद / श्लोक
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSelectChapter(nextChapter.id)}
                    className="px-5 py-2.5 rounded-full bg-[#FEF08A] hover:bg-amber-300 text-[#18181B] font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-transform active:scale-95 shadow-2xs"
                  >
                    <span>अग्रिम अध्याय प्रारम्भ करें</span>
                    <ChevronRight className="w-4 h-4 text-neutral-900" />
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div>
              {/* Header Bar */}
              <div className={`pb-6 mb-7 border-b ${currentTheme.borderColor} space-y-4`}>
                {/* Top Meta Line & Bookmark */}
                <div className="flex items-center justify-between text-xs gap-2 flex-wrap">
                  <div className={`flex items-center gap-x-2 gap-y-1 flex-wrap ${currentTheme.metaColor} font-mono text-[11px] font-bold tracking-wider uppercase`}>
                    <span>{granthaDisplayName}</span>
                    {selectedPad.rag && (
                      <span className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
                        <span className="text-[#FACC15]">•</span>
                        <span>राग {selectedPad.rag}</span>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {/* Continuous Reading Mode Quick Switch (Always visible on mobile & desktop inside Single Card view) */}
                    <button
                      type="button"
                      onClick={() => handleSetReadingMode('continuous')}
                      title="सभी पदों को एक साथ अखंड पाठ में निरंतर पढ़ें"
                      className="h-7 px-3 rounded-full flex items-center gap-1.5 text-[11px] font-serif font-bold bg-[#FEF08A] hover:bg-[#FDE047] text-[#78350F] transition-colors cursor-pointer select-none"
                    >
                      <BookOpen className="w-3.5 h-3.5 shrink-0" />
                      <span>अखंड पाठ</span>
                    </button>
                    {/* Bookmark Button */}
                    <button
                      type="button"
                      disabled={busyBookmarkPadId === selectedPad.id}
                      aria-busy={busyBookmarkPadId === selectedPad.id}
                      onClick={handleToggleBookmark}
                      title={isBookmarked ? "Saved to Bookmarks" : "Save Pad to Bookmarks"}
                      className={`h-7 px-3 rounded-full flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer select-none disabled:opacity-60 ${isBookmarked
                          ? 'bg-[#FEF08A] text-[#78350F] font-bold'
                          : 'bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#475569]'
                        }`}
                    >
                      {busyBookmarkPadId === selectedPad.id ? (
                        <IOSSpinner size="xs" theme="current" />
                      ) : (
                        <Bookmark className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-[#CA8A04] text-[#CA8A04]' : ''}`} />
                      )}
                      <span className="text-[11px]">{isBookmarked ? 'संग्रहित' : 'बुकमार्क'}</span>
                    </button>
                  </div>
                </div>

                {/* Noble Headline & Author */}
                <div className={textAlign === 'center' ? 'text-center' : 'text-left'}>
                  <h1 className={`${fontFamily === 'native' ? 'font-native' : 'font-rozha'} font-bold leading-tight tracking-wide ${currentTheme.titleColor} ${fontSize === 'sm'
                      ? 'text-xl sm:text-2xl'
                      : fontSize === 'md'
                        ? 'text-2xl sm:text-3xl lg:text-[32px]'
                        : fontSize === 'lg'
                          ? 'text-3xl sm:text-4xl lg:text-[36px]'
                          : 'text-4xl sm:text-5xl lg:text-[40px]'
                    }`}>
                    {cleanTitle}
                  </h1>
                  <div className={`flex items-center gap-x-2 gap-y-1 text-sm ${currentTheme.metaColor} ${fontClass} font-normal mt-2 flex-wrap ${textAlign === 'center' ? 'justify-center' : 'justify-start'
                    }`}>
                    <span className={`${currentTheme.titleColor} font-semibold`}>{authorName}</span>
                    {granthaRef && (
                      <span className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
                        <span className="text-[#CA8A04]">•</span>
                        <span>{granthaRef}</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* Sleek Minimal Audio Player Pill (Warm Golden-Cream Sanctuary Bar) */}
                <div className="pad-action-bar p-3.5 sm:px-4 sm:py-3.5 rounded-2xl bg-[#FEF9C3] text-[#0F172A] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      disabled={isCurrentPadBuffering}
                      aria-busy={isCurrentPadBuffering}
                      onClick={() => onPlayPad(selectedPad)}
                      className="w-10 h-10 rounded-full bg-[#FACC15] hover:bg-[#FDE047] text-[#18181B] flex items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer font-bold disabled:opacity-75 disabled:cursor-wait"
                      aria-label={isCurrentPadBuffering ? 'Loading Audio' : isCurrentPadPlaying ? 'Pause Audio' : 'Play Audio'}
                    >
                      {isCurrentPadBuffering ? (
                        <IOSSpinner size="sm" theme="dark" />
                      ) : isCurrentPadPlaying ? (
                        <Pause className="w-4 h-4 fill-current" />
                      ) : (
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                      )}
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono uppercase tracking-wider text-[#B45309] font-bold">
                          {isCurrentPadBuffering ? 'ध्वनि तैयार हो रही है...' : isCurrentPadPlaying ? 'Now Playing' : 'Audio Shravan'}
                        </span>
                        <span className="px-1.5 py-0.5 rounded text-[9.5px] font-mono font-bold bg-[#FACC15] text-[#78350F]">
                          {playbackPace}
                        </span>
                        {isCurrentPadPlaying && (
                          <div className="flex items-end gap-0.5 h-2.5">
                            <span className="w-0.5 bg-[#CA8A04] rounded-full animate-apple-eq-1" />
                            <span className="w-0.5 bg-[#CA8A04] rounded-full animate-apple-eq-2" />
                            <span className="w-0.5 bg-[#CA8A04] rounded-full animate-apple-eq-3" />
                          </div>
                        )}
                      </div>
                      <p className="text-xs font-serif font-bold text-[#0F172A] truncate mt-0.5">
                        {cleanTitle} <span className="font-normal text-[#64748B]">• {selectedPad.rag || 'विभास'} ({playbackPace})</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleWhatsAppShare}
                      className="pad-action-btn h-8 px-3 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                      aria-label="व्हाट्सएप पर साझा करें"
                      title="व्हाट्सएप पर साझा करें"
                    >
                      <Share2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span className="pad-action-label">साझा करें</span>
                    </button>

                    <button
                      type="button"
                      data-reader-toggle="wordstudy"
                      onClick={() => {
                        setIsWordStudyOpen((v) => {
                          const next = !v;
                          if (next) {
                            setHasLoadedWordStudy(true);
                            setIsSettingsOpen(false);
                            setIsDesktopFloatingSettings(false);
                          }
                          return next;
                        });
                      }}
                      className={`pad-action-btn px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                        isWordStudyOpen
                          ? 'bg-[#1C140D] text-[#FEF08A]'
                          : 'bg-white hover:bg-white/80 text-[#78350F]'
                      }`}
                      aria-label="ब्रज शब्दकोश अध्ययन (शब्दार्थ)"
                      title="ब्रज शब्दकोश अध्ययन (शब्दार्थ)"
                    >
                      <BookOpen className="w-3.5 h-3.5 shrink-0" />
                      <span className="pad-action-label">शब्दार्थ</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleToggleSummary}
                      className="pad-action-btn px-3 py-1.5 rounded-full bg-white hover:bg-white/80 text-[#78350F] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                      aria-label={isSummaryOpen ? 'भाव संक्षेप छुपाएं' : 'भाव संक्षेप देखें'}
                      title={isSummaryOpen ? 'भाव संक्षेप छुपाएं' : 'भाव संक्षेप देखें'}
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#CA8A04] shrink-0" />
                      <span className="pad-action-label">
                        <span className="sm:hidden">{isSummaryOpen ? 'छुपाएं' : 'दिव्य सार'}</span>
                        <span className="hidden sm:inline">{isSummaryOpen ? 'भाव संक्षेप छुपाएं' : 'भाव संक्षेप देखें'}</span>
                      </span>
                    </button>

                    <button
                      ref={settingsToggleBottomRef}
                      type="button"
                      data-reader-toggle="appearance"
                      onClick={handleToggleSettings}
                      className="w-8 h-8 rounded-full bg-white hover:bg-white/80 text-[#64748B] hover:text-[#0F172A] flex items-center justify-center transition-colors cursor-pointer"
                      title="Typography & Ambiance Settings"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5 text-[#64748B]" />
                    </button>
                  </div>
                </div>
              </div>

              <PadStudioAudioStrip
                padSlug={selectedPad.slug || selectedPad.id}
                granthaId={selectedPad.collectionId}
                onOpenMusicHub={onOpenMusicHub}
              />

              {/* Collapsible Summary Card with Expert Measured Height Architecture */}
              <div
                className="w-full overflow-hidden transition-[height,opacity] duration-[340ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[height,opacity]"
                style={{
                  height: isSummaryOpen ? `${summaryHeight}px` : '0px',
                  opacity: isSummaryOpen ? 1 : 0,
                  pointerEvents: isSummaryOpen ? 'auto' : 'none',
                }}
                aria-hidden={!isSummaryOpen}
                inert={!isSummaryOpen ? true : undefined}
              >
                <div ref={summaryTrayRef} className="pb-7">
                  <div className={`native-drawer-surface ${currentTheme.bhavarthBg} border ${currentTheme.borderColor} rounded-2xl p-4 sm:p-5`}>
                    <div className={`flex items-center justify-between pb-2 mb-2 border-b ${currentTheme.borderColor}`}>
                      <div className={`flex items-center gap-1.5 text-xs font-bold ${currentTheme.titleColor} font-serif`}>
                        <Sparkles className="w-3.5 h-3.5 text-[#CA8A04]" />
                        <span>॥ दिव्य भाव संक्षेप एवं रस-गूढ़ार्थ ॥</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsSummaryOpen(false)}
                        className={`text-xs ${currentTheme.translitColor} hover:${currentTheme.lineColor} font-medium cursor-pointer`}
                      >
                        बंद करें ×
                      </button>
                    </div>
                    {isSummaryLoading && !summaryText ? (
                      <div className={`flex items-center gap-2 py-3 text-xs ${currentTheme.translitColor} font-medium min-h-[48px]`}>
                        <IOSSpinner size="xs" theme="amber" />
                        <span>प्रस्तुत किया जा रहा है...</span>
                      </div>
                    ) : (
                      <p className={`text-xs sm:text-sm font-devanagari ${currentTheme.bhavarthText} leading-relaxed break-words font-normal`}>
                        {summaryText ||
                          'श्री युगल रस का यह पावन पद अंतःकरण में असीम शांति और दिव्य प्रेम का संचार करता है।'}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Interactive Braj Word Study Tray (Desktop inline in single mode; mobile uses floating card) */}
              {hasLoadedWordStudy && selectedPad?.verses && (
                <div
                  className={`hidden md:block accordion-slide-container ${isWordStudyOpen ? 'is-open mb-6' : 'is-closed'}`}
                  aria-hidden={!isWordStudyOpen}
                  inert={!isWordStudyOpen ? true : undefined}
                >
                  <div className="accordion-slide-content">
                    <div className="accordion-slide-card">
                      <Suspense fallback={null}>
                        <LazyBrajWordStudyPanel
                          verseText={selectedPad.verses
                            .flatMap((v) => v.linesDevanagari || [])
                            .join(' ')}
                          onClose={() => setIsWordStudyOpen(false)}
                        />
                      </Suspense>
                    </div>
                  </div>
                </div>
              )}

              {/* Verses Stanza Block */}
              <div className="space-y-6 sm:space-y-8">
                {loadingGranthaId || loadingAuthor || (loadingPadId && (!selectedPad?.verses || selectedPad.verses.length === 0)) ? (
                  <div className="py-24 px-6 flex flex-col items-center justify-center text-center space-y-3 select-none">
                    <IOSSpinner size="lg" theme="amber" />
                    <p className="font-serif font-bold text-base sm:text-lg text-[#18181B]">
                      पावन ग्रंथ पाठ संकलित हो रहा है...
                    </p>
                    <p className="font-mono text-xs text-[#71717A]">
                      श्री वृन्दावन कृपा • निरंतरता संधान
                    </p>
                  </div>
                ) : !selectedPad?.verses || selectedPad.verses.length === 0 ? (
                  <div
                    role="status"
                    data-testid="padavali-empty-error"
                    className="my-6 rounded-[24px] bg-[#FAF8F4] dark:bg-[#1C1713] border border-amber-900/15 py-16 px-6 flex flex-col items-center justify-center text-center space-y-4"
                  >
                    <BookOpen className="w-8 h-8 text-amber-700/70" />
                    <div className="space-y-1.5 max-w-md">
                      <p className="font-serif font-bold text-base sm:text-lg text-[#18181B] dark:text-[#F5EFE6]">
                        {selectedPad ? 'पद पाठ अभी संकलित नहीं हो सका' : 'कोई पद उपलब्ध नहीं है'}
                      </p>
                      <p className="font-laila text-xs sm:text-sm text-[#57534E] dark:text-[#A8A29E]">
                        {padLoadError || 'नेटवर्क कनेक्शन जाँचें या पुनः प्रयास करें।'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isRetryingPadLoad}
                      aria-busy={isRetryingPadLoad}
                      onClick={async () => {
                        if (isRetryingPadLoad) return;
                        setIsRetryingPadLoad(true);
                        setPadLoadError(null);
                        try {
                          const targetSlug = selectedPad?.slug || selectedPad?.id;
                          if (targetSlug) {
                            const full = await SacredDatabase.fetchPadBySlug(targetSlug);
                            if (full && full.verses && full.verses.length > 0) {
                              setSelectedPad(full);
                              return;
                            }
                          }
                          if (selectedGrantha && selectedGrantha !== 'all') {
                            const loaded = await SacredDatabase.fetchGranthaPadas(selectedGrantha, targetSlug);
                            setAllPadas([...SacredDatabase.getAllPadas()]);
                            if (loaded.length > 0) {
                              setSelectedPad(loaded[0]);
                              return;
                            }
                          }
                          setPadLoadError('इस पद का पाठ अभी सर्वर से प्राप्त नहीं हो सका।');
                        } catch {
                          setPadLoadError('नेटवर्क या सर्वर त्रुटि के कारण लोड विफल रहा।');
                        } finally {
                          setIsRetryingPadLoad(false);
                        }
                      }}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#1C140D] text-[#FEF08A] dark:bg-[#FEF08A] dark:text-[#1C140D] text-xs font-serif font-bold cursor-pointer disabled:opacity-60 active:scale-95 transition-colors"
                    >
                      {isRetryingPadLoad ? (
                        <IOSSpinner size="xs" theme="amber" />
                      ) : (
                        <RotateCcw className="w-3.5 h-3.5" />
                      )}
                      <span>{isRetryingPadLoad ? 'पुनः लोड हो रहा है...' : 'पुनः प्रयास करें'}</span>
                    </button>
                  </div>
                ) : (
                  selectedPad.verses.map((verse, vIdx) => {
                    const isAudioTrackForSelected = selectedPadAudioStanzaIdx >= 0;
                    const effectiveStanzaIdx = isAudioTrackForSelected ? selectedPadAudioStanzaIdx : activeStanzaIndex;
                    const isStanzaActive = isFocusReadingMode
                      ? effectiveStanzaIdx === vIdx
                      : isAudioTrackForSelected && effectiveStanzaIdx === vIdx;
                    const isStanzaDimmed = isFocusReadingMode && activeStanzaIndex !== vIdx;
                    const totalStanzas = selectedPad.verses?.length || 0;

                    return (
                      <div
                        key={verse.stanzaNumber}
                        id={`stanza-${vIdx}`}
                        onClick={() => {
                          if (typeof window !== 'undefined' && window.getSelection()?.toString()) return;
                          setActiveStanzaIndex(vIdx);
                          if (audioSnap.padId === selectedPad.id && audioSnap.mode !== 'idle') {
                            seekPadToStanza(selectedPad, vIdx, totalStanzas);
                          }
                        }}
                        className={`p-5 sm:p-6 rounded-2xl transition-colors duration-200 cursor-pointer ${isStanzaActive
                            ? currentTheme.cardActiveBg
                            : isStanzaDimmed
                              ? 'opacity-40'
                              : currentTheme.cardHoverBg
                          }`}
                      >
                        {/* Stanza Utility Header: Stanza Number + Verse Copy Action */}
                        <div className={`flex items-center justify-between pb-2.5 mb-3 border-b ${currentTheme.borderColor}`}>
                          <span className={`text-xs font-mono font-bold ${currentTheme.metaColor} uppercase tracking-wider`}>
                            चरण {formatDevanagariNumerals(verse.stanzaNumber)}
                          </span>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCopyVerse(verse, vIdx);
                            }}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-medium ${currentTheme.translitColor} hover:${currentTheme.lineColor} hover:bg-black/5 flex items-center gap-1 cursor-pointer transition-colors`}
                            title="Copy verse stanza to clipboard"
                          >
                            {copiedStanzaIdx === vIdx ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                                <span className="text-emerald-700 font-semibold">प्रतिलिपि सफल ✓</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5 opacity-60" />
                                <span>प्रतिलिपि</span>
                              </>
                            )}
                          </button>
                        </div>

                        {/* Inherently Distributed Devanagari Verses Typography */}
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            if (typeof window !== 'undefined' && window.getSelection()?.toString()) return;
                            withNaadAcoustics((n) => n.playSwaraForLine(selectedPad.rag, vIdx));
                            setActiveStanzaIndex(vIdx);
                            if (audioSnap.padId === selectedPad.id && audioSnap.mode !== 'idle') {
                              seekPadToStanza(selectedPad, vIdx, totalStanzas);
                            }
                          }}
                          title="चरण स्पर्श कर राग स्वर सुनें"
                          className={`cursor-pointer rounded-[14px] transition-colors px-3.5 py-2.5 ${
                            isStanzaActive ? 'bg-amber-500/[0.08] ring-1 ring-amber-500/25' : ''
                          }`}
                        >
                          <DevotionalVersePresenter
                            lines={cleanVerseDisplayLines(verse.linesDevanagari || [])}
                            fontClass={fontClass}
                            fontSize={fontSize}
                            textAlignClass={textAlignClass}
                            currentTheme={currentTheme}
                            hideToolbar={true}
                            script={indicScript}
                            tamilSuperscripts={tamilSuperscripts}
                          />
                        </div>

                        {/* Simple Dignified Delimiter */}
                        <div className="flex items-center justify-center my-4 select-none">
                          <span className={`${fontClass} font-bold text-xs tracking-widest ${currentTheme.metaColor}`}>
                            ॥ {formatNumeralsForScript(verse.stanzaNumber, indicScript)} ॥
                          </span>
                        </div>

                        {/* Transliteration (Uses IAST lines or algorithmic Devanagari -> Roman fallback) */}
                        {showTransliteration && ((verse.linesTransliteration?.length ?? 0) > 0 || (verse.linesDevanagari?.length ?? 0) > 0) && (
                          <div className={`space-y-1 pt-2 border-t ${currentTheme.borderColor} mt-2.5 ${textAlignClass}`}>
                            {((verse.linesTransliteration?.length ?? 0) > 0
                              ? cleanVerseDisplayLines(verse.linesTransliteration!)
                              : cleanVerseDisplayLines(verse.linesDevanagari || []).map((l) => transliterateDevanagari(l))
                            ).map((line, lIdx) => (
                              <p key={lIdx} className={`${fontClass} italic ${currentTheme.translitColor} ${textAlignClass} ${fontSize === 'sm'
                                  ? 'text-[11px] sm:text-xs leading-relaxed'
                                  : fontSize === 'md'
                                    ? 'text-xs sm:text-sm leading-relaxed'
                                    : fontSize === 'lg'
                                      ? 'text-sm sm:text-base leading-relaxed'
                                      : 'text-base sm:text-lg leading-relaxed'
                                }`}>
                                {sanitizeSacredText(line)}
                              </p>
                            ))}
                          </div>
                        )}

                      </div>
                    );
                  }))}
              </div>

              {/* Relative Sticky Floating Continuity & Prev/Next Thumb Bar */}
              <FloatingEkalPaathBar
                onSwitchToContinuous={() => handleSetReadingMode('continuous')}
                hasPrev={hasPrev}
                hasNext={hasNext}
                prevHref={
                  hasPrev && filteredPads[currentIdx - 1]
                    ? `/pad/${encodeURIComponent(filteredPads[currentIdx - 1].slug || filteredPads[currentIdx - 1].id)}`
                    : undefined
                }
                nextHref={
                  hasNext && filteredPads[currentIdx + 1]
                    ? `/pad/${encodeURIComponent(filteredPads[currentIdx + 1].slug || filteredPads[currentIdx + 1].id)}`
                    : undefined
                }
                onPrev={handlePrevPad}
                onNext={handleNextPad}
                isChromeVisible={effectiveChromeVisible}
                isAudioDockOpen={isAudioDockOpen}
              />
            </div>
          )}

          {/* ========================================================================= */}
          {/* Multi-Dimensional Sacred Correlated Discovery Nexus                       */}
          {/* ========================================================================= */}
          {selectedPad && (
            <SacredDiscoveryShelf
              currentPad={selectedPad}
              onSelectPad={handleSelectPad}
            />
          )}

          {/* Sacred Colophon / End-of-Pad Dedication Flourish (soft mobile bottom breathing room above dock) */}
          <div className="mt-12 pt-8 pb-20 sm:pb-6 text-center select-none flex flex-col items-center justify-center space-y-2.5 border-t border-amber-900/10">
            <div className="flex items-center gap-2 text-amber-900/85 dark:text-amber-300/85 text-xs font-serif">
              <span className="w-8 h-px bg-amber-900/20" />
              <span>॥ श्रीराधा ॥</span>
              <span className="w-8 h-px bg-amber-900/20" />
            </div>
            <p className="text-[11px] font-serif text-neutral-600 dark:text-stone-400">
              श्री वृन्दावन रसिक वाणी • अखंड नित्य निकुंज रस
            </p>
            <div className="pt-2 flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="px-3.5 py-1.5 rounded-full text-xs font-serif bg-amber-50 hover:bg-amber-100/80 text-amber-900 border border-amber-200/60 cursor-pointer transition-colors"
              >
                ↑ शीर्ष पर जाएँ (Back to Top)
              </button>
              <button
                type="button"
                onClick={() => setIsMobileDrawerOpen(true)}
                className="sm:hidden px-3.5 py-1.5 rounded-full text-xs font-serif bg-[#FEF08A] hover:bg-[#FDE047] text-[#78350F] font-bold border border-amber-300/80 cursor-pointer transition-colors shadow-2xs"
              >
                अन्य पद चुनें (Select Verse)
              </button>
            </div>
          </div>
        </article>

        {/* ========================================================================= */}
        {/* Right Column: Dedicated Desktop Commentary Desk (Expand / Shrink)         */}
        {/* ========================================================================= */}
        {!isFocusReadingMode && filteredPads.length > 0 && (
          <aside
            aria-label="रसिक भावार्थ साइडबार"
            className={`hidden xl:block shrink-0 sticky top-20 sm:top-24 self-start transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isRightCollapsed ? 'w-12' : 'w-[clamp(255px,24%,325px)]'
            }`}
          >
            {isRightCollapsed ? (
              <div className={`${currentTheme.commentaryBg} rounded-2xl border ${currentTheme.borderColor} shadow-xs p-1.5 flex flex-col items-center gap-2`}>
                <button
                  type="button"
                  onClick={toggleRightSidebar}
                  aria-label="रसिक भावार्थ साइडबार विस्तारित करें (Expand Commentary Sidebar)"
                  aria-expanded="false"
                  title="भावार्थ व प्रसंग विस्तारित करें"
                  className={`w-9 h-9 rounded-[10px] ${currentTheme.cardHoverBg} ${currentTheme.titleColor} flex items-center justify-center transition-colors cursor-pointer shrink-0 border ${currentTheme.borderColor}`}
                >
                  <PanelRightOpen className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={toggleRightSidebar}
                  aria-label="रसिक आचार्य दर्शन खोलें"
                  title={selectedPad.author || 'वृन्दावन रसिक वाणी'}
                  className="w-9 h-9 rounded-[10px] overflow-hidden border border-amber-900/15 bg-[#1A120B] cursor-pointer shrink-0"
                >
                  <img
                    src={getSaintPortrait({ name: selectedPad.author || selectedPad.collectionId })}
                    alt={selectedPad.author || 'रसिक आचार्य'}
                    className="w-full h-full object-cover object-top"
                    loading="lazy"
                    decoding="async"
                  />
                </button>
                <div className={`w-6 h-px ${currentTheme.borderColor} border-t`} />
                <div className="flex flex-col items-center gap-1.5 py-1.5 select-none">
                  <Feather className="w-3.5 h-3.5 text-[#CA8A04]" />
                  <span className={`text-[10px] font-serif font-semibold ${currentTheme.metaColor} [writing-mode:vertical-rl] tracking-wider py-1`}>
                    भावार्थ व प्रसंग
                  </span>
                </div>
              </div>
            ) : (
              <div className="space-y-4 max-h-[calc(100vh-7.5rem)] overflow-y-auto custom-scroll pr-0.5">
                {/* Rasik Author & Temple Darshan Plate */}
                <div className={`${currentTheme.commentaryBg} rounded-3xl p-3.5 border ${currentTheme.borderColor} shadow-xs flex items-center justify-between gap-2.5`}>
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-14 h-16 rounded-[10px] overflow-hidden border border-amber-900/15 shrink-0 bg-[#1A120B]">
                      <img
                        src={getSaintPortrait({ name: selectedPad.author || selectedPad.collectionId })}
                        alt={selectedPad.author || 'रसिक आचार्य'}
                        className="w-full h-full object-cover object-top"
                        loading="lazy"
                        decoding="async"
                      />
                    </div>
                    <div className="min-w-0">
                      <span className={`text-[10px] uppercase tracking-wider font-mono font-semibold ${currentTheme.metaColor} block`}>
                        रसिक आचार्य व प्रसंग
                      </span>
                      <h4 className={`${fontClass} font-bold text-sm ${currentTheme.titleColor} truncate`}>
                        {selectedPad.author || 'वृन्दावन रसिक वाणी'}
                      </h4>
                      <div className={`text-[11px] ${currentTheme.metaColor} truncate`}>
                        {selectedPad.chapterName || selectedPad.rag || selectedPad.titleDevanagari}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={toggleRightSidebar}
                    aria-label="रसिक भावार्थ साइडबार संक्षिप्त करें (Shrink Commentary Sidebar)"
                    aria-expanded="true"
                    title="साइडबार संक्षिप्त करें (Shrink)"
                    className={`w-7 h-7 rounded-lg ${currentTheme.cardHoverBg} ${currentTheme.metaColor} hover:text-[#CA8A04] flex items-center justify-center transition-colors cursor-pointer shrink-0 self-start`}
                  >
                    <PanelRightClose className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Multi-Variation Contextual Darshan Gallery for Active Pad */}
                <SacredDarshanGallery
                  variations={resolveDarshanVariations(
                    {
                      granthaId: selectedPad.collectionId || selectedGrantha,
                      author: selectedPad.author,
                      raga: selectedPad.rag,
                      subtitle: selectedPad.titleDevanagari,
                      textSnippet: (selectedPad.verses || [])
                        .slice(0, 2)
                        .flatMap((v) => v.linesDevanagari || [])
                        .join(' '),
                      verseSeed: selectedPad.slug || selectedPad.id,
                    },
                    4
                  )}
                  entityTitle={extractPurePadaTitle(selectedPad.titleDevanagari).title || selectedPad.titleDevanagari}
                  entitySubtitle={selectedPad.author}
                  variant="sidebar"
                  eagerFirst={false}
                />

                <div className={`${currentTheme.commentaryBg} rounded-3xl p-5 border ${currentTheme.borderColor} shadow-xs transition-colors duration-300`}>
                  <div className={`flex items-center justify-between gap-2 pb-3 mb-3 border-b ${currentTheme.borderColor}`}>
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-7 h-7 rounded-lg bg-[#FAF7F0] flex items-center justify-center text-[#CA8A04] shrink-0">
                        <Feather className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className={`${fontClass} font-bold text-sm ${currentTheme.titleColor} truncate`}>
                          रसिक भावार्थ एवं गूढ़ार्थ
                        </h3>
                        <span className={`text-[10px] ${currentTheme.metaColor} font-mono font-semibold block truncate`}>
                          Rasik Commentary & Purport
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* AI Devotional Summary Card */}
                  <div className={`${currentTheme.bhavarthBg} border ${currentTheme.borderColor} rounded-2xl p-4 text-xs ${currentTheme.canvasText} leading-relaxed transition-colors shadow-xs space-y-2 mb-3`}>
                    <div className={`flex items-center gap-1.5 ${currentTheme.titleColor} font-serif font-bold text-xs`}>
                      <Sparkles className="w-3.5 h-3.5 text-[#CA8A04]" />
                      <span>दिव्य भाव संक्षेप एवं रस-गूढ़ार्थ</span>
                    </div>
                    {isSummaryLoading && !summaryText ? (
                      <div role="status" aria-busy="true" className={`flex items-center gap-2 py-2 text-xs ${currentTheme.translitColor} font-medium`}>
                        <IOSSpinner size="xs" theme="amber" />
                        <span>प्रस्तुत किया जा रहा है...</span>
                      </div>
                    ) : (
                      <p className={`text-xs leading-relaxed ${currentTheme.bhavarthText} font-devanagari font-normal`}>
                        {summaryText || 'श्री युगल रस का यह पावन पद अंतःकरण में असीम शांति और दिव्य प्रेम का संचार करता है।'}
                      </p>
                    )}
                  </div>

                  {/* Stanza Navigation List */}
                  <div className="space-y-1.5 max-h-[42vh] overflow-y-auto custom-scroll pr-1">
                    <span className={`text-[10px] font-mono font-bold ${currentTheme.metaColor} uppercase tracking-wider block mb-1`}>
                      चरण सूची • Stanza Navigation
                    </span>
                    {selectedPad.verses.map((v, vIdx) => {
                      const effectiveIdx = selectedPadAudioStanzaIdx >= 0 ? selectedPadAudioStanzaIdx : activeStanzaIndex;
                      const isActive = effectiveIdx === vIdx;
                      return (
                        <button
                          key={`${v.stanzaNumber}-${vIdx}`}
                          type="button"
                          onClick={() => {
                            setActiveStanzaIndex(vIdx);
                            if (audioSnap.padId === selectedPad.id && audioSnap.mode !== 'idle') {
                              seekPadToStanza(selectedPad, vIdx, selectedPad.verses.length);
                            } else {
                              const stanzaEl = document.getElementById(`stanza-${vIdx}`);
                              if (stanzaEl && typeof window !== 'undefined') {
                                const rect = stanzaEl.getBoundingClientRect();
                                const targetY = Math.max(0, rect.top + window.scrollY - (window.innerWidth >= 768 ? 140 : 150));
                                window.scrollTo({ top: targetY, behavior: 'smooth' });
                              }
                            }
                          }}
                          className={`w-full text-left px-3.5 py-2.5 rounded-full transition-colors duration-200 cursor-pointer flex items-center justify-between gap-2 ${isActive
                              ? 'bg-[#FEF08A] text-[#422006] vrind-on-gold font-bold'
                              : `${currentTheme.cardHoverBg} opacity-90 hover:opacity-100`
                            }`}
                        >
                          <span className={`text-xs font-mono font-semibold shrink-0 ${isActive ? 'text-[#422006]' : currentTheme.metaColor}`}>
                            चरण {formatDevanagariNumerals(v.stanzaNumber)}
                          </span>
                          <span className={`text-[11px] truncate max-w-[150px] font-devanagari ${isActive ? 'text-[#422006]' : currentTheme.titleColor}`}>
                            {v.linesDevanagari?.[0] || ''}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Luminous Sacred Footnote */}
                <div className={`${currentTheme.commentaryBg} border ${currentTheme.borderColor} rounded-2xl p-4 text-xs ${currentTheme.canvasText} leading-relaxed transition-colors shadow-xs`}>
                  <div className={`flex items-center gap-1.5 mb-1 ${currentTheme.titleColor} font-serif font-bold`}>
                    <Sparkles className="w-3.5 h-3.5 text-[#CA8A04]" />
                    <span>नित्य निकुंज विहार दर्शन</span>
                  </div>
                  <p className={`text-[11.5px] ${currentTheme.translitColor} font-devanagari`}>
                    श्री वृन्दावन धाम में प्रिया-प्रियतम की नित्य विहार लीला अखंड एवं नित्य-नूतन है। यहाँ प्रेम ही साधन है और प्रेम ही साध्य है।
                  </p>
                  <div className={`pt-2 mt-2 border-t ${currentTheme.borderColor} flex items-center justify-between text-[10px] ${currentTheme.metaColor} font-mono font-semibold`}>
                    <span>॥ अगाध निकुंज रस ॥</span>
                    <span>राधा कृपा कटाक्ष</span>
                  </div>
                </div>
              </div>
            )}
          </aside>
        )}

      </div>

      {/* ========================================================================= */}
      {/* Mobile Rasik Commentary Drawer (< xl) Portal                               */}
      {/* ========================================================================= */}
      {isCommentaryOpen && typeof document !== 'undefined' && createPortal(
        <div
          className={`xl:hidden fixed inset-0 z-[100] bg-black/45 flex items-end justify-center p-0 sm:p-4 transition-opacity ${isCommentaryClosing ? 'modal-backdrop-exit' : 'modal-backdrop-enter'
            }`}
          onClick={handleCloseCommentary}
        >
          <div
            className={`${currentTheme.commentaryBg} ${currentTheme.canvasText} rounded-t-[28px] sm:rounded-[28px] max-h-[85vh] w-full max-w-lg overflow-y-auto p-5 sm:p-6 space-y-4 relative pb-[max(1.75rem,env(safe-area-inset-bottom,1.75rem))] ${isCommentaryClosing ? 'sheet-exit' : 'sheet-enter'
              }`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* iOS Pull Handle on Mobile */}
            <div className="w-10 h-1 bg-neutral-300/60 rounded-full mx-auto -mt-1 mb-2 sm:hidden shrink-0" />

            <div className={`flex items-center justify-between pb-3 border-b ${currentTheme.borderColor}`}>
              <div className="flex items-center gap-2">
                <Feather className={`w-4 h-4 ${currentTheme.translitColor}`} />
                <h3 className={`font-semibold text-sm sm:text-base ${currentTheme.titleColor}`}>
                  Rasik Commentary & Purport (रसिक भावार्थ)
                </h3>
              </div>
              <button
                type="button"
                onClick={handleCloseCommentary}
                aria-label="Close commentary drawer"
                className={`w-8 h-8 rounded-full ${currentTheme.cardActiveBg} flex items-center justify-center ${currentTheme.titleColor} hover:opacity-80 cursor-pointer`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Featured Divine Devotional Summary Card */}
            <div className={`${currentTheme.bhavarthBg} border ${currentTheme.borderColor} p-4 rounded-2xl space-y-2`}>
              <div className={`flex items-center gap-1.5 text-xs font-bold ${currentTheme.titleColor}`}>
                <Sparkles className={`w-4 h-4 ${currentTheme.metaColor}`} />
                <span>दिव्य भाव संक्षेप एवं रस-गूढ़ार्थ</span>
              </div>
              {isSummaryLoading && !summaryText ? (
                <div role="status" aria-busy="true" className={`flex items-center gap-2 py-2 text-xs ${currentTheme.translitColor} font-medium min-h-[48px]`}>
                  <IOSSpinner size="xs" theme="amber" />
                  <span>प्रस्तुत किया जा रहा है...</span>
                </div>
              ) : (
                <p className={`text-xs sm:text-sm leading-relaxed ${currentTheme.bhavarthText} font-devanagari break-words font-normal`}>
                  {summaryText ||
                    'श्री युगल रस का यह पावन पद अंतःकरण में असीम शांति और दिव्य प्रेम का संचार करता है।'}
                </p>
              )}
            </div>

            {/* Nitya Nikunj Vihar Tattva Section */}
            <div className={`${currentTheme.cardActiveBg} border ${currentTheme.borderColor} ${currentTheme.canvasText} rounded-2xl p-4 sm:p-5`}>
              <span className={`text-[10.5px] ${currentTheme.metaColor} font-bold uppercase tracking-wider block mb-1.5 flex items-center gap-1.5 font-mono`}>
                <Sparkles className="w-3.5 h-3.5 text-[#CA8A04]" />
                नित्य निकुंज विहार दर्शन
              </span>
              <p className={`text-xs sm:text-sm leading-relaxed ${currentTheme.translitColor} font-normal`}>
                श्री वृन्दावन धाम में प्रिया-प्रियतम की नित्य विहार लीला अखंड एवं नित्य-नूतन है। यहाँ प्रेम ही साधन है और प्रेम ही साध्य है।
              </p>
            </div>

            {/* Dismiss Button */}
            <button
              type="button"
              onClick={handleCloseCommentary}
              className="w-full mt-2 py-3 rounded-2xl bg-neutral-100 hover:bg-neutral-200 text-[#18181B] text-xs font-bold uppercase tracking-wider cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>,
        document.body
      )}

      {/* ========================================================================= */}
      {/* Mobile & Desktop Braj Sacred Lexicon Sheet Modal Portal                    */}
      {/* ========================================================================= */}
      {isGlossaryOpen && typeof document !== 'undefined' && createPortal(
        <div
          className={`fixed inset-0 z-[100] bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4 transition-opacity ${isGlossaryClosing ? 'modal-backdrop-exit' : 'modal-backdrop-enter'
            }`}
          onClick={handleCloseGlossary}
        >
          <div
            className={`bg-white rounded-t-[28px] sm:rounded-[28px] max-h-[85vh] w-full max-w-lg flex flex-col relative text-[#18181B] shadow-2xl overflow-hidden ${isGlossaryClosing ? 'sheet-exit' : 'sheet-enter'
              }`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* iOS Pull Handle on Mobile */}
            <div className="w-10 h-1 bg-neutral-300 rounded-full mx-auto mt-2.5 mb-1 sm:hidden shrink-0" />

            {/* Fixed Header */}
            <div className="flex items-center justify-between px-5 sm:px-6 py-3 border-b border-neutral-100 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-full bg-amber-50 border border-amber-200/60 flex items-center justify-center text-amber-800 shrink-0">
                  <BookOpenCheck className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-serif font-bold text-sm sm:text-base text-[#18181B] truncate">
                    Rasik Braj Lexicon • Sacred Vocabulary
                  </h3>
                  <p className="text-[11px] text-[#71717A] truncate">
                    Essential devotional vocabulary of eternal Nikunj & Braj ras
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseGlossary}
                aria-label="Close glossary modal"
                className="w-8 h-8 rounded-full bg-neutral-100 flex items-center justify-center text-[#18181B] hover:bg-neutral-200 active:bg-neutral-300 cursor-pointer shrink-0 ml-2"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Content (Single scroll container with zero overlapping) */}
            <div className="flex-1 overflow-y-auto overscroll-contain px-5 sm:px-6 py-3.5 space-y-3">
              {SacredDatabase.getBrajGlossary().map((item, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-2xl bg-stone-50/80 border border-stone-200/50 shadow-2xs"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-serif font-bold text-sm text-[#18181B]">
                      {item.term}
                    </span>
                    <span className="text-[10px] font-mono text-neutral-600 bg-neutral-200/60 px-2 py-0.5 rounded-full font-semibold">
                      {item.transliteration}
                    </span>
                  </div>
                  <p className="text-xs text-[#18181B] mt-1.5 leading-relaxed font-serif">
                    {item.meaningDevanagari}
                  </p>
                  <div className="text-[10.5px] text-neutral-500 mt-2 pt-1.5 border-t border-neutral-200/60 font-serif italic">
                    Context: {item.context}
                  </div>
                </div>
              ))}
            </div>

            {/* Clean iOS Padded Footer Button */}
            <div className="px-5 sm:px-6 py-3 border-t border-neutral-100 bg-white/95 shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom,0.75rem))]">
              <button
                type="button"
                onClick={handleCloseGlossary}
                className="w-full py-2.5 rounded-xl bg-[#FAF8F5] hover:bg-stone-100 border border-amber-900/10 text-stone-800 text-xs font-serif font-bold cursor-pointer transition-colors"
              >
                बन्द करें (Close)
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Sacred Branded JPG & Full-Padavali PDF Share Studio */}
      {sharePayload && (
        <Suspense fallback={null}>
          <LazySacredShareStudioModal
            isOpen={Boolean(sharePayload)}
            onClose={() => setSharePayload(null)}
            payload={sharePayload}
          />
        </Suspense>
      )}
    </div>
  );
};
