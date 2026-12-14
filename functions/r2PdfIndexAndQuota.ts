/**
 * Vrindopnisad 2.0 — Cloudflare R2 PDF SEO Indexing & <10 GB Storage Budget Governor
 *
 * Capabilities:
 *  1. Strict 10.00 GB Free-Tier Protection (`R2_FREE_TIER_BYTES = 10_000_000_000`):
 *     - Protects core sacred collections (`books/`, `audio/`, `media/`) unconditionally (never evicted).
 *     - Tracks live usage via paginated `VRIND_R2.list()` + `_sys/r2-quota.json` snapshot.
 *     - Soft watermark (`8.50 GB`) & hard write cap (`9.20 GB`) run priority LRU eviction on
 *       non-protected generated caches (`generated/share/` -> `generated/posters/` -> alternate
 *       non-canonical `generated/pdf/` -> oldest `tts/` -> oldest canonical `generated/pdf/`)
 *       down to `7.50 GB`, keeping at least 800 MB permanent free-tier safety headroom.
 *  2. Google & IndexNow Live PDF Indexability:
 *     - Deduplicates `generated/pdf/<slug>/<hash>.pdf` to one canonical SEO edition per `<slug>`,
 *       setting `X-Robots-Tag: all` + self `Link: rel="canonical"` on primary PDFs (`books/*.pdf` &
 *       canonical `generated/pdf/*`) while marking duplicate style re-renders `noindex` -> canonical.
 *     - Dynamically serves `/sitemap-books.xml` and `/feed-pdfs.xml` directly from `VRIND_R2`.
 *     - Automatically notifies IndexNow, Google WebSub (`pubsubhubbub.appspot.com`), and optional
 *       Google Indexing API (`GOOGLE_INDEXING_SA_JSON`) whenever a new canonical PDF lands in R2.
 */

export interface R2ListObjectLike {
  key: string;
  size: number;
  uploaded?: Date | string;
  httpEtag?: string;
  customMetadata?: Record<string, string>;
}

export interface R2ListResultLike {
  objects: R2ListObjectLike[];
  truncated: boolean;
  cursor?: string;
}

export interface R2BucketAdminLike {
  get: (key: string, options?: any) => Promise<{
    size?: number;
    httpMetadata?: { contentType?: string; cacheControl?: string };
    customMetadata?: Record<string, string>;
    httpEtag?: string;
    body: ReadableStream<Uint8Array> | any;
    arrayBuffer: () => Promise<ArrayBuffer>;
    text?: () => Promise<string>;
  } | null>;
  head?: (key: string) => Promise<{
    size?: number;
    httpMetadata?: { contentType?: string; cacheControl?: string };
    customMetadata?: Record<string, string>;
    httpEtag?: string;
  } | null>;
  put: (
    key: string,
    value: ReadableStream<Uint8Array> | ArrayBuffer | ArrayBufferView | string,
    options?: { httpMetadata?: { contentType?: string; cacheControl?: string }; customMetadata?: Record<string, string> }
  ) => Promise<unknown>;
  list?: (options?: { prefix?: string; limit?: number; cursor?: string; include?: Array<'httpMetadata' | 'customMetadata'> }) => Promise<R2ListResultLike>;
  delete?: (keys: string | string[]) => Promise<void>;
}

export interface QuotaThresholds {
  freeLimitBytes: number;
  hardWriteLimitBytes: number;
  softEvictTriggerBytes: number;
  evictTargetBytes: number;
  shareMaxBytes: number;
  ttsMaxBytes: number;
  pdfMaxBytes: number;
}

export const DEFAULT_R2_QUOTA: QuotaThresholds = {
  freeLimitBytes: 10_000_000_000, // 10.00 GB decimal Cloudflare R2 free tier
  hardWriteLimitBytes: 9_200_000_000, // 9.20 GB hard safety cap (>= 800 MB headroom)
  softEvictTriggerBytes: 8_500_000_000, // 8.50 GB auto-eviction trigger
  evictTargetBytes: 7_500_000_000, // 7.50 GB cleanup target
  shareMaxBytes: 2_000_000_000, // 2.00 GB cap for generated/share + generated/posters
  ttsMaxBytes: 2_500_000_000, // 2.50 GB cap for tts/*.mp3
  pdfMaxBytes: 4_500_000_000, // 4.50 GB cap for generated/pdf/*.pdf
};

