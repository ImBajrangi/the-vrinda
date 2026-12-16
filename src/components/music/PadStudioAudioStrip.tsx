import React, { useMemo, useState } from 'react';
import { Disc3, Music2, Pause, Play } from 'lucide-react';
import { musicEngine } from '../../audio/musicEngine';
import { unlockWebAudioOnGesture } from '../../audio/audioGesturePrimer';
import { getPrimaryAlbumForTrack, getPublishedTracksForPad } from '../../audio/padMusicBridge';
import { useMusicSelector } from '../../hooks/useMusicEngine';
import { IOSSpinner } from '../common/IOSActivityIndicator';
import type { MusicTrack } from '../../types/music';

interface PadStudioAudioStripProps {
  padSlug?: string;
  granthaId?: string;
  onOpenMusicHub?: (albumSlug?: string) => void;
}

export const PadStudioAudioStrip: React.FC<PadStudioAudioStripProps> = ({
  padSlug,
  granthaId,
  onOpenMusicHub,
}) => {
  const matchedTracks = useMemo(
    () => getPublishedTracksForPad(padSlug, granthaId),
    [padSlug, granthaId]
  );

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const musicSnap = useMusicSelector(
    (s) => ({
      isPlaying: s.isPlaying,
      isBuffering: s.isBuffering,
      currentTrackId: s.currentTrack?.id,
    }),
    (a, b) =>
      a.isPlaying === b.isPlaying &&
      a.isBuffering === b.isBuffering &&
      a.currentTrackId === b.currentTrackId
  );

  if (matchedTracks.length === 0) return null;

  const activeTrack: MusicTrack =
    matchedTracks.find((t) => t.id === selectedId) ||
    matchedTracks.find((t) => t.id === musicSnap.currentTrackId) ||
    matchedTracks[0];
  const album = getPrimaryAlbumForTrack(activeTrack);
  const isPlayingThis = musicSnap.isPlaying && musicSnap.currentTrackId === activeTrack.id;
  const isBufferingThis =
    busyId === activeTrack.id || (musicSnap.isBuffering && musicSnap.currentTrackId === activeTrack.id);

  const handleToggle = async (track: MusicTrack) => {
    unlockWebAudioOnGesture();
    if (busyId) return;
    setSelectedId(track.id);
    setBusyId(track.id);
    try {
      if (musicSnap.currentTrackId === track.id && musicSnap.isPlaying) {
        musicEngine.pause();
        return;
      }
      await musicEngine.playTrack(track.id, {
        playlistId: track.albumId || null,
        queueIds: matchedTracks.map((t) => t.id),
        userInitiated: true,
        listeningSession: true,
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      data-testid="pad-studio-audio-strip"
      className="w-full min-w-0 max-w-full overflow-hidden rounded-[16px] bg-[#FAF8F4] dark:bg-[#221B14] border border-amber-900/10 dark:border-[#3A3024] p-2.5 space-y-2"
    >
      <div className="flex items-center justify-between gap-2.5 flex-wrap">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <img
            src={activeTrack.coverArtUrl}
            alt={activeTrack.titleDevanagari}
            className="w-10 h-10 rounded-[8px] object-cover shrink-0 bg-[#1C140D]"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <Music2 className="w-3 h-3 text-amber-700 dark:text-[#FACC15] shrink-0" />
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-amber-800 dark:text-[#FACC15] truncate">
                {album ? album.titleDevanagari : 'स्टूडियो संगीतमय संस्करण'}
              </span>
            </div>
            <p className="font-serif font-bold text-xs sm:text-[13px] text-[#1C140D] dark:text-[#F5EFE6] truncate">
              {activeTrack.titleDevanagari}
            </p>
            <p className="text-[10.5px] text-[#6B5B4B] dark:text-[#B8AE9F] truncate">
              {activeTrack.raga ? `राग ${activeTrack.raga}` : ''}
              {activeTrack.taal ? ` · ${activeTrack.taal}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onOpenMusicHub && album && (
            <button
              type="button"
              onClick={() => onOpenMusicHub(album.slug)}
              className="h-8 px-2.5 rounded-full bg-white dark:bg-[#14110E] border border-amber-900/10 dark:border-[#3A3024] text-[11px] font-serif font-semibold text-[#5C4B3B] dark:text-[#D6CCBE] inline-flex items-center gap-1 cursor-pointer"
            >
              <Disc3 className="w-3 h-3" />
              <span>एल्बम</span>
            </button>
          )}
          <button
            type="button"
            disabled={isBufferingThis}
            aria-busy={isBufferingThis}
            onClick={() => void handleToggle(activeTrack)}
            className={`h-8 px-3.5 rounded-full text-[11.5px] font-serif font-bold inline-flex items-center gap-1.5 cursor-pointer active:scale-95 disabled:opacity-70 ${
              isPlayingThis
                ? 'bg-[#FEF08A] text-[#422006] vrind-on-gold'
                : 'bg-[#1C140D] text-[#FEF08A] dark:bg-[#FEF08A] dark:text-[#422006] dark:vrind-on-gold'
            }`}
          >
            {isBufferingThis ? (
              <IOSSpinner size="xs" theme="current" />
            ) : isPlayingThis ? (
              <Pause className="w-3 h-3 fill-current" />
            ) : (
              <Play className="w-3 h-3 fill-current ml-0.5" />
            )}
            <span>{isPlayingThis ? 'रोकें' : 'संगीतमय सुनें'}</span>
          </button>
        </div>
      </div>

      {matchedTracks.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
          {matchedTracks.map((t) => {
            const isSel = t.id === activeTrack.id;
            const isThisPlaying = musicSnap.isPlaying && musicSnap.currentTrackId === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => void handleToggle(t)}
                className={`px-2.5 py-1 rounded-full text-[10.5px] font-serif whitespace-nowrap shrink-0 cursor-pointer border ${
                  isSel || isThisPlaying
                    ? 'bg-[#FEF08A] text-[#422006] vrind-on-gold border-amber-400/60 font-bold'
                    : 'bg-white dark:bg-[#14110E] text-[#5C4B3B] dark:text-[#C7BBAE] border-amber-900/10 dark:border-[#3A3024]'
                }`}
              >
                {t.editionBadge || t.title}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
