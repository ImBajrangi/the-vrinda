import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Search,
  X,
  BookOpen,
  Compass,
  Flame,
  MapPin,
  ChevronRight,
  TrendingUp,
  Sparkles,
} from 'lucide-react';
import {
  SacredDatabase,
  CanonicalSaint,
  CanonicalGrantha,
  cleanSacredString,
} from '../../services/sacredDatabase';
import { extractPurePadaTitle } from '../../utils/padaTitle';
import { SacredPad } from '../../types/devotional';
import { getSaintPortrait, getBookCoverConfig } from '../../services/devotionalVisuals';
import { IOSSpinner, navigationProgress } from './IOSActivityIndicator';
import { queueAgentEvent } from '../../utils/agentQueue';
import { CorrelationService } from '../../services/correlationService';
import {
  matchesBilingualSearch,
  normalizeSearchText,
  scoreCandidateTextMatch,
} from '../../utils/searchPhonetics';
import { queryUniversalSearch, type UniversalSearchHit } from '../../services/searchService';
import {
  SEED_STORIES,
  SEED_PLACES,
  SEED_RITUALS,
} from '../../services/sacredSectionService';

export type SearchFilterType = 'all' | 'padas' | 'saints' | 'granthas';

const matchesBilingual = matchesBilingualSearch;

type CombinedItem =
  | { type: 'grantha'; data: CanonicalGrantha }
  | { type: 'saint'; data: CanonicalSaint }
  | { type: 'pad'; data: SacredPad }
  | { type: 'universal-link'; hit: UniversalSearchHit }
  | { type: 'place'; data: typeof SEED_PLACES[0] }
  | { type: 'ritual'; data: typeof SEED_RITUALS[0] }
  | { type: 'story'; data: typeof SEED_STORIES[0] };

interface SpotlightSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectPad: (pad: SacredPad) => void;
  onSelectSaint?: (saint: CanonicalSaint) => void;
  onSelectGrantha?: (grantha: CanonicalGrantha) => void;
  onNavigateRoute?: (route: string) => void;
}

// Pure Mukhda title sanitization is shared across the platform via src/utils/padaTitle.ts

// Curated Trending Devotional Search Pills for instant emotional connection
const TRENDING_SEARCH_PROMPTS = [
  { label: 'श्री राधा कृपा कटाक्ष', query: 'राधा कृपा कटाक्ष', icon: '✨' },
  { label: 'श्री हनुमान चालीसा', query: 'हनुमान चालीसा', icon: '🪔' },
  { label: 'आरती कुंजबिहारी की', query: 'आरती कुंजबिहारी की', icon: '🌸' },
  { label: 'मधुराष्टकम', query: 'मधुराष्टकम', icon: '🍯' },
  { label: 'हित चौरासी (पद १)', query: 'जोई जोई प्यारो करे', icon: '🎶' },
  { label: 'गिरिराज गोवर्धन', query: 'गोवर्धन', icon: '⛰️' },
  { label: 'स्वामी हरिदास केलिमाल', query: 'केलिमाल', icon: '🪷' },
  { label: 'शिव ताण्डव स्तोत्रम्', query: 'शिव ताण्डव', icon: '🔱' },
];

