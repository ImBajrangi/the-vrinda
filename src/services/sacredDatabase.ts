import { get, set, del, keys } from 'idb-keyval';
// Lazy on-demand Supabase client loader: eliminates 229 kB vendor-data chunk from initial cold load
let supabaseInstance: typeof import('./supabaseClient').supabase | null = null;
async function getSupabase() {
  if (!supabaseInstance) {
    const mod = await import('./supabaseClient');
    supabaseInstance = mod.supabase;
  }
  return supabaseInstance;
}
import { SACRED_PADS } from '../data/padas';
import canonicalGranthasData from '../data/canonicalGranthas.json';
import canonicalSaintsData from '../data/canonicalSaints.json';
import brajGlossaryData from '../data/brajGlossary.json';
import rasikAphorismsData from '../data/rasikAphorisms.json';
import ashtayamaPeriodsData from '../data/ashtayamaPeriods.json';
import sacredTopicsData from '../data/sacredTopics.json';
import sadhanaBadgesData from '../data/sadhanaBadges.json';
import feedTabsData from '../data/feedTabs.json';
import saintPortraitsMapData from '../data/saintPortraitsMap.json';
import { SacredPad, ScriptureHierarchyData, ChapterInfo, AuthorHierarchyInfo, EpicIndexData } from '../types/devotional';
import { normalizeEpicChapterSlug, REVERSE_KAND_MAP } from '../utils/epicSlugs';
import { safeDecodeDeep, stripSaintHonorifics, compactSaintKey } from '../utils/saintSlug';
import {
  matchesBilingualSearch,
  normalizeSearchText,
  scoreCandidateTextMatch,
  toPhoneticLatin,
} from '../utils/searchPhonetics';
import {
  cleanSacredString,
  extractPurePadaTitle,
  deduplicatePadas,
  EPIC_COLLECTION_IDS as BASE_EPIC_IDS,
} from '../utils/padaTitle';
import {
  bookmarkMatchesPadId,
  expandBookmarkAliases,
  getBookmarksAsync,
  getReadingHistoryAsync,
  resolveCanonicalEntityId,
  saveBookmarkRecords,
  saveReadingProgress,
  upsertBookmarkFromPad,
  type SacredBookmarkRecord,
} from './readingProgressService';

export { cleanSacredString, extractPurePadaTitle, deduplicatePadas };

async function fetchWithTimeoutRetry(
  url: string,
  options: { timeoutMs?: number; retries?: number } = {}
): Promise<Response> {
  const { timeoutMs = 9500, retries = 1 } = options;
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const res = await fetch(url, controller ? { signal: controller.signal } : undefined);
      if (timer) clearTimeout(timer);
      if (res.ok || attempt === retries || (res.status >= 400 && res.status < 500)) {
        return res;
      }
    } catch (err) {
      if (timer) clearTimeout(timer);
      lastError = err;
    }
    if (attempt < retries) {
      await new Promise((r) => setTimeout(r, 180));
    }
  }
  throw lastError instanceof Error ? lastError : new Error(`Request timed out or failed: ${url}`);
}

let legacySlugRedirectsCache: Record<string, string> | null = null;
async function resolveLegacySlug(slugOrId: string): Promise<string> {
  if (!legacySlugRedirectsCache) {
    try {
      const mod = await import('../data/legacySlugRedirects.json');
      legacySlugRedirectsCache = (mod.default || mod) as Record<string, string>;
    } catch {
      legacySlugRedirectsCache = {};
    }
  }
  return legacySlugRedirectsCache[slugOrId] || slugOrId;
}

export interface CanonicalGrantha {
  id: string;
  name: string;
  author: string;
  count: number;
  slug: string;
  description: string;
  category?: 'mahagranth' | 'rasik-vani' | 'kavya' | 'dham-leela';
}

export interface CanonicalSaint {
  id: string;
  name: string;
  nameEng: string;
  slug: string;
  biography: string;
  articleCount: number;
  tradition: string;
}

export interface BrajGlossaryTerm {
  id: string;
  term: string;
  transliteration: string;
  meaningDevanagari: string;
  context: string;
}

export interface RasikAphorism {
  id: string;
  source: string;
  verse: string;
  meaning: string;
}

export interface AshtayamaPeriod {
  id: string;
  nameDevanagari: string;
  nameEnglish: string;
  timeRange: string;
  raga: string;
  bhava: string;
  description: string;
}

export interface SacredTopic {
  id: string;
  title: string;
  devanagari: string;
  typeLabel: string;
  location: string;
  tradition: string;
  essence: string;
  tagColor: string;
  imageUrl: string;
}

export interface SadhanaBadgeDef {
  id: string;
  value: number;
  label: string;
  type: 'milestone' | 'streak';
  titleDevanagari: string;
  requirement: string;
  blessing: string;
  spiritualSignificance: string;
}

export interface FeedTabItem {
  id: 'विशेष दर्शन' | 'उत्सव धारा' | 'सेवक मंडल' | 'उर धरे' | 'धाम वार्ता';
  label: string;
  sublabel: string;
}

export interface DisplayBookItem {
  id: string;
  title: string;
  devanagari: string;
  author: string;
  count: number;
  countUnit: string;
  tradition: string;
  essence: string;
  tagColor: string;
  imageUrl: string;
  category?: 'mahagranth' | 'rasik-vani' | 'kavya' | 'dham-leela';
}

export interface DisplayAuthorItem {
  id: string;
  name: string;
  devanagari: string;
  tradition: string;
  totalCompositions: number;
  significance: string;
  tagColor: string;
  imageUrl: string;
}

export interface SearchCatalogItem {
  id: string;
  title: string;
  author: string;
  collectionId: string;
  rag: string;
  snippet: string;
}

// Non-musical metadata / meter labels to exclude from classical raga classifications
const NON_RAGAS = new Set([
  'स्तोत्र पाठ',
  'लता',
  'रस',
  'सखी',
  'वाग',
  'के',
  'कवित्त / सवैया',
  'कवित्त',
  'सवैया',
  'सामान्य',
]);

export const sanitizeSacredText = cleanSacredString;

/**
 * Normalizes all canonical padas into uniform SacredPad instances
 * with authenticated grantha attribution, classical raga harmonization, and full verse structure.
 */
function normalizeCanonicalPad(raw: any): SacredPad {
  const author = cleanSacredString(raw.author || raw.composer || 'श्री रसिक परंपरा').trim();
  const rawTitle = cleanSacredString(raw.titleDevanagari || raw.title || 'श्री पद').trim();
  const parsedTitle = extractPurePadaTitle(rawTitle);
  const title = parsedTitle.title || rawTitle;
  const titleEnglish = cleanSacredString(raw.titleEnglish || raw.titleEng || '');

  // 1. Resolve canonical collection / grantha ID matching real textual lineage
  let collectionId = raw.collectionId || raw.granthaId || '';
  if (!collectionId || collectionId === 'rasik-vani' || collectionId === 'other') {
    if (/स्तोत्र|अष्टक|कटाक्ष/i.test(title)) collectionId = 'stotras';
    else if (/वाल्मीकि|रामायण/i.test(author + title)) collectionId = 'valmiki-ramayana';
    else if (/भागवत/i.test(author + title)) collectionId = 'shrimad-bhagavatam';
    else if (/रामचरितमानस|मानस/i.test(author + title)) collectionId = 'ramcharitmanas';
    else if (/भगवद्गीता|गीता/i.test(author + title)) collectionId = 'bhagavad-gita';
    else if (/सप्तशती|दुर्गा/i.test(author + title)) collectionId = 'durga-saptashati';
    else if (/हरिवंश|हित चौरासी|चतुरासी/i.test(author + title)) collectionId = 'hit-chaurasi';
    else if (/हरिदास|केलिमाल/i.test(author + title)) collectionId = 'kelimal';
    else if (/ध्रुवदास/i.test(author)) collectionId = 'bayalees-leela';
    else if (/सूरदास/i.test(author)) collectionId = 'sur-sagar';
    else if (/रसखान/i.test(author)) collectionId = 'raskhan-padavali';
    else if (/लाल बलबीर/i.test(author)) collectionId = 'braj-binod';
    else if (/कृपालु/i.test(author)) collectionId = 'bhakti-shatak';
    else if (/व्यास/i.test(author)) collectionId = 'vyas-vani';
    else if (/ललित किशोरी|ललित मोहिनी/i.test(author)) collectionId = 'lalit-kishori-vani';
    else if (/बिहारिन|भगवत रसिक/i.test(author)) collectionId = 'biharin-dev-vani';
    else if (/नारायण स्वामी/i.test(author)) collectionId = 'narayan-swami-vani';
    else if (/दोहे|दोहा/i.test(author + title)) collectionId = 'braj-dohe';
    else if (/सवैया/i.test(author + title)) collectionId = 'braj-savaiya';
    else collectionId = 'rasik-vani-sangrah';
  }

  // 2. Harmonize authentic Hindustani / Braj classical musical Ragas
  let rag = (raw.rag || '').trim();
  if (NON_RAGAS.has(rag)) rag = '';
  if (rag === 'खंजनाक्षी') rag = 'आसावरी';
  if (rag === 'सोरठा') rag = 'सोरठ';
  if (rag === 'मलार') rag = 'मल्हार';
  if (rag === 'कल्यान') rag = 'कल्याण';
  if (rag === 'विहागरौ') rag = 'विहाग';
  if (rag === 'खम्माज' || rag === 'खम्माच') rag = 'खमाच';
  if (rag === 'कान्हरौ') rag = 'कन्हारो';
  if (rag === 'वसन्त') rag = 'बसंत';

  // 3. Normalize verses from stanzas if needed and sanitize all lines
  let verses = raw.verses;
  let isStub = Boolean(raw.isStub);
  if (!verses || !verses.length) {
    if (raw.stanzas && raw.stanzas.length) {
      verses = raw.stanzas.map((st: any, idx: number) => ({
        stanzaNumber: st.index || idx + 1,
        linesDevanagari: (st.linesDevanagari || []).map(cleanSacredString),
        linesEnglish: (st.linesEnglish || []).map(cleanSacredString),
      }));
    } else {
      verses = [];
      isStub = true;
    }
  } else {
    const prefixRegex = /^(\*|\•|\-|\–|\—|\s)*(दो[०0\.]\s*[-—–]?|चौ[०0\.]\s*[-—–]?|सो[०0\.]\s*[-—–]?|छं[०0\.]\s*[-—–]?)\s*/;
    const meterRegex = /^(\*|\•|\-|\–|\—|\s)*(दोहा|चौपाई|सोरठा|छन्द|छंद|श्लोक|सवैया|कवित्त)\s*(\|[^\:]+)?\s*[:：\s]*$/i;

    verses = verses.map((v: any, idx: number) => {
      const cleanDev: string[] = [];
      const cleanTranslit: string[] = [...(v.linesTransliteration || [])];
      const cleanEng: string[] = [...(v.linesEnglish || [])];

      (v.linesDevanagari || []).forEach((rawLine: string) => {
        let line = cleanSacredString(rawLine);
        if (!line) return;
        if (/^(\*|\-|\–|\—|\s)+$/.test(line)) return;
        if (/^भावार्थ\s*[:：\-—]*\s*$/.test(line)) return;

        const meterMatch = line.match(meterRegex);
        if (meterMatch) {
          cleanDev.push(`॥ ${meterMatch[2]} ॥`);
          return;
        }

        if (/[\u0900-\u097F]/.test(line)) {
          line = line.replace(prefixRegex, '').replace(/^[\*\•\-\–\—\s]+/, '').trim();
          if (line) cleanDev.push(line);
        } else {
          const isEnglishWords = /\b(the|and|of|to|is|in|that|with|for|was|as|he|she|they|their|his|her|my|our|you|your|be|by|on|at|from|this|these|those|May|O|lord|king|palace|lotus|feet|water|ocean|mind|eyes)\b/i.test(line);
          if (isEnglishWords || line.startsWith('“') || line.startsWith('"') || (/^[A-Z][a-z\s,;:]+/.test(line) && line.includes(' '))) {
            cleanEng.push(line);
          } else {
            cleanTranslit.push(line);
          }
        }
      });

      return {
        ...v,
        stanzaNumber: v.stanzaNumber || idx + 1,
        linesDevanagari: cleanDev.length > 0 ? cleanDev : (v.linesDevanagari || []).map(cleanSacredString),
        linesTransliteration: cleanTranslit.length > 0 ? cleanTranslit : undefined,
        linesEnglish: cleanEng.length > 0 ? cleanEng : undefined,
      };
    });
  }

  const slug = raw.slug || raw.id || '';
  const chapterId = raw.chapterId || raw.chapter_id || 'general';
  const chapterName = cleanSacredString(raw.chapterName || raw.chapter_name || 'सामान्य पद');
  const verseNumber = raw.verseNumber || raw.verse_number || parsedTitle.padNumber || raw.index || 1;

  return {
    ...raw,
    collectionId,
    titleDevanagari: title,
    titleEnglish,
    author,
    rag,
    slug,
    chapterId,
    chapterName,
    verseNumber,
    verses,
    isStub,
  };
}

// Initial lightweight seed padas for 0ms instantaneous First Contentful Paint
const seedPadas: SacredPad[] = (SACRED_PADS || []).map(normalizeCanonicalPad);

let allPadas: SacredPad[] = [...seedPadas];
const allGranthas: CanonicalGrantha[] = canonicalGranthasData as CanonicalGrantha[];
const allSaints: CanonicalSaint[] = canonicalSaintsData as CanonicalSaint[];

export interface CatalogIndexItem {
  id: string;
  titleDevanagari: string;
  collectionId: string;
  author: string;
  rag?: string;
  index: number;
  normHaystack?: string;
  phonHaystack?: string;
  isBulkEpic?: boolean;
}

