import { del, get, set } from 'idb-keyval';
import type { SacredPad } from '../types/devotional';
import { extractPurePadaTitle } from '../utils/padaTitle';
import { READER_STATE_KEY, saveCachedBookmarks, saveReaderState } from './cacheService';

export const BOOKMARKS_RECORDS_KEY = 'vrindopnisad_bookmarks_v3';
export const READING_PROGRESS_KEY = 'vrindopnisad_reading_progress_v3';
export const READING_HISTORY_KEY = 'vrindopnisad_reading_history_v3';
export const LEGACY_LAST_PAD_KEY = 'vrindopnishad_last_pad';
export const LEGACY_VV_BOOKMARKS_KEY = 'vv_bookmarked_pads';
export const LEGACY_VV_HISTORY_KEY = 'vv_reading_history';

const STARTER_CANONICAL_MAP: Record<string, string> = {
  'hit-chaurasi-01': 'joi-joi-pyaro-kare-soi-mohi-bhaave-pada-written-by-shri-hita-harivansh-mahaprabhu',
  'hit-chaurasi-1': 'joi-joi-pyaro-kare-soi-mohi-bhaave-pada-written-by-shri-hita-harivansh-mahaprabhu',
  'radha-kripa-kataksha': 'shri-radha-kripa-kataksha-stotram',
  'kelimal-01': 'jyonhijyonhi-tum-raakhat-ho',
  'kelimal-1': 'jyonhijyonhi-tum-raakhat-ho',
};

const CANONICAL_ALIASES_MAP: Record<string, string[]> = {
  'joi-joi-pyaro-kare-soi-mohi-bhaave-pada-written-by-shri-hita-harivansh-mahaprabhu': ['hit-chaurasi-01', 'hit-chaurasi-1'],
  'shri-radha-kripa-kataksha-stotram': ['radha-kripa-kataksha'],
  'jyonhijyonhi-tum-raakhat-ho': ['kelimal-01', 'kelimal-1'],
};

export interface SacredBookmarkRecord {
  id: string;
  padId: string;
  slug: string;
  aliases?: string[];
  kind: 'pad' | 'epic';
  title: string;
  subtitle?: string;
  granthaId?: string;
  chapterId?: string;
  stanzaIndex?: number;
  scrollY?: number;
  readingMode?: 'continuous' | 'single';
  surface?: 'padavali' | 'dedicated' | 'epic';
  route: string;
  createdAt: number;
  updatedAt: number;
}

export interface ReadingProgressEntry {
  key: string;
  kind: 'pad' | 'epic';
  padId: string;
  slug: string;
  title: string;
  subtitle?: string;
  granthaId?: string;
  chapterId?: string;
  chapterName?: string;
  verseNumber?: number;
  stanzaIndex?: number;
  scrollY: number;
  readingMode?: 'continuous' | 'single';
  surface: 'padavali' | 'dedicated' | 'epic';
  route: string;
  updatedAt: number;
}

export interface PendingPositionRestore {
  targetPadId: string;
  slug: string;
  kind: 'pad' | 'epic';
  surface: 'padavali' | 'dedicated' | 'epic';
  granthaId?: string;
  chapterId?: string;
  stanzaIndex?: number;
  scrollY?: number;
  readingMode?: 'continuous' | 'single';
  expiresAt: number;
}

export interface SanctuaryExportBundle {
  version: 3;
  exportedAt: string;
  bookmarks: SacredBookmarkRecord[];
  history: ReadingProgressEntry[];
  lastProgress: ReadingProgressEntry | null;
}

const libraryListeners = new Set<() => void>();
let pendingRestore: PendingPositionRestore | null = null;
let memoryBookmarks: SacredBookmarkRecord[] | null = null;
let memoryHistory: ReadingProgressEntry[] | null = null;
let memoryLastProgress: ReadingProgressEntry | null = null;
let storageSyncBound = false;

function notifyLibraryListeners() {
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent('vrind-sanctuary-library-updated'));
    } catch {}
  }
  libraryListeners.forEach((fn) => {
    try {
      fn();
    } catch {}
  });
}

function bindCrossTabStorageListener() {
  if (storageSyncBound || typeof window === 'undefined') return;
  storageSyncBound = true;
  window.addEventListener('storage', (e) => {
    if (
      e.key === BOOKMARKS_RECORDS_KEY ||
      e.key === READING_PROGRESS_KEY ||
      e.key === READING_HISTORY_KEY ||
      e.key === LEGACY_VV_BOOKMARKS_KEY ||
      e.key === LEGACY_LAST_PAD_KEY
    ) {
      memoryBookmarks = null;
      memoryHistory = null;
      memoryLastProgress = null;
      notifyLibraryListeners();
    }
  });
}

