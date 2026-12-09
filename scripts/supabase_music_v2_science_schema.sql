-- ==============================================================================
-- Vrindopnishad Science-Driven Music System v2 — Hardened Additive SQL Migration
--
-- Safety notes before production run:
-- 1. Take a Supabase point-in-time snapshot or pg_dump backup first (new CHECK
--    constraints validate existing rows).
-- 2. Psychoacoustic columns on `music_tracks` are strictly NULLABLE with NO
--    permissive defaults (fail-closed: unrated tracks are excluded from reading mode).
-- 3. Mood vectors require a distinct `scholar` role (or admin where reviewer != author).
-- 4. Experiments enforce JSON-level `silence_control` arm presence AND >= 25% weight.
-- ==============================================================================

-- 0. Expand user_roles enum to include independent 'scholar' reviewer role
DO $$
BEGIN
    ALTER TABLE public.user_roles DROP CONSTRAINT IF EXISTS user_roles_role_check;
    ALTER TABLE public.user_roles
        ADD CONSTRAINT user_roles_role_check
        CHECK (role IN ('user', 'editor', 'scholar', 'admin'));
END $$;

-- 1. Extend public.music_tracks with Fail-Closed Nullable Psychoacoustic Columns
ALTER TABLE public.music_tracks
    ADD COLUMN IF NOT EXISTS arousal_score NUMERIC(3,2),
    ADD COLUMN IF NOT EXISTS predictability_score NUMERIC(3,2),
    ADD COLUMN IF NOT EXISTS has_lyrics BOOLEAN,
    ADD COLUMN IF NOT EXISTS has_rhythmic_pulse BOOLEAN,
    ADD COLUMN IF NOT EXISTS sound_profile TEXT NOT NULL DEFAULT 'calm',
    ADD COLUMN IF NOT EXISTS reference_pitch_hz NUMERIC(5,1) NOT NULL DEFAULT 440.0,
    ADD COLUMN IF NOT EXISTS loop_codec TEXT,
    ADD COLUMN IF NOT EXISTS stems_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS evidence_tag TEXT NOT NULL DEFAULT 'TRADITIONAL',
    ADD COLUMN IF NOT EXISTS contains_ai_vocals BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS ai_vocal_approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS ai_vocal_disclosure_label TEXT;

-- Enforce FAIL-CLOSED nullable defaults if an earlier v2 draft set permissive defaults
ALTER TABLE public.music_tracks
    ALTER COLUMN arousal_score DROP NOT NULL,
    ALTER COLUMN arousal_score DROP DEFAULT,
    ALTER COLUMN predictability_score DROP NOT NULL,
    ALTER COLUMN predictability_score DROP DEFAULT,
    ALTER COLUMN has_lyrics DROP NOT NULL,
    ALTER COLUMN has_lyrics DROP DEFAULT,
    ALTER COLUMN has_rhythmic_pulse DROP NOT NULL,
    ALTER COLUMN has_rhythmic_pulse DROP DEFAULT;

