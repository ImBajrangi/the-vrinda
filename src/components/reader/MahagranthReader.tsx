import React, { useState, useEffect, useMemo, useRef, useCallback, memo, lazy, Suspense } from 'react';
import {
  BookOpen,
  ChevronRight,
  ChevronLeft,
  Sparkles,
  Bookmark,
  Copy,
  Check,
  Search,
  Feather,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Maximize2,
  Minimize2,
  Languages,
  Share2,
  RotateCcw,
} from 'lucide-react';
import { transliterateDevanagari } from '../../utils/transliterate';
import { IndicScriptSwitcher } from '../common/IndicScriptSwitcher';
import { useIndicScript } from '../../hooks/useIndicScript';
import { formatNumeralsForScript, type IndicScriptId } from '../../utils/indicScript';
import { SacredDatabase } from '../../services/sacredDatabase';
import { useSidebarState } from '../../hooks/useSidebarState';
import { getEpicDarshanVisual, getEpicChapterVariations, getSaintPortrait } from '../../services/devotionalVisuals';
import { SacredDarshanGallery } from '../common/SacredDarshanGallery';
import { SacredPad, EpicIndexData } from '../../types/devotional';
import { DevotionalVersePresenter } from './DevotionalVersePresenter';
import { InlinePurportCard } from './InlinePurportCard';
import { formatDevanagariNumerals, getCachedBookmarks } from '../../services/cacheService';
import {
  bookmarkMatchesPadId,
  consumePendingPositionRestore,
  getBookmarksAsync,
  getBookmarksSync,
  peekPendingPositionRestore,
  saveReadingProgress,
  subscribeSanctuaryLibrary,
  type SacredBookmarkRecord,
} from '../../services/readingProgressService';
import { IOSSpinner, navigationProgress } from '../common/IOSActivityIndicator';
import { seo, getCanonicalOrigin } from '../../services/seoService';
import { MobileReaderHeader } from './MobileReaderHeader';
import { MobileScriptureDrawer } from './MobileScriptureDrawer';
import { useScrollDirection } from '../../hooks/useScrollDirection';
import { useSlidingIndicator } from '../../hooks/useSlidingIndicator';
import { normalizeEpicChapterSlug, REVERSE_KAND_MAP } from '../../utils/epicSlugs';
import { buildShlokaSeoMeta, extractShlokaHook } from '../../utils/shlokaMeta';
import { SacredDiscoveryShelf } from '../common/SacredDiscoveryShelf';
import { NITYA_DARSHAN_PLATES } from '../../utils/darshanPlates';
import { toFullAssetUrl } from '../../utils/thumbUrl';
import { DarshanLightboxModal } from '../common/DarshanLightboxModal';
import type { SacredSharePayload } from '../../utils/sacredShareRenderer';

const LazySacredShareStudioModal = lazy(() =>
  import('../common/SacredShareStudioModal').then((m) => ({ default: m.SacredShareStudioModal }))
);

interface MahagranthReaderProps {
  isActiveTab?: boolean;
  isChromeVisible?: boolean;
  initialGranthaId?: string;
  initialChapterId?: string;
  initialVerseId?: string;
  onSelectGrantha?: (granthaId: string) => void;
  onSwitchToPadavali?: () => void;
  onOpenSearch?: () => void;
}

const EPICS = [
  {
    id: 'valmiki-ramayana',
    name: 'श्रीमद् वाल्मीकि रामायण',
    shortName: 'वाल्मीकि रामायण',
    author: 'महर्षि वाल्मीकि',
    tag: 'आदिकाव्य',
    kandaLabel: 'काण्ड / सर्ग',
    chapterTerm: 'सर्ग',
    sectionTerm: 'काण्ड',
    verseTerm: 'श्लोक',
    color: '#047857',
    coverBg: 'linear-gradient(135deg, #064E3B 0%, #047857 50%, #0F766E 100%)',
    spineGlyph: 'ॐ',
    totalVerses: 14079,
    description: 'आदिकवि महर्षि वाल्मीकि प्रणीत प्रभु श्री राम के पावन चरित्र का अमर महाकाव्य'
  },
  {
    id: 'shrimad-bhagavatam',
    name: 'श्रीमद् भागवत महापुराण',
    shortName: 'श्रीमद्भागवत',
    author: 'महर्षि वेदव्यास',
    tag: 'अमलरस संहिता',
    kandaLabel: 'स्कन्ध / अध्याय',
    chapterTerm: 'अध्याय',
    sectionTerm: 'स्कन्ध',
    verseTerm: 'श्लोक',
    color: '#1E3A8A',
    coverBg: 'linear-gradient(135deg, #172554 0%, #1E40AF 50%, #1D4ED8 100%)',
    spineGlyph: 'श्री',
    totalVerses: 12301,
    description: 'परमहंस संहिता, श्रीकृष्ण लीलामृत एवं अमलरस की सर्वोच्च भागवती ज्ञानधारा'
  },
  {
    id: 'ramcharitmanas',
    name: 'श्री रामचरितमानस',
    shortName: 'रामचरितमानस',
    author: 'गोस्वामी तुलसीदास',
    tag: 'अवधी महाकाव्य',
    kandaLabel: 'काण्ड',
    chapterTerm: 'काण्ड',
    sectionTerm: 'काण्ड',
    verseTerm: 'दोहा / चौपाई',
    color: '#B45309',
    coverBg: 'linear-gradient(135deg, #78350F 0%, #B45309 50%, #D97706 100%)',
    spineGlyph: 'राम',
    totalVerses: 960,
    description: 'कलयुग तारक प्रभु श्री राम के पावन चरित्र का अवधी महाकाव्य'
  },
  {
    id: 'bhagavad-gita',
    name: 'श्रीमद्भगवद्गीता',
    shortName: 'भगवद्गीता',
    author: 'महर्षि वेदव्यास',
    tag: 'योगशास्त्र',
    kandaLabel: 'अध्याय',
    chapterTerm: 'अध्याय',
    sectionTerm: 'अध्याय',
    verseTerm: 'श्लोक',
    color: '#4C1D95',
    coverBg: 'linear-gradient(135deg, #2E1065 0%, #5B21B6 50%, #6D28D9 100%)',
    spineGlyph: 'गीत',
    totalVerses: 658,
    description: 'कुरुक्षेत्र के समरांगण में योगेश्वर श्रीकृष्ण द्वारा अर्जुन को दिया गया आत्मज्ञान'
  },
  {
    id: 'durga-saptashati',
    name: 'श्री दुर्गा सप्तशती',
    shortName: 'दुर्गा सप्तशती',
    author: 'महर्षि मार्कण्डेय',
    tag: 'चण्डी पाठ',
    kandaLabel: 'अध्याय',
    chapterTerm: 'अध्याय',
    sectionTerm: 'अध्याय',
    verseTerm: 'श्लोक',
    color: '#991B1B',
    coverBg: 'linear-gradient(135deg, #7F1D1D 0%, #B91C1C 50%, #DC2626 100%)',
    spineGlyph: 'माँ',
    totalVerses: 555,
    description: 'मार्कण्डेय पुराणान्तर्गत आदिशक्ति माँ भगवती के प्राकट्य व महात्म्य की पवित्र सप्तशती'
  }
];

interface EpicShlokaCardProps {
  pad: SacredPad;
  index: number;
  selectedGranthaId: string;
  selectedChapterId: string;
  verseTerm: string;
  fontSize: 'sm' | 'md' | 'lg' | 'xl';
  showRoman: boolean;
  indicScript: IndicScriptId;
  tamilSuperscripts: boolean;
  isActive: boolean;
  isBookmarked: boolean;
  isPurportOpen: boolean;
  isCopied: boolean;
  onFocusVerse: (padId: string) => void;
  onOpenShlokaPage: (pad: SacredPad) => void;
  onCopyPad: (pad: SacredPad) => void;
  onSharePad: (pad: SacredPad) => void;
  onToggleBookmark: (padId: string) => void;
  onTogglePurport: (padId: string) => void;
}

// Empty static style avoids Android Blink paint-discard blanking on long chapters while preserving scroll stability
const STREAM_CARD_CONTAIN_STYLE: React.CSSProperties = {};

const EpicShlokaCard = memo<EpicShlokaCardProps>(({
  pad,
  index,
  selectedGranthaId,
  selectedChapterId,
  verseTerm,
  fontSize,
  showRoman,
  indicScript,
  tamilSuperscripts,
  isActive,
  isBookmarked,
  isPurportOpen,
  isCopied,
  onFocusVerse,
  onOpenShlokaPage,
  onCopyPad,
  onSharePad,
  onToggleBookmark,
  onTogglePurport,
}) => {
  return (
    <div
      id={`shloka-${pad.id}`}
      data-active={isActive ? 'true' : undefined}
      onClick={() => onFocusVerse(pad.id)}
      style={STREAM_CARD_CONTAIN_STYLE}
      className={`pad-stream-card scroll-mt-28 p-3.5 sm:p-6 rounded-[18px] sm:rounded-[20px] border-0 sm:border transition-colors duration-200 space-y-4 cursor-pointer select-text focus:outline-none ${
        isActive
          ? 'bg-[#FFFDF9] sm:border-amber-900/[0.12] shadow-[0_2px_12px_rgba(251,191,36,0.06)]'
          : 'bg-white sm:bg-[#FAF8F5]/60 hover:bg-[#FAF8F5] sm:border-transparent hover:sm:border-amber-900/[0.08] shadow-2xs sm:shadow-none'
      }`}
    >
      {/* Verse Meta Header */}
      <div className="flex items-center justify-between pb-2.5 border-b border-amber-900/10 gap-2 flex-nowrap text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span className={`px-2.5 py-0.5 rounded-[6px] font-serif font-bold text-xs transition-colors shrink-0 ${
            isActive
              ? 'bg-amber-100 text-amber-950 border border-amber-300/60 shadow-2xs'
              : 'bg-amber-100/40 text-amber-900 border border-amber-200/40'
          }`}>
            ॥ {verseTerm} {formatDevanagariNumerals(pad.verseNumber || index + 1)} ॥
          </span>
          <a
            href={`/grantha/${encodeURIComponent(selectedGranthaId)}/${encodeURIComponent(selectedChapterId)}/${encodeURIComponent((pad.slug || pad.id || '').trim())}`}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onOpenShlokaPage(pad);
            }}
            className="font-serif font-semibold text-neutral-800 hover:text-amber-800 text-xs sm:text-sm hidden sm:inline truncate max-w-xs no-underline"
            title={pad.titleDevanagari}
          >
            {extractShlokaHook(pad.verses?.[0]?.linesDevanagari, pad.titleDevanagari, 52)}
          </a>
        </div>

        {/* Utility Action Buttons */}
        <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => onCopyPad(pad)}
            className="w-7 h-7 rounded-full bg-white hover:bg-neutral-100 text-neutral-600 flex items-center justify-center cursor-pointer transition-colors shadow-2xs"
            title="श्लोक प्रतिलिपि करें"
          >
            {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => onSharePad(pad)}
            className="w-7 h-7 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200/60 flex items-center justify-center cursor-pointer transition-colors shadow-2xs"
            title="चित्र (JPG) या संपूर्ण अध्याय PDF साझा करें"
          >
            <Share2 className="w-3.5 h-3.5 text-emerald-700" />
          </button>
          <button
            type="button"
            onClick={() => onToggleBookmark(pad.id)}
            className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer transition-colors shadow-2xs ${
              isBookmarked ? 'bg-[#FEF08A] text-[#78350F]' : 'bg-white hover:bg-neutral-100 text-neutral-600'
            }`}
            title="बुकमार्क करें"
          >
            <Bookmark className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-[#CA8A04] text-[#CA8A04]' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => onTogglePurport(pad.id)}
            className={`px-2.5 py-1 rounded-full text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors shadow-2xs ${
              isPurportOpen ? 'bg-amber-200 text-amber-950 font-bold' : 'bg-white hover:bg-amber-100/70 text-amber-900 border border-amber-200/60'
            }`}
          >
            <Sparkles className="w-3 h-3 text-amber-700 shrink-0" />
            <span className="whitespace-nowrap">भावार्थ ▾</span>
          </button>
        </div>
      </div>

      {/* Verse Typography Presentation */}
      {pad.verses && pad.verses.length > 0 && pad.verses[0]?.linesDevanagari?.length > 0 ? (
        pad.verses.map((v, vIdx) => (
          <div key={vIdx} className={vIdx > 0 ? 'mt-4 pt-3 border-t border-amber-900/10' : ''}>
            <DevotionalVersePresenter
              lines={v.linesDevanagari}
              fontClass="font-laila"
              fontSize={fontSize}
              textAlignClass="text-center"
              variant="shloka"
              currentTheme={{
                lineColor: 'text-[#18181B]',
                titleColor: 'text-[#78350F]',
                metaColor: 'text-[#92400E]'
              }}
              hideToolbar={true}
              script={indicScript}
              tamilSuperscripts={tamilSuperscripts}
            />
            {showRoman && (v.linesDevanagari?.length ?? 0) > 0 && (
              <div className="mt-2.5 pt-2 text-center space-y-1 text-xs sm:text-sm font-serif italic text-neutral-600">
                {((v.linesTransliteration?.length ?? 0) > 0
                  ? v.linesTransliteration!
                  : v.linesDevanagari.map((l) => transliterateDevanagari(l))
                ).map((rl, rIdx) => (
                  <p key={rIdx}>{rl}</p>
                ))}
              </div>
            )}
            {pad.verses.length > 1 && (
              <div className="flex items-center justify-center my-3 select-none">
                <span className="font-serif font-bold text-xs tracking-widest text-[#92400E]">
                  ॥ {formatNumeralsForScript(v.stanzaNumber || vIdx + 1, indicScript)} ॥
                </span>
              </div>
            )}
          </div>
        ))
      ) : (
        <div className="py-4 flex flex-col items-center justify-center text-center space-y-1 select-none">
          <IOSSpinner size="xs" theme="amber" />
          <p className="font-serif text-xs text-neutral-500">श्लोक संकलित हो रहा है...</p>
        </div>
      )}

      {/* Conditionally Mounted Inline Purport Drawer (Zero Closed-Card Overhead) */}
      {isPurportOpen && <InlinePurportCard pad={pad} isOpen={true} />}
    </div>
  );
});
EpicShlokaCard.displayName = 'EpicShlokaCard';