export function resolveCanonicalEntityId(rawId: string | undefined | null): string {
  const clean = String(rawId || '').replace(/\.+$/, '').trim();
  if (!clean) return '';
  return STARTER_CANONICAL_MAP[clean] || STARTER_CANONICAL_MAP[clean.toLowerCase()] || clean;
}

export function expandBookmarkAliases(id: string): string[] {
  const canonical = resolveCanonicalEntityId(id);
  const aliases = CANONICAL_ALIASES_MAP[canonical] || [];
  return Array.from(new Set([canonical, id, ...aliases].filter(Boolean)));
}

export function bookmarkMatchesPadId(bookmarks: SacredBookmarkRecord[], candidateIds: Array<string | undefined | null>): boolean {
  const normalizedCandidates = new Set<string>();
  for (const c of candidateIds) {
    if (!c) continue;
    for (const a of expandBookmarkAliases(c)) {
      normalizedCandidates.add(a.toLowerCase());
    }
  }
  if (normalizedCandidates.size === 0) return false;
  return bookmarks.some((b) => {
    const keys = [b.id, b.padId, b.slug, ...(b.aliases || [])].filter(Boolean);
    return keys.some((k) => normalizedCandidates.has(k.toLowerCase()));
  });
}

function readLocalJson<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeLocalJson(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function deduplicateBookmarkRecords(records: SacredBookmarkRecord[]): SacredBookmarkRecord[] {
  const byCanon = new Map<string, SacredBookmarkRecord>();
  for (const r of records) {
    if (!r || (!r.id && !r.padId && !r.slug)) continue;
    const canon = resolveCanonicalEntityId(r.id || r.padId || r.slug);
    const key = canon.toLowerCase();
    const aliases = Array.from(
      new Set([canon, r.padId, r.slug, ...(r.aliases || []), ...(CANONICAL_ALIASES_MAP[canon] || [])].filter(Boolean))
    );
    const existing = byCanon.get(key);
    if (!existing) {
      byCanon.set(key, {
        ...r,
        id: canon,
        padId: r.padId || canon,
        slug: r.slug || canon,
        aliases,
        createdAt: Number.isFinite(r.createdAt) ? r.createdAt : Date.now(),
        updatedAt: Number.isFinite(r.updatedAt) ? r.updatedAt : Date.now(),
      });
    } else {
      const mergedAliases = Array.from(new Set([...(existing.aliases || []), ...aliases]));
      const newer = (r.updatedAt || 0) >= (existing.updatedAt || 0) ? r : existing;
      const older = newer === r ? existing : r;
      byCanon.set(key, {
        ...older,
        ...newer,
        id: canon,
        aliases: mergedAliases,
        stanzaIndex: typeof newer.stanzaIndex === 'number' ? newer.stanzaIndex : older.stanzaIndex,
        scrollY: typeof newer.scrollY === 'number' && newer.scrollY > 0 ? newer.scrollY : older.scrollY,
        createdAt: Math.min(existing.createdAt || Date.now(), r.createdAt || Date.now()),
        updatedAt: Math.max(existing.updatedAt || 0, r.updatedAt || 0),
      });
    }
  }
  return Array.from(byCanon.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

function buildRouteForPosition(input: {
  kind: 'pad' | 'epic';
  surface?: 'padavali' | 'dedicated' | 'epic';
  granthaId?: string;
  chapterId?: string;
  slug: string;
}): string {
  const safeSlug = encodeURIComponent(input.slug);
  if (input.kind === 'epic' || input.surface === 'epic') {
    const g = encodeURIComponent(input.granthaId || 'ramcharitmanas');
    if (input.chapterId) {
      return `/grantha/${g}/${encodeURIComponent(input.chapterId)}/${safeSlug}`;
    }
    return `/grantha/${g}`;
  }
  if (input.surface === 'dedicated') {
    return `/pad/${safeSlug}`;
  }
  const params = new URLSearchParams({ tab: 'padavali' });
  if (input.granthaId && input.granthaId !== 'all') params.set('grantha', input.granthaId);
  params.set('pad', input.slug);
  return `/?${params.toString()}`;
}

/**
 * Synchronizes bookmark IDs cleanly across all legacy keys (`vrindopnisad_cached_pads_v2`,
 * `ReaderState`, `SadhanaState`, and `vv_bookmarked_pads`) without duplicates.
 */
async function syncLegacyBookmarkStores(records: SacredBookmarkRecord[]): Promise<void> {
  const expandedIds = Array.from(
    new Set(records.map((r) => r.id).filter(Boolean))
  );
  writeLocalJson(LEGACY_VV_BOOKMARKS_KEY, expandedIds);
  try {
    await set(LEGACY_VV_BOOKMARKS_KEY, expandedIds);
  } catch {}
  try {
    await saveCachedBookmarks(expandedIds);
  } catch {}
}

export function subscribeSanctuaryLibrary(listener: () => void): () => void {
  bindCrossTabStorageListener();
  libraryListeners.add(listener);
  return () => {
    libraryListeners.delete(listener);
  };
}

export function getBookmarksSync(): SacredBookmarkRecord[] {
  bindCrossTabStorageListener();
  if (memoryBookmarks) return [...memoryBookmarks];

  const v3 = readLocalJson<SacredBookmarkRecord[]>(BOOKMARKS_RECORDS_KEY);
  const vv = readLocalJson<string[]>(LEGACY_VV_BOOKMARKS_KEY);
  const rawReaderState = readLocalJson<{ bookmarkedPadIds?: string[] }>(READER_STATE_KEY);
  const readerIds = Array.isArray(rawReaderState?.bookmarkedPadIds) ? rawReaderState!.bookmarkedPadIds : [];
  const isUntouchedStarterPair =
    readerIds.length === 2 &&
    readerIds[0] === 'hit-chaurasi-01' &&
    readerIds[1] === 'radha-kripa-kataksha';

  const combined: SacredBookmarkRecord[] = Array.isArray(v3) ? [...v3] : [];

  // Reconcile legacy entries ONLY on first migration (v3 === null) so cross-tab updates/deletes are never resurrected by stale legacy keys
  const legacySourceIds = v3 === null
    ? Array.from(new Set([...(Array.isArray(vv) ? vv : []), ...(isUntouchedStarterPair ? [] : readerIds)]))
    : [];

  for (const id of legacySourceIds) {
    if (!id) continue;
    const canon = resolveCanonicalEntityId(id);
    if (combined.some((r) => resolveCanonicalEntityId(r.id) === canon)) continue;
    const isEpic = /^(valmiki-ramayana|shrimad-bhagwat|shrimad-bhagavatam|ramcharitmanas|bhagavad-gita|durga-saptashati)/i.test(canon);
    combined.push({
      id: canon,
      padId: canon,
      slug: id,
      aliases: expandBookmarkAliases(id),
      kind: isEpic ? 'epic' : 'pad',
      title: canon.replace(/[-_]+/g, ' '),
      route: isEpic ? `/pad/${encodeURIComponent(id)}` : `/pad/${encodeURIComponent(id)}`,
      surface: isEpic ? 'epic' : 'dedicated',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
  }

  memoryBookmarks = deduplicateBookmarkRecords(combined);
  return [...memoryBookmarks];
}

export async function getBookmarksAsync(): Promise<SacredBookmarkRecord[]> {
  bindCrossTabStorageListener();
  try {
    const localV3 = readLocalJson<SacredBookmarkRecord[]>(BOOKMARKS_RECORDS_KEY);
    const idbV3 = await get<SacredBookmarkRecord[]>(BOOKMARKS_RECORDS_KEY);
    const idbVv = await get<string[]>(LEGACY_VV_BOOKMARKS_KEY);
    const base = getBookmarksSync();
    const shouldMigrateLegacyVv = localV3 === null && !Array.isArray(idbV3) && Array.isArray(idbVv);
    const sourceRecords =
      localV3 !== null
        ? base
        : [
            ...(Array.isArray(idbV3) ? idbV3 : []),
            ...base,
            ...(shouldMigrateLegacyVv
              ? idbVv.map((id) => ({
                  id: resolveCanonicalEntityId(id),
                  padId: id,
                  slug: id,
                  kind: 'pad' as const,
                  title: id.replace(/[-_]+/g, ' '),
                  route: `/pad/${encodeURIComponent(id)}`,
                  surface: 'dedicated' as const,
                  createdAt: Date.now(),
                  updatedAt: Date.now(),
                }))
              : []),
          ];
    const merged = deduplicateBookmarkRecords(sourceRecords);
    memoryBookmarks = merged;
    writeLocalJson(BOOKMARKS_RECORDS_KEY, merged);
    return [...merged];
  } catch {
    return getBookmarksSync();
  }
}

export async function saveBookmarkRecords(records: SacredBookmarkRecord[]): Promise<SacredBookmarkRecord[]> {
  const deduped = deduplicateBookmarkRecords(records);
  memoryBookmarks = deduped;
  writeLocalJson(BOOKMARKS_RECORDS_KEY, deduped);
  try {
    await set(BOOKMARKS_RECORDS_KEY, deduped);
  } catch {}
  await syncLegacyBookmarkStores(deduped);
  notifyLibraryListeners();
  return [...deduped];
}

export async function upsertBookmarkFromPad(
  pad: SacredPad,
  context?: {
    kind?: 'pad' | 'epic';
    surface?: 'padavali' | 'dedicated' | 'epic';
    granthaId?: string;
    chapterId?: string;
    stanzaIndex?: number;
    scrollY?: number;
    readingMode?: 'continuous' | 'single';
  }
): Promise<{ isBookmarked: boolean; bookmarks: SacredBookmarkRecord[] }> {
  const current = await getBookmarksAsync();
  const candidates = [pad.id, pad.slug];
  const exists = bookmarkMatchesPadId(current, candidates);
  const canonicalId = resolveCanonicalEntityId(pad.id || pad.slug);
  const slug = (pad.slug || pad.id || canonicalId).trim();

  if (exists) {
    const next = current.filter((b) => resolveCanonicalEntityId(b.id) !== canonicalId);
    const saved = await saveBookmarkRecords(next);
    return { isBookmarked: false, bookmarks: saved };
  }

  const cleanTitle = extractPurePadaTitle(pad.titleDevanagari).title || pad.titleDevanagari || slug;
  const kind = context?.kind || 'pad';
  const surface = context?.surface || (kind === 'epic' ? 'epic' : 'padavali');
  const granthaId = context?.granthaId || pad.collectionId;
  const chapterId = context?.chapterId || pad.chapterId;
  const route = buildRouteForPosition({
    kind,
    surface,
    granthaId,
    chapterId,
    slug,
  });

  const now = Date.now();
  const record: SacredBookmarkRecord = {
    id: canonicalId,
    padId: canonicalId,
    slug,
    aliases: expandBookmarkAliases(slug),
    kind,
    title: cleanTitle,
    subtitle: [pad.author, pad.chapterName || (pad.rag ? `राग ${pad.rag}` : '')].filter(Boolean).join(' • '),
    granthaId,
    chapterId,
    stanzaIndex: typeof context?.stanzaIndex === 'number' && context.stanzaIndex >= 0 ? context.stanzaIndex : undefined,
    scrollY: typeof context?.scrollY === 'number' && context.scrollY > 0 ? Math.round(context.scrollY) : undefined,
    readingMode: context?.readingMode,
    surface,
    route,
    createdAt: now,
    updatedAt: now,
  };

  const saved = await saveBookmarkRecords([record, ...current]);
  return { isBookmarked: true, bookmarks: saved };
}

export async function removeBookmarkById(padOrRecordId: string): Promise<SacredBookmarkRecord[]> {
  const current = await getBookmarksAsync();
  const canonical = resolveCanonicalEntityId(padOrRecordId).toLowerCase();
  const next = current.filter((b) => {
    const ids = [b.id, b.padId, b.slug, ...(b.aliases || [])].map((x) => resolveCanonicalEntityId(x).toLowerCase());
    return !ids.includes(canonical);
  });
  return saveBookmarkRecords(next);
}

/**
 * Reading Progress & Chronological History Engine
 */
export function getLastReadingProgressSync(): ReadingProgressEntry | null {
  bindCrossTabStorageListener();
  if (memoryLastProgress) return { ...memoryLastProgress };

  const saved = readLocalJson<ReadingProgressEntry>(READING_PROGRESS_KEY);
  if (saved && saved.slug && saved.title) {
    memoryLastProgress = saved;
    return { ...saved };
  }

  // Migrate legacy vrindopnishad_last_pad transparently
  const legacy = readLocalJson<{ slug?: string; title?: string; saint?: string }>(LEGACY_LAST_PAD_KEY);
  if (legacy?.slug && legacy?.title) {
    const canon = resolveCanonicalEntityId(legacy.slug);
    const migrated: ReadingProgressEntry = {
      key: `pad:${canon}`,
      kind: 'pad',
      padId: canon,
      slug: legacy.slug,
      title: legacy.title,
      subtitle: legacy.saint || undefined,
      scrollY: 0,
      surface: 'dedicated',
      route: `/pad/${encodeURIComponent(legacy.slug)}`,
      updatedAt: Date.now(),
    };
    memoryLastProgress = migrated;
    return { ...migrated };
  }

  return null;
}

export function getReadingHistorySync(): ReadingProgressEntry[] {
  bindCrossTabStorageListener();
  if (memoryHistory) return [...memoryHistory];
  const saved = readLocalJson<ReadingProgressEntry[]>(READING_HISTORY_KEY);
  if (Array.isArray(saved)) {
    memoryHistory = saved.filter((item) => item && item.slug && item.title);
    return [...memoryHistory];
  }
  memoryHistory = [];
  return [];
}

export async function getReadingHistoryAsync(): Promise<ReadingProgressEntry[]> {
  try {
    const idbHist = await get<ReadingProgressEntry[]>(READING_HISTORY_KEY);
    if (Array.isArray(idbHist) && idbHist.length > 0) {
      memoryHistory = idbHist.filter((item) => item && item.slug && item.title);
      writeLocalJson(READING_HISTORY_KEY, memoryHistory);
      return [...memoryHistory];
    }
  } catch {}
  return getReadingHistorySync();
}

export async function saveReadingProgress(input: {
  kind: 'pad' | 'epic';
  padId: string;
  slug: string;
  title: string;
  subtitle?: string;
  granthaId?: string;
  chapterId?: string;
  chapterName?: string;
  verseNumber?: number;
  stanzaIndex?: number;
  scrollY?: number;
  readingMode?: 'continuous' | 'single';
  surface: 'padavali' | 'dedicated' | 'epic';
}): Promise<ReadingProgressEntry> {
  const canonicalId = resolveCanonicalEntityId(input.padId || input.slug);
  const slug = (input.slug || canonicalId).trim();
  const cleanTitle = extractPurePadaTitle(input.title).title || input.title || slug;
  const route = buildRouteForPosition({
    kind: input.kind,
    surface: input.surface,
    granthaId: input.granthaId,
    chapterId: input.chapterId,
    slug,
  });

  const entryKey =
    input.kind === 'epic'
      ? `epic:${input.granthaId || 'epic'}:${input.chapterId || 'ch'}:${canonicalId}`
      : `pad:${canonicalId}`;

  const entry: ReadingProgressEntry = {
    key: entryKey,
    kind: input.kind,
    padId: canonicalId,
    slug,
    title: cleanTitle,
    subtitle: input.subtitle,
    granthaId: input.granthaId,
    chapterId: input.chapterId,
    chapterName: input.chapterName,
    verseNumber: input.verseNumber,
    stanzaIndex: typeof input.stanzaIndex === 'number' && input.stanzaIndex >= 0 ? input.stanzaIndex : undefined,
    scrollY: typeof input.scrollY === 'number' && Number.isFinite(input.scrollY) ? Math.max(0, Math.round(input.scrollY)) : 0,
    readingMode: input.readingMode,
    surface: input.surface,
    route,
    updatedAt: Date.now(),
  };

  memoryLastProgress = entry;
  writeLocalJson(READING_PROGRESS_KEY, entry);
  writeLocalJson(LEGACY_LAST_PAD_KEY, {
    slug,
    title: cleanTitle,
    saint: input.subtitle || '',
    kind: entry.kind,
    granthaId: entry.granthaId,
    chapterId: entry.chapterId,
    stanzaIndex: entry.stanzaIndex,
    scrollY: entry.scrollY,
    surface: entry.surface,
    route: entry.route,
  });

  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent('vrind-last-pad-change', { detail: entry }));
    } catch {}
  }

  // Deduplicate & prepend into history stream (max 40 recent sessions)
  const existingHistory = getReadingHistorySync();
  const updatedHistory = [
    entry,
    ...existingHistory.filter((h) => h.key !== entry.key && resolveCanonicalEntityId(h.padId) !== canonicalId),
  ].slice(0, 40);
  memoryHistory = updatedHistory;
  writeLocalJson(READING_HISTORY_KEY, updatedHistory);

  try {
    await Promise.all([
      set(READING_PROGRESS_KEY, entry),
      set(READING_HISTORY_KEY, updatedHistory),
      set(
        LEGACY_VV_HISTORY_KEY,
        updatedHistory.map((h) => h.padId)
      ),
      input.kind === 'pad' ? saveReaderState({ lastPadId: canonicalId }) : Promise.resolve(),
    ]);
  } catch {}

  notifyLibraryListeners();
  return entry;
}

export async function clearReadingHistory(): Promise<void> {
  memoryHistory = [];
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(READING_HISTORY_KEY);
    } catch {}
  }
  try {
    await Promise.all([del(READING_HISTORY_KEY), del(LEGACY_VV_HISTORY_KEY)]);
  } catch {}
  notifyLibraryListeners();
}

