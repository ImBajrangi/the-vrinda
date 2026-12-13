/**
 * Vrindopnisad 2.0 — Lazy Edge Shard Loaders
 * Fetches small FNV-1a sharded JSON slices from Cloudflare Pages Assets (`env.ASSETS.fetch`)
 * with tightly bounded isolate LRU caches so cold starts parse < 250 KB instead of > 12 MB
 * and request CPU stays strictly under the $0 Free Tier 10 ms ceiling.
 */

import type { EdgeEnv } from './apiHandlers';
import { compactSaintKey, toAsciiSlug } from '../src/utils/transliterate';

export type PadaSnippetTuple = [string, string, string, string, string?, string?, string?, string?];

export interface ChapterSnippet {
  granthaId: string;
  granthaName: string;
  author: string;
  chapterId: string;
  chapterName: string;
  section?: string;
  verseCount: number;
  openingVerse: string;
}

export interface EpicChapterSummary {
  id: string;
  chapterName: string;
  verseCount: number;
  sampleTitle: string;
}

export interface ThemeTag {
  slug: string;
  nameDevanagari: string;
  nameEnglish: string;
}

export interface ThemeMetaEntry extends ThemeTag {
  description: string;
  count: number;
}

export interface ThemeHubEntry extends ThemeTag {
  description: string;
  padas: string[];
}

export interface RagaMetaPayload {
  entries: Array<[string, string, number]>;
  nameToSlug: Record<string, string>;
}

export type SaintDirEntry = [authorName: string, compactKey: string, authorKey: string, totalCount: number, pages: number];

export interface RitualMeta {
  durationMinutes?: number;
  pujaVidhi?: { timing?: string; requiredItems?: string[]; steps?: string[]; benefits?: string };
}

export interface PlaceMeta {
  darshanTimings?: {
    morning?: { open: string; close: string; aartiName?: string };
    evening?: { open: string; close: string; aartiName?: string };
    specialNotes?: string;
  };
  coordinates?: { lat?: number; lng?: number; latitude?: number; longitude?: number };
}

function setBounded<K, V>(map: Map<K, V>, key: K, val: V, limit: number) {
  if (map.has(key)) map.delete(key);
  map.set(key, val);
  if (map.size > limit) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
}

export function fnv1aHex(input: string, buckets: number): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return ((h >>> 0) % buckets).toString(16).padStart(2, '0');
}

export function normPadKey(s: string): string {
  return s
    .toLowerCase()
    .replace(/^[-_]+/, '')
    .replace(/\.+$/, '')
    .replace(/-[0-9a-f]{4,8}$/i, '')
    .replace(/(?:his-holiness|murali-?av[ai]?tar|lalita-?av[ai]?tar|vishakya-?av[ai]?tar|pad-?written-?by|kirtan-?written-?by|quote-?by|from)-/g, '')
    .replace(/shri-?/g, 'sri')
    .replace(/sri-?/g, 'sri')
    .replace(/hita-?/g, 'hit')
    .replace(/hariv[ai]?nsh/g, 'hrbns')
    .replace(/ch[ae]tur(?:asi)?|chaurasi/g, 'chrs')
    .replace(/bayal(?:is|ees)|byal(?:is|ees)/g, 'byl')
    .replace(/l(?:ee|i)la/g, 'll')
    .replace(/dhruv[ai]?das/g, 'dhrvds')
    .replace(/anand[ai]?ghan/g, 'nndgn')
    .replace(/par[ai]?man[an]+d[a]?/g, 'prmnnd')
    .replace(/kripalu-?ji(?:-?maharaj[a]?)?/g, 'krplj')
    .replace(/vrish[ai]?bhanu?/g, 'brsbhn')
    .replace(/v|w/g, 'b')
    .replace(/ph/g, 'f')
    .replace(/sh/g, 's')
    .replace(/ae|ai|ay|ey|ei/g, 'e')
    .replace(/au|ou|ao/g, 'o')
    .replace(/[aeiouyw,-]+/g, '')
    .replace(/(.)\1+/g, '$1');
}

