import React, { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Disc3, Pause, Play } from 'lucide-react';
import { PUBLISHED_ALBUMS, PUBLISHED_ALBUM_TRACKS } from '../../data/publishedMusicAlbums';
import { musicEngine } from '../../audio/musicEngine';
import { unlockWebAudioOnGesture } from '../../audio/audioGesturePrimer';
import { useMusicSelector } from '../../hooks/useMusicEngine';
import { IOSSpinner } from '../common/IOSActivityIndicator';
import type { PublishedMusicAlbum } from '../../types/music';

interface HomeMusicAlbumsShelfProps {
  onOpenMusicHub: (albumSlug?: string) => void;
}

const FEATURED_HOME_COUNT = 8;

export const HomeMusicAlbumsShelf: React.FC<HomeMusicAlbumsShelfProps> = ({ onOpenMusicHub }) => {
  const [busyAlbumId, setBusyAlbumId] = useState<string | null>(null);
  const railRef = useRef<HTMLDivElement | null>(null);
  const musicSnap = useMusicSelector(
    (s) => ({
      isPlaying: s.isPlaying,
      currentTrackId: s.currentTrack?.id,
      albumId: s.currentTrack?.albumId,
    }),
    (a, b) =>
      a.isPlaying === b.isPlaying &&
      a.currentTrackId === b.currentTrackId &&
      a.albumId === b.albumId
  );

  const featuredAlbums = PUBLISHED_ALBUMS.slice(0, FEATURED_HOME_COUNT);

  const handlePlayAlbum = async (album: PublishedMusicAlbum) => {
    unlockWebAudioOnGesture();
    if (busyAlbumId) return;
    setBusyAlbumId(album.id);
    try {
      if (musicSnap.isPlaying && musicSnap.albumId === album.id) {
        musicEngine.pause();
        return;
      }
      await musicEngine.playPlaylist(album.id, album.featuredTrackId, { listeningSession: true });
    } finally {
      setBusyAlbumId(null);
    }
  };

  const scrollRail = (dir: -1 | 1) => {
    const el = railRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(260, el.clientWidth * 0.72), behavior: 'smooth' });
  };

  return (
    <section
      aria-label="वृन्दोपनिषद् संगीत व भजन संग्रह"
      className="w-full bg-white dark:bg-[#1E1914] border border-amber-900/10 dark:border-white/[0.06] rounded-[28px] p-4 sm:p-6 shadow-[0_2px_16px_rgba(24,24,27,0.025)] mb-6 space-y-4 overflow-hidden"
    >
      {/* Crisp Editorial Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <span className="text-[11px] font-serif font-bold tracking-wide text-amber-800 dark:text-[#FACC15] block truncate">
            अष्टयाम भक्ति संगीत · {PUBLISHED_ALBUMS.length} संग्रह · {PUBLISHED_ALBUM_TRACKS.length} भजन
          </span>
          <h3 className="font-rozha text-xl sm:text-[26px] text-[#1C1611] dark:text-[#F5EFE6] leading-tight mt-0.5 truncate">
            वृन्दोपनिषद् संगीत मंदिर
          </h3>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => scrollRail(-1)}
            aria-label="पिछले संग्रह देखें"
            className="hidden sm:flex w-9 h-9 rounded-full bg-[#FAF6EE] dark:bg-[#28211A] border border-amber-900/10 dark:border-white/[0.08] text-[#5C4B3B] dark:text-[#D6CCBE] items-center justify-center cursor-pointer active:scale-95"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollRail(1)}
            aria-label="अगले संग्रह देखें"
            className="hidden sm:flex w-9 h-9 rounded-full bg-[#FAF6EE] dark:bg-[#28211A] border border-amber-900/10 dark:border-white/[0.08] text-[#5C4B3B] dark:text-[#D6CCBE] items-center justify-center cursor-pointer active:scale-95"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onOpenMusicHub()}
            className="h-9 px-3.5 sm:px-4 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold text-xs font-serif font-bold inline-flex items-center gap-1.5 cursor-pointer active:scale-95 whitespace-nowrap"
          >
            <Disc3 className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">सभी सुनें</span>
            <ChevronRight className="w-3.5 h-3.5 shrink-0" />
          </button>
        </div>
      </div>

      {/* Sleek Horizontal Snap Showcase (compact height, effortless swipe on mobile) */}
      <div
        ref={railRef}
        className="flex gap-3 sm:gap-3.5 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-1 -mx-4 px-4 sm:-mx-6 sm:px-6"
      >
        {featuredAlbums.map((album) => {
          const isThisAlbumPlaying = musicSnap.isPlaying && musicSnap.albumId === album.id;
          const isBusy = busyAlbumId === album.id;
          return (
            <div
              key={album.id}
              className={`w-[164px] sm:w-[192px] md:w-[208px] shrink-0 snap-start rounded-[20px] p-2.5 border flex flex-col gap-2 transition-colors ${
                isThisAlbumPlaying
                  ? 'bg-[#FEF3C7] dark:bg-[#2B2216] border-amber-500/45'
                  : 'bg-[#FAF8F4] dark:bg-[#251E18] border-amber-900/10 dark:border-white/[0.06]'
              }`}
            >
              {/* Concentric R_outer=20 - p=10 -> R_inner=10 */}
              <div className="relative w-full aspect-square rounded-[10px] overflow-hidden bg-[#1C140D]">
                <button
                  type="button"
                  onClick={() => onOpenMusicHub(album.slug)}
                  aria-label={`${album.titleDevanagari} संग्रह खोलें`}
                  className="absolute inset-0 w-full h-full cursor-pointer"
                >
                  <img
                    src={album.coverArtUrl}
                    alt={`${album.titleDevanagari} — ${album.title}`}
                    loading="lazy"
                    className="w-full h-full object-cover"
                    decoding="async"
                  />
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  aria-busy={isBusy}
                  aria-label={isThisAlbumPlaying ? `${album.titleDevanagari} रोकें` : `${album.titleDevanagari} सुनें`}
                  onClick={() => void handlePlayAlbum(album)}
                  className="absolute right-2 bottom-2 w-10 h-10 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold shadow-[0_6px_14px_rgba(0,0,0,0.28)] flex items-center justify-center cursor-pointer active:scale-95 disabled:opacity-70"
                >
                  {isBusy ? (
                    <IOSSpinner size="xs" theme="amber" />
                  ) : isThisAlbumPlaying ? (
                    <Pause className="w-4 h-4 fill-current" />
                  ) : (
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  )}
                </button>
              </div>

              <button
                type="button"
                onClick={() => onOpenMusicHub(album.slug)}
                className="text-left w-full min-w-0 cursor-pointer px-0.5 space-y-0.5"
              >
                <h4 className="font-serif font-bold text-[13.5px] sm:text-[14.5px] text-[#1C140D] dark:text-[#F5EFE6] truncate">
                  {album.titleDevanagari}
                </h4>
                <p className="text-[11px] font-laila text-[#6B5B4B] dark:text-[#B8AE9F] truncate">
                  {album.trackIds.length} भजन · {album.ragaSummary}
                </p>
              </button>
            </div>
          );
        })}

        {/* Clean "See All 18 Albums" End Card */}
        <button
          type="button"
          onClick={() => onOpenMusicHub()}
          className="w-[152px] sm:w-[172px] shrink-0 snap-start rounded-[20px] p-4 bg-[#FAF6EE] dark:bg-[#241E18] hover:bg-[#FEF08A]/70 dark:hover:bg-[#2E251B] border border-amber-900/10 dark:border-white/[0.08] flex flex-col items-center justify-center gap-2.5 text-center cursor-pointer transition-colors active:scale-95"
        >
          <span className="w-12 h-12 rounded-full bg-[#FEF08A] text-[#422006] flex items-center justify-center">
            <Disc3 className="w-5 h-5" />
          </span>
          <div className="space-y-0.5">
            <p className="font-serif font-bold text-sm text-[#1C140D] dark:text-[#F5EFE6]">
              सभी {PUBLISHED_ALBUMS.length} संग्रह
            </p>
            <p className="text-[11px] font-laila text-[#6B5B4B] dark:text-[#B8AE9F]">
              {PUBLISHED_ALBUM_TRACKS.length} भजन सुनें →
            </p>
          </div>
        </button>
      </div>
    </section>
  );
};