/**
 * One-shot pending position restore descriptor so opening a bookmark or "Continue Reading"
 * hydrates the target reader and scrolls reliably to exact saved chapter/stanza/scroll offset.
 */
export function setPendingPositionRestore(restore: Omit<PendingPositionRestore, 'expiresAt'>): void {
  pendingRestore = {
    ...restore,
    targetPadId: resolveCanonicalEntityId(restore.targetPadId),
    expiresAt: Date.now() + 20000,
  };
}

export function peekPendingPositionRestore(expectedSurface?: 'padavali' | 'dedicated' | 'epic'): PendingPositionRestore | null {
  if (!pendingRestore) return null;
  if (Date.now() > pendingRestore.expiresAt) {
    pendingRestore = null;
    return null;
  }
  if (expectedSurface && pendingRestore.surface !== expectedSurface) return null;
  return { ...pendingRestore };
}

export function consumePendingPositionRestore(expectedSurface?: 'padavali' | 'dedicated' | 'epic'): PendingPositionRestore | null {
  const val = peekPendingPositionRestore(expectedSurface);
  if (val) pendingRestore = null;
  return val;
}

export async function exportSanctuaryProgressBundle(): Promise<SanctuaryExportBundle> {
  const [bookmarks, history] = await Promise.all([getBookmarksAsync(), getReadingHistoryAsync()]);
  return {
    version: 3,
    exportedAt: new Date().toISOString(),
    bookmarks,
    history,
    lastProgress: getLastReadingProgressSync(),
  };
}

