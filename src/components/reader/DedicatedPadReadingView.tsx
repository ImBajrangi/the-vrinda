import React, { useCallback, useEffect, useMemo, useRef, useState, lazy, Suspense } from 'react';
import { SectionBotCompanion } from '../common/SectionBotCompanion';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Feather,
  Globe,
  Maximize2,
  Minimize2,
  Music,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Share2,
  Sparkles,
  User,
  Code2,
} from 'lucide-react';
import { SacredPad } from '../../types/devotional';
import { SacredDatabase } from '../../services/sacredDatabase';
import { extractPurePadaTitle } from '../../utils/padaTitle';
import { transliterateDevanagari, toAsciiSlug, cleanVerseDisplayLines } from '../../utils/transliterate';
import { IndicScriptSwitcher } from '../common/IndicScriptSwitcher';
import { useIndicScript } from '../../hooks/useIndicScript';
import {
  transliterateToIndicScript,
  formatNumeralsForScript,
  getIndicScriptStyle,
} from '../../utils/indicScript';
import { BrajWordStudyPanel } from './BrajWordStudyPanel';
import { SacredDiscoveryShelf } from '../common/SacredDiscoveryShelf';
import { FloatingEkalPaathBar } from './FloatingEkalPaathBar';
import {
  getCachedDevotionalSummarySync,
  getDevotionalSummary,
} from '../../services/devotionalSummaryService';
import { getSaintPortrait } from '../../services/devotionalVisuals';
import { resolveDarshanVariations } from '../../config/darshanVisualRules';
import { SacredDarshanGallery } from '../common/SacredDarshanGallery';
import { formatDevanagariNumerals } from '../../services/cacheService';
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
import { IOSSpinner } from '../common/IOSActivityIndicator';
import { PadStudioAudioStrip } from '../music/PadStudioAudioStrip';
import { resetScrollToTop } from '../../utils/scrollTop';
import type { SacredSharePayload } from '../../utils/sacredShareRenderer';

const LazySacredShareStudioModal = lazy(() =>
  import('../common/SacredShareStudioModal').then((m) => ({ default: m.SacredShareStudioModal }))
);
import type { CiteAndEmbedPayload } from '../common/CiteAndEmbedModal';
const LazyCiteAndEmbedModal = lazy(() =>
  import('../common/CiteAndEmbedModal').then((m) => ({ default: m.CiteAndEmbedModal }))
);
import {
  getAudioEngineSnapshot,
  resolveActiveStanzaIndex,
  seekPadToStanza,
  subscribeAudioEngine,
} from '../../utils/sacredAudioEngine';
import { useAudioStanzaAutoScroll } from '../../hooks/useAudioStanzaAutoScroll';
import type { NaadAcousticsSnapshot } from '../../utils/naadAcoustics';
import {
  preloadNaadAcousticsNow,
  preloadNaadAcousticsOnIdle,
  subscribeNaadAcousticsLazy,
  withNaadAcoustics,
} from '../../utils/naadAcousticsLoader';
import { seo, getCanonicalOrigin } from '../../services/seoService';
import {
  formatPadSeoTitle,
  formatPadSeoDescription,
  buildPadSeoKeywords,
  buildPadSeoFaqs,
  derivePadSemanticProfile,
} from '../../utils/seoTitleFormatter';
import ragaIndexData from '../../data/ragaIndex.json';

const RAW_RAGA_INDEX = (
  (ragaIndexData as any)?.default || ragaIndexData || {}
) as Record<string, { name: string; padas: string[] }>;

function resolveRagaSlug(ragaName?: string, padSlugOrId?: string): string | null {
  if (!ragaName) return null;
  const trimmed = ragaName.trim();
  const entries = Object.entries(RAW_RAGA_INDEX);
  if (padSlugOrId) {
    const byPad = entries.find(([, entry]) => Array.isArray(entry.padas) && entry.padas.includes(padSlugOrId));
    if (byPad) return byPad[0];
  }
  const exact = entries.find(([, entry]) => entry.name === trimmed);
  if (exact) return exact[0];
  const normTarget = trimmed.replace(/[·•,\-–—/|\s]+/g, '');
  const fuzzy = entries.find(([, entry]) => entry.name.replace(/[·•,\-–—/|\s]+/g, '') === normTarget);
  return fuzzy ? fuzzy[0] : null;
}

export interface DedicatedPadReadingViewProps {
  padSlug: string;
  initialPad?: SacredPad | null;
  activePlayingPadId?: string;
  isPlayingAudio?: boolean;
  onSelectPad?: (slug: string, pad?: SacredPad) => void;
  onPlayPad?: (pad: SacredPad) => void;
  onOpenInReader?: (pad: SacredPad) => void;
  onNavigateGrantha?: (granthaId: string) => void;
  onNavigateSaint?: (saintSlugOrName: string) => void;
  onNavigateRaga?: (ragaName: string) => void;
  onNavigateHome?: () => void;
  onOpenMusicHub?: (albumSlug?: string) => void;
  isChromeVisible?: boolean;
  isAudioDockOpen?: boolean;
}