export interface CanonicalPdfEntry {
  key: string;
  slug: string;
  title?: string;
  author?: string;
  sourceUrl?: string;
  bytes: number;
  updatedAt: string;
}

export interface R2QuotaSnapshot {
  updatedAt: number;
  totalBytes: number;
  objectCount: number;
  byPrefix: Record<string, { count: number; bytes: number }>;
  evictedBytesTotal?: number;
}

const CANONICAL_PDF_LEDGER_KEY = '_sys/canonical-pdfs.json';
const QUOTA_LEDGER_KEY = '_sys/r2-quota.json';
const INDEXNOW_KEY = 'e3d4891bca7f4a0889c2510b14798e94';
const WEBSUB_HUB_URL = 'https://pubsubhubbub.appspot.com/';
const BHAV_ORIGIN = 'https://bhav.vrindopnishad.in';

let cachedCanonicalMap: { ts: number; map: Record<string, CanonicalPdfEntry> } | null = null;
let cachedQuotaSnapshot: R2QuotaSnapshot | null = null;

function isProtectedPrefix(key: string): boolean {
  return (
    key.startsWith('books/') ||
    key.startsWith('audio/') ||
    key.startsWith('media/') ||
    key.startsWith('_sys/')
  );
}

function getPrefixBucket(key: string): string {
  if (key.startsWith('generated/pdf/')) return 'generated/pdf';
  if (key.startsWith('generated/share/')) return 'generated/share';
  if (key.startsWith('generated/posters/')) return 'generated/posters';
  if (key.startsWith('books/')) return 'books';
  if (key.startsWith('audio/')) return 'audio';
  if (key.startsWith('media/')) return 'media';
  if (key.startsWith('tts/')) return 'tts';
  if (key.startsWith('_sys/')) return '_sys';
  return 'other';
}

function toTimestampMs(val?: Date | string): number {
  if (!val) return 0;
  if (val instanceof Date) return val.getTime();
  const parsed = Date.parse(String(val));
  return Number.isFinite(parsed) ? parsed : 0;
}

function toIsoDate(val?: Date | string): string {
  const ms = toTimestampMs(val);
  return ms > 0 ? new Date(ms).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);
}

function toIsoDateTime(val?: Date | string): string {
  const ms = toTimestampMs(val);
  return ms > 0 ? new Date(ms).toISOString() : new Date().toISOString();
}

export function extractGeneratedPdfSlug(key: string): string | null {
  const m = key.match(/^generated\/pdf\/([a-z0-9._-]{1,80})\/[^/]+\.pdf$/i);
  return m ? m[1].toLowerCase() : null;
}

export function toPublicPdfUrl(cleanKey: string, origin = BHAV_ORIGIN): string {
  const normalized = cleanKey.replace(/^\/+/, '');
  const path = normalized.startsWith('books/') ? `/${normalized}` : `/r2/${normalized}`;
  return `${origin.replace(/\/+$/, '')}${path}`;
}

function escapeXml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function listAllObjects(
  r2Bucket: R2BucketAdminLike,
  prefix?: string,
  maxItems = 8000
): Promise<R2ListObjectLike[]> {
  if (!r2Bucket.list) return [];
  const all: R2ListObjectLike[] = [];
  let cursor: string | undefined = undefined;
  while (all.length < maxItems) {
    const page: R2ListResultLike = await r2Bucket.list({
      ...(prefix ? { prefix } : {}),
      limit: 1000,
      ...(cursor ? { cursor } : {}),
      include: ['customMetadata'],
    });
    if (Array.isArray(page.objects)) {
      all.push(...page.objects);
    }
    if (!page.truncated || !page.cursor || !page.objects?.length) break;
    cursor = page.cursor;
  }
  return all;
}

export async function loadCanonicalPdfMap(
  r2Bucket?: R2BucketAdminLike | null
): Promise<Record<string, CanonicalPdfEntry>> {
  if (!r2Bucket) return {};
  const now = Date.now();
  if (cachedCanonicalMap && now - cachedCanonicalMap.ts < 120_000) {
    return cachedCanonicalMap.map;
  }
  try {
    const obj = await r2Bucket.get(CANONICAL_PDF_LEDGER_KEY);
    if (obj) {
      const txt = obj.text ? await obj.text() : new TextDecoder().decode(await obj.arrayBuffer());
      const parsed = JSON.parse(txt);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        cachedCanonicalMap = { ts: now, map: parsed as Record<string, CanonicalPdfEntry> };
        return cachedCanonicalMap.map;
      }
    }
  } catch {}
  cachedCanonicalMap = { ts: now, map: {} };
  return {};
}

