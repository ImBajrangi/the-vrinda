/**
 * Vrindopnishad In-House Music System — Edge REST APIs (/api/music/* & /api/admin/music/*)
 *
 * Implements:
 * - Public CDN-cached catalog (`GET /api/music/catalog`) & rules resolver (`GET /api/music/resolve`)
 * - Authenticated user cross-device preferences (`GET/PUT /api/music/preferences`) & personal playlists
 * - Consent-gated, zero-PII analytics ingestion (`POST /api/music/events`)
 * - RBAC-protected Admin/Editor CMS endpoints (`/api/admin/music/*`) with strict copyright/license
 *   enforcement, direct R2 audio/WebP uploads with validation, bulk operations, versioned rule
 *   publishing, and aggregate analytics reporting.
 */

import type { EdgeEnv, EdgeExecutionContext } from './apiHandlers';
import { getBuiltinCatalogBundle, mergeCatalogBundles } from '../src/audio/musicCatalog';
import { resolveMusicForContext } from '../src/audio/musicRulesEngine';
import {
  validateTrackForPublish,
  validateTrackLicense,
  type ContentEntityType,
  type ContentMusicContext,
  type ContentMusicMapping,
  type MusicAnalyticsSummary,
  type MusicExperimentSpec,
  type MusicMood,
  type MusicPlaylist,
  type MusicTrack,
} from '../src/types/music';
import {
  PRE_REGISTERED_EXPERIMENTS,
  evaluateExperimentGuardrails,
  validateExperimentSpec,
  type ExperimentArmStats,
} from '../src/audio/musicExperimentRules';

const DEFAULT_SUPABASE_URL = 'https://zxwecivyeurnyznfvdhw.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inp4d2VjaXZ5ZXVybnl6bmZ2ZGh3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQwNDYyNzAsImV4cCI6MjEwOTYyMjI3MH0.RJA0oYSy6rOIDYihis1dymV_dYE6TSEJelk9iN1MYuA';

const MAX_AUDIO_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MiB
const MAX_COVER_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MiB
const ALLOWED_AUDIO_MIMES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/x-m4a',
  'audio/aac',
  'audio/webm',
  'audio/ogg',
  'audio/opus',
  'audio/wav',
]);

function getCorsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get('Origin') || '';
  const allowOrigin =
    origin &&
    /^https?:\/\/(?:(?:bhav|path)\.)?vrindopnishad\.in$|^https?:\/\/[a-z0-9-]+\.the-vrinda\.pages\.dev$|^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(
      origin
    )
      ? origin
      : '*';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Vrind-Analytics-Consent',
    Vary: 'Origin',
  };
}

function jsonResp(data: unknown, status: number, cors: Record<string, string>, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=UTF-8',
      ...cors,
      ...extraHeaders,
    },
  });
}

function getSupabaseConfig(env: EdgeEnv): { url: string; anonKey: string; serviceKey: string } {
  const url = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/+$/, '');
  const anonKey = env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || DEFAULT_SUPABASE_ANON_KEY;
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || '';
  return { url, anonKey, serviceKey };
}