async function fetchEdgeJson<T>(assetPath: string, requestUrl: string, env: EdgeEnv): Promise<T | null> {
  const url = new URL(assetPath, requestUrl);
  try {
    if (env.ASSETS) {
      const res = await env.ASSETS.fetch(new Request(url.toString(), { method: 'GET' }));
      if (res.ok) return (await res.json()) as T;
    }
    const res = await fetch(url.toString(), { method: 'GET' });
    if (res.ok) return (await res.json()) as T;
  } catch {}
  return null;
}

export interface PadaPrecomputedMeta {
  pt?: string;
  nt?: string;
  rs?: string;
  th?: ThemeTag[];
  bc?: Array<[string, string, string]>;
  pe?: string;
  ne?: string;
}

export interface PadaShardBundle {
  t: Record<string, PadaSnippetTuple>;
  m?: Record<string, PadaPrecomputedMeta>;
}

const PADA_SHARD_LRU = new Map<string, PadaShardBundle>();
const ALIAS_SHARD_LRU = new Map<string, { a: Record<string, string>; l: Record<string, string> }>();
const RECOVERY_PREF_LRU = new Map<string, string[]>();
const RECOVERY_SK_LRU = new Map<string, Array<[string, string]>>();
const CRAWL_META_LRU = new Map<string, { total: number; pages: number }>();
const CRAWL_PAGE_LRU = new Map<string, Array<[string, string]>>();
const CHAPTER_LIST_LRU = new Map<string, EpicChapterSummary[]>();
const CHAPTER_SHARD_LRU = new Map<string, Record<string, ChapterSnippet>>();
const RAGA_SHARD_LRU = new Map<string, Record<string, { name: string; padas: string[] }>>();
const THEME_ITEM_LRU = new Map<string, ThemeHubEntry>();
const PAD_THEME_LRU = new Map<string, Record<string, ThemeTag[]>>();
const RITUAL_SHARD_LRU = new Map<string, Record<string, { item: any; meta: RitualMeta | null }>>();
const PLACE_SHARD_LRU = new Map<string, Record<string, { item: any; meta: PlaceMeta | null }>>();
const STORY_SHARD_LRU = new Map<string, Record<string, any>>();
const BIO_SHARD_LRU = new Map<string, Record<string, any>>();

let SAINTS_DIR_CACHE: SaintDirEntry[] | null = null;
let RAGAS_META_CACHE: RagaMetaPayload | null = null;
let THEMES_META_CACHE: Record<string, ThemeMetaEntry> | null = null;
let BIO_KEYS_CACHE: Array<{ slug: string; id: string }> | null = null;

async function loadPadaShard(hex: string, requestUrl: string, env: EdgeEnv): Promise<PadaShardBundle> {
  const cached = PADA_SHARD_LRU.get(hex);
  if (cached) return cached;
  const raw = await fetchEdgeJson<any>(`/data/edge/padas/${hex}.json`, requestUrl, env);
  const data: PadaShardBundle = raw && raw.t ? raw : { t: raw || {}, m: {} };
  setBounded(PADA_SHARD_LRU, hex, data, 12);
  return data;
}

async function loadAliasShard(hex: string, requestUrl: string, env: EdgeEnv) {
  const cached = ALIAS_SHARD_LRU.get(hex);
  if (cached) return cached;
  const data = (await fetchEdgeJson<{ a: Record<string, string>; l: Record<string, string> }>(
    `/data/edge/aliases/${hex}.json`,
    requestUrl,
    env
  )) || { a: {}, l: {} };
  setBounded(ALIAS_SHARD_LRU, hex, data, 16);
  return data;
}

