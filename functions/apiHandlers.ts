/**
 * Vrindopnisad 2.0 — Edge API Handlers (/api/tts & /api/search)
 *
 * 1. /api/tts    : Gnani Vachana Text-to-Speech proxy with strict same-origin guards,
 *                  main-verse sanitization, 850-char cost ceiling, and Cloudflare KV + Edge Cache
 *                  deduplication (each verse spends Gnani tokens at most once globally).
 * 2. /api/search : Non-hardcoded Hybrid Semantic + Whole-Corpus Full-Text Search combining
 *                  Cloudflare Workers AI (bge-m3 + bge-reranker-base), Cloudflare Vectorize,
 *                  and lazy-loaded 256-shard cross-script Devanagari/Hinglish full-text search
 *                  over all 41,620+ verses, chapters, saints, granthas, and guides.
 */

import {
  extractSearchTokens,
  fnv1aHex,
  getSearchTokenWeight,
  matchesSearchScope,
  normalizeSearchText,
  scoreCandidateTextMatch,
} from '../src/utils/searchPhonetics';
import {
  DEFAULT_R2_QUOTA,
  dispatchNewPdfIndexingHooks,
  enforceR2StorageBudget,
  getR2QuotaSnapshot,
  handleR2QuotaStatsApi,
  loadCanonicalPdfMap,
  registerGeneratedPdfForIndexing,
  renderLiveBooksSitemapXml,
  renderLivePdfAtomFeedXml,
  toPublicPdfUrl,
  type CanonicalPdfEntry,
  type R2ListResultLike,
} from './r2PdfIndexAndQuota';

export {
  DEFAULT_R2_QUOTA,
  enforceR2StorageBudget,
  getR2QuotaSnapshot,
  handleR2QuotaStatsApi,
  loadCanonicalPdfMap,
  renderLiveBooksSitemapXml,
  renderLivePdfAtomFeedXml,
  toPublicPdfUrl,
  type CanonicalPdfEntry,
};

export interface EdgeExecutionContext {
  waitUntil: (promise: Promise<any>) => void;
}

export interface R2ObjectHeadLike {
  size?: number;
  range?: { offset: number; length: number };
  httpMetadata?: { contentType?: string; cacheControl?: string };
  customMetadata?: Record<string, string>;
  httpEtag?: string;
}

export interface R2ObjectBodyLike extends R2ObjectHeadLike {
  body: ReadableStream<Uint8Array>;
  arrayBuffer: () => Promise<ArrayBuffer>;
}

export interface R2BucketLike {
  get: (key: string, options?: { range?: Headers | { offset?: number; length?: number; suffix?: number } }) => Promise<R2ObjectBodyLike | null>;
  head?: (key: string) => Promise<R2ObjectHeadLike | null>;
  put: (
    key: string,
    value: ReadableStream<Uint8Array> | ArrayBuffer | ArrayBufferView | string,
    options?: { httpMetadata?: { contentType?: string; cacheControl?: string }; customMetadata?: Record<string, string> }
  ) => Promise<unknown>;
  list?: (options?: { prefix?: string; limit?: number; cursor?: string; include?: Array<'httpMetadata' | 'customMetadata'> }) => Promise<R2ListResultLike>;
  delete?: (keys: string | string[]) => Promise<void>;
}

export interface EdgeEnv {
  GROQ_API_KEY?: string;
  VITE_GROQ_API_KEY?: string;
  GNANI_API_KEY?: string;
  GOOGLE_INDEXING_SA_JSON?: string;
  SUPABASE_URL?: string;
  VITE_SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  VITE_SUPABASE_ANON_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  TTS_CACHE?: {
    get: (key: string, options?: { type: 'arrayBuffer' | 'text' }) => Promise<any>;
    put: (key: string, value: ArrayBuffer | string, options?: { metadata?: Record<string, any> }) => Promise<void>;
  };
  VRIND_R2?: R2BucketLike;
  vrindopnishad_media?: R2BucketLike;
  AI?: {
    run: (model: string, input: any) => Promise<any>;
  };
  VECTORIZE?: {
    query: (vector: number[], options?: { topK?: number; returnMetadata?: 'all' | 'indexed' | 'none' }) => Promise<{
      matches?: Array<{ id: string; score: number; metadata?: Record<string, any> }>;
    }>;
  };
  ASSETS?: {
    fetch: (input: RequestInfo | URL) => Promise<Response>;
  };
}

const MAX_TTS_CHARS = 850;
const GNANI_ENDPOINT = 'https://api.vachana.ai/api/v1/tts/inference';

const ALLOWED_V30_VOICES = new Set([
  'Shivani', 'Avinash', 'Lakshmi', 'Kalpana', 'Prakash', 'Shubham',
  'Devansh', 'Yashraj', 'Chetana', 'Vasudha', 'Riyaa', 'Tarika', 'Harshad',
]);
const ALLOWED_V25_VOICES = new Set([
  'Nalini', 'Bhavna', 'Chitra', 'Ambuja', 'Deepak', 'Omkar', 'Roopesh', 'Vikrant',
]);

function getAllowedOriginHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get('Origin') || '';
  const allowOrigin =
    origin &&
    /^https?:\/\/(?:(?:bhav|path)\.)?vrindopnishad\.in$|^https?:\/\/[a-z0-9-]+\.the-vrinda\.pages\.dev$|^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(
      origin
    )
      ? origin
      : 'https://path.vrindopnishad.in';

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'X-Robots-Tag': 'noindex, nofollow',
    Vary: 'Origin',
  };
}

function isTrustedCaller(request: Request): boolean {
  const origin = request.headers.get('Origin') || '';
  const referer = request.headers.get('Referer') || '';
  const secFetchSite = request.headers.get('Sec-Fetch-Site') || '';

  if (secFetchSite === 'same-origin' || secFetchSite === 'same-site') return true;
  const hostPattern =
    /^https?:\/\/(?:(?:bhav|path)\.)?vrindopnishad\.in(?:\/|$)|^https?:\/\/[a-z0-9-]+\.the-vrinda\.pages\.dev(?:\/|$)|^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?(?:\/|$)/i;
  if (origin && hostPattern.test(origin)) return true;
  if (referer && hostPattern.test(referer)) return true;
  // Reject anonymous cross-site API callers that try to burn TTS tokens remotely
  return !origin && !referer && secFetchSite === '';
}