function extractBearerToken(request: Request): string | null {
  const auth = request.headers.get('Authorization') || '';
  const match = auth.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export interface VerifiedAuthIdentity {
  userId: string;
  email: string;
  role: 'user' | 'editor' | 'scholar' | 'admin';
  token: string;
}

/**
 * Cryptographically verifies Supabase JWT against Supabase Auth `/auth/v1/user`
 * and loads the user's RBAC role from `public.user_roles`.
 */
export async function verifySupabaseAuth(
  request: Request,
  env: EdgeEnv
): Promise<VerifiedAuthIdentity | null> {
  const token = extractBearerToken(request);
  if (!token) return null;
  const cfg = getSupabaseConfig(env);

  try {
    const userRes = await fetch(`${cfg.url}/auth/v1/user`, {
      headers: {
        apikey: cfg.anonKey,
        Authorization: `Bearer ${token}`,
      },
    });
    if (!userRes.ok) return null;
    const userObj = (await userRes.json()) as { id?: string; email?: string; app_metadata?: { role?: string } };
    if (!userObj?.id) return null;

    let role: 'user' | 'editor' | 'scholar' | 'admin' = 'user';
    if (
      userObj.app_metadata?.role === 'admin' ||
      userObj.app_metadata?.role === 'editor' ||
      userObj.app_metadata?.role === 'scholar'
    ) {
      role = userObj.app_metadata.role;
    }

    // Check `public.user_roles` using user JWT (RLS allows selecting own role)
    try {
      const roleRes = await fetch(
        `${cfg.url}/rest/v1/user_roles?user_id=eq.${encodeURIComponent(userObj.id)}&select=role`,
        {
          headers: {
            apikey: cfg.anonKey,
            Authorization: `Bearer ${cfg.serviceKey || token}`,
          },
        }
      );
      if (roleRes.ok) {
        const rows = (await roleRes.json()) as Array<{ role?: string }>;
        const dbRole = rows?.[0]?.role;
        if (dbRole === 'admin' || dbRole === 'editor' || dbRole === 'scholar' || dbRole === 'user') {
          role = dbRole;
        }
      }
    } catch {}

    return { userId: userObj.id, email: userObj.email || '', role, token };
  } catch {
    return null;
  }
}

async function supabaseRest(
  env: EdgeEnv,
  pathWithQuery: string,
  options: { method?: string; token?: string; body?: unknown; prefer?: string; useServiceRole?: boolean } = {}
): Promise<Response> {
  const cfg = getSupabaseConfig(env);
  const authKey = options.useServiceRole
    ? cfg.serviceKey || options.token || cfg.anonKey
    : options.token || cfg.serviceKey || cfg.anonKey;
  const headers: Record<string, string> = {
    apikey: cfg.anonKey,
    Authorization: `Bearer ${authKey}`,
    Accept: 'application/json',
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.prefer) {
    headers.Prefer = options.prefer;
  }
  return fetch(`${cfg.url}/rest/v1/${pathWithQuery}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
}

function mapDbTrackRow(row: any): MusicTrack {
  return {
    id: String(row.id),
    slug: String(row.slug || row.id),
    title: String(row.title || ''),
    titleDevanagari: String(row.title_devanagari || row.title || ''),
    artist: String(row.artist || ''),
    album: String(row.album || 'Vrindopnishad Sanctuary'),
    durationSec: Number(row.duration_sec || 0),
    mood: (row.mood || 'devotional') as MusicMood,
    raga: row.raga || undefined,
    instruments: Array.isArray(row.instruments) ? row.instruments : [],
    tempoBpm: typeof row.tempo_bpm === 'number' ? row.tempo_bpm : undefined,
    language: String(row.language || 'Instrumental'),
    deityTheme: row.deity_theme || undefined,
    tags: Array.isArray(row.tags) ? row.tags : [],
    loopable: row.loopable !== false,
    loopStartSec: typeof row.loop_start_sec === 'number' ? row.loop_start_sec : undefined,
    loopEndSec: typeof row.loop_end_sec === 'number' ? row.loop_end_sec : undefined,
    loudnessLufs: typeof row.loudness_lufs === 'number' ? row.loudness_lufs : -18,
    // FAIL-CLOSED: preserve null when unrated in DB so unrated tracks are excluded from reading mode
    arousalScore:
      row.arousal_score !== null && row.arousal_score !== undefined && Number.isFinite(Number(row.arousal_score))
        ? Number(row.arousal_score)
        : null,
    predictabilityScore:
      row.predictability_score !== null &&
      row.predictability_score !== undefined &&
      Number.isFinite(Number(row.predictability_score))
        ? Number(row.predictability_score)
        : null,
    hasLyrics: typeof row.has_lyrics === 'boolean' ? row.has_lyrics : null,
    hasRhythmicPulse: typeof row.has_rhythmic_pulse === 'boolean' ? row.has_rhythmic_pulse : null,
    soundProfile: row.sound_profile || undefined,
    referencePitchHz: Number(row.reference_pitch_hz) === 432 ? 432 : 440,
    loopCodec: row.loop_codec || undefined,
    stems: row.stems_json && typeof row.stems_json === 'object' ? row.stems_json : undefined,
    evidenceTag: row.evidence_tag || undefined,
    containsAiVocals: Boolean(row.contains_ai_vocals),
    aiVocalApprovedBy: row.ai_vocal_approved_by || undefined,
    aiVocalDisclosureLabel: row.ai_vocal_disclosure_label || undefined,
    audioVariants: row.audio_variants && typeof row.audio_variants === 'object' ? row.audio_variants : {},
    synthesisPreset: row.synthesis_preset || undefined,
    coverArtUrl: String(row.cover_art_url || '/assets/darshan/radhavallabh-phool.webp'),
    licenseType: row.license_type,
    licenseSource: String(row.license_source || ''),
    rightsHolder: String(row.rights_holder || ''),
    licenseUrl: row.license_url || undefined,
    status: row.status === 'published' ? 'published' : 'draft',
    isDefaultFallback: Boolean(row.is_default_fallback),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapTrackToDbRow(t: Partial<MusicTrack>, userId?: string): Record<string, unknown> {
  const row: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (t.id !== undefined) row.id = t.id;
  if (t.slug !== undefined) row.slug = t.slug;
  if (t.title !== undefined) row.title = t.title;
  if (t.titleDevanagari !== undefined) row.title_devanagari = t.titleDevanagari;
  if (t.artist !== undefined) row.artist = t.artist;
  if (t.album !== undefined) row.album = t.album;
  if (t.durationSec !== undefined) row.duration_sec = Math.max(0, Math.round(Number(t.durationSec) || 0));
  if (t.mood !== undefined) row.mood = t.mood;
  if (t.raga !== undefined) row.raga = t.raga || null;
  if (t.instruments !== undefined) row.instruments = Array.isArray(t.instruments) ? t.instruments : [];
  if (t.tempoBpm !== undefined) row.tempo_bpm = t.tempoBpm || null;
  if (t.language !== undefined) row.language = t.language;
  if (t.deityTheme !== undefined) row.deity_theme = t.deityTheme || null;
  if (t.tags !== undefined) row.tags = Array.isArray(t.tags) ? t.tags : [];
  if (t.loopable !== undefined) row.loopable = Boolean(t.loopable);
  if (t.loopStartSec !== undefined) row.loop_start_sec = t.loopStartSec ?? null;
  if (t.loopEndSec !== undefined) row.loop_end_sec = t.loopEndSec ?? null;
  if (t.loudnessLufs !== undefined) row.loudness_lufs = Number(t.loudnessLufs) || -18;
  if (t.arousalScore !== undefined) {
    row.arousal_score = t.arousalScore === null ? null : Math.max(0, Math.min(1, Number(t.arousalScore)));
  }
  if (t.predictabilityScore !== undefined) {
    row.predictability_score =
      t.predictabilityScore === null ? null : Math.max(0, Math.min(1, Number(t.predictabilityScore)));
  }
  if (t.hasLyrics !== undefined) row.has_lyrics = t.hasLyrics === null ? null : Boolean(t.hasLyrics);
  if (t.hasRhythmicPulse !== undefined) {
    row.has_rhythmic_pulse = t.hasRhythmicPulse === null ? null : Boolean(t.hasRhythmicPulse);
  }
  if (t.soundProfile !== undefined) row.sound_profile = t.soundProfile;
  if (t.referencePitchHz !== undefined) row.reference_pitch_hz = t.referencePitchHz === 432 ? 432 : 440;
  if (t.loopCodec !== undefined) row.loop_codec = t.loopCodec || null;
  if (t.stems !== undefined) row.stems_json = t.stems;
  if (t.evidenceTag !== undefined) row.evidence_tag = t.evidenceTag;
  if (t.containsAiVocals !== undefined) row.contains_ai_vocals = Boolean(t.containsAiVocals);
  if (t.aiVocalApprovedBy !== undefined) row.ai_vocal_approved_by = t.aiVocalApprovedBy || null;
  if (t.aiVocalDisclosureLabel !== undefined) row.ai_vocal_disclosure_label = t.aiVocalDisclosureLabel || null;
  if (t.audioVariants !== undefined) row.audio_variants = t.audioVariants;
  if (t.synthesisPreset !== undefined) row.synthesis_preset = t.synthesisPreset ?? null;
  if (t.coverArtUrl !== undefined) row.cover_art_url = t.coverArtUrl;
  if (t.licenseType !== undefined) row.license_type = t.licenseType || null;
  if (t.licenseSource !== undefined) row.license_source = t.licenseSource || null;
  if (t.rightsHolder !== undefined) row.rights_holder = t.rightsHolder || null;
  if (t.licenseUrl !== undefined) row.license_url = t.licenseUrl || null;
  if (t.status !== undefined) row.status = t.status;
  if (t.isDefaultFallback !== undefined) row.is_default_fallback = Boolean(t.isDefaultFallback);
  if (userId) row.created_by = userId;
  return row;
}

function mapDbPlaylistRow(row: any): MusicPlaylist {
  return {
    id: String(row.id),
    slug: String(row.slug || row.id),
    title: String(row.title || ''),
    titleDevanagari: String(row.title_devanagari || row.title || ''),
    description: row.description || undefined,
    kind: row.kind || 'admin',
    ownerId: row.owner_id || undefined,
    mood: row.mood || undefined,
    praharSlot: row.prahar_slot || undefined,
    coverArtUrl: String(row.cover_art_url || '/assets/darshan/radhavallabh-phool.webp'),
    trackIds: Array.isArray(row.track_ids) ? row.track_ids : [],
    status: row.status === 'published' ? 'published' : 'draft',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapDbMappingRow(row: any): ContentMusicMapping {
  return {
    id: String(row.id),
    name: String(row.name || ''),
    scopeLevel: row.scope_level,
    category: row.category || undefined,
    granthaId: row.grantha_id || undefined,
    chapterId: row.chapter_id || undefined,
    contentType: row.content_type || undefined,
    contentId: row.content_id || undefined,
    stanzaStart: typeof row.stanza_start === 'number' ? row.stanza_start : undefined,
    stanzaEnd: typeof row.stanza_end === 'number' ? row.stanza_end : undefined,
    matchMood: row.match_mood || undefined,
    matchRaga: row.match_raga || undefined,
    matchTags: Array.isArray(row.match_tags) ? row.match_tags : [],
    praharSlot: row.prahar_slot || undefined,
    trackId: row.track_id || undefined,
    playlistId: row.playlist_id || undefined,
    isSilent: Boolean(row.is_silent),
    priority: Number(row.priority ?? 50),
    version: Number(row.version ?? 1),
    status: row.status || 'draft',
    updatedAt: row.updated_at,
  };
}

/**
 * Validates audio/cover upload payloads before allowing R2 object writes.
 */
export function validateMusicUploadPayload(input: {
  kind: 'audio' | 'cover';
  contentType: string;
  sizeBytes: number;
  filename: string;
}): { ok: boolean; error?: string; normalizedExt?: string } {
  const ct = (input.contentType || '').toLowerCase().split(';')[0].trim();
  const ext = (input.filename.split('.').pop() || '').toLowerCase();

  if (input.sizeBytes <= 0) {
    return { ok: false, error: 'Uploaded file is empty.' };
  }

  if (input.kind === 'cover') {
    if (input.sizeBytes > MAX_COVER_UPLOAD_BYTES) {
      return { ok: false, error: 'Cover artwork exceeds 2 MB limit.' };
    }
    if (ct !== 'image/webp' && ext !== 'webp') {
      return { ok: false, error: 'Cover artwork must be WebP format (.webp) for performance.' };
    }
    return { ok: true, normalizedExt: 'webp' };
  }

  if (input.sizeBytes > MAX_AUDIO_UPLOAD_BYTES) {
    return { ok: false, error: 'Audio file exceeds 25 MB limit.' };
  }

  const allowedExts = new Set(['mp3', 'm4a', 'webm', 'ogg', 'opus', 'wav']);
  if (!ALLOWED_AUDIO_MIMES.has(ct) && !allowedExts.has(ext)) {
    return { ok: false, error: `Unsupported audio format "${ct || ext}". Use Opus/WebM, AAC/M4A, or MP3.` };
  }

  const normalizedExt = allowedExts.has(ext)
    ? ext
    : ct.includes('mp4') || ct.includes('m4a') || ct.includes('aac')
      ? 'm4a'
      : ct.includes('webm')
        ? 'webm'
        : ct.includes('ogg') || ct.includes('opus')
          ? 'ogg'
          : 'mp3';

  return { ok: true, normalizedExt };
}

async function fetchCatalogFromSupabase(
  env: EdgeEnv,
  options: { includeDrafts: boolean; token?: string }
): Promise<{ tracks: MusicTrack[]; playlists: MusicPlaylist[]; mappings: ContentMusicMapping[] }> {
  const statusFilter = options.includeDrafts ? '' : '&status=eq.published';
  const [tracksRes, playlistsRes, mappingsRes] = await Promise.all([
    supabaseRest(env, `music_tracks?select=*${statusFilter}&order=updated_at.desc`, { token: options.token }),
    supabaseRest(env, `music_playlists?select=*&kind=in.(system,admin)${statusFilter}&order=updated_at.desc`, {
      token: options.token,
    }),
    supabaseRest(env, `music_content_mappings?select=*${statusFilter}&order=priority.desc`, {
      token: options.token,
    }),
  ]);

  const tracks = tracksRes.ok ? ((await tracksRes.json()) as any[]).map(mapDbTrackRow) : [];
  const playlists = playlistsRes.ok ? ((await playlistsRes.json()) as any[]).map(mapDbPlaylistRow) : [];
  const mappings = mappingsRes.ok ? ((await mappingsRes.json()) as any[]).map(mapDbMappingRow) : [];
  return { tracks, playlists, mappings };
}

export async function handleMusicApi(
  request: Request,
  env: EdgeEnv,
  ctx?: EdgeExecutionContext
): Promise<Response> {
  const cors = getCorsHeaders(request);
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors });
  }

  const url = new URL(request.url);
  const pathname = url.pathname.replace(/\/+$/, '');

  // =========================================================================
  // 1. PUBLIC / USER MUSIC ENDPOINTS (`/api/music/*`)
  // =========================================================================

  if (pathname === '/api/music/catalog' && (request.method === 'GET' || request.method === 'HEAD')) {
    const wantsDraftPreview = url.searchParams.get('preview') === 'draft';
    let allowDrafts = false;
    let adminToken: string | undefined;

    if (wantsDraftPreview) {
      const identity = await verifySupabaseAuth(request, env);
      if (!identity || (identity.role !== 'admin' && identity.role !== 'editor')) {
        return jsonResp({ error: 'Admin or editor role required for draft preview' }, 403, cors);
      }
      allowDrafts = true;
      adminToken = identity.token;
    }

    const cacheStorage =
      !allowDrafts && typeof caches !== 'undefined' && (caches as any).default
        ? ((caches as any).default as Cache)
        : null;
    const cacheReq = new Request(new URL('/__cache/music-catalog-v1', request.url).toString());

    if (cacheStorage && !allowDrafts) {
      try {
        const hit = await cacheStorage.match(cacheReq);
        if (hit) {
          const h = new Headers(hit.headers);
          h.set('Access-Control-Allow-Origin', '*');
          h.delete('Vary');
          return new Response(request.method === 'HEAD' ? null : hit.body, { status: 200, headers: h });
        }
      } catch {}
    }

    const builtin = getBuiltinCatalogBundle();
    try {
      const dbData = await fetchCatalogFromSupabase(env, { includeDrafts: allowDrafts, token: adminToken });
      const merged = mergeCatalogBundles(builtin, dbData, { allowDrafts });
      const resp = jsonResp(merged, 200, cors, {
        'Cache-Control': allowDrafts ? 'no-store' : 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400',
        ...(allowDrafts ? {} : { 'CDN-Cache-Control': 'public, max-age=3600', 'Cloudflare-CDN-Cache-Control': 'public, max-age=3600' }),
      });
      if (!allowDrafts) {
        resp.headers.set('Access-Control-Allow-Origin', '*');
        resp.headers.delete('Vary');
      }
      if (cacheStorage && ctx && !allowDrafts) {
        ctx.waitUntil(cacheStorage.put(cacheReq, resp.clone()).catch(() => {}));
      }
      if (request.method === 'HEAD') {
        return new Response(null, { status: 200, headers: resp.headers });
      }
      return resp;
    } catch {
      const resp = jsonResp(builtin, 200, cors, {
        'Cache-Control': 'public, max-age=300, s-maxage=3600',
        'Cloudflare-CDN-Cache-Control': 'public, max-age=3600',
      });
      resp.headers.set('Access-Control-Allow-Origin', '*');
      resp.headers.delete('Vary');
      return request.method === 'HEAD' ? new Response(null, { status: 200, headers: resp.headers }) : resp;
    }
  }

  if (pathname === '/api/music/resolve' && request.method === 'GET') {
    const previewDrafts = url.searchParams.get('preview') === 'draft';
    let allowDrafts = false;
    let adminToken: string | undefined;
    if (previewDrafts) {
      const id = await verifySupabaseAuth(request, env);
      if (!id || (id.role !== 'admin' && id.role !== 'editor')) {
        return jsonResp({ error: 'Admin or editor role required for draft preview' }, 403, cors);
      }
      allowDrafts = true;
      adminToken = id.token;
    }

    const builtin = getBuiltinCatalogBundle();
    let catalog = builtin;
    try {
      const dbData = await fetchCatalogFromSupabase(env, { includeDrafts: allowDrafts, token: adminToken });
      catalog = mergeCatalogBundles(builtin, dbData, { allowDrafts });
    } catch {}

    const stanzaRaw = url.searchParams.get('stanza');
    const musicCtx: ContentMusicContext = {
      surface: (url.searchParams.get('surface') as ContentMusicContext['surface']) || 'padavali',
      category: url.searchParams.get('category') || undefined,
      granthaId: url.searchParams.get('grantha') || undefined,
      chapterId: url.searchParams.get('chapter') || undefined,
      contentType: (url.searchParams.get('contentType') as ContentEntityType) || undefined,
      contentId: url.searchParams.get('contentId') || undefined,
      stanzaIndex: stanzaRaw !== null && stanzaRaw !== '' ? Number(stanzaRaw) : undefined,
      raga: url.searchParams.get('raga') || undefined,
      moodHint: (url.searchParams.get('mood') as MusicMood) || undefined,
      tags: (url.searchParams.get('tags') || '').split(',').map((s) => s.trim()).filter(Boolean),
    };

    const resolution = resolveMusicForContext(musicCtx, catalog, {
      useTimeOfDay: url.searchParams.get('useTimeOfDay') !== 'false',
      includeDrafts: allowDrafts,
      readingMode: url.searchParams.get('readingMode') === 'true',
      soundProfile: (url.searchParams.get('profile') as any) || undefined,
    });
    return jsonResp({ resolution, catalogVersion: catalog.version }, 200, cors, {
      'Cache-Control': allowDrafts ? 'no-store' : 'public, max-age=30',
    });
  }

  // Science v2: Active Silence-Controlled A/B Experiments
  if (pathname === '/api/music/experiments' && request.method === 'GET') {
    try {
      const res = await supabaseRest(env, 'music_experiments?status=in.(running,concluded)&select=*');
      const dbExps = res.ok ? ((await res.json()) as any[]) : [];
      const experiments = dbExps.length > 0 ? dbExps : PRE_REGISTERED_EXPERIMENTS;
      return jsonResp({ experiments }, 200, cors, { 'Cache-Control': 'public, max-age=60' });
    } catch {
      return jsonResp({ experiments: PRE_REGISTERED_EXPERIMENTS }, 200, cors, { 'Cache-Control': 'public, max-age=60' });
    }
  }

  // Science v2: Opt-In Anonymous Experiment Metric Ingestion
  if (pathname === '/api/music/experiments/metrics' && request.method === 'POST') {
    const body = (await request.json().catch(() => null)) as {
      experimentId?: string;
      armId?: string;
      subjectHash?: string;
      eventType?: string;
      value?: number;
      surface?: string;
      readingMode?: boolean;
    } | null;
    const allowed = new Set(['session_end', 'focus_rating', 'calm_rating', 'micro_quiz', 'music_off', 'skip', 'complaint']);
    if (!body?.experimentId || !body?.armId || !body?.eventType || !allowed.has(body.eventType)) {
      return jsonResp({ error: 'Invalid experiment metric payload' }, 400, cors);
    }
    const res = await supabaseRest(env, 'music_experiment_metrics', {
      method: 'POST',
      useServiceRole: true,
      body: {
        experiment_id: String(body.experimentId).slice(0, 80),
        arm_id: String(body.armId).slice(0, 64),
        subject_hash: body.subjectHash ? String(body.subjectHash).slice(0, 64) : null,
        event_type: body.eventType,
        metric_value: typeof body.value === 'number' && Number.isFinite(body.value) ? body.value : null,
        surface: body.surface ? String(body.surface).slice(0, 32) : null,
        reading_mode: Boolean(body.readingMode),
      },
    });
    return jsonResp({ ok: res.ok }, res.ok ? 201 : 202, cors);
  }

  // Science v2: Narration BS.1770 LUFS, Word Timings & Breath Segments Read
  if (pathname === '/api/music/narration-metadata' && request.method === 'GET') {
    const padId = url.searchParams.get('padId');
    const query = padId
      ? `narration_audio_metadata?pad_id=eq.${encodeURIComponent(padId)}&select=*`
      : 'narration_audio_metadata?select=*&limit=200';
    try {
      const res = await supabaseRest(env, query);
      const rows = res.ok ? await res.json() : [];
      return jsonResp({ metadata: rows }, 200, cors, { 'Cache-Control': 'public, max-age=120' });
    } catch {
      return jsonResp({ metadata: [] }, 200, cors);
    }
  }

  // Science v2: Scholar-Reviewed Content Mood Vectors Read (strictly excludes draft/unreviewed rows)
  if (pathname === '/api/music/mood-vectors' && request.method === 'GET') {
    try {
      const res = await supabaseRest(env, 'content_mood_vectors?review_status=eq.scholar_reviewed&select=*');
      const rows = res.ok ? await res.json() : [];
      return jsonResp({ moodVectors: rows }, 200, cors, { 'Cache-Control': 'public, max-age=120' });
    } catch {
      return jsonResp({ moodVectors: [] }, 200, cors);
    }
  }

  // Part D Privacy Safeguard: 1-click user audio/experiment data deletion (removes cloud rows too!)
  if (pathname === '/api/music/user-data' && request.method === 'DELETE') {
    const identity = await verifySupabaseAuth(request, env);
    const rawBody = (await request.json().catch(() => null)) as { subjectHash?: string } | null;
    const rawSubject = url.searchParams.get('subjectHash') || rawBody?.subjectHash || '';
    const cleanSubject = /^subj_[a-z0-9_]{6,64}$/i.test(rawSubject) ? rawSubject : null;

    if (!identity && !cleanSubject) {
      return jsonResp({ error: 'Authentication or valid subjectHash required for cloud deletion' }, 401, cors);
    }

    const deletions: Promise<Response>[] = [];
    const deletedScopes: string[] = [];

    if (identity) {
      deletions.push(
        supabaseRest(env, `user_music_preferences?user_id=eq.${encodeURIComponent(identity.userId)}`, {
          method: 'DELETE',
          token: identity.token,
        }),
        supabaseRest(env, `music_playlists?owner_id=eq.${encodeURIComponent(identity.userId)}&kind=eq.user`, {
          method: 'DELETE',
          token: identity.token,
        })
      );
      deletedScopes.push('user_music_preferences', 'music_playlists');
    }

    if (cleanSubject) {
      deletions.push(
        supabaseRest(env, `music_experiment_assignments?subject_hash=eq.${encodeURIComponent(cleanSubject)}`, {
          method: 'DELETE',
          useServiceRole: true,
        }),
        supabaseRest(env, `music_experiment_metrics?subject_hash=eq.${encodeURIComponent(cleanSubject)}`, {
          method: 'DELETE',
          useServiceRole: true,
        })
      );
      deletedScopes.push('music_experiment_assignments', 'music_experiment_metrics');
    }

    await Promise.all(deletions);
    return jsonResp({ ok: true, deleted: true, deletedScopes }, 200, cors, { 'Cache-Control': 'no-store' });
  }

  if (pathname === '/api/music/preferences') {
    const identity = await verifySupabaseAuth(request, env);
    if (!identity) {
      return jsonResp({ error: 'Authentication required for cloud preference sync' }, 401, cors);
    }

    if (request.method === 'GET') {
      const res = await supabaseRest(
        env,
        `user_music_preferences?user_id=eq.${encodeURIComponent(identity.userId)}&select=preferences,updated_at`,
        { token: identity.token }
      );
      if (!res.ok) return jsonResp({ preferences: null }, 200, cors);
      const rows = (await res.json()) as Array<{ preferences: unknown; updated_at: string }>;
      return jsonResp({ preferences: rows?.[0]?.preferences || null }, 200, cors, { 'Cache-Control': 'no-store' });
    }

    if (request.method === 'PUT') {
      const body = (await request.json().catch(() => null)) as Record<string, any> | null;
      if (!body || typeof body !== 'object') {
        return jsonResp({ error: 'Invalid preferences payload' }, 400, cors);
      }

      // Strict Server-Side Validation matching SQL CHECK constraints
      if (
        body.bluetoothOffsetMs !== undefined &&
        (typeof body.bluetoothOffsetMs !== 'number' ||
          !Number.isFinite(body.bluetoothOffsetMs) ||
          body.bluetoothOffsetMs < -300 ||
          body.bluetoothOffsetMs > 400)
      ) {
        return jsonResp({ error: 'bluetoothOffsetMs must be between -300 and 400 ms.' }, 422, cors);
      }
      if (
        body.breathBpm !== undefined &&
        (typeof body.breathBpm !== 'number' || !Number.isFinite(body.breathBpm) || body.breathBpm < 5 || body.breathBpm > 7)
      ) {
        return jsonResp({ error: 'breathBpm must be between 5.0 and 7.0 breaths/min.' }, 422, cors);
      }
      if (
        body.sleepFadeMinutes !== undefined &&
        (typeof body.sleepFadeMinutes !== 'number' ||
          !Number.isFinite(body.sleepFadeMinutes) ||
          body.sleepFadeMinutes < 20 ||
          body.sleepFadeMinutes > 40)
      ) {
        return jsonResp({ error: 'sleepFadeMinutes must be between 20 and 40 minutes.' }, 422, cors);
      }
      if (body.tuningHz !== undefined && body.tuningHz !== 432 && body.tuningHz !== 440) {
        return jsonResp({ error: 'tuningHz must be 432 or 440.' }, 422, cors);
      }
      const allowedProfiles = new Set(['calm', 'focus', 'devotional_uplift', 'sleep']);
      if (body.soundProfile !== undefined && !allowedProfiles.has(body.soundProfile)) {
        return jsonResp({ error: 'Invalid soundProfile.' }, 422, cors);
      }
      const allowOverride = Boolean(body.allowDuckingOverride);
      if (
        body.targetDuckingLu !== undefined &&
        (typeof body.targetDuckingLu !== 'number' ||
          !Number.isFinite(body.targetDuckingLu) ||
          body.targetDuckingLu < (allowOverride ? 4 : 10) ||
          body.targetDuckingLu > 30)
      ) {
        return jsonResp(
          { error: 'targetDuckingLu must be >= 10 LU (up to 30 LU) unless allowDuckingOverride is enabled.' },
          422,
          cors
        );
      }

      const res = await supabaseRest(env, 'user_music_preferences?on_conflict=user_id', {
        method: 'POST',
        token: identity.token,
        prefer: 'resolution=merge-duplicates,return=representation',
        body: {
          user_id: identity.userId,
          preferences: body,
          target_ducking_lu: typeof body.targetDuckingLu === 'number' ? body.targetDuckingLu : 15.0,
          allow_ducking_override: allowOverride,
          clear_voice_mode: Boolean(body.clearVoiceMode),
          bluetooth_offset_ms: typeof body.bluetoothOffsetMs === 'number' ? Math.round(body.bluetoothOffsetMs) : 0,
          sound_profile: allowedProfiles.has(body.soundProfile) ? body.soundProfile : 'calm',
          tuning_hz: body.tuningHz === 432 ? 432 : 440,
          tanpura_sa: typeof body.tanpuraSa === 'string' ? body.tanpuraSa : 'D',
          breath_pacer_enabled: Boolean(body.breathPacerEnabled),
          breath_bpm: typeof body.breathBpm === 'number' ? body.breathBpm : 6.0,
          sleep_pink_noise: Boolean(body.sleepPinkNoise),
          sleep_fade_minutes: typeof body.sleepFadeMinutes === 'number' ? Math.round(body.sleepFadeMinutes) : 30,
          adaptive_stems_enabled: Boolean(body.adaptiveStemsEnabled),
          experimental_binaural_opt_in: Boolean(body.experimentalBinauralOptIn),
          experimental_biometrics_opt_in: Boolean(body.experimentalBiometricsOptIn),
          experiment_telemetry_opt_in: Boolean(body.experimentTelemetryOptIn),
          has_explicit_music_choice: Boolean(body.hasExplicitMusicChoice),
          updated_at: new Date().toISOString(),
        },
      });
      if (!res.ok) {
        return jsonResp({ error: 'Failed to persist preferences' }, res.status, cors);
      }
      return jsonResp({ ok: true }, 200, cors, { 'Cache-Control': 'no-store' });
    }
  }

  if (pathname === '/api/music/playlists') {
    const identity = await verifySupabaseAuth(request, env);
    if (!identity) {
      return jsonResp({ error: 'Authentication required for personal playlists' }, 401, cors);
    }

    if (request.method === 'GET') {
      const res = await supabaseRest(
        env,
        `music_playlists?kind=eq.user&owner_id=eq.${encodeURIComponent(identity.userId)}&order=updated_at.desc`,
        { token: identity.token }
      );
      const rows = res.ok ? ((await res.json()) as any[]).map(mapDbPlaylistRow) : [];
      return jsonResp({ playlists: rows }, 200, cors, { 'Cache-Control': 'no-store' });
    }

    if (request.method === 'POST') {
      const body = (await request.json().catch(() => null)) as Partial<MusicPlaylist> | null;
      if (!body?.title) return jsonResp({ error: 'Playlist title is required' }, 400, cors);
      const id = body.id || `user-pl-${Date.now().toString(36)}`;
      const res = await supabaseRest(env, 'music_playlists?on_conflict=id', {
        method: 'POST',
        token: identity.token,
        prefer: 'resolution=merge-duplicates,return=representation',
        body: {
          id,
          slug: body.slug || id,
          title: body.title.slice(0, 80),
          title_devanagari: (body.titleDevanagari || body.title).slice(0, 80),
          kind: 'user',
          owner_id: identity.userId,
          track_ids: Array.isArray(body.trackIds) ? body.trackIds : [],
          cover_art_url: body.coverArtUrl || '/assets/darshan/radhavallabh-phool.webp',
          status: 'published',
          updated_at: new Date().toISOString(),
        },
      });
      if (!res.ok) return jsonResp({ error: 'Failed to save playlist' }, res.status, cors);
      return jsonResp({ ok: true, id }, 201, cors);
    }

    if (request.method === 'DELETE') {
      const id = url.searchParams.get('id');
      if (!id) return jsonResp({ error: 'Missing id' }, 400, cors);
      await supabaseRest(
        env,
        `music_playlists?id=eq.${encodeURIComponent(id)}&owner_id=eq.${encodeURIComponent(identity.userId)}&kind=eq.user`,
        { method: 'DELETE', token: identity.token }
      );
      return jsonResp({ ok: true }, 200, cors);
    }
  }

  if (pathname === '/api/music/events' && request.method === 'POST') {
    if (request.headers.get('X-Vrind-Analytics-Consent') !== 'granted') {
      return jsonResp({ accepted: 0, skipped: 'consent_not_granted' }, 202, cors);
    }
    const body = (await request.json().catch(() => null)) as { events?: Array<any> } | null;
    const events = Array.isArray(body?.events) ? body!.events.slice(0, 25) : [];
    const validTypes = new Set(['play', 'skip', 'complete', 'listen']);
    const cleanRows = events
      .filter((e) => e && typeof e.trackId === 'string' && validTypes.has(e.eventType))
      .map((e) => ({
        event_type: e.eventType,
        track_id: String(e.trackId).slice(0, 120),
        playlist_id: e.playlistId ? String(e.playlistId).slice(0, 120) : null,
        mode: e.mode === 'listening' ? 'listening' : 'reading',
        listen_sec: Math.max(0, Math.min(86400, Math.round(Number(e.listenSec) || 0))),
      }));

    if (cleanRows.length > 0 && env.SUPABASE_SERVICE_ROLE_KEY) {
      const writePromise = supabaseRest(env, 'music_analytics_events', {
        method: 'POST',
        body: cleanRows,
      }).catch(() => {});
      if (ctx) ctx.waitUntil(writePromise);
      else await writePromise;
    }

    return jsonResp({ accepted: cleanRows.length }, 202, cors, { 'Cache-Control': 'no-store' });
  }

  // =========================================================================
  // 2. ADMIN / EDITOR CMS ENDPOINTS (`/api/admin/music/*`) — STRICT RBAC
  // =========================================================================

  if (pathname.startsWith('/api/admin/music')) {
    const identity = await verifySupabaseAuth(request, env);
    if (!identity) {
      return jsonResp({ error: 'Authentication required' }, 401, cors);
    }

    if (pathname === '/api/admin/music/me' && request.method === 'GET') {
      return jsonResp(
        {
          userId: identity.userId,
          email: identity.email,
          role: identity.role,
          canManageMusic: identity.role === 'admin' || identity.role === 'editor' || identity.role === 'scholar',
        },
        200,
        cors,
        { 'Cache-Control': 'no-store' }
      );
    }

    if (identity.role !== 'admin' && identity.role !== 'editor' && identity.role !== 'scholar') {
      return jsonResp({ error: 'Forbidden: admin, scholar, or editor role required' }, 403, cors);
    }

    // Upload audio or WebP cover directly to Cloudflare R2 (`VRIND_R2`)
    if (pathname === '/api/admin/music/upload' && request.method === 'POST') {
      const r2Bucket = env.VRIND_R2 || env.vrindopnishad_media;
      if (!r2Bucket) {
        return jsonResp({ error: 'R2 storage bucket (VRIND_R2) is not bound in this environment.' }, 503, cors);
      }

      const form = await request.formData().catch(() => null);
      if (!form) return jsonResp({ error: 'Expected multipart/form-data upload.' }, 400, cors);

      const file = form.get('file');
      const kind = form.get('kind') === 'cover' ? 'cover' : 'audio';
      const rawSlug = String(form.get('slug') || 'track').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'track';
      const bitrateLabel = String(form.get('bitrate') || '128k').replace(/[^a-z0-9]/gi, '');

      if (!(file instanceof File)) {
        return jsonResp({ error: 'Missing file field in multipart upload.' }, 400, cors);
      }

      const validation = validateMusicUploadPayload({
        kind,
        contentType: file.type,
        sizeBytes: file.size,
        filename: file.name,
      });
      if (!validation.ok) {
        return jsonResp({ error: validation.error }, 422, cors);
      }

      const ext = validation.normalizedExt!;
      const objectKey =
        kind === 'cover'
          ? `media/music-covers/${rawSlug}.${ext}`
          : `audio/music/${rawSlug}/${bitrateLabel}.${ext}`;

      const buf = await file.arrayBuffer();
      const contentType =
        ext === 'webp' ? 'image/webp' :
        ext === 'm4a' ? 'audio/mp4' :
        ext === 'webm' ? 'audio/webm' :
        ext === 'ogg' || ext === 'opus' ? 'audio/ogg' :
        ext === 'wav' ? 'audio/wav' :
        'audio/mpeg';

      await r2Bucket.put(objectKey, buf, {
        httpMetadata: {
          contentType,
          cacheControl: 'public, max-age=31536000, immutable',
        },
        customMetadata: {
          uploadedBy: identity.userId,
          slug: rawSlug,
          kind,
        },
      });

      return jsonResp(
        {
          ok: true,
          url: `/${objectKey}`,
          objectKey,
          bytes: buf.byteLength,
          contentType,
        },
        201,
        cors
      );
    }

    // Admin Track CRUD + Hard License Enforcement
    if (pathname === '/api/admin/music/tracks') {
      if (request.method === 'GET') {
        const res = await supabaseRest(env, 'music_tracks?select=*&order=updated_at.desc', { token: identity.token });
        const dbTracks = res.ok ? ((await res.json()) as any[]).map(mapDbTrackRow) : [];
        const builtin = getBuiltinCatalogBundle().tracks;
        const merged = mergeCatalogBundles(
          { version: 'admin', tracks: builtin, playlists: [], mappings: [], fetchedAt: Date.now(), source: 'draft-preview' },
          { tracks: dbTracks },
          { allowDrafts: true }
        ).tracks;
        return jsonResp(
          {
            tracks: merged.map((t) => ({
              ...t,
              licenseStatus: validateTrackLicense(t),
            })),
          },
          200,
          cors,
          { 'Cache-Control': 'no-store' }
        );
      }

      if (request.method === 'POST' || request.method === 'PATCH') {
        const body = (await request.json().catch(() => null)) as Partial<MusicTrack> | null;
        if (!body || !body.title || !body.artist) {
          return jsonResp({ error: 'Track title and artist are required.' }, 400, cors);
        }

        // STRICT PUBLISHING GUARDS: Copyright/license, gapless non-MP3 codec, and AI-vocal approval
        if (body.status === 'published') {
          const check = validateTrackLicense(body);
          const publishCheck = validateTrackForPublish(body);
          if (!check.valid || !publishCheck.valid) {
            return jsonResp(
              {
                error: publishCheck.errors[0] || 'Cannot publish track with incomplete copyright/license metadata.',
                missingFields: check.missingFields,
                validationErrors: publishCheck.errors,
              },
              422,
              cors
            );
          }
        }

        const slug = (body.slug || body.title).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || `track-${Date.now()}`;
        const id = body.id || `track-${slug}`;
        const dbRow = mapTrackToDbRow({ ...body, id, slug }, identity.userId);

        const res = await supabaseRest(env, 'music_tracks?on_conflict=id', {
          method: 'POST',
          token: identity.token,
          prefer: 'resolution=merge-duplicates,return=representation',
          body: dbRow,
        });
        if (!res.ok) {
          const detail = await res.text().catch(() => '');
          return jsonResp({ error: 'Database write failed', detail }, res.status, cors);
        }
        const saved = ((await res.json()) as any[])[0];
        return jsonResp({ ok: true, track: mapDbTrackRow(saved) }, 200, cors);
      }

      if (request.method === 'DELETE') {
        const id = url.searchParams.get('id');
        if (!id) return jsonResp({ error: 'Missing track id' }, 400, cors);
        const res = await supabaseRest(env, `music_tracks?id=eq.${encodeURIComponent(id)}`, {
          method: 'DELETE',
          token: identity.token,
        });
        if (!res.ok) return jsonResp({ error: 'Delete failed' }, res.status, cors);
        return jsonResp({ ok: true, id }, 200, cors);
      }
    }

    // Bulk Track Operations (Publish / Unpublish / Tag / Delete)
    if (pathname === '/api/admin/music/tracks/bulk' && request.method === 'POST') {
      const body = (await request.json().catch(() => null)) as {
        action?: 'publish' | 'unpublish' | 'delete' | 'add_tag';
        trackIds?: string[];
        tag?: string;
      } | null;
      const ids = Array.isArray(body?.trackIds) ? body!.trackIds.filter(Boolean) : [];
      if (!body?.action || ids.length === 0) {
        return jsonResp({ error: 'action and non-empty trackIds[] are required' }, 400, cors);
      }

      const idFilter = `id=in.(${ids.map((id) => encodeURIComponent(id)).join(',')})`;

      if (body.action === 'delete') {
        const res = await supabaseRest(env, `music_tracks?${idFilter}`, {
          method: 'DELETE',
          token: identity.token,
        });
        return jsonResp({ ok: res.ok, affected: ids.length }, res.ok ? 200 : res.status, cors);
      }

      if (body.action === 'unpublish') {
        const res = await supabaseRest(env, `music_tracks?${idFilter}`, {
          method: 'PATCH',
          token: identity.token,
          body: { status: 'draft', updated_at: new Date().toISOString() },
        });
        return jsonResp({ ok: res.ok, affected: ids.length }, res.ok ? 200 : res.status, cors);
      }

      if (body.action === 'publish') {
        // Verify EVERY target track has complete license metadata before bulk publishing
        const checkRes = await supabaseRest(env, `music_tracks?select=*&${idFilter}`, { token: identity.token });
        const rows = checkRes.ok ? ((await checkRes.json()) as any[]).map(mapDbTrackRow) : [];
        const flagged = rows.filter((t) => !validateTrackLicense(t).valid).map((t) => t.id);
        if (flagged.length > 0) {
          return jsonResp(
            {
              error: 'Bulk publish blocked: one or more selected tracks are missing required license metadata.',
              flaggedTrackIds: flagged,
            },
            422,
            cors
          );
        }
        const res = await supabaseRest(env, `music_tracks?${idFilter}`, {
          method: 'PATCH',
          token: identity.token,
          body: { status: 'published', updated_at: new Date().toISOString() },
        });
        return jsonResp({ ok: res.ok, affected: rows.length }, res.ok ? 200 : res.status, cors);
      }

      if (body.action === 'add_tag' && body.tag) {
        const cleanTag = body.tag.trim().toLowerCase();
        const curRes = await supabaseRest(env, `music_tracks?select=id,tags&${idFilter}`, { token: identity.token });
        const rows = curRes.ok ? ((await curRes.json()) as Array<{ id: string; tags: string[] }>) : [];
        for (const row of rows) {
          const nextTags = Array.from(new Set([...(row.tags || []), cleanTag]));
          await supabaseRest(env, `music_tracks?id=eq.${encodeURIComponent(row.id)}`, {
            method: 'PATCH',
            token: identity.token,
            body: { tags: nextTags, updated_at: new Date().toISOString() },
          });
        }
        return jsonResp({ ok: true, affected: rows.length }, 200, cors);
      }
    }

    // Admin Playlists CRUD
    if (pathname === '/api/admin/music/playlists') {
      if (request.method === 'GET') {
        const res = await supabaseRest(env, 'music_playlists?select=*&kind=in.(system,admin)&order=updated_at.desc', {
          token: identity.token,
        });
        const rows = res.ok ? ((await res.json()) as any[]).map(mapDbPlaylistRow) : [];
        return jsonResp({ playlists: rows }, 200, cors);
      }
      if (request.method === 'POST' || request.method === 'PATCH') {
        const body = (await request.json().catch(() => null)) as Partial<MusicPlaylist> | null;
        if (!body?.title) return jsonResp({ error: 'Playlist title required' }, 400, cors);
        const slug = (body.slug || body.title).toLowerCase().replace(/[^a-z0-9-]+/g, '-');
        const id = body.id || `pl-${slug}`;
        const res = await supabaseRest(env, 'music_playlists?on_conflict=id', {
          method: 'POST',
          token: identity.token,
          prefer: 'resolution=merge-duplicates,return=representation',
          body: {
            id,
            slug,
            title: body.title,
            title_devanagari: body.titleDevanagari || body.title,
            description: body.description || null,
            kind: body.kind === 'system' ? 'system' : 'admin',
            mood: body.mood || null,
            prahar_slot: body.praharSlot || null,
            cover_art_url: body.coverArtUrl || '/assets/darshan/radhavallabh-phool.webp',
            track_ids: Array.isArray(body.trackIds) ? body.trackIds : [],
            status: body.status === 'published' ? 'published' : 'draft',
            updated_at: new Date().toISOString(),
          },
        });
        if (!res.ok) return jsonResp({ error: 'Playlist save failed' }, res.status, cors);
        const saved = ((await res.json()) as any[])[0];
        return jsonResp({ ok: true, playlist: mapDbPlaylistRow(saved) }, 200, cors);
      }
      if (request.method === 'DELETE') {
        const id = url.searchParams.get('id');
        if (!id) return jsonResp({ error: 'Missing id' }, 400, cors);
        await supabaseRest(env, `music_playlists?id=eq.${encodeURIComponent(id)}`, {
          method: 'DELETE',
          token: identity.token,
        });
        return jsonResp({ ok: true }, 200, cors);
      }
    }

    // Admin Content-to-Music Versioned Mappings CRUD + Publish
    if (pathname === '/api/admin/music/mappings') {
      if (request.method === 'GET') {
        const res = await supabaseRest(env, 'music_content_mappings?select=*&order=priority.desc,version.desc', {
          token: identity.token,
        });
        const rows = res.ok ? ((await res.json()) as any[]).map(mapDbMappingRow) : [];
        return jsonResp({ mappings: rows }, 200, cors);
      }
      if (request.method === 'POST' || request.method === 'PATCH') {
        const body = (await request.json().catch(() => null)) as Partial<ContentMusicMapping> | null;
        if (!body?.name || !body.scopeLevel) {
          return jsonResp({ error: 'Mapping name and scopeLevel are required' }, 400, cors);
        }
        const id = body.id || `map-${Date.now().toString(36)}`;
        const isPublishing = body.status === 'published';
        const res = await supabaseRest(env, 'music_content_mappings?on_conflict=id', {
          method: 'POST',
          token: identity.token,
          prefer: 'resolution=merge-duplicates,return=representation',
          body: {
            id,
            name: body.name,
            scope_level: body.scopeLevel,
            category: body.category || null,
            grantha_id: body.granthaId || null,
            chapter_id: body.chapterId || null,
            content_type: body.contentType || null,
            content_id: body.contentId || null,
            stanza_start: body.stanzaStart ?? null,
            stanza_end: body.stanzaEnd ?? null,
            match_mood: body.matchMood || null,
            match_raga: body.matchRaga || null,
            match_tags: Array.isArray(body.matchTags) ? body.matchTags : [],
            prahar_slot: body.praharSlot || null,
            track_id: body.isSilent ? null : body.trackId || null,
            playlist_id: body.isSilent ? null : body.playlistId || null,
            is_silent: Boolean(body.isSilent),
            priority: Number(body.priority ?? 50),
            version: Number(body.version ?? 1),
            status: body.status || 'draft',
            published_at: isPublishing ? new Date().toISOString() : null,
            created_by: identity.userId,
            updated_at: new Date().toISOString(),
          },
        });
        if (!res.ok) return jsonResp({ error: 'Mapping save failed' }, res.status, cors);
        const saved = ((await res.json()) as any[])[0];
        return jsonResp({ ok: true, mapping: mapDbMappingRow(saved) }, 200, cors);
      }
      if (request.method === 'DELETE') {
        const id = url.searchParams.get('id');
        if (!id) return jsonResp({ error: 'Missing id' }, 400, cors);
        await supabaseRest(env, `music_content_mappings?id=eq.${encodeURIComponent(id)}`, {
          method: 'DELETE',
          token: identity.token,
        });
        return jsonResp({ ok: true }, 200, cors);
      }
    }

    // Admin Aggregate Analytics Summary
    if (pathname === '/api/admin/music/analytics' && request.method === 'GET') {
      const [eventsRes, tracksRes] = await Promise.all([
        supabaseRest(env, 'music_analytics_events?select=event_type,track_id,playlist_id,listen_sec&order=created_at.desc&limit=5000', {
          token: identity.token,
        }),
        supabaseRest(env, 'music_tracks?select=id,title,license_type,license_source,rights_holder,status', {
          token: identity.token,
        }),
      ]);

      const events = eventsRes.ok ? ((await eventsRes.json()) as any[]) : [];
      const dbTracks = tracksRes.ok ? ((await tracksRes.json()) as any[]) : [];
      const trackTitles = new Map<string, string>();
      for (const bt of getBuiltinCatalogBundle().tracks) trackTitles.set(bt.id, bt.title);
      for (const dt of dbTracks) trackTitles.set(dt.id, dt.title);

      let totalPlays = 0;
      let totalSkips = 0;
      let totalListenSec = 0;
      const byTrack = new Map<string, { plays: number; skips: number; sec: number }>();
      const byPlaylist = new Map<string, number>();

      for (const ev of events) {
        const tid = String(ev.track_id || '');
        if (!tid) continue;
        const entry = byTrack.get(tid) || { plays: 0, skips: 0, sec: 0 };
        if (ev.event_type === 'play') {
          totalPlays += 1;
          entry.plays += 1;
          if (ev.playlist_id) {
            byPlaylist.set(ev.playlist_id, (byPlaylist.get(ev.playlist_id) || 0) + 1);
          }
        } else if (ev.event_type === 'skip') {
          totalSkips += 1;
          entry.skips += 1;
        }
        const sec = Number(ev.listen_sec || 0);
        if (sec > 0) {
          totalListenSec += sec;
          entry.sec += sec;
        }
        byTrack.set(tid, entry);
      }

      const unlicensedDraftCount = dbTracks.filter((t) => !validateTrackLicense(mapDbTrackRow(t)).valid).length;

      const summary: MusicAnalyticsSummary = {
        totalPlays,
        totalListenMinutes: Math.round(totalListenSec / 60),
        totalSkips,
        skipRatePct: totalPlays > 0 ? Math.round((totalSkips / totalPlays) * 100) : 0,
        topTracks: Array.from(byTrack.entries())
          .map(([trackId, s]) => ({
            trackId,
            title: trackTitles.get(trackId) || trackId,
            plays: s.plays,
            listenMinutes: Math.round(s.sec / 60),
            skips: s.skips,
          }))
          .sort((a, b) => b.plays - a.plays)
          .slice(0, 12),
        topPlaylists: Array.from(byPlaylist.entries())
          .map(([playlistId, plays]) => ({ playlistId, title: playlistId, plays }))
          .sort((a, b) => b.plays - a.plays)
          .slice(0, 8),
        unlicensedDraftCount,
      };

      return jsonResp(summary, 200, cors, { 'Cache-Control': 'no-store' });
    }

    // Science v2 Admin: Narration LUFS & Stanza Breath-Segment Editor
    if (pathname === '/api/admin/music/narration-metadata' && (request.method === 'POST' || request.method === 'PUT')) {
      const body = (await request.json().catch(() => null)) as any;
      if (!body?.padId) return jsonResp({ error: 'padId is required' }, 400, cors);
      const res = await supabaseRest(env, 'narration_audio_metadata?on_conflict=pad_id', {
        method: 'POST',
        token: identity.token,
        prefer: 'resolution=merge-duplicates,return=representation',
        body: {
          pad_id: String(body.padId),
          integrated_lufs: Number.isFinite(Number(body.integratedLufs)) ? Number(body.integratedLufs) : -16.0,
          true_peak_dbtp: Number.isFinite(Number(body.truePeakDbtp)) ? Number(body.truePeakDbtp) : null,
          duration_sec: Number.isFinite(Number(body.durationSec)) ? Number(body.durationSec) : null,
          word_timings_json: Array.isArray(body.wordTimings) ? body.wordTimings : [],
          breath_segments_json: Array.isArray(body.breathSegments) ? body.breathSegments : [],
          updated_by: identity.userId,
          updated_at: new Date().toISOString(),
        },
      });
      return jsonResp({ ok: res.ok }, res.ok ? 200 : res.status, cors);
    }

    // Science v2 Admin: Scholar-Reviewed Content Mood Vectors (requires `scholar` role OR independent `admin` != author)
    if (pathname === '/api/admin/music/mood-vectors' && (request.method === 'POST' || request.method === 'PUT')) {
      const body = (await request.json().catch(() => null)) as any;
      if (!body?.id || !body?.scopeLevel) return jsonResp({ error: 'id and scopeLevel are required' }, 400, cors);
      const reviewStatus = body.reviewStatus === 'scholar_reviewed' ? 'scholar_reviewed' : 'draft';

      let existingAuthorId: string | null = null;
      try {
        const existingRes = await supabaseRest(
          env,
          `content_mood_vectors?id=eq.${encodeURIComponent(String(body.id))}&select=created_by`,
          { token: identity.token }
        );
        if (existingRes.ok) {
          const rows = (await existingRes.json()) as Array<{ created_by?: string | null }>;
          existingAuthorId = rows?.[0]?.created_by || null;
        }
      } catch {}

      const authorId = existingAuthorId || body.createdBy || identity.userId;

      if (reviewStatus === 'scholar_reviewed') {
        if (identity.role === 'editor') {
          return jsonResp(
            { error: 'Editors may only save draft mood vectors; scholar role (or independent admin) required for scholar_reviewed.' },
            403,
            cors
          );
        }
        if (identity.role !== 'scholar' && authorId === identity.userId) {
          return jsonResp(
            { error: 'Self-review prohibited: reviewer must differ from author unless reviewed by a designated scholar.' },
            403,
            cors
          );
        }
      }

      const res = await supabaseRest(env, 'content_mood_vectors?on_conflict=id', {
        method: 'POST',
        token: identity.token,
        prefer: 'resolution=merge-duplicates,return=representation',
        body: {
          id: String(body.id),
          scope_level: body.scopeLevel,
          grantha_id: body.granthaId || null,
          chapter_id: body.chapterId || null,
          content_id: body.contentId || null,
          stanza_start: typeof body.stanzaStart === 'number' ? body.stanzaStart : null,
          stanza_end: typeof body.stanzaEnd === 'number' ? body.stanzaEnd : null,
          mood_vector_json: body.vector || { calm: 0.7, devotion: 0.8, contemplation: 0.7, reverence: 0.8, energy: 0.2 },
          review_status: reviewStatus,
          created_by: authorId,
          reviewed_by: reviewStatus === 'scholar_reviewed' ? identity.userId : null,
          reviewed_at: reviewStatus === 'scholar_reviewed' ? new Date().toISOString() : null,
          updated_at: new Date().toISOString(),
        },
      });
      return jsonResp({ ok: res.ok }, res.ok ? 200 : res.status, cors);
    }

    // Science v2 Admin: Silence-Controlled A/B Experiment Management & Guardrail Evaluation
    if (pathname === '/api/admin/music/experiments') {
      if (request.method === 'GET') {
        const [expsRes, metricsRes] = await Promise.all([
          supabaseRest(env, 'music_experiments?select=*&order=updated_at.desc', { token: identity.token }),
          supabaseRest(env, 'music_experiment_metrics?select=experiment_id,arm_id,event_type,metric_value&limit=5000', {
            token: identity.token,
          }),
        ]);
        const dbExps = expsRes.ok ? ((await expsRes.json()) as any[]) : [];
        const metrics = metricsRes.ok ? ((await metricsRes.json()) as any[]) : [];
        const experiments: MusicExperimentSpec[] =
          dbExps.length > 0
            ? dbExps.map((r) => ({
                id: r.id,
                slug: r.slug,
                title: r.title,
                hypothesis: r.hypothesis,
                evidenceFeatureKey: r.evidence_feature_key,
                arms: r.arms_json,
                guardrails: r.guardrails_json,
                status: r.status,
                conclusionSummary: r.conclusion_summary || undefined,
                startedAt: r.started_at || undefined,
                endedAt: r.ended_at || undefined,
              }))
            : PRE_REGISTERED_EXPERIMENTS;

        const evaluations = experiments.map((exp) => {
          const statsByArm: Record<string, ExperimentArmStats> = {};
          for (const arm of exp.arms) {
            statsByArm[arm.id] = {
              armId: arm.id,
              sessions: 0,
              completions: 0,
              musicOffEvents: 0,
              skipEvents: 0,
              complaints: 0,
              calmRatingSum: 0,
              calmRatingCount: 0,
              focusRatingSum: 0,
              focusRatingCount: 0,
              quizCorrect: 0,
              quizTotal: 0,
            };
          }
          for (const m of metrics) {
            if (m.experiment_id !== exp.id || !statsByArm[m.arm_id]) continue;
            const s = statsByArm[m.arm_id];
            if (m.event_type === 'session_end') {
              s.sessions += 1;
              if (Number(m.metric_value) >= 1) s.completions += 1;
            } else if (m.event_type === 'music_off') {
              s.musicOffEvents += 1;
            } else if (m.event_type === 'skip') {
              s.skipEvents += 1;
            } else if (m.event_type === 'complaint') {
              s.complaints += 1;
            } else if (m.event_type === 'calm_rating') {
              s.calmRatingSum += Number(m.metric_value || 0);
              s.calmRatingCount += 1;
            } else if (m.event_type === 'focus_rating') {
              s.focusRatingSum += Number(m.metric_value || 0);
              s.focusRatingCount += 1;
            } else if (m.event_type === 'micro_quiz') {
              s.quizTotal += 1;
              if (Number(m.metric_value) >= 1) s.quizCorrect += 1;
            }
          }
          return {
            experiment: exp,
            statsByArm,
            guardrail: evaluateExperimentGuardrails(exp, statsByArm),
          };
        });

        return jsonResp({ experiments: evaluations }, 200, cors, { 'Cache-Control': 'no-store' });
      }

      if (request.method === 'POST' || request.method === 'PATCH') {
        const body = (await request.json().catch(() => null)) as Partial<MusicExperimentSpec> | null;
        const check = validateExperimentSpec(body || {});
        if (!check.valid) {
          return jsonResp({ error: check.errors[0], validationErrors: check.errors }, 422, cors);
        }
        const res = await supabaseRest(env, 'music_experiments?on_conflict=id', {
          method: 'POST',
          token: identity.token,
          prefer: 'resolution=merge-duplicates,return=representation',
          body: {
            id: body!.id,
            slug: body!.slug || body!.id,
            title: body!.title,
            hypothesis: body!.hypothesis,
            evidence_feature_key: body!.evidenceFeatureKey,
            arms_json: body!.arms,
            guardrails_json: body!.guardrails,
            status: body!.status || 'draft',
            conclusion_summary: body!.conclusionSummary || null,
            updated_at: new Date().toISOString(),
          },
        });
        return jsonResp({ ok: res.ok }, res.ok ? 200 : res.status, cors);
      }
    }

    return jsonResp({ error: 'Unknown admin music endpoint' }, 404, cors);
  }

  return jsonResp({ error: 'Unknown music API endpoint' }, 404, cors);
}
