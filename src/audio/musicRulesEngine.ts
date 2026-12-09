/**
 * Content-to-Music Hierarchical Rules Engine
 *
 * Pure deterministic resolver shared between client and Cloudflare Edge API.
 * Strictly respects sacred silence overrides, admin precedence, stanza ranges,
 * Raga/Mood/Tag affinity, and Vrindavan Ashtayama time-of-day prahars.
 *
 * Precedence Order (highest -> lowest):
 *   1. Sacred Silence override (item -> stanza_range -> chapter -> grantha -> category)
 *   2. Exact Content Item mapping (contentType + contentId)
 *   3. Stanza Range mapping (granthaId + chapterId + stanzaStart..stanzaEnd)
 *   4. Chapter mapping (granthaId + chapterId)
 *   5. Book / Grantha mapping (granthaId)
 *   6. Category / Surface mapping (category)
 *   7. Mood / Raga / Tag pool match (direct rule OR dynamic catalog match)
 *   8. Optional Vrindavan Ashtayama Time-of-Day Prahar mapping
 *   9. Platform Default Fallback
 */

import {
  isTrackEligibleForReadingMode,
  validateTrackForPublish,
  validateTrackLicense,
  type AshtayamaPraharSlot,
  type ContentMoodVector,
  type ContentMusicContext,
  type ContentMusicMapping,
  type MusicCatalogBundle,
  type MusicMood,
  type MusicRuleResolution,
  type MusicTrack,
  type SoundProfile,
} from '../types/music';

function norm(val?: string | null): string {
  return String(val || '').trim().toLowerCase();
}

/**
 * Maps current local clock hour (IST / local browser time) to one of Vrindavan's
 * 8 Ashtayama Prahars cleanly without pulling heavy panchang tables into music chunks.
 */
export function resolveCurrentPraharSlot(date: Date = new Date()): AshtayamaPraharSlot {
  const h = date.getHours() + date.getMinutes() / 60;
  if (h >= 3.5 && h < 6.0) return 'mangala';
  if (h >= 6.0 && h < 8.5) return 'shringar';
  if (h >= 8.5 && h < 10.75) return 'gwal';
  if (h >= 10.75 && h < 14.5) return 'rajbhog';
  if (h >= 14.5 && h < 16.5) return 'utthapan';
  if (h >= 16.5 && h < 18.0) return 'bhog';
  if (h >= 18.0 && h < 20.5) return 'sandhya';
  return 'shayan';
}

const PRAHAR_TO_FALLBACK_MOOD: Record<AshtayamaPraharSlot, MusicMood> = {
  mangala: 'morning',
  shringar: 'morning',
  gwal: 'devotional',
  rajbhog: 'focus',
  utthapan: 'peaceful',
  bhog: 'devotional',
  sandhya: 'evening',
  shayan: 'night',
};

function getPlayableTracks(
  catalog: MusicCatalogBundle,
  includeDrafts: boolean,
  readingMode: boolean,
  soundProfile?: SoundProfile
): { tracks: MusicTrack[]; filteredOutForReadingCount: number } {
  let filteredOutForReadingCount = 0;
  const published = catalog.tracks.filter((t) => {
    if (!includeDrafts && t.status !== 'published') return false;
    if (t.status === 'published' && (!validateTrackLicense(t).valid || !validateTrackForPublish(t).valid)) return false;
    return true;
  });

  const modeFiltered = published.filter((t) => {
    if (readingMode) {
      const check = isTrackEligibleForReadingMode(t);
      if (!check.eligible) {
        filteredOutForReadingCount += 1;
        return false;
      }
    }
    return true;
  });

  if (soundProfile && !(readingMode && soundProfile === 'devotional_uplift')) {
    const profilePreferred = modeFiltered.filter((t) => t.soundProfile === soundProfile);
    if (profilePreferred.length > 0) {
      // Keep profile-matching tracks prioritized while retaining eligible fallback tracks
      const rest = modeFiltered.filter((t) => t.soundProfile !== soundProfile);
      return { tracks: [...profilePreferred, ...rest], filteredOutForReadingCount };
    }
  }

  return { tracks: modeFiltered, filteredOutForReadingCount };
}