async function saveCanonicalPdfMap(
  r2Bucket: R2BucketAdminLike,
  map: Record<string, CanonicalPdfEntry>
): Promise<void> {
  cachedCanonicalMap = { ts: Date.now(), map };
  try {
    await r2Bucket.put(CANONICAL_PDF_LEDGER_KEY, JSON.stringify(map), {
      httpMetadata: {
        contentType: 'application/json; charset=UTF-8',
        cacheControl: 'no-store',
      },
    });
  } catch {}
}

export async function registerGeneratedPdfForIndexing(
  r2Bucket: R2BucketAdminLike,
  opts: {
    key: string;
    bytes: number;
    title?: string;
    author?: string;
    sourceUrl?: string;
    explicitCanonical?: boolean;
  }
): Promise<{ indexable: boolean; canonicalKey: string; slug: string }> {
  const slug = extractGeneratedPdfSlug(opts.key) || 'sacred-pad';
  const ledger = await loadCanonicalPdfMap(r2Bucket);
  const existing = ledger[slug];

  // Promote as canonical indexable PDF if no entry exists yet for this slug,
  // or if this upload explicitly requests canonical edition and existing was not primary.
  const shouldBecomeCanonical = !existing || (opts.explicitCanonical && existing.key !== opts.key);
  if (shouldBecomeCanonical) {
    ledger[slug] = {
      key: opts.key,
      slug,
      ...(opts.title ? { title: opts.title.slice(0, 180) } : {}),
      ...(opts.author ? { author: opts.author.slice(0, 120) } : {}),
      ...(opts.sourceUrl ? { sourceUrl: opts.sourceUrl.slice(0, 260) } : {}),
      bytes: opts.bytes,
      updatedAt: new Date().toISOString(),
    };
    await saveCanonicalPdfMap(r2Bucket, ledger);
    return { indexable: true, canonicalKey: opts.key, slug };
  }

  return { indexable: existing.key === opts.key, canonicalKey: existing.key, slug };
}

/**
 * Computes live bucket size across `VRIND_R2` and evicts oldest non-protected
 * generated caches when total bytes approach Cloudflare's 10.00 GB monthly limit
 * or when generated category sub-budgets are exceeded.
 */
