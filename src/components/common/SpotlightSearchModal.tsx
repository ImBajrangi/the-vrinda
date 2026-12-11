import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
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
  Clock,
  History,
} from 'lucide-react';
import {
  SacredDatabase,
  CanonicalSaint,
  CanonicalGrantha,
  cleanSacredString,
} from '../../services/sacredDatabase';
import { extractPurePadaTitle } from '../../utils/padaTitle';
import { SacredPad } from '../../types/devotional';
import {
  SacredStoryPreview,
  SacredBiographyPreview,
  SacredPlacePreview,
  SacredRitualPreview,
} from '../../types/sacredSections';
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
  SacredSectionService,
  SEED_STORIES,
  SEED_PLACES,
  SEED_RITUALS,
} from '../../services/sacredSectionService';
import { useSlidingIndicator } from '../../hooks/useSlidingIndicator';

export type SearchFilterType = 'all' | 'padas' | 'rituals' | 'granthas' | 'sections' | 'saints';

const RECENT_SEARCH_STORAGE_KEY = 'vrind_recent_searches_v1';
const MAX_RECENT_SEARCHES = 6;

type PadWithSearchMeta = SacredPad & {
  _searchExcerpt?: string;
  _matchedBy?: UniversalSearchHit['matchedBy'];
};

type CombinedItem =
  | { type: 'grantha'; data: CanonicalGrantha; key: string }
  | { type: 'saint'; data: CanonicalSaint; key: string }
  | { type: 'pad'; data: PadWithSearchMeta; key: string }
  | { type: 'universal-link'; hit: UniversalSearchHit; key: string };

interface SpotlightSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectPad: (pad: SacredPad) => void;
  onSelectSaint?: (saint: CanonicalSaint) => void;
  onSelectGrantha?: (grantha: CanonicalGrantha) => void;
  onNavigateRoute?: (route: string) => void;
}

const TRENDING_SEARCH_PROMPTS = [
  { label: 'हनुमान चालीसा', query: 'hanuman chalisa', icon: '🪔' },
  { label: 'राधा कृपा कटाक्ष', query: 'राधा कृपा कटाक्ष', icon: '✨' },
  { label: 'गीता २.४७', query: 'karmanye vadhikaraste', icon: '📖' },
  { label: 'बाँके बिहारी मंदिर', query: 'banke bihari', icon: '🏛️' },
  { label: 'हित चौरासी', query: 'जोई जोई प्यारो करे', icon: '🎶' },
  { label: 'गायत्री मंत्र', query: 'gayatri mantra', icon: '🕉️' },
  { label: 'स्वामी हरिदास', query: 'swami haridas', icon: '🪷' },
  { label: 'गिरिराज गोवर्धन', query: 'गोवर्धन', icon: '⛰️' },
];

const QUICK_CATEGORY_SHORTCUTS: Array<{
  filter: SearchFilterType;
  title: string;
  sub: string;
  badge: string;
}> = [
  { filter: 'rituals', title: 'आरती, चालीसा व स्तोत्र', sub: '१,०३६+ नित्य पाठ व पूजा विधि', badge: 'उपासना' },
  { filter: 'sections', title: 'तीर्थ, मन्दिर व कथा', sub: 'ब्रज धाम दर्शन, आरती समय व प्रसंग', badge: 'तीर्थ' },
  { filter: 'granthas', title: 'गीता, रामायण व भागवत', sub: 'महाग्रन्थ अध्याय व मूल श्लोक', badge: 'ग्रन्थ' },
  { filter: 'saints', title: 'रसिक संत व चरित्र', sub: 'आचार्यों की वाणी व जीवन परिचय', badge: 'संत' },
];

function loadRecentSearches(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCH_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, MAX_RECENT_SEARCHES)
      : [];
  } catch {
    return [];
  }
}

function saveRecentSearch(term: string): string[] {
  const clean = term.trim();
  if (!clean || clean.length < 2) return loadRecentSearches();
  const prev = loadRecentSearches().filter((x) => x.toLowerCase() !== clean.toLowerCase());
  const next = [clean, ...prev].slice(0, MAX_RECENT_SEARCHES);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(RECENT_SEARCH_STORAGE_KEY, JSON.stringify(next));
    } catch {}
  }
  return next;
}

function getUniversalTypeLabel(type: UniversalSearchHit['type']): string {
  switch (type) {
    case 'r': return 'आरती / स्तोत्र';
    case 'l': return 'तीर्थ / मन्दिर';
    case 'k': return 'कथा / लीला';
    case 'b': return 'संत चरित्र';
    case 'c': return 'अध्याय';
    case 'e': return 'मूल श्लोक';
    case 'w': return 'ब्रज शब्द';
    case 'd': return 'मार्गदर्शिका';
    default: return 'दर्शन';
  }
}