function sanitizeTtsInput(raw: string): string {
  const cleaned = String(raw || '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\|\|\s*[०-९\d]+\s*\|\|/g, '')
    .replace(/॥\s*[०-९\d]+\s*॥/g, '')
    .replace(/\[\s*[०-९\d]+\s*\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length <= MAX_TTS_CHARS) return cleaned;
  const sliced = cleaned.slice(0, MAX_TTS_CHARS);
  const stop = Math.max(sliced.lastIndexOf('॥'), sliced.lastIndexOf('।'), sliced.lastIndexOf(' '));
  return (stop > MAX_TTS_CHARS * 0.5 ? sliced.slice(0, stop + 1) : sliced).trim();
}

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf))
    .slice(0, 16)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function decodeBase64ToBytes(b64: string): Uint8Array {
  const clean = b64.includes(',') ? b64.split(',').pop() || '' : b64;
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function invokeGnaniUpstream(
  apiKey: string,
  text: string,
  model: string,
  voice: string
): Promise<{ ok: true; audio: ArrayBuffer; contentType: string } | { ok: false; status: number; detail: string }> {
  const payload: Record<string, any> = {
    text,
    model,
    voice,
    language: 'hi-IN',
    audio_config: {
      sample_rate: 24000,
      encoding: 'linear_pcm',
      num_channels: 1,
      sample_width: 2,
      container: 'mp3',
      bitrate: '96k',
    },
  };
  if (model === 'timbre-v2.5') {
    payload.speed = 0.94;
  }

  const upstream = await fetch(GNANI_ENDPOINT, {
    method: 'POST',
    headers: {
      'X-API-Key-ID': apiKey,
      'Content-Type': 'application/json',
      'X-API-Request-ID': crypto.randomUUID(),
    },
    body: JSON.stringify(payload),
  });

  if (!upstream.ok) {
    const detail = await upstream.text().catch(() => '');
    return { ok: false, status: upstream.status, detail: detail.slice(0, 260) };
  }

  const ctype = (upstream.headers.get('Content-Type') || '').toLowerCase();
  if (ctype.includes('application/json')) {
    const data: any = await upstream.json().catch(() => null);
    const b64 = data?.audio || data?.audio_content || data?.audioContent || (typeof data?.data === 'string' ? data.data : '');
    if (!b64) {
      return {
        ok: false,
        status: Number(data?.status_code) || 502,
        detail: String(data?.message || 'Empty audio payload from Gnani API'),
      };
    }
    const bytes = decodeBase64ToBytes(b64);
    return { ok: true, audio: bytes.buffer as ArrayBuffer, contentType: 'audio/mpeg' };
  }

  const audio = await upstream.arrayBuffer();
  if (audio.byteLength < 64) {
    return { ok: false, status: 502, detail: 'Gnani upstream returned empty audio buffer' };
  }
  const detectedType = ctype.includes('wav') ? 'audio/wav' : 'audio/mpeg';
  return { ok: true, audio, contentType: detectedType };
}

export async function handleTtsApi(
  request: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const cors = getAllowedOriginHeaders(request);

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors });
  }
  if (request.method !== 'POST') {
    return Response.json({ error: 'Method not allowed' }, { status: 405, headers: { ...cors, 'Cache-Control': 'no-store' } });
  }
  if (!isTrustedCaller(request)) {
    return Response.json({ error: 'Forbidden origin' }, { status: 403, headers: { ...cors, 'Cache-Control': 'no-store' } });
  }

  let body: { text?: string; model?: string; voice?: string; padId?: string };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON' }, { status: 400, headers: { ...cors, 'Cache-Control': 'no-store' } });
  }

  const cleanText = sanitizeTtsInput(body?.text || '');
  if (!cleanText || cleanText.length < 2) {
    return Response.json({ error: 'Verse text required' }, { status: 400, headers: { ...cors, 'Cache-Control': 'no-store' } });
  }

  let model = body?.model === 'timbre-v2.5' ? 'timbre-v2.5' : 'timbre-v3.0';
  let voice =
    model === 'timbre-v2.5'
      ? ALLOWED_V25_VOICES.has(String(body?.voice || ''))
        ? String(body?.voice)
        : 'Nalini'
      : ALLOWED_V30_VOICES.has(String(body?.voice || ''))
      ? String(body?.voice)
      : 'Shivani';

  const hash = await sha256Hex(`gnani:v1:${model}:${voice}:${cleanText}`);
  const kvKey = `tts:${hash}`;
  const edgeCacheReq = new Request(`https://cache.vrindopnishad.internal/tts/${hash}`, { method: 'GET' });
  const cacheStorage = (typeof caches !== 'undefined' && (caches as any).default) ? ((caches as any).default as Cache) : null;

  // 1. Edge POP Cache Hit ($0 Gnani tokens)
  if (cacheStorage) {
    try {
      const hit = await cacheStorage.match(edgeCacheReq);
      if (hit) {
        const hdr = new Headers(hit.headers);
        Object.entries(cors).forEach(([k, v]) => hdr.set(k, v));
        hdr.set('X-TTS-Cache', 'EDGE-HIT');
        return new Response(hit.body, { status: 200, headers: hdr });
      }
    } catch {}
  }

  // 2. Global Cloudflare R2 Bucket Hit (Unlimited audio cache, $0 egress)
  const r2Bucket = env.VRIND_R2 || env.vrindopnishad_media;
  const r2TtsKey = `tts/${hash}.mp3`;
  if (r2Bucket) {
    try {
      const r2Obj = await r2Bucket.get(r2TtsKey);
      if (r2Obj) {
        const respHeaders: Record<string, string> = {
          ...cors,
          'Content-Type': r2Obj.httpMetadata?.contentType || 'audio/mpeg',
          'Cache-Control': r2Obj.httpMetadata?.cacheControl || 'public, max-age=31536000, immutable',
          'X-TTS-Cache': 'R2-HIT',
          'X-TTS-Hash': hash,
        };
        if (r2Obj.httpEtag) respHeaders.ETag = r2Obj.httpEtag;
        const response = new Response(r2Obj.body, { status: 200, headers: respHeaders });
        if (cacheStorage) {
          ctx.waitUntil(cacheStorage.put(edgeCacheReq, response.clone()).catch(() => {}));
        }
        return response;
      }
    } catch {}
  }

  // 3. Global Cloudflare KV Hit ($0 Gnani tokens across every edge location)
  if (env.TTS_CACHE) {
    try {
      const kvBuf = (await env.TTS_CACHE.get(kvKey, { type: 'arrayBuffer' })) as ArrayBuffer | null;
      if (kvBuf && kvBuf.byteLength > 64) {
        const respHeaders = {
          ...cors,
          'Content-Type': 'audio/mpeg',
          'Cache-Control': 'public, max-age=31536000, immutable',
          'X-TTS-Cache': 'KV-HIT',
          'X-TTS-Hash': hash,
        };
        const response = new Response(kvBuf, { status: 200, headers: respHeaders });
        if (r2Bucket) {
          ctx.waitUntil(
            r2Bucket
              .put(r2TtsKey, kvBuf, {
                httpMetadata: {
                  contentType: 'audio/mpeg',
                  cacheControl: 'public, max-age=31536000, immutable',
                },
                customMetadata: { padId: body?.padId || '', model, voice, source: 'kv-backfill' },
              })
              .catch(() => {})
          );
        }
        if (cacheStorage) {
          ctx.waitUntil(cacheStorage.put(edgeCacheReq, response.clone()).catch(() => {}));
        }
        return response;
      }
    } catch {}
  }

  // 3. Gnani API Synthesis (Cache MISS)
  const apiKey = (env.GNANI_API_KEY || '').trim();
  if (!apiKey) {
    return Response.json(
      { error: 'missing_key', fallback: 'speechSynthesis' },
      { status: 503, headers: { ...cors, 'Cache-Control': 'no-store' } }
    );
  }

  let synth = await invokeGnaniUpstream(apiKey, cleanText, model, voice);
  // Only fall back to timbre-v2.5 if validation rejected model/voice (0 tokens consumed on 400/422)
  if (!synth.ok && 'status' in synth && (synth.status === 400 || synth.status === 422) && model === 'timbre-v3.0') {
    model = 'timbre-v2.5';
    voice = 'Nalini';
    synth = await invokeGnaniUpstream(apiKey, cleanText, model, voice);
  }

  if (!synth.ok) {
    const errSynth = synth as { ok: false; status: number; detail: string };
    const quotaError =
      errSynth.status === 401 || errSynth.status === 402 || errSynth.status === 403 || errSynth.status === 429;
    return Response.json(
      {
        error: quotaError ? 'quota_exhausted' : 'upstream_error',
        status: errSynth.status,
        detail: errSynth.detail,
        fallback: 'speechSynthesis',
      },
      {
        status: quotaError ? 429 : 502,
        headers: { ...cors, 'Cache-Control': 'no-store' },
      }
    );
  }

  const outHeaders = {
    ...cors,
    'Content-Type': synth.contentType,
    'Cache-Control': 'public, max-age=31536000, immutable',
    'X-TTS-Cache': 'MISS',
    'X-TTS-Model': model,
    'X-TTS-Voice': voice,
    'X-TTS-Hash': hash,
  };
  const finalResp = new Response(synth.audio, { status: 200, headers: outHeaders });

  if (r2Bucket) {
    ctx.waitUntil(
      r2Bucket.put(r2TtsKey, synth.audio, {
        httpMetadata: {
          contentType: synth.contentType,
          cacheControl: 'public, max-age=31536000, immutable',
        },
        customMetadata: { padId: body?.padId || '', model, voice },
      }).catch(() => {})
    );
  }
  if (env.TTS_CACHE) {
    ctx.waitUntil(
      env.TTS_CACHE.put(kvKey, synth.audio, {
        metadata: { padId: body?.padId || '', model, voice, chars: cleanText.length, ts: Date.now() },
      }).catch(() => {})
    );
  }
  if (cacheStorage) {
    ctx.waitUntil(cacheStorage.put(edgeCacheReq, finalResp.clone()).catch(() => {}));
  }

  return finalResp;
}