export async function enforceR2StorageBudget(
  r2Bucket: R2BucketAdminLike,
  pendingBytes = 0,
  limits: QuotaThresholds = DEFAULT_R2_QUOTA
): Promise<{
  allowed: boolean;
  snapshot: R2QuotaSnapshot;
  evictedKeys: string[];
}> {
  const allObjects = await listAllObjects(r2Bucket);
  const byPrefix: Record<string, { count: number; bytes: number }> = {};
  let totalBytes = 0;

  for (const obj of allObjects) {
    const sz = Number(obj.size || 0);
    totalBytes += sz;
    const pfx = getPrefixBucket(obj.key);
    if (!byPrefix[pfx]) byPrefix[pfx] = { count: 0, bytes: 0 };
    byPrefix[pfx].count += 1;
    byPrefix[pfx].bytes += sz;
  }

  const evictedKeys: string[] = [];
  let evictedBytes = 0;

  const shareTotal =
    (byPrefix['generated/share']?.bytes || 0) + (byPrefix['generated/posters']?.bytes || 0);
  const ttsTotal = byPrefix.tts?.bytes || 0;
  const pdfTotal = byPrefix['generated/pdf']?.bytes || 0;

  const needsEviction =
    totalBytes + pendingBytes >= limits.softEvictTriggerBytes ||
    shareTotal > limits.shareMaxBytes ||
    ttsTotal > limits.ttsMaxBytes ||
    pdfTotal > limits.pdfMaxBytes;

  if (needsEviction && r2Bucket.delete && allObjects.length > 0) {
    const canonicalMap = await loadCanonicalPdfMap(r2Bucket);
    const canonicalPdfKeys = new Set(Object.values(canonicalMap).map((v) => v.key));

    // Eviction priority: (1) share/posters -> (2) duplicate non-canonical PDFs -> (3) TTS -> (4) oldest canonical PDFs
    // Protected core keys (`books/`, `audio/`, `media/`, `_sys/`) are NEVER added.
    const candidates = allObjects
      .filter((o) => !isProtectedPrefix(o.key))
      .map((o) => {
        let tier = 3;
        if (o.key.startsWith('generated/share/') || o.key.startsWith('generated/posters/')) {
          tier = 1;
        } else if (o.key.startsWith('generated/pdf/')) {
          const isCanon = o.customMetadata?.indexable === '1' || canonicalPdfKeys.has(o.key);
          tier = isCanon ? 4 : 2;
        } else if (o.key.startsWith('tts/')) {
          tier = 3;
        }
        return { key: o.key, size: Number(o.size || 0), tier, ts: toTimestampMs(o.uploaded) };
      })
      .sort((a, b) => (a.tier !== b.tier ? a.tier - b.tier : a.ts - b.ts));

    let curTotal = totalBytes;
    let curShare = shareTotal;
    let curTts = ttsTotal;
    let curPdf = pdfTotal;
    const toDelete: string[] = [];

    for (const item of candidates) {
      const overGlobal = curTotal + pendingBytes > limits.evictTargetBytes;
      const overShare = item.tier === 1 && curShare > limits.shareMaxBytes;
      const overTts = item.tier === 3 && curTts > limits.ttsMaxBytes;
      const overPdf = (item.tier === 2 || item.tier === 4) && curPdf > limits.pdfMaxBytes;

      if (!overGlobal && !overShare && !overTts && !overPdf) {
        if (curTotal + pendingBytes < limits.evictTargetBytes) break;
        continue;
      }

      toDelete.push(item.key);
      curTotal = Math.max(0, curTotal - item.size);
      evictedBytes += item.size;
      if (item.tier === 1) curShare = Math.max(0, curShare - item.size);
      if (item.tier === 3) curTts = Math.max(0, curTts - item.size);
      if (item.tier === 2 || item.tier === 4) curPdf = Math.max(0, curPdf - item.size);

      const bkt = getPrefixBucket(item.key);
      if (byPrefix[bkt]) {
        byPrefix[bkt].count = Math.max(0, byPrefix[bkt].count - 1);
        byPrefix[bkt].bytes = Math.max(0, byPrefix[bkt].bytes - item.size);
      }
    }

    if (toDelete.length > 0) {
      for (let i = 0; i < toDelete.length; i += 500) {
        await r2Bucket.delete(toDelete.slice(i, i + 500));
      }
      evictedKeys.push(...toDelete);
      totalBytes = curTotal;

      // Remove any evicted canonical PDFs from ledger so sitemaps never list 404 URLs
      let ledgerDirty = false;
      const deletedSet = new Set(toDelete);
      for (const [slug, entry] of Object.entries(canonicalMap)) {
        if (deletedSet.has(entry.key)) {
          delete canonicalMap[slug];
          ledgerDirty = true;
        }
      }
      if (ledgerDirty) {
        await saveCanonicalPdfMap(r2Bucket, canonicalMap);
      }
    }
  }

  const snapshot: R2QuotaSnapshot = {
    updatedAt: Date.now(),
    totalBytes,
    objectCount: Math.max(0, allObjects.length - evictedKeys.length),
    byPrefix,
    ...(evictedBytes > 0 ? { evictedBytesTotal: evictedBytes } : {}),
  };
  cachedQuotaSnapshot = snapshot;

  try {
    await r2Bucket.put(QUOTA_LEDGER_KEY, JSON.stringify(snapshot), {
      httpMetadata: { contentType: 'application/json; charset=UTF-8', cacheControl: 'no-store' },
    });
  } catch {}

  const allowed = totalBytes + pendingBytes <= limits.hardWriteLimitBytes;
  return { allowed, snapshot, evictedKeys };
}