/**
 * Resolves a scholar-reviewed ContentMoodVector for adaptive stems modulation.
 * Strictly ignores any `draft` or unreviewed vectors per Part A9 & Part D.
 */
export function resolveScholarMoodVector(
  ctx: ContentMusicContext,
  vectors: ContentMoodVector[]
): ContentMoodVector | null {
  const reviewed = vectors.filter(
    (v) =>
      v.reviewStatus === 'scholar_reviewed' &&
      Boolean(v.reviewedBy) &&
      (!v.createdBy || v.reviewedBy !== v.createdBy)
  );
  if (reviewed.length === 0) return null;
  const cId = norm(ctx.contentId);
  const gId = norm(ctx.granthaId);
  const chId = norm(ctx.chapterId);

  if (cId) {
    const item = reviewed.find((v) => v.scopeLevel === 'content_item' && norm(v.contentId) === cId);
    if (item) return item;
  }
  if (gId && typeof ctx.stanzaIndex === 'number' && ctx.stanzaIndex >= 0) {
    const stanzaNum = ctx.stanzaIndex + 1;
    const range = reviewed.find(
      (v) =>
        v.scopeLevel === 'stanza_range' &&
        norm(v.granthaId) === gId &&
        (!v.chapterId || !chId || norm(v.chapterId) === chId) &&
        typeof v.stanzaStart === 'number' &&
        typeof v.stanzaEnd === 'number' &&
        stanzaNum >= v.stanzaStart &&
        stanzaNum <= v.stanzaEnd
    );
    if (range) return range;
  }
  if (gId && chId) {
    const ch = reviewed.find((v) => v.scopeLevel === 'chapter' && norm(v.granthaId) === gId && norm(v.chapterId) === chId);
    if (ch) return ch;
  }
  if (gId) {
    const g = reviewed.find((v) => v.scopeLevel === 'grantha' && norm(v.granthaId) === gId);
    if (g) return g;
  }
  return null;
}

function resolveTracksForMapping(
  mapping: ContentMusicMapping,
  playableTracks: MusicTrack[],
  catalog: MusicCatalogBundle
): { trackId?: string; playlistId?: string; trackPoolIds: string[] } {
  const playableIds = new Set(playableTracks.map((t) => t.id));
  const pool: string[] = [];

  if (mapping.trackId && playableIds.has(mapping.trackId)) {
    pool.push(mapping.trackId);
  }

  if (mapping.playlistId) {
    const pl = catalog.playlists.find((p) => p.id === mapping.playlistId);
    if (pl) {
      for (const tid of pl.trackIds) {
        if (playableIds.has(tid) && !pool.includes(tid)) {
          pool.push(tid);
        }
      }
    }
  }

  if (mapping.matchMood) {
    for (const t of playableTracks) {
      if (t.mood === mapping.matchMood && !pool.includes(t.id)) {
        pool.push(t.id);
      }
    }
  }

  return {
    trackId: pool[0],
    playlistId: mapping.playlistId,
    trackPoolIds: pool,
  };
}

function sortRulesDescending(rules: ContentMusicMapping[]): ContentMusicMapping[] {
  return [...rules].sort((a, b) => {
    // Silent rules win ties within the exact same scope level
    if (a.isSilent !== b.isSilent) return a.isSilent ? -1 : 1;
    if ((b.priority || 0) !== (a.priority || 0)) return (b.priority || 0) - (a.priority || 0);
    return (b.version || 0) - (a.version || 0);
  });
}