export const SpotlightSearchModal: React.FC<SpotlightSearchModalProps> = ({
  isOpen,
  onClose,
  onSelectPad,
  onSelectSaint,
  onSelectGrantha,
  onNavigateRoute,
}) => {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<SearchFilterType>('all');
  const [selectedIdx, setSelectedIdx] = useState<number>(0);
  const [universalHits, setUniversalHits] = useState<UniversalSearchHit[]>([]);
  const [isSearchingUniversal, setIsSearchingUniversal] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Real-time Ashtayama Prahar context for divine relatability
  const prahar = useMemo(() => {
    return CorrelationService.getCurrentPrahar();
  }, []);

  // Fast 150ms Debounce strictly for remote Edge/Shard search; local SacredDatabase search runs immediately at 0ms
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedQuery(query);
    }, 150);
    return () => clearTimeout(handler);
  }, [query]);

  // Universal Hybrid Whole-Corpus + Semantic AI Search (/api/search -> Vectorize + 256 Shards)
  useEffect(() => {
    const trimmed = debouncedQuery.trim();
    const normTrimmed = normalizeSearchText(trimmed);
    const hasSearchable =
      normTrimmed.length >= 2 || (normTrimmed.length === 1 && /[\u0900-\u097F]/.test(normTrimmed));
    if (!isOpen || !hasSearchable) {
      setUniversalHits([]);
      setIsSearchingUniversal(false);
      return;
    }
    const controller = new AbortController();
    let cancelled = false;
    setIsSearchingUniversal(true);
    queryUniversalSearch(trimmed, 'all', 36, controller.signal)
      .then((res) => {
        if (!cancelled && res && Array.isArray(res.results)) {
          setUniversalHits(res.results);
        }
      })
      .catch((err) => {
        if (err?.name !== 'AbortError') {
          SacredDatabase.searchRemote(trimmed).catch(() => {});
        }
      })
      .finally(() => {
        if (!cancelled) setIsSearchingUniversal(false);
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [debouncedQuery, isOpen]);

  // Reuse SacredDatabase's L2-cached catalog loader (no duplicate network fetch)
  useEffect(() => {
    if (isOpen) {
      SacredDatabase.ensureSearchCatalogLoaded().catch(() => {});
    }
  }, [isOpen]);

  const [isRendered, setIsRendered] = useState(isOpen);
  const [isClosing, setIsClosing] = useState(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const backdropPressedRef = useRef(false);

  // Modal Lifecycle & Focus
  useEffect(() => {
    let focusTimer: ReturnType<typeof setTimeout> | null = null;
    if (isOpen) {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      setIsRendered(true);
      setIsClosing(false);
      setSelectedIdx(0);
      focusTimer = setTimeout(() => inputRef.current?.focus(), 60);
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
    return () => {
      if (focusTimer) clearTimeout(focusTimer);
    };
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

  // Lock body scroll while modal is active
  useEffect(() => {
    if (isRendered) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [isRendered]);

  const [dbVersion, setDbVersion] = useState(0);

  useEffect(() => {
    return SacredDatabase.subscribe(() => {
      setDbVersion((v) => v + 1);
    });
  }, []);

  type PadWithSearchMeta = SacredPad & { _searchExcerpt?: string; _matchedBy?: UniversalSearchHit['matchedBy'] };

  // 1. Searched Padas: Fuse instantaneous local hits (`query`) + Edge Hybrid/Semantic/Whole-Text Pad hits (`universalHits`)
  const searchedPadas = useMemo<PadWithSearchMeta[]>(() => {
    const q = query.trim();
    const raw = SacredDatabase.search(q, q ? 45 : 28);
    const seenIds = new Set<string>();
    const candidates: Array<{ item: PadWithSearchMeta; rank: number }> = [];
    const activeUniversal = normalizeSearchText(debouncedQuery) === normalizeSearchText(q) ? universalHits : [];

    for (const p of raw) {
      if (seenIds.has(p.id)) continue;
      seenIds.add(p.id);
      const firstLines = (p.verses || []).slice(0, 2).flatMap((v) => v.linesDevanagari || []).join(' ');
      const { boost, matchedBy } = q
        ? scoreCandidateTextMatch(q, p.titleDevanagari, `${p.author} ${p.rag || ''}`, firstLines, false, true)
        : { boost: 50, matchedBy: 'exact' as const };
      candidates.push({
        item: { ...p, _matchedBy: matchedBy },
        rank: boost + (p.isStub ? 0 : 14),
      });
    }

    if (q.length >= 1 && activeUniversal.length > 0) {
      for (const hit of activeUniversal) {
        if (hit.type !== 'p') continue;
        if (seenIds.has(hit.id)) {
          const existing = candidates.find((c) => c.item.id === hit.id);
          if (existing) {
            existing.rank = Math.max(existing.rank, hit.score + 18);
            if (!existing.item._searchExcerpt && hit.excerpt) {
              existing.item._searchExcerpt = hit.excerpt;
            }
          }
          continue;
        }
        const hydrated = SacredDatabase.getPadById(hit.id);
        const padItem: PadWithSearchMeta = hydrated
          ? { ...hydrated, _searchExcerpt: hit.excerpt, _matchedBy: hit.matchedBy }
          : {
              id: hit.id,
              slug: hit.id,
              collectionId: hit.collection || 'rasik-vani-sangrah',
              titleDevanagari: hit.title,
              titleEnglish: '',
              author: (hit.sub || '').split(' • राग ')[0] || 'रसिक संत',
              rag: (hit.sub || '').includes(' • राग ') ? (hit.sub || '').split(' • राग ')[1] : '',
              index: 1,
              isStub: true,
              verses: hit.excerpt
                ? [{ stanzaNumber: 1, linesDevanagari: [hit.excerpt] }]
                : [],
              _searchExcerpt: hit.excerpt,
              _matchedBy: hit.matchedBy,
            };
        const { boost } = scoreCandidateTextMatch(q, padItem.titleDevanagari, padItem.author, hit.excerpt || '', true, true);
        candidates.push({ item: padItem, rank: Math.max(boost, hit.score) + (hydrated && !hydrated.isStub ? 14 : 0) });
        seenIds.add(hit.id);
      }
    }

    if (q) {
      candidates.sort((a, b) => b.rank - a.rank);
    }

    const seenTitles = new Set<string>();
    const deduped: PadWithSearchMeta[] = [];

    for (const c of candidates) {
      const { title } = extractPurePadaTitle(c.item.titleDevanagari);
      const normalized = normalizeSearchText(title).replace(/\s+/g, '');
      if (normalized && seenTitles.has(normalized)) continue;
      if (normalized) seenTitles.add(normalized);
      deduped.push(c.item);
    }
    return deduped;
  }, [query, debouncedQuery, dbVersion, universalHits]);

  // 1b. Searched Epic Verses & Chapters (from whole 28,680+ epic shlokas & 781 chapters!)
  const searchedEpicHits = useMemo<UniversalSearchHit[]>(() => {
    const q = query.trim();
    if (!q || normalizeSearchText(debouncedQuery) !== normalizeSearchText(q)) return [];
    return universalHits.filter((h) => h.type === 'e' || h.type === 'c').slice(0, 12);
  }, [query, debouncedQuery, universalHits]);

  // 2. Searched Saints (instant local phonetic + universal saint hits)
  const searchedSaints = useMemo(() => {
    const allSaints = SacredDatabase.getAllSaints();
    const q = query.trim();
    if (!q) return allSaints.slice(0, 8);
    const localHits = allSaints
      .filter((s) => matchesBilingual(q, s.name, s.nameEng, s.tradition))
      .sort((a, b) => {
        const sb = scoreCandidateTextMatch(q, b.name, `${b.nameEng} ${b.tradition}`, '').boost;
        const sa = scoreCandidateTextMatch(q, a.name, `${a.nameEng} ${a.tradition}`, '').boost;
        return sb - sa;
      });
    const seen = new Set(localHits.map((s) => s.slug || s.id));
    if (normalizeSearchText(debouncedQuery) === normalizeSearchText(q)) {
      for (const uh of universalHits) {
        if (uh.type !== 's') continue;
        const saint = allSaints.find((s) => (s.slug || s.id) === uh.id || s.name === uh.title);
        if (saint && !seen.has(saint.slug || saint.id)) {
          seen.add(saint.slug || saint.id);
          localHits.push(saint);
        }
      }
    }
    return localHits;
  }, [query, debouncedQuery, universalHits]);

  // 3. Searched Granthas (instant local + universal grantha hits)
  const searchedGranthas = useMemo(() => {
    const allGranthas = SacredDatabase.getAllGranthas();
    const q = query.trim();
    if (!q) return allGranthas.slice(0, 6);
    const localHits = allGranthas
      .filter((g) => matchesBilingual(q, g.name, g.id, g.author, g.description))
      .sort((a, b) => {
        const sb = scoreCandidateTextMatch(q, b.name, b.author, b.description || '').boost;
        const sa = scoreCandidateTextMatch(q, a.name, a.author, a.description || '').boost;
        return sb - sa;
      });
    const seen = new Set(localHits.map((g) => g.id));
    if (normalizeSearchText(debouncedQuery) === normalizeSearchText(q)) {
      for (const uh of universalHits) {
        if (uh.type !== 'g') continue;
        const grantha = allGranthas.find((g) => g.id === uh.id);
        if (grantha && !seen.has(grantha.id)) {
          seen.add(grantha.id);
          localHits.push(grantha);
        }
      }
    }
    return localHits;
  }, [query, debouncedQuery, universalHits]);

  // 4. Searched Sacred Sections (Places, Rituals, Stories, Biographies, Glossary, Topical Guides)
  const searchedUniversalSections = useMemo<UniversalSearchHit[]>(() => {
    const q = query.trim();
    if (!q) return [];
    const out: UniversalSearchHit[] = [];
    const seen = new Set<string>();

    if (normalizeSearchText(debouncedQuery) === normalizeSearchText(q)) {
      for (const uh of universalHits) {
        if (uh.type === 'b' || uh.type === 'l' || uh.type === 'r' || uh.type === 'k' || uh.type === 'd' || uh.type === 'w') {
          const key = `${uh.type}:${uh.id}`;
          if (!seen.has(key)) {
            seen.add(key);
            out.push(uh);
          }
        }
      }
    }

    for (const p of SEED_PLACES) {
      if (seen.has(`l:${p.slug}`)) continue;
      if (matchesBilingual(q, p.nameDevanagari, p.name, p.regionNameHindi, ...(p.tags || []))) {
        seen.add(`l:${p.slug}`);
        out.push({
          type: 'l',
          id: p.slug,
          title: p.nameDevanagari,
          sub: p.regionNameHindi,
          collection: 'place',
          route: `/place/${p.slug}`,
          excerpt: p.briefSignificance || '',
          score: 50,
          matchedBy: 'phonetic',
        });
      }
    }
    for (const r of SEED_RITUALS) {
      if (seen.has(`r:${r.slug}`)) continue;
      if (matchesBilingual(q, r.titleDevanagari, r.title, r.categoryHindi, r.deityDevanagari)) {
        seen.add(`r:${r.slug}`);
        out.push({
          type: 'r',
          id: r.slug,
          title: r.titleDevanagari,
          sub: r.categoryHindi,
          collection: 'ritual',
          route: `/ritual/${r.slug}`,
          excerpt: '',
          score: 50,
          matchedBy: 'phonetic',
        });
      }
    }
    for (const s of SEED_STORIES) {
      if (seen.has(`k:${s.slug}`)) continue;
      if (matchesBilingual(q, s.titleDevanagari, s.title, s.categoryHindi, ...(s.tags || []))) {
        seen.add(`k:${s.slug}`);
        out.push({
          type: 'k',
          id: s.slug,
          title: s.titleDevanagari,
          sub: s.categoryHindi,
          collection: 'story',
          route: `/story/${s.slug}`,
          excerpt: s.summary || '',
          score: 50,
          matchedBy: 'phonetic',
        });
      }
    }
    return out.slice(0, 8);
  }, [query, debouncedQuery, universalHits]);

  const totalResults =
    searchedGranthas.length +
    searchedEpicHits.length +
    searchedSaints.length +
    searchedPadas.length +
    searchedUniversalSections.length;

  // Displayed items strictly filtered by the selected tab
  const displayedGranthas = useMemo(() => {
    if (activeFilter !== 'all' && activeFilter !== 'granthas') return [];
    return activeFilter === 'all' ? searchedGranthas.slice(0, 2) : searchedGranthas;
  }, [activeFilter, searchedGranthas]);

  const displayedEpicHits = useMemo(() => {
    if (activeFilter !== 'all' && activeFilter !== 'granthas') return [];
    return activeFilter === 'all' ? searchedEpicHits.slice(0, 4) : searchedEpicHits;
  }, [activeFilter, searchedEpicHits]);

  const displayedSaints = useMemo(() => {
    if (activeFilter !== 'all' && activeFilter !== 'saints') return [];
    return activeFilter === 'all' ? searchedSaints.slice(0, 3) : searchedSaints;
  }, [activeFilter, searchedSaints]);

  const displayedPadas = useMemo(() => {
    if (activeFilter !== 'all' && activeFilter !== 'padas') return [];
    return activeFilter === 'all' ? searchedPadas.slice(0, 12) : searchedPadas;
  }, [activeFilter, searchedPadas]);

  // Combined items list for keyboard navigation (aligned 1:1 with visible rendered sections)
  const displayedSections = useMemo(
    () => (activeFilter === 'all' ? searchedUniversalSections.slice(0, 6) : []),
    [activeFilter, searchedUniversalSections]
  );

  const combinedResults = useMemo<CombinedItem[]>(() => {
    const list: CombinedItem[] = [];
    if (activeFilter === 'all') {
      for (const p of displayedPadas) list.push({ type: 'pad', data: p });
      for (const ep of displayedEpicHits) list.push({ type: 'universal-link', hit: ep });
      for (const sec of displayedSections) list.push({ type: 'universal-link', hit: sec });
      for (const s of displayedSaints) list.push({ type: 'saint', data: s });
      for (const g of displayedGranthas) list.push({ type: 'grantha', data: g });
    } else if (activeFilter === 'padas') {
      for (const p of displayedPadas) list.push({ type: 'pad', data: p });
    } else if (activeFilter === 'saints') {
      for (const s of displayedSaints) list.push({ type: 'saint', data: s });
    } else if (activeFilter === 'granthas') {
      for (const ep of displayedEpicHits) list.push({ type: 'universal-link', hit: ep });
      for (const g of displayedGranthas) list.push({ type: 'grantha', data: g });
    }
    return list;
  }, [displayedSaints, displayedGranthas, displayedEpicHits, displayedPadas, displayedSections, activeFilter]);

  // Reset keyboard index on query/filter change
  useEffect(() => {
    setSelectedIdx(0);
  }, [query, activeFilter]);

  // Keyboard Navigation
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        handleDismiss();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (combinedResults.length > 0) {
          setSelectedIdx((prev) => (prev + 1) % combinedResults.length);
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (combinedResults.length > 0) {
          setSelectedIdx((prev) => (prev - 1 + combinedResults.length) % combinedResults.length);
        }
      } else if (e.key === 'Enter') {
        if (combinedResults.length > 0) {
          e.preventDefault();
          const target = combinedResults[selectedIdx] || combinedResults[0];
          if (target) {
            navigationProgress.start();
            if (target.type === 'grantha') {
              onSelectGrantha?.(target.data);
              onClose();
            } else if (target.type === 'saint') {
              onSelectSaint?.(target.data);
              onClose();
            } else if (target.type === 'pad') {
              onSelectPad(target.data);
              onClose();
            } else if (target.type === 'universal-link') {
              const isEpic = target.hit.type === 'e' || target.hit.type === 'c';
              const isBhavHost = typeof window !== 'undefined' && window.location.hostname.includes('bhav.');
              if (isEpic && isBhavHost) {
                window.location.href = `https://path.vrindopnishad.in${target.hit.route}`;
              } else if (onNavigateRoute) {
                onNavigateRoute(target.hit.route);
                onClose();
              } else {
                window.location.href = target.hit.route;
              }
            } else if (target.type === 'place') {
              const route = `/place/${target.data.slug}`;
              if (onNavigateRoute) { onNavigateRoute(route); onClose(); } else { window.location.href = route; }
            } else if (target.type === 'ritual') {
              const route = `/ritual/${target.data.slug}`;
              if (onNavigateRoute) { onNavigateRoute(route); onClose(); } else { window.location.href = route; }
            } else if (target.type === 'story') {
              const route = `/story/${target.data.slug}`;
              if (onNavigateRoute) { onNavigateRoute(route); onClose(); } else { window.location.href = route; }
            }
            requestAnimationFrame(() => navigationProgress.done());
          }
        }
      } else if (e.key === 'Tab') {
        e.preventDefault();
        const filters: SearchFilterType[] = ['all', 'padas', 'saints', 'granthas'];
        const currentIdx = filters.indexOf(activeFilter);
        const nextFilter = filters[(currentIdx + 1) % filters.length];
        setActiveFilter(nextFilter);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, combinedResults, selectedIdx, activeFilter]);

  if (!isRendered || typeof document === 'undefined') return null;

  const filterOrder: SearchFilterType[] = ['all', 'padas', 'saints', 'granthas'];
  const activeFilterIdx = Math.max(0, filterOrder.indexOf(activeFilter));

  const filterTabs: { id: SearchFilterType; label: string; count: number }[] = [
    { id: 'all', label: 'समस्त नेक्सस', count: totalResults },
    { id: 'padas', label: 'पदावली', count: searchedPadas.length },
    { id: 'saints', label: 'रसिक संत', count: searchedSaints.length },
    { id: 'granthas', label: 'पावन ग्रन्थ', count: searchedGranthas.length + searchedEpicHits.length },
  ];

  const isQueryEmpty = !query.trim();

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="खोज कक्ष (Global Sanctuary Search)"
      onMouseDown={(e) => {
        backdropPressedRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (backdropPressedRef.current && e.target === e.currentTarget) {
          handleDismiss();
        }
        backdropPressedRef.current = false;
      }}
      className={`fixed inset-0 z-[100] flex items-stretch sm:items-start justify-center p-0 sm:pt-10 sm:px-4 bg-black/62 transition-opacity select-none ${
        isClosing ? 'modal-backdrop-exit' : 'modal-backdrop-enter'
      }`}
    >
      <div
        className={`w-full max-w-4xl lg:max-w-5xl xl:max-w-[1020px] bg-white dark:bg-[#1A1816] h-[100dvh] sm:h-auto sm:max-h-[86dvh] rounded-none sm:rounded-[28px] overflow-hidden flex flex-col border-0 sm:border border-stone-200/90 dark:border-stone-800 shadow-[0_32px_80px_-16px_rgba(0,0,0,0.30)] ${
          isClosing ? 'modal-dialog-exit' : 'modal-dialog-enter'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 1. Command-K Search Input Header (Ergonomic Mobile + Desktop) */}
        <div className="flex items-center gap-2 sm:gap-3 px-3.5 sm:px-6 pt-[max(0.75rem,env(safe-area-inset-top,0.75rem))] pb-2.5 sm:py-4 bg-white dark:bg-[#1A1816] border-b border-stone-100 dark:border-stone-800/80 shrink-0">
          <div className="flex-1 min-w-0 flex items-center gap-2.5 px-3.5 py-2 sm:py-2.5 rounded-full bg-[#FAF7F2] dark:bg-stone-900 border border-stone-200/70 dark:border-stone-700/70 focus-within:border-amber-500/80 focus-within:bg-white">
            <Search className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
            <input
              ref={inputRef}
              type="text"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (
                  !e.metaKey &&
                  !e.ctrlKey &&
                  !e.altKey &&
                  e.key !== 'Escape' &&
                  e.key !== 'ArrowDown' &&
                  e.key !== 'ArrowUp' &&
                  e.key !== 'Enter' &&
                  e.key !== 'Tab'
                ) {
                  e.stopPropagation();
                }
              }}
              placeholder="पद, संत, ग्रन्थ या राग खोजें..."
              className="flex-1 min-w-0 bg-transparent text-[16px] sm:text-[17px] font-sans font-normal text-stone-850 dark:text-stone-100 placeholder:text-stone-400 placeholder:font-normal outline-none select-text"
            />
            {(query !== debouncedQuery || isSearchingUniversal) && (
              <IOSSpinner size="xs" theme="amber" className="shrink-0" />
            )}
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="w-6 h-6 rounded-full bg-stone-200/80 hover:bg-stone-300/80 dark:bg-stone-800 flex items-center justify-center text-stone-600 dark:text-stone-300 transition-colors cursor-pointer shrink-0"
                title="साफ़ करें"
                aria-label="Clear search query"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleDismiss}
            className="sm:hidden px-3 py-2 rounded-full bg-[#FAF7F2] active:bg-stone-200 text-xs font-semibold text-stone-700 shrink-0 cursor-pointer"
          >
            बन्द करें<span className="sr-only"> (Close Search)</span>
          </button>

          <kbd className="hidden sm:inline-block text-[11px] font-mono font-medium text-stone-400 dark:text-stone-500 bg-stone-100 dark:bg-stone-800 px-2 py-1 rounded-[6px] border border-stone-200/60 dark:border-stone-700 shrink-0">
            ESC
          </kbd>
        </div>

        {/* 2. Segmented Scope Filter Bar */}
        <div className="px-3.5 sm:px-6 py-2 bg-stone-50/70 dark:bg-[#161412] border-b border-stone-100 dark:border-stone-800/60 shrink-0">
          <div className="relative w-full grid grid-cols-4 p-1 bg-stone-200/70 dark:bg-stone-800/80 rounded-[12px]">
            <span
              aria-hidden="true"
              className="absolute top-1 bottom-1 rounded-[8px] bg-white dark:bg-stone-900 shadow-[0_1px_3px_rgba(0,0,0,0.08)] pointer-events-none transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
              style={{
                width: 'calc((100% - 8px) / 4)',
                left: '4px',
                transform: `translate3d(${activeFilterIdx * 100}%, 0, 0)`,
              }}
            />

            {filterTabs.map((f) => {
              const isActive = activeFilter === f.id;
              const shortLabel =
                f.id === 'all'
                  ? 'सभी'
                  : f.id === 'padas'
                  ? 'पद'
                  : f.id === 'saints'
                  ? 'संत'
                  : 'ग्रन्थ';
              const fullLabel = f.label;

              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setActiveFilter(f.id);
                    setSelectedIdx(0);
                  }}
                  className={`relative z-10 py-1.5 px-1 sm:px-3 rounded-[8px] text-[12px] sm:text-[13.5px] transition-colors duration-150 cursor-pointer flex items-center justify-center gap-1 select-none min-h-[32px] sm:min-h-[34px] ${
                    isActive
                      ? 'text-stone-900 dark:text-stone-100 font-bold'
                      : 'text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-200 font-medium'
                  }`}
                >
                  <span className="sm:hidden truncate">{shortLabel}</span>
                  <span className="hidden sm:inline truncate">{fullLabel}</span>
                  <span
                    className={`text-[10px] font-mono ${
                      isActive
                        ? 'text-amber-800 dark:text-amber-300 font-bold'
                        : 'text-stone-400 dark:text-stone-500'
                    }`}
                  >
                    {f.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Main Scrollable Results */}
        <div className="flex-1 min-h-0 overflow-y-auto px-3.5 sm:px-6 py-3 sm:py-5 space-y-4 sm:space-y-6 custom-scroll bg-white dark:bg-[#1A1816] pb-[max(1.25rem,env(safe-area-inset-bottom,1.25rem))]">
          {isQueryEmpty && activeFilter === 'all' ? (
            <div className="space-y-4 sm:space-y-5">
              {/* Compact Ashtayama Bar */}
              <div className="p-3 sm:p-4 rounded-[18px] bg-[#FAF7F2] dark:bg-stone-900 border border-amber-200/50 dark:border-amber-500/20 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-[10px] bg-amber-500/15 text-amber-800 dark:text-amber-300 flex items-center justify-center shrink-0">
                    <Compass className="w-4 h-4 sm:w-5 sm:h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10.5px] font-mono font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300 truncate">
                      अष्टयाम प्रहर {prahar.praharIndex}/८ • {prahar.ragaText}
                    </div>
                    <h3 className="text-[13.5px] sm:text-[15.5px] font-serif font-bold text-stone-900 dark:text-stone-100 truncate">
                      {prahar.nameHindi} ({prahar.timeRange})
                    </h3>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setQuery(prahar.activeRagas[0] || 'विभास')}
                  className="px-3 py-1.5 rounded-full text-xs font-serif font-bold bg-white dark:bg-stone-800 text-amber-900 dark:text-amber-200 border border-amber-300/60 cursor-pointer shrink-0"
                >
                  पद देखें →
                </button>
              </div>

              {/* Single-row Horizontally Scrollable Trending Queries on Mobile (Wraps cleanly on Desktop) */}
              <div>
                <div className="flex items-center gap-1.5 px-1 mb-2 text-[11px] font-mono font-semibold uppercase tracking-wider text-amber-900/80 dark:text-amber-400/80">
                  <TrendingUp className="w-3.5 h-3.5" />
                  <span>प्रमुख खोज</span>
                </div>

                <div className="flex sm:flex-wrap items-center gap-2 overflow-x-auto no-scrollbar pb-1 sm:pb-0">
                  {TRENDING_SEARCH_PROMPTS.map((p, pIdx) => (
                    <button
                      key={pIdx}
                      type="button"
                      onClick={() => setQuery(p.query)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FAF7F2] dark:bg-stone-800/80 hover:bg-[#FEF08A] text-stone-800 dark:text-stone-200 text-xs font-serif font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0"
                    >
                      <span>{p.icon}</span>
                      <span>{p.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* C. Revered Saints Cards (Prominent Portraits & Lineage) */}
              <div>
                <div className="flex items-center justify-between px-1 mb-2.5">
                  <span className="text-xs sm:text-[13px] font-mono font-medium uppercase tracking-wider text-amber-900/80 dark:text-amber-400/80">
                    रसिक संत व आचार्य
                  </span>
                  <span className="text-xs text-stone-400 font-sans">वाणी व चरित्र दर्शन</span>
                </div>

                <div className="flex sm:grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5 overflow-x-auto no-scrollbar pb-1 sm:pb-0 snap-x">
                  {searchedSaints.slice(0, 6).map((s) => (
                    <button
                      type="button"
                      key={s.id}
                      onClick={() => {
                        navigationProgress.start();
                        onSelectSaint?.(s);
                        onClose();
                        requestAnimationFrame(() => navigationProgress.done());
                      }}
                      className="min-w-[200px] sm:min-w-0 shrink-0 snap-start flex items-center justify-between gap-2.5 p-2.5 sm:p-3 rounded-[14px] bg-[#FAF7F2] dark:bg-stone-850/60 hover:bg-[#F3EDE2] transition-colors cursor-pointer select-none text-left"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full overflow-hidden shrink-0 border border-amber-200/60 shadow-xs">
                          <img
                            src={getSaintPortrait(s)}
                            alt={`${s.name} — रसिक संत चित्र`}
                            className="w-full h-full object-cover object-top"
                            loading="lazy"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="font-serif font-medium text-[14.5px] sm:text-[15.5px] text-stone-850 dark:text-stone-100 truncate group-hover:text-amber-900 transition-colors leading-snug">
                            {s.name}
                          </div>
                          <div className="text-xs sm:text-[12.5px] text-stone-500 truncate font-sans mt-0.5">
                            {s.tradition}
                          </div>
                        </div>
                      </div>
                      <span className="text-[11px] sm:text-xs font-serif text-stone-500 group-hover:text-amber-800 transition-colors shrink-0 flex items-center gap-0.5">
                        <span>दर्शन</span>
                        <ChevronRight className="w-3.5 h-3.5 opacity-60" />
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* D. Principal Scriptures (Rich Leather Pothi Covers) */}
              <div>
                <div className="flex items-center justify-between px-1 mb-2.5">
                  <span className="text-xs sm:text-[13px] font-mono font-medium uppercase tracking-wider text-amber-900/80 dark:text-amber-400/80">
                    अमर पावन ग्रन्थ
                  </span>
                  <span className="text-xs text-stone-400 font-sans">मूल पाठ संग्रह</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {searchedGranthas.slice(0, 4).map((g) => {
                    const cover = getBookCoverConfig(g.id, g.name);
                    return (
                      <div
                        key={g.id}
                        onClick={() => {
                          navigationProgress.start();
                          onSelectGrantha?.(g);
                          onClose();
                          requestAnimationFrame(() => navigationProgress.done());
                        }}
                        className="group flex items-center justify-between gap-3.5 p-3.5 sm:p-4 rounded-[14px] bg-stone-50/70 dark:bg-stone-850/60 hover:bg-amber-500/[0.06] border border-stone-200/60 dark:border-stone-800 transition-all duration-150 cursor-pointer select-none"
                      >
                        <div className="flex items-center gap-3.5 min-w-0 flex-1">
                          <div
                            className="w-9 h-12 sm:w-10 sm:h-13 rounded-[4px] text-white flex items-center justify-center shrink-0 shadow-xs"
                            style={{ background: cover.bg }}
                          >
                            <BookOpen className="w-4 h-4 sm:w-5 sm:h-5 text-amber-200/90" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="font-serif font-medium text-[15px] sm:text-[16px] text-stone-850 dark:text-stone-100 truncate group-hover:text-amber-900 transition-colors leading-snug">
                              {g.name}
                            </div>
                            <div className="text-xs sm:text-[12.5px] text-stone-500 truncate font-sans mt-0.5">
                              {g.author} • {g.count} पद
                            </div>
                          </div>
                        </div>
                        <span className="text-[11px] sm:text-xs font-serif text-stone-400 group-hover:text-amber-800 transition-colors shrink-0 flex items-center gap-0.5">
                          <span>पठन</span>
                          <ChevronRight className="w-3.5 h-3.5 opacity-60" />
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* E. Curated Divine Padas of the Day */}
              <div>
                <div className="flex items-center justify-between px-1 mb-2.5">
                  <span className="text-xs sm:text-[13px] font-mono font-medium uppercase tracking-wider text-amber-900/80 dark:text-amber-400/80">
                    पावन पदावली दर्शन
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveFilter('padas')}
                    className="text-xs sm:text-[13px] text-amber-800 hover:text-amber-950 dark:text-amber-300 font-serif font-medium cursor-pointer transition-colors"
                  >
                    सभी पद देखें →
                  </button>
                </div>

                <div className="space-y-1.5">
                  {searchedPadas.slice(0, 5).map((pad) => {
                    const { title: cleanTitle, padHint, granthaHint } = extractPurePadaTitle(pad.titleDevanagari);
                    const portrait = getSaintPortrait({ name: pad.author });

                    return (
                      <div
                        key={pad.id}
                        onClick={() => {
                          navigationProgress.start();
                          onSelectPad(pad);
                          onClose();
                          requestAnimationFrame(() => navigationProgress.done());
                        }}
                        className="group flex items-center justify-between gap-3.5 px-4 py-3 rounded-[12px] bg-stone-50/60 dark:bg-stone-850/40 hover:bg-amber-500/[0.06] border border-stone-200/50 dark:border-stone-800 transition-all duration-120 cursor-pointer select-none min-h-[56px]"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full overflow-hidden shrink-0 border border-amber-200/60 shadow-2xs">
                            <img
                              src={portrait}
                              alt={`${pad.author || 'रसिक संत'} — वाणी रचयिता संत चित्र`}
                              className="w-full h-full object-cover object-top"
                              loading="lazy"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <h4 className="font-serif font-medium text-[14.5px] sm:text-[16px] text-stone-850 dark:text-stone-100 truncate leading-snug group-hover:text-amber-900 transition-colors">
                              {cleanTitle}
                            </h4>
                            <div className="flex items-center gap-x-2 text-xs sm:text-[12.5px] text-stone-500 font-sans leading-none mt-1 truncate">
                              <span className="font-medium text-stone-600 dark:text-stone-300 truncate">
                                {cleanSacredString(pad.author)}
                              </span>
                              {(granthaHint || padHint) && (
                                <span className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
                                  <span className="text-stone-300 dark:text-stone-600">•</span>
                                  <span className="text-stone-500 dark:text-stone-400">
                                    {[granthaHint, padHint].filter(Boolean).join(' ')}
                                  </span>
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          {pad.rag && (
                            <span className="text-xs font-serif text-amber-850 dark:text-amber-300 px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/40 border border-amber-200/50 dark:border-amber-800/40">
                              राग {cleanSacredString(pad.rag)}
                            </span>
                          )}
                          <span className="text-xs font-serif text-stone-400 group-hover:text-amber-800 transition-colors flex items-center gap-0.5">
                            <span>पठन</span>
                            <ChevronRight className="w-3.5 h-3.5 opacity-60" />
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            /* ========================================================================= */
            /* SEARCH RESULTS / TAB VIEW: Spacious, High-Resonance Card Architecture     */
            /* ========================================================================= */
            <>
              {combinedResults.length === 0 && !isSearchingUniversal && (
                <div data-testid="search-empty-state" className="text-center py-10 px-4 space-y-4">
                  <div className="w-11 h-11 rounded-full bg-amber-500/10 text-amber-800 dark:text-amber-300 flex items-center justify-center mx-auto">
                    <Search className="w-5 h-5 opacity-70" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="font-serif font-medium text-base text-stone-850 dark:text-stone-200">
                      {query.trim() ? `“${query.trim()}” के लिए कोई सीधा परिणाम नहीं मिला` : 'कोई सीधा मिलान नहीं मिला'}
                    </h3>
                    <p className="text-[13px] text-stone-500 dark:text-stone-400 font-sans max-w-md mx-auto">
                      {activeFilter !== 'all' && totalResults > 0
                        ? `अन्य श्रेणियों में ${totalResults} परिणाम उपलब्ध हैं — कृपया ‘समस्त नेक्सस’ चुनें।`
                        : 'हिंग्लिश (जैसे ‘vrindavan’, ‘chaurasi’, ‘radha kripa’) या देवनागरी शब्द आज़माएँ, अथवा नीचे लोकप्रिय पाठ चुनें।'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {activeFilter !== 'all' && totalResults > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveFilter('all');
                          setSelectedIdx(0);
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#FEF08A] hover:bg-[#FDE047] text-[#422006] text-xs font-bold cursor-pointer"
                      >
                        समस्त नेक्सस ({totalResults}) देखें
                      </button>
                    )}
                    {query && (
                      <button
                        type="button"
                        onClick={() => {
                          setQuery('');
                          setActiveFilter('all');
                          inputRef.current?.focus();
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#FAF7F2] dark:bg-stone-800 text-stone-700 dark:text-stone-200 border border-stone-200/80 dark:border-stone-700 text-xs font-semibold cursor-pointer"
                      >
                        खोज साफ़ करें
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const prompt = query.trim();
                        onClose();
                        queueAgentEvent('open-agent-hub', { agentId: 'tungavidya', prompt });
                        window.dispatchEvent(
                          new CustomEvent('open-agent-hub', { detail: { agentId: 'tungavidya', prompt } })
                        );
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#1C140D] text-[#FFFDF9] text-xs font-semibold cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#FEF08A]" />
                      <span>Tungavidya Sakhi से पूछें →</span>
                    </button>
                  </div>

                  <div className="pt-2 flex flex-wrap items-center justify-center gap-1.5">
                    {TRENDING_SEARCH_PROMPTS.slice(0, 5).map((p, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setActiveFilter('all');
                          setQuery(p.query);
                        }}
                        className="px-2.5 py-1 rounded-full bg-[#FAF7F2] dark:bg-stone-800/70 hover:bg-[#FEF08A] text-stone-700 dark:text-stone-300 text-[11.5px] font-serif cursor-pointer transition-colors"
                      >
                        {p.icon} {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 1. Primary Sacred Verses Right at Top on Active Search */}
              {displayedPadas.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] sm:text-xs font-mono font-semibold tracking-wider text-amber-900/80 dark:text-amber-400/80 uppercase">
                      पदावली व स्तोत्र ({activeFilter === 'all' ? displayedPadas.length : searchedPadas.length})
                    </span>
                    {activeFilter === 'all' && searchedPadas.length > displayedPadas.length && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveFilter('padas');
                          setSelectedIdx(0);
                        }}
                        className="text-xs text-amber-800 dark:text-amber-400 font-semibold cursor-pointer"
                      >
                        सभी {searchedPadas.length} पद →
                      </button>
                    )}
                  </div>

                  <div className="divide-y divide-stone-100 dark:divide-stone-800/70">
                    {displayedPadas.map((pad, idx) => {
                      const globalIdx = idx;
                      const isSelected = selectedIdx === globalIdx;
                      const { title: cleanTitle, padHint, granthaHint } = extractPurePadaTitle(pad.titleDevanagari);
                      const portrait = getSaintPortrait({ name: pad.author });

                      return (
                        <div
                          key={pad.id}
                          role="option"
                          aria-selected={isSelected}
                          data-search-result="pad"
                          onClick={() => {
                            navigationProgress.start();
                            onSelectPad(pad);
                            onClose();
                            requestAnimationFrame(() => navigationProgress.done());
                          }}
                          onMouseEnter={() => setSelectedIdx(globalIdx)}
                          className={`group flex items-center justify-between gap-3 px-2.5 sm:px-3.5 py-2.5 rounded-[12px] transition-colors duration-100 cursor-pointer select-none ${
                            isSelected
                              ? 'bg-[#FEF9C3]/75 dark:bg-amber-400/[0.12] text-stone-900 dark:text-stone-100'
                              : 'hover:bg-[#FAF7F2] dark:hover:bg-stone-850/60 text-stone-800 dark:text-stone-300'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full overflow-hidden shrink-0 bg-amber-50 flex items-center justify-center">
                              <img
                                src={portrait}
                                alt={`${pad.author || 'रसिक संत'} — पद रचयिता संत चित्र`}
                                className="w-full h-full object-cover object-top"
                                loading="lazy"
                                onError={(e) => {
                                  e.currentTarget.style.display = 'none';
                                }}
                              />
                            </div>

                            <div className="min-w-0 flex-1">
                              <h4 className="font-serif font-medium text-[14.5px] sm:text-[15.5px] text-stone-900 dark:text-stone-100 truncate leading-snug">
                                {cleanTitle}
                              </h4>
                              <div className="flex items-center gap-x-1.5 text-[11.5px] sm:text-xs text-stone-500 dark:text-stone-400 font-sans leading-none mt-1 truncate">
                                <span className="font-medium truncate">
                                  {cleanSacredString(pad.author)}
                                </span>
                                {(granthaHint || padHint) && (
                                  <span className="truncate opacity-80">
                                    • {[granthaHint, padHint].filter(Boolean).join(' ')}
                                  </span>
                                )}
                              </div>
                              {(pad._searchExcerpt || pad.verses?.[0]?.linesDevanagari?.[0]) && (
                                <p className="text-[11.5px] font-laila text-stone-600 dark:text-stone-400 truncate mt-1">
                                  {pad._searchExcerpt || pad.verses?.[0]?.linesDevanagari?.slice(0, 2).join(' ')}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {(pad._matchedBy === 'semantic' || pad._matchedBy === 'hybrid') && (
                              <span className="hidden sm:inline-block text-[10px] font-serif text-emerald-800 dark:text-emerald-300 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40">
                                भावार्थ मिलान
                              </span>
                            )}
                            {pad.rag && (
                              <span className="text-[10.5px] sm:text-xs font-serif text-amber-900 dark:text-amber-300 px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/40">
                                {cleanSacredString(pad.rag)}
                              </span>
                            )}
                            <ChevronRight className="w-4 h-4 text-stone-400 shrink-0" />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 1b. Whole-Corpus Epic Verses & Chapters (Gita, Ramayana, Bhagavatam, Manas, Durga) */}
              {displayedEpicHits.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] sm:text-xs font-mono font-semibold tracking-wider text-amber-900/80 dark:text-amber-400/80 uppercase">
                      महाग्रन्थ श्लोक व अध्याय ({displayedEpicHits.length})
                    </span>
                  </div>

                  <div className="divide-y divide-stone-100 dark:divide-stone-800/70">
                    {displayedEpicHits.map((ep, eIdx) => {
                      const globalIdx =
                        (activeFilter === 'all' ? displayedPadas.length : 0) + eIdx;
                      const isSelected = selectedIdx === globalIdx;
                      const isBhavHost =
                        typeof window !== 'undefined' && window.location.hostname.includes('bhav.');
                      const resolvedHref = isBhavHost ? `https://path.vrindopnishad.in${ep.route}` : ep.route;
                      return (
                        <a
                          key={`${ep.type}:${ep.id}`}
                          role="option"
                          aria-selected={isSelected}
                          data-search-result="epic"
                          href={resolvedHref}
                          onClick={(e) => {
                            if (!isBhavHost && onNavigateRoute && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
                              e.preventDefault();
                              onNavigateRoute(ep.route);
                              onClose();
                            }
                          }}
                          onMouseEnter={() => setSelectedIdx(globalIdx)}
                          className={`flex items-center justify-between gap-3 px-2.5 sm:px-3.5 py-2.5 rounded-[12px] transition-colors no-underline ${
                            isSelected
                              ? 'bg-[#FEF9C3]/75 dark:bg-amber-400/[0.12]'
                              : 'bg-[#FAF7F2]/60 dark:bg-stone-850/40 hover:bg-[#FAF7F2]'
                          }`}
                        >
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-[10px] font-serif font-bold px-2 py-0.5 rounded-full bg-[#FEF08A] text-[#78350F] shrink-0">
                                {ep.type === 'c' ? 'अध्याय' : 'मूल श्लोक'}
                              </span>
                              <h4 className="font-serif font-medium text-[14px] sm:text-[15px] text-stone-900 dark:text-stone-100 truncate">
                                {ep.title}
                              </h4>
                            </div>
                            {ep.excerpt && (
                              <p className="text-[12px] font-laila text-stone-600 dark:text-stone-400 truncate">
                                {ep.excerpt}
                              </p>
                            )}
                          </div>
                          <ChevronRight className="w-4 h-4 text-stone-400 shrink-0" />
                        </a>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 2. Compact Cross-Domain Sacred Sections (Places, Rituals, Stories, Bios, Guides, Glossary) */}
              {activeFilter === 'all' && displayedSections.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 px-1">
                    <Sparkles className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                    <span className="text-[11px] sm:text-xs font-mono font-semibold tracking-wider text-amber-900/80 dark:text-amber-400/80 uppercase">
                      तीर्थ, उपासना, कथा व ज्ञान कोष
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {displayedSections.map((sec, sIdx) => {
                      const globalIdx = displayedPadas.length + displayedEpicHits.length + sIdx;
                      const isSelected = selectedIdx === globalIdx;
                      const isPlace = sec.type === 'l';
                      const isRitual = sec.type === 'r';
                      const typeBadge =
                        sec.type === 'l'
                          ? 'तीर्थ'
                          : sec.type === 'r'
                          ? 'उपासना'
                          : sec.type === 'k'
                          ? 'कथा'
                          : sec.type === 'b'
                          ? 'संत चरित्र'
                          : sec.type === 'w'
                          ? 'ब्रज शब्द'
                          : 'ज्ञान कोष';

                      return (
                        <a
                          key={`${sec.type}:${sec.id}`}
                          role="option"
                          aria-selected={isSelected}
                          data-search-result="section"
                          href={sec.route}
                          onMouseEnter={() => setSelectedIdx(globalIdx)}
                          onClick={(e) => {
                            if (onNavigateRoute && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
                              e.preventDefault();
                              onNavigateRoute(sec.route);
                              onClose();
                            }
                          }}
                          className={`flex items-center justify-between gap-2.5 p-2.5 rounded-[12px] transition-colors no-underline ${
                            isSelected
                              ? 'bg-[#FEF9C3]/75 dark:bg-amber-400/[0.12]'
                              : 'bg-[#FAF7F2] dark:bg-stone-850/60 hover:bg-[#F3EDE2]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <div className="w-8 h-8 rounded-[8px] bg-white dark:bg-stone-800 flex items-center justify-center shrink-0">
                              {isPlace ? (
                                <MapPin className="w-4 h-4 text-emerald-600" />
                              ) : isRitual ? (
                                <Flame className="w-4 h-4 text-amber-600" />
                              ) : (
                                <BookOpen className="w-4 h-4 text-rose-600" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="text-[9.5px] font-serif font-bold px-1.5 py-0.5 rounded-full bg-white text-amber-900 shrink-0">
                                  {typeBadge}
                                </span>
                                <h4 className="font-serif font-medium text-[13.5px] sm:text-[14.5px] text-stone-900 dark:text-stone-100 truncate">
                                  {sec.title}
                                </h4>
                              </div>
                              <p className="text-[11px] text-stone-500 font-sans truncate mt-0.5">
                                {sec.excerpt || sec.sub}
                              </p>
                            </div>
                          </div>
                          <ChevronRight className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                        </a>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 3. Saints Section */}
              {displayedSaints.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] sm:text-xs font-mono font-semibold tracking-wider text-amber-900/80 dark:text-amber-400/80 uppercase">
                      रसिक संत ({activeFilter === 'all' ? displayedSaints.length : searchedSaints.length})
                    </span>
                    {activeFilter === 'all' && searchedSaints.length > displayedSaints.length && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveFilter('saints');
                          setSelectedIdx(0);
                        }}
                        className="text-xs text-amber-800 dark:text-amber-400 font-semibold cursor-pointer"
                      >
                        सभी {searchedSaints.length} संत →
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {displayedSaints.map((s, idx) => {
                      const globalIdx =
                        activeFilter === 'all'
                          ? displayedPadas.length + displayedEpicHits.length + displayedSections.length + idx
                          : idx;
                      const isSelected = selectedIdx === globalIdx;
                      const portrait = getSaintPortrait(s);

                      return (
                        <div
                          key={s.id}
                          role="option"
                          aria-selected={isSelected}
                          data-search-result="saint"
                          onClick={() => {
                            navigationProgress.start();
                            onSelectSaint?.(s);
                            onClose();
                            requestAnimationFrame(() => navigationProgress.done());
                          }}
                          onMouseEnter={() => setSelectedIdx(globalIdx)}
                          className={`flex items-center justify-between gap-2.5 p-2.5 rounded-[12px] transition-colors cursor-pointer select-none ${
                            isSelected
                              ? 'bg-[#FEF9C3]/75 dark:bg-amber-400/[0.12]'
                              : 'bg-[#FAF7F2] dark:bg-stone-850/60 hover:bg-[#F3EDE2]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <div className="w-9 h-9 shrink-0 rounded-full overflow-hidden bg-amber-100/50">
                              <img
                                src={portrait}
                                alt={`${s.name} — वृन्दावन रसिक संत चित्र`}
                                className="w-full h-full object-cover object-top"
                                loading="lazy"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <h4 className="font-serif font-medium text-[13.5px] sm:text-[14.5px] text-stone-900 dark:text-stone-100 truncate leading-tight">
                                {s.name}
                              </h4>
                              <div className="text-[11px] text-stone-500 dark:text-stone-400 truncate mt-0.5">
                                {s.tradition} • {s.articleCount} पद
                              </div>
                            </div>
                          </div>
                          <ChevronRight className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 4. Granthas Section */}
              {displayedGranthas.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] sm:text-xs font-mono font-semibold tracking-wider text-amber-900/80 dark:text-amber-400/80 uppercase">
                      पावन ग्रन्थ ({activeFilter === 'all' ? displayedGranthas.length : searchedGranthas.length})
                    </span>
                    {activeFilter === 'all' && searchedGranthas.length > displayedGranthas.length && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveFilter('granthas');
                          setSelectedIdx(0);
                        }}
                        className="text-xs text-amber-800 dark:text-amber-400 font-semibold cursor-pointer"
                      >
                        सभी {searchedGranthas.length} ग्रन्थ →
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {displayedGranthas.map((g, idx) => {
                      const globalIdx =
                        activeFilter === 'all'
                          ? displayedPadas.length + displayedEpicHits.length + displayedSections.length + displayedSaints.length + idx
                          : activeFilter === 'granthas'
                          ? displayedEpicHits.length + idx
                          : idx;
                      const isSelected = selectedIdx === globalIdx;
                      const cover = getBookCoverConfig(g.id, g.name);

                      return (
                        <div
                          key={g.id}
                          role="option"
                          aria-selected={isSelected}
                          data-search-result="grantha"
                          onClick={() => {
                            navigationProgress.start();
                            onSelectGrantha?.(g);
                            onClose();
                            requestAnimationFrame(() => navigationProgress.done());
                          }}
                          onMouseEnter={() => setSelectedIdx(globalIdx)}
                          className={`flex items-center justify-between gap-3 p-2.5 rounded-[12px] transition-colors cursor-pointer select-none ${
                            isSelected
                              ? 'bg-[#FEF9C3]/75 dark:bg-amber-400/[0.12]'
                              : 'bg-[#FAF7F2] dark:bg-stone-850/60 hover:bg-[#F3EDE2]'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <div
                              className="w-8 h-10 rounded-[4px] text-white flex items-center justify-center shrink-0"
                              style={{ background: cover.bg }}
                            >
                              <BookOpen className="w-4 h-4 text-amber-200/90" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <h4 className="font-serif font-medium text-[14px] text-stone-900 dark:text-stone-100 truncate">
                                {g.name}
                              </h4>
                              <div className="text-[11px] text-stone-500 dark:text-stone-400 truncate mt-0.5">
                                {g.author} • {g.count} पद
                              </div>
                            </div>
                          </div>
                          <ChevronRight className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* 4. Minimalist Command-K Footer (Desktop Only so Mobile gets max result height) */}
        <div className="hidden sm:flex px-6 py-3 bg-stone-50/80 dark:bg-[#161412] border-t border-stone-100 dark:border-stone-800/80 items-center justify-between text-xs text-stone-400 dark:text-stone-500 shrink-0">
          <div className="hidden sm:flex items-center gap-4">
            <span className="flex items-center gap-1.5">
              <kbd className="font-mono bg-white dark:bg-stone-800 border border-stone-200/60 dark:border-stone-700 px-1.5 py-0.5 rounded text-[11px] text-stone-600 dark:text-stone-400">↑↓</kbd>
              नेविगेट
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className="font-mono bg-white dark:bg-stone-800 border border-stone-200/60 dark:border-stone-700 px-2 py-0.5 rounded text-[11px] text-stone-600 dark:text-stone-400">↵</kbd>
              चयन
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className="font-mono bg-white dark:bg-stone-800 border border-stone-200/60 dark:border-stone-700 px-2 py-0.5 rounded text-[11px] text-stone-600 dark:text-stone-400">Tab</kbd>
              दायरा बदलें
            </span>
          </div>

          <span className="sm:hidden text-xs text-stone-400 dark:text-stone-500">
            टैप कर पद पढ़ें
          </span>

          <div className="flex items-center gap-2 font-serif text-xs sm:text-[13px] text-amber-900/70 dark:text-amber-400/70 ml-auto font-medium">
            <span>श्री राधा • श्री हरिवंश</span>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