export async function getR2QuotaSnapshot(
  r2Bucket: R2BucketAdminLike,
  forceRefresh = false,
  limits: QuotaThresholds = DEFAULT_R2_QUOTA
): Promise<R2QuotaSnapshot> {
  const now = Date.now();
  if (!forceRefresh && cachedQuotaSnapshot && now - cachedQuotaSnapshot.updatedAt < 6 * 3600 * 1000) {
    return cachedQuotaSnapshot;
  }
  if (!forceRefresh) {
    try {
      const stored = await r2Bucket.get(QUOTA_LEDGER_KEY);
      if (stored) {
        const txt = stored.text ? await stored.text() : new TextDecoder().decode(await stored.arrayBuffer());
        const parsed = JSON.parse(txt) as R2QuotaSnapshot;
        if (parsed && typeof parsed.totalBytes === 'number' && now - (parsed.updatedAt || 0) < 6 * 3600 * 1000) {
          cachedQuotaSnapshot = parsed;
          return parsed;
        }
      }
    } catch {}
  }
  const { snapshot } = await enforceR2StorageBudget(r2Bucket, 0, limits);
  return snapshot;
}

export async function collectIndexableR2PdfEntries(
  r2Bucket: R2BucketAdminLike | null | undefined,
  staticFallbackPaths: string[] = []
): Promise<Array<{ url: string; key: string; lastmod: string; updatedIso: string; title: string; author: string }>> {
  const byUrl = new Map<string, { url: string; key: string; lastmod: string; updatedIso: string; title: string; author: string; priority: number }>();

  const defaultDay = new Date().toISOString().slice(0, 10);
  const defaultIso = new Date().toISOString();

  for (const rel of staticFallbackPaths) {
    const clean = rel.replace(/^\/+/, '');
    if (!clean.toLowerCase().endsWith('.pdf')) continue;
    const url = toPublicPdfUrl(clean);
    byUrl.set(url, {
      url,
      key: clean,
      lastmod: defaultDay,
      updatedIso: defaultIso,
      title: clean.split('/').pop()?.replace(/\.pdf$/i, '').replace(/-/g, ' ') || clean,
      author: 'Vrindopnishad Pustakalaya',
      priority: 1,
    });
  }

  if (!r2Bucket?.list) {
    return Array.from(byUrl.values());
  }

  const [bookObjs, genPdfObjs, canonicalMap] = await Promise.all([
    listAllObjects(r2Bucket, 'books/', 2000),
    listAllObjects(r2Bucket, 'generated/pdf/', 5000),
    loadCanonicalPdfMap(r2Bucket),
  ]);

  // 1. ALL curated books/*.pdf in R2 are primary indexable documents
  for (const obj of bookObjs) {
    if (!obj.key.toLowerCase().endsWith('.pdf')) continue;
    const url = toPublicPdfUrl(obj.key);
    byUrl.set(url, {
      url,
      key: obj.key,
      lastmod: toIsoDate(obj.uploaded),
      updatedIso: toIsoDateTime(obj.uploaded),
      title: obj.customMetadata?.title || obj.key.split('/').pop()?.replace(/\.pdf$/i, '').replace(/-/g, ' ') || obj.key,
      author: obj.customMetadata?.author || 'Vrindopnishad Pustakalaya',
      priority: 1,
    });
  }

  // 2. Group generated/pdf/<slug>/*.pdf and emit strictly 1 canonical SEO URL per slug
  const bestPerSlug = new Map<string, R2ListObjectLike>();
  for (const obj of genPdfObjs) {
    if (!obj.key.toLowerCase().endsWith('.pdf')) continue;
    const slug = extractGeneratedPdfSlug(obj.key);
    if (!slug) continue;

    const ledgerEntry = canonicalMap[slug];
    if (ledgerEntry) {
      if (obj.key === ledgerEntry.key) {
        bestPerSlug.set(slug, obj);
      }
      continue;
    }

    const prev = bestPerSlug.get(slug);
    const curIsCanon = obj.customMetadata?.indexable === '1';
    const prevIsCanon = prev?.customMetadata?.indexable === '1';
    if (!prev || (curIsCanon && !prevIsCanon)) {
      bestPerSlug.set(slug, obj);
    }
  }

  for (const [slug, obj] of bestPerSlug.entries()) {
    const ledgerEntry = canonicalMap[slug];
    const url = toPublicPdfUrl(obj.key);
    byUrl.set(url, {
      url,
      key: obj.key,
      lastmod: toIsoDate(ledgerEntry?.updatedAt || obj.uploaded),
      updatedIso: toIsoDateTime(ledgerEntry?.updatedAt || obj.uploaded),
      title: ledgerEntry?.title || obj.customMetadata?.title || slug.replace(/-/g, ' '),
      author: ledgerEntry?.author || obj.customMetadata?.author || 'Vrindopnishad Archive',
      priority: 2,
    });
  }

  return Array.from(byUrl.values()).sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    return b.updatedIso.localeCompare(a.updatedIso);
  });
}