export async function lookupPadaRecordDirect(
  slug: string,
  requestUrl: string,
  env: EdgeEnv
): Promise<{ tuple: PadaSnippetTuple; meta?: PadaPrecomputedMeta } | null> {
  if (!slug) return null;
  const shard = await loadPadaShard(fnv1aHex(slug.toLowerCase(), 256), requestUrl, env);
  const key = shard.t[slug] ? slug : shard.t[slug.toLowerCase()] ? slug.toLowerCase() : '';
  if (!key) return null;
  return { tuple: shard.t[key], meta: shard.m?.[key] };
}

export async function lookupPadaTupleDirect(
  slug: string,
  requestUrl: string,
  env: EdgeEnv
): Promise<PadaSnippetTuple | null> {
  const rec = await lookupPadaRecordDirect(slug, requestUrl, env);
  return rec ? rec.tuple : null;
}

export async function lookupAliasTarget(
  key: string,
  requestUrl: string,
  env: EdgeEnv
): Promise<string | null> {
  if (!key) return null;
  const shard = await loadAliasShard(fnv1aHex(key.toLowerCase(), 32), requestUrl, env);
  return shard.a[key] || shard.a[key.toLowerCase()] || null;
}

export async function lookupLegacyRedirectTarget(
  key: string,
  requestUrl: string,
  env: EdgeEnv
): Promise<string | null> {
  if (!key) return null;
  const shard = await loadAliasShard(fnv1aHex(key.toLowerCase(), 32), requestUrl, env);
  return shard.l[key] || shard.l[key.toLowerCase()] || null;
}

export async function resolveAliasChain(
  keys: string[],
  requestUrl: string,
  env: EdgeEnv
): Promise<string | null> {
  for (const k of keys) {
    if (!k) continue;
    const hit = await lookupAliasTarget(k, requestUrl, env);
    if (hit) return hit;
  }
  return null;
}

export async function resolvePadDirectOrAlias(
  rawId: string,
  requestUrl: string,
  env: EdgeEnv
): Promise<{ slug: string; tuple: PadaSnippetTuple; meta?: PadaPrecomputedMeta } | null> {
  const clean = rawId.trim();
  const stripped = clean.replace(/\.+$/, '');
  const lower = stripped.toLowerCase();

  // Parallel Hop-1: inspect alias shard AND direct 256-way pada shard concurrently
  const [aliasShard, directShard] = await Promise.all([
    lower ? loadAliasShard(fnv1aHex(lower, 32), requestUrl, env) : Promise.resolve({ a: {} as Record<string, string>, l: {} as Record<string, string> }),
    lower ? loadPadaShard(fnv1aHex(lower, 256), requestUrl, env) : Promise.resolve({ t: {} as Record<string, PadaSnippetTuple>, m: {} as Record<string, PadaPrecomputedMeta> }),
  ]);

  const effective =
    aliasShard.a[clean] ||
    aliasShard.a[stripped] ||
    aliasShard.a[lower] ||
    clean;
  const strippedEff = effective.replace(/\.+$/, '');

  // If effective stayed within same lowercased bucket, zero extra network fetch!
  if (strippedEff.toLowerCase() === lower || !effective) {
    const key = [effective, strippedEff, clean, stripped, lower, rawId].find((k) => k && directShard.t[k]);
    if (key) {
      return {
        slug: key === effective ? effective : key === strippedEff ? strippedEff : key,
        tuple: directShard.t[key],
        meta: directShard.m?.[key],
      };
    }
  } else {
    const targetRec = await lookupPadaRecordDirect(strippedEff, requestUrl, env);
    if (targetRec) {
      return { slug: strippedEff, tuple: targetRec.tuple, meta: targetRec.meta };
    }
  }

  // Fallback check on direct shard keys when alias missed/did not resolve
  const fallbackKey = [clean, stripped, lower, rawId].find((k) => k && directShard.t[k]);
  if (fallbackKey) {
    return {
      slug: fallbackKey,
      tuple: directShard.t[fallbackKey],
      meta: directShard.m?.[fallbackKey],
    };
  }
  return null;
}