let searchCatalogItems: CatalogIndexItem[] = [];
const catalogByIdMap = new Map<string, CatalogIndexItem>();
let inFlightCatalogPromise: Promise<boolean> | null = null;

let cachedHierarchy: ScriptureHierarchyData | null = null;
let hierarchyPromise: Promise<ScriptureHierarchyData | null> | null = null;

const padasById = new Map<string, SacredPad>();
const padasBySlug = new Map<string, SacredPad>();
const padasByGrantha = new Map<string, SacredPad[]>();
const padasByRaga = new Map<string, SacredPad[]>();

const loadedGranthas = new Set<string>();
const granthaLoadedPadIds = new Map<string, Set<string>>();
const granthaLoadedRefs = new Map<string, WeakSet<SacredPad>>();
const ragaLoadedPadIds = new Map<string, Set<string>>();
const ragaLoadedRefs = new Map<string, WeakSet<SacredPad>>();
const inFlightGranthaPromises = new Map<string, Promise<SacredPad[]>>();
const inFlightPadSlugPromises = new Map<string, Promise<SacredPad | undefined>>();
const categoryCache = new Map<string, SacredPad[]>();
const chapterCache = new Map<string, SacredPad[]>();
const authorCache = new Map<string, SacredPad[]>();

/**
 * Zero-network slug -> grantha chunk inference for instant deep /pad/:slug resolution
 * without blocking behind the 8.1 MB catalog.json download.
 */
function inferGranthaIdFromSlug(rawSlug: string): string | null {
  const s = (rawSlug || '').trim().toLowerCase();
  if (!s) return null;
  if (/(?:^|-)bl-\d+-\d+$/i.test(s) || /^bayalees-/i.test(s) || s.includes('dhruvdas')) return 'bayalees-leela';
  if (/^shrimad-bhagavad-gita-|^bhagavad-gita-/i.test(s)) return 'bhagavad-gita';
  if (/^durga-saptashati-/i.test(s)) return 'durga-saptashati';
  if (/^ramcharitmanas-/i.test(s)) return 'ramcharitmanas';
  if (/^valmiki-ramayana-/i.test(s)) return 'valmiki-ramayana';
  if (/^shrimad-bhagwat-|^gopi-geet/i.test(s)) return 'shrimad-bhagavatam';
  if (/(?:^|-)hc-\d+|^hit-chaurasi|shri-hita?-harivansh|sphut-vani|radha-sudha-nidhi/i.test(s)) return 'hit-chaurasi';
  if (/kelimal|swami-haridas/i.test(s)) return 'kelimal';
  if (/prem-vatika|sujan-raskhan|shri-raskhan/i.test(s)) return 'raskhan-padavali';
  if (/chandrasakhi/i.test(s)) return 'chandrasakhi-padavali';
  if (/biharin-dev|biharindev/i.test(s)) return 'biharin-dev-vani';
  if (/lalit-kishori|lalit-mohini/i.test(s)) return 'lalit-kishori-vani';
  if (/nagridas|nagaridas/i.test(s)) return 'nagaridas-vani';
  if (/narayan-swami/i.test(s)) return 'narayan-swami-vani';
  if (/parmanand-das|paramanand-sagar/i.test(s)) return 'paramanand-sagar';
  if (/hariram-vyas|vyas-vani/i.test(s)) return 'vyas-vani';
  if (/kripalu-ji/i.test(s)) return 'bhakti-shatak';
  if (/soordas|surdas|sursagar/i.test(s)) return 'sur-sagar';
  if (/^stotra-|chalisa|ashtakam|kataksha/i.test(s)) return 'stotras';
  return null;
}

function addToIndexedBuckets(pad: SacredPad): void {
  let gIds = granthaLoadedPadIds.get(pad.collectionId);
  let gRefs = granthaLoadedRefs.get(pad.collectionId);
  if (!gIds || !gRefs) {
    gIds = new Set<string>();
    gRefs = new WeakSet<SacredPad>();
    const existingG = padasByGrantha.get(pad.collectionId) || [];
    for (const item of existingG) {
      gIds.add(item.id);
      gRefs.add(item);
    }
    granthaLoadedPadIds.set(pad.collectionId, gIds);
    granthaLoadedRefs.set(pad.collectionId, gRefs);
  }
  if (!gIds.has(pad.id) && !gRefs.has(pad)) {
    gIds.add(pad.id);
    gRefs.add(pad);
    const gList = padasByGrantha.get(pad.collectionId) || [];
    gList.push(pad);
    padasByGrantha.set(pad.collectionId, gList);
  } else {
    gIds.add(pad.id);
    gRefs.add(pad);
  }

  if (pad.rag) {
    let rIds = ragaLoadedPadIds.get(pad.rag);
    let rRefs = ragaLoadedRefs.get(pad.rag);
    if (!rIds || !rRefs) {
      rIds = new Set<string>();
      rRefs = new WeakSet<SacredPad>();
      const existingR = padasByRaga.get(pad.rag) || [];
      for (const item of existingR) {
        rIds.add(item.id);
        rRefs.add(item);
      }
      ragaLoadedPadIds.set(pad.rag, rIds);
      ragaLoadedRefs.set(pad.rag, rRefs);
    }
    if (!rIds.has(pad.id) && !rRefs.has(pad)) {
      rIds.add(pad.id);
      rRefs.add(pad);
      const rList = padasByRaga.get(pad.rag) || [];
      rList.push(pad);
      padasByRaga.set(pad.rag, rList);
    } else {
      rIds.add(pad.id);
      rRefs.add(pad);
    }
  }
}

export const EPIC_GRANTHA_IDS = new Set<string>([
  'valmiki-ramayana',
  'shrimad-bhagavatam',
  'ramcharitmanas',
  'bhagavad-gita',
  'durga-saptashati',
]);

const epicIndices = new Map<string, EpicIndexData>();
const inFlightEpicPromises = new Map<string, Promise<SacredPad[]>>();
const inFlightIndexPromises = new Map<string, Promise<EpicIndexData | null>>();

function clearDerivedCaches() {
  categoryCache.clear();
  chapterCache.clear();
  authorCache.clear();
}

function indexPadas(pads: SacredPad[]) {
  pads.forEach((pad) => {
    padasById.set(pad.id, pad);
    if (pad.slug) {
      padasBySlug.set(pad.slug, pad);
      padasBySlug.set(pad.slug.toLowerCase(), pad);
    }

    // Group by collection/grantha
    const gList = padasByGrantha.get(pad.collectionId) || [];
    gList.push(pad);
    padasByGrantha.set(pad.collectionId, gList);

    // Group by raga
    if (pad.rag) {
      const rList = padasByRaga.get(pad.rag) || [];
      rList.push(pad);
      padasByRaga.set(pad.rag, rList);
    }
  });
}

// Build initial seed index synchronously for immediate frame-0 render
indexPadas(seedPadas);

// Check if server pre-injected an initial requested pad for zero-flash SSR hydration
if (typeof window !== 'undefined') {
  try {
    const initialState = (window as any).__INITIAL_STATE__;
    if (initialState?.initialPad) {
      const norm = normalizeCanonicalPad(initialState.initialPad);
      if (!padasById.has(norm.id)) {
        allPadas.unshift(norm);
        indexPadas([norm]);
      }
    }
  } catch {}
}

let isFullyLoaded = false;
let initPromise: Promise<void> | null = null;
let activeManifest: any = null;
const dbListeners = new Set<() => void>();

let authUserIdPromise: Promise<string | null> | null = null;

/**
 * Retrieves or establishes a cryptographically secure Supabase user session.
 * Triggered strictly on-demand when a devotee saves a bookmark, ensuring:
 * 1. Zero MAU consumption for passive scripture readers (85% of traffic).
 * 2. Strict RLS authorization preventing device ID spoofing (auth.uid() = user_id).
 */
async function getOrInitAuthUserId(): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  if (authUserIdPromise) return authUserIdPromise;

  authUserIdPromise = (async () => {
    try {
      const sb = await getSupabase();
      const { data: { session } } = await sb.auth.getSession();
      if (session?.user?.id) {
        return session.user.id;
      }
      // Zero-waste architecture: Do not create anonymous auth rows in Supabase.
      // Guest bookmarks remain 100% persistent in local IndexedDB & LocalStorage.
      return null;
    } catch {
      return null;
    }
  })();

  return authUserIdPromise;
}

/**
 * High-Performance Sacred Database API
 * Uses a zero-cost, two-tier cache architecture:
 * 1. Synchronous lightweight seed for 0ms First Contentful Paint
 * 2. Persistent Client IndexedDB cache for permanent 0ms offline retrieval (zero server bandwidth)
 * 3. Fallback database endpoint with aggressive HTTP immutable caching
 */