-- Explicit backfill ONLY for the 8 known calibrated built-in tracks (unrated uploads remain NULL)
UPDATE public.music_tracks SET arousal_score = 0.21, predictability_score = 0.89, has_lyrics = false, has_rhythmic_pulse = false, sound_profile = 'calm', loop_codec = 'procedural', evidence_tag = 'TRADITIONAL' WHERE id = 'vrind-mangala-bhairav';
UPDATE public.music_tracks SET arousal_score = 0.22, predictability_score = 0.90, has_lyrics = false, has_rhythmic_pulse = false, sound_profile = 'calm', loop_codec = 'procedural', evidence_tag = 'RESEARCH-SUPPORTED' WHERE id = 'vrind-nikunj-bilaval';
UPDATE public.music_tracks SET arousal_score = 0.16, predictability_score = 0.94, has_lyrics = false, has_rhythmic_pulse = false, sound_profile = 'focus', loop_codec = 'procedural', evidence_tag = 'EXPERIMENTAL' WHERE id = 'vrind-yamuna-sarang';
UPDATE public.music_tracks SET arousal_score = 0.26, predictability_score = 0.85, has_lyrics = false, has_rhythmic_pulse = false, sound_profile = 'calm', loop_codec = 'procedural', evidence_tag = 'TRADITIONAL' WHERE id = 'vrind-sandhya-yaman';
UPDATE public.music_tracks SET arousal_score = 0.62, predictability_score = 0.65, has_lyrics = false, has_rhythmic_pulse = true, sound_profile = 'devotional_uplift', loop_codec = 'procedural', evidence_tag = 'TRADITIONAL' WHERE id = 'vrind-kirtan-kedar';
UPDATE public.music_tracks SET arousal_score = 0.11, predictability_score = 0.97, has_lyrics = false, has_rhythmic_pulse = false, sound_profile = 'focus', loop_codec = 'procedural', evidence_tag = 'EXPERIMENTAL' WHERE id = 'vrind-dhyana-malkauns';
UPDATE public.music_tracks SET arousal_score = 0.09, predictability_score = 0.98, has_lyrics = false, has_rhythmic_pulse = false, sound_profile = 'sleep', loop_codec = 'procedural', evidence_tag = 'EXPERIMENTAL' WHERE id = 'vrind-shayan-bageshri';
UPDATE public.music_tracks SET arousal_score = 0.21, predictability_score = 0.89, has_lyrics = false, has_rhythmic_pulse = false, sound_profile = 'calm', loop_codec = 'procedural', evidence_tag = 'TRADITIONAL' WHERE id = 'vrind-braj-bhopali';

DO $$
BEGIN
    ALTER TABLE public.music_tracks DROP CONSTRAINT IF EXISTS music_tracks_arousal_range;
    ALTER TABLE public.music_tracks
        ADD CONSTRAINT music_tracks_arousal_range
        CHECK (arousal_score IS NULL OR (arousal_score >= 0 AND arousal_score <= 1));

    ALTER TABLE public.music_tracks DROP CONSTRAINT IF EXISTS music_tracks_predictability_range;
    ALTER TABLE public.music_tracks
        ADD CONSTRAINT music_tracks_predictability_range
        CHECK (predictability_score IS NULL OR (predictability_score >= 0 AND predictability_score <= 1));

    ALTER TABLE public.music_tracks DROP CONSTRAINT IF EXISTS music_tracks_sound_profile_check;
    ALTER TABLE public.music_tracks
        ADD CONSTRAINT music_tracks_sound_profile_check
        CHECK (sound_profile IN ('calm', 'focus', 'devotional_uplift', 'sleep'));

    ALTER TABLE public.music_tracks DROP CONSTRAINT IF EXISTS music_tracks_reference_pitch_check;
    ALTER TABLE public.music_tracks
        ADD CONSTRAINT music_tracks_reference_pitch_check
        CHECK (reference_pitch_hz IN (432.0, 440.0));

    ALTER TABLE public.music_tracks DROP CONSTRAINT IF EXISTS music_tracks_evidence_tag_check;
    ALTER TABLE public.music_tracks
        ADD CONSTRAINT music_tracks_evidence_tag_check
        CHECK (evidence_tag IN ('RESEARCH-SUPPORTED', 'TRADITIONAL', 'EXPERIMENTAL'));

    ALTER TABLE public.music_tracks DROP CONSTRAINT IF EXISTS music_tracks_reading_focus_safety;
    ALTER TABLE public.music_tracks
        ADD CONSTRAINT music_tracks_reading_focus_safety
        CHECK (
            sound_profile <> 'focus'
            OR (
                has_lyrics IS FALSE
                AND has_rhythmic_pulse IS FALSE
                AND arousal_score IS NOT NULL
                AND predictability_score IS NOT NULL
            )
        );

    -- Gapless Codec Guard: Both MP3 and AAC introduce encoder priming/padding frames.
    -- Published `loopable = true` tracks MUST declare `loop_codec` in ('opus', 'ogg', 'wav', 'procedural').
    ALTER TABLE public.music_tracks DROP CONSTRAINT IF EXISTS music_tracks_gapless_no_mp3;
    ALTER TABLE public.music_tracks DROP CONSTRAINT IF EXISTS music_tracks_gapless_codec_guard;
    ALTER TABLE public.music_tracks
        ADD CONSTRAINT music_tracks_gapless_codec_guard
        CHECK (
            NOT (
                status = 'published'
                AND loopable = true
                AND (loop_codec IS NULL OR loop_codec NOT IN ('opus', 'ogg', 'wav', 'procedural'))
            )
        );

    ALTER TABLE public.music_tracks DROP CONSTRAINT IF EXISTS music_tracks_ai_vocal_guard;
    ALTER TABLE public.music_tracks
        ADD CONSTRAINT music_tracks_ai_vocal_guard
        CHECK (
            contains_ai_vocals = false
            OR (
                ai_vocal_approved_by IS NOT NULL
                AND length(trim(coalesce(ai_vocal_disclosure_label, ''))) > 0
            )
        );