export async function recoverMissingPadSlugAsync(
  rawId: string,
  requestUrl: string,
  env: EdgeEnv
): Promise<string | null> {
  const clean = rawId.trim().replace(/^-+/, '').replace(/\.+$/, '');
  const noHash = clean.replace(/-[0-9a-f]{4,8}$/i, '');
  const candidates = [clean, noHash, clean.toLowerCase(), noHash.toLowerCase()];

  for (const c of candidates) {
    if (!c) continue;
    const legacy = await lookupLegacyRedirectTarget(c, requestUrl, env);
    const alias = legacy ? await lookupAliasTarget(legacy, requestUrl, env) : await lookupAliasTarget(c, requestUrl, env);
    const hit = alias || legacy || c;
    if (hit && (await lookupPadaTupleDirect(hit, requestUrl, env))) {
      return hit;
    }
  }

  if (noHash.length >= 24) {
    const lowerNoHash = noHash.toLowerCase();
    const prefix = lowerNoHash.slice(0, Math.min(48, lowerNoHash.length));
    const pHex = fnv1aHex(lowerNoHash.slice(0, 2), 32);
    let prefKeys = RECOVERY_PREF_LRU.get(pHex);
    if (!prefKeys) {
      prefKeys = (await fetchEdgeJson<string[]>(`/data/edge/recovery/pref-${pHex}.json`, requestUrl, env)) || [];
      setBounded(RECOVERY_PREF_LRU, pHex, prefKeys, 6);
    }
    const prefMatch = prefKeys.find(
      (k) => k.startsWith(prefix) || (k.length >= 24 && lowerNoHash.startsWith(k))
    );
    if (prefMatch) return prefMatch;
  }

  const hasNonAscii = /[^\x00-\x7F]/.test(noHash);
  const asciiSource = hasNonAscii ? toAsciiSlug(noHash) : noHash;
  const sk = normPadKey(asciiSource);
  if (sk.length >= 20) {
    const lead = /^[a-z0-9]$/.test(sk[0]) ? sk[0] : '_';
    let skPairs = RECOVERY_SK_LRU.get(lead);
    if (!skPairs) {
      skPairs = (await fetchEdgeJson<Array<[string, string]>>(`/data/edge/recovery/sk-${lead}.json`, requestUrl, env)) || [];
      setBounded(RECOVERY_SK_LRU, lead, skPairs, 4);
    }
    const skPrefix = sk.slice(0, Math.min(28, sk.length));
    const skTail = hasNonAscii && sk.length >= 22 ? sk.slice(Math.min(8, Math.floor(sk.length * 0.3))) : '';
    for (const [k, kSk] of skPairs) {
      if (kSk === sk || (kSk.length >= 20 && (kSk.startsWith(skPrefix) || sk.startsWith(kSk)))) {
        return k;
      }
      if (skTail.length >= 16 && kSk.length >= 20 && kSk[0] === sk[0] && kSk.includes(skTail)) {
        return k;
      }
    }
  }

  return null;
}

export async function loadGranthaCrawlMeta(
  granthaId: string,
  requestUrl: string,
  env: EdgeEnv
): Promise<{ total: number; pages: number }> {
  const key = `g:${granthaId}`;
  const cached = CRAWL_META_LRU.get(key);
  if (cached) return cached;
  const data = (await fetchEdgeJson<{ total: number; pages: number }>(
    `/data/edge/crawl/grantha/${encodeURIComponent(granthaId)}/meta.json`,
    requestUrl,
    env
  )) || { total: 0, pages: 1 };
  setBounded(CRAWL_META_LRU, key, data, 32);
  return data;
}

