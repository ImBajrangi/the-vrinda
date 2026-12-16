import {
  PUBLISHED_ALBUMS,
  PUBLISHED_ALBUM_TRACKS,
} from '../data/publishedMusicAlbums';
import type { MusicTrack, PublishedMusicAlbum } from '../types/music';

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
    return directMatches;
  }
  return granthaMatches.slice(0, 2);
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