END $$;

-- 2. Extend public.user_music_preferences + Explicit Range & Enum CHECK Constraints
ALTER TABLE public.user_music_preferences
    ADD COLUMN IF NOT EXISTS target_ducking_lu NUMERIC(4,1) NOT NULL DEFAULT 15.0,
    ADD COLUMN IF NOT EXISTS allow_ducking_override BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS clear_voice_mode BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS bluetooth_offset_ms INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS sound_profile TEXT NOT NULL DEFAULT 'calm',
    ADD COLUMN IF NOT EXISTS tuning_hz NUMERIC(5,1) NOT NULL DEFAULT 440.0,
    ADD COLUMN IF NOT EXISTS tanpura_sa TEXT NOT NULL DEFAULT 'D',
    ADD COLUMN IF NOT EXISTS breath_pacer_enabled BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS breath_bpm NUMERIC(3,1) NOT NULL DEFAULT 6.0,
    ADD COLUMN IF NOT EXISTS sleep_pink_noise BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS sleep_fade_minutes INTEGER NOT NULL DEFAULT 30,
    ADD COLUMN IF NOT EXISTS adaptive_stems_enabled BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS experimental_binaural_opt_in BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS experimental_biometrics_opt_in BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS experiment_telemetry_opt_in BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS has_explicit_music_choice BOOLEAN NOT NULL DEFAULT false;

DO $$
BEGIN
    ALTER TABLE public.user_music_preferences DROP CONSTRAINT IF EXISTS user_music_prefs_bt_offset_range;
    ALTER TABLE public.user_music_preferences
        ADD CONSTRAINT user_music_prefs_bt_offset_range
        CHECK (bluetooth_offset_ms BETWEEN -300 AND 400);

    ALTER TABLE public.user_music_preferences DROP CONSTRAINT IF EXISTS user_music_prefs_breath_bpm_range;
    ALTER TABLE public.user_music_preferences
        ADD CONSTRAINT user_music_prefs_breath_bpm_range
        CHECK (breath_bpm BETWEEN 5.0 AND 7.0);

    ALTER TABLE public.user_music_preferences DROP CONSTRAINT IF EXISTS user_music_prefs_sleep_fade_range;
    ALTER TABLE public.user_music_preferences
        ADD CONSTRAINT user_music_prefs_sleep_fade_range
        CHECK (sleep_fade_minutes BETWEEN 20 AND 40);

    ALTER TABLE public.user_music_preferences DROP CONSTRAINT IF EXISTS user_music_prefs_tuning_hz_check;
    ALTER TABLE public.user_music_preferences
        ADD CONSTRAINT user_music_prefs_tuning_hz_check
        CHECK (tuning_hz IN (432.0, 440.0));

    ALTER TABLE public.user_music_preferences DROP CONSTRAINT IF EXISTS user_music_prefs_sound_profile_check;
    ALTER TABLE public.user_music_preferences
        ADD CONSTRAINT user_music_prefs_sound_profile_check
        CHECK (sound_profile IN ('calm', 'focus', 'devotional_uplift', 'sleep'));

    ALTER TABLE public.user_music_preferences DROP CONSTRAINT IF EXISTS user_music_prefs_ducking_lu_floor;
    ALTER TABLE public.user_music_preferences
        ADD CONSTRAINT user_music_prefs_ducking_lu_floor
        CHECK (
            target_ducking_lu BETWEEN 4.0 AND 30.0
            AND (allow_ducking_override = true OR target_ducking_lu >= 10.0)
        );