export async function loadGranthaCrawlPage(
  granthaId: string,
  page: number,
  requestUrl: string,
  env: EdgeEnv
): Promise<Array<[string, string]>> {
  const key = `g:${granthaId}:${page}`;
  const cached = CRAWL_PAGE_LRU.get(key);
  if (cached) return cached;
  const data = (await fetchEdgeJson<Array<[string, string]>>(
    `/data/edge/crawl/grantha/${encodeURIComponent(granthaId)}/p${page}.json`,
    requestUrl,
    env
  )) || [];
  setBounded(CRAWL_PAGE_LRU, key, data, 16);
  return data;
}

export async function loadSaintsDir(requestUrl: string, env: EdgeEnv): Promise<SaintDirEntry[]> {
  if (SAINTS_DIR_CACHE) return SAINTS_DIR_CACHE;
  SAINTS_DIR_CACHE = (await fetchEdgeJson<SaintDirEntry[]>('/data/edge/crawl/saints-dir.json', requestUrl, env)) || [];
  return SAINTS_DIR_CACHE;
}

export async function loadSaintAuthorPage(
  authorKey: string,
  page: number,
  requestUrl: string,
  env: EdgeEnv
): Promise<Array<[string, string]>> {
  const key = `s:${authorKey}:${page}`;
  const cached = CRAWL_PAGE_LRU.get(key);
  if (cached) return cached;
  const data = (await fetchEdgeJson<Array<[string, string]>>(
    `/data/edge/crawl/saint/${authorKey}/p${page}.json`,
    requestUrl,
    env
  )) || [];
  setBounded(CRAWL_PAGE_LRU, key, data, 16);
  return data;
}

export function matchSaintDirEntries(
  dir: SaintDirEntry[],
  saintName: string,
  extraName: string | undefined,
  qAuthor: string
): SaintDirEntry[] {
  const targetCompact = compactSaintKey(saintName);
  const queryCompact = compactSaintKey(qAuthor);
  const exactSet = new Set([saintName, extraName].filter(Boolean) as string[]);
  const matched: SaintDirEntry[] = [];
  for (const entry of dir) {
    const [author, keyCompact] = entry;
    if (
      exactSet.has(author) ||
      (targetCompact && (keyCompact === targetCompact || (keyCompact.length >= 4 && targetCompact.length >= 4 && (keyCompact.includes(targetCompact) || targetCompact.includes(keyCompact))))) ||
      (queryCompact && (keyCompact === queryCompact || (keyCompact.length >= 4 && queryCompact.length >= 4 && (keyCompact.includes(queryCompact) || queryCompact.includes(keyCompact)))))
    ) {
      matched.push(entry);
    }
  }
  return matched;
}

export async function fetchMatchedSaintSlice(
  entries: SaintDirEntry[],
  pageNum: number,
  pageSize: number,
  requestUrl: string,
  env: EdgeEnv
): Promise<{ total: number; items: Array<[string, string]> }> {
  const total = entries.reduce((sum, e) => sum + e[3], 0);
  const startOffset = (pageNum - 1) * pageSize;
  const endOffset = startOffset + pageSize;
  const tasks: Array<{ e: SaintDirEntry; p: number; sliceStart: number; sliceEnd: number }> = [];

  let cursor = 0;
  for (const e of entries) {
    const eStart = cursor;
    const eEnd = cursor + e[3];
    cursor = eEnd;
    if (eEnd <= startOffset || eStart >= endOffset) continue;
    const localStart = Math.max(0, startOffset - eStart);
    const localEnd = Math.min(e[3], endOffset - eStart);
    const firstP = Math.floor(localStart / pageSize) + 1;
    const lastP = Math.floor(Math.max(localStart, localEnd - 1) / pageSize) + 1;
    for (let p = firstP; p <= lastP; p++) {
      const pOffset = (p - 1) * pageSize;
      tasks.push({
        e,
        p,
        sliceStart: Math.max(0, localStart - pOffset),
        sliceEnd: Math.min(pageSize, localEnd - pOffset),
      });
    }
  }

  const loaded = await Promise.all(tasks.map((t) => loadSaintAuthorPage(t.e[2], t.p, requestUrl, env)));
  const seen = new Set<string>();
  const items: Array<[string, string]> = [];
  loaded.forEach((rows, idx) => {
    const { sliceStart, sliceEnd } = tasks[idx];
    for (const row of rows.slice(sliceStart, sliceEnd)) {
      if (!seen.has(row[0])) {
        seen.add(row[0]);
        items.push(row);
      }
    }
  });
  return { total, items };
}