export function resolveMusicForContext(
  ctx: ContentMusicContext,
  catalog: MusicCatalogBundle,
  options?: {
    useTimeOfDay?: boolean;
    preferredMoods?: MusicMood[];
    includeDrafts?: boolean;
    readingMode?: boolean;
    soundProfile?: SoundProfile;
    now?: Date;
  }
): MusicRuleResolution {
  const includeDrafts = Boolean(options?.includeDrafts);
  const readingMode = Boolean(options?.readingMode);
  const { tracks: playableTracks, filteredOutForReadingCount } = getPlayableTracks(
    catalog,
    includeDrafts,
    readingMode,
    options?.soundProfile
  );
  const activeMappings = catalog.mappings.filter((m) =>
    includeDrafts ? m.status === 'draft' || m.status === 'published' : m.status === 'published'
  );

  if (ctx.isExplicitSilent) {
    return {
      source: 'silent_rule',
      isSilent: true,
      trackPoolIds: [],
      reason: 'Content marked silent by author/editor',
    };
  }

  const cType = norm(ctx.contentType);
  const cId = norm(ctx.contentId);
  const gId = norm(ctx.granthaId);
  const chId = norm(ctx.chapterId);
  const cat = norm(ctx.category || ctx.surface);
  const raga = norm(ctx.raga);
  const ctxTags = (ctx.tags || []).map(norm).filter(Boolean);
  const prahar = ctx.praharSlot || resolveCurrentPraharSlot(options?.now);

  const tryScope = (
    source: MusicRuleResolution['source'],
    predicate: (m: ContentMusicMapping) => boolean,
    label: string
  ): MusicRuleResolution | null => {
    const candidates = sortRulesDescending(activeMappings.filter(predicate));
    for (const rule of candidates) {
      if (rule.isSilent) {
        return {
          source: 'silent_rule',
          isSilent: true,
          mappingId: rule.id,
          mappingName: rule.name,
          trackPoolIds: [],
          reason: `Sacred silence rule: ${rule.name}`,
        };
      }
      const resolved = resolveTracksForMapping(rule, playableTracks, catalog);
      if (resolved.trackPoolIds.length > 0) {
        const isPrahar = source === 'prahar';
        return {
          source,
          isSilent: false,
          mappingId: rule.id,
          mappingName: rule.name,
          playlistId: resolved.playlistId,
          trackId: resolved.trackId,
          trackPoolIds: resolved.trackPoolIds,
          reason: `${label}: ${rule.name}`,
          evidenceTag: isPrahar ? 'TRADITIONAL' : readingMode ? 'RESEARCH-SUPPORTED' : 'TRADITIONAL',
          basisLabel: isPrahar ? 'Traditional timing' : readingMode ? 'Low-arousal instrumental reading gate' : 'Curated mapping',
          filteredOutForReadingCount,
        };
      }
    }
    return null;
  };

  // 1. Exact Content Item
  if (cId) {
    const res = tryScope(
      'content_item',
      (m) =>
        m.scopeLevel === 'content_item' &&
        norm(m.contentId) === cId &&
        (!m.contentType || !cType || norm(m.contentType) === cType),
      'Matched item'
    );
    if (res) return res;
  }

  // 2. Stanza Range (1-based or 0-based inclusive check cleanly aligned to 1-based stanza numbers)
  if (gId && typeof ctx.stanzaIndex === 'number' && ctx.stanzaIndex >= 0) {
    const stanzaNum = ctx.stanzaIndex + 1;
    const res = tryScope(
      'stanza_range',
      (m) =>
        m.scopeLevel === 'stanza_range' &&
        norm(m.granthaId) === gId &&
        (!m.chapterId || !chId || norm(m.chapterId) === chId) &&
        typeof m.stanzaStart === 'number' &&
        typeof m.stanzaEnd === 'number' &&
        stanzaNum >= m.stanzaStart &&
        stanzaNum <= m.stanzaEnd,
      'Matched stanza range'
    );
    if (res) return res;
  }

  // 3. Chapter
  if (gId && chId) {
    const res = tryScope(
      'chapter',
      (m) => m.scopeLevel === 'chapter' && norm(m.granthaId) === gId && norm(m.chapterId) === chId,
      'Matched chapter'
    );
    if (res) return res;
  }

  // 4. Book / Grantha
  if (gId) {
    const res = tryScope(
      'grantha',
      (m) => m.scopeLevel === 'grantha' && norm(m.granthaId) === gId,
      'Matched scripture'
    );
    if (res) return res;
  }

  // 5. Category / Surface
  if (cat) {
    const res = tryScope(
      'category',
      (m) => m.scopeLevel === 'category' && norm(m.category) === cat,
      'Matched section'
    );
    if (res) return res;
  }

  // 6. Explicit Mood / Raga / Tag mapping rule
  if (raga || ctx.moodHint || ctxTags.length > 0) {
    const ruleHit = tryScope(
      'mood_raga_tag',
      (m) => {
        if (m.scopeLevel !== 'mood_tag') return false;
        if (m.matchRaga && raga && (raga.includes(norm(m.matchRaga)) || norm(m.matchRaga).includes(raga))) {
          return true;
        }
        if (m.matchMood && ctx.moodHint && m.matchMood === ctx.moodHint) {
          return true;
        }
        if (m.matchTags?.length && ctxTags.length > 0) {
          const ruleTags = m.matchTags.map(norm);
          return ctxTags.some((t) => ruleTags.includes(t));
        }
        return false;
      },
      'Matched mood/raga rule'
    );
    if (ruleHit) return ruleHit;

    // Dynamic catalog Raga & Tag scoring fallback
    const scored = playableTracks
      .map((track) => {
        let score = 0;
        const tRaga = norm(track.raga);
        if (raga && tRaga && (raga.includes(tRaga) || tRaga.includes(raga))) score += 50;
        if (ctx.moodHint && track.mood === ctx.moodHint) score += 35;
        const tTags = track.tags.map(norm);
        for (const tag of ctxTags) {
          if (tTags.includes(tag) || norm(track.deityTheme).includes(tag)) score += 15;
        }
        if (options?.preferredMoods?.includes(track.mood)) score += 8;
        return { track, score };
      })
      .filter((x) => x.score >= 15)
      .sort((a, b) => b.score - a.score);

    if (scored.length > 0) {
      const topIds = scored.map((s) => s.track.id);
      return {
        source: 'mood_raga_tag',
        isSilent: false,
        trackId: topIds[0],
        trackPoolIds: topIds,
        reason: raga ? `Matched raga affinity (${ctx.raga})` : 'Matched mood & theme pool',
      };
    }
  }

  // 7. Optional Vrindavan Ashtayama Time-of-Day Prahar
  if (options?.useTimeOfDay !== false) {
    const praharHit = tryScope(
      'prahar',
      (m) => m.scopeLevel === 'prahar' && m.praharSlot === prahar,
      `Ashtayama ${prahar} prahar`
    );
    if (praharHit) return praharHit;

    const fallbackMood = PRAHAR_TO_FALLBACK_MOOD[prahar];
    const moodTracks = playableTracks.filter((t) => t.mood === fallbackMood);
    if (moodTracks.length > 0) {
      return {
        source: 'prahar',
        isSilent: false,
        trackId: moodTracks[0].id,
        trackPoolIds: moodTracks.map((t) => t.id),
        reason: `Traditional timing • Ashtayama ${prahar} (${fallbackMood})`,
        evidenceTag: 'TRADITIONAL',
        basisLabel: 'Traditional timing',
        filteredOutForReadingCount,
      };
    }
  }

  // 8. Platform Default rule
  const defaultHit = tryScope(
    'platform_default',
    (m) => m.scopeLevel === 'platform_default',
    'Platform default'
  );
  if (defaultHit) return defaultHit;

  // 9. Hard safe fallback to any published fallback/first track
  const fallbackTracks = playableTracks.filter((t) => t.isDefaultFallback);
  const chosen = fallbackTracks.length > 0 ? fallbackTracks : playableTracks;
  if (chosen.length > 0) {
    return {
      source: 'platform_default',
      isSilent: false,
      trackId: chosen[0].id,
      trackPoolIds: chosen.map((t) => t.id),
      reason: 'Curated serene sanctuary fallback',
    };
  }

  return {
    source: 'none',
    isSilent: false,
    trackPoolIds: [],
    reason: 'No published tracks available',
  };
}