function scoreDualTitleMatch(
  q: string,
  titlePrimary: string,
  titleSecondary: string,
  sub: string,
  excerpt: string,
  slug = ''
): { boost: number; matchedBy: UniversalSearchHit['matchedBy'] } {
  const s1 = scoreCandidateTextMatch(q, titlePrimary || '', sub, excerpt);
  const s2 = titleSecondary
    ? scoreCandidateTextMatch(q, titleSecondary, sub, excerpt)
    : { boost: 0, matchedBy: s1.matchedBy };
  const best = s2.boost > s1.boost ? s2 : s1;
  const qNorm = normalizeSearchText(q);
  const slugWords = slug ? normalizeSearchText(slug.replace(/-/g, ' ')) : '';
  const exactSlugBonus = slugWords && slugWords === qNorm ? 30 : 0;
  const bestTitleLen = Math.min(titlePrimary?.length || 999, titleSecondary?.length || 999);
  const brevityBonus = Math.max(0, 12 - Math.min(12, Math.floor(bestTitleLen / 6)));
  return { boost: best.boost + exactSlugBonus + brevityBonus, matchedBy: best.matchedBy };
}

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
  const [recentSearches, setRecentSearches] = useState<string[]>(() => loadRecentSearches());
  const [ritualIndex, setRitualIndex] = useState<SacredRitualPreview[]>(() =>
    SEED_RITUALS.map((r) => ({ ...r }))
  );
  const [placeIndex, setPlaceIndex] = useState<SacredPlacePreview[]>(() =>
    SEED_PLACES.map((p) => ({
      id: p.id,
      slug: p.slug,
      name: p.name,
      nameDevanagari: p.nameDevanagari,
      dhamRegion: p.dhamRegion,
      regionNameHindi: p.regionNameHindi,
      briefSignificance: p.briefSignificance,
      deity: p.deity,
      deityDevanagari: p.deityDevanagari,
      parikramaKm: p.parikramaKm,
      tags: p.tags,
    }))
  );
  const [storyIndex, setStoryIndex] = useState<SacredStoryPreview[]>(() =>
    SEED_STORIES.map((s) => ({
      id: s.id,
      slug: s.slug,
      title: s.title,
      titleDevanagari: s.titleDevanagari,
      category: s.category,
      categoryHindi: s.categoryHindi,
      summary: s.summary,
      readingTimeMinutes: s.readingTimeMinutes,
      chapterCount: s.chapters.length,
      characterCount: s.characters.length,
      tradition: s.tradition,
      tags: s.tags,
    }))
  );
  const [bioIndex, setBioIndex] = useState<SacredBiographyPreview[]>([]);

  const inputRef = useRef<HTMLInputElement>(null);
  const prahar = useMemo(() => CorrelationService.getCurrentPrahar(), []);

  // Fast 150ms Debounce strictly for remote Edge/Shard search; local search runs immediately at 0ms
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedQuery(query);
    }, 150);
    return () => clearTimeout(handler);
  }, [query]);

  // Warm complete local indexes on modal open so 53,000+ padas & 2,550+ rituals/places/stories/bios match at 0ms
  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    SacredDatabase.ensureSearchCatalogLoaded().catch(() => {});
    Promise.all([
      SacredSectionService.getRitualsIndex().then((items) => {
        if (active && items.length > 0) setRitualIndex(items);
      }),
      SacredSectionService.getPlacesIndex().then((items) => {
        if (active && items.length > 0) setPlaceIndex(items);
      }),
      SacredSectionService.getStoriesIndex().then((items) => {
        if (active && items.length > 0) setStoryIndex(items);
      }),
      SacredSectionService.getBiographiesIndex().then((items) => {
        if (active && items.length > 0) setBioIndex(items);
      }),
    ]).catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen]);

  // Scoped Hybrid Search (/api/search -> Vectorize + 256 Shards)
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
    const apiScope = activeFilter === 'all' ? 'all' : activeFilter;
    queryUniversalSearch(trimmed, apiScope, 36, controller.signal)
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
  }, [debouncedQuery, activeFilter, isOpen]);

  const [isRendered, setIsRendered] = useState(isOpen);
  const [isClosing, setIsClosing] = useState(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const backdropPressedRef = useRef(false);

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
      setRecentSearches(loadRecentSearches());
      focusTimer = setTimeout(() => inputRef.current?.focus(), 60);
    } else if (isRendered) {
      setIsClosing(true);
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      closeTimerRef.current = setTimeout(() => {
        setIsRendered(false);
        setIsClosing(false);
        setQuery('');
        setDebouncedQuery('');
        setActiveFilter('all');
        setSelectedIdx(0);
        closeTimerRef.current = null;
      }, 220);
    }
    return () => {
      if (focusTimer) clearTimeout(focusTimer);
    };
  }, [isOpen, isRendered]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  const handleDismiss = useCallback(() => {
    if (isClosing) return;
    onClose();
  }, [isClosing, onClose]);

  useEffect(() => {
    if (!isRendered) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [isRendered]);

  const [dbVersion, setDbVersion] = useState(0);
  useEffect(() => {
    return SacredDatabase.subscribe(() => setDbVersion((v) => v + 1));
  }, []);

  const isSyncedUniversal = normalizeSearchText(debouncedQuery) === normalizeSearchText(query.trim());

  // 1. Padas (instant 0ms SacredDatabase + Edge universal hits)
  const searchedPadas = useMemo<PadWithSearchMeta[]>(() => {
    const q = query.trim();
    const raw = SacredDatabase.search(q, q ? 45 : 24);
    const seenIds = new Set<string>();
    const candidates: Array<{ item: PadWithSearchMeta; rank: number }> = [];
    const activeUniversal = isSyncedUniversal ? universalHits : [];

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
              verses: hit.excerpt ? [{ stanzaNumber: 1, linesDevanagari: [hit.excerpt] }] : [],
              _searchExcerpt: hit.excerpt,
              _matchedBy: hit.matchedBy,
            };
        const { boost } = scoreCandidateTextMatch(
          q,
          padItem.titleDevanagari,
          padItem.author,
          `${padItem.id.replace(/-/g, ' ')} ${hit.excerpt || ''}`,
          true,
          true
        );
        if (boost === 0 && hit.matchedBy !== 'semantic' && hit.matchedBy !== 'hybrid' && hit.score < 32) {
          continue;
        }
        candidates.push({ item: padItem, rank: Math.max(boost, hit.score) + (hydrated && !hydrated.isStub ? 14 : 0) });
        seenIds.add(hit.id);
      }
    }

    if (q) candidates.sort((a, b) => b.rank - a.rank);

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
  }, [query, isSyncedUniversal, dbVersion, universalHits]);

  // 2. Epic Verses & Chapters
  const searchedEpicHits = useMemo<UniversalSearchHit[]>(() => {
    const q = query.trim();
    if (!q || !isSyncedUniversal) return [];
    return universalHits.filter((h) => h.type === 'e' || h.type === 'c').slice(0, 16);
  }, [query, isSyncedUniversal, universalHits]);

  // 3. Saints
  const searchedSaints = useMemo(() => {
    const allSaints = SacredDatabase.getAllSaints();
    const q = query.trim();
    if (!q) return allSaints.slice(0, 12);
    const localHits = allSaints
      .filter((s) => matchesBilingualSearch(q, s.name, s.nameEng, s.tradition))
      .sort((a, b) => {
        const sb = scoreDualTitleMatch(q, b.name, b.nameEng || '', b.tradition, '', b.slug || b.id).boost;
        const sa = scoreDualTitleMatch(q, a.name, a.nameEng || '', a.tradition, '', a.slug || a.id).boost;
        return sb - sa;
      });
    const seen = new Set(localHits.map((s) => s.slug || s.id));
    if (isSyncedUniversal) {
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
  }, [query, isSyncedUniversal, universalHits]);

  // 4. Granthas
  const searchedGranthas = useMemo(() => {
    const allGranthas = SacredDatabase.getAllGranthas();
    const q = query.trim();
    if (!q) return allGranthas;
    const localHits = allGranthas
      .filter((g) => matchesBilingualSearch(q, g.name, g.id, g.author, g.description))
      .sort((a, b) => {
        const sb = scoreDualTitleMatch(q, b.name, b.id.replace(/-/g, ' '), b.author, b.description || '', b.id).boost;
        const sa = scoreDualTitleMatch(q, a.name, a.id.replace(/-/g, ' '), a.author, a.description || '', a.id).boost;
        return sb - sa;
      });
    const seen = new Set(localHits.map((g) => g.id));
    if (isSyncedUniversal) {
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
  }, [query, isSyncedUniversal, universalHits]);

  // 5. Rituals (all 1,036+ Aartis, Chalisas, Stotras, Mantras matched at 0ms + ranked!)
  const searchedRituals = useMemo<UniversalSearchHit[]>(() => {
    const q = query.trim();
    if (!q) {
      return ritualIndex.slice(0, 14).map((r) => ({
        type: 'r',
        id: r.slug,
        title: r.titleDevanagari,
        sub: `${r.categoryHindi}${r.deityDevanagari ? ` • ${r.deityDevanagari}` : ''}`,
        collection: 'ritual',
        route: `/ritual/${r.slug}`,
        excerpt: `${r.totalVerses} श्लोक/पद • नित्य पाठ`,
        score: 50,
        matchedBy: 'exact',
      }));
    }
    const out: UniversalSearchHit[] = [];
    const seen = new Set<string>();
    if (isSyncedUniversal) {
      for (const uh of universalHits) {
        if (uh.type !== 'r') continue;
        seen.add(uh.id);
        out.push(uh);
      }
    }
    for (const r of ritualIndex) {
      if (seen.has(r.slug)) continue;
      if (matchesBilingualSearch(q, r.titleDevanagari, r.title, r.slug, r.categoryHindi, r.deityDevanagari, ...(r.tags || []))) {
        seen.add(r.slug);
        const { boost, matchedBy } = scoreDualTitleMatch(
          q,
          r.titleDevanagari,
          r.title || '',
          `${r.categoryHindi} ${r.deityDevanagari}`,
          r.slug.replace(/-/g, ' '),
          r.slug
        );
        out.push({
          type: 'r',
          id: r.slug,
          title: r.titleDevanagari,
          sub: `${r.categoryHindi}${r.deityDevanagari ? ` • ${r.deityDevanagari}` : ''}`,
          collection: 'ritual',
          route: `/ritual/${r.slug}`,
          excerpt: `${r.totalVerses} श्लोक/पद`,
          score: boost,
          matchedBy,
        });
      }
    }
    return out.sort((a, b) => b.score - a.score);
  }, [query, ritualIndex, isSyncedUniversal, universalHits]);

  // 6. Places, Stories, Biographies, Guides & Glossary
  const searchedPlacesAndStories = useMemo<UniversalSearchHit[]>(() => {
    const q = query.trim();
    const out: UniversalSearchHit[] = [];
    const seen = new Set<string>();

    if (!q) {
      for (const p of placeIndex.slice(0, 6)) {
        out.push({
          type: 'l',
          id: p.slug,
          title: p.nameDevanagari,
          sub: p.regionNameHindi,
          collection: 'place',
          route: `/place/${p.slug}`,
          excerpt: p.briefSignificance || '',
          score: 50,
          matchedBy: 'exact',
        });
      }
      for (const s of storyIndex.slice(0, 6)) {
        out.push({
          type: 'k',
          id: s.slug,
          title: s.titleDevanagari,
          sub: s.categoryHindi,
          collection: 'story',
          route: `/story/${s.slug}`,
          excerpt: s.summary || '',
          score: 50,
          matchedBy: 'exact',
        });
      }
      return out;
    }

    if (isSyncedUniversal) {
      for (const uh of universalHits) {
        if (uh.type === 'b' || uh.type === 'l' || uh.type === 'k' || uh.type === 'd' || uh.type === 'w') {
          const key = `${uh.type}:${uh.id}`;
          if (!seen.has(key)) {
            seen.add(key);
            out.push(uh);
          }
        }
      }
    }

    for (const p of placeIndex) {
      if (seen.has(`l:${p.slug}`)) continue;
      if (matchesBilingualSearch(q, p.nameDevanagari, p.name, p.slug, p.regionNameHindi, ...(p.tags || []))) {
        seen.add(`l:${p.slug}`);
        const { boost, matchedBy } = scoreDualTitleMatch(q, p.nameDevanagari, p.name, p.regionNameHindi, p.briefSignificance || '', p.slug);
        out.push({
          type: 'l',
          id: p.slug,
          title: p.nameDevanagari,
          sub: p.regionNameHindi,
          collection: 'place',
          route: `/place/${p.slug}`,
          excerpt: p.briefSignificance || '',
          score: boost,
          matchedBy,
        });
      }
    }
    for (const s of storyIndex) {
      if (seen.has(`k:${s.slug}`)) continue;
      if (matchesBilingualSearch(q, s.titleDevanagari, s.title, s.slug, s.categoryHindi, ...(s.tags || []))) {
        seen.add(`k:${s.slug}`);
        const { boost, matchedBy } = scoreDualTitleMatch(q, s.titleDevanagari, s.title, s.categoryHindi, s.summary || '', s.slug);
        out.push({
          type: 'k',
          id: s.slug,
          title: s.titleDevanagari,
          sub: s.categoryHindi,
          collection: 'story',
          route: `/story/${s.slug}`,
          excerpt: s.summary || '',
          score: boost,
          matchedBy,
        });
      }
    }
    for (const b of bioIndex) {
      if (seen.has(`b:${b.slug}`)) continue;
      if (matchesBilingualSearch(q, b.nameDevanagari, b.name, b.slug, b.tradition, ...(b.tags || []))) {
        seen.add(`b:${b.slug}`);
        const { boost, matchedBy } = scoreDualTitleMatch(q, b.nameDevanagari, b.name, b.tradition, b.lifeSummary || '', b.slug);
        out.push({
          type: 'b',
          id: b.slug,
          title: b.nameDevanagari,
          sub: b.tradition,
          collection: 'biography',
          route: `/bio/${b.slug}`,
          excerpt: b.lifeSummary || '',
          score: boost,
          matchedBy,
        });
      }
    }
    return out.sort((a, b) => b.score - a.score);
  }, [query, placeIndex, storyIndex, bioIndex, isSyncedUniversal, universalHits]);

  // 7. In "all" mode, promote Exact/High-Score Entity Hits to "Best Match" first so everyday searches put Hanuman Chalisa, Gita, Banke Bihari or Swami Haridas at #1!
  const { bestMatches, remainingPadas, remainingEpics, remainingSections, remainingRituals, remainingSaints, remainingGranthas } = useMemo(() => {
    const q = query.trim();
    if (activeFilter !== 'all' || !q) {
      return {
        bestMatches: [] as CombinedItem[],
        remainingPadas: activeFilter === 'all' ? searchedPadas.slice(0, 10) : activeFilter === 'padas' ? searchedPadas : [],
        remainingEpics: activeFilter === 'all' ? searchedEpicHits.slice(0, 4) : activeFilter === 'granthas' ? searchedEpicHits : [],
        remainingRituals: activeFilter === 'all' ? searchedRituals.slice(0, 4) : activeFilter === 'rituals' ? searchedRituals : [],
        remainingSections: activeFilter === 'all' ? searchedPlacesAndStories.slice(0, 6) : activeFilter === 'sections' ? searchedPlacesAndStories : [],
        remainingSaints: activeFilter === 'all' ? searchedSaints.slice(0, 4) : activeFilter === 'saints' ? searchedSaints : [],
        remainingGranthas: activeFilter === 'all' ? searchedGranthas.slice(0, 3) : activeFilter === 'granthas' ? searchedGranthas : [],
      };
    }

    const candidates: Array<{ item: CombinedItem; score: number }> = [];
    for (const r of searchedRituals.slice(0, 4)) {
      if (r.score >= 82) {
        candidates.push({ item: { type: 'universal-link', hit: r, key: `r:${r.id}` }, score: r.score + 24 });
      }
    }
    for (const sec of searchedPlacesAndStories.slice(0, 4)) {
      if (sec.score >= 82) {
        candidates.push({ item: { type: 'universal-link', hit: sec, key: `${sec.type}:${sec.id}` }, score: sec.score + 22 });
      }
    }
    for (const g of searchedGranthas.slice(0, 3)) {
      const { boost } = scoreDualTitleMatch(q, g.name, g.id.replace(/-/g, ' '), g.author, g.description || '', g.id);
      if (boost >= 82) {
        candidates.push({ item: { type: 'grantha', data: g, key: `g:${g.id}` }, score: boost + 26 });
      }
    }
    for (const s of searchedSaints.slice(0, 3)) {
      const { boost } = scoreDualTitleMatch(q, s.name, s.nameEng || '', s.tradition, '', s.slug || s.id);
      if (boost >= 82) {
        candidates.push({ item: { type: 'saint', data: s, key: `s:${s.slug || s.id}` }, score: boost + 22 });
      }
    }
    for (const ep of searchedEpicHits.slice(0, 4)) {
      if ((ep.type === 'c' && ep.score >= 80) || (ep.type === 'e' && ep.score >= 100)) {
        candidates.push({
          item: { type: 'universal-link', hit: ep, key: `${ep.type}:${ep.id}` },
          score: ep.score + (ep.type === 'e' ? 25 : 18),
        });
      }
    }
    for (const p of searchedPadas.slice(0, 3)) {
      const { title } = extractPurePadaTitle(p.titleDevanagari);
      const { boost } = scoreCandidateTextMatch(q, title, p.author, '');
      if (boost >= 115) {
        candidates.push({ item: { type: 'pad', data: p, key: `p:${p.id}` }, score: boost + 20 });
      }
    }

    candidates.sort((a, b) => b.score - a.score);
    const chosenBest = candidates.slice(0, 3).map((c) => c.item);
    const pickedKeys = new Set(chosenBest.map((x) => x.key));

    return {
      bestMatches: chosenBest,
      remainingPadas: searchedPadas.filter((p) => !pickedKeys.has(`p:${p.id}`)).slice(0, 10),
      remainingEpics: searchedEpicHits.filter((ep) => !pickedKeys.has(`${ep.type}:${ep.id}`)).slice(0, 4),
      remainingRituals: searchedRituals.filter((r) => !pickedKeys.has(`r:${r.id}`)).slice(0, 4),
      remainingSections: searchedPlacesAndStories.filter((s) => !pickedKeys.has(`${s.type}:${s.id}`)).slice(0, 6),
      remainingSaints: searchedSaints.filter((s) => !pickedKeys.has(`s:${s.slug || s.id}`)).slice(0, 3),
      remainingGranthas: searchedGranthas.filter((g) => !pickedKeys.has(`g:${g.id}`)).slice(0, 3),
    };
  }, [activeFilter, query, searchedPadas, searchedEpicHits, searchedRituals, searchedPlacesAndStories, searchedSaints, searchedGranthas]);

  // Unified ordered items + index lookup so DOM order & keyboard Enter/Arrow match 100% identically
  const { combinedResults, indexByKey } = useMemo(() => {
    const list: CombinedItem[] = [];
    for (const b of bestMatches) list.push(b);
    for (const r of remainingRituals) list.push({ type: 'universal-link', hit: r, key: `r:${r.id}` });
    for (const p of remainingPadas) list.push({ type: 'pad', data: p, key: `p:${p.id}` });
    for (const ep of remainingEpics) list.push({ type: 'universal-link', hit: ep, key: `${ep.type}:${ep.id}` });
    for (const sec of remainingSections) list.push({ type: 'universal-link', hit: sec, key: `${sec.type}:${sec.id}` });
    for (const s of remainingSaints) list.push({ type: 'saint', data: s, key: `s:${s.slug || s.id}` });
    for (const g of remainingGranthas) list.push({ type: 'grantha', data: g, key: `g:${g.id}` });

    const idxMap = new Map<string, number>();
    list.forEach((item, i) => idxMap.set(item.key, i));
    return { combinedResults: list, indexByKey: idxMap };
  }, [bestMatches, remainingRituals, remainingPadas, remainingEpics, remainingSections, remainingSaints, remainingGranthas]);

  const totalResults =
    searchedPadas.length +
    searchedRituals.length +
    searchedGranthas.length +
    searchedEpicHits.length +
    searchedPlacesAndStories.length +
    searchedSaints.length;

  useEffect(() => {
    setSelectedIdx(0);
  }, [query, activeFilter]);

  // Scroll keyboard-highlighted option into view smoothly
  useEffect(() => {
    if (!isOpen || combinedResults.length === 0) return;
    const el = document.getElementById(`spotlight-option-${selectedIdx}`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [selectedIdx, isOpen, combinedResults.length]);

  const activateItem = useCallback(
    (target: CombinedItem) => {
      if (query.trim().length >= 2) {
        setRecentSearches(saveRecentSearch(query));
      }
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
        if (onNavigateRoute) {
          onNavigateRoute(target.hit.route);
          onClose();
        } else {
          window.location.href = target.hit.route;
        }
      }
      requestAnimationFrame(() => navigationProgress.done());
    },
    [query, onSelectGrantha, onSelectSaint, onSelectPad, onNavigateRoute, onClose]
  );

  // Keyboard Navigation (Escape, ArrowUp/ArrowDown, Enter — keeps normal Tab accessibility!)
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
          if (target) activateItem(target);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, combinedResults, selectedIdx, activateItem, handleDismiss]);

  const filterTabs: { id: SearchFilterType; shortLabel: string; label: string; count: number }[] = [
    { id: 'all', shortLabel: 'सभी', label: 'सभी परिणाम', count: totalResults },
    { id: 'padas', shortLabel: 'पद', label: 'पदावली व वाणी', count: searchedPadas.length },
    { id: 'rituals', shortLabel: 'आरती/स्तोत्र', label: 'आरती, चालीसा व स्तोत्र', count: searchedRituals.length },
    { id: 'granthas', shortLabel: 'ग्रन्थ', label: 'ग्रन्थ व गीता-रामायण', count: searchedGranthas.length + searchedEpicHits.length },
    { id: 'sections', shortLabel: 'तीर्थ/कथा', label: 'तीर्थ, मन्दिर व कथा', count: searchedPlacesAndStories.length },
    { id: 'saints', shortLabel: 'संत', label: 'रसिक संत व चरित्र', count: searchedSaints.length },
  ];

  const { containerRef: filterTrackRef, setItemRef: setFilterRef, pillStyle: filterPillStyle } =
    useSlidingIndicator<SearchFilterType>(activeFilter, [isRendered, totalResults]);

  if (!isRendered || typeof document === 'undefined') return null;

  const isQueryEmpty = !query.trim();
  const activeOptionId = combinedResults[selectedIdx] ? `spotlight-option-${selectedIdx}` : undefined;
  const isBhavHost = typeof window !== 'undefined' && window.location.hostname.includes('bhav.');

  const renderCombinedRow = (item: CombinedItem, badgeOverride?: string) => {
    const globalIdx = indexByKey.get(item.key) ?? 0;
    const isSelected = selectedIdx === globalIdx;
    const optId = `spotlight-option-${globalIdx}`;
    const baseRowCls = `w-full text-left flex items-center justify-between gap-3 px-3 sm:px-3.5 py-2.5 rounded-[14px] transition-colors duration-150 cursor-pointer select-none min-h-[52px] ${
      isSelected
        ? 'bg-[#FEF08A]/55 dark:bg-amber-400/[0.16] text-[#1C140D] dark:text-stone-100 ring-1 ring-amber-400/50 dark:ring-amber-400/30'
        : 'bg-[#FAF7F2]/75 dark:bg-stone-850/40 hover:bg-[#FAF7F2] dark:hover:bg-stone-800/70 text-stone-850 dark:text-stone-200'
    }`;

    if (item.type === 'pad') {
      const pad = item.data;
      const { title: cleanTitle, padHint, granthaHint } = extractPurePadaTitle(pad.titleDevanagari);
      const portrait = getSaintPortrait({ name: pad.author });
      return (
        <button
          key={item.key}
          id={optId}
          type="button"
          role="option"
          aria-selected={isSelected}
          data-search-result="pad"
          onMouseEnter={() => setSelectedIdx(globalIdx)}
          onClick={() => activateItem(item)}
          className={baseRowCls}
        >
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full overflow-hidden shrink-0 bg-amber-100/70 dark:bg-stone-800">
              <img
                src={portrait}
                alt={`${pad.author || 'रसिक संत'} चित्र`}
                className="w-full h-full object-cover object-top"
                loading="lazy"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[10px] font-serif font-bold px-2 py-0.5 rounded-full bg-[#FEF08A] text-[#422006] shrink-0">
                  {badgeOverride || 'पदावली'}
                </span>
                <h4 className="font-serif font-medium text-[14.5px] sm:text-[15.5px] text-stone-900 dark:text-stone-100 truncate">
                  {cleanTitle}
                </h4>
              </div>
              <div className="text-[11.5px] sm:text-xs text-stone-500 dark:text-stone-400 font-sans truncate mt-0.5">
                {cleanSacredString(pad.author)}
                {(granthaHint || padHint) ? ` • ${[granthaHint, padHint].filter(Boolean).join(' ')}` : ''}
                {pad.rag ? ` • राग ${cleanSacredString(pad.rag)}` : ''}
              </div>
              {(pad._searchExcerpt || pad.verses?.[0]?.linesDevanagari?.[0]) && (
                <p className="text-[11.5px] font-laila text-stone-600 dark:text-stone-400 truncate mt-0.5">
                  {pad._searchExcerpt || pad.verses?.[0]?.linesDevanagari?.slice(0, 2).join(' ')}
                </p>
              )}
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-stone-400 shrink-0" />
        </button>
      );
    }

    if (item.type === 'saint') {
      const s = item.data;
      const portrait = getSaintPortrait(s);
      return (
        <button
          key={item.key}
          id={optId}
          type="button"
          role="option"
          aria-selected={isSelected}
          data-search-result="saint"
          onMouseEnter={() => setSelectedIdx(globalIdx)}
          onClick={() => activateItem(item)}
          className={baseRowCls}
        >
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-full overflow-hidden shrink-0 bg-amber-100/60 dark:bg-stone-800">
              <img src={portrait} alt={`${s.name} चित्र`} className="w-full h-full object-cover object-top" loading="lazy" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[10px] font-serif font-bold px-2 py-0.5 rounded-full bg-white dark:bg-stone-800 text-amber-900 dark:text-amber-300 border border-amber-200/70 dark:border-stone-700 shrink-0">
                  {badgeOverride || 'रसिक संत'}
                </span>
                <h4 className="font-serif font-medium text-[14.5px] text-stone-900 dark:text-stone-100 truncate">
                  {s.name}
                </h4>
              </div>
              <div className="text-[11.5px] text-stone-500 dark:text-stone-400 truncate mt-0.5">
                {s.tradition} • {s.articleCount} पद
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-stone-400 shrink-0" />
        </button>
      );
    }

    if (item.type === 'grantha') {
      const g = item.data;
      const cover = getBookCoverConfig(g.id, g.name);
      return (
        <button
          key={item.key}
          id={optId}
          type="button"
          role="option"
          aria-selected={isSelected}
          data-search-result="grantha"
          onMouseEnter={() => setSelectedIdx(globalIdx)}
          onClick={() => activateItem(item)}
          className={baseRowCls}
        >
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-8 h-10 rounded-[6px] text-white flex items-center justify-center shrink-0" style={{ background: cover.bg }}>
              <BookOpen className="w-4 h-4 text-amber-200/90" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[10px] font-serif font-bold px-2 py-0.5 rounded-full bg-[#FEF08A] text-[#422006] shrink-0">
                  {badgeOverride || 'पावन ग्रन्थ'}
                </span>
                <h4 className="font-serif font-medium text-[14.5px] text-stone-900 dark:text-stone-100 truncate">
                  {g.name}
                </h4>
              </div>
              <div className="text-[11.5px] text-stone-500 dark:text-stone-400 truncate mt-0.5">
                {g.author} • {g.count} पद/श्लोक
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-stone-400 shrink-0" />
        </button>
      );
    }

    const hit = item.hit;
    const isEpic = hit.type === 'e' || hit.type === 'c';
    const isPlace = hit.type === 'l';
    const isRitual = hit.type === 'r';
    const resolvedHref = isEpic && isBhavHost ? `https://path.vrindopnishad.in${hit.route}` : hit.route;
    const typeLabel = badgeOverride || getUniversalTypeLabel(hit.type);

    return (
      <a
        key={item.key}
        id={optId}
        role="option"
        aria-selected={isSelected}
        data-search-result={isEpic ? 'epic' : 'section'}
        href={resolvedHref}
        onMouseEnter={() => setSelectedIdx(globalIdx)}
        onClick={(e) => {
          if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
            e.preventDefault();
            activateItem(item);
          }
        }}
        className={`${baseRowCls} no-underline`}
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="w-9 h-9 rounded-full bg-white dark:bg-stone-800 border border-stone-200/70 dark:border-stone-700 flex items-center justify-center shrink-0">
            {isPlace ? (
              <MapPin className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            ) : isRitual ? (
              <Flame className="w-4 h-4 text-amber-700 dark:text-amber-400" />
            ) : (
              <BookOpen className="w-4 h-4 text-rose-700 dark:text-rose-400" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-[10px] font-serif font-bold px-2 py-0.5 rounded-full bg-[#FEF08A] text-[#422006] shrink-0">
                {typeLabel}
              </span>
              <h4 className="font-serif font-medium text-[14.5px] text-stone-900 dark:text-stone-100 truncate">
                {hit.title}
              </h4>
            </div>
            {(hit.sub || hit.excerpt) && (
              <p className="text-[11.5px] font-laila text-stone-600 dark:text-stone-400 truncate mt-0.5">
                {hit.sub ? `${hit.sub}${hit.excerpt ? ' • ' : ''}` : ''}
                {hit.excerpt}
              </p>
            )}
          </div>
        </div>
        <ChevronRight className="w-4 h-4 text-stone-400 shrink-0" />
      </a>
    );
  };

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
      className={`fixed inset-0 z-[100] flex items-stretch sm:items-start justify-center p-0 sm:pt-8 sm:px-4 bg-black/62 transition-opacity select-none ${
        isClosing ? 'modal-backdrop-exit' : 'modal-backdrop-enter'
      }`}
    >
      <div
        className={`w-full max-w-4xl lg:max-w-5xl bg-white dark:bg-[#1A1816] h-[100dvh] sm:h-auto sm:max-h-[88dvh] rounded-none sm:rounded-[28px] overflow-hidden flex flex-col border-0 sm:border border-stone-200/90 dark:border-stone-800 shadow-[0_32px_80px_-16px_rgba(0,0,0,0.32)] ${
          isClosing ? 'modal-dialog-exit' : 'modal-dialog-enter'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 1. Simple Everyday Search Header */}
        <div className="px-3.5 sm:px-6 pt-[max(0.75rem,env(safe-area-inset-top,0.75rem))] pb-2.5 sm:pt-4 sm:pb-3 bg-white dark:bg-[#1A1816] border-b border-stone-100 dark:border-stone-800/80 shrink-0 space-y-1.5">
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="flex-1 min-w-0 flex items-center gap-2.5 px-3.5 py-2 sm:py-2.5 rounded-full bg-[#FAF7F2] dark:bg-stone-900 border border-stone-200/80 dark:border-stone-700/80 focus-within:border-amber-600 focus-within:bg-white dark:focus-within:bg-stone-900">
              <Search className="w-4 h-4 text-amber-800 dark:text-amber-400 shrink-0" />
              <input
                ref={inputRef}
                type="search"
                role="combobox"
                aria-expanded="true"
                aria-controls="spotlight-results-list"
                aria-activedescendant={activeOptionId}
                aria-label="शास्त्र, पद, आरती, मंदिर या संत खोजें"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="खोजें: जैसे hanuman chalisa, gita 2.47, radha, banke bihari..."
                className="flex-1 min-w-0 bg-transparent text-[16px] sm:text-[17px] font-sans text-stone-900 dark:text-stone-100 placeholder:text-stone-400 outline-none select-text"
              />
              {(query !== debouncedQuery || isSearchingUniversal) && (
                <IOSSpinner size="xs" theme="amber" className="shrink-0" />
              )}
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    inputRef.current?.focus();
                  }}
                  className="min-w-[36px] min-h-[36px] rounded-full bg-stone-200/80 hover:bg-stone-300/80 dark:bg-stone-800 flex items-center justify-center text-stone-700 dark:text-stone-300 transition-colors cursor-pointer shrink-0"
                  aria-label="खोज साफ़ करें"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleDismiss}
              className="min-h-[44px] px-3.5 rounded-full bg-[#FAF7F2] dark:bg-stone-800 hover:bg-stone-200/70 text-xs sm:text-[13px] font-semibold text-stone-800 dark:text-stone-200 shrink-0 cursor-pointer"
              aria-label="खोज बंद करें"
            >
              <span className="sm:hidden">बन्द करें</span>
              <span className="hidden sm:inline font-mono text-[11px]">ESC</span>
            </button>
          </div>
          <p className="text-[11.5px] text-stone-500 dark:text-stone-400 px-1 truncate">
            हिंदी, संस्कृत या English/Hinglish किसी में लिखें — आरती, पद, गीता-रामायण, मंदिर और संत तुरंत मिलेंगी
          </p>
        </div>

        {/* 2. Sliding Category Pills (Zero Jargon, Scrollable on Mobile) */}
        <div className="px-3.5 sm:px-6 py-2 bg-stone-50/80 dark:bg-[#161412] border-b border-stone-100 dark:border-stone-800/70 shrink-0">
          <div
            ref={filterTrackRef}
            role="tablist"
            aria-label="खोज श्रेणियाँ"
            className="relative flex items-center gap-1 p-1 bg-stone-200/70 dark:bg-stone-800/80 rounded-full overflow-x-auto no-scrollbar"
          >
            {filterPillStyle.ready && (
              <span
                aria-hidden="true"
                className="absolute top-1 bottom-1 left-0 rounded-full bg-[#FEF08A] dark:bg-[#FDE047] pointer-events-none transition-[transform,width] duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
                style={{
                  transform: `translate3d(${filterPillStyle.left}px, 0, 0)`,
                  width: `${filterPillStyle.width}px`,
                }}
              />
            )}

            {filterTabs.map((f) => {
              const isActive = activeFilter === f.id;
              return (
                <button
                  key={f.id}
                  ref={setFilterRef(f.id)}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    setActiveFilter(f.id);
                    setSelectedIdx(0);
                  }}
                  className={`relative z-10 px-3 sm:px-3.5 py-1.5 rounded-full text-[12px] sm:text-[13px] transition-colors duration-150 cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 min-h-[36px] ${
                    isActive
                      ? 'text-[#422006] font-bold'
                      : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white font-medium'
                  }`}
                >
                  <span className="sm:hidden">{f.shortLabel}</span>
                  <span className="hidden sm:inline">{f.label}</span>
                  <span className={`text-[10px] font-mono ${isActive ? 'text-[#78350F] font-bold' : 'text-stone-400 dark:text-stone-500'}`}>
                    {f.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Main Scrollable Results */}
        <div
          id="spotlight-results-list"
          role="listbox"
          className="flex-1 min-h-0 overflow-y-auto px-3.5 sm:px-6 py-3.5 sm:py-5 space-y-5 custom-scroll bg-white dark:bg-[#1A1816] pb-[max(1.25rem,env(safe-area-inset-bottom,1.25rem))]"
        >
          {isQueryEmpty && activeFilter === 'all' ? (
            <div className="space-y-5">
              {/* Recent Searches */}
              {recentSearches.length > 0 && (
                <div>
                  <div className="flex items-center justify-between px-1 mb-2">
                    <span className="flex items-center gap-1.5 text-[11px] font-mono font-semibold uppercase tracking-wider text-stone-600 dark:text-stone-400">
                      <History className="w-3.5 h-3.5" />
                      <span>आपकी पिछली खोजें</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          window.localStorage.removeItem(RECENT_SEARCH_STORAGE_KEY);
                        } catch {}
                        setRecentSearches([]);
                      }}
                      className="text-[11px] text-stone-500 hover:text-stone-800 dark:hover:text-stone-200 cursor-pointer"
                    >
                      इतिहास साफ़ करें
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {recentSearches.map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => setQuery(term)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FAF7F2] dark:bg-stone-800 hover:bg-[#FEF08A] text-stone-800 dark:text-stone-200 text-xs font-serif cursor-pointer transition-colors min-h-[36px]"
                      >
                        <Clock className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                        <span>{term}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 1-Tap Everyday Explore Shortcuts */}
              <div>
                <div className="flex items-center gap-1.5 px-1 mb-2 text-[11px] font-mono font-semibold uppercase tracking-wider text-amber-900/80 dark:text-amber-400/80">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>सीधे श्रेणी चुनें (आसान खोज)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {QUICK_CATEGORY_SHORTCUTS.map((card) => (
                    <button
                      key={card.filter}
                      type="button"
                      onClick={() => {
                        setActiveFilter(card.filter);
                        setSelectedIdx(0);
                      }}
                      className="flex items-center justify-between gap-3 p-3.5 rounded-[16px] bg-[#FAF7F2] dark:bg-stone-900 hover:bg-[#FEF9C3]/70 dark:hover:bg-stone-800 border border-stone-200/70 dark:border-stone-800 text-left cursor-pointer transition-colors min-h-[56px]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-serif font-bold px-2 py-0.5 rounded-full bg-[#FEF08A] text-[#422006]">
                            {card.badge}
                          </span>
                          <span className="font-serif font-medium text-[14.5px] text-stone-900 dark:text-stone-100 truncate">
                            {card.title}
                          </span>
                        </div>
                        <p className="text-xs text-stone-500 dark:text-stone-400 truncate mt-1">{card.sub}</p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-stone-400 shrink-0" />
                    </button>
                  ))}
                </div>
              </div>

              {/* Popular Queries */}
              <div>
                <div className="flex items-center gap-1.5 px-1 mb-2 text-[11px] font-mono font-semibold uppercase tracking-wider text-amber-900/80 dark:text-amber-400/80">
                  <TrendingUp className="w-3.5 h-3.5" />
                  <span>लोकप्रिय खोज</span>
                </div>
                <div className="flex sm:flex-wrap items-center gap-2 overflow-x-auto no-scrollbar pb-1 sm:pb-0">
                  {TRENDING_SEARCH_PROMPTS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => setQuery(p.query)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FAF7F2] dark:bg-stone-800/80 hover:bg-[#FEF08A] text-stone-800 dark:text-stone-200 text-xs font-serif font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0 min-h-[36px]"
                    >
                      <span>{p.icon}</span>
                      <span>{p.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Compact Ashtayama Bar */}
              <div className="p-3.5 rounded-[18px] bg-[#FAF7F2] dark:bg-stone-900 border border-amber-200/60 dark:border-amber-500/20 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-[10px] bg-amber-500/15 text-amber-800 dark:text-amber-300 flex items-center justify-center shrink-0">
                    <Compass className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10.5px] font-mono font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300 truncate">
                      अष्टयाम प्रहर {prahar.praharIndex}/८ • {prahar.ragaText}
                    </div>
                    <h3 className="text-[14px] sm:text-[15px] font-serif font-bold text-stone-900 dark:text-stone-100 truncate">
                      {prahar.nameHindi} ({prahar.timeRange})
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setQuery(prahar.activeRagas[0] || 'विभास')}
                  className="px-3.5 py-2 rounded-full text-xs font-serif font-bold bg-[#FEF08A] text-[#422006] cursor-pointer shrink-0 min-h-[38px]"
                >
                  प्रहर पद देखें →
                </button>
              </div>
            </div>
          ) : (
            <>
              {combinedResults.length === 0 && (query !== debouncedQuery || isSearchingUniversal) && (
                <div className="text-center py-10 px-4 space-y-3" role="status" aria-live="polite">
                  <div className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#FAF7F2] dark:bg-stone-800 mx-auto">
                    <IOSSpinner size="sm" theme="amber" />
                  </div>
                  <p className="font-serif text-sm text-stone-700 dark:text-stone-300">
                    पूरे शास्त्र कोष में खोजा जा रहा है...
                  </p>
                </div>
              )}

              {combinedResults.length === 0 && query === debouncedQuery && !isSearchingUniversal && (
                <div data-testid="search-empty-state" className="text-center py-10 px-4 space-y-4">
                  <div className="w-11 h-11 rounded-full bg-amber-500/10 text-amber-800 dark:text-amber-300 flex items-center justify-center mx-auto">
                    <Search className="w-5 h-5 opacity-70" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="font-serif font-medium text-base text-stone-900 dark:text-stone-100">
                      {query.trim() ? `“${query.trim()}” के लिए कोई सीधा परिणाम नहीं मिला` : 'कोई सीधा मिलान नहीं मिला'}
                    </h3>
                    <p className="text-[13px] text-stone-500 dark:text-stone-400 font-sans max-w-md mx-auto">
                      {activeFilter !== 'all' && totalResults > 0
                        ? `अन्य श्रेणियों में ${totalResults} परिणाम उपलब्ध हैं — कृपया ‘सभी परिणाम’ चुनें।`
                        : 'आसान इंग्लिश (जैसे ‘hanuman chalisa’, ‘gita’, ‘radha kripa’) या हिन्दी शब्द आज़माएँ, अथवा नीचे लोकप्रिय पाठ चुनें।'}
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
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#FEF08A] hover:bg-[#FDE047] text-[#422006] text-xs font-bold cursor-pointer min-h-[40px]"
                      >
                        सभी परिणाम ({totalResults}) देखें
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
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#FAF7F2] dark:bg-stone-800 text-stone-700 dark:text-stone-200 border border-stone-200/80 dark:border-stone-700 text-xs font-semibold cursor-pointer min-h-[40px]"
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
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#1C140D] text-[#FFFDF9] text-xs font-semibold cursor-pointer min-h-[40px]"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#FEF08A]" />
                      <span>Tungavidya Sakhi से पूछें →</span>
                    </button>
                  </div>

                  <div className="pt-2 flex flex-wrap items-center justify-center gap-1.5">
                    {TRENDING_SEARCH_PROMPTS.slice(0, 6).map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => {
                          setActiveFilter('all');
                          setQuery(p.query);
                        }}
                        className="px-3 py-1.5 rounded-full bg-[#FAF7F2] dark:bg-stone-800/70 hover:bg-[#FEF08A] text-stone-700 dark:text-stone-300 text-xs font-serif cursor-pointer transition-colors"
                      >
                        {p.icon} {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 0. Exact Best Matches First */}
              {bestMatches.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 px-1">
                    <Sparkles className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                    <span className="text-[11px] sm:text-xs font-mono font-semibold tracking-wider text-amber-900 dark:text-amber-300 uppercase">
                      सर्वोत्तम मिलान ({bestMatches.length})
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {bestMatches.map((item) => renderCombinedRow(item, 'सीधा मिलान'))}
                  </div>
                </div>
              )}

              {/* 1. Rituals (Aarti, Chalisa, Stotra, Mantra) */}
              {remainingRituals.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] sm:text-xs font-mono font-semibold tracking-wider text-amber-900/80 dark:text-amber-400/80 uppercase">
                      आरती, चालीसा व स्तोत्र ({activeFilter === 'all' ? remainingRituals.length : searchedRituals.length})
                    </span>
                    {activeFilter === 'all' && searchedRituals.length > remainingRituals.length && (
                      <button
                        type="button"
                        onClick={() => setActiveFilter('rituals')}
                        className="text-xs text-amber-800 dark:text-amber-400 font-semibold cursor-pointer"
                      >
                        सभी {searchedRituals.length} देखें →
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {remainingRituals.map((r) => renderCombinedRow({ type: 'universal-link', hit: r, key: `r:${r.id}` }))}
                  </div>
                </div>
              )}

              {/* 2. Padas */}
              {remainingPadas.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] sm:text-xs font-mono font-semibold tracking-wider text-amber-900/80 dark:text-amber-400/80 uppercase">
                      पदावली व वाणी ({activeFilter === 'all' ? remainingPadas.length : searchedPadas.length})
                    </span>
                    {activeFilter === 'all' && searchedPadas.length > remainingPadas.length && (
                      <button
                        type="button"
                        onClick={() => setActiveFilter('padas')}
                        className="text-xs text-amber-800 dark:text-amber-400 font-semibold cursor-pointer"
                      >
                        सभी {searchedPadas.length} पद →
                      </button>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    {remainingPadas.map((pad) => renderCombinedRow({ type: 'pad', data: pad, key: `p:${pad.id}` }))}
                  </div>
                </div>
              )}

              {/* 3. Epic Chapters & Shlokas */}
              {remainingEpics.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] sm:text-xs font-mono font-semibold tracking-wider text-amber-900/80 dark:text-amber-400/80 uppercase">
                      गीता, रामायण व भागवत श्लोक ({remainingEpics.length})
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {remainingEpics.map((ep) => renderCombinedRow({ type: 'universal-link', hit: ep, key: `${ep.type}:${ep.id}` }))}
                  </div>
                </div>
              )}

              {/* 4. Places, Stories, Bios, Guides, Glossary */}
              {remainingSections.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] sm:text-xs font-mono font-semibold tracking-wider text-amber-900/80 dark:text-amber-400/80 uppercase">
                      तीर्थ, मन्दिर, कथा व ज्ञान कोष ({activeFilter === 'all' ? remainingSections.length : searchedPlacesAndStories.length})
                    </span>
                    {activeFilter === 'all' && searchedPlacesAndStories.length > remainingSections.length && (
                      <button
                        type="button"
                        onClick={() => setActiveFilter('sections')}
                        className="text-xs text-amber-800 dark:text-amber-400 font-semibold cursor-pointer"
                      >
                        सभी देखें →
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {remainingSections.map((sec) =>
                      renderCombinedRow({ type: 'universal-link', hit: sec, key: `${sec.type}:${sec.id}` })
                    )}
                  </div>
                </div>
              )}

              {/* 5. Saints */}
              {remainingSaints.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] sm:text-xs font-mono font-semibold tracking-wider text-amber-900/80 dark:text-amber-400/80 uppercase">
                      रसिक संत ({activeFilter === 'all' ? remainingSaints.length : searchedSaints.length})
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {remainingSaints.map((s) => renderCombinedRow({ type: 'saint', data: s, key: `s:${s.slug || s.id}` }))}
                  </div>
                </div>
              )}

              {/* 6. Granthas */}
              {remainingGranthas.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] sm:text-xs font-mono font-semibold tracking-wider text-amber-900/80 dark:text-amber-400/80 uppercase">
                      पावन ग्रन्थ ({activeFilter === 'all' ? remainingGranthas.length : searchedGranthas.length})
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {remainingGranthas.map((g) => renderCombinedRow({ type: 'grantha', data: g, key: `g:${g.id}` }))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* 4. Minimal Footer */}
        <div className="hidden sm:flex px-6 py-2.5 bg-stone-50/80 dark:bg-[#161412] border-t border-stone-100 dark:border-stone-800/80 items-center justify-between text-xs text-stone-500 dark:text-stone-400 shrink-0">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5">
              <kbd className="font-mono bg-white dark:bg-stone-800 border border-stone-200/70 dark:border-stone-700 px-1.5 py-0.5 rounded text-[11px]">↑↓</kbd>
              परिणाम बदलें
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className="font-mono bg-white dark:bg-stone-800 border border-stone-200/70 dark:border-stone-700 px-2 py-0.5 rounded text-[11px]">↵</kbd>
              सीधे खोलें
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className="font-mono bg-white dark:bg-stone-800 border border-stone-200/70 dark:border-stone-700 px-1.5 py-0.5 rounded text-[11px]">ESC</kbd>
              बन्द करें
            </span>
          </div>
          <div className="font-serif text-[13px] text-amber-900/80 dark:text-amber-400/80 font-medium">
            श्री राधा • श्री हरिवंश
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