export const MahagranthReader: React.FC<MahagranthReaderProps> = ({
  isActiveTab = true,
  isChromeVisible,
  initialGranthaId = 'valmiki-ramayana',
  initialChapterId,
  initialVerseId,
  onSelectGrantha,
  onSwitchToPadavali: _onSwitchToPadavali,
  onOpenSearch: _onOpenSearch,
}) => {
  const [selectedGranthaId, setSelectedGranthaId] = useState<string>(initialGranthaId);
  const [loadingGranthaId, setLoadingGranthaId] = useState<string | null>(null);
  const [epicIndex, setEpicIndex] = useState<EpicIndexData | null>(null);
  const [loadingIndex, setLoadingIndex] = useState<boolean>(true);

  const [selectedChapterId, setSelectedChapterId] = useState<string>('');
  const [chapterPadas, setChapterPadas] = useState<SacredPad[]>([]);
  const [loadingChapter, setLoadingChapter] = useState<boolean>(false);
  const [chapterError, setChapterError] = useState<string | null>(null);
  const [isRetryingChapter, setIsRetryingChapter] = useState<boolean>(false);
  const [activeVerseId, setActiveVerseId] = useState<string>('');
  const [verseRenderLimit, setVerseRenderLimit] = useState<number>(30);
  const [focusedShlokaSlug, setFocusedShlokaSlug] = useState<string | null>(initialVerseId || null);

  useEffect(() => {
    setFocusedShlokaSlug(initialVerseId || null);
    const activeLoadedChapter = chapterPadas[0]?.chapterId;
    const expectedChapter = initialChapterId ? normalizeEpicChapterSlug(selectedGranthaId, initialChapterId) : selectedChapterId;
    if (
      initialVerseId &&
      chapterPadas.length > 0 &&
      (!expectedChapter || !activeLoadedChapter || activeLoadedChapter === expectedChapter)
    ) {
      const cleanV = decodeURIComponent(initialVerseId).trim().toLowerCase();
      const vIdx = chapterPadas.findIndex(
        (p) =>
          p.id.toLowerCase() === cleanV ||
          (p.slug && p.slug.toLowerCase() === cleanV) ||
          (p.verseNumber && (cleanV.endsWith(`-shlok-${p.verseNumber}`) || cleanV.endsWith(`-doha-${p.verseNumber}`)))
      );
      if (vIdx >= 0) {
        setActiveVerseId(chapterPadas[vIdx].id);
        setVerseRenderLimit((prev) => Math.max(prev, vIdx + 16));
        pendingEpicScrollIdRef.current = chapterPadas[vIdx].id;
      }
    }
  }, [initialVerseId, initialChapterId, selectedGranthaId, selectedChapterId, chapterPadas]);
  const activeVerseIdRef = useRef<string>(activeVerseId);
  activeVerseIdRef.current = activeVerseId;
  const loadedChapterKeyRef = useRef<string>('');
  const streamSentinelRef = useRef<HTMLDivElement | null>(null);
  const shlokaGridContainerRef = useRef<HTMLDivElement | null>(null);
  const pendingEpicScrollIdRef = useRef<string | null>(null);
  const isProgrammaticEpicScrollRef = useRef<boolean>(false);
  const epicScrollTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState<boolean>(false);
  const [isMobileAppearanceOpen, setIsMobileAppearanceOpen] = useState<boolean>(false);
  const { showChrome } = useScrollDirection();

  const [tocFilterSection, setTocFilterSection] = useState<string>('all');
  const [chapterSearchQuery, setChapterSearchQuery] = useState<string>('');
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [activePurportId, setActivePurportId] = useState<string | null>(null);
  const [bookmarkRecords, setBookmarkRecords] = useState<SacredBookmarkRecord[]>(() => getBookmarksSync());
  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>(() => getBookmarksSync().map((r) => r.id));
  const { script: indicScript, tamilSuperscripts } = useIndicScript();
  const [fontSize, setFontSize] = useState<'sm' | 'md' | 'lg' | 'xl'>('md');
  const [showRoman, setShowRoman] = useState<boolean>(false);
  const [paperTone, setPaperTone] = useState<'porcelain' | 'chandan'>('porcelain');
  const [isZenMode, setIsZenMode] = useState<boolean>(false);
  const [darshanLightboxIndex, setDarshanLightboxIndex] = useState<number | null>(null);
  const [sharePayload, setSharePayload] = useState<SacredSharePayload | null>(null);
  const mobileFontIndicator = useSlidingIndicator<'sm' | 'md' | 'lg'>(
    fontSize === 'xl' ? 'lg' : fontSize,
    [isMobileAppearanceOpen]
  );
  const mobileToneIndicator = useSlidingIndicator<'porcelain' | 'chandan'>(
    paperTone,
    [isMobileAppearanceOpen]
  );
  const {
    leftCollapsed: isLeftCollapsed,
    rightCollapsed: isRightCollapsed,
    toggleLeft: toggleLeftSidebar,
    toggleRight: toggleRightSidebar,
    setLeftCollapsed,
  } = useSidebarState('epics');

  useEffect(() => {
    if (!isZenMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsZenMode(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isZenMode]);
  const chapterSearchInputRef = useRef<HTMLInputElement | null>(null);

  // Synchronize initialGranthaId prop changes from parent
  useEffect(() => {
    if (initialGranthaId && initialGranthaId !== selectedGranthaId && SacredDatabase.isEpicGrantha(initialGranthaId)) {
      setSelectedGranthaId(initialGranthaId);
    }
  }, [initialGranthaId]);

  // Synchronize initialChapterId prop changes from parent
  useEffect(() => {
    if (initialChapterId && initialChapterId !== selectedChapterId) {
      const norm = normalizeEpicChapterSlug(selectedGranthaId, initialChapterId);
      setSelectedChapterId(norm);
    }
  }, [initialChapterId, selectedGranthaId]);

  // Section (Kanda) Filter Pills Elastic Sliding Indicator
  const sectionRefs = useRef<{ [key: string]: HTMLButtonElement | null }>({});
  const [sectionPillStyle, setSectionPillStyle] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  // 5 Epics Shelf Elastic Sliding Indicator
  const epicCardRefs = useRef<{ [key: string]: HTMLElement | null }>({});
  const [epicPillStyle, setEpicPillStyle] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
    ready: boolean;
  }>({
    left: 0,
    top: 0,
    width: 0,
    height: 0,
    ready: false,
  });

  useEffect(() => {
    const updateEpicPill = () => {
      const el = epicCardRefs.current[selectedGranthaId];
      if (el) {
        setEpicPillStyle({
          left: el.offsetLeft,
          top: el.offsetTop,
          width: el.offsetWidth,
          height: el.offsetHeight,
          ready: true,
        });
      } else {
        setEpicPillStyle((prev) => ({ ...prev, ready: false }));
      }
    };
    updateEpicPill();
    const frame = requestAnimationFrame(updateEpicPill);
    const timer = setTimeout(updateEpicPill, 40);
    window.addEventListener('resize', updateEpicPill);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      window.removeEventListener('resize', updateEpicPill);
    };
  }, [selectedGranthaId]);

  // Load persistent unified bookmarks & sync across tabs/drawers
  useEffect(() => {
    let active = true;
    const syncBm = (records: SacredBookmarkRecord[]) => {
      if (!active) return;
      setBookmarkRecords(records);
      setBookmarkedIds(records.map((r) => r.id));
    };
    getBookmarksAsync()
      .then(syncBm)
      .catch(() => {
        getCachedBookmarks().then((ids) => {
          if (active && ids) setBookmarkedIds(ids);
        }).catch(() => {});
      });
    const unsub = subscribeSanctuaryLibrary(() => {
      syncBm(getBookmarksSync());
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  const currentEpicConfig = useMemo(() => {
    return EPICS.find((e) => e.id === selectedGranthaId) || EPICS[0];
  }, [selectedGranthaId]);

  const activeEpicDarshan = useMemo(
    () => getEpicDarshanVisual(selectedGranthaId, activeVerseId || selectedChapterId),
    [selectedGranthaId, selectedChapterId, activeVerseId]
  );

  const epicDarshanSlides = useMemo(() => {
    const primarySrc = toFullAssetUrl(activeEpicDarshan.src);
    return [
      {
        src: primarySrc,
        caption: activeEpicDarshan.caption,
        mandir: currentEpicConfig.name,
      },
      ...NITYA_DARSHAN_PLATES.filter((p) => toFullAssetUrl(p.src) !== primarySrc),
    ];
  }, [activeEpicDarshan, currentEpicConfig.name]);

  // Unified, atomic loader for Grantha switch
  useEffect(() => {
    let cancelled = false;
    setLoadingGranthaId(selectedGranthaId);
    setLoadingIndex(true);
    setLoadingChapter(true);
    setChapterError(null);

    SacredDatabase.getEpicIndex(selectedGranthaId)
      .then(async (idx) => {
        if (cancelled) return;
        setEpicIndex(idx);
        setLoadingIndex(false);

        if (idx && idx.chapters.length > 0) {
          let targetChapter = idx.chapters[0].id;
          const candidateChapter = initialChapterId || selectedChapterId;
          if (candidateChapter) {
            const normCandidate = normalizeEpicChapterSlug(selectedGranthaId, candidateChapter);
            const decInit = decodeURIComponent(candidateChapter).trim().toLowerCase();
            // 1. Normalized match
            let found = idx.chapters.find((c) => c.id === normCandidate || c.id === normCandidate.toLowerCase());
            // 2. Exact match by id or decoded id
            if (!found) {
              found = idx.chapters.find(
                (c) => c.id === candidateChapter || decodeURIComponent(c.id).toLowerCase() === decInit
              );
            }
            // 3. Exact match by name or decoded name
            if (!found) {
              found = idx.chapters.find(
                (c) => c.name === candidateChapter || decodeURIComponent(c.name).toLowerCase() === decInit
              );
            }
            // 4. Scoped chapter number match
            if (!found) {
              const numMatch = decInit.match(/\d+/g);
              if (numMatch) {
                const targetNum = numMatch[numMatch.length - 1];
                found = idx.chapters.find((c) => {
                  if (normCandidate.includes('-') && !c.id.includes(normCandidate.split('-')[0])) return false;
                  const cNums = decodeURIComponent(c.id).toLowerCase().match(/\d+/g);
                  return cNums && cNums[cNums.length - 1] === targetNum;
                });
              }
            }
            if (found) {
              targetChapter = found.id;
            }
          }
          setSelectedChapterId(targetChapter);
          const loadKey = `${selectedGranthaId}:${targetChapter}`;

          const padas = await SacredDatabase.fetchEpicChapter(selectedGranthaId, targetChapter);
          if (cancelled) return;
          const cleanPadas = Array.isArray(padas) ? padas.filter(Boolean) : [];
          cleanPadas.sort((a, b) => (a.verseNumber || a.index || 0) - (b.verseNumber || b.index || 0));
          loadedChapterKeyRef.current = cleanPadas.length > 0 ? loadKey : '';
          setChapterPadas(cleanPadas);
          setLoadingChapter(false);
          setLoadingGranthaId(null);
          if (cleanPadas.length === 0) {
            setChapterError('इस अध्याय का मूल पाठ अभी उपलब्ध नहीं हो सका।');
          }
          navigationProgress.done();
          if (cleanPadas.length > 0) {
            const pendingRestore = peekPendingPositionRestore('epic');
            const targetIdOrSlug = initialVerseId || pendingRestore?.targetPadId;
            let targetVerseId = cleanPadas[0].id;
            if (targetIdOrSlug) {
              const cleanV = decodeURIComponent(targetIdOrSlug).trim().toLowerCase();
              const vIdx = cleanPadas.findIndex(
                (p) =>
                  p.id.toLowerCase() === cleanV ||
                  (p.slug && p.slug.toLowerCase() === cleanV) ||
                  p.id.toLowerCase().includes(cleanV) ||
                  (p.verseNumber && (cleanV.endsWith(`-shlok-${p.verseNumber}`) || cleanV.endsWith(`-doha-${p.verseNumber}`)))
              );
              if (vIdx >= 0) {
                targetVerseId = cleanPadas[vIdx].id;
                setVerseRenderLimit((prev) => Math.max(prev, vIdx + 16));
                if (initialVerseId) {
                  setFocusedShlokaSlug((cleanPadas[vIdx].slug || cleanPadas[vIdx].id || cleanV).trim());
                } else if (pendingRestore) {
                  pendingEpicScrollIdRef.current = targetVerseId;
                }
              }
            }
            setActiveVerseId(targetVerseId);
            if (pendingRestore) {
              consumePendingPositionRestore('epic');
            }
          }
        } else {
          setChapterPadas([]);
          setLoadingChapter(false);
          setLoadingGranthaId(null);
          setChapterError('ग्रंथ सूचि अभी उपलब्ध नहीं हो सकी।');
          navigationProgress.done();
        }
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('[MahagranthReader] Failed to load grantha index/chapter:', err);
          setLoadingIndex(false);
          setLoadingChapter(false);
          setLoadingGranthaId(null);
          setChapterError('नेटवर्क या सर्वर त्रुटि के कारण ग्रंथ लोड नहीं हो सका।');
          navigationProgress.done();
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedGranthaId]);

  // Load target chapter chunk on-demand (when switching chapters within the same grantha)
  useEffect(() => {
    if (!selectedGranthaId || !selectedChapterId) return;
    const loadKey = `${selectedGranthaId}:${selectedChapterId}`;

    if (loadedChapterKeyRef.current === loadKey && chapterPadas.length > 0) {
      return;
    }

    let cancelled = false;
    setLoadingChapter(true);
    setChapterError(null);
    SacredDatabase.fetchEpicChapter(selectedGranthaId, selectedChapterId)
      .then((padas) => {
        if (cancelled) return;
        const cleanPadas = Array.isArray(padas) ? padas.filter(Boolean) : [];
        cleanPadas.sort((a, b) => (a.verseNumber || a.index || 0) - (b.verseNumber || b.index || 0));
        loadedChapterKeyRef.current = cleanPadas.length > 0 ? loadKey : '';
        setChapterPadas(cleanPadas);
        setLoadingChapter(false);
        if (cleanPadas.length === 0) {
          setChapterError('इस अध्याय का मूल पाठ अभी उपलब्ध नहीं हो सका।');
        }
        navigationProgress.done();
        if (cleanPadas.length > 0) {
          const pendingRestore = peekPendingPositionRestore('epic');
          const targetKey = initialVerseId || pendingRestore?.targetPadId;
          if (targetKey) {
            const cleanV = decodeURIComponent(targetKey).trim().toLowerCase();
            const vIdx = cleanPadas.findIndex(
              (p) =>
                p.id.toLowerCase() === cleanV ||
                (p.slug && p.slug.toLowerCase() === cleanV) ||
                p.id.toLowerCase().includes(cleanV) ||
                (p.verseNumber && (cleanV.endsWith(`-shlok-${p.verseNumber}`) || cleanV.endsWith(`-doha-${p.verseNumber}`)))
            );
            if (vIdx >= 0) {
              setVerseRenderLimit((prev) => Math.max(prev, vIdx + 16));
              setActiveVerseId(cleanPadas[vIdx].id);
              if (initialVerseId) {
                setFocusedShlokaSlug((cleanPadas[vIdx].slug || cleanPadas[vIdx].id || cleanV).trim());
                pendingEpicScrollIdRef.current = cleanPadas[vIdx].id;
              } else if (pendingRestore) {
                pendingEpicScrollIdRef.current = cleanPadas[vIdx].id;
                consumePendingPositionRestore('epic');
              }
            }
          } else {
            setActiveVerseId(cleanPadas[0].id);
          }
        }
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('[MahagranthReader] Failed to fetch chapter:', err);
          loadedChapterKeyRef.current = '';
          setLoadingChapter(false);
          setChapterError('नेटवर्क या सर्वर त्रुटि के कारण अध्याय लोड नहीं हो सका।');
          navigationProgress.done();
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedChapterId, selectedGranthaId, initialVerseId]);

  // Synchronize browser history popstate navigation
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      const url = new URL(window.location.href);
      const qG = url.searchParams.get('grantha');
      const qC = url.searchParams.get('chapter');
      if (qG && qG !== selectedGranthaId && SacredDatabase.isEpicGrantha(qG)) {
        setSelectedGranthaId(qG);
      }
      if (qC) {
        const norm = normalizeEpicChapterSlug(qG || selectedGranthaId, qC);
        setSelectedChapterId(norm);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [selectedGranthaId]);

  const currentChapter = useMemo(() => {
    if (!epicIndex || !epicIndex.chapters || epicIndex.chapters.length === 0) return null;
    const normSel = normalizeEpicChapterSlug(selectedGranthaId, selectedChapterId);
    const decSel = decodeURIComponent(selectedChapterId).trim().toLowerCase();

    // 1. Normalized match
    let matched = epicIndex.chapters.find(
      (c) => c.id === normSel || c.id === normSel.toLowerCase()
    );
    // 2. Exact ID match (case-sensitive or lowercase decoded)
    if (!matched) {
      matched = epicIndex.chapters.find(
        (c) => c.id === selectedChapterId || decodeURIComponent(c.id).toLowerCase() === decSel
      );
    }
    // 3. Exact Name match
    if (!matched) {
      matched = epicIndex.chapters.find(
        (c) => c.name === selectedChapterId || decodeURIComponent(c.name).toLowerCase() === decSel
      );
    }
    // 4. Substring / kand-prefix match
    if (!matched && normSel) {
      matched = epicIndex.chapters.find(
        (c) => c.id.includes(normSel) || normSel.includes(c.id)
      );
    }
    // 4b. Reverse Kand map match (Devanagari name lookup)
    if (!matched && normSel && REVERSE_KAND_MAP[normSel]) {
      const devName = REVERSE_KAND_MAP[normSel];
      matched = epicIndex.chapters.find(
        (c) => c.name.includes(devName) || c.id.includes(devName)
      );
    }
    // 5. Scoped chapter number match
    if (!matched) {
      const numMatch = decSel.match(/\d+/g);
      if (numMatch) {
        const targetNum = numMatch[numMatch.length - 1];
        matched = epicIndex.chapters.find((c) => {
          if (normSel.includes('-') && !c.id.includes(normSel.split('-')[0])) return false;
          const cNums = decodeURIComponent(c.id).toLowerCase().match(/\d+/g);
          return cNums && cNums[cNums.length - 1] === targetNum;
        });
      }
    }
    return matched || epicIndex.chapters[0] || null;
  }, [epicIndex, selectedChapterId, selectedGranthaId]);

  // Real-time Dynamic Epic & Chapter SEO synchronization
  useEffect(() => {
    if (!isActiveTab) return;
    if (currentEpicConfig) {
      const chName = currentChapter ? ` • ${currentChapter.name}` : '';
      const samplePrefix = currentChapter?.openingLine ? `${currentChapter.openingLine} — ` : '';
      const activeOrigin = getCanonicalOrigin('granthas');
      seo.updateSEO({
        tab: 'granthas',
        title: `${samplePrefix}${currentEpicConfig.name}${chName} (${currentEpicConfig.author}) • संपूर्ण मूल पाठ व पारायण | वृन्दोपनिषद् 2.0`,
        description: `${currentEpicConfig.name}${chName}${currentChapter?.openingLine ? ` (${currentChapter.openingLine})` : ''}। प्रणेता: ${currentEpicConfig.author}। संपूर्ण मूल श्लोक, अवधी/संस्कृत पाठ व ऑन-डिमांड पारायण। वृन्दोपनिषद् 2.0`,
        canonicalUrl: `${activeOrigin}/grantha/${encodeURIComponent(selectedGranthaId)}${currentChapter?.id ? `/${encodeURIComponent(currentChapter.id)}` : ''}`,
      });
    }
  }, [isActiveTab, selectedGranthaId, currentEpicConfig, currentChapter]);

  const currentChapterIdx = useMemo(() => {
    if (!epicIndex || !currentChapter) return -1;
    return epicIndex.chapters.findIndex((c) => c.id === currentChapter.id);
  }, [epicIndex, currentChapter]);

  const prevChapter = useMemo(() => {
    if (!epicIndex || currentChapterIdx <= 0) return null;
    return epicIndex.chapters[currentChapterIdx - 1];
  }, [epicIndex, currentChapterIdx]);

  const nextChapter = useMemo(() => {
    if (!epicIndex || currentChapterIdx < 0 || currentChapterIdx >= epicIndex.chapters.length - 1) return null;
    return epicIndex.chapters[currentChapterIdx + 1];
  }, [epicIndex, currentChapterIdx]);

  const sectionsList = useMemo(() => {
    if (!epicIndex) return [];
    const secSet = new Set<string>();
    epicIndex.chapters.forEach((c) => {
      if (c.section && c.section !== 'मूल पाठ') secSet.add(c.section);
    });
    return Array.from(secSet);
  }, [epicIndex]);

  useEffect(() => {
    let rafId = 0;
    const updateSectionPill = () => {
      const el = sectionRefs.current[tocFilterSection];
      if (el && el.offsetParent !== null) {
        const left = el.offsetLeft;
        const width = el.offsetWidth;
        setSectionPillStyle((prev) =>
          prev.ready && prev.left === left && prev.width === width
            ? prev
            : { left, width, ready: true }
        );
      } else {
        setSectionPillStyle((prev) => (prev.ready ? { ...prev, ready: false } : prev));
      }
    };
    const schedule = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(updateSectionPill);
    };
    schedule();
    window.addEventListener('resize', schedule);
    const activeEl = sectionRefs.current[tocFilterSection];
    let ro: ResizeObserver | null = null;
    if (activeEl && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(schedule);
      ro.observe(activeEl);
    }
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', schedule);
      ro?.disconnect();
    };
  }, [tocFilterSection, sectionsList]);

  const filteredChapters = useMemo(() => {
    if (!epicIndex) return [];
    let list = epicIndex.chapters;
    if (tocFilterSection !== 'all') {
      list = list.filter((c) => c.section === tocFilterSection);
    }
    if (chapterSearchQuery.trim()) {
      const q = chapterSearchQuery.toLowerCase().trim();
      list = list.filter((c) => c.name.toLowerCase().includes(q) || c.id.toLowerCase().includes(q));
    }
    return list;
  }, [epicIndex, tocFilterSection, chapterSearchQuery]);

  // Chapter list uses direct crisp row highlighting (avoids vertical sliding bar overlap on variable-height rows)

  // Quick Jump Shloka Grid 2D Elastic Sliding Indicator
  const shlokaGridRefs = useRef<{ [key: string]: HTMLButtonElement | null }>({});
  const [shlokaPillStyle, setShlokaPillStyle] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
    ready: boolean;
  }>({
    left: 0,
    top: 0,
    width: 0,
    height: 0,
    ready: false,
  });

  useEffect(() => {
    const updateShlokaPill = () => {
      const el = shlokaGridRefs.current[activeVerseId];
      if (el && el.offsetParent !== null) {
        const nextLeft = el.offsetLeft;
        const nextTop = el.offsetTop;
        const nextWidth = el.offsetWidth;
        const nextHeight = el.offsetHeight;
        setShlokaPillStyle((prev) =>
          prev.ready &&
          prev.left === nextLeft &&
          prev.top === nextTop &&
          prev.width === nextWidth &&
          prev.height === nextHeight
            ? prev
            : { left: nextLeft, top: nextTop, width: nextWidth, height: nextHeight, ready: true }
        );
      } else {
        setShlokaPillStyle((prev) => (prev.ready ? { ...prev, ready: false } : prev));
      }
    };
    const frame = requestAnimationFrame(updateShlokaPill);
    window.addEventListener('resize', updateShlokaPill);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', updateShlokaPill);
    };
  }, [activeVerseId, chapterPadas]);

  // Progressive Scroll-Expand Sentinel: mounts remaining shlokas smoothly as reader scrolls
  useEffect(() => {
    if (typeof window === 'undefined' || !('IntersectionObserver' in window) || verseRenderLimit >= chapterPadas.length) {
      return;
    }
    const sentinel = streamSentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVerseRenderLimit((prev) => Math.min(chapterPadas.length, prev + 25));
        }
      },
      { root: null, rootMargin: '600px 0px', threshold: 0 }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [chapterPadas.length, verseRenderLimit]);

  // Active Shloka ScrollSpy with cooldown + boundary hysteresis (eliminates flicker/ping-pong)
  useEffect(() => {
    if (typeof window === 'undefined' || !('IntersectionObserver' in window) || chapterPadas.length === 0) {
      return;
    }

    let lastCommitAt = 0;
    const observer = new IntersectionObserver(
      (entries) => {
        if (isProgrammaticEpicScrollRef.current) return;
        const now = Date.now();
        if (now - lastCommitAt < 140) return;

        const visibleEntries = entries.filter((e) => e.isIntersecting);
        if (visibleEntries.length === 0) return;

        visibleEntries.sort(
          (a, b) => Math.abs(a.boundingClientRect.top - 160) - Math.abs(b.boundingClientRect.top - 160)
        );
        const topEntry = visibleEntries[0];
        const shlokaId = topEntry.target.id.replace('shloka-', '');
        const currentActiveId = activeVerseIdRef.current;

        if (!shlokaId || shlokaId === currentActiveId) return;

        const currentEl = currentActiveId ? document.getElementById(`shloka-${currentActiveId}`) : null;
        if (currentEl) {
          const curRect = currentEl.getBoundingClientRect();
          const curVisible = curRect.bottom > 110 && curRect.top < window.innerHeight * 0.55;
          const nextDist = Math.abs(topEntry.boundingClientRect.top - 160);
          const curDist = Math.abs(curRect.top - 160);
          if (curVisible && curDist <= nextDist + 40) return;
        }

        lastCommitAt = now;
        setActiveVerseId(shlokaId);

        // Bounded internal scroll ONLY inside the sidebar grid box (never hijacks window scroll)
        const container = shlokaGridContainerRef.current;
        const gridEl = shlokaGridRefs.current[shlokaId];
        if (container && gridEl) {
          const elTop = gridEl.offsetTop;
          const elBottom = elTop + gridEl.offsetHeight;
          if (elTop < container.scrollTop) {
            container.scrollTop = Math.max(0, elTop - 6);
          } else if (elBottom > container.scrollTop + container.clientHeight) {
            container.scrollTop = elBottom - container.clientHeight + 6;
          }
        }
      },
      {
        root: null,
        rootMargin: '-120px 0px -60% 0px',
        threshold: 0.1,
      }
    );

    const shlokaItems = document.querySelectorAll('[id^="shloka-"]');
    shlokaItems.forEach((item) => observer.observe(item));

    return () => {
      observer.disconnect();
    };
  }, [chapterPadas, verseRenderLimit]);

  const activePad = useMemo(() => {
    return chapterPadas.find((p) => p.id === activeVerseId) || chapterPadas[0] || null;
  }, [chapterPadas, activeVerseId]);

  const activeVerseIndex = useMemo(() => {
    return chapterPadas.findIndex((p) => p.id === activeVerseId);
  }, [chapterPadas, activeVerseId]);

  // Strictly decouple Dedicated Spotlight Verse from ScrollSpy activeVerseId to prevent height-jump flicker
  const { focusedPad, focusedPadIndex } = useMemo(() => {
    if (!focusedShlokaSlug || chapterPadas.length === 0) {
      return { focusedPad: null as SacredPad | null, focusedPadIndex: -1 };
    }
    const cleanV = decodeURIComponent(focusedShlokaSlug).trim().toLowerCase();
    const idx = chapterPadas.findIndex(
      (p) =>
        p.id.toLowerCase() === cleanV ||
        (p.slug && p.slug.toLowerCase() === cleanV) ||
        (p.verseNumber && (cleanV.endsWith(`-shlok-${p.verseNumber}`) || cleanV.endsWith(`-doha-${p.verseNumber}`)))
    );
    if (idx >= 0) return { focusedPad: chapterPadas[idx], focusedPadIndex: idx };
    return { focusedPad: chapterPadas[0] || null, focusedPadIndex: chapterPadas.length > 0 ? 0 : -1 };
  }, [focusedShlokaSlug, chapterPadas]);

  const focusedShlokaSeo = useMemo(() => {
    if (!focusedShlokaSlug || !focusedPad || !currentChapter || loadingChapter || loadingGranthaId) return null;
    if (focusedPad.chapterId && selectedChapterId && focusedPad.chapterId !== selectedChapterId) return null;
    const allDev = (focusedPad.verses || []).flatMap((v) => v.linesDevanagari || []).filter(Boolean);
    const allEng = (focusedPad.verses || []).flatMap((v) => v.linesEnglish || []).filter(Boolean);
    return buildShlokaSeoMeta({
      epicId: selectedGranthaId,
      epicName: currentEpicConfig.name,
      epicAuthor: currentEpicConfig.author,
      chapterId: selectedChapterId,
      chapterName: currentChapter.name,
      verseNumber: focusedPad.verseNumber || focusedPadIndex + 1,
      linesDevanagari: allDev,
      linesEnglish: allEng,
      fallbackTitle: focusedPad.titleDevanagari,
    });
  }, [focusedShlokaSlug, focusedPad, currentChapter, loadingChapter, loadingGranthaId, selectedGranthaId, currentEpicConfig, selectedChapterId, focusedPadIndex]);

  useEffect(() => {
    if (!isActiveTab || !focusedShlokaSeo || typeof document === 'undefined') return;
    document.title = focusedShlokaSeo.metaTitle;
    const descEl = document.querySelector('meta[name="description"]');
    if (descEl) descEl.setAttribute('content', focusedShlokaSeo.metaDescription);
  }, [isActiveTab, focusedShlokaSeo]);

  const handleOpenShlokaPage = useCallback((pad: SacredPad) => {
    const targetSlug = (pad.slug || pad.id || '').trim();
    if (!targetSlug) return;
    isProgrammaticEpicScrollRef.current = true;
    if (epicScrollTimeoutRef.current) clearTimeout(epicScrollTimeoutRef.current);
    epicScrollTimeoutRef.current = setTimeout(() => {
      isProgrammaticEpicScrollRef.current = false;
    }, 550);
    setActiveVerseId(pad.id);
    setFocusedShlokaSlug(targetSlug);
    if (typeof window !== 'undefined') {
      try {
        const nextUrl = `/grantha/${encodeURIComponent(selectedGranthaId)}/${encodeURIComponent(selectedChapterId)}/${encodeURIComponent(targetSlug)}`;
        window.history.pushState({}, '', nextUrl);
        window.scrollTo({ top: 0, behavior: 'auto' });
        document.documentElement.scrollTop = 0;
        requestAnimationFrame(() => {
          window.scrollTo({ top: 0, behavior: 'auto' });
          document.documentElement.scrollTop = 0;
        });
      } catch {}
    }
  }, [selectedGranthaId, selectedChapterId]);

  const handleExitFocusedShloka = () => {
    setFocusedShlokaSlug(null);
    if (typeof window !== 'undefined') {
      try {
        const chapterUrl = `/grantha/${encodeURIComponent(selectedGranthaId)}/${encodeURIComponent(selectedChapterId)}`;
        window.history.pushState({}, '', chapterUrl);
        window.scrollTo({ top: 0, behavior: 'auto' });
        document.documentElement.scrollTop = 0;
      } catch {}
    }
  };

  const handleSharePad = useCallback((pad: SacredPad) => {
    const slug = (pad.slug || pad.id || '').trim();
    const origin = getCanonicalOrigin('granthas');
    let domainLabel = 'path.vrindopnishad.in';
    try {
      domainLabel = new URL(origin).hostname;
    } catch {}
    const shareUrl = `${origin}/grantha/${encodeURIComponent(selectedGranthaId)}/${encodeURIComponent(selectedChapterId)}/${encodeURIComponent(slug)}`;
    const hook = extractShlokaHook(pad.verses?.[0]?.linesDevanagari, pad.titleDevanagari, 80);
    const lines = pad.verses?.flatMap((v) => v.linesDevanagari || []).filter(Boolean) || [];
    const vNum = formatDevanagariNumerals(pad.verseNumber || 1);

    setSharePayload({
      title: hook,
      scriptureName: currentEpicConfig.name,
      subtitle: currentChapter?.name || undefined,
      author: pad.author || currentEpicConfig.author,
      verseLabel: `॥ ${currentEpicConfig.verseTerm} ${vNum} ॥`,
      lines: lines.length > 0 ? lines : [pad.titleDevanagari],
      shareUrl,
      domainLabel,
      granthaId: selectedGranthaId,
      category: 'महाग्रंथ',
      verseSeed: pad.id || pad.verseNumber,
      fullDocumentTitle: `${currentEpicConfig.name}${currentChapter?.name ? ` • ${currentChapter.name}` : ''}`,
      fullDocumentVerses: chapterPadas.map((entry, idx) => ({
        verseLabel: `॥ ${currentEpicConfig.verseTerm} ${formatDevanagariNumerals(entry.verseNumber || idx + 1)} ॥`,
        lines: entry.verses?.flatMap((v) => v.linesDevanagari || []).filter(Boolean) || [entry.titleDevanagari],
      })),
    });
  }, [selectedGranthaId, selectedChapterId, currentEpicConfig, currentChapter, chapterPadas]);

  const prevFocusedPad = focusedPadIndex > 0 ? chapterPadas[focusedPadIndex - 1] : null;
  const nextFocusedPad = focusedPadIndex >= 0 && focusedPadIndex < chapterPadas.length - 1 ? chapterPadas[focusedPadIndex + 1] : null;

  const handleSelectGrantha = (gId: string) => {
    if (gId === selectedGranthaId && !loadingGranthaId) return;

    const el = epicCardRefs.current[gId];
    if (el) {
      setEpicPillStyle({
        left: el.offsetLeft,
        top: el.offsetTop,
        width: el.offsetWidth,
        height: el.offsetHeight,
        ready: true,
      });
    }
    isProgrammaticEpicScrollRef.current = true;
    if (epicScrollTimeoutRef.current) clearTimeout(epicScrollTimeoutRef.current);
    epicScrollTimeoutRef.current = setTimeout(() => {
      isProgrammaticEpicScrollRef.current = false;
    }, 450);

    navigationProgress.start();
    setFocusedShlokaSlug(null);
    setChapterPadas([]);
    setChapterError(null);
    setLoadingChapter(true);
    setLoadingGranthaId(gId);
    setSelectedGranthaId(gId);
    setTocFilterSection('all');
    setChapterSearchQuery('');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
      document.documentElement.scrollTop = 0;
    }
    if (onSelectGrantha) onSelectGrantha(gId);
  };

  const handleSelectChapter = (chId: string) => {
    const normChId = normalizeEpicChapterSlug(selectedGranthaId, chId);
    const loadKey = `${selectedGranthaId}:${normChId}`;
    loadedChapterKeyRef.current = loadKey;
    isProgrammaticEpicScrollRef.current = true;
    if (epicScrollTimeoutRef.current) clearTimeout(epicScrollTimeoutRef.current);
    epicScrollTimeoutRef.current = setTimeout(() => {
      isProgrammaticEpicScrollRef.current = false;
    }, 450);

    setFocusedShlokaSlug(null);
    setVerseRenderLimit(30);
    navigationProgress.start();
    setSelectedChapterId(normChId);
    // Crucial: reset chapter padas immediately so previous chapter verses never linger
    setChapterPadas([]);
    setChapterError(null);
    setLoadingChapter(true);

    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
      document.documentElement.scrollTop = 0;
    }

    // Atomically fetch the target chapter immediately
    SacredDatabase.fetchEpicChapter(selectedGranthaId, normChId)
      .then((padas) => {
        if (loadedChapterKeyRef.current !== loadKey) return;
        const cleanPadas = Array.isArray(padas) ? padas.filter(Boolean) : [];
        cleanPadas.sort((a, b) => (a.verseNumber || a.index || 0) - (b.verseNumber || b.index || 0));
        if (cleanPadas.length === 0) {
          loadedChapterKeyRef.current = '';
          setChapterError('इस अध्याय का मूल पाठ अभी उपलब्ध नहीं हो सका।');
        }
        setChapterPadas(cleanPadas);
        setLoadingChapter(false);
        navigationProgress.done();
        if (cleanPadas.length > 0) {
          setActiveVerseId(cleanPadas[0].id);
        }
        if (typeof window !== 'undefined') {
          window.scrollTo({ top: 0, behavior: 'auto' });
          requestAnimationFrame(() => {
            window.scrollTo({ top: 0, behavior: 'auto' });
            document.documentElement.scrollTop = 0;
          });
        }
      })
      .catch((err) => {
        console.error('[MahagranthReader] Failed to fetch chapter:', err);
        loadedChapterKeyRef.current = '';
        setLoadingChapter(false);
        setChapterError('नेटवर्क या सर्वर त्रुटि के कारण अध्याय लोड नहीं हो सका।');
        navigationProgress.done();
      });

    if (typeof window !== 'undefined') {
      try {
        const newPath = `/grantha/${encodeURIComponent(selectedGranthaId)}/${encodeURIComponent(normChId)}`;
        window.history.replaceState({}, '', newPath);
      } catch {}
    }
  };

  const handleRetryChapter = async () => {
    if (isRetryingChapter) return;
    setIsRetryingChapter(true);
    setChapterError(null);
    setLoadingChapter(true);
    navigationProgress.start();
    try {
      let targetChId = selectedChapterId;
      if (!targetChId || !epicIndex) {
        const idx = await SacredDatabase.getEpicIndex(selectedGranthaId);
        setEpicIndex(idx);
        setLoadingIndex(false);
        if (idx?.chapters?.length) {
          targetChId = targetChId || idx.chapters[0].id;
          setSelectedChapterId(targetChId);
        }
      }
      if (!targetChId) {
        setChapterError('ग्रंथ अध्याय सूचि अभी उपलब्ध नहीं हो सकी।');
        return;
      }
      const loadKey = `${selectedGranthaId}:${targetChId}`;
      const padas = await SacredDatabase.fetchEpicChapter(selectedGranthaId, targetChId);
      const cleanPadas = Array.isArray(padas) ? padas.filter(Boolean) : [];
      cleanPadas.sort((a, b) => (a.verseNumber || a.index || 0) - (b.verseNumber || b.index || 0));
      loadedChapterKeyRef.current = cleanPadas.length > 0 ? loadKey : '';
      setChapterPadas(cleanPadas);
      if (cleanPadas.length > 0) {
        setActiveVerseId(cleanPadas[0].id);
      } else {
        setChapterError('इस अध्याय का मूल पाठ अभी उपलब्ध नहीं हो सका।');
      }
    } catch (err) {
      console.error('[MahagranthReader] Retry fetch chapter failed:', err);
      loadedChapterKeyRef.current = '';
      setChapterError('नेटवर्क या सर्वर त्रुटि के कारण अध्याय लोड नहीं हो सका।');
    } finally {
      setIsRetryingChapter(false);
      setLoadingChapter(false);
      setLoadingGranthaId(null);
      navigationProgress.done();
    }
  };

  const scrollShlokaIntoComfortView = useCallback((padId: string) => {
    if (typeof window === 'undefined') return false;
    const el = document.getElementById(`shloka-${padId}`);
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    const clearance = window.innerWidth >= 768 ? 108 : 84;
    const targetY = Math.max(0, rect.top + window.scrollY - clearance);
    const dist = Math.abs(targetY - window.scrollY);
    window.scrollTo({ top: targetY, behavior: dist > 1800 ? 'auto' : 'smooth' });
    return true;
  }, []);

  // Deterministic pending scroll after progressive slice or chapter renders
  useEffect(() => {
    const targetId = pendingEpicScrollIdRef.current;
    if (!targetId || loadingChapter) return;
    const timer = requestAnimationFrame(() => {
      if (scrollShlokaIntoComfortView(targetId)) {
        pendingEpicScrollIdRef.current = null;
      }
    });
    return () => cancelAnimationFrame(timer);
  }, [verseRenderLimit, chapterPadas, loadingChapter, scrollShlokaIntoComfortView]);

  const handleFocusVerse = useCallback((padId: string) => {
    setActiveVerseId((prev) => (prev === padId ? prev : padId));
    if (typeof window === 'undefined') return;
    const el = document.getElementById(`shloka-${padId}`);
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const topSafe = window.innerWidth >= 768 ? 116 : 84;
    // Never yank viewport back to top while user is reading further down a tall shloka;
    // only scroll if the verse is mostly above/below the viewport.
    const mostlyOffscreen = rect.bottom < topSafe + 40 || rect.top > window.innerHeight - 68;
    if (mostlyOffscreen) {
      isProgrammaticEpicScrollRef.current = true;
      if (epicScrollTimeoutRef.current) clearTimeout(epicScrollTimeoutRef.current);
      epicScrollTimeoutRef.current = setTimeout(() => {
        isProgrammaticEpicScrollRef.current = false;
      }, 650);
      const targetY = Math.max(0, rect.top + window.scrollY - topSafe - 8);
      window.scrollTo({ top: targetY, behavior: 'smooth' });
    }
  }, []);

  const handleCopyPad = useCallback((pad: SacredPad) => {
    const text = (pad.verses?.[0]?.linesDevanagari || []).join('\n') || pad.titleDevanagari;
    navigator.clipboard?.writeText(text);
    setCopiedSlug(pad.slug || pad.id);
    setTimeout(() => setCopiedSlug(null), 2500);
  }, []);

  const handleToggleBookmark = useCallback(
    (padId: string) => {
      const targetPad = chapterPadas.find((p) => p.id === padId || p.slug === padId);
      SacredDatabase.toggleBookmarkPad(padId, {
        kind: 'epic',
        surface: 'epic',
        granthaId: selectedGranthaId,
        chapterId: selectedChapterId,
        scrollY: typeof window !== 'undefined' ? Math.round(window.scrollY) : 0,
      }).catch(() => {});
      void targetPad;
    },
    [chapterPadas, selectedGranthaId, selectedChapterId]
  );

  // Persist reading progress cleanly across Mahagranth chapters & shlokas
  useEffect(() => {
    if (!isActiveTab || loadingChapter || !selectedGranthaId || !selectedChapterId || !activeVerseId) return;
    const activePadObj = chapterPadas.find((p) => p.id === activeVerseId);
    if (!activePadObj) return;
    const timer = setTimeout(() => {
      saveReadingProgress({
        kind: 'epic',
        surface: 'epic',
        padId: activePadObj.id,
        slug: (activePadObj.slug || activePadObj.id || '').trim(),
        title: `${currentEpicConfig.name} • ${currentEpicConfig.verseTerm} ${formatDevanagariNumerals(activePadObj.verseNumber || 1)}`,
        subtitle: currentChapter?.name || currentEpicConfig.author,
        granthaId: selectedGranthaId,
        chapterId: selectedChapterId,
        chapterName: currentChapter?.name,
        verseNumber: activePadObj.verseNumber,
        scrollY: typeof window !== 'undefined' ? Math.round(window.scrollY) : 0,
      }).catch(() => {});
    }, 500);
    return () => clearTimeout(timer);
  }, [isActiveTab, loadingChapter, selectedGranthaId, selectedChapterId, activeVerseId, chapterPadas, currentEpicConfig, currentChapter]);

  const handleTogglePurport = useCallback((padId: string) => {
    setActivePurportId((prev) => (prev === padId ? null : padId));
  }, []);

  return (
    <div className="w-full pb-20 sm:pb-24 md:pb-16 pt-0 sm:pt-4 px-0 sm:px-0">
      {/* Mobile-Optimized Reader Header: Single Sticky Pill with Chapter Drawer + Progress + Aa */}
      <MobileReaderHeader
        sticky={true}
        scriptureTitle={currentEpicConfig.shortName || currentEpicConfig.name}
        chapterTitle={!loadingGranthaId && currentChapter ? currentChapter.name : undefined}
        progressLabel={
          !loadingGranthaId && !loadingChapter && chapterPadas.length > 0
            ? `${activeVerseIndex >= 0 ? activeVerseIndex + 1 : 1}/${chapterPadas.length}`
            : undefined
        }
        onBack={focusedShlokaSeo ? handleExitFocusedShloka : undefined}
        onOpenSelector={() => {
          setIsMobileAppearanceOpen(false);
          setIsMobileDrawerOpen(true);
        }}
        onToggleAppearance={() => setIsMobileAppearanceOpen((prev) => !prev)}
        isAppearanceOpen={isMobileAppearanceOpen}
        isVisible={isChromeVisible ?? showChrome}
      />

      {/* Mobile Compact Typography & Reading Controls Popover (< md) */}
      {isMobileAppearanceOpen && (
        <>
          <div
            className="md:hidden fixed inset-0 z-30 bg-black/15"
            onClick={() => setIsMobileAppearanceOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-label="पठन व अक्षर सेटिंग्स"
            style={{
              transform: (isChromeVisible ?? showChrome) ? 'translate3d(0, 0, 0)' : 'translate3d(0, -56px, 0)',
              transition: 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
            className="md:hidden fixed top-[110px] left-3 right-3 z-40 rounded-[24px] bg-[#FFFDF9] dark:bg-[#191410] border border-[#E6DEC8] dark:border-[#3A3024] shadow-[0_14px_34px_-8px_rgba(28,20,13,0.18)] p-3.5 space-y-3 will-change-transform select-none"
          >
            {/* Row 1: Font Size Segmented Track with Sliding Active Capsule */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-[11px] font-serif font-bold text-stone-600 dark:text-[#D6CEC2]">अक्षर आकार</span>
                <span className="text-[11px] font-serif text-amber-800/80 dark:text-[#FACC15]">
                  {fontSize === 'sm' ? 'सुगठित (छोटा)' : fontSize === 'md' ? 'संतुलित (मध्यम)' : 'स्पष्ट (बड़ा)'}
                </span>
              </div>
              <div
                ref={mobileFontIndicator.containerRef}
                role="tablist"
                aria-label="अक्षर आकार"
                className="relative flex items-center bg-[#FAF6EE] dark:bg-[#241D15] border border-amber-900/[0.08] dark:border-[#3A3024] rounded-full p-1"
              >
                {mobileFontIndicator.pillStyle.ready && (
                  <span
                    aria-hidden="true"
                    style={{
                      transform: `translate3d(${mobileFontIndicator.pillStyle.left}px, 0, 0)`,
                      width: `${mobileFontIndicator.pillStyle.width}px`,
                    }}
                    className="absolute left-0 top-1 bottom-1 rounded-full bg-[#FEF08A] transition-[transform,width] duration-[300ms] ease-[cubic-bezier(0.22,1,0.36,1)] pointer-events-none"
                  />
                )}
                {(['sm', 'md', 'lg'] as const).map((sz) => {
                  const active = (fontSize === 'xl' ? 'lg' : fontSize) === sz;
                  return (
                    <button
                      key={sz}
                      ref={mobileFontIndicator.setItemRef(sz)}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setFontSize(sz)}
                      className={`relative z-10 flex-1 h-8 rounded-full font-serif text-xs transition-colors cursor-pointer touch-manipulation ${
                        active ? 'text-[#422006] font-bold vrind-on-gold' : 'text-stone-600 dark:text-[#C4BCAE] font-medium'
                      }`}
                    >
                      {sz === 'sm' ? 'अ छोटा' : sz === 'md' ? 'आ मध्यम' : 'अ बड़ा'}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Row 2: Paper Tone Segmented Track */}
            <div className="space-y-1.5">
              <span className="block px-1 text-[11px] font-serif font-bold text-stone-600 dark:text-[#D6CEC2]">पृष्ठ आभा</span>
              <div
                ref={mobileToneIndicator.containerRef}
                role="tablist"
                aria-label="पृष्ठ आभा"
                className="relative flex items-center bg-[#FAF6EE] dark:bg-[#241D15] border border-amber-900/[0.08] dark:border-[#3A3024] rounded-full p-1"
              >
                {mobileToneIndicator.pillStyle.ready && (
                  <span
                    aria-hidden="true"
                    style={{
                      transform: `translate3d(${mobileToneIndicator.pillStyle.left}px, 0, 0)`,
                      width: `${mobileToneIndicator.pillStyle.width}px`,
                    }}
                    className="absolute left-0 top-1 bottom-1 rounded-full bg-[#FEF08A] transition-[transform,width] duration-[300ms] ease-[cubic-bezier(0.22,1,0.36,1)] pointer-events-none"
                  />
                )}
                {(['porcelain', 'chandan'] as const).map((tone) => {
                  const active = paperTone === tone;
                  return (
                    <button
                      key={tone}
                      ref={mobileToneIndicator.setItemRef(tone)}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setPaperTone(tone)}
                      className={`relative z-10 flex-1 h-8 rounded-full font-serif text-xs transition-colors cursor-pointer touch-manipulation ${
                        active ? 'text-[#422006] font-bold vrind-on-gold' : 'text-stone-600 dark:text-[#C4BCAE] font-medium'
                      }`}
                    >
                      {tone === 'porcelain' ? 'श्वेत स्फटिक' : 'चन्दन पत्र'}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Row 3: Roman Transliteration & Single Shloka Focus Toggles */}
            <div className="grid grid-cols-2 gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => setShowRoman((v) => !v)}
                className={`h-9 px-3 rounded-full text-xs font-serif font-semibold flex items-center justify-center gap-1.5 border transition-colors cursor-pointer touch-manipulation ${
                  showRoman
                    ? 'bg-[#1C140D] dark:bg-[#FEF08A] text-[#FEF08A] dark:text-[#422006] dark:vrind-on-gold border-[#1C140D] dark:border-[#FEF08A]'
                    : 'bg-[#FAF6EE] dark:bg-[#241D15] text-stone-700 dark:text-[#C4BCAE] border-amber-900/[0.08] dark:border-[#3A3024]'
                }`}
              >
                <Languages className="w-3.5 h-3.5 shrink-0" />
                <span>{showRoman ? 'रोमन चालू' : 'रोमन लिपि'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsMobileAppearanceOpen(false);
                  if (focusedShlokaSeo) {
                    handleExitFocusedShloka();
                  } else {
                    const target = activePad || chapterPadas[0];
                    if (target) handleOpenShlokaPage(target);
                  }
                }}
                className={`h-9 px-3 rounded-full text-xs font-serif font-semibold flex items-center justify-center gap-1.5 border transition-colors cursor-pointer touch-manipulation ${
                  focusedShlokaSeo
                    ? 'bg-[#1C140D] dark:bg-[#FEF08A] text-[#FEF08A] dark:text-[#422006] dark:vrind-on-gold border-[#1C140D] dark:border-[#FEF08A]'
                    : 'bg-[#FAF6EE] dark:bg-[#241D15] text-stone-700 dark:text-[#C4BCAE] border-amber-900/[0.08] dark:border-[#3A3024]'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5 shrink-0" />
                <span>{focusedShlokaSeo ? 'अखंड पाठ' : 'एकल श्लोक'}</span>
              </button>
            </div>
            {(activePad || chapterPadas[0]) && (
              <button
                type="button"
                onClick={() => {
                  setIsMobileAppearanceOpen(false);
                  const target = focusedPad || activePad || chapterPadas[0];
                  if (target) handleSharePad(target);
                }}
                className="w-full h-9 px-3 rounded-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/80 text-emerald-900 text-xs font-serif font-bold flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation transition-colors"
              >
                <Share2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span>चित्र (JPG) या संपूर्ण अध्याय PDF बनाएँ</span>
              </button>
            )}
          </div>
        </>
      )}

      {/* Mobile Scripture & Chapter Bottom Sheet Selector */}
      <MobileScriptureDrawer
        isOpen={isMobileDrawerOpen}
        onClose={() => setIsMobileDrawerOpen(false)}
        title={currentEpicConfig.name}
        subtitle={`${epicIndex?.totalChapters || 0} ${currentEpicConfig.chapterTerm} उपलब्ध`}
        categories={EPICS.map((e) => ({ id: e.id, label: e.shortName || e.name }))}
        activeCategory={selectedGranthaId}
        onCategoryChange={(epicId) => {
          handleSelectGrantha(epicId);
        }}
        items={filteredChapters.map((ch) => ({
          id: ch.id,
          name: ch.openingLine || ch.name,
          subtitle: ch.openingLine ? ch.name : undefined,
          section: ch.section,
          count: ch.verseCount,
          type: 'chapter' as const,
        }))}
        selectedId={selectedChapterId}
        onSelect={(chId) => {
          handleSelectChapter(chId);
        }}
      />

      {/* Master Workstation Header: Hidden on < sm so mobile jumps right into sleek Epic Switcher + Verse 1 */}
      <div className="hidden sm:block mb-4 md:mb-6 p-3.5 sm:p-5 rounded-[22px] sm:rounded-[28px] bg-white border border-neutral-200/80 shadow-2xs space-y-3 sm:space-y-4">
        {/* Top Title & Quick Routing Row */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 sm:gap-3 pb-2.5 sm:pb-3 border-b border-neutral-100">
          <div>
            <h2 className="font-rozha font-bold text-xl sm:text-2xl text-neutral-900 flex items-center gap-2">
              <BookOpen className="w-4 h-4 sm:w-5 sm:h-5 text-amber-600 shrink-0" />
              <span>{currentEpicConfig.name}</span>
              <span className="text-xs font-serif font-medium text-amber-800 bg-[#FAF8F4] px-2.5 py-0.5 rounded-full">
                {currentEpicConfig.tag}
              </span>
            </h2>
            <p className="hidden sm:block text-xs text-neutral-500 mt-1 max-w-2xl">
              {currentEpicConfig.description} • <span className="text-neutral-700 font-medium">{currentEpicConfig.author}</span>
            </p>
          </div>
        </div>

        {/* 5 Monumental Epics Segmented Pothi Grid */}
        <div className="relative p-1 sm:p-1.5 rounded-[14px] sm:rounded-[20px] bg-[#FAF8F5] border border-amber-900/10 shadow-2xs">
          <div className="relative flex overflow-x-auto no-scrollbar md:grid md:grid-cols-3 lg:grid-cols-5 gap-1.5 sm:gap-2">
            {/* Dynamic 2D Elastic Sliding Indicator for Active Epic */}
            {epicPillStyle.ready && (
              <span
                aria-hidden="true"
                className="absolute rounded-[14px] bg-[#FEF08A] pointer-events-none transition-[transform,width,height] duration-[340ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[transform,width,height] z-0 shadow-2xs"
                style={{
                  transform: `translate3d(${epicPillStyle.left}px, ${epicPillStyle.top}px, 0)`,
                  width: `${epicPillStyle.width}px`,
                  height: `${epicPillStyle.height}px`,
                  top: 0,
                  left: 0,
                }}
              />
            )}
            {EPICS.map((epic) => {
              const isSelected = selectedGranthaId === epic.id;
              const isLoadingThis = loadingGranthaId === epic.id;
              return (
                <a
                  key={epic.id}
                  ref={(el) => {
                    epicCardRefs.current[epic.id] = el;
                  }}
                  href={`/grantha/${encodeURIComponent(epic.id)}`}
                  onClick={(e) => {
                    if (!e.metaKey && !e.ctrlKey) {
                      e.preventDefault();
                      handleSelectGrantha(epic.id);
                    }
                  }}
                  className={`relative z-10 shrink-0 md:shrink flex items-center gap-2.5 p-2 sm:p-2.5 rounded-[14px] cursor-pointer select-none transition-colors duration-150 text-left border-0 no-underline ${
                    isSelected
                      ? epicPillStyle.ready
                        ? 'text-[#18181B] vrind-on-gold'
                        : 'bg-[#FEF08A] text-[#18181B] shadow-2xs vrind-on-gold'
                      : 'text-neutral-600 hover:text-neutral-900 hover:bg-black/[0.03]'
                  }`}
                >
                  {/* Authentic Miniature Pothi Spine */}
                  <div
                    className="relative w-8 h-12 rounded-[5px_7px_7px_5px] text-white flex flex-col justify-between items-center p-1 shadow-2xs shrink-0 border border-amber-300/30 overflow-hidden"
                    style={{ background: epic.coverBg }}
                  >
                    <div className="absolute left-1 top-0 bottom-0 w-0.5 bg-amber-400/40" />
                    {isLoadingThis ? (
                      <IOSSpinner size="xs" theme="white" className="z-10" />
                    ) : (
                      <div className="w-1.5 h-1.5 rounded-full bg-amber-300 shadow-2xs z-10" />
                    )}
                    <span className="text-[10.5px] font-serif font-bold text-amber-100 z-10 select-none">
                      {epic.spineGlyph}
                    </span>
                    <div className="w-4 h-0.5 bg-amber-300/60 rounded-full z-10" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`text-[10px] font-serif font-bold uppercase tracking-wider block truncate ${
                          isSelected ? 'text-[#78350F] vrind-on-gold' : 'text-neutral-600'
                        }`}
                      >
                        {epic.tag}
                      </span>
                      {isLoadingThis && (
                        <span className="inline-flex items-center text-amber-800 shrink-0">
                          <IOSSpinner size="xs" theme="amber" />
                        </span>
                      )}
                    </div>
                    <div
                      className={`font-serif font-bold text-xs sm:text-sm truncate mt-0.5 ${
                        isSelected ? 'text-[#18181B] font-black' : 'text-neutral-700'
                      }`}
                    >
                      {epic.shortName || epic.name}
                    </div>
                    <div
                      className={`text-[11px] font-serif mt-0.5 ${
                        isSelected ? 'text-[#78350F]/80 font-medium' : 'text-neutral-400'
                      }`}
                    >
                      {formatDevanagariNumerals(epic.totalVerses)} {epic.verseTerm}
                    </div>
                  </div>
                </a>
              );
            })}
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 3-Column Desk Architecture (Identical to Padavali & Chhand Sanctuary)      */}
      {/* Left Column: Sarga/Chapter Rail | Center: Main Canvas | Right: Commentary */}
      {/* ========================================================================= */}
      <div className="w-full md:flex md:items-start gap-5 sm:gap-6 lg:gap-6 2xl:gap-8">

        {/* ========================================================================= */}
        {/* Left Column: Expandable/Shrinkable Sarga/Chapter Catalog Desk             */}
        {/* ========================================================================= */}
        {!isZenMode && (
        <aside
          aria-label="अध्याय अनुक्रमणिका"
          className={`hidden md:block shrink-0 sticky top-20 sm:top-24 self-start transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isLeftCollapsed ? 'w-12' : 'w-[clamp(245px,24%,320px)]'
          }`}
        >
          {isLeftCollapsed ? (
            <div className="rounded-3xl border border-amber-900/10 bg-[#FAF8F5] shadow-xs py-3 flex flex-col items-center gap-3">
              <button
                type="button"
                onClick={toggleLeftSidebar}
                aria-expanded="false"
                aria-label="सूची पैनल खोलें (Expand Chapters Sidebar)"
                title="सूची पैनल खोलें (Expand)"
                className="w-8 h-8 rounded-full bg-[#FEF08A] hover:bg-[#FDE047] text-[#1C140D] flex items-center justify-center transition-colors cursor-pointer"
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setLeftCollapsed(false);
                  setTimeout(() => chapterSearchInputRef.current?.focus(), 60);
                }}
                aria-label={`${currentEpicConfig.chapterTerm} खोजें`}
                title={`${currentEpicConfig.chapterTerm} खोजें`}
                className="w-8 h-8 rounded-full bg-white hover:bg-amber-50 text-neutral-600 hover:text-amber-900 border border-amber-900/10 flex items-center justify-center transition-colors cursor-pointer"
              >
                <Search className="w-3.5 h-3.5" />
              </button>
              <span className="text-[10px] font-mono font-bold text-[#92400E] bg-white border border-amber-900/10 px-1.5 py-0.5 rounded-full">
                {epicIndex?.totalChapters || 0}
              </span>
              <span
                className="text-[11px] font-serif font-semibold text-neutral-500 select-none tracking-wider py-1"
                style={{ writingMode: 'vertical-rl' }}
              >
                {currentEpicConfig.kandaLabel}
              </span>
            </div>
          ) : (
            <div className="rounded-3xl border border-amber-900/10 bg-[#FAF8F5] shadow-xs overflow-hidden flex flex-col max-h-[calc(100vh-7.5rem)]">
              {/* Header with Active Scripture Name, Counter & Shrink Control */}
              <div className="p-4 border-b border-amber-900/10 space-y-2.5">
                <div className="flex items-center justify-between gap-1.5 text-xs">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <BookOpen className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                    <span className="font-serif font-bold text-neutral-900 truncate">
                      {currentEpicConfig.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-full bg-white text-[#92400E] border border-amber-900/10">
                      {epicIndex?.totalChapters || 0} {currentEpicConfig.chapterTerm}
                    </span>
                    <button
                      type="button"
                      onClick={toggleLeftSidebar}
                      aria-expanded="true"
                      aria-label="सूची पैनल संक्षिप्त करें (Shrink Chapters Sidebar)"
                      title="संक्षिप्त करें (Shrink)"
                      className="w-6 h-6 rounded-full hover:bg-amber-900/10 text-neutral-500 hover:text-neutral-900 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <PanelLeftClose className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                  {/* Instant Sarga / Chapter Search Input */}
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                    <input
                      ref={chapterSearchInputRef}
                      type="text"
                      value={chapterSearchQuery}
                      onChange={(e) => setChapterSearchQuery(e.target.value)}
                      placeholder={`${currentEpicConfig.chapterTerm} खोजें...`}
                      className="w-full pl-8 pr-3 py-1.5 text-[16px] sm:text-xs rounded-[8px] bg-white border border-neutral-200/80 focus:border-amber-400 focus:outline-none text-neutral-800 placeholder-neutral-400"
                    />
                  {chapterSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setChapterSearchQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-neutral-400 hover:text-neutral-700"
                    >
                      ✕
                    </button>
                  )}
                </div>

                {/* Section Filter Pills (Kandas / Skandhas) with Elastic Sliding Indicator */}
                {sectionsList.length > 1 && (
                  <div className="relative flex items-center gap-1 overflow-x-auto no-scrollbar p-0.5 pt-1">
                    {/* Dynamic Elastic Sliding Indicator Bar */}
                    {sectionPillStyle.ready && (
                      <span
                        aria-hidden="true"
                        className="absolute top-0.5 bottom-0 rounded-[6px] bg-[#FEF08A] pointer-events-none transition-[transform,width] duration-[340ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[transform,width] z-0 shadow-2xs"
                        style={{
                          transform: `translate3d(${sectionPillStyle.left}px, 0, 0)`,
                          width: `${sectionPillStyle.width}px`,
                          left: 0,
                        }}
                      />
                    )}
                    <button
                      ref={(el) => {
                        sectionRefs.current['all'] = el;
                      }}
                      type="button"
                      onClick={() => setTocFilterSection('all')}
                      className={`relative z-10 px-2.5 py-0.5 rounded-[6px] text-[10px] font-semibold whitespace-nowrap cursor-pointer transition-colors duration-150 select-none ${
                        tocFilterSection === 'all'
                          ? sectionPillStyle.ready
                            ? 'text-[#78350F] font-bold vrind-on-gold'
                            : 'bg-[#FEF08A] text-[#78350F] font-bold vrind-on-gold'
                          : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100/50'
                      }`}
                    >
                      समस्त
                    </button>
                    {sectionsList.map((sec) => (
                      <button
                        key={sec}
                        ref={(el) => {
                          sectionRefs.current[sec] = el;
                        }}
                        type="button"
                        onClick={() => setTocFilterSection(sec)}
                        className={`relative z-10 px-2.5 py-0.5 rounded-[6px] text-[10px] font-semibold whitespace-nowrap cursor-pointer transition-colors duration-150 select-none ${
                          tocFilterSection === sec
                            ? sectionPillStyle.ready
                              ? 'text-[#78350F] font-bold vrind-on-gold'
                              : 'bg-[#FEF08A] text-[#78350F] font-bold vrind-on-gold'
                            : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100/50'
                        }`}
                      >
                        {sec}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Scrollable Chapters List (Clean zero-overlap active highlighting) */}
              <div className="relative flex-1 overflow-y-auto p-2 space-y-1">
                {loadingGranthaId || loadingIndex ? (
                  <div className="py-16 flex flex-col items-center justify-center text-center space-y-2">
                    <IOSSpinner size="sm" theme="amber" />
                    <p className="font-serif text-xs text-neutral-400">अनुक्रमणिका संकलित हो रही है...</p>
                  </div>
                ) : (
                  filteredChapters.map((ch) => {
                    const isSelected = ch.id === selectedChapterId;
                    return (
                      <a
                        key={ch.id}
                        href={`/grantha/${encodeURIComponent(selectedGranthaId)}/${encodeURIComponent(ch.id)}`}
                        style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 56px' }}
                        onClick={(e) => {
                          if (!e.metaKey && !e.ctrlKey) {
                            e.preventDefault();
                            handleSelectChapter(ch.id);
                          }
                        }}
                        className={`relative z-10 w-full text-left p-2.5 rounded-[10px] text-xs font-semibold flex items-center justify-between transition-colors duration-150 cursor-pointer select-none no-underline ${
                          isSelected
                            ? 'bg-[#FEF08A] text-[#422006] font-semibold vrind-on-gold'
                            : 'hover:bg-[#F5EFE3] dark:hover:bg-[#262019] text-neutral-700 dark:text-[#EAE3D2]'
                        }`}
                      >
                        <div className="min-w-0 pr-2">
                          <div className="truncate font-serif">{ch.openingLine || ch.name}</div>
                          <div
                            className={`text-[10px] font-mono mt-0.5 truncate ${
                              isSelected ? 'text-[#5C3D11]' : 'text-neutral-500 dark:text-[#9C9282]'
                            }`}
                          >
                            {ch.openingLine ? ch.name : ch.section}
                          </div>
                        </div>
                        <span
                          className={`text-[10px] font-mono shrink-0 px-1.5 py-0.5 rounded-[5px] ${
                            isSelected
                              ? 'bg-[#422006]/10 text-[#422006]'
                              : 'bg-black/5 dark:bg-white/10 text-neutral-600 dark:text-[#C4BCAE]'
                          }`}
                        >
                          {ch.verseCount} {currentEpicConfig.verseTerm}
                        </span>
                      </a>
                    );
                  })
                )}
              </div>
            </div>
          )}
          </aside>
        )}

        {/* ========================================================================= */}
        {/* Center Column: Continuous Sacred Shloka Reading Stream                    */}
        {/* ========================================================================= */}
        <article
          id="epic-canvas-top"
          className={`min-w-0 w-full md:flex-1 ${
            isZenMode || (isLeftCollapsed && isRightCollapsed) ? 'max-w-4xl mx-auto' : ''
          } ${
            paperTone === 'chandan' ? 'bg-transparent sm:bg-[#FAF6EE]' : 'bg-transparent sm:bg-white'
          } rounded-none sm:rounded-[28px] p-0 sm:p-8 xl:p-9 2xl:p-10 min-h-[calc(100vh-8rem)] shadow-none sm:shadow-[0_2px_16px_rgba(24,24,27,0.025)] transition-colors duration-200`}
        >
          {/* Clean Wayfinder Breadcrumb Trail */}
          <header className="hidden sm:block space-y-4 mb-6 pb-5 border-b border-amber-900/10">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <nav aria-label="Breadcrumb" className="text-xs font-serif text-neutral-500">
                <ol className="flex flex-wrap items-center gap-1.5 list-none p-0 m-0">
                  <li>
                    <a
                      href="/"
                      onClick={(e) => {
                        if (!e.metaKey && !e.ctrlKey) {
                          e.preventDefault();
                          handleExitFocusedShloka();
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }
                      }}
                      className="hover:text-amber-800 text-neutral-500 no-underline transition-colors"
                    >
                      महाग्रंथ
                    </a>
                  </li>
                  <li aria-hidden="true" className="text-neutral-300">›</li>
                  <li>
                    <a
                      href={`/grantha/${encodeURIComponent(selectedGranthaId)}`}
                      onClick={(e) => {
                        if (!e.metaKey && !e.ctrlKey) {
                          e.preventDefault();
                          handleExitFocusedShloka();
                        }
                      }}
                      className="hover:text-amber-800 text-amber-800 font-semibold no-underline"
                    >
                      {currentEpicConfig.name}
                    </a>
                  </li>
                  {currentChapter && (
                    <>
                      <li aria-hidden="true" className="text-neutral-300">›</li>
                      <li>
                        <a
                          href={`/grantha/${encodeURIComponent(selectedGranthaId)}/${encodeURIComponent(selectedChapterId)}`}
                          onClick={(e) => {
                            if (!e.metaKey && !e.ctrlKey) {
                              e.preventDefault();
                              handleExitFocusedShloka();
                            }
                          }}
                          className={`no-underline hover:text-amber-800 ${
                            focusedShlokaSeo ? 'font-semibold text-neutral-700' : 'font-bold text-[#18181B]'
                          }`}
                        >
                          {currentChapter.name}
                        </a>
                      </li>
                    </>
                  )}
                  {focusedShlokaSeo && focusedPad && (
                    <>
                      <li aria-hidden="true" className="text-neutral-300">›</li>
                      <li className="px-2 py-0.5 rounded-full bg-[#FEF08A] text-[#78350F] font-bold truncate max-w-[240px]">
                        {currentEpicConfig.verseTerm} {formatDevanagariNumerals(focusedPad.verseNumber || (focusedPadIndex >= 0 ? focusedPadIndex + 1 : 1))}
                      </li>
                    </>
                  )}
                </ol>
              </nav>

              {focusedShlokaSeo ? (
                <span className="px-2.5 py-0.5 rounded-full bg-[#FAF8F4] text-neutral-600 text-[11px] font-mono font-semibold">
                  {focusedShlokaSeo.refLabel}
                </span>
              ) : (
                !loadingGranthaId && !loadingChapter && (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FAF8F4] text-neutral-600 text-[11px] font-serif font-semibold">
                    कुल {formatDevanagariNumerals(chapterPadas.length)} {currentEpicConfig.verseTerm}
                  </span>
                )
              )}
            </div>

            {/* Clean Editorial Title (never sticky-overlapping content) */}
            <h1 className="sanctuary-ssr-title font-rozha font-bold text-2xl sm:text-[32px] text-[#18181B] leading-[1.3]">
              {focusedShlokaSeo
                ? focusedShlokaSeo.h1Title
                : !loadingGranthaId && currentChapter
                  ? (currentChapter.openingLine || currentChapter.name)
                  : 'पावन पाठ'}
            </h1>

            {/* Framed Praneta / Author Strip */}
            <div className="rounded-[16px] bg-[#FAF8F4] p-2 sm:px-3 sm:py-2 flex flex-wrap items-center justify-between gap-2.5">
              <div className="inline-flex items-center gap-2.5 p-1 pr-2 min-w-0">
                <img
                  src={getSaintPortrait({ name: currentEpicConfig.author })}
                  alt={`${currentEpicConfig.author} — ${currentEpicConfig.name} प्रणेता`}
                  className="w-9 h-9 rounded-full object-cover object-top bg-[#EFE7D8] shrink-0"
                />
                <div className="min-w-0">
                  <span className="font-serif font-bold text-xs sm:text-sm text-[#18181B] block leading-tight">
                    प्रणेता: {currentEpicConfig.author}
                  </span>
                  <span className="text-[11px] font-laila text-amber-800 block truncate">
                    {!loadingGranthaId && currentChapter?.section
                      ? `${currentChapter.section} • ${currentEpicConfig.tag}`
                      : `${currentEpicConfig.tag} • सनातन महाग्रंथ पारायण`}
                  </span>
                </div>
              </div>

              {focusedShlokaSeo && currentChapter && (
                <button
                  type="button"
                  onClick={handleExitFocusedShloka}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-[#1C140D] hover:bg-[#2F2217] text-[#FEF08A] text-xs font-serif font-bold transition-colors cursor-pointer shrink-0"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>संपूर्ण {currentEpicConfig.chapterTerm} देखें ({formatDevanagariNumerals(chapterPadas.length)})</span>
                </button>
              )}
            </div>

            {/* Unified Concentric Comfort & Action Toolbar (14px - 6px = 8px inner radius) */}
            <div className="rounded-[14px] bg-[#FAF8F4] p-1.5 flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPaperTone((t) => (t === 'porcelain' ? 'chandan' : 'porcelain'))}
                  className="px-3 py-1.5 rounded-[8px] bg-white hover:bg-[#F5EFE3] text-xs font-serif font-semibold text-neutral-800 cursor-pointer shadow-[0_1px_2px_rgba(24,24,27,0.03)] transition-colors"
                  title="पत्र रंग (Paper Atmosphere)"
                >
                  {paperTone === 'chandan' ? 'पृष्ठ: चन्दन' : 'पृष्ठ: श्वेत'}
                </button>

                <div className="inline-flex items-center rounded-[8px] bg-white p-0.5 shadow-[0_1px_2px_rgba(24,24,27,0.03)]">
                  {(['sm', 'md', 'lg'] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setFontSize(sz)}
                      className={`px-2.5 py-1 rounded-[6px] text-xs font-bold cursor-pointer transition-colors ${
                        fontSize === sz ? 'bg-[#FEF08A] text-[#78350F]' : 'text-neutral-600 hover:text-neutral-900'
                      }`}
                    >
                      {sz === 'sm' ? 'अ' : sz === 'md' ? 'आ' : 'बड़ा'}
                    </button>
                  ))}
                </div>

                <IndicScriptSwitcher />

                <button
                  type="button"
                  onClick={() => setShowRoman((v) => !v)}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] text-xs font-serif font-semibold cursor-pointer transition-colors ${
                    showRoman
                      ? 'bg-[#FEF08A] text-[#78350F]'
                      : 'bg-white text-neutral-700 hover:bg-[#F5EFE3] shadow-[0_1px_2px_rgba(24,24,27,0.03)]'
                  }`}
                  title="रोमन लिप्यन्तरण (Roman / Hinglish)"
                >
                  <Languages className="w-3.5 h-3.5" />
                  <span>रोमन उच्चारण</span>
                </button>
              </div>

              <div className="flex items-center gap-1">
                {focusedShlokaSeo && focusedPad && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleCopyPad(focusedPad)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-white hover:bg-[#F5EFE3] text-xs font-serif font-semibold text-neutral-700 cursor-pointer shadow-[0_1px_2px_rgba(24,24,27,0.03)] transition-colors"
                    >
                      {copiedSlug === (focusedPad.slug || focusedPad.id) ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedSlug === (focusedPad.slug || focusedPad.id) ? 'कॉपी हुआ' : 'श्लोक कॉपी'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSharePad(focusedPad)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-emerald-50 hover:bg-emerald-100 text-xs font-serif font-bold text-emerald-800 cursor-pointer transition-colors"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>साझा करें</span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setIsZenMode((z) => !z)}
                  className={`w-8 h-8 rounded-[8px] flex items-center justify-center cursor-pointer transition-colors ${
                    isZenMode
                      ? 'bg-[#1C140D] text-[#FEF08A]'
                      : 'bg-white hover:bg-[#F5EFE3] text-neutral-700 shadow-[0_1px_2px_rgba(24,24,27,0.03)]'
                  }`}
                  title={isZenMode ? 'साइडबार दिखाएं (Esc)' : 'एकाग्र पठन (Focus Mode)'}
                  aria-label="Toggle Epic Focus Mode"
                >
                  {isZenMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </header>

          {/* Mobile Epics Sanctuary Header & Quick Reading Controls (< sm) */}
          <div className="sm:hidden rounded-[20px] bg-[#FAF8F4] p-3 mb-3 space-y-2.5">
            {/* Compact 5-Epic Selector Pill Strip */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {EPICS.map((epic) => {
                const isSelected = selectedGranthaId === epic.id;
                return (
                  <button
                    key={epic.id}
                    type="button"
                    onClick={() => handleSelectGrantha(epic.id)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-serif font-bold shrink-0 cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-[#FEF08A] text-[#78350F]'
                        : 'bg-white text-neutral-600'
                    }`}
                  >
                    {epic.shortName || epic.name}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setDarshanLightboxIndex(0)}
                aria-label={`पूर्ण दर्शन खोलें: ${activeEpicDarshan.caption}`}
                title="पूर्ण स्क्रीन दर्शन"
                className="w-11 h-11 rounded-[10px] overflow-hidden bg-[#EFE7D8] shrink-0 cursor-zoom-in"
              >
                <img
                  src={toFullAssetUrl(activeEpicDarshan.src)}
                  alt={activeEpicDarshan.caption}
                  className="w-full h-full object-cover object-top"
                  loading="eager"
                />
              </button>
              <div className="min-w-0 flex-1">
                <div className="text-[10.5px] font-serif font-bold text-amber-800 truncate">
                  {currentEpicConfig.name} • {!loadingGranthaId && currentChapter?.section ? currentChapter.section : 'पारायण'}
                </div>
                {focusedShlokaSeo ? (
                  <p className="font-rozha text-lg font-bold text-neutral-900 leading-snug mt-0.5">
                    {focusedShlokaSeo.h1Title}
                  </p>
                ) : (
                  <h2 className="font-rozha text-base font-bold text-neutral-900 truncate leading-tight">
                    {!loadingGranthaId && currentChapter ? currentChapter.name : 'पावन पाठ'}
                  </h2>
                )}
                <div className="text-[11px] font-serif text-neutral-500">
                  {loadingGranthaId || loadingChapter
                    ? 'संकलित हो रहा है...'
                    : focusedShlokaSeo
                      ? `${currentChapter?.name || ''} • ${focusedShlokaSeo.refLabel}`
                      : `${formatDevanagariNumerals(chapterPadas.length)} ${currentEpicConfig.verseTerm}`}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar pt-0.5">
              <div className="flex items-center gap-1.5 shrink-0">
                <IndicScriptSwitcher variant="compact" />
                <button
                  type="button"
                  onClick={() => setShowRoman((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-serif font-bold transition-colors cursor-pointer ${
                    showRoman ? 'bg-[#FEF08A] text-[#78350F]' : 'bg-white text-neutral-700'
                  }`}
                >
                  <Languages className="w-3 h-3" />
                  <span>Roman</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPaperTone((t) => (t === 'porcelain' ? 'chandan' : 'porcelain'))}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-serif font-bold transition-colors cursor-pointer ${
                    paperTone === 'chandan' ? 'bg-[#FEF08A] text-[#78350F]' : 'bg-white text-neutral-700'
                  }`}
                >
                  {paperTone === 'porcelain' ? 'चन्दन' : 'श्वेत'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (focusedShlokaSeo) {
                      handleExitFocusedShloka();
                    } else {
                      const target = activePad || chapterPadas[0];
                      if (target) handleOpenShlokaPage(target);
                    }
                  }}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-serif font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    focusedShlokaSeo ? 'bg-[#1C140D] text-[#FEF08A]' : 'bg-white text-[#78350F]'
                  }`}
                >
                  {focusedShlokaSeo ? 'अखंड पाठ' : 'एकल श्लोक'}
                </button>
                {(activePad || chapterPadas[0]) && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = focusedPad || activePad || chapterPadas[0];
                      if (target) handleSharePad(target);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 hover:bg-emerald-100 text-[11px] font-serif font-bold text-emerald-800 border border-emerald-200/70 transition-colors cursor-pointer whitespace-nowrap"
                    title="श्लोक चित्र (JPG) या संपूर्ण अध्याय PDF साझा करें"
                  >
                    <Share2 className="w-3 h-3 shrink-0" />
                    <span>PDF / साझा</span>
                  </button>
                )}
              </div>

              <div className="flex items-center bg-white p-0.5 rounded-full text-[11px] font-sans shrink-0">
                {(['sm', 'md', 'lg'] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setFontSize(sz)}
                    className={`px-2 py-0.5 rounded-full cursor-pointer transition-colors ${
                      fontSize === sz ? 'bg-[#FEF08A] text-[#78350F] font-bold' : 'text-neutral-500'
                    }`}
                  >
                    {sz === 'sm' ? 'अ' : sz === 'md' ? 'आ' : 'बड़ा'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Reading Stream */}
          {loadingGranthaId || loadingChapter ? (
            <div className="py-24 px-6 flex flex-col items-center justify-center text-center space-y-3 select-none">
              <IOSSpinner size="md" theme="amber" />
              <p className="font-serif font-bold text-base sm:text-lg text-neutral-800">
                {currentEpicConfig.name} {currentChapter?.name && !loadingGranthaId ? `• ${currentChapter.name}` : ''} संकलित हो रहा है...
              </p>
              <p className="font-serif text-xs text-neutral-400">
                पावन मूल शास्त्र पाठ संकलित हो रहा है (~15-35 KB)
              </p>
            </div>
          ) : chapterPadas.length === 0 ? (
            <div
              role="status"
              data-testid="mahagranth-empty-error"
              className="my-8 rounded-[24px] bg-[#FAF8F4] dark:bg-[#1C1713] border border-amber-900/15 py-16 px-6 flex flex-col items-center justify-center text-center space-y-4"
            >
              <BookOpen className="w-8 h-8 text-amber-700/70" />
              <div className="space-y-1.5 max-w-md">
                <p className="font-serif font-bold text-base sm:text-lg text-[#18181B] dark:text-[#F5EFE6]">
                  अध्याय पाठ उपलब्ध नहीं हो सका
                </p>
                <p className="font-laila text-xs sm:text-sm text-[#57534E] dark:text-[#A8A29E]">
                  {chapterError || 'इंटरनेट कनेक्शन जाँचें और पुनः प्रयास करें।'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleRetryChapter}
                disabled={isRetryingChapter}
                aria-busy={isRetryingChapter}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#1C140D] text-[#FEF08A] dark:bg-[#FEF08A] dark:text-[#1C140D] text-xs font-serif font-bold cursor-pointer disabled:opacity-60 active:scale-95 transition-colors"
              >
                {isRetryingChapter ? (
                  <IOSSpinner size="xs" theme="amber" />
                ) : (
                  <RotateCcw className="w-3.5 h-3.5" />
                )}
                <span>{isRetryingChapter ? 'पुनः लोड हो रहा है...' : 'पुनः प्रयास करें'}</span>
              </button>
            </div>
          ) : (
            <div className={`space-y-6 transition-opacity duration-200 ${loadingChapter ? 'opacity-50 pointer-events-none' : 'opacity-100'}`}>
              {/* Dedicated Shloka Spotlight View (decoupled from ScrollSpy to prevent flicker/jumps) */}
              {focusedShlokaSeo && focusedPad && (
                <section aria-label="चयनित श्लोक पाठ" className="space-y-5 mb-8">
                  <div
                    style={{ cornerShape: 'squircle' } as React.CSSProperties}
                    className={`rounded-[20px] p-5 sm:p-8 space-y-6 border border-amber-200/70 ${
                      paperTone === 'chandan' ? 'bg-[#F4EBD7]' : 'bg-[#FAF8F4]'
                    }`}
                  >
                    <div className="flex items-center justify-center gap-3 text-[11px] font-serif text-amber-800/80 select-none">
                      <span className="h-px w-8 bg-amber-800/20" />
                      <span>॥ {currentEpicConfig.name} • {focusedShlokaSeo.refLabel} ॥</span>
                      <span className="h-px w-8 bg-amber-800/20" />
                    </div>

                    {(focusedPad.verses && focusedPad.verses.length > 0 && focusedPad.verses[0]?.linesDevanagari?.length > 0
                      ? focusedPad.verses
                      : [{ stanzaNumber: 1, linesDevanagari: [focusedPad.titleDevanagari], linesTransliteration: [], linesEnglish: [] }]
                    ).map((stanza, sIdx) => (
                      <div key={`${stanza.stanzaNumber}-${sIdx}`} className="max-w-2xl mx-auto text-center space-y-3">
                        <DevotionalVersePresenter
                          lines={stanza.linesDevanagari}
                          fontClass="font-laila"
                          fontSize={fontSize}
                          textAlignClass="text-center"
                          variant="shloka"
                          currentTheme={{
                            lineColor: 'text-[#18181B]',
                            titleColor: 'text-[#78350F]',
                            metaColor: 'text-[#92400E]',
                          }}
                          hideToolbar={true}
                          script={indicScript}
                          tamilSuperscripts={tamilSuperscripts}
                        />
                        {showRoman && (stanza.linesDevanagari?.length ?? 0) > 0 && (
                          <div className="text-xs sm:text-sm text-amber-900/80 font-serif italic space-y-1 pt-1">
                            {((stanza.linesTransliteration?.length ?? 0) > 0
                              ? stanza.linesTransliteration!
                              : stanza.linesDevanagari.map((l) => transliterateDevanagari(l))
                            ).map((rl, rIdx) => (
                              <p key={rIdx} className="m-0">{rl}</p>
                            ))}
                          </div>
                        )}
                        {stanza.linesEnglish && stanza.linesEnglish.length > 0 && (
                          <p className="text-xs sm:text-sm text-neutral-700 font-serif leading-relaxed max-w-2xl mx-auto pt-2 border-t border-amber-900/10">
                            {stanza.linesEnglish.join(' ')}
                          </p>
                        )}
                      </div>
                    ))}

                    <div className="pt-2">
                      <InlinePurportCard pad={focusedPad} isOpen={true} autoFetch={false} />
                    </div>
                  </div>

                  {/* Clean Bidirectional Shloka Navigation (Single crisp row on mobile & desktop) */}
                  <nav
                    aria-label="श्लोक क्रम"
                    className="rounded-[16px] bg-[#FAF8F4] p-1.5 sm:p-2.5 flex items-center justify-between gap-1.5 sm:gap-2"
                  >
                    {prevFocusedPad ? (
                      <button
                        type="button"
                        onClick={() => handleOpenShlokaPage(prevFocusedPad)}
                        className="inline-flex items-center gap-1 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-[10px] bg-white hover:bg-[#FEF08A] text-[11px] sm:text-xs font-serif font-bold text-[#78350F] cursor-pointer transition-colors shadow-[0_1px_2px_rgba(24,24,27,0.03)] whitespace-nowrap"
                      >
                        <ChevronLeft className="w-3.5 h-3.5 shrink-0" />
                        <span>पूर्व ({formatDevanagariNumerals(prevFocusedPad.verseNumber || focusedPadIndex)})</span>
                      </button>
                    ) : <span />}

                    <button
                      type="button"
                      onClick={handleExitFocusedShloka}
                      className="px-2 sm:px-3 py-1.5 rounded-[10px] text-[11px] sm:text-xs font-serif font-semibold text-amber-900 hover:bg-white cursor-pointer transition-colors whitespace-nowrap truncate"
                    >
                      संपूर्ण {currentEpicConfig.chapterTerm} ({formatDevanagariNumerals(chapterPadas.length)})
                    </button>

                    {nextFocusedPad ? (
                      <button
                        type="button"
                        onClick={() => handleOpenShlokaPage(nextFocusedPad)}
                        className="inline-flex items-center gap-1 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-[10px] bg-[#FEF08A] hover:bg-[#FDE047] text-[11px] sm:text-xs font-serif font-bold text-[#78350F] cursor-pointer transition-colors whitespace-nowrap"
                      >
                        <span>अगला ({formatDevanagariNumerals(nextFocusedPad.verseNumber || focusedPadIndex + 2)})</span>
                        <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                      </button>
                    ) : <span />}
                  </nav>

                  {chapterPadas.length > 1 && (
                    <div className="flex items-center gap-3 pt-4">
                      <span className="h-px flex-1 bg-amber-900/10" />
                      <span className="text-xs font-serif font-bold text-amber-900/75">
                        {currentChapter?.name || currentEpicConfig.name} — अन्य {currentEpicConfig.verseTerm}
                      </span>
                      <span className="h-px flex-1 bg-amber-900/10" />
                    </div>
                  )}
                </section>
              )}

              {chapterPadas
                .filter((pad) => !(focusedShlokaSeo && focusedPad && pad.id === focusedPad.id))
                .slice(0, verseRenderLimit)
                .map((pad, idx) => (
                  <EpicShlokaCard
                    key={pad.id}
                    pad={pad}
                    index={idx}
                    selectedGranthaId={selectedGranthaId}
                    selectedChapterId={selectedChapterId}
                    verseTerm={currentEpicConfig.verseTerm}
                    fontSize={fontSize}
                    showRoman={showRoman}
                    indicScript={indicScript}
                    tamilSuperscripts={tamilSuperscripts}
                    isActive={activeVerseId === pad.id}
                    isBookmarked={bookmarkMatchesPadId(bookmarkRecords, [pad.id, pad.slug]) || bookmarkedIds.includes(pad.id)}
                    isPurportOpen={activePurportId === pad.id}
                    isCopied={copiedSlug === (pad.slug || pad.id)}
                    onFocusVerse={handleFocusVerse}
                    onOpenShlokaPage={handleOpenShlokaPage}
                    onCopyPad={handleCopyPad}
                    onSharePad={handleSharePad}
                    onToggleBookmark={handleToggleBookmark}
                    onTogglePurport={handleTogglePurport}
                  />
                ))}

              {chapterPadas.length > verseRenderLimit && (
                <div ref={streamSentinelRef} className="py-4 flex items-center justify-center">
                  <button
                    type="button"
                    onClick={() => setVerseRenderLimit((prev) => Math.min(chapterPadas.length, prev + 30))}
                    className="px-4 py-2 rounded-full bg-[#FAF8F4] hover:bg-[#FEF08A] text-xs font-serif font-bold text-[#78350F] border border-amber-900/15 transition-colors cursor-pointer"
                  >
                    शेष {formatDevanagariNumerals(chapterPadas.length - verseRenderLimit)} {currentEpicConfig.verseTerm} और दिखाएँ
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Sequential Chapter Transition Footer */}
          <div className="mt-12 pt-6 border-t border-stone-200/60 grid grid-cols-1 sm:grid-cols-2 gap-3 select-none">
            {prevChapter ? (
              <a
                href={`/grantha/${encodeURIComponent(selectedGranthaId)}/${encodeURIComponent(prevChapter.id)}`}
                onClick={(e) => {
                  if (!e.metaKey && !e.ctrlKey) {
                    e.preventDefault();
                    handleSelectChapter(prevChapter.id);
                  }
                }}
                className="p-3.5 rounded-[14px] bg-stone-100 hover:bg-stone-200/80 active:bg-stone-200 text-xs font-serif font-bold text-stone-800 flex items-center gap-2.5 cursor-pointer transition-colors shadow-2xs no-underline"
              >
                <ChevronLeft className="w-4 h-4 text-stone-500 shrink-0" />
                <div className="min-w-0 text-left">
                  <span className="text-[10px] text-stone-500 font-sans block">पिछला {currentEpicConfig.chapterTerm}</span>
                  <span className="truncate block">{prevChapter.name}</span>
                </div>
              </a>
            ) : <div className="hidden sm:block" />}

            {nextChapter && (
              <a
                href={`/grantha/${encodeURIComponent(selectedGranthaId)}/${encodeURIComponent(nextChapter.id)}`}
                onClick={(e) => {
                  if (!e.metaKey && !e.ctrlKey) {
                    e.preventDefault();
                    handleSelectChapter(nextChapter.id);
                  }
                }}
                className="p-3.5 rounded-[14px] bg-[#FEF08A] hover:bg-amber-300 active:bg-amber-300/90 text-xs font-serif font-bold text-[#78350F] flex items-center justify-between gap-2.5 cursor-pointer transition-colors shadow-2xs no-underline"
              >
                <div className="min-w-0 text-left">
                  <span className="text-[10px] text-[#92400E] font-sans block">अगला {currentEpicConfig.chapterTerm}</span>
                  <span className="truncate block">{nextChapter.name}</span>
                </div>
                <ChevronRight className="w-4 h-4 text-[#78350F] shrink-0" />
              </a>
            )}
          </div>

          {/* Sacred Correlated Discovery Nexus */}
          <SacredDiscoveryShelf
            entityType="story"
            entitySlug={currentEpicConfig.id}
            title={`${currentEpicConfig.name} • आगे की साधना यात्रा`}
          />

          {/* Sacred Colophon / Chapter Dedication */}
          <div className="mt-12 pt-6 pb-2 text-center select-none flex flex-col items-center justify-center space-y-2 border-t border-amber-900/10">
            <div className="flex items-center gap-2 text-amber-800/60 text-xs font-serif">
              <span className="w-8 h-px bg-amber-900/20" />
              <span>॥ ॐ तत्सत् ॥</span>
              <span className="w-8 h-px bg-amber-900/20" />
            </div>
            <p className="text-[11px] font-serif text-neutral-400">
              {currentEpicConfig.name} • सनातन महाग्रंथ पारायण
            </p>
            <button
              type="button"
              onClick={() => {
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="mt-1 px-3.5 py-1.5 rounded-full text-xs font-serif bg-amber-50 hover:bg-amber-100/80 text-amber-900 border border-amber-200/60 cursor-pointer transition-colors"
            >
              ↑ शीर्ष पर जाएँ (Back to Top)
            </button>
          </div>
        </article>

        {/* ========================================================================= */}
        {/* Right Column: Dedicated Epic Commentary Desk (Expand / Shrink)            */}
        {/* ========================================================================= */}
        {!isZenMode && (
        <aside
          aria-label="महाग्रंथ भावार्थ साइडबार"
          className={`hidden xl:block shrink-0 sticky top-20 sm:top-24 self-start transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isRightCollapsed ? 'w-12' : 'w-[clamp(255px,24%,325px)]'
          }`}
        >
          {isRightCollapsed ? (
            <div className="bg-[#FAF8F5] rounded-2xl border border-amber-900/15 shadow-xs p-1.5 flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={toggleRightSidebar}
                aria-label="भावार्थ साइडबार विस्तारित करें (Expand Commentary Sidebar)"
                aria-expanded="false"
                title="भावार्थ व टीका विस्तारित करें"
                className="w-9 h-9 rounded-[10px] bg-amber-50 hover:bg-[#FEF08A] text-[#78350F] flex items-center justify-center transition-colors cursor-pointer shrink-0 border border-amber-900/10"
              >
                <PanelRightOpen className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={toggleRightSidebar}
                aria-label="दर्शन व टीका खोलें"
                title={currentEpicConfig.name}
                className="w-9 h-9 rounded-[10px] overflow-hidden border border-amber-900/15 bg-[#1A120B] cursor-pointer shrink-0"
              >
                <img
                  src={getEpicDarshanVisual(selectedGranthaId).src}
                  alt={getEpicDarshanVisual(selectedGranthaId).caption}
                  className="w-full h-full object-cover object-[center_20%]"
                  loading="lazy"
                  decoding="async"
                />
              </button>
              <div className="w-6 h-px bg-amber-900/10" />
              <div className="flex flex-col items-center gap-1.5 py-1.5 select-none">
                <span className="text-[10px] font-mono font-bold text-[#78350F] bg-[#FEF08A] px-1.5 py-0.5 rounded-md">
                  {formatDevanagariNumerals(activePad?.verseNumber || (activeVerseIndex >= 0 ? activeVerseIndex + 1 : 1))}
                </span>
                <span className="text-[10px] font-serif font-semibold text-amber-900/75 [writing-mode:vertical-rl] tracking-wider py-1">
                  भावार्थ व टीका
                </span>
              </div>
            </div>
          ) : (
            <div className="space-y-4 max-h-[calc(100vh-7.5rem)] overflow-y-auto custom-scroll pr-0.5">
              {/* Multi-Variation Sacred Contemplative Darshan Gallery (Kanda & Skandha Aware) */}
              <div className="relative">
                <SacredDarshanGallery
                  variations={getEpicChapterVariations(
                    selectedGranthaId,
                    `${currentChapter?.section || ''} ${currentChapter?.name || ''}`,
                    activePad?.id || `${selectedGranthaId}_${selectedChapterId}`,
                    4
                  )}
                  entityTitle={currentChapter?.name || currentEpicConfig.name}
                  entitySubtitle={currentEpicConfig.name}
                  variant="sidebar"
                  eagerFirst={false}
                />
              </div>
              <div className="rounded-3xl border border-amber-900/10 bg-[#FAF8F5] p-5 shadow-xs transition-colors duration-300">
                {/* Header */}
                <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-amber-900/10">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-[#FEF08A] flex items-center justify-center text-[#78350F] shrink-0">
                      <Feather className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-serif font-bold text-sm text-neutral-900 truncate">
                        महाग्रंथ भावार्थ व टीका
                      </h3>
                      <span className="text-[10px] text-amber-800 font-mono font-semibold block truncate">
                        Sanatan Purport & Guidance
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={toggleRightSidebar}
                    aria-label="भावार्थ साइडबार संक्षिप्त करें"
                    title="संक्षिप्त करें (Shrink)"
                    className="w-7 h-7 rounded-lg text-neutral-500 hover:text-[#78350F] hover:bg-amber-100/70 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                  >
                    <PanelRightClose className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Active Shloka Indicator Pill */}
                {activePad && (
                  <div className="bg-white rounded-2xl p-3 border border-amber-900/10 shadow-2xs space-y-1.5 mb-3">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-mono font-bold text-[#78350F] bg-[#FEF08A] px-2 py-0.5 rounded-md">
                        {currentEpicConfig.verseTerm} {formatDevanagariNumerals(activePad?.verseNumber || (activeVerseIndex >= 0 ? activeVerseIndex + 1 : 1))}
                      </span>
                      <span className="font-serif text-neutral-500 truncate max-w-[150px]">
                        {currentChapter?.name}
                      </span>
                    </div>
                    <h4 className="font-serif font-bold text-xs text-neutral-900 line-clamp-2">
                      {activePad.titleDevanagari}
                    </h4>
                  </div>
                )}

                {/* Divine Summary / Purport Card */}
                <div className="bg-[#FEF9C3]/75 border border-amber-200/80 rounded-2xl p-3.5 text-xs text-[#451A03] leading-relaxed shadow-2xs space-y-2 mb-3">
                  <div className="flex items-center gap-1.5 text-neutral-900 font-serif font-bold text-xs">
                    <Sparkles className="w-3.5 h-3.5 text-[#CA8A04]" />
                    <span>दिव्य भाव संक्षेप एवं शास्त्रीय मर्म</span>
                  </div>
                  <p className="text-xs leading-relaxed text-[#451A03] font-serif font-normal">
                    {activePad?.verses?.[0]?.linesEnglish?.join(' ') ||
                      activePad?.verses?.[0]?.linesTransliteration?.join(' ') ||
                      `${currentEpicConfig.name} का यह पावन श्लोक प्रभु के दिव्य स्वरूप, धर्म एवं आत्म-कल्याण का पवित्र सोपान है।`}
                  </p>
                </div>

                {/* Quick Jump Grid for Current Chapter Shlokas */}
                <div className="space-y-1.5 pt-2 border-t border-amber-900/10">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-amber-800 block">
                    वर्तमान {currentEpicConfig.chapterTerm} के {currentEpicConfig.verseTerm} ({chapterPadas.length})
                  </span>
                  <div
                    ref={shlokaGridContainerRef}
                    dir="ltr"
                    translate="no"
                    className="notranslate relative grid grid-cols-5 gap-1.5 max-h-[30vh] overflow-y-auto no-scrollbar pt-1 p-0.5"
                  >
                    {/* Dynamic 2D Elastic Sliding Indicator Bar */}
                    {shlokaPillStyle.ready && (
                      <span
                        aria-hidden="true"
                        className="absolute rounded-[6px] bg-[#FEF08A] pointer-events-none transition-[transform,width,height] duration-[340ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[transform,width,height] z-0 shadow-2xs"
                        style={{
                          transform: `translate3d(${shlokaPillStyle.left}px, ${shlokaPillStyle.top}px, 0)`,
                          width: `${shlokaPillStyle.width}px`,
                          height: `${shlokaPillStyle.height}px`,
                          top: 0,
                          left: 0,
                        }}
                      />
                    )}
                    {chapterPadas.map((pad, idx) => {
                      const isSelected = activeVerseId === pad.id;
                      return (
                        <button
                          key={pad.id}
                          ref={(el) => {
                            shlokaGridRefs.current[pad.id] = el;
                          }}
                          type="button"
                          onClick={() => {
                            isProgrammaticEpicScrollRef.current = true;
                            if (epicScrollTimeoutRef.current) clearTimeout(epicScrollTimeoutRef.current);
                            epicScrollTimeoutRef.current = setTimeout(() => {
                              isProgrammaticEpicScrollRef.current = false;
                            }, 900);
                            setActiveVerseId(pad.id);
                            if (idx + 1 > verseRenderLimit) {
                              pendingEpicScrollIdRef.current = pad.id;
                              setVerseRenderLimit(Math.min(chapterPadas.length, idx + 16));
                            } else if (!scrollShlokaIntoComfortView(pad.id)) {
                              pendingEpicScrollIdRef.current = pad.id;
                            }
                          }}
                          className={`relative z-10 h-7 rounded-[6px] text-[11px] font-mono font-semibold transition-colors duration-150 cursor-pointer flex items-center justify-center select-none ${
                            isSelected
                              ? shlokaPillStyle.ready
                                ? 'text-[#422006] vrind-on-gold font-bold border border-transparent'
                                : 'bg-[#FEF08A] text-[#422006] vrind-on-gold font-bold shadow-2xs'
                              : 'bg-white/80 hover:bg-white text-neutral-600 border border-neutral-200/60'
                          }`}
                        >
                          {pad.verseNumber || idx + 1}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}
        </aside>
        )}

      </div>

      {/* Fullscreen High-Resolution Darshan Lightbox */}
      <DarshanLightboxModal
        slides={epicDarshanSlides}
        activeIndex={darshanLightboxIndex}
        onChangeIndex={setDarshanLightboxIndex}
        onClose={() => setDarshanLightboxIndex(null)}
      />

      {/* Sacred Branded JPG & Full-Chapter PDF Share Studio */}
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