END $$;

-- 3. Narration ITU-R BS.1770 LUFS, Word Timings & Admin Breath Segments
CREATE TABLE IF NOT EXISTS public.narration_audio_metadata (
    pad_id TEXT PRIMARY KEY,
    integrated_lufs NUMERIC(6,2) NOT NULL DEFAULT -16.0,
    true_peak_dbtp NUMERIC(5,2),
    duration_sec NUMERIC(10,3),
    word_timings_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    breath_segments_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.narration_audio_metadata ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read narration metadata" ON public.narration_audio_metadata;
CREATE POLICY "Public read narration metadata" ON public.narration_audio_metadata
    FOR SELECT TO public USING (true);

DROP POLICY IF EXISTS "Admins manage narration metadata" ON public.narration_audio_metadata;
CREATE POLICY "Admins manage narration metadata" ON public.narration_audio_metadata
    FOR ALL TO authenticated
    USING (public.has_music_role(ARRAY['admin', 'editor', 'scholar']))
    WITH CHECK (public.has_music_role(ARRAY['admin', 'editor', 'scholar']));

DROP POLICY IF EXISTS "Service role full access narration metadata" ON public.narration_audio_metadata;
CREATE POLICY "Service role full access narration metadata" ON public.narration_audio_metadata
    FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 4. Scholar-Reviewed Content Mood Vectors (Independent Scholar Role OR Reviewer != Author)
CREATE TABLE IF NOT EXISTS public.content_mood_vectors (
    id TEXT PRIMARY KEY,
    scope_level TEXT NOT NULL CHECK (scope_level IN ('grantha', 'chapter', 'stanza_range', 'content_item')),
    grantha_id TEXT,
    chapter_id TEXT,
    content_id TEXT,
    stanza_start INTEGER,
    stanza_end INTEGER,
    mood_vector_json JSONB NOT NULL DEFAULT '{"calm":0.7,"devotion":0.8,"contemplation":0.7,"reverence":0.8,"energy":0.2}'::jsonb,
    review_status TEXT NOT NULL DEFAULT 'draft' CHECK (review_status IN ('draft', 'scholar_reviewed')),
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.content_mood_vectors
    ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

DO $$
BEGIN
    ALTER TABLE public.content_mood_vectors DROP CONSTRAINT IF EXISTS content_mood_vectors_review_requires_reviewer;
    ALTER TABLE public.content_mood_vectors DROP CONSTRAINT IF EXISTS content_mood_vectors_reviewer_distinct_from_author;
    ALTER TABLE public.content_mood_vectors
        ADD CONSTRAINT content_mood_vectors_reviewer_distinct_from_author
        CHECK (
            review_status <> 'scholar_reviewed'
            OR (
                reviewed_by IS NOT NULL
                AND (created_by IS NULL OR reviewed_by <> created_by)
            )
        );
END $$;

-- Trigger enforcing role separation: Editors may ONLY author 'draft' mood vectors;
-- transitioning to 'scholar_reviewed' requires role = 'scholar', OR role = 'admin' reviewing another author's row.
CREATE OR REPLACE FUNCTION public.enforce_scholar_mood_vector_governance()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    caller_uid UUID := auth.uid();
BEGIN
    IF TG_OP = 'INSERT' AND NEW.created_by IS NULL THEN
        NEW.created_by := caller_uid;
    ELSIF TG_OP = 'UPDATE' AND OLD.created_by IS NOT NULL THEN
        NEW.created_by := OLD.created_by;
    END IF;

    IF NEW.review_status = 'scholar_reviewed' THEN
        IF NEW.reviewed_by IS NULL THEN
            RAISE EXCEPTION 'scholar_reviewed mood vectors require reviewed_by.';
        END IF;

        -- Allow service_role seed/migrations when auth.uid() is NULL, still enforcing reviewer != author
        IF caller_uid IS NOT NULL THEN
            IF NOT public.has_music_role(ARRAY['scholar', 'admin']) THEN
                RAISE EXCEPTION 'Only users with scholar (or independent admin) role can mark a mood vector scholar_reviewed.';
            END IF;
            IF NOT public.has_music_role(ARRAY['scholar']) AND NEW.created_by IS NOT NULL AND NEW.reviewed_by = NEW.created_by THEN
                RAISE EXCEPTION 'Reviewer must differ from author unless reviewed by a designated scholar.';
            END IF;
        END IF;

        IF NEW.created_by IS NOT NULL AND NEW.reviewed_by = NEW.created_by AND (caller_uid IS NULL OR NOT public.has_music_role(ARRAY['scholar'])) THEN
            RAISE EXCEPTION 'Self-review is prohibited: reviewed_by must differ from created_by.';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_scholar_mood_vector_governance ON public.content_mood_vectors;
CREATE TRIGGER trg_enforce_scholar_mood_vector_governance
    BEFORE INSERT OR UPDATE ON public.content_mood_vectors
    FOR EACH ROW EXECUTE FUNCTION public.enforce_scholar_mood_vector_governance();

CREATE INDEX IF NOT EXISTS idx_mood_vectors_status_scope ON public.content_mood_vectors (review_status, scope_level);

ALTER TABLE public.content_mood_vectors ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read scholar-reviewed mood vectors" ON public.content_mood_vectors;
CREATE POLICY "Public read scholar-reviewed mood vectors" ON public.content_mood_vectors
    FOR SELECT TO public USING (review_status = 'scholar_reviewed');

DROP POLICY IF EXISTS "Admins manage content mood vectors" ON public.content_mood_vectors;
DROP POLICY IF EXISTS "Editors author draft mood vectors and scholars review" ON public.content_mood_vectors;
CREATE POLICY "Editors author draft mood vectors and scholars review" ON public.content_mood_vectors
    FOR ALL TO authenticated
    USING (public.has_music_role(ARRAY['admin', 'editor', 'scholar']))
    WITH CHECK (
        (review_status = 'draft' AND public.has_music_role(ARRAY['admin', 'editor', 'scholar']))
        OR (review_status = 'scholar_reviewed' AND public.has_music_role(ARRAY['scholar', 'admin']))
    );

DROP POLICY IF EXISTS "Service role full access mood vectors" ON public.content_mood_vectors;
CREATE POLICY "Service role full access mood vectors" ON public.content_mood_vectors
    FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 5. Silence-Controlled A/B Experiments — Structural JSON Validator (>= 25% Silence Allocation)
CREATE OR REPLACE FUNCTION public.validate_experiment_arms_json(arms JSONB)
RETURNS BOOLEAN
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
    elem JSONB;
    arm_id TEXT;
    weight_num NUMERIC;
    total_weight NUMERIC := 0;
    silence_count INTEGER := 0;
    silence_weight NUMERIC := 0;
BEGIN
    IF arms IS NULL OR jsonb_typeof(arms) <> 'array' OR jsonb_array_length(arms) < 2 THEN
        RETURN FALSE;
    END IF;

    FOR elem IN SELECT * FROM jsonb_array_elements(arms) LOOP
        IF jsonb_typeof(elem) <> 'object' THEN
            RETURN FALSE;
        END IF;
        arm_id := elem->>'id';
        IF arm_id IS NULL OR length(trim(arm_id)) = 0 THEN
            RETURN FALSE;
        END IF;
        IF jsonb_typeof(elem->'weight') <> 'number' THEN
            RETURN FALSE;
        END IF;
        weight_num := (elem->>'weight')::numeric;
        IF weight_num <= 0 OR weight_num >= 1 THEN
            RETURN FALSE;
        END IF;
        total_weight := total_weight + weight_num;
        IF arm_id = 'silence_control' THEN
            silence_count := silence_count + 1;
            silence_weight := weight_num;
        END IF;
    END LOOP;

    IF silence_count <> 1 OR silence_weight < 0.25 THEN
        RETURN FALSE;
    END IF;
    IF abs(total_weight - 1.0) > 0.02 THEN
        RETURN FALSE;
    END IF;

    RETURN TRUE;
END;
$$;

CREATE TABLE IF NOT EXISTS public.music_experiments (
    id TEXT PRIMARY KEY,
    slug TEXT UNIQUE NOT NULL,
    title TEXT NOT NULL,
    hypothesis TEXT NOT NULL,
    evidence_feature_key TEXT NOT NULL,
    arms_json JSONB NOT NULL,
    guardrails_json JSONB NOT NULL,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'running', 'halted_guardrail', 'concluded')),
    conclusion_summary TEXT,
    started_at TIMESTAMPTZ,
    ended_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
    ALTER TABLE public.music_experiments DROP CONSTRAINT IF EXISTS music_experiments_requires_silence_control;
    ALTER TABLE public.music_experiments DROP CONSTRAINT IF EXISTS music_experiments_valid_silence_arms_json;
    ALTER TABLE public.music_experiments
        ADD CONSTRAINT music_experiments_valid_silence_arms_json
        CHECK (public.validate_experiment_arms_json(arms_json));
END $$;

CREATE TABLE IF NOT EXISTS public.music_experiment_assignments (
    experiment_id TEXT NOT NULL REFERENCES public.music_experiments(id) ON DELETE CASCADE,
    subject_hash TEXT NOT NULL,
    arm_id TEXT NOT NULL,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (experiment_id, subject_hash)
);

CREATE TABLE IF NOT EXISTS public.music_experiment_metrics (
    id BIGSERIAL PRIMARY KEY,
    experiment_id TEXT NOT NULL REFERENCES public.music_experiments(id) ON DELETE CASCADE,
    arm_id TEXT NOT NULL,
    subject_hash TEXT,
    event_type TEXT NOT NULL CHECK (
        event_type IN ('session_end', 'focus_rating', 'calm_rating', 'micro_quiz', 'music_off', 'skip', 'complaint')
    ),
    metric_value NUMERIC(8,3),
    surface TEXT,
    reading_mode BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_music_exp_metrics_exp_arm ON public.music_experiment_metrics (experiment_id, arm_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_music_exp_metrics_subject ON public.music_experiment_metrics (subject_hash);
CREATE INDEX IF NOT EXISTS idx_music_exp_assign_subject ON public.music_experiment_assignments (subject_hash);

ALTER TABLE public.music_experiments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.music_experiment_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.music_experiment_metrics ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read active experiments" ON public.music_experiments;
CREATE POLICY "Public read active experiments" ON public.music_experiments
    FOR SELECT TO public USING (status IN ('running', 'concluded'));

DROP POLICY IF EXISTS "Admins manage experiments" ON public.music_experiments;
CREATE POLICY "Admins manage experiments" ON public.music_experiments
    FOR ALL TO authenticated
    USING (public.has_music_role(ARRAY['admin', 'scholar']))
    WITH CHECK (public.has_music_role(ARRAY['admin', 'scholar']));

DROP POLICY IF EXISTS "Service role full access experiments" ON public.music_experiments;
CREATE POLICY "Service role full access experiments" ON public.music_experiments
    FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service role full access experiment assignments" ON public.music_experiment_assignments;
CREATE POLICY "Service role full access experiment assignments" ON public.music_experiment_assignments
    FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service role full access experiment metrics" ON public.music_experiment_metrics;
CREATE POLICY "Service role full access experiment metrics" ON public.music_experiment_metrics
    FOR ALL TO service_role USING (true) WITH CHECK (true);