export async function renderLiveBooksSitemapXml(
  r2Bucket: R2BucketAdminLike | null | undefined,
  staticFallbackPaths: string[] = []
): Promise<string> {
  const entries = await collectIndexableR2PdfEntries(r2Bucket, staticFallbackPaths);
  const today = new Date().toISOString().slice(0, 10);
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    `  <url><loc>${BHAV_ORIGIN}/pustakalaya</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>0.95</priority></url>`,
  ];
  for (const item of entries) {
    lines.push(
      `  <url><loc>${escapeXml(item.url)}</loc><lastmod>${item.lastmod}</lastmod><changefreq>monthly</changefreq><priority>${item.key.startsWith('books/') ? '0.95' : '0.85'}</priority></url>`
    );
  }
  lines.push('</urlset>');
  return lines.join('\n');
}

export async function renderLivePdfAtomFeedXml(
  r2Bucket: R2BucketAdminLike | null | undefined,
  staticFallbackPaths: string[] = []
): Promise<string> {
  const entries = (await collectIndexableR2PdfEntries(r2Bucket, staticFallbackPaths)).slice(0, 80);
  const updatedTop = entries[0]?.updatedIso || new Date().toISOString();
  const xmlEntries = entries
    .map(
      (item) => [
        '  <entry>',
        `    <title>${escapeXml(item.title)} (PDF)</title>`,
        `    <link rel="alternate" type="application/pdf" href="${escapeXml(item.url)}"/>`,
        `    <id>${escapeXml(item.url)}</id>`,
        `    <updated>${escapeXml(item.updatedIso)}</updated>`,
        `    <author><name>${escapeXml(item.author)}</name></author>`,
        `    <summary>${escapeXml(`Download or read ${item.title} authentic sacred scripture PDF on Vrindopnishad (${item.key}).`)}</summary>`,
        '  </entry>',
      ].join('\n')
    )
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<feed xmlns="http://www.w3.org/2005/Atom">',
    `  <title>Vrindopnishad Sacred PDF Pustakalaya &amp; Archive</title>`,
    `  <id>${BHAV_ORIGIN}/feed-pdfs.xml</id>`,
    `  <updated>${escapeXml(updatedTop)}</updated>`,
    `  <link rel="hub" href="${WEBSUB_HUB_URL}"/>`,
    `  <link rel="self" href="${BHAV_ORIGIN}/feed-pdfs.xml"/>`,
    `  <link rel="alternate" href="${BHAV_ORIGIN}/pustakalaya"/>`,
    xmlEntries,
    '</feed>',
  ].join('\n');
}

export async function invalidateLivePdfFeedCaches(): Promise<void> {
  if (typeof caches === 'undefined' || !(caches as any).default) return;
  const cacheStorage = (caches as any).default as Cache;
  await Promise.all([
    cacheStorage.delete(new Request(`${BHAV_ORIGIN}/sitemap-books.xml`, { method: 'GET' })).catch(() => {}),
    cacheStorage.delete(new Request(`${BHAV_ORIGIN}/feed-pdfs.xml`, { method: 'GET' })).catch(() => {}),
  ]);
}