export async function loadEpicChapterList(
  granthaId: string,
  sectionSlug: string | undefined,
  requestUrl: string,
  env: EdgeEnv
): Promise<EpicChapterSummary[]> {
  let list = CHAPTER_LIST_LRU.get(granthaId);
  if (!list) {
    list = (await fetchEdgeJson<EpicChapterSummary[]>(
      `/data/edge/chapters/${encodeURIComponent(granthaId)}/list.json`,
      requestUrl,
      env
    )) || [];
    setBounded(CHAPTER_LIST_LRU, granthaId, list, 6);
  }
  return sectionSlug ? list.filter((c) => c.id.startsWith(`${sectionSlug}-`)) : list;
}

export async function loadEpicChapterSnippet(
  granthaId: string,
  normalizedChapterId: string,
  rawChapterId: string,
  requestUrl: string,
  env: EdgeEnv
): Promise<ChapterSnippet | null> {
  for (const chId of [normalizedChapterId, rawChapterId]) {
    if (!chId) continue;
    const sHex = fnv1aHex(chId.toLowerCase(), 8);
    const cacheKey = `${granthaId}:${sHex}`;
    let shard = CHAPTER_SHARD_LRU.get(cacheKey);
    if (!shard) {
      shard = (await fetchEdgeJson<Record<string, ChapterSnippet>>(
        `/data/edge/chapters/${encodeURIComponent(granthaId)}/${sHex}.json`,
        requestUrl,
        env
      )) || {};
      setBounded(CHAPTER_SHARD_LRU, cacheKey, shard, 12);
    }
    if (shard[chId]) return shard[chId];
  }
  return null;
}

export async function loadRagasMeta(requestUrl: string, env: EdgeEnv): Promise<RagaMetaPayload> {
  if (RAGAS_META_CACHE) return RAGAS_META_CACHE;
  const raw = (await fetchEdgeJson<Array<[string, string, number]>>('/data/edge/ragas/meta.json', requestUrl, env)) || [];
  const nameToSlug: Record<string, string> = {};
  for (const [slug, name] of raw) {
    if (name) nameToSlug[name.trim().toLowerCase()] = slug;
  }
  RAGAS_META_CACHE = { entries: raw, nameToSlug };
  return RAGAS_META_CACHE;
}

export async function loadRagaDetail(
  rSlug: string,
  requestUrl: string,
  env: EdgeEnv
): Promise<{ name: string; padas: string[] } | null> {
  if (!rSlug) return null;
  const sHex = fnv1aHex(rSlug.toLowerCase(), 16);
  let shard = RAGA_SHARD_LRU.get(sHex);
  if (!shard) {
    shard = (await fetchEdgeJson<Record<string, { name: string; padas: string[] }>>(
      `/data/edge/ragas/${sHex}.json`,
      requestUrl,
      env
    )) || {};
    setBounded(RAGA_SHARD_LRU, sHex, shard, 8);
  }
  return shard[rSlug] || null;
}

export async function loadThemesMeta(requestUrl: string, env: EdgeEnv): Promise<Record<string, ThemeMetaEntry>> {
  if (THEMES_META_CACHE) return THEMES_META_CACHE;
  const list = (await fetchEdgeJson<ThemeMetaEntry[]>('/data/edge/themes/meta.json', requestUrl, env)) || [];
  const map: Record<string, ThemeMetaEntry> = {};
  for (const item of list) {
    if (item?.slug) map[item.slug] = item;
  }
  THEMES_META_CACHE = map;
  return map;
}

