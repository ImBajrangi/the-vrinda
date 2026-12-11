/**
 * Vrindopnisad 2.0 — Hybrid Whole-Corpus & Cross-Lingual Search Client
 *
 * 1. Queries Edge `/api/search` (Cloudflare Workers AI bge-m3 + Vectorize + bge-reranker-base
 *    + 256-shard cross-script inverted index across all 41,620+ texts).
 * 2. Caches responses in L1 RAM LRU + L2 IndexedDB (`idb-keyval`) for instant repeat lookups.
 * 3. Automatically falls back to browser-side sharded whole-corpus search (`/data/search/shards/*.json`)
 *    when Edge `/api/search` is unavailable (e.g., local static preview or offline mode).
 */

import { get, set } from 'idb-keyval';
import edgeCacheVersionData from '../data/edgeCacheVersion.json';
import {
  extractSearchTokens,
  fnv1aHex,
  getSearchTokenWeight,
  matchesSearchScope,
  normalizeSearchText,
  scoreCandidateTextMatch,
} from '../utils/searchPhonetics';

export interface UniversalSearchHit {
  type: 'p' | 'e' | 'c' | 's' | 'g' | 'b' | 'l' | 'r' | 'k' | 'd' | 'w';
  id: string;
  title: string;
  sub: string;
  collection: string;
  route: string;
  excerpt: string;
  score: number;
  matchedBy: 'exact' | 'phonetic' | 'semantic' | 'hybrid';
}

export interface UniversalSearchResponse {
  query: string;
  scope: string;
  total: number;
  mode: string;
  results: UniversalSearchHit[];
}

type ShardData = Record<string, number[]>;
type CompactDocTuple = [string, string, string, string, string, string, string];

const INDEX_VERSION: string = (edgeCacheVersionData as any)?.v || 'v1';
const MEMORY_CACHE = new Map<string, UniversalSearchResponse>();
const MAX_MEMORY_CACHE = 80;
const CLIENT_SHARD_CACHE = new Map<string, ShardData>();
const CLIENT_CHUNK_CACHE = new Map<number, CompactDocTuple[]>();
const DOC_CHUNK_SIZE = 2048;

function setBounded<K, V>(map: Map<K, V>, key: K, value: V, max: number) {
  if (map.has(key)) map.delete(key);
  map.set(key, value);
  if (map.size > max) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
}