async function signGoogleServiceAccountJwt(saJsonRaw: string): Promise<string | null> {
  try {
    const sa = JSON.parse(saJsonRaw);
    if (!sa?.client_email || !sa?.private_key || !crypto?.subtle) return null;

    const pem = String(sa.private_key)
      .replace(/-----BEGIN PRIVATE KEY-----/, '')
      .replace(/-----END PRIVATE KEY-----/, '')
      .replace(/\s+/g, '');
    const binStr = atob(pem);
    const der = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) der[i] = binStr.charCodeAt(i);

    const key = await crypto.subtle.importKey(
      'pkcs8',
      der.buffer,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['sign']
    );

    const toB64Url = (s: string) =>
      btoa(unescape(encodeURIComponent(s)))
        .replace(/=/g, '')
        .replace(/\+/g, '-')
        .replace(/\//g, '_');

    const iat = Math.floor(Date.now() / 1000);
    const unsigned = `${toB64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${toB64Url(
      JSON.stringify({
        iss: sa.client_email,
        scope: 'https://www.googleapis.com/auth/indexing',
        aud: 'https://oauth2.googleapis.com/token',
        iat,
        exp: iat + 3600,
      })
    )}`;

    const sigBuf = await crypto.subtle.sign(
      'RSASSA-PKCS1-v1_5',
      key,
      new TextEncoder().encode(unsigned)
    );
    const sigBytes = new Uint8Array(sigBuf);
    let sigBin = '';
    for (let i = 0; i < sigBytes.length; i++) sigBin += String.fromCharCode(sigBytes[i]);
    const sigB64 = btoa(sigBin).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${encodeURIComponent(
        `${unsigned}.${sigB64}`
      )}`,
    });
    if (!tokenRes.ok) return null;
    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    return tokenJson.access_token || null;
  } catch {
    return null;
  }
}

/**
 * Fires automated instant crawl signals when a new indexable canonical PDF lands in R2:
 *  1. Purges POP cache for `/sitemap-books.xml` & `/feed-pdfs.xml`.
 *  2. Submits the URL to IndexNow (`api.indexnow.org`).
 *  3. Pings Google WebSub PubSubHubbub (`feed-pdfs.xml`).
 *  4. Pushes `URL_UPDATED` to Google Indexing API if `GOOGLE_INDEXING_SA_JSON` secret is configured.
 */
export async function dispatchNewPdfIndexingHooks(
  pdfUrl: string,
  env: { GOOGLE_INDEXING_SA_JSON?: string } = {}
): Promise<void> {
  await invalidateLivePdfFeedCaches().catch(() => {});

  const indexNowTask = fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({
      host: 'bhav.vrindopnishad.in',
      key: INDEXNOW_KEY,
      keyLocation: `${BHAV_ORIGIN}/${INDEXNOW_KEY}.txt`,
      urlList: [pdfUrl],
    }),
  }).catch(() => {});

  const webSubBody = new URLSearchParams();
  webSubBody.append('hub.mode', 'publish');
  webSubBody.append('hub.url', `${BHAV_ORIGIN}/feed-pdfs.xml`);
  const webSubTask = fetch(WEBSUB_HUB_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': 'Vrindopnishad-Bot/2.0',
    },
    body: webSubBody.toString(),
  }).catch(() => {});

  const googleApiTask = (async () => {
    const saRaw = (env.GOOGLE_INDEXING_SA_JSON || '').trim();
    if (!saRaw) return;
    const token = await signGoogleServiceAccountJwt(saRaw);
    if (!token) return;
    await fetch('https://indexing.googleapis.com/v3/urlNotifications:publish', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ url: pdfUrl, type: 'URL_UPDATED' }),
    }).catch(() => {});
  })();

  await Promise.all([indexNowTask, webSubTask, googleApiTask]);
}

export async function handleR2QuotaStatsApi(
  request: Request,
  r2Bucket?: R2BucketAdminLike | null
): Promise<Response> {
  if (!r2Bucket) {
    return Response.json(
      { error: 'VRIND_R2 unbound' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
  const url = new URL(request.url);
  const refresh = url.searchParams.get('refresh') === '1';
  const [snap, pdfLedger] = await Promise.all([
    getR2QuotaSnapshot(r2Bucket, refresh),
    loadCanonicalPdfMap(r2Bucket),
  ]);
  const usedPct = Number(((snap.totalBytes / DEFAULT_R2_QUOTA.freeLimitBytes) * 100).toFixed(2));
  const headroomBytes = Math.max(0, DEFAULT_R2_QUOTA.freeLimitBytes - snap.totalBytes);
  return Response.json(
    {
      bucket: 'vrindopnishad-media',
      freeTierLimitBytes: DEFAULT_R2_QUOTA.freeLimitBytes,
      hardWriteLimitBytes: DEFAULT_R2_QUOTA.hardWriteLimitBytes,
      softEvictTriggerBytes: DEFAULT_R2_QUOTA.softEvictTriggerBytes,
      totalBytes: snap.totalBytes,
      headroomBytes,
      usedPercent: usedPct,
      objectCount: snap.objectCount,
      indexableGeneratedPdfs: Object.keys(pdfLedger).length,
      byPrefix: snap.byPrefix,
      updatedAt: new Date(snap.updatedAt).toISOString(),
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'public, max-age=120',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    }
  );
}