export function isAllowedGeneratedR2Key(rawKey: string): string | null {
  const cleanKey = String(rawKey || '').trim().replace(/^\/+/, '');
  if (!cleanKey || cleanKey.includes('..') || cleanKey.includes('//')) return null;
  const ok =
    /^tts\/[a-f0-9]{16,64}\.mp3$/.test(cleanKey) ||
    /^generated\/share\/[a-z0-9._-]{1,80}\/[a-z0-9._-]{4,80}\.(webp|jpg)$/.test(cleanKey) ||
    /^generated\/pdf\/[a-z0-9._-]{1,80}\/[a-z0-9._-]{4,80}\.pdf$/.test(cleanKey) ||
    /^generated\/posters\/[a-z0-9._-]{1,90}\.(svg|webp)$/.test(cleanKey);
  return ok ? cleanKey : null;
}

function validateGeneratedArtifactBytes(cleanKey: string, bytes: Uint8Array): string | null {
  const ext = cleanKey.split('.').pop()?.toLowerCase() || '';
  if (bytes.byteLength < 64) return null;

  if (ext === 'webp') {
    if (
      bytes.byteLength >= 16 &&
      bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
      bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
    ) {
      return 'image/webp';
    }
    return null;
  }

  if (ext === 'jpg') {
    if (bytes.byteLength >= 16 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return 'image/jpeg';
    }
    return null;
  }

  if (ext === 'pdf') {
    if (
      bytes.byteLength >= 64 &&
      bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2d
    ) {
      return 'application/pdf';
    }
    return null;
  }

  if (ext === 'mp3') {
    const isId3 = bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33;
    const isMpegFrame = bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0;
    return isId3 || isMpegFrame ? 'audio/mpeg' : null;
  }

  if (ext === 'svg') {
    const text = new TextDecoder().decode(bytes.subarray(0, Math.min(bytes.byteLength, 2048))).trimStart();
    if (!text.startsWith('<svg') && !text.startsWith('<?xml')) return null;
    if (/<script\b|on\w+\s*=/i.test(text)) return null;
    return 'image/svg+xml; charset=UTF-8';
  }

  return null;
}