async function fetchJsonCached<T>(url: string, signal?: AbortSignal): Promise<T | null> {
  try {
    const res = await fetch(url, { signal });
    if (!res.ok) return null;
    const ctype = (res.headers.get('Content-Type') || '').toLowerCase();
    if (!ctype.includes('json') && !ctype.includes('javascript')) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function loadClientShard(hex: string, signal?: AbortSignal): Promise<ShardData | null> {
  const cached = CLIENT_SHARD_CACHE.get(hex);
  if (cached) return cached;
  const data = await fetchJsonCached<ShardData>(`/data/search/shards/${hex}.json`, signal);
  if (data && typeof data === 'object') {
    setBounded(CLIENT_SHARD_CACHE, hex, data, 32);
    return data;
  }
  return null;
}

async function loadClientDocChunk(chunkIdx: number, signal?: AbortSignal): Promise<CompactDocTuple[] | null> {
  const cached = CLIENT_CHUNK_CACHE.get(chunkIdx);
  if (cached) return cached;
  const data = await fetchJsonCached<CompactDocTuple[]>(
    `/data/search/docs-${String(chunkIdx).padStart(2, '0')}.json`,
    signal
  );
  if (Array.isArray(data)) {
    setBounded(CLIENT_CHUNK_CACHE, chunkIdx, data, 8);
    return data;
  }
  return null;
}

async function fallbackClientShardSearch(
  rawQuery: string,
  scope: string,
  limit: number,
  signal?: AbortSignal
): Promise<UniversalSearchResponse> {
  const tokens = extractSearchTokens(rawQuery, { isQuery: true, maxTokens: 40 });
  const shardHexes = Array.from(new Set(tokens.map((t) => fnv1aHex(t, 256)))).slice(0, 16);
  if (shardHexes.length === 0) {
    return { query: rawQuery, scope, total: 0, mode: 'offline-shards', results: [] };
  }

  const shards = await Promise.all(shardHexes.map((h) => loadClientShard(h, signal)));
  const docScores = new Map<number, { score: number; titleHits: number; exactHits: number; hitTokens: Set<string> }>();

  for (const tok of tokens) {
    const hex = fnv1aHex(tok, 256);
    const sIdx = shardHexes.indexOf(hex);
    const shard = sIdx >= 0 ? shards[sIdx] : null;
    const postings = shard?.[tok];
    if (!Array.isArray(postings)) continue;

    const weight = getSearchTokenWeight(tok);
    const isExact = !tok.includes(':');
    for (const packed of postings) {
      const docId = packed >>> 1;
      const inTitle = (packed & 1) === 1;
      let rec = docScores.get(docId);
      if (!rec) {
        rec = { score: 0, titleHits: 0, exactHits: 0, hitTokens: new Set() };
        docScores.set(docId, rec);
      }
      if (!rec.hitTokens.has(tok)) {
        rec.hitTokens.add(tok);
        rec.score += weight + (inTitle ? 4.0 : 0);
        if (inTitle) rec.titleHits += 1;
        if (isExact) rec.exactHits += 1;
      }
    }
  }

  const topDocIds = Array.from(docScores.entries())
    .map(([docId, st]) => ({
      docId,
      score: st.score + st.exactHits * 4.5 + st.titleHits * 3.5 + (st.hitTokens.size >= 2 ? st.hitTokens.size * 2.5 : 0),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, scope === 'all' ? 96 : 160);

  if (topDocIds.length === 0) {
    return { query: rawQuery, scope, total: 0, mode: 'offline-shards', results: [] };
  }

  // Always retain chunk 0 & chunk 1 when matched so rituals/places/stories/saints/granthas are never starved by bulk verses.
  const rawChunks = Array.from(new Set(topDocIds.map((x) => Math.floor(x.docId / DOC_CHUNK_SIZE))));
  const prioritizedChunks = [
    ...rawChunks.filter((c) => c <= 1),
    ...rawChunks.filter((c) => c > 1),
  ].slice(0, 8);
  const chunkMap = new Map<number, CompactDocTuple[]>();
  await Promise.all(
    prioritizedChunks.map(async (ci) => {
      const c = await loadClientDocChunk(ci, signal);
      if (c) chunkMap.set(ci, c);
    })
  );

  const results: UniversalSearchHit[] = [];
  const seenTitles = new Set<string>();

  for (const cand of topDocIds) {
    const chunk = chunkMap.get(Math.floor(cand.docId / DOC_CHUNK_SIZE));
    const tup = chunk?.[cand.docId % DOC_CHUNK_SIZE];
    if (!tup) continue;
    const [type, id, title, sub, collection, route, excerpt] = tup;
    if (!matchesSearchScope(type, scope)) continue;

    const { boost, matchedBy } = scoreCandidateTextMatch(rawQuery, title, sub, `${id.replace(/-/g, ' ')} ${excerpt}`, false, true);

    const titleKey = `${type}:${normalizeSearchText(title).replace(/\s+/g, '')}`;
    if (seenTitles.has(titleKey) && type !== 'e') continue;
    seenTitles.add(titleKey);

    results.push({
      type: type as UniversalSearchHit['type'],
      id,
      title,
      sub,
      collection,
      route,
      excerpt,
      score: Number((cand.score * 0.9 + boost * 1.4).toFixed(2)),
      matchedBy,
    });
  }

  results.sort((a, b) => b.score - a.score);
  const trimmed = results.slice(0, limit);
  return {
    query: rawQuery,
    scope,
    total: trimmed.length,
    mode: 'offline-shards',
    results: trimmed,
  };
}

export async function queryUniversalSearch(
  rawQuery: string,
  scope = 'all',
  limit = 32,
  signal?: AbortSignal
): Promise<UniversalSearchResponse> {
  const q = rawQuery.trim();
  const normKey = normalizeSearchText(q) || q.toLowerCase();
  if (normKey.length < 2 && !(normKey.length === 1 && /[\u0900-\u097F]/.test(normKey))) {
    return { query: q, scope, total: 0, mode: 'idle', results: [] };
  }

  const cacheKey = `${INDEX_VERSION}:${scope}:${limit}:${normKey}`;
  const mem = MEMORY_CACHE.get(cacheKey);
  if (mem) return mem;

  // L2: IndexedDB cached search results
  const idbKey = `vrind_search_${cacheKey}`;
  try {
    const idbHit = await get<{ ts: number; data: UniversalSearchResponse }>(idbKey);
    if (idbHit && Date.now() - idbHit.ts < 30 * 60 * 1000 && Array.isArray(idbHit.data?.results)) {
      setBounded(MEMORY_CACHE, cacheKey, idbHit.data, MAX_MEMORY_CACHE);
      return idbHit.data;
    }
  } catch {}

  // L3: Try Edge AI Hybrid Search API first
  try {
    const res = await fetch(
      `/api/search?q=${encodeURIComponent(q)}&type=${encodeURIComponent(scope)}&limit=${limit}`,
      { signal }
    );
    const ctype = (res.headers.get('Content-Type') || '').toLowerCase();
    if (res.ok && ctype.includes('application/json')) {
      const json = (await res.json()) as UniversalSearchResponse;
      if (json && Array.isArray(json.results)) {
        setBounded(MEMORY_CACHE, cacheKey, json, MAX_MEMORY_CACHE);
        if (json.results.length > 0) {
          set(idbKey, { ts: Date.now(), data: json }).catch(() => {});
        }
        return json;
      }
    }
  } catch (err: any) {
    if (err?.name === 'AbortError') throw err;
  }

  // L4: Browser-side Whole-Corpus Sharded Fallback (for static preview / offline resilience)
  const fallback = await fallbackClientShardSearch(q, scope, limit, signal);
  setBounded(MEMORY_CACHE, cacheKey, fallback, MAX_MEMORY_CACHE);
  if (fallback.results.length > 0) {
    set(idbKey, { ts: Date.now(), data: fallback }).catch(() => {});
  }
  return fallback;
}