export async function importSanctuaryProgressBundle(raw: unknown): Promise<{ bookmarksCount: number; historyCount: number }> {
  if (!raw || typeof raw !== 'object') {
    throw new Error('अमान्य बैकअप फ़ाइल प्रारूप');
  }
  const obj = raw as Partial<SanctuaryExportBundle>;
  if (!Array.isArray(obj.bookmarks) && !Array.isArray(obj.history)) {
    throw new Error('बुकमार्क या पठन इतिहास डेटा नहीं मिला');
  }

  const existingBookmarks = await getBookmarksAsync();
  const importedBookmarks = Array.isArray(obj.bookmarks) ? obj.bookmarks : [];
  const mergedBookmarks = await saveBookmarkRecords([...importedBookmarks, ...existingBookmarks]);

  const existingHistory = await getReadingHistoryAsync();
  const importedHistory = Array.isArray(obj.history) ? obj.history : [];
  const seenKeys = new Set<string>();
  const mergedHistory: ReadingProgressEntry[] = [];
  for (const h of [...importedHistory, ...existingHistory].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))) {
    if (!h || !h.slug || !h.title) continue;
    const k = h.key || `${h.kind}:${resolveCanonicalEntityId(h.padId)}`;
    if (seenKeys.has(k)) continue;
    seenKeys.add(k);
    mergedHistory.push(h);
    if (mergedHistory.length >= 40) break;
  }
  memoryHistory = mergedHistory;
  writeLocalJson(READING_HISTORY_KEY, mergedHistory);
  try {
    await set(READING_HISTORY_KEY, mergedHistory);
  } catch {}

  if (obj.lastProgress && obj.lastProgress.slug) {
    const curLast = getLastReadingProgressSync();
    if (!curLast || (obj.lastProgress.updatedAt || 0) > (curLast.updatedAt || 0)) {
      memoryLastProgress = obj.lastProgress;
      writeLocalJson(READING_PROGRESS_KEY, obj.lastProgress);
      try {
        await set(READING_PROGRESS_KEY, obj.lastProgress);
      } catch {}
    }
  }

  notifyLibraryListeners();
  return { bookmarksCount: mergedBookmarks.length, historyCount: mergedHistory.length };
}