const recentR2WriteTimestamps = new Map<string, number>();

/**
 * Direct Same-Origin Edge Cache Writer (`/api/r2-cache`):
 * Allows client-generated WebP/JPG share art, compiled PDF books, and TTS audio
 * to persist once into `VRIND_R2` after magic-byte & size validation, deduplicated
 * via `r2Bucket.head(key)` so repeat generations globally serve at $0 CPU cost.
 */
export async function handleR2ArtifactCacheApi(
  request: Request,
  env: EdgeEnv,
  ctx?: EdgeExecutionContext
): Promise<Response> {
  const cors = {
    ...getAllowedOriginHeaders(request),
    'Access-Control-Allow-Methods': 'GET, HEAD, PUT, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Cache-Key, X-Pdf-Title, X-Pdf-Author, X-Pdf-Source-Url, X-Pdf-Canonical',
  };

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors });
  }

  const url = new URL(request.url);
  const rawKey = request.headers.get('X-Cache-Key') || url.searchParams.get('key') || '';
  const cleanKey = isAllowedGeneratedR2Key(rawKey);
  if (!cleanKey) {
    return Response.json(
      { error: 'Invalid or unsupported cache key' },
      { status: 400, headers: { ...cors, 'Cache-Control': 'no-store' } }
    );
  }

  if (request.method === 'GET' || request.method === 'HEAD') {
    const isProbe = url.searchParams.get('probe') === '1';
    const popCache =
      request.method === 'GET' && !request.headers.get('range') && typeof caches !== 'undefined' && (caches as any).default
        ? ((caches as any).default as Cache)
        : null;
    const popKey = popCache ? new Request(`https://cache.vrindopnishad.internal/r2-artifact/${cleanKey}`, { method: 'GET' }) : null;

    if (popCache && popKey) {
      try {
        const popHit = await popCache.match(popKey);
        if (popHit) {
          const hdr = new Headers(popHit.headers);
          Object.entries(cors).forEach(([k, v]) => hdr.set(k, v));
          hdr.set('X-R2-Cache', 'EDGE-HIT');
          return new Response(popHit.body, { status: 200, headers: hdr });
        }
      } catch {}
    }

    const hit = await tryServeFromR2(env, cleanKey, request);
    if (!hit) {
      // Quiet 204/JSON probe avoids noisy 404 console errors in browsers on normal cache misses
      if (isProbe) {
        return new Response(null, {
          status: 204,
          headers: { ...cors, 'X-R2-Cache': 'MISS', 'Cache-Control': 'no-store' },
        });
      }
      return Response.json(
        { found: false },
        { status: 404, headers: { ...cors, 'X-R2-Cache': 'MISS', 'Cache-Control': 'no-store' } }
      );
    }
    const hdr = new Headers(hit.headers);
    Object.entries(cors).forEach(([k, v]) => hdr.set(k, v));
    hdr.set('X-R2-Cache', 'R2-HIT');
    const outRes = new Response(hit.body, { status: hit.status, headers: hdr });
    if (popCache && popKey && outRes.status === 200) {
      try {
        await popCache.put(popKey, outRes.clone());
      } catch {}
    }
    return outRes;
  }

  if (request.method !== 'PUT' && request.method !== 'POST') {
    return Response.json(
      { error: 'Method not allowed' },
      { status: 405, headers: { ...cors, 'Cache-Control': 'no-store' } }
    );
  }

  if (!isTrustedCaller(request)) {
    return Response.json(
      { error: 'Forbidden origin' },
      { status: 403, headers: { ...cors, 'Cache-Control': 'no-store' } }
    );
  }

  const r2Bucket = env?.VRIND_R2 || env?.vrindopnishad_media;
  if (!r2Bucket) {
    return Response.json(
      { error: 'R2 storage bucket (VRIND_R2) is unbound' },
      { status: 503, headers: { ...cors, 'Cache-Control': 'no-store' } }
    );
  }

  const isPdf = cleanKey.endsWith('.pdf');
  const isAudio = cleanKey.endsWith('.mp3');
  const maxBytes = isPdf ? 15 * 1024 * 1024 : isAudio ? 8 * 1024 * 1024 : 5 * 1024 * 1024;
  const declaredLen = Number(request.headers.get('Content-Length') || '0');
  if (Number.isFinite(declaredLen) && declaredLen > maxBytes) {
    return Response.json(
      { error: `Payload exceeds maximum ${maxBytes} bytes` },
      { status: 413, headers: { ...cors, 'Cache-Control': 'no-store' } }
    );
  }

  // Deduplicate rapid in-isolate writes on identical immutable keys
  const now = Date.now();
  const prevTs = recentR2WriteTimestamps.get(cleanKey);
  if (prevTs && now - prevTs < 30_000) {
    return Response.json(
      { ok: true, status: 'already_cached', key: cleanKey, url: `/r2/${cleanKey}` },
      { status: 200, headers: { ...cors, 'Cache-Control': 'no-store' } }
    );
  }

  // Check authoritative R2 metadata BEFORE reading stream or rewriting
  if (r2Bucket.head) {
    try {
      const existing = await r2Bucket.head(cleanKey);
      if (existing) {
        recentR2WriteTimestamps.set(cleanKey, now);
        return Response.json(
          { ok: true, status: 'already_cached', key: cleanKey, url: `/r2/${cleanKey}` },
          { status: 200, headers: { ...cors, 'Cache-Control': 'no-store' } }
        );
      }
    } catch {}
  } else {
    try {
      const existing = await r2Bucket.get(cleanKey);
      if (existing) {
        recentR2WriteTimestamps.set(cleanKey, now);
        return Response.json(
          { ok: true, status: 'already_cached', key: cleanKey, url: `/r2/${cleanKey}` },
          { status: 200, headers: { ...cors, 'Cache-Control': 'no-store' } }
        );
      }
    } catch {}
  }

  const buf = await request.arrayBuffer().catch(() => null);
  if (!buf || buf.byteLength < 64 || buf.byteLength > maxBytes) {
    return Response.json(
      { error: 'Invalid or oversized artifact payload' },
      { status: buf && buf.byteLength > maxBytes ? 413 : 400, headers: { ...cors, 'Cache-Control': 'no-store' } }
    );
  }

  const bytes = new Uint8Array(buf);
  const contentType = validateGeneratedArtifactBytes(cleanKey, bytes);
  if (!contentType) {
    return Response.json(
      { error: 'Artifact binary signature does not match key extension' },
      { status: 422, headers: { ...cors, 'Cache-Control': 'no-store' } }
    );
  }

  // Enforce strict < 10.00 GB monthly R2 storage ceiling BEFORE persisting new object
  if (r2Bucket.list) {
    const quotaCheck = await enforceR2StorageBudget(r2Bucket, buf.byteLength);
    if (!quotaCheck.allowed) {
      return Response.json(
        {
          error: 'R2 10GB free-tier budget ceiling reached; keeping core repository safe.',
          totalBytes: quotaCheck.snapshot.totalBytes,
          limitBytes: DEFAULT_R2_QUOTA.hardWriteLimitBytes,
        },
        { status: 507, headers: { ...cors, 'Cache-Control': 'no-store' } }
      );
    }
  }

  const decodeHeaderSafe = (raw: string | null, maxLen: number): string => {
    const val = (raw || '').trim();
    if (!val) return '';
    try {
      return decodeURIComponent(val).trim().slice(0, maxLen);
    } catch {
      return val.slice(0, maxLen);
    }
  };

  let pdfIndexMeta: { indexable: boolean; canonicalKey: string; slug: string } | null = null;
  const pdfTitle = decodeHeaderSafe(request.headers.get('X-Pdf-Title'), 180);
  const pdfAuthor = decodeHeaderSafe(request.headers.get('X-Pdf-Author'), 120);
  const pdfSourceUrl = decodeHeaderSafe(request.headers.get('X-Pdf-Source-Url'), 260);
  const explicitCanonical = request.headers.get('X-Pdf-Canonical') === '1';

  if (isPdf && cleanKey.startsWith('generated/pdf/')) {
    pdfIndexMeta = await registerGeneratedPdfForIndexing(r2Bucket, {
      key: cleanKey,
      bytes: buf.byteLength,
      title: pdfTitle || undefined,
      author: pdfAuthor || undefined,
      sourceUrl: pdfSourceUrl || undefined,
      explicitCanonical,
    });
  }

  await r2Bucket.put(cleanKey, buf, {
    httpMetadata: {
      contentType,
      cacheControl: 'public, max-age=31536000, immutable',
    },
    customMetadata: {
      source: 'client-generated',
      cachedAt: String(now),
      ...(pdfIndexMeta
        ? {
            indexable: pdfIndexMeta.indexable ? '1' : '0',
            canonicalKey: pdfIndexMeta.canonicalKey,
            slug: pdfIndexMeta.slug,
            ...(pdfTitle ? { title: pdfTitle } : {}),
            ...(pdfAuthor ? { author: pdfAuthor } : {}),
            ...(pdfSourceUrl ? { sourceUrl: pdfSourceUrl } : {}),
          }
        : {}),
    },
  });

  if (pdfIndexMeta?.indexable) {
    const publicUrl = toPublicPdfUrl(cleanKey);
    const hookPromise = dispatchNewPdfIndexingHooks(publicUrl, env);
    if (ctx?.waitUntil) {
      ctx.waitUntil(hookPromise);
    } else {
      void hookPromise;
    }
  } else if (r2Bucket.list) {
    const refreshQuota = getR2QuotaSnapshot(r2Bucket, true).catch(() => {});
    if (ctx?.waitUntil) ctx.waitUntil(refreshQuota);
  }

  if (recentR2WriteTimestamps.size > 512) {
    recentR2WriteTimestamps.clear();
  }
  recentR2WriteTimestamps.set(cleanKey, now);

  return Response.json(
    {
      ok: true,
      status: 'stored',
      key: cleanKey,
      url: toPublicPdfUrl(cleanKey, ''),
      bytes: buf.byteLength,
      contentType,
      ...(pdfIndexMeta
        ? {
            indexable: pdfIndexMeta.indexable,
            canonicalUrl: toPublicPdfUrl(pdfIndexMeta.canonicalKey),
          }
        : {}),
    },
    { status: 201, headers: { ...cors, 'Cache-Control': 'no-store' } }
  );
}

