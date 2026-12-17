import {
  PUBLISHED_ALBUMS,
  PUBLISHED_ALBUM_TRACKS,
} from '../data/publishedMusicAlbums';
import type { MusicTrack, PublishedMusicAlbum } from '../types/music';

function rankPadTrack(track: MusicTrack): number {
  // Prioritize cleanest devotional/studio masters ahead of heavy reverb/alternate cuts
  if (track.albumSlug === 'meera-devanagari-studio') return 0;
  if (track.albumSlug === 'vocal-perfection-studio') return 1;
  if (track.albumSlug === 'rasik-padavali-sangeet') return 2;
  if (track.albumSlug === 'braj-lok-sangeet') return 3;
  if (track.albumSlug === 'sanskrit-mashups') return 4;
  return 5;
}

/**
 * Returns ONLY direct pad-level bhajan matches (sorted cleanest-first), used for
 * serene inline strips inside continuous Padavali reading cards without visual noise.
 */
export function getDirectPublishedTracksForPad(padSlug?: string): MusicTrack[] {
  const normSlug = (padSlug || '').trim().toLowerCase();
  if (!normSlug) return [];
  const matches: MusicTrack[] = [];
  for (const track of PUBLISHED_ALBUM_TRACKS) {
    const slugs = (track.linkedPadSlugs || []).map((s) => s.toLowerCase());
    if (slugs.includes(normSlug)) {
      matches.push(track);
    }
  }
  return matches.sort((a, b) => rankPadTrack(a) - rankPadTrack(b));
}

/**
 * Maps canonical Pad slugs and Grantha IDs directly to published studio albums/tracks
 * so readers can play the exact musical rendition while reading any matching verse.
 */
export function getPublishedTracksForPad(padSlug?: string, granthaId?: string): MusicTrack[] {
  const normSlug = (padSlug || '').trim().toLowerCase();
  const normGrantha = (granthaId || '').trim().toLowerCase();
  if (!normSlug && !normGrantha) return [];

  const directMatches: MusicTrack[] = [];
  const granthaMatches: MusicTrack[] = [];

  for (const track of PUBLISHED_ALBUM_TRACKS) {
    const slugs = (track.linkedPadSlugs || []).map((s) => s.toLowerCase());
    if (normSlug && slugs.includes(normSlug)) {
      directMatches.push(track);
    } else if (normGrantha && (track.linkedGranthaId || '').toLowerCase() === normGrantha) {
      granthaMatches.push(track);
    }
  }

  // Only surface grantha-level matches when no direct pad match exists AND limit to 2 curated items
  if (directMatches.length > 0) {
    return directMatches.sort((a, b) => rankPadTrack(a) - rankPadTrack(b));
  }
  return granthaMatches.sort((a, b) => rankPadTrack(a) - rankPadTrack(b)).slice(0, 2);
}

export function getFeaturedStudioTracksForGrantha(granthaId?: string): MusicTrack[] {
  const norm = (granthaId || '').trim().toLowerCase();
  if (!norm) return [];
  return PUBLISHED_ALBUM_TRACKS.filter(
    (t) => (t.linkedGranthaId || '').toLowerCase() === norm
  );
}

export function getPrimaryAlbumForTrack(track?: MusicTrack | null): PublishedMusicAlbum | undefined {
  if (!track?.albumId) return undefined;
  return PUBLISHED_ALBUMS.find((a) => a.id === track.albumId || a.slug === track.albumSlug);
}

export function getAlbumBySlugOrId(slugOrId?: string | null): PublishedMusicAlbum | undefined {
  if (!slugOrId) return undefined;
  const q = decodeURIComponent(slugOrId).trim().toLowerCase();
  return PUBLISHED_ALBUMS.find((a) => a.slug.toLowerCase() === q || a.id.toLowerCase() === q);
}

export function getTracksForAlbum(albumId: string): MusicTrack[] {
  const album = PUBLISHED_ALBUMS.find((a) => a.id === albumId || a.slug === albumId);
  if (!album) return [];
  const byId = new Map(PUBLISHED_ALBUM_TRACKS.map((t) => [t.id, t]));
  return album.trackIds
    .map((id) => byId.get(id))
    .filter((t): t is MusicTrack => Boolean(t));
}
