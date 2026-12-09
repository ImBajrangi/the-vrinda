-- ==============================================================================
-- Vrindopnishad In-House Music System — Supabase PostgreSQL Schema, RLS & RBAC
-- Idempotent migration: run safely in Supabase SQL Editor or CI migrations.
-- ==============================================================================

-- 1. Role-Based Access Control (RBAC) Table
CREATE TABLE IF NOT EXISTS public.user_roles (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'editor', 'scholar', 'admin')),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_music_role(allowed_roles TEXT[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.user_roles ur
        WHERE ur.user_id = auth.uid()
          AND ur.role = ANY(allowed_roles)
    );
$$;

DROP POLICY IF EXISTS "Users can read own role" ON public.user_roles;
CREATE POLICY "Users can read own role" ON public.user_roles
    FOR SELECT TO authenticated
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins manage user roles" ON public.user_roles;
CREATE POLICY "Admins manage user roles" ON public.user_roles
    FOR ALL TO authenticated
    USING (public.has_music_role(ARRAY['admin']))
    WITH CHECK (public.has_music_role(ARRAY['admin']));

DROP POLICY IF EXISTS "Service role full access for user_roles" ON public.user_roles;
CREATE POLICY "Service role full access for user_roles" ON public.user_roles
    FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 2. Music Tracks Catalog (Hard DB Guardrail Against Publishing Unlicensed Tracks)
CREATE TABLE IF NOT EXISTS public.music_tracks (
    id TEXT PRIMARY KEY,
    slug TEXT UNIQUE NOT NULL,
    title TEXT NOT NULL,
    title_devanagari TEXT NOT NULL DEFAULT '',
    artist TEXT NOT NULL,
    album TEXT NOT NULL DEFAULT 'Vrindopnishad Sanctuary',
    duration_sec INTEGER NOT NULL DEFAULT 0 CHECK (duration_sec >= 0),
    mood TEXT NOT NULL DEFAULT 'devotional'
        CHECK (mood IN ('devotional', 'meditation', 'morning', 'evening', 'kirtan', 'focus', 'night', 'peaceful')),
    raga TEXT,
    instruments TEXT[] NOT NULL DEFAULT '{}'::text[],
    tempo_bpm INTEGER CHECK (tempo_bpm IS NULL OR (tempo_bpm >= 20 AND tempo_bpm <= 240)),
    language TEXT NOT NULL DEFAULT 'Instrumental',
    deity_theme TEXT,
    tags TEXT[] NOT NULL DEFAULT '{}'::text[],
    loopable BOOLEAN NOT NULL DEFAULT true,
    loop_start_sec NUMERIC(10,3),
    loop_end_sec NUMERIC(10,3),
    loudness_lufs NUMERIC(6,2) NOT NULL DEFAULT -18.0,
    audio_variants JSONB NOT NULL DEFAULT '{}'::jsonb,
    synthesis_preset JSONB,
    cover_art_url TEXT NOT NULL DEFAULT '/assets/darshan/radhavallabh-phool.webp',
    license_type TEXT CHECK (
        license_type IS NULL OR
        license_type IN ('original', 'cc0', 'cc-by', 'royalty-free-commercial', 'commissioned')
    ),
    license_source TEXT,
    rights_holder TEXT,
    license_url TEXT,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
    is_default_fallback BOOLEAN NOT NULL DEFAULT false,
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    -- HARD COPYRIGHT GUARD: Published tracks MUST carry complete license metadata
    CONSTRAINT music_tracks_published_requires_license CHECK (
        status <> 'published'
        OR (
            license_type IS NOT NULL
            AND length(trim(coalesce(license_source, ''))) > 0
            AND length(trim(coalesce(rights_holder, ''))) > 0
        )
    )
);

CREATE INDEX IF NOT EXISTS idx_music_tracks_status ON public.music_tracks (status);
CREATE INDEX IF NOT EXISTS idx_music_tracks_mood ON public.music_tracks (mood);
CREATE INDEX IF NOT EXISTS idx_music_tracks_tags ON public.music_tracks USING GIN (tags);

ALTER TABLE public.music_tracks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read published tracks" ON public.music_tracks;
CREATE POLICY "Public read published tracks" ON public.music_tracks
    FOR SELECT TO public
    USING (status = 'published');

DROP POLICY IF EXISTS "Admins manage tracks" ON public.music_tracks;
CREATE POLICY "Admins manage tracks" ON public.music_tracks
    FOR ALL TO authenticated
    USING (public.has_music_role(ARRAY['admin', 'editor']))
    WITH CHECK (public.has_music_role(ARRAY['admin', 'editor']));

DROP POLICY IF EXISTS "Service role full access for music_tracks" ON public.music_tracks;
CREATE POLICY "Service role full access for music_tracks" ON public.music_tracks
    FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 3. Playlists (System, Admin Curated & Personal User Playlists)
CREATE TABLE IF NOT EXISTS public.music_playlists (
    id TEXT PRIMARY KEY,
    slug TEXT UNIQUE NOT NULL,
    title TEXT NOT NULL,
    title_devanagari TEXT NOT NULL DEFAULT '',
    description TEXT,
    kind TEXT NOT NULL DEFAULT 'admin' CHECK (kind IN ('system', 'admin', 'user')),
    owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    mood TEXT,
    prahar_slot TEXT,
    cover_art_url TEXT NOT NULL DEFAULT '/assets/darshan/radhavallabh-phool.webp',
    track_ids TEXT[] NOT NULL DEFAULT '{}'::text[],
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_music_playlists_kind_status ON public.music_playlists (kind, status);
CREATE INDEX IF NOT EXISTS idx_music_playlists_owner ON public.music_playlists (owner_id);

ALTER TABLE public.music_playlists ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read published system/admin playlists" ON public.music_playlists;
CREATE POLICY "Public read published system/admin playlists" ON public.music_playlists
    FOR SELECT TO public
    USING (kind IN ('system', 'admin') AND status = 'published');

DROP POLICY IF EXISTS "Users manage own personal playlists" ON public.music_playlists;
CREATE POLICY "Users manage own personal playlists" ON public.music_playlists
    FOR ALL TO authenticated
    USING (kind = 'user' AND auth.uid() = owner_id)
    WITH CHECK (kind = 'user' AND auth.uid() = owner_id);

DROP POLICY IF EXISTS "Admins manage all playlists" ON public.music_playlists;
CREATE POLICY "Admins manage all playlists" ON public.music_playlists
    FOR ALL TO authenticated
    USING (public.has_music_role(ARRAY['admin', 'editor']))
    WITH CHECK (public.has_music_role(ARRAY['admin', 'editor']));

DROP POLICY IF EXISTS "Service role full access for music_playlists" ON public.music_playlists;
CREATE POLICY "Service role full access for music_playlists" ON public.music_playlists
    FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 4. Hierarchical Versioned Content-to-Music Mappings (With Sacred Silence Flag)
CREATE TABLE IF NOT EXISTS public.music_content_mappings (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    scope_level TEXT NOT NULL CHECK (
        scope_level IN ('platform_default', 'prahar', 'mood_tag', 'category', 'grantha', 'chapter', 'stanza_range', 'content_item')
    ),
    category TEXT,
    grantha_id TEXT,
    chapter_id TEXT,
    content_type TEXT,
    content_id TEXT,
    stanza_start INTEGER,
    stanza_end INTEGER,
    match_mood TEXT,
    match_raga TEXT,
    match_tags TEXT[] NOT NULL DEFAULT '{}'::text[],
    prahar_slot TEXT,
    track_id TEXT REFERENCES public.music_tracks(id) ON DELETE SET NULL,
    playlist_id TEXT REFERENCES public.music_playlists(id) ON DELETE SET NULL,
    is_silent BOOLEAN NOT NULL DEFAULT false,
    priority INTEGER NOT NULL DEFAULT 50,
    version INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
    published_at TIMESTAMPTZ,
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_music_mappings_status_scope ON public.music_content_mappings (status, scope_level);
CREATE INDEX IF NOT EXISTS idx_music_mappings_grantha ON public.music_content_mappings (grantha_id, chapter_id);
CREATE INDEX IF NOT EXISTS idx_music_mappings_content ON public.music_content_mappings (content_type, content_id);

ALTER TABLE public.music_content_mappings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read published mappings" ON public.music_content_mappings;
CREATE POLICY "Public read published mappings" ON public.music_content_mappings
    FOR SELECT TO public
    USING (status = 'published');

DROP POLICY IF EXISTS "Admins manage mappings" ON public.music_content_mappings;
CREATE POLICY "Admins manage mappings" ON public.music_content_mappings
    FOR ALL TO authenticated
    USING (public.has_music_role(ARRAY['admin', 'editor']))
    WITH CHECK (public.has_music_role(ARRAY['admin', 'editor']));

DROP POLICY IF EXISTS "Service role full access for music_content_mappings" ON public.music_content_mappings;
CREATE POLICY "Service role full access for music_content_mappings" ON public.music_content_mappings
    FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 5. Per-User Music Preferences (Cross-Device Cloud Sync)
CREATE TABLE IF NOT EXISTS public.user_music_preferences (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    preferences JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.user_music_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own music preferences" ON public.user_music_preferences;
CREATE POLICY "Users manage own music preferences" ON public.user_music_preferences
    FOR ALL TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Service role full access for user_music_preferences" ON public.user_music_preferences;
CREATE POLICY "Service role full access for user_music_preferences" ON public.user_music_preferences
    FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 6. Privacy-Respecting Anonymous Music Analytics Events (Zero PII / Zero User IDs)
CREATE TABLE IF NOT EXISTS public.music_analytics_events (
    id BIGSERIAL PRIMARY KEY,
    event_type TEXT NOT NULL CHECK (event_type IN ('play', 'skip', 'complete', 'listen')),
    track_id TEXT NOT NULL,
    playlist_id TEXT,
    mode TEXT NOT NULL DEFAULT 'reading' CHECK (mode IN ('reading', 'listening')),
    listen_sec INTEGER NOT NULL DEFAULT 0 CHECK (listen_sec >= 0 AND listen_sec <= 86400),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_music_analytics_created ON public.music_analytics_events (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_music_analytics_track ON public.music_analytics_events (track_id, event_type);

ALTER TABLE public.music_analytics_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins read aggregate analytics" ON public.music_analytics_events;
CREATE POLICY "Admins read aggregate analytics" ON public.music_analytics_events
    FOR SELECT TO authenticated
    USING (public.has_music_role(ARRAY['admin', 'editor']));

DROP POLICY IF EXISTS "Service role full access for music_analytics_events" ON public.music_analytics_events;
CREATE POLICY "Service role full access for music_analytics_events" ON public.music_analytics_events
    FOR ALL TO service_role USING (true) WITH CHECK (true);