/**
 * Optional Cloudflare R2 Edge Media Proxy (/media/* or static asset miss fallback).
 * Zero-cost global egress when VRIND_R2 is bound; gracefully returns null when unbound or missing.
 */
export async function tryServeFromR2(
  env: EdgeEnv,
  objectKey: string,
  request?: Request
): Promise<Response | null> {
  const r2Bucket = env?.VRIND_R2 || env?.vrindopnishad_media;
  if (!r2Bucket || !objectKey) return null;
  try {
    const cleanKey = objectKey.replace(/^\/+/, '');
    if (cleanKey.startsWith('_sys/')) return null;
    const isHead = request?.method === 'HEAD';
    const hasRangeHeader = !isHead && Boolean(request?.headers?.get('range'));
    const obj: R2ObjectHeadLike | R2ObjectBodyLike | null = isHead && r2Bucket.head
      ? await r2Bucket.head(cleanKey)
      : hasRangeHeader && request
        ? await r2Bucket.get(cleanKey, { range: request.headers })
        : await r2Bucket.get(cleanKey);
    if (!obj) return null;
    const ext = cleanKey.split('.').pop()?.toLowerCase() || '';
    const inferredType =
      ext === 'pdf' ? 'application/pdf' :
      ext === 'mp3' ? 'audio/mpeg' :
      ext === 'm4a' || ext === 'mp4' ? 'audio/mp4' :
      ext === 'webm' ? 'audio/webm' :
      ext === 'ogg' || ext === 'opus' ? 'audio/ogg' :
      ext === 'wav' ? 'audio/wav' :
      ext === 'flac' ? 'audio/flac' :
      ext === 'webp' ? 'image/webp' :
      ext === 'png' ? 'image/png' :
      ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' :
      ext === 'json' ? 'application/json; charset=UTF-8' :
      ext === 'xml' ? 'application/xml; charset=UTF-8' :
      'application/octet-stream';
    const isAudioAsset = ext === 'mp3' || ext === 'm4a' || ext === 'webm' || ext === 'ogg' || ext === 'opus' || ext === 'wav' || ext === 'flac';
    const headers: Record<string, string> = {
      'Content-Type': obj.httpMetadata?.contentType || inferredType,
      'Cache-Control': obj.httpMetadata?.cacheControl || 'public, max-age=31536000, immutable',
      'CDN-Cache-Control': 'public, max-age=31536000',
      'Accept-Ranges': 'bytes',
      'X-Vrind-Storage': 'R2',
      ...(isAudioAsset ? { 'Access-Control-Allow-Origin': '*' } : {}),
    };
    if (ext === 'pdf') {
      const fileName = cleanKey.split('/').pop() || 'vrindopnishad-granth.pdf';
      const wantsDownload = request ? new URL(request.url).searchParams.get('download') === '1' : false;
      const origin = request ? new URL(request.url).origin : 'https://bhav.vrindopnishad.in';
      const isSecondaryVariant =
        obj.customMetadata?.indexable === '0' && Boolean(obj.customMetadata?.canonicalKey);
      const canonicalTarget = isSecondaryVariant
        ? String(obj.customMetadata!.canonicalKey)
        : cleanKey;
      const canonicalPdfUrl = toPublicPdfUrl(canonicalTarget, origin);
      headers['Content-Disposition'] = wantsDownload
        ? `attachment; filename="${fileName}"`
        : `inline; filename="${fileName}"`;
      headers['X-Content-Type-Options'] = 'nosniff';
      headers['Link'] = `<${canonicalPdfUrl}>; rel="canonical"`;
      headers['X-Robots-Tag'] = wantsDownload || isSecondaryVariant ? 'noindex, nofollow' : 'all';
    } else if (ext === 'webp' || ext === 'png' || ext === 'jpg' || ext === 'jpeg') {
      const origin = request ? new URL(request.url).origin : 'https://bhav.vrindopnishad.in';
      headers['X-Content-Type-Options'] = 'nosniff';
      headers['X-Robots-Tag'] = 'all, max-image-preview:large';
      headers['Link'] = `<${origin}/${cleanKey}>; rel="canonical"`;
      headers['Timing-Allow-Origin'] = '*';
    }
    if (obj.httpEtag) headers.ETag = obj.httpEtag;
    const bodyOrNull: ReadableStream<Uint8Array> | null = isHead
      ? null
      : (obj as R2ObjectBodyLike).body ?? null;
    if (hasRangeHeader && obj.range && typeof obj.size === 'number') {
      const start = obj.range.offset;
      const end = Math.min(obj.size - 1, start + obj.range.length - 1);
      headers['Content-Range'] = `bytes ${start}-${end}/${obj.size}`;
      headers['Content-Length'] = String(end - start + 1);
      return new Response(bodyOrNull, { status: 206, headers });
    }
    if (typeof obj.size === 'number') {
      headers['Content-Length'] = String(obj.size);
    }
    return new Response(bodyOrNull, { status: 200, headers });
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Hybrid Whole-Corpus + Cross-Lingual AI Search (/api/search)
// ---------------------------------------------------------------------------

type ShardData = Record<string, number[]>;
type CompactDocTuple = [string, string, string, string, string, string, string];

const SHARD_LRU = new Map<string, ShardData>();
const DOC_CHUNK_LRU = new Map<number, CompactDocTuple[]>();
const MAX_SHARD_LRU = 16;
const MAX_DOC_LRU = 6;
const DOC_CHUNK_SIZE = 2048;

function setBounded<K, V>(map: Map<K, V>, key: K, val: V, limit: number) {
  if (map.has(key)) map.delete(key);
  map.set(key, val);
  if (map.size > limit) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
}

async function fetchStaticJson(assetPath: string, requestUrl: string, env: EdgeEnv): Promise<any | null> {
  const url = new URL(assetPath, requestUrl);
  try {
    if (env.ASSETS) {
      const res = await env.ASSETS.fetch(new Request(url.toString(), { method: 'GET' }));
      if (res.ok) return await res.json();
    }
    const res = await fetch(url.toString(), { method: 'GET' });
    if (res.ok) return await res.json();
  } catch {}
  return null;
}

async function loadShard(hex: string, requestUrl: string, env: EdgeEnv): Promise<ShardData | null> {
  const cached = SHARD_LRU.get(hex);
  if (cached) return cached;
  const data = await fetchStaticJson(`/data/search/shards/${hex}.json`, requestUrl, env);
  if (data && typeof data === 'object') {
    setBounded(SHARD_LRU, hex, data as ShardData, MAX_SHARD_LRU);
    return data as ShardData;
  }
  return null;
}

async function loadDocChunk(chunkIdx: number, requestUrl: string, env: EdgeEnv): Promise<CompactDocTuple[] | null> {
  const cached = DOC_CHUNK_LRU.get(chunkIdx);
  if (cached) return cached;
  const padIdx = String(chunkIdx).padStart(2, '0');
  const data = await fetchStaticJson(`/data/search/docs-${padIdx}.json`, requestUrl, env);
  if (Array.isArray(data)) {
    setBounded(DOC_CHUNK_LRU, chunkIdx, data as CompactDocTuple[], MAX_DOC_LRU);
    return data as CompactDocTuple[];
  }
  return null;
}

export interface HybridSearchHit {
  type: string;
  id: string;
  title: string;
  sub: string;
  collection: string;
  route: string;
  excerpt: string;
  score: number;
  matchedBy: 'exact' | 'phonetic' | 'semantic' | 'hybrid';
}

export async function handleHybridSearchApi(
  request: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext,
  cacheVersion = 'v1'
): Promise<Response> {
  const cors = getAllowedOriginHeaders(request);
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors });
  }
  if (request.method !== 'GET') {
    return Response.json({ error: 'Method not allowed' }, { status: 405, headers: cors });
  }

  const url = new URL(request.url);
  const rawQuery = (url.searchParams.get('q') || '').trim();
  const scope = (url.searchParams.get('type') || 'all').toLowerCase();
  const limit = Math.min(Math.max(parseInt(url.searchParams.get('limit') || '28', 10) || 28, 1), 60);

  if (rawQuery.length < 2) {
    return Response.json(
      { query: rawQuery, scope, total: 0, mode: 'idle', results: [] },
      { status: 200, headers: { ...cors, 'Cache-Control': 'public, max-age=300' } }
    );
  }

  const cacheKeyUrl = `https://cache.vrindopnishad.internal/search/${cacheVersion}?q=${encodeURIComponent(
    rawQuery.toLowerCase()
  )}&type=${encodeURIComponent(scope)}&limit=${limit}`;
  const edgeCacheReq = new Request(cacheKeyUrl, { method: 'GET' });
  const cacheStorage = (typeof caches !== 'undefined' && (caches as any).default) ? ((caches as any).default as Cache) : null;

  if (cacheStorage) {
    try {
      const hit = await cacheStorage.match(edgeCacheReq);
      if (hit) {
        const hdr = new Headers(hit.headers);
        Object.entries(cors).forEach(([k, v]) => hdr.set(k, v));
        hdr.set('Access-Control-Allow-Origin', '*');
        hdr.set('X-Search-Cache', 'EDGE-HIT');
        return new Response(hit.body, { status: 200, headers: hdr });
      }
    } catch {}
  }

  const searchPayload = await executeHybridSearch(rawQuery, scope, limit, request.url, env);
  const mode = searchPayload.mode;

  const response = Response.json(searchPayload, {
    status: 200,
    headers: {
      ...cors,
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=1800, s-maxage=3600',
      'X-Search-Mode': mode,
    },
  });

  if (cacheStorage && searchPayload.results.length > 0) {
    ctx.waitUntil(cacheStorage.put(edgeCacheReq, response.clone()).catch(() => {}));
  }

  return response;
}

