import { toAsciiSlug, transliterateDevanagari } from '../utils/transliterate';

const RENDER_CACHE_VERSION = 'v2';
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_PDF_BYTES = 15 * 1024 * 1024;
const MAX_AUDIO_BYTES = 8 * 1024 * 1024;

const sessionUploadedKeys = new Set<string>();
const sessionInFlightUploads = new Map<string, Promise<boolean>>();
const recentMissTimestamps = new Map<string, number>();
const MISS_TTL_MS = 120_000;
let r2WriteEndpointUnavailable = false;
let r2ReadEndpointUnavailable = false;

export function sanitizeCacheSlug(raw: string, fallback = 'sacred-pad'): string {
  const ascii = toAsciiSlug(transliterateDevanagari(raw || ''))
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[.-]+|[.-]+$/g, '')
    .slice(0, 72);
  return ascii.length >= 2 ? ascii : fallback;
}

export async function hashCachePayload(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const digest = await crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(digest))
        .slice(0, 16)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {}
  }
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < data.length; i++) {
    h1 ^= data[i];
    h1 = Math.imul(h1, 16777619);
    h2 ^= data[i] + ((i * 31) & 255);
    h2 = Math.imul(h2, 2246822519);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

function isPrivateCoverUrl(url?: string | null): boolean {
  if (!url) return false;
  const trimmed = url.trim().toLowerCase();
  return trimmed.startsWith('blob:') || trimmed.startsWith('data:');
}

export async function buildShareCardR2Key(params: {
  shareUrl: string;
  title: string;
  ext: 'webp' | 'jpg';
  layout: string;
  theme: string;
  includeMeaning: boolean;
  includeRoman: boolean;
  backgroundImageUrl?: string | null;
  coverFocusY?: number;
  coverFocusMode?: string;
}): Promise<string | null> {
  if (isPrivateCoverUrl(params.backgroundImageUrl)) return null;
  const slug = sanitizeCacheSlug(params.shareUrl.split('/').pop() || params.title);
  const sig = [
    RENDER_CACHE_VERSION,
    params.shareUrl,
    params.title,
    params.layout,
    params.theme,
    params.includeMeaning ? 'm1' : 'm0',
    params.includeRoman ? 'r1' : 'r0',
    params.backgroundImageUrl || 'none',
    String(Math.round((params.coverFocusY ?? 0.3) * 100)),
    params.coverFocusMode || 'auto',
  ].join('|');
  const hash = await hashCachePayload(sig);
  return `generated/share/${slug}/${RENDER_CACHE_VERSION}-${hash}.${params.ext}`;
}

export async function buildPdfBookR2Key(params: {
  shareUrl: string;
  fullDocumentTitle?: string;
  scriptureName: string;
  title: string;
  theme: string;
  includeMeaning: boolean;
  includeRoman: boolean;
  backgroundImageUrl?: string | null;
}): Promise<string | null> {
  if (isPrivateCoverUrl(params.backgroundImageUrl)) return null;
  const slug = sanitizeCacheSlug(
    params.fullDocumentTitle || params.shareUrl.split('/').pop() || params.scriptureName || params.title,
    'sacred-grantha'
  );
  const sig = [
    RENDER_CACHE_VERSION,
    'pdf',
    params.shareUrl,
    params.fullDocumentTitle || '',
    params.scriptureName,
    params.title,
    params.theme,
    params.includeMeaning ? 'm1' : 'm0',
    params.includeRoman ? 'r1' : 'r0',
    params.backgroundImageUrl || 'none',
  ].join('|');
  const hash = await hashCachePayload(sig);
  return `generated/pdf/${slug}/${RENDER_CACHE_VERSION}-${hash}.pdf`;
}

export async function tryFetchR2Artifact(
  r2Key: string,
  expectedMimePrefix: 'image/' | 'application/pdf' | 'audio/'
): Promise<Blob | null> {
  if (typeof window === 'undefined' || !r2Key || r2ReadEndpointUnavailable) return null;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;

  const missTs = recentMissTimestamps.get(r2Key);
  if (missTs && Date.now() - missTs < MISS_TTL_MS) return null;

  try {
    const res = await fetch(
      `/api/r2-cache?key=${encodeURIComponent(r2Key)}&probe=1`,
      { method: 'GET', credentials: 'same-origin' }
    );
    if (res.status === 204) {
      recentMissTimestamps.set(r2Key, Date.now());
      return null;
    }
    if (res.status === 404 || res.status === 405 || res.status === 503) {
      r2ReadEndpointUnavailable = true;
      return null;
    }
    if (!res.ok) {
      recentMissTimestamps.set(r2Key, Date.now());
      return null;
    }
    const contentType = (res.headers.get('Content-Type') || '').toLowerCase();
    if (contentType.includes('text/html') || contentType.includes('application/json')) {
      r2ReadEndpointUnavailable = true;
      return null;
    }
    if (!contentType.startsWith(expectedMimePrefix)) {
      recentMissTimestamps.set(r2Key, Date.now());
      return null;
    }
    const blob = await res.blob();
    if (!blob || blob.size < 128) {
      recentMissTimestamps.set(r2Key, Date.now());
      return null;
    }
    sessionUploadedKeys.add(r2Key);
    recentMissTimestamps.delete(r2Key);
    return blob;
  } catch {
    return null;
  }
}

export async function headR2Artifact(r2Key: string): Promise<boolean> {
  if (typeof window === 'undefined' || !r2Key || r2ReadEndpointUnavailable) return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  try {
    const res = await fetch(
      `/api/r2-cache?key=${encodeURIComponent(r2Key)}&probe=1`,
      { method: 'HEAD', credentials: 'same-origin' }
    );
    if (res.status === 204) return false;
    if (res.status === 404 || res.status === 405 || res.status === 503) {
      r2ReadEndpointUnavailable = true;
      return false;
    }
    const contentType = (res.headers.get('Content-Type') || '').toLowerCase();
    if (contentType.includes('text/html')) {
      r2ReadEndpointUnavailable = true;
      return false;
    }
    if (res.status === 200) {
      sessionUploadedKeys.add(r2Key);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export interface ArtifactUploadMetadata {
  pdfTitle?: string;
  pdfAuthor?: string;
  pdfSourceUrl?: string;
  pdfCanonical?: boolean;
}

export function uploadGeneratedArtifactToR2(
  r2Key: string | null,
  blob: Blob,
  meta?: ArtifactUploadMetadata
): Promise<boolean> {
  if (typeof window === 'undefined' || !r2Key || !blob || blob.size < 64) {
    return Promise.resolve(false);
  }
  if (r2WriteEndpointUnavailable) return Promise.resolve(false);
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return Promise.resolve(false);
  if (sessionUploadedKeys.has(r2Key)) return Promise.resolve(true);

  const maxAllowed = r2Key.endsWith('.pdf')
    ? MAX_PDF_BYTES
    : r2Key.endsWith('.mp3')
      ? MAX_AUDIO_BYTES
      : MAX_IMAGE_BYTES;
  if (blob.size > maxAllowed) return Promise.resolve(false);

  const existing = sessionInFlightUploads.get(r2Key);
  if (existing) return existing;

  const extraHeaders: Record<string, string> = {};
  if (meta?.pdfTitle) extraHeaders['X-Pdf-Title'] = encodeURIComponent(meta.pdfTitle.slice(0, 180));
  if (meta?.pdfAuthor) extraHeaders['X-Pdf-Author'] = encodeURIComponent(meta.pdfAuthor.slice(0, 120));
  if (meta?.pdfSourceUrl) extraHeaders['X-Pdf-Source-Url'] = encodeURIComponent(meta.pdfSourceUrl.slice(0, 260));
  if (meta?.pdfCanonical) extraHeaders['X-Pdf-Canonical'] = '1';

  const task = (async () => {
    try {
      const res = await fetch(`/api/r2-cache?key=${encodeURIComponent(r2Key)}`, {
        method: 'PUT',
        credentials: 'same-origin',
        headers: {
          'Content-Type': blob.type || 'application/octet-stream',
          'X-Cache-Key': r2Key,
          ...extraHeaders,
        },
        body: blob,
      });

      if (res.status === 404 || res.status === 405 || res.status === 503) {
        // Pure static dev preview or unbound bucket — avoid repeated probing this session
        r2WriteEndpointUnavailable = true;
        return false;
      }
      if (res.status === 507 || !res.ok) return false;

      const ctype = (res.headers.get('Content-Type') || '').toLowerCase();
      if (!ctype.includes('application/json')) {
        r2WriteEndpointUnavailable = true;
        return false;
      }

      sessionUploadedKeys.add(r2Key);
      recentMissTimestamps.delete(r2Key);
      return true;
    } catch {
      return false;
    } finally {
      sessionInFlightUploads.delete(r2Key);
    }
  })();

  sessionInFlightUploads.set(r2Key, task);
  return task;
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to decode blob URL'));
    reader.readAsDataURL(blob);
  });
}

export function __resetR2ArtifactCacheForTests(): void {
  sessionUploadedKeys.clear();
  sessionInFlightUploads.clear();
  recentMissTimestamps.clear();
  r2WriteEndpointUnavailable = false;
  r2ReadEndpointUnavailable = false;
}
