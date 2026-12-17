import React, { useState } from 'react';
import { ChevronRight, Disc3, Pause, Play } from 'lucide-react';
import { PUBLISHED_ALBUMS, PUBLISHED_ALBUM_TRACKS } from '../../data/publishedMusicAlbums';
import { musicEngine } from '../../audio/musicEngine';
import { unlockWebAudioOnGesture } from '../../audio/audioGesturePrimer';
import { useMusicSelector } from '../../hooks/useMusicEngine';
import { IOSSpinner } from '../common/IOSActivityIndicator';
import type { PublishedMusicAlbum } from '../../types/music';

interface HomeMusicAlbumsShelfProps {
  onOpenMusicHub: (albumSlug?: string) => void;
}

export const HomeMusicAlbumsShelf: React.FC<HomeMusicAlbumsShelfProps> = ({ onOpenMusicHub }) => {
  const [busyAlbumId, setBusyAlbumId] = useState<string | null>(null);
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

  return (
    <section
      aria-label="वृन्दोपनिषद् संगीत व भजन संग्रह"
      style={{ cornerShape: 'squircle' } as React.CSSProperties}
      className="w-full bg-white dark:bg-[#1E1914] rounded-[32px] squircle-card p-5 sm:p-7 shadow-[0_2px_16px_rgba(24,24,27,0.025)] mb-6 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div>
          <span className="text-[11px] font-serif font-bold tracking-wide text-amber-800 dark:text-[#FACC15]">
            अष्टयाम भक्ति संगीत · {PUBLISHED_ALBUMS.length} संग्रह · {PUBLISHED_ALBUM_TRACKS.length} भजन व पदावली
          </span>
          <h3 className="font-rozha text-xl sm:text-2xl text-[#1C1611] dark:text-[#F5EFE6] leading-tight mt-0.5">
            वृन्दोपनिषद् संगीत मंदिर — भजन, समाज गायन व स्तोत्र
          </h3>
          <p className="text-xs sm:text-[13px] font-laila text-[#6B5B4B] dark:text-[#B8AE9F] mt-1">
            प्रहर, राग और संतों की वाणी के साथ सुनें — शुद्ध देवनागरी बोल और मूल पद पठन के संग।
          </p>
        </div>

        <button
          type="button"
          onClick={() => onOpenMusicHub()}
          className="w-fit h-10 px-4 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold text-xs font-serif font-bold inline-flex items-center gap-1.5 cursor-pointer active:scale-95 shrink-0"
        >
          <Disc3 className="w-3.5 h-3.5" />
          <span>संगीत मंदिर खोलें</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Concentric Album Grid: outer rounded-[20px] p-2.5 (10px) -> inner rounded-[10px] */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-4">
        {PUBLISHED_ALBUMS.map((album) => {
          const isThisAlbumPlaying = musicSnap.isPlaying && musicSnap.albumId === album.id;
          const isBusy = busyAlbumId === album.id;
          return (
            <div
              key={album.id}
              style={{ cornerShape: 'squircle' } as React.CSSProperties}
              className="rounded-[20px] p-2.5 bg-[#FAF8F4] dark:bg-[#272018] border border-amber-900/10 dark:border-[#3A3024] flex flex-col justify-between gap-2.5"
            >
              <div className="space-y-2">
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
                  <div className="flex items-center justify-between gap-1 text-[10.5px] font-serif text-amber-800 dark:text-[#FACC15] font-bold">
                    <span className="truncate">{album.eraTag}</span>
                    <span className="shrink-0 font-mono text-[10px] opacity-85">{album.trackIds.length} भजन</span>
                  </div>
                  <h4 className="font-serif font-bold text-[13.5px] sm:text-base text-[#1C140D] dark:text-[#F5EFE6] truncate">
                    {album.titleDevanagari}
                  </h4>
                  <p className="text-[11px] font-laila text-[#6B5B4B] dark:text-[#B8AE9F] truncate">
                    राग: {album.ragaSummary}
                  </p>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