/** Execute hybrid Vectorize semantic + 256-shard lexical corpus search directly. */
export async function executeHybridSearch(
  rawQuery: string,
  scope: string,
  limit: number,
  requestUrl: string,
  env: EdgeEnv
): Promise<{ query: string; scope: string; total: number; mode: string; results: HybridSearchHit[] }> {
  const tokens = extractSearchTokens(rawQuery, { isQuery: true, maxTokens: 28 });
  const shardHexSet = Array.from(new Set(tokens.map((t) => fnv1aHex(t, 256)))).slice(0, 12);

  // Run Semantic Vectorize Query & Whole-Corpus Sharded Inverted Lookup in parallel!
  const semanticTask = (async () => {
    if (!env.AI || !env.VECTORIZE) return [];
    try {
      const embedRes = await env.AI.run('@cf/baai/bge-m3', { text: [rawQuery.slice(0, 360)] });
      const vec = embedRes?.data?.[0];
      if (!Array.isArray(vec) || vec.length === 0) return [];
      const qRes = await env.VECTORIZE.query(vec, { topK: 32, returnMetadata: 'all' });
      return qRes?.matches || [];
    } catch {
      return [];
    }
  })();

  const lexicalTask = (async () => {
    if (shardHexSet.length === 0) return [];
    const shardPayloads = await Promise.all(shardHexSet.map((h) => loadShard(h, requestUrl, env)));
    const docScores = new Map<number, { score: number; titleHits: number; exactHits: number; tokenHits: Set<string> }>();

    for (const tok of tokens) {
      const hex = fnv1aHex(tok, 256);
      const sIdx = shardHexSet.indexOf(hex);
      const shard = sIdx >= 0 ? shardPayloads[sIdx] : null;
      const postings = shard?.[tok];
      if (!Array.isArray(postings)) continue;

      const weight = getSearchTokenWeight(tok);
      const isExact = !tok.includes(':');
      for (const packed of postings) {
        const docId = packed >>> 1;
        const inTitle = (packed & 1) === 1;
        let rec = docScores.get(docId);
        if (!rec) {
          rec = { score: 0, titleHits: 0, exactHits: 0, tokenHits: new Set() };
          docScores.set(docId, rec);
        }
        if (!rec.tokenHits.has(tok)) {
          rec.tokenHits.add(tok);
          rec.score += weight + (inTitle ? 4.0 : 0);
          if (inTitle) rec.titleHits += 1;
          if (isExact) rec.exactHits += 1;
        }
      }
    }

    const topLexIds = Array.from(docScores.entries())
      .map(([docId, st]) => {
        const queryWordCount = rawQuery.trim().split(/\s+/).filter((w) => w.length >= 2).length;
        // Downweight isolated single-token consonant-skeleton collisions on multi-word natural queries
        const sparsePenalty = queryWordCount >= 3 && st.exactHits === 0 && st.tokenHits.size <= 2 ? 0.32 : 1.0;
        const rawScore =
          (st.score + st.exactHits * 5.0 + st.titleHits * 3.5 + (st.tokenHits.size >= 2 ? st.tokenHits.size * 2.5 : 0)) *
          sparsePenalty;
        return {
          docId,
          score: rawScore,
          exactHits: st.exactHits,
          matchedTokens: st.tokenHits.size,
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, scope === 'all' ? 88 : 140);

    if (topLexIds.length === 0) return [];

    // Prioritize chunks 0..1 (sections, rituals, places, saints, granthas, chapters) so bulk shloka hits don't starve entity types.
    const rawChunks = Array.from(new Set(topLexIds.map((x) => Math.floor(x.docId / DOC_CHUNK_SIZE))));
    const chunkIndices = [
      ...rawChunks.filter((c) => c <= 1),
      ...rawChunks.filter((c) => c > 1),
    ].slice(0, 6);
    const loadedChunks = new Map<number, CompactDocTuple[]>();
    await Promise.all(
      chunkIndices.map(async (ci) => {
        const c = await loadDocChunk(ci, requestUrl, env);
        if (c) loadedChunks.set(ci, c);
      })
    );

    const out: Array<{ doc: CompactDocTuple; lexScore: number; exactHits: number }> = [];
    for (const item of topLexIds) {
      const ci = Math.floor(item.docId / DOC_CHUNK_SIZE);
      const chunk = loadedChunks.get(ci);
      const tuple = chunk?.[item.docId % DOC_CHUNK_SIZE];
      if (tuple) {
        out.push({ doc: tuple, lexScore: item.score, exactHits: item.exactHits });
      }
    }
    return out;
  })();

  const [semMatches, lexMatches] = await Promise.all([semanticTask, lexicalTask]);

  // Merge candidates by canonical key (`${type}:${id}`)
  const normQuery = normalizeSearchText(rawQuery);
  const wordParts = normQuery.split(' ').filter((w) => w.length >= 2);
  const mergedMap = new Map<string, HybridSearchHit & { _sem: number; _lex: number; _rerank: number }>();

  const upsertHit = (
    type: string,
    id: string,
    title: string,
    sub: string,
    collection: string,
    route: string,
    excerpt: string,
    semScore: number,
    lexScore: number
  ) => {
    if (!matchesSearchScope(type, scope)) return;
    const key = `${type}:${id}`;
    const existing = mergedMap.get(key);
    if (existing) {
      existing._sem = Math.max(existing._sem, semScore);
      existing._lex = Math.max(existing._lex, lexScore);
      return;
    }

    const { boost: phraseBoost, matchedBy } = scoreCandidateTextMatch(
      rawQuery,
      title,
      sub,
      excerpt,
      semScore > 0,
      lexScore > 0
    );

    const isNaturalProseQuery = wordParts.length >= 3 && !/[\u0900-\u097F]/.test(rawQuery);
    const effectiveLex =
      matchedBy === 'exact'
        ? lexScore * 1.4
        : isNaturalProseQuery
        ? Math.min(lexScore, 14) * 0.45
        : lexScore * 1.15;

    const baseScore = phraseBoost + effectiveLex + semScore * 120;
    mergedMap.set(key, {
      type,
      id,
      title,
      sub,
      collection,
      route,
      excerpt,
      score: baseScore,
      matchedBy,
      _sem: semScore,
      _lex: lexScore,
      _rerank: 0,
    });
  };

  for (const lex of lexMatches) {
    const [type, id, title, sub, collection, route, excerpt] = lex.doc;
    upsertHit(type, id, title, sub, collection, route, excerpt, 0, lex.lexScore);
  }

  for (const m of semMatches) {
    const md = m.metadata || {};
    if (!md.t || !md.s) continue;
    upsertHit(
      String(md.t),
      String(md.s),
      String(md.ti || md.s),
      String(md.su || ''),
      String(md.c || ''),
      String(md.u || ''),
      String(md.ex || ''),
      Number(m.score || 0),
      0
    );
  }

  let ranked = Array.from(mergedMap.values()).sort((a, b) => b.score - a.score);

  // Optional Neural Cross-Encoder Rerank for multi-word natural-language / semantic queries
  const topHasExactTitle = ranked[0] && ranked[0].matchedBy === 'exact' && ranked[0].score >= 120;
  if (env.AI && !topHasExactTitle && ranked.length >= 2 && (wordParts.length >= 2 || rawQuery.length >= 10)) {
    const pool = ranked.slice(0, 18);
    try {
      const rr: any = await env.AI.run('@cf/baai/bge-reranker-base', {
        query: rawQuery.slice(0, 320),
        contexts: pool.map((p) => ({
          text: `${p.title} (${p.sub}). ${p.excerpt}`.slice(0, 420),
        })),
      });
      const rrItems: Array<{ id: number; score: number }> = rr?.response || rr?.data || [];
      if (Array.isArray(rrItems)) {
        for (const r of rrItems) {
          const idx = Number(r?.id);
          if (Number.isInteger(idx) && pool[idx]) {
            const rawRerank = Number(r.score || 0);
            const sig = 1 / (1 + Math.exp(-rawRerank));
            pool[idx]._rerank = sig;
            pool[idx].score += sig * 85;
            if (pool[idx]._sem > 0 && pool[idx]._lex > 0) pool[idx].matchedBy = 'hybrid';
          }
        }
        ranked = Array.from(mergedMap.values()).sort((a, b) => b.score - a.score);
      }
    } catch {}
  }

  // Deduplicate identical cleaned titles so top slots remain diverse across verses/sections
  const seenNormalizedTitles = new Set<string>();
  const finalResults: HybridSearchHit[] = [];
  for (const item of ranked) {
    const titleKey = `${item.type}:${normalizeSearchText(item.title).replace(/\s+/g, '')}`;
    if (seenNormalizedTitles.has(titleKey) && item.type !== 'e') continue;
    seenNormalizedTitles.add(titleKey);
    const { _sem, _lex, _rerank, ...clean } = item;
    finalResults.push({ ...clean, score: Number(clean.score.toFixed(2)) });
    if (finalResults.length >= limit) break;
  }

  const mode =
    semMatches.length > 0 && lexMatches.length > 0
      ? 'hybrid-vector-lexical'
      : semMatches.length > 0
      ? 'semantic-vector'
      : 'whole-text-lexical';

  return {
    query: rawQuery,
    scope,
    total: finalResults.length,
    mode,
    results: finalResults,
  };
}