export const SacredDatabase = {
  isLoaded(): boolean {
    return isFullyLoaded;
  },

  subscribe(listener: () => void): () => void {
    dbListeners.add(listener);
    return () => {
      dbListeners.delete(listener);
    };
  },

  loadPadas(rawPadas: any[]): void {
    if (!rawPadas || !rawPadas.length) return;
    const normalized = deduplicatePadas(rawPadas.map(normalizeCanonicalPad));
    allPadas = normalized;
    padasById.clear();
    padasBySlug.clear();
    padasByGrantha.clear();
    padasByRaga.clear();

    indexPadas(normalized);
    isFullyLoaded = true;

    dbListeners.forEach((fn) => {
      try {
        fn();
      } catch (err) {
        console.error('SacredDatabase listener notification error:', err);
      }
    });
  },

  appendPadas(rawPadas: any[], options?: { skipDeduplicate?: boolean; silent?: boolean }): void {
    if (!rawPadas || !rawPadas.length) return;
    const normalized = rawPadas.map(normalizeCanonicalPad);
    let insertedNew = false;

    normalized.forEach((pad) => {
      const slugLookup = pad.slug ? padasBySlug.get(pad.slug.toLowerCase()) : undefined;
      const candidate = padasById.get(pad.id) || (!BASE_EPIC_IDS.has(pad.collectionId) ? slugLookup : undefined);
      const isDifferentChapterCollision = Boolean(
        candidate &&
        candidate.chapterId &&
        pad.chapterId &&
        candidate.chapterId !== pad.chapterId &&
        !candidate.isStub &&
        !pad.isStub
      );
      const existing = isDifferentChapterCollision ? undefined : candidate;

      if (!existing) {
        allPadas.push(pad);
        insertedNew = true;
        const scopedKey = isDifferentChapterCollision ? `${pad.id}__${pad.chapterId}` : pad.id;
        padasById.set(scopedKey, pad);
      } else {
        const previousId = existing.id;
        const existingHasFullVerses = Boolean(existing.verses && existing.verses.length > 0 && !existing.isStub);
        const incomingHasFullVerses = Boolean(pad.verses && pad.verses.length > 0 && !pad.isStub);

        if (existingHasFullVerses && !incomingHasFullVerses) {
          const { verses: _ignoredVerses, ...meta } = pad;
          Object.assign(existing, meta);
        } else {
          Object.assign(existing, pad);
        }
        // Keep starter aliases ('hit-chaurasi-01', 'kelimal-01', etc.) and real IDs pointing to the single canonical object
        if (previousId) padasById.set(previousId, existing);
        padasById.set(existing.id, existing);
      }

      const canonicalRef = (!isDifferentChapterCollision ? padasById.get(pad.id) : undefined) || pad;
      if (canonicalRef.slug && !isDifferentChapterCollision) {
        padasBySlug.set(canonicalRef.slug, canonicalRef);
        padasBySlug.set(canonicalRef.slug.toLowerCase(), canonicalRef);
      }

      addToIndexedBuckets(canonicalRef);
    });

    if (insertedNew && !options?.skipDeduplicate && allPadas.length > 1 && allPadas.length <= 600) {
      allPadas = deduplicatePadas(allPadas);
    }

    clearDerivedCaches();

    if (!options?.silent) {
      dbListeners.forEach((fn) => {
        try {
          fn();
        } catch {}
      });
    }
  },

  async initialize(): Promise<void> {
    if (typeof window === 'undefined') return;
    if (isFullyLoaded) return;
    if (initPromise) return initPromise;

    initPromise = (async () => {
      try {
        // Parse intent synchronously before awaiting IDB/manifest so deep /pad/:slug loads immediately in parallel
        let requestedGrantha: string | null = null;
        let requestedPad: string | null = null;
        let requestedAuthor: string | null = null;
        let requestedTab: string | null = null;

        try {
          const urlParams = new URLSearchParams(window.location.search);
          requestedGrantha = safeDecodeDeep(urlParams.get('grantha') || '');
          requestedPad = safeDecodeDeep(urlParams.get('pad') || '');
          requestedAuthor = safeDecodeDeep(urlParams.get('author') || '');
          requestedTab = urlParams.get('tab');

          const pathname = window.location.pathname;
          if (!requestedGrantha && pathname.startsWith('/grantha/')) {
            const segs = pathname.slice('/grantha/'.length).split('/').filter(Boolean);
            if (segs.length > 0) requestedGrantha = safeDecodeDeep(segs[0]);
          }
          if (!requestedPad && pathname.startsWith('/pad/')) {
            const segs = pathname.slice('/pad/'.length).split('/').filter(Boolean);
            if (segs.length > 0) requestedPad = safeDecodeDeep(segs[0]);
          }
          if (!requestedAuthor && pathname.startsWith('/sant/')) {
            const segs = pathname.slice('/sant/'.length).split('/').filter(Boolean);
            if (segs.length > 0) requestedAuthor = safeDecodeDeep(segs[0]);
          }
          if (!requestedTab && pathname === '/padavali') {
            requestedTab = 'padavali';
          } else if (!requestedTab && pathname === '/granthas') {
            requestedTab = 'granthas';
          }
        } catch {}

        const earlyPadPromise = requestedPad
          ? this.fetchPadBySlug(requestedPad).catch(() => undefined)
          : null;

        // Step 1: Instant Local Hydration (0ms local retrieval, 0 bytes network bandwidth)
        del('vrind_canonical_padas_v2').catch(() => {});
        del('vrind_manifest_v2').catch(() => {});
        del('vrind_canonical_padas_v3').catch(() => {});
        del('vrind_manifest_v3').catch(() => {});

        // Purge legacy/corrupted epic & unhashed grantha cache keys from IndexedDB without blocking pad render
        keys()
          .then((allKeys) => {
            for (const k of allKeys) {
              if (typeof k === 'string') {
                if (k.startsWith('vrind_epic_ch_v') && !k.startsWith('vrind_epic_ch_v7_')) {
                  del(k).catch(() => {});
                } else if (k.startsWith('vrind_epic_index_v') && !k.startsWith('vrind_epic_index_v7_')) {
                  del(k).catch(() => {});
                } else if (k.startsWith('vrind_grantha_') && !/_[a-f0-9]{12}$/.test(k)) {
                  del(k).catch(() => {});
                }
              }
            }
          })
          .catch(() => {});

        const cachedManifest = await get<any>('vrind_manifest_v4');
        if (cachedManifest) activeManifest = cachedManifest;

        const cachedPadas = await get<any[]>('vrind_canonical_padas_v4');
        if (cachedPadas && Array.isArray(cachedPadas) && cachedPadas.length > 50) {
          SacredDatabase.loadPadas(cachedPadas);
        }

        // Check if hit-chaurasi was cached in IndexedDB
        const hitMeta = activeManifest?.granthas?.['hit-chaurasi'];
        const hitKey = hitMeta?.hash ? `vrind_grantha_hit-chaurasi_${hitMeta.hash}` : 'vrind_grantha_hit-chaurasi';
        const cachedHit = await get<any[]>(hitKey);
        if (cachedHit && Array.isArray(cachedHit) && cachedHit.length >= 80) {
          SacredDatabase.appendPadas(cachedHit);
        }

        // Step 2: Background Manifest Revalidation & Cache Invalidation Check (~0.8 KB gz)
        // Non-blocking when deep-linking directly into a specific pad so manifest RTT never stalls verse paint
        const revalidateManifest = async () => {
          try {
            const mRes = await fetchWithTimeoutRetry('/data/manifest.json', { timeoutMs: 6500 });
            if (mRes.ok) {
              const freshManifest = await mRes.json();
              if (activeManifest?.granthas && freshManifest?.granthas) {
                for (const [colId, meta] of Object.entries(freshManifest.granthas) as [string, any][]) {
                  const prevMeta = activeManifest.granthas[colId];
                  if (prevMeta && prevMeta.hash && prevMeta.hash !== meta.hash) {
                    const staleKey = `vrind_grantha_${colId}_${prevMeta.hash}`;
                    await del(staleKey).catch(() => {});
                  }
                }
              }
              activeManifest = freshManifest;
              await set('vrind_manifest_v4', freshManifest);
            }
          } catch {}
        };

        if (earlyPadPromise) {
          revalidateManifest();
          await earlyPadPromise;
        } else {
          await revalidateManifest();
        }

        // Step 3: Intent-Driven Initial Preload (Eliminates unsolicited preloading)
        if (requestedPad) {
          await (earlyPadPromise || this.fetchPadBySlug(requestedPad).catch(() => {}));
        } else if (requestedGrantha && requestedGrantha !== 'all') {
          await this.fetchGranthaPadas(requestedGrantha).catch(() => {});
        } else if (requestedAuthor) {
          await this.ensureAuthorPadasLoaded(requestedAuthor).catch(() => {});
        } else if (requestedTab === 'padavali') {
          const hitPadas = padasByGrantha.get('hit-chaurasi');
          if (!hitPadas || hitPadas.length < 80 || !hitPadas[0]?.chapterId) {
            const currentHitMeta = activeManifest?.granthas?.['hit-chaurasi'];
            const targetFile = currentHitMeta?.file || 'hit-chaurasi.json';
            const cacheKey = currentHitMeta?.hash ? `vrind_grantha_hit-chaurasi_${currentHitMeta.hash}` : 'vrind_grantha_hit-chaurasi';

            try {
              const chunkRes = await fetchWithTimeoutRetry(`/data/granthas/${targetFile}`, { timeoutMs: 10000 });
              if (chunkRes.ok) {
                const freshHitPadas = await chunkRes.json();
                SacredDatabase.appendPadas(freshHitPadas, { skipDeduplicate: true });
                loadedGranthas.add('hit-chaurasi');
                set(cacheKey, freshHitPadas).catch(() => {});
              }
            } catch {}
          } else {
            loadedGranthas.add('hit-chaurasi');
          }
        }

        // Step 4: Restore Cloud Bookmarks in Background (non-blocking)
        this.syncCloudBookmarks().catch(() => {});

        // Step 5: Idle Pre-warming of Monumental Epics when user is on Granthas view
        if (typeof window !== 'undefined' && requestedTab === 'granthas') {
          const scheduleIdle = 'requestIdleCallback' in window
            ? (cb: () => void) => (window as any).requestIdleCallback(cb, { timeout: 3000 })
            : (cb: () => void) => setTimeout(cb, 1200);

          scheduleIdle(() => {
            this.primeOpeningEpicChunks().catch(() => {});
          });
        }
      } catch (err) {
        console.warn('SacredDatabase initialization deferred:', err);
      }
    })();

    return initPromise;
  },

  /**
   * Proactive 0ms Tab-Switch Pre-warming for Sanatan Epics.
   * Runs strictly in browser idle time via requestIdleCallback.
   * Pre-loads Valmiki Ramayana (default epic) index and opening Balakanda Sarga 1
   * directly into memory and IndexedDB L2 cache so the first tab switch is instantaneous.
   */
  async primeOpeningEpicChunks(): Promise<void> {
    if (typeof window === 'undefined') return;
    try {
      // 1. Pre-warm Valmiki Ramayana (the default epic tab)
      const vrIndex = await this.getEpicIndex('valmiki-ramayana');
      if (vrIndex && vrIndex.chapters.length > 0) {
        await this.fetchEpicChapter('valmiki-ramayana', vrIndex.chapters[0].id);
      }
      // 2. Pre-warm Shrimad Bhagavatam index
      await this.getEpicIndex('shrimad-bhagavatam').catch(() => {});
      // 3. Pre-warm Bhagavad Gita index
      await this.getEpicIndex('bhagavad-gita').catch(() => {});
    } catch (err) {
      console.warn('[SacredDatabase] Idle epic pre-warming non-critical error:', err);
    }
  },

  getManifest(): any {
    return activeManifest;
  },

  async getManifestAsync(): Promise<any> {
    if (activeManifest) return activeManifest;
    try {
      const cached = await get<any>('vrind_manifest_v4');
      if (cached) {
        activeManifest = cached;
        return cached;
      }
      const res = await fetchWithTimeoutRetry('/data/manifest.json', { timeoutMs: 6500 });
      if (res.ok) {
        activeManifest = await res.json();
        await set('vrind_manifest_v4', activeManifest);
        return activeManifest;
      }
    } catch {}
    return activeManifest;
  },

  /**
   * Explicit User-Initiated Offline Library Download.
   * Downloads all canonical scripture chunks progressively into IndexedDB with zero server overhead.
   */
  async downloadFullLibraryForOffline(onProgress?: (percent: number) => void): Promise<boolean> {
    try {
      const manifest = await this.getManifestAsync();
      const granthaEntries = Object.entries(manifest?.granthas || {}) as [string, any][];
      if (!granthaEntries.length) return false;

      let completed = 0;
      const allChunks: SacredPad[] = [];

      for (const [colId, meta] of granthaEntries) {
        const file = meta.file || `${colId}.json`;
        try {
          const res = await fetchWithTimeoutRetry(`/data/granthas/${file}`, { timeoutMs: 12000 });
          if (res.ok) {
            const chunk = await res.json();
            allChunks.push(...chunk);
            const cacheKey = meta.hash ? `vrind_grantha_${colId}_${meta.hash}` : `vrind_grantha_${colId}`;
            await set(cacheKey, chunk).catch(() => {});
          }
        } catch {}
        completed++;
        onProgress?.(Math.round((completed / granthaEntries.length) * 100));
      }

      if (allChunks.length > 0) {
        this.loadPadas(allChunks);
        await set('vrind_canonical_padas_v4', allChunks).catch(() => {});
        return true;
      }
    } catch (err) {
      console.warn('Failed to download offline library:', err);
    }
    return false;
  },

  isEpicGrantha(granthaId: string): boolean {
    return EPIC_GRANTHA_IDS.has(granthaId);
  },

  mapPadToEpicChapter(padId: string): { grantha: string; chapter: string; verseId: string } | null {
    return mapPadToEpicChapter(padId);
  },

  getAllEpicGranthas(): CanonicalGrantha[] {
    return allGranthas.filter((g) => EPIC_GRANTHA_IDS.has(g.id));
  },

  getAllPadavaliGranthas(): CanonicalGrantha[] {
    return allGranthas.filter((g) => !EPIC_GRANTHA_IDS.has(g.id));
  },

  async getEpicIndex(granthaId: string): Promise<EpicIndexData | null> {
    if (!this.isEpicGrantha(granthaId)) return null;
    if (epicIndices.has(granthaId)) {
      return epicIndices.get(granthaId)!;
    }
    if (inFlightIndexPromises.has(granthaId)) {
      return inFlightIndexPromises.get(granthaId)!;
    }

    const promise = (async () => {
      // Versioned L2 IndexedDB cache key (v6 enforces clean slug schema and fresh index)
      const cacheKey = `vrind_epic_index_v7_${granthaId}`;
      try {
        const cached = await get<EpicIndexData>(cacheKey);
        if (cached && cached.chapters && cached.chapters.length > 0) {
          // Guard against legacy stale cached index with 'kand-' slugs or incomplete sargas
          const isStaleManas = granthaId === 'ramcharitmanas' && cached.chapters.some((c) => c.id.startsWith('kand-'));
          const isStaleValmiki = granthaId === 'valmiki-ramayana' && cached.chapters.length < 400;
          if (!isStaleManas && !isStaleValmiki) {
            epicIndices.set(granthaId, cached);
            return cached;
          }
        }
      } catch {}

      try {
        const res = await fetchWithTimeoutRetry(`/data/epics/${granthaId}/index.json`, { timeoutMs: 8000 });
        if (res.ok) {
          const data: EpicIndexData = await res.json();
          epicIndices.set(granthaId, data);
          set(cacheKey, data).catch(() => {});
          return data;
        }
      } catch (err) {
        console.warn(`Failed to fetch epic index for ${granthaId}:`, err);
      }
      return null;
    })();

    inFlightIndexPromises.set(granthaId, promise);
    try {
      return await promise;
    } finally {
      inFlightIndexPromises.delete(granthaId);
    }
  },

  async fetchEpicChapter(granthaId: string, chapterId: string): Promise<SacredPad[]> {
    const epicIndex = await this.getEpicIndex(granthaId);
    if (!epicIndex || !epicIndex.chapters || epicIndex.chapters.length === 0) return [];

    const normId = normalizeEpicChapterSlug(granthaId, chapterId);
    const decChapterId = decodeURIComponent(chapterId).trim().toLowerCase();
    
    // 1. Normalized match (fastest and most accurate)
    let chapterMeta = epicIndex.chapters.find(
      (c) => c.id === normId || c.id.toLowerCase() === normId.toLowerCase()
    );

    // 2. Exact match by raw id or decoded id
    if (!chapterMeta) {
      chapterMeta = epicIndex.chapters.find(
        (c) => c.id === chapterId || decodeURIComponent(c.id).toLowerCase() === decChapterId
      );
    }

    // 3. Exact match by name or decoded name
    if (!chapterMeta) {
      chapterMeta = epicIndex.chapters.find(
        (c) => c.name === chapterId || decodeURIComponent(c.name).toLowerCase() === decChapterId
      );
    }

    // 4. Substring or scoped chapter match
    if (!chapterMeta && normId) {
      chapterMeta = epicIndex.chapters.find(
        (c) => c.id.includes(normId) || normId.includes(c.id)
      );
    }

    // 4b. Reverse Kand map match (Devanagari name lookup)
    if (!chapterMeta && normId && REVERSE_KAND_MAP[normId]) {
      const devName = REVERSE_KAND_MAP[normId];
      chapterMeta = epicIndex.chapters.find(
        (c) => c.name.includes(devName) || c.id.includes(devName)
      );
    }

    // 5. Scoped chapter number match (only within the same kand if specified)
    if (!chapterMeta) {
      const targetNumMatch = decChapterId.match(/\d+/g);
      if (targetNumMatch) {
        const targetNum = targetNumMatch[targetNumMatch.length - 1];
        chapterMeta = epicIndex.chapters.find((c) => {
          if (normId.includes('-') && !c.id.includes(normId.split('-')[0])) return false;
          const cNums = decodeURIComponent(c.id).toLowerCase().match(/\d+/g);
          return cNums && cNums[cNums.length - 1] === targetNum;
        });
      }
    }

    if (!chapterMeta) {
      chapterMeta = epicIndex.chapters[0];
    }
    if (!chapterMeta) return [];

    const inFlightKey = `${granthaId}:${chapterMeta.id}`;
    if (inFlightEpicPromises.has(inFlightKey)) {
      return inFlightEpicPromises.get(inFlightKey)!;
    }

    const promise = (async () => {
      // 1. Check existing in memory (dense, clean, matching requested chapter)
      const memoryList = (padasByGrantha.get(granthaId) || []).filter(
        (p): p is SacredPad => Boolean(
          p &&
          p.id &&
          (p.chapterId === chapterMeta.id || p.chapterId === normId) &&
          !p.isStub &&
          (p.verses?.[0]?.linesDevanagari?.length || 0) > 0
        )
      );
      if (
        memoryList.length > 0 &&
        memoryList.length >= Math.min(chapterMeta.verseCount, 1) &&
        memoryList.every((p) => p.chapterId === chapterMeta.id || p.chapterId === normId)
      ) {
        memoryList.sort((a, b) => (a.verseNumber || a.index || 0) - (b.verseNumber || b.index || 0));
        return memoryList;
      }

      // 2. Check IndexedDB with versioned key (v8 enforces restored chronological Ramcharitmanas chunks)
      const cacheKey = `vrind_epic_ch_v8_${granthaId}_${chapterMeta.id}`;
      try {
        const cached = await get<SacredPad[]>(cacheKey);
        if (
          cached &&
          Array.isArray(cached) &&
          cached.length > 0 &&
          cached.every((p) => Boolean(p && p.id && (!p.chapterId || p.chapterId === chapterMeta.id || p.chapterId === normId) && p.verses && p.verses.length > 0))
        ) {
          const dense = cached.filter(Boolean);
          dense.sort((a, b) => (a.verseNumber || a.index || 0) - (b.verseNumber || b.index || 0));
          this.appendPadas(dense);
          return dense;
        } else if (cached) {
          del(cacheKey).catch(() => {});
        }
      } catch {}

      // 3. Fetch verified chunk file from CDN
      try {
        const res = await fetchWithTimeoutRetry(`/data/epics/${granthaId}/${chapterMeta.file}`, { timeoutMs: 9000 });
        if (res.ok) {
          const rawChunk: any[] = await res.json();
          const chunkData: SacredPad[] = (Array.isArray(rawChunk) ? rawChunk : [])
            .filter(Boolean)
            .map((p, idx) => ({
              ...p,
              chapterId: chapterMeta.id,
              chapterName: chapterMeta.name,
              verseNumber: p.verseNumber || idx + 1,
            }));
          chunkData.sort((a, b) => (a.verseNumber || 0) - (b.verseNumber || 0));
          this.appendPadas(chunkData);
          set(cacheKey, chunkData).catch(() => {});
          return chunkData;
        }
      } catch (err) {
        console.warn(`Failed to fetch epic chapter ${granthaId}/${chapterMeta.file}:`, err);
      }
      return [];
    })();

    inFlightEpicPromises.set(inFlightKey, promise);
    try {
      return await promise;
    } finally {
      inFlightEpicPromises.delete(inFlightKey);
    }
  },

  /**
   * 4-Tier On-Demand Scripture Collection Loader with Content-Hashed URLs
   * Level 1: Memory (0ms)
   * Level 2: IndexedDB persistent cache with content-hash key (0ms, 0 network)
   * Level 3: Vercel CDN static immutable chunk /data/granthas/:id.:hash.json (Edge cached, 0 Supabase egress)
   * Level 4: Supabase REST API (fallback with selected columns only)
   */
  async fetchGranthaPadas(granthaId: string, prioritySlug?: string): Promise<SacredPad[]> {
    if (!granthaId || granthaId === 'all') return allPadas;

    // Piece-by-piece fast path for epics: load epic index and only first chapter chunk
    if (this.isEpicGrantha(granthaId)) {
      const idx = await this.getEpicIndex(granthaId);
      if (idx && idx.chapters.length > 0) {
        return this.fetchEpicChapter(granthaId, idx.chapters[0].id);
      }
    }
    const existing = padasByGrantha.get(granthaId);
    const granthaMeta = activeManifest?.granthas?.[granthaId];
    const metaCount = granthaMeta?.count || this.getGranthaById(granthaId)?.count || 0;

    const isFullyHydrated =
      loadedGranthas.has(granthaId) &&
      existing &&
      existing.length > 0 &&
      metaCount > 0 &&
      existing.length >= metaCount &&
      !existing[0]?.isStub &&
      (existing[0]?.verses?.length || 0) > 0 &&
      (existing[0]?.verses[0]?.linesDevanagari?.length || 0) > 0;

    if (isFullyHydrated) {
      return existing;
    }

    if (inFlightGranthaPromises.has(granthaId)) {
      return inFlightGranthaPromises.get(granthaId)!;
    }

    const ingestChunkDataFast = (chunkData: any[]): SacredPad[] => {
      if (!Array.isArray(chunkData) || chunkData.length === 0) return [];
      const priorityLower = prioritySlug ? prioritySlug.replace(/\.+$/, '').toLowerCase() : '';
      if (priorityLower && chunkData.length > 150) {
        const matchIdx = chunkData.findIndex(
          (item) =>
            (item.slug && String(item.slug).toLowerCase() === priorityLower) ||
            (item.id && String(item.id).toLowerCase() === priorityLower)
        );
        if (matchIdx >= 0) {
          const prioritySlice: any[] = [];
          if (matchIdx > 0) prioritySlice.push(chunkData[matchIdx - 1]);
          prioritySlice.push(chunkData[matchIdx]);
          if (matchIdx < chunkData.length - 1) prioritySlice.push(chunkData[matchIdx + 1]);
          // Immediate 0ms paint of target pad + immediate prev/next navigation siblings
          this.appendPadas(prioritySlice, { skipDeduplicate: true, silent: true });
        }
      }
      // Single-pass incremental append of full collection, then restore exact canonical grantha sequence
      this.appendPadas(chunkData, { skipDeduplicate: true, silent: true });
      const ordered: SacredPad[] = [];
      const seenOrdered = new Set<string>();
      for (const raw of chunkData) {
        const ref =
          padasById.get(raw.id) ||
          (raw.slug ? padasBySlug.get(String(raw.slug).toLowerCase()) : undefined);
        if (ref && !seenOrdered.has(ref.id)) {
          seenOrdered.add(ref.id);
          ordered.push(ref);
        }
      }
      if (ordered.length > 0) {
        padasByGrantha.set(granthaId, ordered);
        const idsSet = new Set<string>();
        const refsSet = new WeakSet<SacredPad>();
        for (const item of ordered) {
          idsSet.add(item.id);
          refsSet.add(item);
        }
        granthaLoadedPadIds.set(granthaId, idsSet);
        granthaLoadedRefs.set(granthaId, refsSet);
        clearDerivedCaches();
      }
      loadedGranthas.add(granthaId);
      dbListeners.forEach((fn) => {
        try { fn(); } catch {}
      });
      return padasByGrantha.get(granthaId) || chunkData;
    };

    const fetchPromise = (async () => {
      const targetFile = granthaMeta?.file || `${granthaId}.json`;
      const cacheKey = granthaMeta?.hash ? `vrind_grantha_${granthaId}_${granthaMeta.hash}` : `vrind_grantha_${granthaId}`;

      try {
        // Level 2: Check local IndexedDB collection chunk (0 KB network)
        const cached = await get<SacredPad[]>(cacheKey);
        const minExpected = metaCount > 0 ? Math.min(metaCount, 30) : 10;
        if (cached && Array.isArray(cached) && cached.length >= minExpected) {
          return ingestChunkDataFast(cached);
        }

        // Level 3: Fetch static immutable versioned JSON chunk from Cloudflare Edge
        try {
          const cdnRes = await fetchWithTimeoutRetry(`/data/granthas/${targetFile}`, { timeoutMs: 11000 });
          if (cdnRes.ok) {
            const chunkData = await cdnRes.json();
            const result = ingestChunkDataFast(chunkData);
            // Non-blocking IndexedDB cache persistence (defer large multi-MB payloads so paint finishes cleanly first)
            if (Array.isArray(chunkData) && chunkData.length > 500) {
              setTimeout(() => {
                set(cacheKey, chunkData).catch(() => {});
              }, 350);
            } else {
              set(cacheKey, chunkData).catch(() => {});
            }
            return result;
          }
        } catch (cdnErr) {
          console.warn(`CDN fetch for grantha ${granthaId} (${targetFile}) missed, checking Supabase fallback:`, cdnErr);
        }

        // Level 4: Supabase REST API fallback (specific columns only, never select('*'))
        const sb = await getSupabase();
        const { data, error } = await sb
          .from('padas')
          .select('id, collection_id, index, title_devanagari, title_english, author, rag, slug, verses, chapter_id, chapter_name, verse_number')
          .eq('collection_id', granthaId)
          .order('index', { ascending: true });

        if (!error && data && data.length > 0) {
          const mapped = data.map((r: any) => normalizeCanonicalPad({
            id: r.id,
            collectionId: r.collection_id || granthaId,
            index: r.index,
            titleDevanagari: r.title_devanagari,
            titleEnglish: r.title_english,
            author: r.author,
            rag: r.rag,
            slug: r.slug,
            verses: r.verses,
            chapterId: r.chapter_id,
            chapterName: r.chapter_name,
            verseNumber: r.verse_number,
          }));
          this.appendPadas(mapped, { skipDeduplicate: true });
          loadedGranthas.add(granthaId);
          set(cacheKey, mapped).catch(() => {});
          return mapped;
        }
      } catch (err) {
        console.warn(`Error loading grantha ${granthaId}:`, err);
      } finally {
        inFlightGranthaPromises.delete(granthaId);
      }

      return padasByGrantha.get(granthaId) || existing || [];
    })();

    inFlightGranthaPromises.set(granthaId, fetchPromise);
    return fetchPromise;
  },

  /**
   * Single Pada On-Demand Fetcher
   * Level 1: Memory -> Level 2: Edge /api/pad (~1.2 KB) -> Level 3: Slug-inferred Grantha -> Level 4: IDB-cached catalog -> Supabase
   */
  async fetchPadBySlug(rawSlug: string): Promise<SacredPad | undefined> {
    if (!rawSlug) return undefined;
    const cleanKey = rawSlug.replace(/\.+$/, '').toLowerCase();
    const inFlightExisting = inFlightPadSlugPromises.get(cleanKey);
    if (inFlightExisting) return inFlightExisting;

    const promise = (async () => {
    const cleanDecoded = (() => {
      try {
        return decodeURIComponent(rawSlug).trim().toLowerCase();
      } catch {
        return rawSlug.trim().toLowerCase();
      }
    })();
    let slug = rawSlug;
    if (!padasBySlug.has(slug) && !padasById.has(slug) && !padasBySlug.has(cleanDecoded)) {
      const redirected = await resolveLegacySlug(cleanDecoded);
      if (redirected !== cleanDecoded) {
        slug = redirected;
      }
    }

    const existing = this.getPadById(slug);
    const hasFullVerses =
      existing &&
      !existing.isStub &&
      existing.verses &&
      existing.verses.length > 0 &&
      (existing.verses[0]?.linesDevanagari?.length || 0) > 0 &&
      existing.verses[0]?.linesDevanagari?.[0] !== existing.titleDevanagari;

    if (hasFullVerses) {
      return existing;
    }

    // Edge single-pad API fast path (~1.2 KB JSON in Cloudflare production; safely skips HTML dev fallback)
    if (typeof window !== 'undefined') {
      try {
        const apiRes = await fetchWithTimeoutRetry(`/api/pad?slug=${encodeURIComponent(slug)}`, { timeoutMs: 3200, retries: 0 });
        const ctype = apiRes.headers.get('content-type') || '';
        if (apiRes.ok && ctype.includes('application/json')) {
          const data = await apiRes.json();
          if (data?.found && data?.pad) {
            const batch = [data.pad];
            if (data.prev) batch.push({ ...data.prev, isStub: true });
            if (data.next) batch.push({ ...data.next, isStub: true });
            this.appendPadas(batch, { skipDeduplicate: true });
            const resolved = this.getPadById(data.pad.slug || data.pad.id) || this.getPadById(slug);
            if (resolved?.collectionId && !this.isEpicGrantha(resolved.collectionId)) {
              if (resolved.collectionId === 'stotras') {
                await this.fetchGranthaPadas(resolved.collectionId, resolved.slug || resolved.id).catch(() => {});
                const enriched = this.getPadById(resolved.slug || resolved.id) || this.getPadById(slug);
                if (enriched && !enriched.isStub) return enriched;
              } else {
                // Warm siblings in background without blocking initial verse paint
                this.fetchGranthaPadas(resolved.collectionId, resolved.slug || resolved.id).catch(() => {});
              }
            }
            if (resolved) return resolved;
          }
        }
      } catch {}
    }

    // Resolve collectionId via in-memory record, 0ms slug pattern inference, or cached O(1) catalog
    let targetCollectionId = existing?.collectionId || inferGranthaIdFromSlug(slug) || undefined;
    if (targetCollectionId) {
      try {
        await this.fetchGranthaPadas(targetCollectionId, slug);
        const updated = this.getPadById(slug) || this.getPadById(slug.replace(/\.+$/, ''));
        if (updated && !updated.isStub && updated.verses && updated.verses.length > 0 && (updated.verses[0]?.linesDevanagari?.length || 0) > 0) {
          return updated;
        }
      } catch {}
    }

    if (typeof window !== 'undefined') {
      if (catalogByIdMap.size === 0) {
        await this.ensureSearchCatalogLoaded().catch(() => false);
      }
      const stripped = slug.replace(/\.+$/, '');
      const normKey = stripped.toLowerCase();
      const catEntry =
        catalogByIdMap.get(slug) ||
        catalogByIdMap.get(stripped) ||
        catalogByIdMap.get(normKey) ||
        searchCatalogItems.find(
          (it) => it.id === slug || it.id.replace(/\.+$/, '').toLowerCase() === normKey
        );
      if (catEntry?.collectionId && catEntry.collectionId !== targetCollectionId) {
        targetCollectionId = catEntry.collectionId;
        try {
          await this.fetchGranthaPadas(targetCollectionId, slug);
          const updated = this.getPadById(slug) || this.getPadById(stripped);
          if (updated && !updated.isStub && updated.verses && updated.verses.length > 0 && (updated.verses[0]?.linesDevanagari?.length || 0) > 0) {
            return updated;
          }
        } catch {}
      }
    }

    try {
      const sb = await getSupabase();
      const { data, error } = await sb
        .from('padas')
        .select('id, collection_id, index, title_devanagari, title_english, author, rag, slug, verses')
        .eq('slug', slug)
        .maybeSingle();

      if (!error && data) {
        const mapped: SacredPad = normalizeCanonicalPad({
          id: data.id,
          collectionId: data.collection_id,
          index: data.index,
          titleDevanagari: data.title_devanagari,
          titleEnglish: data.title_english,
          author: data.author,
          rag: data.rag,
          slug: data.slug,
          verses: data.verses,
        });
        this.appendPadas([mapped]);
        return mapped;
      }
    } catch (err) {
      console.warn(`Failed to fetch pad by slug ${slug}:`, err);
    }
    return existing;
    })();

    inFlightPadSlugPromises.set(cleanKey, promise);
    try {
      return await promise;
    } finally {
      inFlightPadSlugPromises.delete(cleanKey);
    }
  },

  // Synchronous Read Methods (0ms Cold Render)
  getAllPadas(): SacredPad[] {
    return allPadas;
  },

  getPadById(identifier: string): SacredPad | undefined {
    if (!identifier) return undefined;
    const starterAlias: Record<string, string> = {
      'hit-chaurasi-01': 'joi-joi-pyaro-kare-soi-mohi-bhaave-pada-written-by-shri-hita-harivansh-mahaprabhu',
      'hit-chaurasi-1': 'joi-joi-pyaro-kare-soi-mohi-bhaave-pada-written-by-shri-hita-harivansh-mahaprabhu',
      'radha-kripa-kataksha': 'shri-radha-kripa-kataksha-stotram',
      'kelimal-01': 'jyonhijyonhi-tum-raakhat-ho',
      'kelimal-1': 'jyonhijyonhi-tum-raakhat-ho',
    };
    const strippedId = identifier.replace(/\.+$/, '');
    const aliasTarget = starterAlias[identifier] || starterAlias[strippedId.toLowerCase()];
    if (aliasTarget) {
      const aliased = padasBySlug.get(aliasTarget) || padasById.get(aliasTarget);
      if (aliased) return aliased;
    }

    // 1. Exact ID match (O(1))
    const byId = padasById.get(identifier) || padasById.get(strippedId);
    if (byId) return byId;

    // 2. Exact Slug match (O(1))
    const bySlug = padasBySlug.get(identifier) || padasBySlug.get(strippedId);
    if (bySlug) return bySlug;

    // 3. Normalized / URL-decoded slug match
    try {
      const decoded = decodeURIComponent(identifier).trim().toLowerCase();
      const byDecodedSlug = padasBySlug.get(decoded);
      if (byDecodedSlug) return byDecodedSlug;

      const byDecodedId = padasById.get(decoded);
      if (byDecodedId) return byDecodedId;

      if (legacySlugRedirectsCache) {
        const redirectedSlug =
          legacySlugRedirectsCache[identifier] ||
          legacySlugRedirectsCache[decoded];
        if (redirectedSlug) {
          const byRedirect = padasBySlug.get(redirectedSlug) || padasById.get(redirectedSlug);
          if (byRedirect) return byRedirect;
        }
      }
    } catch {}

    // 4. Case-insensitive / slug match fallback
    const needle = identifier.toLowerCase();
    const foundInAll = allPadas.find(
      (p) =>
        p.id.toLowerCase() === needle ||
        p.slug?.toLowerCase() === needle ||
        (p.titleEnglish && p.titleEnglish.toLowerCase().replace(/[^a-z0-9]+/g, '-').includes(needle))
    );
    if (foundInAll) return foundInAll;

    // 5. Search catalog items O(1) index fallback
    const cleanId = identifier.replace(/\.+$/, '');
    const catItem =
      catalogByIdMap.get(identifier) ||
      catalogByIdMap.get(cleanId) ||
      catalogByIdMap.get(cleanId.toLowerCase()) ||
      searchCatalogItems.find(
        (it) => it.id === identifier || it.id.toLowerCase() === needle
      );
    if (catItem) {
      const stub = normalizeCanonicalPad({
        id: catItem.id,
        slug: catItem.id,
        titleDevanagari: catItem.titleDevanagari,
        collectionId: catItem.collectionId,
        author: catItem.author,
        rag: catItem.rag,
        index: catItem.index,
        isStub: true,
      });
      padasById.set(stub.id, stub);
      if (stub.slug) padasBySlug.set(stub.slug, stub);
      return stub;
    }

    return undefined;
  },

  /**
   * Synchronous fallback sacred pad to guarantee zero undefined crashes during cold load / hydration
   */
  getFallbackPad(): SacredPad {
    return (
      padasById.get('hit-chaurasi-01') ||
      SACRED_PADS[0] || {
        id: 'hit-chaurasi-01',
        slug: 'joi-joi-pyaro-kare-soi-mohi-bhaave-pada-written-by-shri-hita-harivansh-mahaprabhu',
        collectionId: 'hit-chaurasi',
        index: 1,
        titleDevanagari: 'जोई जोई प्यारो करे सोई मोहि भावै',
        titleEnglish: 'Joi Joi Pyaro Kare Soi Mohi Bhaave',
        author: 'श्री हित हरिवंश महाप्रभु',
        rag: 'विभास',
        chapterId: 'hit-chaurasi',
        chapterName: 'श्री हित चौरासी (८४ पद)',
        verses: [
          {
            stanzaNumber: 1,
            linesDevanagari: [
              'जोई जोई प्यारो करे सोई मोहि भावै,',
              'भावै मोहि जोई सोई सोई करे प्यारे।'
            ]
          }
        ]
      }
    );
  },

  getPadSlug(pad: SacredPad): string {
    return pad.slug || pad.id;
  },

  getPadasByGrantha(granthaId: string): SacredPad[] {
    if (granthaId === 'all') return allPadas;
    const list = padasByGrantha.get(granthaId) || [];
    if (BASE_EPIC_IDS.has(granthaId) || list.length <= 1) return list;
    return deduplicatePadas(list);
  },

  async loadCanonicalAsset<T>(assetName: string): Promise<T | null> {
    try {
      const res = await fetchWithTimeoutRetry(`/data/canonical/${assetName}.json`, { timeoutMs: 8500 });
      if (!res.ok) return null;
      return (await res.json()) as T;
    } catch {
      return null;
    }
  },

  async getSevakVani(): Promise<SacredPad[]> {
    return (await this.loadCanonicalAsset<SacredPad[]>('sevak-vani')) || [];
  },

  async getPremKiPeer(): Promise<SacredPad[]> {
    return (await this.loadCanonicalAsset<SacredPad[]>('prem-ki-peer')) || [];
  },

  async getUtsavBadhai(): Promise<SacredPad[]> {
    return (await this.loadCanonicalAsset<SacredPad[]>('utsav-badhai')) || [];
  },

  async getRadhaSudhaNidhi270(): Promise<SacredPad[]> {
    return (await this.loadCanonicalAsset<SacredPad[]>('radha-sudha-nidhi-270')) || [];
  },

  async getAshtayama25Phases(): Promise<any> {
    return await this.loadCanonicalAsset<any>('ashtayama-25-phases');
  },

  async getMaharajJiQnA(): Promise<any> {
    return await this.loadCanonicalAsset<any>('maharajji-qna-763');
  },

  getPadasByRaga(raga: string): SacredPad[] {
    if (raga === 'all') return allPadas;
    return padasByRaga.get(raga) || [];
  },

  getAllGranthas(): CanonicalGrantha[] {
    return allGranthas;
  },

  getGranthaById(id: string): CanonicalGrantha | undefined {
    if (!id) return undefined;
    const clean = id.trim().toLowerCase();
    return allGranthas.find(
      (g) => g.id.toLowerCase() === clean || g.name.toLowerCase() === clean
    );
  },

  getAllSaints(traditionFilter?: string): CanonicalSaint[] {
    if (!traditionFilter || traditionFilter === 'all') return allSaints;
    return allSaints.filter((s) => s.tradition === traditionFilter);
  },

  getSaintBySlugOrName(identifier: string): CanonicalSaint | undefined {
    if (!identifier) return undefined;
    const decoded = safeDecodeDeep(identifier).trim();
    if (!decoded) return undefined;
    const clean = decoded.toLowerCase();
    const direct = allSaints.find(
      (s) =>
        s.slug.toLowerCase() === clean ||
        s.name.toLowerCase() === clean ||
        s.id.toLowerCase() === clean ||
        (s.nameEng && s.nameEng.toLowerCase() === clean)
    );
    if (direct) return direct;

    const stripped = stripSaintHonorifics(decoded);
    const compactInput = compactSaintKey(decoded);
    if (stripped || compactInput) {
      const compactMatch = allSaints.find((s) => {
        const sCompactSlug = compactSaintKey(s.slug);
        const sCompactName = compactSaintKey(s.name);
        const sCompactEng = s.nameEng ? compactSaintKey(s.nameEng) : '';
        return (
          (compactInput && (sCompactSlug === compactInput || sCompactName === compactInput || sCompactEng === compactInput)) ||
          (stripped && (s.slug.toLowerCase() === stripped || s.name.toLowerCase() === stripped || (s.nameEng && s.nameEng.toLowerCase() === stripped)))
        );
      });
      if (compactMatch) return compactMatch;

      if (compactInput.length >= 4) {
        return allSaints.find((s) => {
          const sCompactName = compactSaintKey(s.name);
          const sCompactSlug = compactSaintKey(s.slug);
          return (
            (sCompactName.length >= 4 && (sCompactName.includes(compactInput) || compactInput.includes(sCompactName))) ||
            (sCompactSlug.length >= 4 && (sCompactSlug.includes(compactInput) || compactInput.includes(sCompactSlug)))
          );
        });
      }
    }
    return undefined;
  },

  getTraditions(): { id: string; label: string }[] {
    const counts = new Map<string, number>();
    allSaints.forEach((s) => {
      counts.set(s.tradition, (counts.get(s.tradition) || 0) + 1);
    });
    return [
      { id: 'all', label: `सभी संत (${allSaints.length})` },
      ...Array.from(counts.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([tradition, count]) => ({
          id: tradition,
          label: `${tradition} (${count})`,
        })),
    ];
  },

  getBrajGlossary(): BrajGlossaryTerm[] {
    return brajGlossaryData as BrajGlossaryTerm[];
  },

  getRasikAphorisms(): RasikAphorism[] {
    return rasikAphorismsData as RasikAphorism[];
  },

  getAshtayamaPeriods(): AshtayamaPeriod[] {
    return ashtayamaPeriodsData as AshtayamaPeriod[];
  },

  getSacredTopics(): SacredTopic[] {
    return sacredTopicsData as SacredTopic[];
  },

  getSadhanaBadgeDefs(): {
    milestones: SadhanaBadgeDef[];
    streaks: SadhanaBadgeDef[];
    antarangaBadges: SadhanaBadgeDef[];
  } {
    return sadhanaBadgesData as any;
  },

  getFeedTabs(): FeedTabItem[] {
    return feedTabsData as FeedTabItem[];
  },

  getDisplayBooks(): DisplayBookItem[] {
    const bookColors: Record<string, string> = {
      'valmiki-ramayana': 'text-[#B45309]',
      'shrimad-bhagavatam': 'text-[#1D4ED8]',
      'ramcharitmanas': 'text-[#B91C1C]',
      'bhagavad-gita': 'text-[#D97706]',
      'durga-saptashati': 'text-[#BE123C]',
      'hit-chaurasi': 'text-[#D97706]',
      'kelimal': 'text-[#B45309]',
      'radha-sudha-nidhi': 'text-[#EA580C]',
      'vyas-vani': 'text-[#D97706]',
      'bayalees-leela': 'text-[#E11D48]',
      'sur-sagar': 'text-[#C2410C]',
      'raskhan-padavali': 'text-[#0284C7]',
      'bhakti-shatak': 'text-[#92400E]',
      'braj-binod': 'text-[#EA580C]',
      'stotras': 'text-[#D97706]',
    };

    return allGranthas.map((g) => {
      let countUnit = 'Padas';
      if (['valmiki-ramayana', 'shrimad-bhagavatam', 'bhagavad-gita', 'durga-saptashati'].includes(g.id)) {
        countUnit = 'Shlokas';
      } else if (g.id === 'ramcharitmanas') {
        countUnit = 'Chaupais';
      } else if (g.id === 'braj-dohe') {
        countUnit = 'Dohe';
      } else if (g.id === 'braj-savaiya' || g.id === 'raskhan-padavali') {
        countUnit = 'Savaiyas';
      } else if (g.id === 'braj-kavitta') {
        countUnit = 'Kavitta';
      } else if (g.id === 'braj-rasiya') {
        countUnit = 'Rasiya';
      } else if (g.id === 'bayalees-leela') {
        countUnit = 'Leelas';
      } else if (g.id === 'braj-dham-mahatmya') {
        countUnit = 'Teerth';
      } else if (g.id === 'rasik-charitra-katha') {
        countUnit = 'Charit';
      }

      let tradition = 'रसिक परंपरा';
      if (g.id === 'valmiki-ramayana') tradition = 'सनातन वैदिक धारा';
      else if (g.id === 'shrimad-bhagavatam') tradition = 'परमहंस संहिता';
      else if (g.id === 'ramcharitmanas') tradition = 'रामानंदी / अवधी रस';
      else if (g.id === 'bhagavad-gita') tradition = 'योगेश्वर श्रीकृष्ण';
      else if (g.id === 'durga-saptashati') tradition = 'शाक्त पराशक्ति';
      else if (g.author.includes('हरिवंश')) tradition = 'राधावल्लभ संप्रदाय';
      else if (g.author.includes('हरिदास')) tradition = 'हरिदासी संप्रदाय';
      else if (g.author.includes('सूरदास') || g.id === 'paramanand-sagar') tradition = 'अष्टछाप परंपरा';
      else if (g.id === 'raskhan-padavali') tradition = 'पुष्टि संप्रदाय';
      else if (g.id === 'meera-padavali') tradition = 'अनन्य कृष्ण भक्ति';

      return {
        id: g.id,
        title: g.name,
        devanagari: g.name,
        author: g.author,
        count: g.count,
        countUnit,
        tradition,
        essence: g.description,
        tagColor: bookColors[g.id] || 'text-[#D97706]',
        imageUrl: '',
        category: g.category,
      };
    });
  },

  getDisplayMahagranths(): DisplayBookItem[] {
    return this.getDisplayBooks().filter((b) => b.category === 'mahagranth');
  },

  getDisplayRasikBooks(): DisplayBookItem[] {
    return this.getDisplayBooks().filter((b) => b.category !== 'mahagranth');
  },

  getGranthasByCategory(category?: string): CanonicalGrantha[] {
    if (!category || category === 'all') return allGranthas;
    return allGranthas.filter((g) => g.category === category);
  },

  getDisplayAuthors(): DisplayAuthorItem[] {
    const authorColors = [
      'text-[#D97706]',
      'text-[#B45309]',
      'text-[#C2410C]',
      'text-[#E11D48]',
      'text-[#0284C7]',
      'text-[#EA580C]',
    ];
    // Return top canonical rasik saints with highest compositions
    const featuredSaints = allSaints
      .filter((s) => s.articleCount >= 10)
      .sort((a, b) => b.articleCount - a.articleCount)
      .slice(0, 8);

    const portraitsMap = (saintPortraitsMapData as Record<string, string>) || {};
    return featuredSaints.map((s, idx) => {
      const slugKey = (s.slug || '').toLowerCase();
      const imageUrl =
        portraitsMap[slugKey] ||
        portraitsMap[slugKey.replace(/-ji$/, '')] ||
        portraitsMap[slugKey.replace(/^hit-/, '')] ||
        '';
      return {
        id: s.slug,
        name: s.nameEng || s.name,
        devanagari: s.name,
        tradition: s.tradition,
        totalCompositions: s.articleCount,
        significance: s.biography,
        tagColor: authorColors[idx % authorColors.length],
        imageUrl,
      };
    });
  },

  isGranthaFullyHydrated(granthaId: string): boolean {
    if (!granthaId || granthaId === 'all') return false;
    if (this.isEpicGrantha(granthaId)) return loadedGranthas.has(granthaId);
    const existing = padasByGrantha.get(granthaId);
    const metaCount = activeManifest?.granthas?.[granthaId]?.count || this.getGranthaById(granthaId)?.count || 0;
    return Boolean(
      loadedGranthas.has(granthaId) &&
      existing &&
      existing.length > 0 &&
      (metaCount === 0 || existing.length >= metaCount) &&
      !existing[0]?.isStub &&
      (existing[0]?.verses?.length || 0) > 0
    );
  },

  async ensureCategoryPadasLoaded(category: string): Promise<SacredPad[]> {
    if (!category || category === 'all' || category === 'authors') {
      return allPadas;
    }
    const targetGranthas = allGranthas.filter(
      (g) => g.category === category && !this.isEpicGrantha(g.id)
    );
    const missing = targetGranthas.filter((g) => !this.isGranthaFullyHydrated(g.id));
    if (missing.length > 0) {
      await Promise.all(
        missing.map((g) => this.fetchGranthaPadas(g.id).catch(() => []))
      );
      categoryCache.delete(category);
    }
    return this.getPadasByCategory(category);
  },

  getAvailableRagas(granthaId?: string, authorName?: string | null, category?: string): string[] {
    const ragaCounts = new Map<string, number>();
    let padasToScan: SacredPad[];
    if (authorName) {
      padasToScan = this.getPadasByAuthor(authorName);
    } else if (granthaId && granthaId !== 'all') {
      padasToScan = this.getPadasByGrantha(granthaId);
    } else if (category && category !== 'all' && category !== 'authors') {
      padasToScan = this.getPadasByCategory(category);
    } else {
      padasToScan = allPadas;
    }

    padasToScan.forEach((p) => {
      if (p.rag && p.rag.trim()) {
        const r = p.rag.trim();
        ragaCounts.set(r, (ragaCounts.get(r) || 0) + 1);
      }
    });

    // Return ragas sorted by highest frequency (most padas first)
    return Array.from(ragaCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([r]) => r);
  },

  /**
   * Universal Scripture Hierarchy & Relational Multi-Tier Schema Loader
   * Hydrates authors, granthas, and canonical chapters asynchronously
   * with 0ms IndexedDB retrieval and offline fallback.
   */
  async getScriptureHierarchy(): Promise<ScriptureHierarchyData | null> {
    if (cachedHierarchy) return cachedHierarchy;
    if (hierarchyPromise) return hierarchyPromise;

    hierarchyPromise = (async () => {
      try {
        const idb = await get<ScriptureHierarchyData>('vrind_scripture_hierarchy_v2');
        if (idb && idb.granthas) {
          cachedHierarchy = idb;
        }
        const res = await fetchWithTimeoutRetry('/data/scripture-hierarchy.json', { timeoutMs: 8000 });
        if (res.ok) {
          const fresh = await res.json();
          cachedHierarchy = fresh;
          await set('vrind_scripture_hierarchy_v2', fresh);
          return fresh;
        }
      } catch (err) {
        console.warn('Failed to load scripture hierarchy:', err);
      } finally {
        if (!cachedHierarchy) hierarchyPromise = null;
      }
      return cachedHierarchy;
    })();

    return hierarchyPromise;
  },

  /**
   * Returns canonical chapters for a given grantha (e.g. 18 Gita Adhyayas, 7 Manas Kandas)
   */
  getGranthaChapters(granthaId: string): ChapterInfo[] {
    let chapters: ChapterInfo[] = [];
    if (cachedHierarchy?.granthas?.[granthaId]?.chapters) {
      chapters = cachedHierarchy.granthas[granthaId].chapters;
    } else {
      // Dynamic fallback from indexed padas
      const padas = padasByGrantha.get(granthaId) || [];
      const chapterMap = new Map<string, { id: string; name: string; count: number; firstPadId?: string; firstPadSlug?: string }>();
      padas.forEach((p) => {
        const cName = p.chapterName || 'सामान्य पद';
        const cId = p.chapterId || (p.chapterName ? cName : 'general');
        if (!chapterMap.has(cId)) {
          chapterMap.set(cId, { id: cId, name: cName, count: 0, firstPadId: p.id, firstPadSlug: p.slug });
        }
        chapterMap.get(cId)!.count++;
      });
      chapters = Array.from(chapterMap.values()).map((c) => ({
        id: c.id,
        name: c.name,
        verseCount: c.count,
        firstPadId: c.firstPadId,
        firstPadSlug: c.firstPadSlug,
      }));
    }

    // Defensive check: If all or almost all chapters have only 1 verse and there is a "सामान्य पद" with the rest,
    // these are scraper metadata fragments, not genuine scripture chapters.
    if (chapters.length > 1) {
      const singlePadChapters = chapters.filter(c => c.verseCount <= 1);
      const generalChapter = chapters.find(c => c.name.includes('सामान्य पद') || c.id === 'general');
      if (generalChapter && singlePadChapters.length >= chapters.length - 2) {
        return [];
      }
    }
    return chapters;
  },

  /**
   * Returns all canonical authors indexed by composition count
   */
  getAllHierarchyAuthors(): AuthorHierarchyInfo[] {
    if (cachedHierarchy?.authors) {
      return Object.values(cachedHierarchy.authors)
        .filter((a) => (typeof a.rasVerseCount === 'number' ? a.rasVerseCount > 0 : a.verseCount > 0))
        .map((a) => ({
          ...a,
          verseCount: typeof a.rasVerseCount === 'number' ? a.rasVerseCount : a.verseCount,
        }))
        .sort((a, b) => b.verseCount - a.verseCount);
    }
    return allSaints.map((s) => ({
      name: s.name,
      verseCount: s.articleCount || 10,
      granthas: [],
    })).sort((a, b) => b.verseCount - a.verseCount);
  },

  /**
   * Returns all padas belonging to a scripture category (सनातन महाग्रंथ, रसिक वाणी, काव्य व छंद, धाम व लीला)
   */
  getPadasByCategory(category: string): SacredPad[] {
    if (!category || category === 'all') return allPadas;
    if (categoryCache.has(category)) {
      return categoryCache.get(category)!;
    }
    const catGranthaIds = new Set(
      allGranthas.filter((g) => g.category === category).map((g) => g.id)
    );
    const result = deduplicatePadas(allPadas.filter((p) => catGranthaIds.has(p.collectionId)));
    categoryCache.set(category, result);
    return result;
  },

  /**
   * Returns all padas composed by a specific author with robust normalization
   */
  getPadasByAuthor(authorName: string): SacredPad[] {
    if (!authorName) return [];
    const decoded = safeDecodeDeep(authorName).trim();
    if (!decoded) return [];
    const rawClean = decoded.toLowerCase();
    if (authorCache.has(rawClean)) {
      const cached = authorCache.get(rawClean)!;
      if (cached.length > 0) return cached;
    }

    const saint = this.getSaintBySlugOrName(decoded);
    const coreName = stripSaintHonorifics(decoded);
    const compactCore = compactSaintKey(decoded);
    const saintCore = saint ? stripSaintHonorifics(saint.name) : coreName;
    const saintCompact = saint ? compactSaintKey(saint.name) : compactCore;

    const result = deduplicatePadas(allPadas.filter((p) => {
      const pAuthor = (p.author || '').toLowerCase();
      if (!pAuthor) return false;
      if (pAuthor.includes(rawClean)) return true;
      if (saintCore && pAuthor.includes(saintCore)) return true;
      if (coreName && pAuthor.includes(coreName)) return true;
      const pCore = stripSaintHonorifics(p.author || '');
      const pCompact = compactSaintKey(p.author || '');
      if (pCore && (pCore === coreName || pCore === saintCore)) return true;
      if (pCompact && (pCompact === compactCore || pCompact === saintCompact)) return true;
      if (compactCore.length >= 4 && pCompact.length >= 4 && (pCompact.includes(compactCore) || compactCore.includes(pCompact))) return true;
      if (saintCompact.length >= 4 && pCompact.length >= 4 && (pCompact.includes(saintCompact) || saintCompact.includes(pCompact))) return true;
      return false;
    }));

    if (result.length > 0) {
      authorCache.set(rawClean, result);
      if (saintCompact) authorCache.set(saintCompact, result);
    }
    return result;
  },

  /**
   * Proactively ensures the grantha chunk containing this author's padas is hydrated
   */
  async ensureAuthorPadasLoaded(authorName: string): Promise<SacredPad[]> {
    if (!authorName) return [];
    const decoded = safeDecodeDeep(authorName).trim();
    if (!decoded) return [];
    const rawClean = decoded.toLowerCase();
    const saint = this.getSaintBySlugOrName(decoded);
    const coreName = stripSaintHonorifics(decoded);
    const compactCore = compactSaintKey(decoded);
    const saintCompact = saint ? compactSaintKey(saint.name) : compactCore;

    // Check if we already have sufficient padas in memory
    const existing = this.getPadasByAuthor(decoded);
    if (existing && existing.length >= 10) {
      return existing;
    }

    const chunksToLoad = new Set<string>();

    // 1. Relational lookup across ALL matching author spellings in hierarchy
    const hierarchy = cachedHierarchy || (await this.getScriptureHierarchy());
    if (hierarchy?.authors) {
      for (const [k, info] of Object.entries(hierarchy.authors)) {
        const kClean = k.trim().toLowerCase();
        const kCore = stripSaintHonorifics(k);
        const kCompact = compactSaintKey(k);
        const matches =
          kClean === rawClean ||
          (coreName && (kCore === coreName || (kCore.length >= 4 && coreName.length >= 4 && (kCore.includes(coreName) || coreName.includes(kCore))))) ||
          (compactCore && (kCompact === compactCore || (kCompact.length >= 4 && compactCore.length >= 4 && (kCompact.includes(compactCore) || compactCore.includes(kCompact))))) ||
          (saintCompact && (kCompact === saintCompact || (kCompact.length >= 4 && saintCompact.length >= 4 && (kCompact.includes(saintCompact) || saintCompact.includes(kCompact)))));

        if (matches && info?.granthas && info.granthas.length > 0) {
          info.granthas.forEach((g) => chunksToLoad.add(g));
        }
      }
    }

    // 2. Specific heuristic fallbacks if not matched in hierarchy
    if (chunksToLoad.size === 0) {
      if (compactCore.includes('रसखान')) chunksToLoad.add('raskhan-padavali');
      else if (compactCore.includes('नागरीदास')) chunksToLoad.add('nagaridas-vani');
      else if (compactCore.includes('सूरदास')) chunksToLoad.add('sur-sagar');
      else if (compactCore.includes('मीरा')) chunksToLoad.add('meera-padavali');
      else if (compactCore.includes('व्यास')) chunksToLoad.add('vyas-vani');
      else if (compactCore.includes('हरिवंश') || compactCore.includes('हित')) chunksToLoad.add('hit-chaurasi');
      else if (compactCore.includes('हरिदास')) chunksToLoad.add('kelimal');
      else if (compactCore.includes('बिहारिन')) chunksToLoad.add('biharin-dev-vani');
      else if (compactCore.includes('नारायणस्वामी')) chunksToLoad.add('narayan-swami-vani');
      else if (compactCore.includes('ललितकिशोरी')) chunksToLoad.add('lalit-kishori-vani');
      else if (compactCore.includes('ध्रुवदास')) chunksToLoad.add('bayalees-leela');
      else if (compactCore.includes('परमानन्द')) chunksToLoad.add('paramanand-sagar');
      else if (compactCore.includes('चन्द्रसखी')) chunksToLoad.add('chandrasakhi-padavali');
      else if (compactCore.includes('चतुर्भुज')) {
        chunksToLoad.add('rasik-vani-sangrah');
        chunksToLoad.add('braj-dham-mahatmya');
      }
      else if (compactCore.includes('वाल्मीकि')) chunksToLoad.add('valmiki-ramayana');
      else if (compactCore.includes('वेदव्यास')) chunksToLoad.add('shrimad-bhagavatam');
      else if (compactCore.includes('तुलसीदास')) chunksToLoad.add('ramcharitmanas');
      else if (compactCore.includes('रसिकपरंपरा')) chunksToLoad.add('stotras');
      else {
        // General rasik saints (Kishori Ali, Vitthal Vipul, Giridhar Lal, Bhori Sakhi, etc.)
        chunksToLoad.add('rasik-vani-sangrah');
      }
    }

    const chunkList = Array.from(chunksToLoad);
    for (let i = 0; i < chunkList.length; i += 4) {
      const batch = chunkList.slice(i, i + 4);
      await Promise.all(
        batch.map((chunkId) =>
          this.fetchGranthaPadas(chunkId).catch((err) => {
            console.warn('Failed to pre-hydrate chunk for author:', chunkId, err);
            return [];
          })
        )
      );
    }

    // Invalidate authorCache so fresh hydrated padas are immediately indexed
    authorCache.delete(rawClean);
    if (coreName) authorCache.delete(coreName);
    if (compactCore) authorCache.delete(compactCore);
    if (saintCompact) authorCache.delete(saintCompact);

    return this.getPadasByAuthor(decoded);
  },

  /**
   * Returns all padas belonging to a specific chapter within a grantha
   */
  getPadasByChapter(granthaId: string, chapterId: string): SacredPad[] {
    const list = padasByGrantha.get(granthaId) || [];
    if (!chapterId || chapterId === 'all') return list;
    const cacheKey = `${granthaId}:${chapterId}`;
    if (chapterCache.has(cacheKey)) {
      return chapterCache.get(cacheKey)!;
    }

    const cleanTarget = chapterId.replace(/^(ch|leela|adhyay|sarga)-/, '').trim().toLowerCase();
    const targetLower = chapterId.trim().toLowerCase();
    const result = list.filter((p) => {
      if (p.chapterId === chapterId) return true;
      if (p.chapterName === chapterId) return true;
      const pClean = (p.chapterId || '').replace(/^(ch|leela|adhyay|sarga)-/, '').trim().toLowerCase();
      if (pClean && pClean === cleanTarget) return true;
      const nameClean = (p.chapterName || '').trim().toLowerCase();
      if (nameClean && (nameClean === cleanTarget || nameClean === targetLower)) return true;
      return false;
    });

    if (result.length > 0) {
      chapterCache.set(cacheKey, result);
      return result;
    }
    // Defensive fallback: if chapter filter yielded 0, return the scripture's full verse collection so the sacred reading canvas NEVER blanks out
    return list;
  },

  /**
   * Intent-Based Recommendation Engine:
   * Returns up to `limit` contextually related padas (consecutive next verse, same saint, same raga)
   * with zero network roundtrips using in-memory indices.
   */
  getRelatedPadas(targetPad: SacredPad, limit = 3): { pad: SacredPad; reason: string; badge: string }[] {
    if (!targetPad) return [];
    const related: { pad: SacredPad; reason: string; badge: string }[] = [];
    const seenIds = new Set<string>([targetPad.id]);

    // 1. Next sequential verse in the same chapter or grantha
    const granthaPadas = padasByGrantha.get(targetPad.collectionId) || [];
    const currentIdx = granthaPadas.findIndex(p => p.id === targetPad.id || p.slug === targetPad.slug);
    if (currentIdx >= 0 && currentIdx + 1 < granthaPadas.length) {
      const nextPad = granthaPadas[currentIdx + 1];
      if (nextPad && !seenIds.has(nextPad.id)) {
        seenIds.add(nextPad.id);
        related.push({
          pad: nextPad,
          reason: targetPad.chapterName ? `${targetPad.chapterName} की अगली कड़ी` : 'अगला पावन पद',
          badge: 'अगला पद',
        });
      }
    }

    // 2. Another verse by the same Rasik Saint (if author known and not generic)
    if (targetPad.author && !targetPad.author.includes('परंपरा') && targetPad.author !== 'विविध रसिक संत') {
      const authorPadas = this.getPadasByAuthor(targetPad.author);
      const saintCandidate = authorPadas.find(p => !seenIds.has(p.id) && (p.verses?.[0]?.linesDevanagari?.length || 0) > 0);
      if (saintCandidate) {
        seenIds.add(saintCandidate.id);
        related.push({
          pad: saintCandidate,
          reason: `${targetPad.author} की अन्य दिव्य रचना`,
          badge: 'संत वाणी',
        });
      }
    }

    // 3. A verse sharing the same Hindustani Classical Raga (if not 'विविध' or generic)
    if (targetPad.rag && targetPad.rag !== 'विविध' && targetPad.rag !== 'सामान्य') {
      const ragaPadas = this.getPadasByRaga(targetPad.rag);
      const ragaCandidate = ragaPadas.find(p => !seenIds.has(p.id) && (p.verses?.[0]?.linesDevanagari?.length || 0) > 0);
      if (ragaCandidate) {
        seenIds.add(ragaCandidate.id);
        related.push({
          pad: ragaCandidate,
          reason: `राग ${targetPad.rag} में निबद्ध पद`,
          badge: `राग ${targetPad.rag}`,
        });
      }
    }

    // 4. If still under limit, previous verse
    if (related.length < limit && currentIdx > 0) {
      const prevPad = granthaPadas[currentIdx - 1];
      if (prevPad && !seenIds.has(prevPad.id)) {
        seenIds.add(prevPad.id);
        related.push({
          pad: prevPad,
          reason: 'पूर्ववर्ती पद',
          badge: 'पूर्व पद',
        });
      }
    }

    return related.slice(0, limit);
  },

  /**
   * Fast, Ranked Multi-Token & Cross-Script Search (< 5ms over all loaded padas and 43,000+ catalog items)
   */
  search(query: string, limit = 25): SacredPad[] {
    const q = normalizeSearchText(query);
    if (!q) return allPadas.slice(0, limit);

    const tokens = q.split(/\s+/).filter(Boolean);
    const hasLatin = /[a-z]/.test(q);
    const qPhon = hasLatin ? toPhoneticLatin(q) : '';
    const qPhonTokens = qPhon ? qPhon.split(/\s+/).filter(Boolean) : [];
    const candidateCap = Math.max(limit * 6, 120);
    const scored: Array<{ pad: SacredPad; rank: number; isHydrated: boolean }> = [];
    const seenIds = new Set<string>();

    const evaluatePad = (pad: SacredPad, isCatalogStub: boolean) => {
      const firstLines = isCatalogStub
        ? ''
        : (pad.verses || []).slice(0, 3).flatMap((v) => v.linesDevanagari || []).join(' ');
      const { boost } = scoreCandidateTextMatch(
        query,
        pad.titleDevanagari,
        `${pad.author} ${pad.rag || ''}`,
        firstLines,
        false,
        true
      );
      // Hydrated full verses receive mild tie-breaker priority over thin catalog stubs
      const rank = boost + (isCatalogStub ? 0 : 12) + (pad.rag ? 2 : 0);
      scored.push({ pad, rank, isHydrated: !isCatalogStub });
      seenIds.add(pad.id);
    };

    // 1. Search fully loaded padas (exact, partial prefix, IAST, and Hinglish phonetic variants)
    for (const pad of allPadas) {
      const allLines = (pad.verses || []).flatMap((v) => v.linesDevanagari || []).join(' ');
      const targetText = normalizeSearchText(
        `${pad.titleDevanagari} ${pad.titleEnglish || ''} ${pad.author} ${pad.rag || ''} ${allLines}`
      );

      const exactTokenHit = tokens.every((tok) => targetText.includes(tok));
      const matched =
        exactTokenHit ||
        matchesBilingualSearch(query, pad.titleDevanagari, pad.titleEnglish, pad.author, pad.rag, allLines);

      if (matched) {
        evaluatePad(pad, Boolean(pad.isStub));
        if (scored.length >= candidateCap * 2) break;
      }
    }

    // 2. Search full 53,000+ catalog index items cleanly across Rasik Padas, Stotras, Gita, Manas & Epics
    if (searchCatalogItems.length > 0) {
      let catalogHits = 0;
      for (let i = 0; i < searchCatalogItems.length; i++) {
        const item = searchCatalogItems[i];
        if (seenIds.has(item.id)) continue;

        const targetText =
          item.normHaystack ||
          (item.normHaystack = normalizeSearchText(`${item.titleDevanagari} ${item.author} ${item.rag || ''}`));
        const slugLower = item.id.toLowerCase();

        let matched = tokens.every((tok) => targetText.includes(tok) || (hasLatin && slugLower.includes(tok)));
        if (!matched && hasLatin && qPhon.length >= 2) {
          if (item.isBulkEpic) {
            // Avoid synchronous 35k phonetic conversion on UI thread; Edge/client shards handle full bulk Sanskrit phonetics.
            matched = qPhonTokens.length > 0 && qPhonTokens.every((tok: string) => {
              const altB = tok.replace(/v/g, 'b');
              const altV = tok.replace(/b/g, 'v');
              return slugLower.includes(tok) || slugLower.includes(altB) || slugLower.includes(altV);
            });
          } else {
            const phonText =
              item.phonHaystack ||
              (item.phonHaystack = toPhoneticLatin(targetText));
            const joinedPhon = qPhonTokens.length >= 2 ? qPhonTokens.join('') : '';
            if (phonText.includes(qPhon) || (joinedPhon && (phonText.includes(joinedPhon) || slugLower.replace(/-/g, '').includes(joinedPhon)))) {
              matched = true;
            } else if (
              qPhonTokens.length > 0 &&
              qPhonTokens.every((tok: string) => {
                const altB = tok.replace(/v/g, 'b');
                const altV = tok.replace(/b/g, 'v');
                return (
                  phonText.includes(tok) ||
                  phonText.includes(altB) ||
                  phonText.includes(altV) ||
                  slugLower.includes(tok) ||
                  slugLower.includes(altB) ||
                  slugLower.includes(altV)
                );
              })
            ) {
              matched = true;
            }
          }
        }

        if (matched) {
          const stubPad = normalizeCanonicalPad({
            id: item.id,
            slug: item.id,
            titleDevanagari: item.titleDevanagari,
            collectionId: item.collectionId,
            author: item.author,
            rag: item.rag,
            index: item.index,
            isStub: true,
          });
          evaluatePad(stubPad, true);
          catalogHits++;
          // Never abort while still scanning primary Rasik Padas/Gita/Manas/Durga; cap only deep bulk Epic scan after ample hits.
          if (item.isBulkEpic && catalogHits >= candidateCap) break;
        }
      }
    }

    // Rank strictly by relevance (Exact title -> Title prefix -> Bilingual title -> Body)
    scored.sort((a, b) => {
      if (b.rank !== a.rank) return b.rank - a.rank;
      if (a.isHydrated !== b.isHydrated) return a.isHydrated ? -1 : 1;
      return 0;
    });

    const dedupedBest: SacredPad[] = [];
    const seenTitleKeys = new Set<string>();
    for (const entry of scored) {
      const { title } = extractPurePadaTitle(entry.pad.titleDevanagari);
      const tKey = normalizeSearchText(title).replace(/\s+/g, '');
      if (tKey && seenTitleKeys.has(tKey)) continue;
      if (tKey) seenTitleKeys.add(tKey);
      dedupedBest.push(entry.pad);
      if (dedupedBest.length >= limit) break;
    }

    return dedupedBest;
  },

  /**
   * Load search catalog items for lightweight instant Spotlight & Raga/Theme lookups across 43,000+ scriptures
   */
  loadSearchCatalog(data: any): void {
    if (!data) return;
    const bulkCollections = new Set(['valmiki-ramayana', 'shrimad-bhagavatam']);
    let rawItems: CatalogIndexItem[] = [];
    if (data.items && Array.isArray(data.items)) {
      const cols = data.cols || [];
      const authors = data.authors || [];
      rawItems = data.items.map((row: any[], idx: number) => {
        const collectionId = cols[row[2]] || '';
        const titleDevanagari = row[1];
        const author = authors[row[3]] || '';
        const rag = row[4] || '';
        return {
          id: row[0],
          titleDevanagari,
          collectionId,
          author,
          rag,
          index: idx + 1,
          normHaystack: normalizeSearchText(`${titleDevanagari} ${author} ${rag}`),
          isBulkEpic: bulkCollections.has(collectionId),
        };
      });
    } else if (Array.isArray(data)) {
      rawItems = data.map((item: any, idx: number) => {
        const collectionId = item.collectionId || '';
        const titleDevanagari = item.titleDevanagari;
        const author = item.author || '';
        const rag = item.rag || '';
        return {
          id: item.id,
          titleDevanagari,
          collectionId,
          author,
          rag,
          index: item.index || idx + 1,
          normHaystack: normalizeSearchText(`${titleDevanagari} ${author} ${rag}`),
          isBulkEpic: bulkCollections.has(collectionId),
        };
      });
    }
    // Scan curated Rasik Padas, Stotras, Gita, Manas & Durga BEFORE 35,600+ bulk Ramayana/Bhagavatam shlokas
    const primary: CatalogIndexItem[] = [];
    const bulk: CatalogIndexItem[] = [];
    for (const item of rawItems) {
      if (item.isBulkEpic) bulk.push(item);
      else primary.push(item);
    }
    searchCatalogItems = primary.concat(bulk);
    catalogByIdMap.clear();
    for (const item of searchCatalogItems) {
      if (!item.id) continue;
      catalogByIdMap.set(item.id, item);
      const lower = item.id.replace(/\.+$/, '').toLowerCase();
      if (!catalogByIdMap.has(lower)) catalogByIdMap.set(lower, item);
    }
  },

  /**
   * Hydrate lightweight catalog.json (IndexedDB -> CDN fallback) on-demand for Raga, Theme & Pad lookups
   */
  async ensureSearchCatalogLoaded(): Promise<boolean> {
    if (searchCatalogItems.length > 0) return true;
    if (typeof window === 'undefined') return false;
    if (inFlightCatalogPromise) return inFlightCatalogPromise;

    inFlightCatalogPromise = (async () => {
      try {
        const cached = await get<any>('vrind_search_catalog_v1');
        if (cached && ((cached.items && cached.items.length > 0) || (Array.isArray(cached) && cached.length > 0))) {
          this.loadSearchCatalog(cached);
          dbListeners.forEach((l) => l());
          return true;
        }
      } catch {}
      try {
        const manifest = await this.getManifestAsync();
        const catalogFile = manifest?.catalog?.file || 'catalog.json';
        const res = await fetchWithTimeoutRetry(`/data/${catalogFile}`, { timeoutMs: 12000 });
        if (res.ok) {
          const catData = await res.json();
          this.loadSearchCatalog(catData);
          set('vrind_search_catalog_v1', catData).catch(() => {});
          dbListeners.forEach((l) => l());
          return searchCatalogItems.length > 0;
        }
      } catch {}
      return false;
    })();

    try {
      return await inFlightCatalogPromise;
    } finally {
      inFlightCatalogPromise = null;
    }
  },

  /**
   * Hybrid Remote Search Fallback via Supabase Backup Server Database
   * Seamlessly queries remote PostgreSQL database whenever a devotee searches,
   * dynamically hydrating missing results into the client cache.
   */
  async searchRemote(query: string, limit = 25): Promise<SacredPad[]> {
    const q = query.trim();
    if (!q || q.length < 2) return [];

    try {
      const sb = await getSupabase();
      const { data, error } = await sb
        .from('padas')
        .select('id, collection_id, index, title_devanagari, title_english, author, rag, slug, verses')
        .or(`title_devanagari.ilike.%${q}%,author.ilike.%${q}%,slug.ilike.%${q}%`)
        .limit(limit);

      if (!error && data && data.length > 0) {
        const mapped: SacredPad[] = data.map((r: any) => normalizeCanonicalPad({
          id: r.id,
          collectionId: r.collection_id || 'rasik-vani-sangrah',
          index: r.index,
          titleDevanagari: r.title_devanagari,
          titleEnglish: r.title_english || '',
          author: r.author,
          rag: r.rag || '',
          slug: r.slug,
          verses: r.verses,
        }));
        this.appendPadas(mapped);
        return mapped;
      }
    } catch (err) {
      console.warn('Supabase backup server search deferred:', err);
    }
    return [];
  },

  // Asynchronous Persistent Operations via Unified Library Store + Supabase Cloud Sync
  async getBookmarkedPadIds(): Promise<string[]> {
    try {
      const records = await getBookmarksAsync();
      return Array.from(new Set(records.map((r) => r.id).filter(Boolean)));
    } catch {
      return [];
    }
  },

  async toggleBookmarkPad(
    padId: string,
    context?: {
      kind?: 'pad' | 'epic';
      surface?: 'padavali' | 'dedicated' | 'epic';
      granthaId?: string;
      chapterId?: string;
      stanzaIndex?: number;
      scrollY?: number;
      readingMode?: 'continuous' | 'single';
    }
  ): Promise<boolean> {
    const resolvedPad = this.getPadById(padId) || normalizeCanonicalPad({
      id: padId,
      slug: padId,
      titleDevanagari: padId,
      collectionId: context?.granthaId || 'rasik-vani-sangrah',
    });
    const canonicalId = resolveCanonicalEntityId(resolvedPad.id || padId);
    const result = await upsertBookmarkFromPad(resolvedPad, context);
    const nextIsBookmarked = result.isBookmarked;

    // Asynchronously sync bookmark state to Supabase database with authenticated user ownership
    try {
      getOrInitAuthUserId().then(async (userId) => {
        if (!userId) return;
        const sb = await getSupabase();
        const aliases = expandBookmarkAliases(canonicalId);
        if (!nextIsBookmarked) {
          for (const idCandidate of aliases) {
            await sb.from('user_bookmarks').delete().match({ user_id: userId, pad_id: idCandidate });
          }
        } else {
          await sb.from('user_bookmarks').upsert(
            { user_id: userId, pad_id: canonicalId },
            { onConflict: 'user_id,pad_id' }
          );
        }
      }).catch(() => {});
    } catch {}

    return nextIsBookmarked;
  },

  async syncCloudBookmarks(): Promise<void> {
    if (typeof window === 'undefined') return;
    try {
      let hasSessionToken = false;
      try {
        for (let i = 0; i < window.localStorage.length; i++) {
          const k = window.localStorage.key(i);
          if (k && k.startsWith('sb-') && k.endsWith('-auth-token')) {
            hasSessionToken = true;
            break;
          }
        }
      } catch {}
      if (!hasSessionToken) return;

      const sb = await getSupabase();
      const { data: { session } } = await sb.auth.getSession();
      if (!session?.user?.id) return;
      const { data } = await sb.from('user_bookmarks').select('pad_id').eq('user_id', session.user.id);
      if (data && Array.isArray(data)) {
        const local = await getBookmarksAsync();
        const toAdd: SacredBookmarkRecord[] = [];
        for (const row of data) {
          const rawId = String((row as any)?.pad_id || '').trim();
          if (!rawId || bookmarkMatchesPadId(local, [rawId])) continue;
          const found = this.getPadById(rawId);
          const canon = resolveCanonicalEntityId(found?.id || rawId);
          const isEpic = found ? this.isEpicGrantha(found.collectionId) : /^(valmiki-ramayana|shrimad-bhagwat|ramcharitmanas|bhagavad-gita|durga-saptashati)/i.test(canon);
          toAdd.push({
            id: canon,
            padId: canon,
            slug: found?.slug || rawId,
            aliases: expandBookmarkAliases(rawId),
            kind: isEpic ? 'epic' : 'pad',
            title: found ? extractPurePadaTitle(found.titleDevanagari).title : canon.replace(/[-_]+/g, ' '),
            subtitle: found ? [found.author, found.chapterName || (found.rag ? `राग ${found.rag}` : '')].filter(Boolean).join(' • ') : undefined,
            granthaId: found?.collectionId,
            chapterId: found?.chapterId,
            surface: isEpic ? 'epic' : 'dedicated',
            route: `/pad/${encodeURIComponent(found?.slug || rawId)}`,
            createdAt: Date.now(),
            updatedAt: Date.now(),
          });
        }
        if (toAdd.length > 0) {
          await saveBookmarkRecords([...toAdd, ...local]);
          dbListeners.forEach((fn) => {
            try { fn(); } catch {}
          });
        }
      }
    } catch {}
  },

  async getRecentHistory(): Promise<string[]> {
    try {
      const entries = await getReadingHistoryAsync();
      if (entries.length > 0) return entries.map((e) => e.padId);
      const list = await get<string[]>('vv_reading_history');
      if (list && Array.isArray(list)) return list;
    } catch { }
    return [];
  },

  async recordHistory(padId: string): Promise<void> {
    const pad = this.getPadById(padId);
    if (pad) {
      await saveReadingProgress({
        kind: this.isEpicGrantha(pad.collectionId) ? 'epic' : 'pad',
        padId: pad.id,
        slug: pad.slug || pad.id,
        title: pad.titleDevanagari,
        subtitle: [pad.author, pad.chapterName].filter(Boolean).join(' • '),
        granthaId: pad.collectionId,
        chapterId: pad.chapterId,
        surface: this.isEpicGrantha(pad.collectionId) ? 'epic' : 'padavali',
      });
    } else {
      const current = await this.getRecentHistory();
      const updated = [padId, ...current.filter((id) => id !== padId)].slice(0, 40);
      try {
        await set('vv_reading_history', updated);
      } catch {}
    }
  },
};