export async function loadThemeItem(tSlug: string, requestUrl: string, env: EdgeEnv): Promise<ThemeHubEntry | null> {
  const cached = THEME_ITEM_LRU.get(tSlug);
  if (cached) return cached;
  const data = await fetchEdgeJson<ThemeHubEntry>(
    `/data/edge/themes/items/${encodeURIComponent(tSlug)}.json`,
    requestUrl,
    env
  );
  if (data) setBounded(THEME_ITEM_LRU, tSlug, data, 10);
  return data;
}

export async function loadPadThemes(padSlug: string, requestUrl: string, env: EdgeEnv): Promise<ThemeTag[]> {
  if (!padSlug) return [];
  const sHex = fnv1aHex(padSlug.toLowerCase(), 32);
  let shard = PAD_THEME_LRU.get(sHex);
  if (!shard) {
    shard = (await fetchEdgeJson<Record<string, ThemeTag[]>>(
      `/data/edge/themes/pad-map/${sHex}.json`,
      requestUrl,
      env
    )) || {};
    setBounded(PAD_THEME_LRU, sHex, shard, 12);
  }
  return shard[padSlug] || [];
}

export async function loadRitualEntry(
  slug: string,
  requestUrl: string,
  env: EdgeEnv
): Promise<{ item: any; meta: RitualMeta | null } | null> {
  const hex = fnv1aHex(slug, 16);
  let shard = RITUAL_SHARD_LRU.get(hex);
  if (!shard) {
    shard = (await fetchEdgeJson<Record<string, { item: any; meta: RitualMeta | null }>>(
      `/data/edge/rituals/${hex}.json`,
      requestUrl,
      env
    )) || {};
    setBounded(RITUAL_SHARD_LRU, hex, shard, 8);
  }
  return shard[slug] || null;
}

export async function loadPlaceEntry(
  slug: string,
  requestUrl: string,
  env: EdgeEnv
): Promise<{ item: any; meta: PlaceMeta | null } | null> {
  const hex = fnv1aHex(slug, 8);
  let shard = PLACE_SHARD_LRU.get(hex);
  if (!shard) {
    shard = (await fetchEdgeJson<Record<string, { item: any; meta: PlaceMeta | null }>>(
      `/data/edge/places/${hex}.json`,
      requestUrl,
      env
    )) || {};
    setBounded(PLACE_SHARD_LRU, hex, shard, 8);
  }
  return shard[slug] || null;
}

export async function loadStoryEntry(slug: string, requestUrl: string, env: EdgeEnv): Promise<any | null> {
  const hex = fnv1aHex(slug, 16);
  let shard = STORY_SHARD_LRU.get(hex);
  if (!shard) {
    shard = (await fetchEdgeJson<Record<string, any>>(`/data/edge/stories/${hex}.json`, requestUrl, env)) || {};
    setBounded(STORY_SHARD_LRU, hex, shard, 8);
  }
  return shard[slug] || null;
}

export async function loadBioEntry(slug: string, requestUrl: string, env: EdgeEnv): Promise<any | null> {
  const hex = fnv1aHex(slug, 8);
  let shard = BIO_SHARD_LRU.get(hex);
  if (!shard) {
    shard = (await fetchEdgeJson<Record<string, any>>(`/data/edge/bios/${hex}.json`, requestUrl, env)) || {};
    setBounded(BIO_SHARD_LRU, hex, shard, 8);
  }
  return shard[slug] || null;
}

export async function loadBioKeys(requestUrl: string, env: EdgeEnv): Promise<Array<{ slug: string; id: string }>> {
  if (BIO_KEYS_CACHE) return BIO_KEYS_CACHE;
  BIO_KEYS_CACHE = (await fetchEdgeJson<Array<{ slug: string; id: string }>>('/data/edge/bios/keys.json', requestUrl, env)) || [];
  return BIO_KEYS_CACHE;
}