export const DedicatedPadReadingView: React.FC<DedicatedPadReadingViewProps> = ({
  padSlug,
  initialPad,
  activePlayingPadId,
  isPlayingAudio = false,
  onSelectPad,
  onPlayPad,
  onOpenInReader,
  onNavigateGrantha,
  onNavigateSaint,
  onNavigateRaga,
  onNavigateHome,
  onOpenMusicHub,
  isChromeVisible = true,
  isAudioDockOpen = false,
}) => {
  const [dbVersion, setDbVersion] = useState(0);
  const { script: indicScript, tamilSuperscripts } = useIndicScript();
  const indicStyle = getIndicScriptStyle(indicScript);
  const [isLoadingPad, setIsLoadingPad] = useState<boolean>(false);
  const [padFetchError, setPadFetchError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState<number>(0);
  const [paperTone, setPaperTone] = useState<'porcelain' | 'chandan'>(() => {
    try {
      const saved = window.localStorage.getItem('vrindopnishad_reader_prefs');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.paperTone === 'chandan' || parsed?.paperTone === 'porcelain') return parsed.paperTone;
      }
    } catch {}
    return 'porcelain';
  });
  const [textScale, setTextScale] = useState<'sm' | 'md' | 'lg'>(() => {
    try {
      const saved = window.localStorage.getItem('vrindopnishad_reader_prefs');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.textScale === 'sm' || parsed?.textScale === 'md' || parsed?.textScale === 'lg') return parsed.textScale;
      }
    } catch {}
    return 'md';
  });
  const [showRoman, setShowRoman] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('vrindopnishad_reader_prefs');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed?.showRoman === 'boolean') return parsed.showRoman;
      }
    } catch {}
    return true;
  });
  const [isWordStudyOpen, setIsWordStudyOpen] = useState(false);
  const [isZenMode, setIsZenMode] = useState(false);
  const [bookmarkRecords, setBookmarkRecords] = useState<SacredBookmarkRecord[]>(() => getBookmarksSync());
  const [isBookmarkBusy, setIsBookmarkBusy] = useState(false);
  const [copiedCitation, setCopiedCitation] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [aiReflection, setAiReflection] = useState<string | null>(null);
  const [isLoadingReflection, setIsLoadingReflection] = useState(false);
  const [audioSnap, setAudioSnap] = useState(() => getAudioEngineSnapshot());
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
  const zenContainerRef = useRef<HTMLDivElement | null>(null);
  const stanzaElemRefs = useRef<Record<number, HTMLDivElement | null>>({});

  useEffect(() => {
    preloadNaadAcousticsOnIdle();
    const unsubAudio = subscribeAudioEngine(setAudioSnap);
    const unsubNaad = subscribeNaadAcousticsLazy(setNaadSnap);
    const unsubLib = subscribeSanctuaryLibrary(() => setBookmarkRecords(getBookmarksSync()));
    getBookmarksAsync().then(setBookmarkRecords).catch(() => {});
    const unsub = SacredDatabase.subscribe(() => setDbVersion((v) => v + 1));
    SacredDatabase.initialize().catch(() => {});
    return () => {
      unsubAudio();
      unsubNaad();
      unsubLib();
      unsub();
    };
  }, []);

  const pad = useMemo<SacredPad | null>(() => {
    const direct = SacredDatabase.getPadById(padSlug);
    if (direct && (!direct.isStub || !initialPad || initialPad.isStub)) return direct;
    return initialPad || direct || null;
  }, [padSlug, initialPad, dbVersion]);

  const activeStanzaIdx = useMemo(() => {
    if (!pad?.id || !pad.verses?.length) return -1;
    return resolveActiveStanzaIndex(audioSnap, pad.id, pad.verses.length, pad);
  }, [audioSnap, pad]);

  const getDedicatedStanzaElement = useCallback(
    (idx: number) => stanzaElemRefs.current[idx] || null,
    []
  );

  useAudioStanzaAutoScroll({
    enabled: Boolean(pad?.id && pad.verses?.length),
    activePadId: pad?.id,
    activeStanzaIdx,
    isPlaying: audioSnap.isPlaying,
    lastSeekSeq: audioSnap.lastSeekSeq,
    getStanzaElement: getDedicatedStanzaElement,
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(
        'vrindopnishad_reader_prefs',
        JSON.stringify({ paperTone, textScale, showRoman })
      );
    } catch {}
  }, [paperTone, textScale, showRoman]);

  useEffect(() => {
    if (!padSlug) return;
    let isCancelled = false;
    const direct = SacredDatabase.getPadById(padSlug);
    const hasFullPad = Boolean(
      direct &&
      !direct.isStub &&
      direct.verses &&
      direct.verses.length > 0 &&
      (direct.verses[0]?.linesDevanagari?.length || 0) > 0 &&
      direct.verses[0]?.linesDevanagari?.[0] !== direct.titleDevanagari
    );

    if (!hasFullPad) {
      setIsLoadingPad(true);
      setPadFetchError(null);
      SacredDatabase.fetchPadBySlug(padSlug)
        .then((resolved) => {
          if (isCancelled) return;
          if (!resolved) {
            setPadFetchError('यह पावन पद अभी उपलब्ध नहीं हो सका या नेटवर्क बाधित है।');
            return;
          }
          setDbVersion((v) => v + 1);
          if (resolved.collectionId && !SacredDatabase.isEpicGrantha(resolved.collectionId)) {
            SacredDatabase.fetchGranthaPadas(resolved.collectionId, resolved.slug || resolved.id).catch(() => {});
          }
        })
        .catch(() => {
          if (!isCancelled) {
            setPadFetchError('सर्वर या नेटवर्क त्रुटि के कारण पद संकलित नहीं हो सका।');
          }
        })
        .finally(() => {
          if (!isCancelled) {
            setIsLoadingPad(false);
          }
        });
    } else {
      setIsLoadingPad(false);
      setPadFetchError(null);
      if (direct?.collectionId && !SacredDatabase.isEpicGrantha(direct.collectionId)) {
        SacredDatabase.fetchGranthaPadas(direct.collectionId, direct.slug || direct.id).catch(() => {});
      }
    }

    if (!peekPendingPositionRestore('dedicated')) {
      resetScrollToTop();
    }
    return () => {
      isCancelled = true;
    };
  }, [padSlug, retryNonce]);

  useEffect(() => {
    if (!isZenMode) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (zenContainerRef.current) zenContainerRef.current.scrollTop = 0;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsZenMode(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [isZenMode]);

  const granthaMeta = useMemo(
    () => (pad?.collectionId ? SacredDatabase.getGranthaById(pad.collectionId) : undefined),
    [pad?.collectionId]
  );

  const saintMeta = useMemo(
    () => (pad?.author ? SacredDatabase.getSaintBySlugOrName(pad.author) : undefined),
    [pad?.author]
  );

  const parsedTitle = useMemo(
    () => (pad ? extractPurePadaTitle(pad.titleDevanagari) : { title: decodeURIComponent(padSlug).replace(/-/g, ' ') }),
    [pad, padSlug]
  );

  const granthaLabel = granthaMeta?.name || 'रसिक वाणी संग्रह';
  const granthaId = pad?.collectionId || 'hit-chaurasi';
  const saintSlug = saintMeta?.slug || toAsciiSlug(pad?.author || 'rasik-sant');
  const resolvedRagaSlug = useMemo(
    () => resolveRagaSlug(pad?.rag, pad?.slug || pad?.id),
    [pad?.rag, pad?.slug, pad?.id]
  );
  const ragaHref = resolvedRagaSlug ? `/raga/${encodeURIComponent(resolvedRagaSlug)}` : '/ragas';
  const fullVerseText = useMemo(() => {
    if (!pad?.verses || pad.verses.length === 0) return parsedTitle.title;
    return pad.verses.map((v) => v.linesDevanagari.join('\n')).join('\n\n');
  }, [pad, parsedTitle.title]);

  const semanticProfile = useMemo(
    () =>
      derivePadSemanticProfile({
        padTitle: parsedTitle.title,
        openingVerse: fullVerseText,
        author: pad?.author || 'रसिक संत',
        saintTradition: saintMeta?.tradition,
        granthaLabel,
        granthaDescription: granthaMeta?.description,
        ragaName: pad?.rag,
      }),
    [parsedTitle.title, fullVerseText, pad?.author, saintMeta?.tradition, granthaLabel, granthaMeta?.description, pad?.rag]
  );

  useEffect(() => {
    if (!pad?.slug && !padSlug) return;
    const isLoadedFull = Boolean(pad && !pad.isStub && pad.verses && pad.verses.length > 0);
    if (isLoadedFull && pad) {
      const pending = consumePendingPositionRestore('dedicated');
      if (pending) {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            const stanzaEl =
              typeof pending.stanzaIndex === 'number' && pending.stanzaIndex > 0
                ? stanzaElemRefs.current[pending.stanzaIndex]
                : null;
            if (stanzaEl) {
              const rect = stanzaEl.getBoundingClientRect();
              const clearance = window.innerWidth >= 768 ? 136 : 148;
              window.scrollTo({ top: Math.max(0, rect.top + window.scrollY - clearance), behavior: 'auto' });
            } else if (typeof pending.scrollY === 'number' && pending.scrollY > 40) {
              window.scrollTo({ top: pending.scrollY, behavior: 'auto' });
            }
          });
        });
      }
    }
    saveReadingProgress({
      kind: 'pad',
      surface: 'dedicated',
      padId: pad?.id || padSlug,
      slug: (pad?.slug || padSlug || '').trim(),
      title: parsedTitle.title,
      subtitle: [pad?.author, granthaLabel].filter(Boolean).join(' • '),
      granthaId: pad?.collectionId,
      chapterId: pad?.chapterId,
      stanzaIndex: activeStanzaIdx >= 0 ? activeStanzaIdx : 0,
      scrollY: typeof window !== 'undefined' ? Math.round(window.scrollY) : 0,
    }).catch(() => {});
  }, [pad?.id, pad?.slug, pad?.verses?.length, padSlug, parsedTitle.title, granthaLabel]);

  // Persist scrolled reading offset cleanly on Dedicated view
  useEffect(() => {
    if (typeof window === 'undefined' || (!pad?.slug && !padSlug)) return;
    let t: ReturnType<typeof setTimeout> | null = null;
    const onScroll = () => {
      if (t) clearTimeout(t);
      t = setTimeout(() => {
        saveReadingProgress({
          kind: 'pad',
          surface: 'dedicated',
          padId: pad?.id || padSlug,
          slug: (pad?.slug || padSlug || '').trim(),
          title: parsedTitle.title,
          subtitle: [pad?.author, granthaLabel].filter(Boolean).join(' • '),
          granthaId: pad?.collectionId,
          chapterId: pad?.chapterId,
          stanzaIndex: activeStanzaIdx >= 0 ? activeStanzaIdx : 0,
          scrollY: Math.round(window.scrollY),
        }).catch(() => {});
      }, 450);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      if (t) clearTimeout(t);
      window.removeEventListener('scroll', onScroll);
    };
  }, [pad?.id, pad?.slug, pad?.author, pad?.collectionId, pad?.chapterId, padSlug, parsedTitle.title, granthaLabel, activeStanzaIdx]);

  const isPadBookmarked = Boolean(
    pad && bookmarkMatchesPadId(bookmarkRecords, [pad.id, pad.slug, padSlug])
  );

  const handleToggleDedicatedBookmark = async () => {
    if (!pad || isBookmarkBusy) return;
    setIsBookmarkBusy(true);
    try {
      await SacredDatabase.toggleBookmarkPad(pad.id, {
        kind: 'pad',
        surface: 'dedicated',
        granthaId: pad.collectionId,
        chapterId: pad.chapterId,
        stanzaIndex: activeStanzaIdx >= 0 ? activeStanzaIdx : 0,
        scrollY: typeof window !== 'undefined' ? Math.round(window.scrollY) : 0,
      });
    } finally {
      setIsBookmarkBusy(false);
    }
  };

  // Sibling padas for Previous / Next bidirectional links
  const { prevPad, nextPad } = useMemo(() => {
    if (!pad?.collectionId) return { prevPad: null, nextPad: null };
    const siblingList = SacredDatabase.getPadasByGrantha(pad.collectionId);
    if (!siblingList || siblingList.length < 2) return { prevPad: null, nextPad: null };
    const idx = siblingList.findIndex(
      (p) => p.id === pad.id || (p.slug && pad.slug && p.slug === pad.slug)
    );
    if (idx === -1) return { prevPad: null, nextPad: siblingList[0] || null };
    return {
      prevPad: idx > 0 ? siblingList[idx - 1] : null,
      nextPad: idx < siblingList.length - 1 ? siblingList[idx + 1] : null,
    };
  }, [pad, dbVersion]);

  // Synchronize authentic embedded purport or cached reflection without unnecessary network latency
  useEffect(() => {
    if (!pad) return;
    const directPurport = pad.purport?.trim() || pad.hindiMeaning?.trim();
    if (directPurport) {
      setAiReflection(directPurport);
      return;
    }
    const cached = getCachedDevotionalSummarySync({
      id: pad.id,
      text: fullVerseText,
      source: granthaLabel,
      author: pad.author,
      type: 'pad',
      collectionId: pad.collectionId,
      padId: pad.id,
    });
    setAiReflection(cached || null);
  }, [pad, fullVerseText, granthaLabel]);

  // Sync page title / meta / canonical / JSON-LD cleanly with Edge SSR
  useEffect(() => {
    if (!pad) return;
    const firstLine = pad.verses?.[0]?.linesDevanagari?.[0] || parsedTitle.title;
    const romanHook =
      pad.verses?.[0]?.linesTransliteration?.[0] ||
      transliterateDevanagari(firstLine);
    seo.updateSEO({
      tab: 'padavali',
      ogType: 'article',
      pad,
      title: formatPadSeoTitle(parsedTitle.title, pad.author || 'रसिक संत', granthaLabel),
      description: formatPadSeoDescription({
        firstLine,
        titleClean: parsedTitle.title,
        romanTitle: romanHook,
        author: pad.author || 'रसिक संत',
        granthaLabel,
        ragaName: pad.rag,
      }),
      keywords: buildPadSeoKeywords({
        padTitle: parsedTitle.title,
        romanTitle: romanHook,
        author: pad.author || 'रसिक संत',
        granthaLabel,
        ragaName: pad.rag,
      }),
      canonicalUrl: `https://bhav.vrindopnishad.in/pad/${encodeURIComponent(pad.slug || pad.id)}`,
    });
  }, [pad, parsedTitle.title, granthaLabel]);

  const handleLoadReflection = async () => {
    if (!pad || isLoadingReflection) return;
    setIsLoadingReflection(true);
    try {
      const res = await getDevotionalSummary({
        id: pad.id,
        text: fullVerseText,
        source: granthaLabel,
        author: pad.author,
        type: 'pad',
        collectionId: pad.collectionId,
        padId: pad.id,
      });
      setAiReflection(res.summary);
    } finally {
      setIsLoadingReflection(false);
    }
  };

  const handleCopyLinkOrQuote = async () => {
    const shareUrl = `${getCanonicalOrigin()}/pad/${encodeURIComponent(pad?.slug || padSlug)}`;
    const quoteText = `${parsedTitle.title} — ${pad?.author || 'रसिक संत'} (${granthaLabel})\n${fullVerseText.slice(0, 240)}\n${shareUrl}`;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(quoteText);
        setCopiedCitation(true);
        setTimeout(() => setCopiedCitation(false), 2000);
      }
    } catch {}
  };

  const [sharePayload, setSharePayload] = useState<SacredSharePayload | null>(null);
  const [citeEmbedPayload, setCiteEmbedPayload] = useState<CiteAndEmbedPayload | null>(null);

  const handleOpenCiteAndEmbed = () => {
    if (!pad) return;
    const effectiveSlug = pad.slug || padSlug;
    const origin = getCanonicalOrigin();
    const lines =
      pad.verses?.[0]?.linesDevanagari?.length
        ? pad.verses[0].linesDevanagari
        : fullVerseText.split('\n').filter(Boolean).slice(0, 8);
    setCiteEmbedPayload({
      slug: effectiveSlug,
      title: parsedTitle.title,
      author: pad.author || 'रसिक संत',
      granthaLabel,
      raga: pad.rag,
      verseLines: lines.length > 0 ? lines : [parsedTitle.title],
      canonicalUrl: `${origin}/pad/${encodeURIComponent(effectiveSlug)}`,
      posterUrl: `/poster/pad/${encodeURIComponent(effectiveSlug)}`,
    });
  };

  const handleWhatsAppShare = () => {
    if (!pad) return;
    const origin = getCanonicalOrigin();
    let domainLabel = 'bhav.vrindopnishad.in';
    try {
      domainLabel = new URL(origin).hostname;
    } catch {}
    const primaryLines = pad.verses?.[0]?.linesDevanagari || fullVerseText.split('\n').slice(0, 6);
    const meaning =
      pad.purport?.trim() ||
      pad.hindiMeaning?.trim() ||
      pad.verses?.flatMap((v) => v.linesEnglish || []).filter(Boolean).join(' ').trim() ||
      aiReflection ||
      '';
    const stanzas = (pad.verses || []).map((v, idx) => ({
      verseLabel: pad.verses && pad.verses.length > 1
        ? `॥ छन्द ${formatDevanagariNumerals(v.stanzaNumber || idx + 1)} ॥`
        : pad.verseNumber
        ? `॥ पद ${formatDevanagariNumerals(pad.verseNumber)} ॥`
        : undefined,
      lines: v.linesDevanagari || [],
      meaning: idx === 0 ? meaning || undefined : undefined,
    }));

    setSharePayload({
      title: parsedTitle.title,
      scriptureName: granthaLabel,
      subtitle: pad.rag ? `राग ${pad.rag}` : undefined,
      author: pad.author || 'रसिक संत',
      verseLabel: pad.verseNumber ? `॥ पद ${formatDevanagariNumerals(pad.verseNumber)} ॥` : '॥ पावन पद ॥',
      lines: primaryLines.length > 0 ? primaryLines : [parsedTitle.title],
      meaning,
      shareUrl: `${origin}/pad/${encodeURIComponent(pad.slug || padSlug)}`,
      domainLabel,
      granthaId: pad.collectionId,
      category: 'रसिक वाणी',
      raga: pad.rag,
      verseSeed: pad.id || pad.verseNumber,
      fullDocumentTitle: `${parsedTitle.title} • ${granthaLabel}`,
      fullDocumentVerses: stanzas.length > 0 ? stanzas : undefined,
    });
  };

  const isThisPlaying = isPlayingAudio && pad && activePlayingPadId === pad.id;
  const verseSizeClass =
    textScale === 'sm'
      ? 'text-lg sm:text-xl leading-relaxed'
      : textScale === 'lg'
      ? 'text-2xl sm:text-[28px] leading-[2]'
      : 'text-xl sm:text-2xl leading-[1.9]';

  const faqs = useMemo(() => {
    const firstLine = pad?.verses?.[0]?.linesDevanagari?.[0] || parsedTitle.title;
    const romanHook =
      pad?.verses?.[0]?.linesTransliteration?.[0] ||
      transliterateDevanagari(firstLine);
    return buildPadSeoFaqs({
      padTitle: parsedTitle.title,
      romanTitle: romanHook,
      author: pad?.author || 'रसिक संत',
      granthaLabel,
      ragaName: pad?.rag,
      firstLine,
    });
  }, [parsedTitle.title, pad?.author, pad?.rag, pad?.verses, granthaLabel]);

  if (!pad) {
    return (
      <div className="w-full max-w-4xl mx-auto px-3 sm:px-6 pt-6 pb-20">
        <div
          role={isLoadingPad ? 'status' : 'alert'}
          data-testid="dedicated-pad-fallback"
          className="rounded-[28px] bg-white dark:bg-[#18130F] border border-[#E5DEC9]/60 dark:border-white/10 p-8 text-center shadow-[0_2px_16px_rgba(24,24,27,0.025)] space-y-4"
        >
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#FAF8F4] dark:bg-[#241E18]">
            {isLoadingPad ? (
              <IOSSpinner size="md" theme="amber" />
            ) : (
              <BookOpen className="w-5 h-5 text-amber-700" />
            )}
          </div>
          <h1 className="font-rozha text-2xl text-[#18181B] dark:text-[#F5EFE6]">
            {parsedTitle.title}
          </h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-300 font-laila max-w-md mx-auto">
            {isLoadingPad
              ? 'पावन पद की पाण्डुलिपि संकलित की जा रही है...'
              : (padFetchError || 'यह पावन पद अभी उपलब्ध नहीं हो सका। कृपया पुनः प्रयास करें या वाणी संग्रह देखें।')}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            {!isLoadingPad && (
              <button
                type="button"
                disabled={isLoadingPad}
                aria-busy={isLoadingPad}
                onClick={() => {
                  setIsLoadingPad(true);
                  setPadFetchError(null);
                  setRetryNonce((n) => n + 1);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#1C140D] text-[#FEF08A] dark:bg-[#FEF08A] dark:text-[#1C140D] text-xs font-serif font-bold cursor-pointer disabled:opacity-60 active:scale-95 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>पुनः प्रयास करें</span>
              </button>
            )}
            <a
              href="/padavali"
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey) {
                  e.preventDefault();
                  if (onNavigateGrantha) {
                    onNavigateGrantha('all');
                  } else {
                    onNavigateHome?.();
                  }
                }
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#FEF08A] text-[#78350F] text-xs font-serif font-bold no-underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>समस्त वाणी संग्रह देखें</span>
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={zenContainerRef}
      className={
        isZenMode
          ? `fixed inset-0 z-[920] overflow-y-auto px-3 sm:px-6 pt-3 sm:pt-6 pb-28 ${
              paperTone === 'chandan' ? 'bg-[#F4EBD6] dark:bg-[#14100C]' : 'bg-[#F3EDE2] dark:bg-[#0E0C0A]'
            }`
          : 'w-full px-3 sm:px-6 pt-3 sm:pt-5 pb-32 md:pb-16'
      }
    >
      <div
        className={`w-full ${
          isZenMode ? 'max-w-[780px]' : 'max-w-[840px]'
        } mx-auto flex flex-col gap-4 sm:gap-5`}
      >
        {/* 1. Semantic Breadcrumb Navigation / Sticky Zen Control Bar */}
        <nav
          aria-label="Breadcrumb"
          style={{ cornerShape: 'squircle' } as React.CSSProperties}
          className={`${
            isZenMode
              ? 'rounded-[18px] bg-white border border-amber-900/10 shadow-[0_4px_18px_rgba(24,24,27,0.04)]'
              : 'rounded-[18px] bg-white shadow-[0_2px_12px_rgba(24,24,27,0.025)]'
          } px-3.5 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5`}
        >
          <ol className="flex flex-wrap items-center gap-1.5 text-xs font-serif text-neutral-500 min-w-0">
            <li>
              <a
                href="/"
                onClick={(e) => {
                  if (onNavigateHome && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
                    e.preventDefault();
                    onNavigateHome();
                  }
                }}
                className="hover:text-amber-800 no-underline font-semibold"
              >
                वृन्दोपनिषद्
              </a>
            </li>
            <li aria-hidden="true">/</li>
            <li>
              <a
                href={`/grantha/${encodeURIComponent(granthaId)}`}
                onClick={(e) => {
                  if (onNavigateGrantha && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
                    e.preventDefault();
                    onNavigateGrantha(granthaId);
                  }
                }}
                className="hover:text-amber-800 no-underline font-semibold truncate max-w-[140px] sm:max-w-[180px] inline-block align-bottom"
              >
                {granthaLabel}
              </a>
            </li>
            <li aria-hidden="true">/</li>
            <li className="text-[#18181B] font-bold truncate max-w-[160px] sm:max-w-[260px]">
              {parsedTitle.title}
            </li>
          </ol>

          <div className="flex items-center gap-2 shrink-0">
            {isZenMode ? (
              <button
                type="button"
                onClick={() => setIsZenMode(false)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#1C140D] hover:bg-[#312419] text-[#FEF08A] text-xs font-serif font-bold cursor-pointer transition-colors"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span>ध्यान मोड बंद करें (Esc)</span>
              </button>
            ) : (
              onOpenInReader && (
                <button
                  type="button"
                  onClick={() => onOpenInReader(pad)}
                  title="संपूर्ण ग्रंथ को अखंड पाठ (Continuous Reading) में पढ़ें"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#FEF08A] hover:bg-[#FDE047] text-[#78350F] text-xs font-serif font-bold cursor-pointer transition-colors"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>अखंड पाठ में पढ़ें</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )
            )}
          </div>
        </nav>

        {/* 2. Main Editorial Reading Folio Canvas (Outer 26px / 24px -> inner 18px / 14px) */}
        <article
          style={{ cornerShape: 'squircle' } as React.CSSProperties}
          className={`rounded-[24px] sm:rounded-[28px] p-4 sm:p-7 shadow-[0_4px_24px_rgba(24,24,27,0.04)] space-y-5 transition-colors ${
            paperTone === 'chandan' ? 'bg-[#FAF6EE]' : 'bg-white'
          }`}
        >
          {/* Header Metadata Badges, H1, Cohesive Author-Audio Strip & Unified Comfort Bar */}
          <header className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={`/grantha/${encodeURIComponent(granthaId)}`}
                onClick={(e) => {
                  if (onNavigateGrantha && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
                    e.preventDefault();
                    onNavigateGrantha(granthaId);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FEF08A] text-[#78350F] text-xs font-serif font-bold no-underline"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>{granthaLabel}</span>
              </a>

              {pad.rag && (
                <a
                  href={ragaHref}
                  onClick={(e) => {
                    if (onNavigateRaga && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
                      e.preventDefault();
                      onNavigateRaga(resolvedRagaSlug || '');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FAF8F4] hover:bg-[#F5EFE3] text-amber-900 text-xs font-serif font-semibold no-underline transition-colors"
                >
                  <Music className="w-3.5 h-3.5 text-amber-700" />
                  <span>राग {pad.rag}</span>
                </a>
              )}

              {(pad.verseNumber || parsedTitle.padNumber) && (
                <span className="px-3 py-1 rounded-full bg-[#FAF8F4] text-neutral-600 text-xs font-mono font-bold">
                  पद {formatDevanagariNumerals(pad.verseNumber || parsedTitle.padNumber || 1)}
                </span>
              )}
            </div>

            <h1 className="sanctuary-ssr-title font-rozha text-2xl sm:text-[34px] text-[#18181B] leading-[1.28]">
              {parsedTitle.title}
            </h1>

            {/* Framed Author / Saint Strip + Primary Audio Action */}
            <div className="rounded-[16px] bg-[#FAF8F4] p-2 sm:px-3 sm:py-2 flex flex-wrap items-center justify-between gap-2.5">
              <a
                href={`/sant/${saintSlug}`}
                onClick={(e) => {
                  if (onNavigateSaint && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
                    e.preventDefault();
                    onNavigateSaint(pad.author);
                  }
                }}
                className="inline-flex items-center gap-2.5 p-1 pr-3 rounded-[10px] hover:bg-white/80 no-underline transition-colors min-w-0"
              >
                <img
                  src={getSaintPortrait({ slug: saintMeta?.slug, name: pad.author, tradition: saintMeta?.tradition })}
                  alt={`${pad.author || 'रसिक संत'} — ${parsedTitle.title} रचयिता संत चित्र`}
                  className="w-9 h-9 rounded-full object-cover object-top bg-[#EFE7D8] shrink-0"
                />
                <div className="min-w-0">
                  <span className="font-serif font-bold text-xs sm:text-sm text-[#18181B] block leading-tight">
                    {pad.author}
                  </span>
                  <span className="text-[11px] font-laila text-amber-800 block truncate">
                    {semanticProfile.traditionLabel}
                  </span>
                </div>
              </a>

              {onPlayPad && (() => {
                const isBufferingThis =
                  Boolean(pad?.id && audioSnap.padId === pad.id && audioSnap.isBuffering);
                return (
                  <button
                    type="button"
                    disabled={isBufferingThis}
                    aria-busy={isBufferingThis}
                    onClick={() => onPlayPad(pad)}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-[10px] text-xs font-serif font-bold transition-colors shrink-0 ${
                      isBufferingThis
                        ? 'bg-[#1C140D]/90 text-[#FEF08A] opacity-85 cursor-wait'
                        : isThisPlaying
                        ? 'bg-[#FEF08A] text-[#78350F] cursor-pointer'
                        : 'bg-[#1C140D] hover:bg-[#2F2217] text-[#FEF08A] cursor-pointer'
                    }`}
                  >
                    {isBufferingThis ? (
                      <IOSSpinner size="xs" theme="current" />
                    ) : isThisPlaying ? (
                      <Pause className="w-3.5 h-3.5 fill-current" />
                    ) : (
                      <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                    )}
                    <span>
                      {isBufferingThis
                        ? 'ध्वनि तैयार हो रही है...'
                        : isThisPlaying
                        ? 'श्रवण सक्रिय (रोकें)'
                        : 'पद श्रवण करें'}
                    </span>
                  </button>
                );
              })()}
            </div>

            {!isZenMode && (
              <PadStudioAudioStrip
                padSlug={pad.slug || pad.id}
                granthaId={granthaId}
                onOpenMusicHub={onOpenMusicHub}
              />
            )}

            {!isZenMode && (() => {
              const padVariations = resolveDarshanVariations(
                {
                  granthaId,
                  category: granthaMeta?.category,
                  author: pad.author,
                  raga: pad.rag,
                  subtitle: `${parsedTitle.title} ${pad.chapterName || ''}`,
                  textSnippet: (pad.verses || [])
                    .slice(0, 2)
                    .flatMap((v) => v.linesDevanagari || [])
                    .join(' '),
                  verseSeed: pad.slug || pad.id || padSlug,
                },
                4
              );
              return (
                <SacredDarshanGallery
                  variations={padVariations}
                  entityTitle={parsedTitle.title}
                  entitySubtitle={pad.author || 'वृन्दोपनिषद्'}
                  variant="banner"
                  onShare={handleWhatsAppShare}
                  shareLabel="दर्शन कार्ड साझा करें"
                />
              );
            })()}

            {/* Unified Concentric Comfort & Action Toolbar */}
            <div className="rounded-[14px] bg-[#FAF8F4] p-1.5 flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPaperTone((t) => (t === 'porcelain' ? 'chandan' : 'porcelain'))}
                  className="px-2.5 sm:px-3 py-1.5 rounded-[8px] bg-white hover:bg-[#F5EFE3] text-xs font-serif font-semibold text-neutral-800 cursor-pointer shadow-[0_1px_2px_rgba(24,24,27,0.03)] transition-colors"
                  title="पृष्ठ रंग बदलें"
                >
                  <span className="sm:hidden">{paperTone === 'chandan' ? 'चन्दन' : 'श्वेत'}</span>
                  <span className="hidden sm:inline">{paperTone === 'chandan' ? 'पृष्ठ: चन्दन' : 'पृष्ठ: श्वेत'}</span>
                </button>

                <div className="inline-flex items-center rounded-[8px] bg-white p-0.5 shadow-[0_1px_2px_rgba(24,24,27,0.03)]">
                  {(['sm', 'md', 'lg'] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setTextScale(sz)}
                      className={`px-2 sm:px-2.5 py-1 rounded-[6px] text-xs font-bold cursor-pointer transition-colors ${
                        textScale === sz ? 'bg-[#FEF08A] text-[#78350F]' : 'text-neutral-600 hover:text-neutral-900'
                      }`}
                    >
                      {sz === 'sm' ? 'अ' : sz === 'md' ? 'आ' : 'बड़ा'}
                    </button>
                  ))}
                </div>

                <IndicScriptSwitcher variant="compact" />

                <button
                  type="button"
                  onClick={() => setShowRoman((r) => !r)}
                  className={`inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-[8px] text-xs font-serif font-semibold cursor-pointer transition-colors ${
                    showRoman
                      ? 'bg-[#FEF08A] text-[#78350F]'
                      : 'bg-white text-neutral-700 hover:bg-[#F5EFE3] shadow-[0_1px_2px_rgba(24,24,27,0.03)]'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span className="sm:hidden">रोमन</span>
                  <span className="hidden sm:inline">रोमन उच्चारण</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsWordStudyOpen((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-[8px] text-xs font-serif font-semibold cursor-pointer transition-colors ${
                    isWordStudyOpen
                      ? 'bg-[#1C140D] text-[#FEF08A]'
                      : 'bg-white text-amber-900 hover:bg-[#F5EFE3] shadow-[0_1px_2px_rgba(24,24,27,0.03)]'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>शब्दार्थ</span>
                </button>

                <button
                  type="button"
                  aria-pressed={naadSnap.tanpuraActive}
                  onPointerEnter={() => preloadNaadAcousticsNow()}
                  onFocus={() => preloadNaadAcousticsNow()}
                  onClick={() => withNaadAcoustics((n) => n.toggleTanpura(pad.rag))}
                  className={`inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-[8px] text-xs font-serif font-semibold cursor-pointer transition-colors ${
                    naadSnap.tanpuraActive
                      ? 'bg-[#1C140D] text-[#FEF08A]'
                      : 'bg-white text-amber-900 hover:bg-[#F5EFE3] shadow-[0_1px_2px_rgba(24,24,27,0.03)]'
                  }`}
                  title="शास्त्रीय राग तानपूरा गुंजन"
                >
                  <Radio className="w-3.5 h-3.5" />
                  <span className="sm:hidden">{naadSnap.tanpuraActive ? 'तानपूरा •' : 'तानपूरा'}</span>
                  <span className="hidden sm:inline">{naadSnap.tanpuraActive ? 'तानपूरा सक्रिय' : 'तानपूरा नाद'}</span>
                </button>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={isBookmarkBusy}
                  aria-busy={isBookmarkBusy}
                  onClick={handleToggleDedicatedBookmark}
                  title={isPadBookmarked ? 'बुकमार्क हटाएँ' : 'बुकमार्क सहेजें'}
                  aria-label={isPadBookmarked ? 'बुकमार्क हटाएँ' : 'बुकमार्क सहेजें'}
                  className={`inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 rounded-[8px] text-xs font-serif font-semibold cursor-pointer transition-colors disabled:opacity-60 ${
                    isPadBookmarked
                      ? 'bg-[#FEF08A] text-[#78350F]'
                      : 'bg-white hover:bg-[#F5EFE3] text-neutral-700 shadow-[0_1px_2px_rgba(24,24,27,0.03)]'
                  }`}
                >
                  {isBookmarkBusy ? (
                    <IOSSpinner size="xs" theme="current" />
                  ) : (
                    <Bookmark className={`w-3.5 h-3.5 ${isPadBookmarked ? 'fill-[#CA8A04] text-[#CA8A04]' : ''}`} />
                  )}
                  <span className="hidden sm:inline">{isPadBookmarked ? 'संग्रहित' : 'बुकमार्क'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopyLinkOrQuote}
                  title="उद्धरण कॉपी करें"
                  aria-label="उद्धरण कॉपी करें"
                  className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 rounded-[8px] bg-white hover:bg-[#F5EFE3] text-xs font-serif font-semibold text-neutral-700 cursor-pointer shadow-[0_1px_2px_rgba(24,24,27,0.03)] transition-colors"
                >
                  {copiedCitation ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span className="hidden sm:inline">{copiedCitation ? 'कॉपी हुआ' : 'उद्धरण कॉपी'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleWhatsAppShare}
                  title="व्हाट्सएप पर साझा करें"
                  aria-label="साझा करें"
                  className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 rounded-[8px] bg-emerald-50 hover:bg-emerald-100 text-xs font-serif font-bold text-emerald-800 cursor-pointer transition-colors"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">साझा करें</span>
                </button>

                <button
                  type="button"
                  onClick={handleOpenCiteAndEmbed}
                  title="उद्धरण, वेबसाइट विजेट व पद चित्र"
                  aria-label="उद्धरण और विजेट"
                  className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 rounded-[8px] bg-white hover:bg-[#F5EFE3] text-xs font-serif font-semibold text-neutral-700 cursor-pointer shadow-[0_1px_2px_rgba(24,24,27,0.03)] transition-colors"
                >
                  <Code2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Cite / Embed</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsZenMode((z) => !z)}
                  aria-label="Toggle Zen Reading Mode"
                  title={isZenMode ? 'ध्यान मोड बंद करें' : 'ध्यान पठन मोड'}
                  className={`w-8 h-8 rounded-[8px] flex items-center justify-center cursor-pointer transition-colors ${
                    isZenMode
                      ? 'bg-[#1C140D] text-[#FEF08A]'
                      : 'bg-white hover:bg-[#F5EFE3] text-neutral-700 shadow-[0_1px_2px_rgba(24,24,27,0.03)]'
                  }`}
                >
                  {isZenMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </header>

          <div className="relative space-y-6">
          {/* 3. Authentic Devanagari Verse Body */}
          <section
            aria-label="मूल पाठ"
            style={{ cornerShape: 'squircle' } as React.CSSProperties}
            className={`verse-body rounded-[18px] p-5 sm:p-8 space-y-6 ${
              paperTone === 'chandan' ? 'bg-[#F4EBD7]' : 'bg-[#FAF8F4]'
            }`}
          >
            <div className="flex items-center justify-center gap-3 text-[11px] font-serif text-amber-800/75 select-none">
              <span className="h-px w-8 bg-amber-800/20" />
              <span>॥ श्री नित्य निकुञ्ज रस वाणी ॥</span>
              <span className="h-px w-8 bg-amber-800/20" />
            </div>

            {pad.verses && pad.verses.length > 0 ? (() => {
              const totalStanzas = pad.verses.length;

              return pad.verses.map((stanza, idx) => {
                const displayDevanagari = cleanVerseDisplayLines(stanza.linesDevanagari);
                const romanLines =
                  stanza.linesTransliteration && stanza.linesTransliteration.length > 0
                    ? cleanVerseDisplayLines(stanza.linesTransliteration)
                    : displayDevanagari.map((l) => transliterateDevanagari(l));
                const isLiveStanza = activeStanzaIdx === idx;

                return (
                  <div
                    key={`${stanza.stanzaNumber}-${idx}`}
                    id={`dedicated-stanza-${idx}`}
                    ref={(el) => {
                      stanzaElemRefs.current[idx] = el;
                    }}
                    onClick={() => {
                      if (typeof window !== 'undefined' && window.getSelection()?.toString()) return;
                      withNaadAcoustics((n) => n.playSwaraForLine(pad.rag, idx));
                      if (audioSnap.padId === pad.id && audioSnap.mode !== 'idle') {
                        seekPadToStanza(pad, idx, totalStanzas);
                      }
                    }}
                    title="चरण स्पर्श कर राग स्वर सुनें"
                    className={`max-w-xl mx-auto text-center space-y-2.5 rounded-[14px] px-4 py-3.5 cursor-pointer transition-colors ${
                      isLiveStanza
                        ? 'bg-amber-500/[0.07] dark:bg-amber-400/[0.08] ring-1 ring-amber-500/25'
                        : 'hover:bg-[#FAF6EE]/60 dark:hover:bg-amber-950/20'
                    }`}
                  >
                    {pad.verses.length > 1 && (
                      <div className="flex items-center justify-center">
                        <span
                          className={`inline-block text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full transition-colors ${
                            isLiveStanza
                              ? 'bg-amber-500/20 text-[#9A3412] dark:text-amber-200 ring-1 ring-amber-500/35'
                              : 'text-amber-800 bg-[#FEF08A]/70'
                          }`}
                        >
                          चरण {formatNumeralsForScript(stanza.stanzaNumber || idx + 1, indicScript)}
                        </span>
                      </div>
                    )}

                    <div
                      className={`${indicScript === 'dev' ? 'font-laila' : ''} font-medium text-[#18181B] space-y-1.5 leading-[1.95] ${verseSizeClass}`}
                      style={indicStyle}
                    >
                      {displayDevanagari.map((line, lIdx) => (
                        <p key={lIdx} className="m-0">
                          {transliterateToIndicScript(line, indicScript, { tamilSuperscripts })}
                        </p>
                      ))}
                    </div>

                    {showRoman && (
                      <div className="text-xs sm:text-sm text-amber-900/75 font-serif italic space-y-1 pt-1">
                        {romanLines.map((line, lIdx) => (
                          <p key={lIdx} className="m-0">
                            {line}
                          </p>
                        ))}
                      </div>
                    )}

                    {stanza.linesEnglish && stanza.linesEnglish.length > 0 && (
                      <div className="text-xs sm:text-sm text-neutral-600 font-laila leading-relaxed max-w-2xl mx-auto pt-2">
                        {stanza.linesEnglish.map((line, lIdx) => (
                          <p key={lIdx} className="m-0">
                            {line}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            })() : (
              <p className={`text-center font-laila font-medium text-[#18181B] leading-[1.95] ${verseSizeClass}`}>
                {parsedTitle.title}
              </p>
            )}
          </section>

          {/* Braj Word Study Interactive Panel */}
          {isWordStudyOpen && (
            <BrajWordStudyPanel
              verseText={fullVerseText}
              onClose={() => setIsWordStudyOpen(false)}
            />
          )}

          {/* 4. Spiritual Essence & Devotional Purport */}
          <section
            style={{ cornerShape: 'squircle' } as React.CSSProperties}
            className="rounded-[18px] bg-[#FAF8F4] p-5 sm:p-6 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif font-bold text-base sm:text-lg text-[#18181B] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-700" />
                <span>दिव्य भाव संक्षेप एवं अनुशीलन</span>
              </h2>

              {!aiReflection && (
                <button
                  type="button"
                  onClick={handleLoadReflection}
                  disabled={isLoadingReflection}
                  aria-busy={isLoadingReflection}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#FEF08A] hover:bg-[#FDE047] disabled:opacity-60 text-[#78350F] text-xs font-serif font-bold cursor-pointer transition-colors"
                >
                  {isLoadingReflection ? (
                    <IOSSpinner size="xs" theme="amber" />
                  ) : (
                    <Feather className="w-3.5 h-3.5" />
                  )}
                  <span>{isLoadingReflection ? 'भावार्थ संकलित हो रहा है...' : 'भावार्थ विस्तार पढ़ें'}</span>
                </button>
              )}
            </div>

            <p className="text-sm text-neutral-700 font-laila leading-relaxed">
              {aiReflection ||
                `«${parsedTitle.title}» श्री धाम वृन्दावन की पावन ${granthaLabel} परंपरा का अनुपम दिव्य पद है। परम पूज्य ${pad.author} जी कृत इस वाणी में श्री प्रिया-प्रियतम (श्रीराधा-कृष्ण) के नित्य निकुंज रस एवं अनन्य शरणागति का पावन गान है।`}
            </p>
          </section>

          {/* 5. Semantic Composition Metadata Specification Table (rendered in page view & SSR, hidden in Zen distraction-free mode) */}
          {!isZenMode && (
            <section className="rounded-[18px] bg-[#FAF8F4] p-5 sm:p-6 space-y-3">
              <h2 className="font-serif font-bold text-base text-[#18181B]">
                रचना एवं परंपरा विवरण
              </h2>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm font-laila">
                <div className="rounded-[12px] bg-white p-3.5">
                  <dt className="text-[11px] font-mono font-bold text-neutral-400 uppercase">पद शीर्षक</dt>
                  <dd className="font-bold text-[#18181B] mt-0.5">{parsedTitle.title}</dd>
                </div>
                <div className="rounded-[12px] bg-white p-3.5">
                  <dt className="text-[11px] font-mono font-bold text-neutral-400 uppercase">रचयिता (संत)</dt>
                  <dd className="mt-0.5">
                    <a
                      href={`/sant/${saintSlug}`}
                      onClick={(e) => {
                        if (onNavigateSaint && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
                          e.preventDefault();
                          onNavigateSaint(pad.author);
                        }
                      }}
                      className="font-bold text-amber-800 hover:underline no-underline inline-flex items-center gap-1"
                    >
                      <User className="w-3.5 h-3.5" />
                      <span>{pad.author}</span>
                    </a>
                  </dd>
                </div>
                <div className="rounded-[12px] bg-white p-3.5">
                  <dt className="text-[11px] font-mono font-bold text-neutral-400 uppercase">संकलन ग्रंथ</dt>
                  <dd className="mt-0.5">
                    <a
                      href={`/grantha/${encodeURIComponent(granthaId)}`}
                      onClick={(e) => {
                        if (onNavigateGrantha && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
                          e.preventDefault();
                          onNavigateGrantha(granthaId);
                        }
                      }}
                      className="font-bold text-amber-800 hover:underline no-underline"
                    >
                      {granthaLabel}
                    </a>
                  </dd>
                </div>
                <div className="rounded-[12px] bg-white p-3.5">
                  <dt className="text-[11px] font-mono font-bold text-neutral-400 uppercase">शास्त्रीय राग / भाषा</dt>
                  <dd className="font-bold text-[#18181B] mt-0.5 flex flex-wrap items-center gap-1.5">
                    {pad.rag && (
                      <>
                        <a
                          href={ragaHref}
                          onClick={(e) => {
                            if (onNavigateRaga && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
                              e.preventDefault();
                              onNavigateRaga(resolvedRagaSlug || '');
                            }
                          }}
                          className="text-amber-800 hover:underline no-underline"
                        >
                          राग {pad.rag}
                        </a>
                        <span aria-hidden="true">•</span>
                      </>
                    )}
                    <span>ब्रजभाषा / संस्कृत</span>
                  </dd>
                </div>
              </dl>
            </section>
          )}

          {/* Relative Sticky Bottom Continuity Dock while reading verse sections */}
          {onOpenInReader && !isZenMode && (
            <FloatingEkalPaathBar
              onSwitchToContinuous={() => onOpenInReader(pad)}
              hasPrev={Boolean(prevPad)}
              hasNext={Boolean(nextPad)}
              prevHref={prevPad ? `/pad/${encodeURIComponent(prevPad.slug || prevPad.id)}` : undefined}
              nextHref={nextPad ? `/pad/${encodeURIComponent(nextPad.slug || nextPad.id)}` : undefined}
              onPrev={
                prevPad && onSelectPad
                  ? () => onSelectPad(prevPad.slug || prevPad.id, prevPad)
                  : undefined
              }
              onNext={
                nextPad && onSelectPad
                  ? () => onSelectPad(nextPad.slug || nextPad.id, nextPad)
                  : undefined
              }
              isChromeVisible={isChromeVisible}
              isAudioDockOpen={isAudioDockOpen}
            />
          )}
          </div>

          {/* 6. Previous / Next Pad Navigation + Direct Continuous Stream Entry */}
          {(prevPad || nextPad || onOpenInReader) && (
            <div className="space-y-2.5">
              {(prevPad || nextPad) && (
                <nav aria-label="क्रमिक पद नेविगेशन" className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {prevPad ? (
                    <a
                      href={`/pad/${encodeURIComponent(prevPad.slug || prevPad.id)}`}
                      onClick={(e) => {
                        if (onSelectPad && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
                          e.preventDefault();
                          onSelectPad(prevPad.slug || prevPad.id, prevPad);
                        }
                      }}
                      className="rounded-[16px] bg-[#FAF8F4] hover:bg-[#FEFCE8] p-4 flex items-center gap-3 no-underline transition-colors"
                    >
                      <ArrowLeft className="w-4 h-4 text-amber-800 shrink-0" />
                      <div className="min-w-0">
                        <span className="text-[10px] font-mono uppercase text-neutral-500 block">पिछला पद</span>
                        <span className="font-serif font-bold text-sm text-[#18181B] truncate block">
                          {extractPurePadaTitle(prevPad.titleDevanagari).title}
                        </span>
                      </div>
                    </a>
                  ) : (
                    <div className="hidden sm:block" />
                  )}

                  {nextPad && (
                    <a
                      href={`/pad/${encodeURIComponent(nextPad.slug || nextPad.id)}`}
                      onClick={(e) => {
                        if (onSelectPad && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
                          e.preventDefault();
                          onSelectPad(nextPad.slug || nextPad.id, nextPad);
                        }
                      }}
                      className="rounded-[16px] bg-[#FAF8F4] hover:bg-[#FEFCE8] p-4 flex items-center justify-between gap-3 text-right no-underline transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <span className="text-[10px] font-mono uppercase text-neutral-500 block">अगला पद</span>
                        <span className="font-serif font-bold text-sm text-[#18181B] truncate block">
                          {extractPurePadaTitle(nextPad.titleDevanagari).title}
                        </span>
                      </div>
                      <ArrowRight className="w-4 h-4 text-amber-800 shrink-0" />
                    </a>
                  )}
                </nav>
              )}

            </div>
          )}

          {/* 7. FAQ Section matching Rich Snippets Schema (hidden during Zen focus contemplation) */}
          {!isZenMode && (
            <section className="rounded-[18px] bg-[#FAF8F4] p-5 sm:p-6 space-y-2.5">
              <h2 className="font-serif font-bold text-base text-[#18181B]">
                अक्सर पूछे जाने वाले प्रश्न (FAQ)
              </h2>
              {faqs.map((f, idx) => {
                const open = openFaqIdx === idx;
                return (
                  <div key={idx} className="rounded-[12px] bg-white overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setOpenFaqIdx(open ? null : idx)}
                      aria-expanded={open}
                      className="w-full px-4 py-3 text-left flex items-center justify-between gap-3 font-serif font-bold text-xs sm:text-sm text-[#18181B] cursor-pointer"
                    >
                      <span>{f.q}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-amber-800 shrink-0 transition-transform duration-200 ${
                          open ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    <div className={`accordion-slide-container ${open ? 'is-open' : 'is-closed'}`}>
                      <div className="px-4 pb-3.5 text-xs sm:text-sm text-neutral-600 font-laila leading-relaxed">
                        {f.a}
                      </div>
                    </div>
                  </div>
                );
              })}
            </section>
          )}
        </article>

        {!isZenMode && (
          <SectionBotCompanion
            agentId="tungavidya"
            className="mt-5"
            heading="Tungavidya Sakhi • Padavali & Raga Companion"
            subtitle={`Ask about "${pad.titleDevanagari}", its Rasik bhava, or Raga ${pad.rag || 'Tradition'}`}
            quickPrompts={[
              `Explain meaning of ${pad.titleDevanagari}`,
              `Which Raga fits this Pad?`,
            ]}
          />
        )}

        {/* 7.5 Illustrated Devanagari Verse Poster Card (Google Images & Easy WebP/Embed) */}
        {!isZenMode && pad && (
          <figure
            className="mt-6 rounded-[20px] overflow-hidden border border-amber-200/70 dark:border-amber-800/40 bg-[#FFFDF9] dark:bg-[#1C140D]"
          >
            <img
              src={`/poster/pad/${encodeURIComponent(pad.slug || padSlug)}`}
              alt={`${parsedTitle.title} — ${pad.author || 'रसिक संत'} (${granthaLabel})${pad.rag ? ` राग ${pad.rag}` : ''} देवनागरी पद चित्र`}
              width={1200}
              height={800}
              loading="lazy"
              className="w-full h-auto block"
            />
            <figcaption className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-t border-amber-100 dark:border-amber-900/40 text-xs text-neutral-700 dark:text-neutral-300 font-serif">
              <span>
                {parsedTitle.title} • {pad.author || 'रसिक संत'} ({granthaLabel}) — वृन्दोपनिषद् पद चित्र
              </span>
              <button
                type="button"
                onClick={handleOpenCiteAndEmbed}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-[#1C140D] text-[#FEF08A] dark:bg-[#FEF08A] dark:text-[#1C140D] cursor-pointer"
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>Cite / Embed / WebP</span>
              </button>
            </figcaption>
          </figure>
        )}

        {/* 8. Related Discovery Bento Shelf */}
        {!isZenMode && (
          <SacredDiscoveryShelf
            currentPad={pad}
            onSelectPad={(nextP) => onSelectPad?.(nextP.slug || nextP.id, nextP)}
          />
        )}
      </div>

      {/* Sacred Branded JPG & Full-Pad PDF Share Studio */}
      {sharePayload && (
        <Suspense fallback={null}>
          <LazySacredShareStudioModal
            isOpen={Boolean(sharePayload)}
            onClose={() => setSharePayload(null)}
            payload={sharePayload}
          />
        </Suspense>
      )}

      {/* Cite This Verse, Embed Widget & Illustrated Poster Modal */}
      {citeEmbedPayload && (
        <Suspense fallback={null}>
          <LazyCiteAndEmbedModal
            isOpen={Boolean(citeEmbedPayload)}
            onClose={() => setCiteEmbedPayload(null)}
            payload={citeEmbedPayload}
          />
        </Suspense>
      )}
    </div>
  );
};
export default DedicatedPadReadingView;