export function mapPadToEpicChapter(padId: string): { grantha: string; chapter: string; verseId: string } | null {
  if (!padId) return null;
  const clean = decodeURIComponent(padId).trim();

  // 1. Ramcharitmanas (e.g. ramcharitmanas-kand-5-doha-14)
  const rcMatch = clean.match(/^ramcharitmanas(?:-kand)?[-_](\d+|[a-zA-Z]+)(?:[-_](?:doha|chaupai)[-_](\d+.*))?$/i);
  if (rcMatch || clean.startsWith('ramcharitmanas')) {
    const kands = ['', 'bal-kand', 'ayodhya-kand', 'aranya-kand', 'kishkindha-kand', 'sundar-kand', 'lanka-kand', 'uttar-kand'];
    const kNum = rcMatch ? parseInt(rcMatch[1], 10) : 0;
    let kandSlug = '';
    if (kNum >= 1 && kNum <= 7) {
      kandSlug = kands[kNum];
    } else if (/sundar|सुन्दर/i.test(clean)) {
      kandSlug = 'sundar-kand';
    } else if (/bal|बाल/i.test(clean)) {
      kandSlug = 'bal-kand';
    } else if (/ayodhya|अयोध्या/i.test(clean)) {
      kandSlug = 'ayodhya-kand';
    } else if (/aranya|अरण्य/i.test(clean)) {
      kandSlug = 'aranya-kand';
    } else if (/kishkindha|किष्किन्धा/i.test(clean)) {
      kandSlug = 'kishkindha-kand';
    } else if (/lanka|लंका/i.test(clean)) {
      kandSlug = 'lanka-kand';
    } else if (/uttar|उत्तर/i.test(clean)) {
      kandSlug = 'uttar-kand';
    }
    return {
      grantha: 'ramcharitmanas',
      chapter: kandSlug || 'sundar-kand',
      verseId: clean,
    };
  }

  // 2. Valmiki Ramayana (e.g. valmiki-ramayana-5-sarga-4-shlok-12)
  const vrMatch = clean.match(/^valmiki-ramayana(?:-kand)?[-_](\d+)[-_]sarga[-_](\d+)/i);
  if (vrMatch || clean.startsWith('valmiki-ramayana')) {
    const kands = ['', 'bal-kand', 'ayodhya-kand', 'aranya-kand', 'kishkindha-kand', 'sundar-kand', 'yuddha-kand', 'uttar-kand'];
    const kNum = vrMatch ? parseInt(vrMatch[1], 10) : (/sundar|सुन्दर/i.test(clean) ? 5 : 1);
    const sNum = vrMatch ? parseInt(vrMatch[2], 10) : 1;
    const kandSlug = kands[kNum] || 'bal-kand';
    return {
      grantha: 'valmiki-ramayana',
      chapter: `${kandSlug}-sarga-${sNum}`,
      verseId: clean,
    };
  }

  // 3. Shrimad Bhagavatam (e.g. shrimad-bhagwat-skandh-1-adhyay-1-shlok-1)
  const sbMatch = clean.match(/^shrimad-bhagwat[-_]skandh[-_](\d+)[-_]adhyay[-_](\d+)/i) ||
                  clean.match(/^shrimad-bhagavatam[-_]skandh[-_](\d+)[-_]adhyay[-_](\d+)/i);
  if (sbMatch) {
    return {
      grantha: 'shrimad-bhagavatam',
      chapter: `skandh-${sbMatch[1]}-adhyay-${sbMatch[2]}`,
      verseId: clean,
    };
  }

  // 4. Bhagavad Gita (e.g. shrimad-bhagavad-gita-adhyay-1-shlok-1)
  const bgMatch = clean.match(/^(?:shrimad-)?bhagavad-gita[-_]adhyay[-_](\d+)/i) ||
                  clean.match(/^gita[-_]adhyay[-_](\d+)/i);
  if (bgMatch) {
    return {
      grantha: 'bhagavad-gita',
      chapter: `adhyay-${bgMatch[1]}`,
      verseId: clean,
    };
  }

  // 5. Durga Saptashati (e.g. durga-saptashati-adhyay-1-shlok-1)
  const dsMatch = clean.match(/^durga-saptashati[-_]adhyay[-_](\d+)/i);
  if (dsMatch) {
    return {
      grantha: 'durga-saptashati',
      chapter: `adhyay-${dsMatch[1]}`,
      verseId: clean,
    };
  }

  return null;
}

