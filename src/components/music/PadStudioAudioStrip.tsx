import React, { useEffect, useMemo, useState } from 'react';
import { Disc3, Music2, Pause, Play } from 'lucide-react';
import { musicEngine } from '../../audio/musicEngine';
import { unlockWebAudioOnGesture } from '../../audio/audioGesturePrimer';
import {
  getDirectPublishedTracksForPad,
  getPrimaryAlbumForTrack,
  getPublishedTracksForPad,
} from '../../audio/padMusicBridge';
import { useMusicSelector } from '../../hooks/useMusicEngine';
import { IOSSpinner } from '../common/IOSActivityIndicator';
import type { MusicTrack } from '../../types/music';

interface PadStudioAudioStripProps {
  padSlug?: string;
  granthaId?: string;
  onOpenMusicHub?: (albumSlug?: string) => void;
  /** When true, only renders if this exact pad has a direct musical bhajan match. */
  directOnly?: boolean;
  /** Serene single-row compact bar for continuous Padavali reading cards. */
  compact?: boolean;
}

export const PadStudioAudioStrip: React.FC<PadStudioAudioStripProps> = ({
  padSlug,
  granthaId,
  onOpenMusicHub,
  directOnly = false,
  compact = false,
}) => {
  const matchedTracks = useMemo(
    () =>
      directOnly
        ? getDirectPublishedTracksForPad(padSlug)
        : getPublishedTracksForPad(padSlug, granthaId),
    [padSlug, granthaId, directOnly]
  );

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [progressPct, setProgressPct] = useState(0);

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

  const activeTrack: MusicTrack | undefined = useMemo(() => {
    if (matchedTracks.length === 0) return undefined;
    return (
      matchedTracks.find((t) => t.id === selectedId) ||
      matchedTracks.find((t) => t.id === musicSnap.currentTrackId) ||
      matchedTracks[0]
    );
  }, [matchedTracks, selectedId, musicSnap.currentTrackId]);

  const isPlayingThis = Boolean(
    activeTrack && musicSnap.isPlaying && musicSnap.currentTrackId === activeTrack.id
  );
  const isCurrentTrack = Boolean(activeTrack && musicSnap.currentTrackId === activeTrack.id);

  useEffect(() => {
    if (!isCurrentTrack) {
      setProgressPct(0);
      return;
    }
    const sync = () => {
      const s = musicEngine.getSnapshot();
      const dur = s.duration || activeTrack?.durationSec || 0;
      setProgressPct(dur > 0 ? Math.min(100, Math.max(0, (s.currentTime / dur) * 100)) : 0);
    };
    sync();
    return musicEngine.subscribe(() => sync());
  }, [isCurrentTrack, activeTrack?.durationSec]);

  if (!activeTrack) return null;

  const album = getPrimaryAlbumForTrack(activeTrack);
  const isBufferingThis =
    busyId === activeTrack.id ||
    (musicSnap.isBuffering && musicSnap.currentTrackId === activeTrack.id);

  const handleToggle = async (track: MusicTrack, e?: React.MouseEvent) => {
    e?.stopPropagation();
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
      onClick={(e) => e.stopPropagation()}
      className={`relative w-full min-w-0 max-w-full overflow-hidden border transition-colors ${
        compact
          ? 'rounded-[14px] px-2.5 py-2 mb-3.5 bg-[#FAF6EE] dark:bg-[#211A14] border-amber-900/10 dark:border-white/[0.08]'
          : 'rounded-[18px] p-3 bg-[#FAF7F0] dark:bg-[#221B14] border-amber-900/12 dark:border-[#3A3024]'
      } ${!compact ? 'space-y-2' : ''}`}
    >
      {/* Subtle live playback progress hairline */}
      {isCurrentTrack && progressPct > 0 && (
        <div
          aria-hidden="true"
          className="absolute top-0 left-0 right-0 h-[2px] bg-amber-900/10 dark:bg-white/10"
        >
          <div
            className="h-full bg-[#D97706] dark:bg-[#FACC15]"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      )}

      <div className="flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <img
            src={activeTrack.coverArtUrl}
            alt={activeTrack.titleDevanagari}
            className={`${compact ? 'w-9 h-9 rounded-[8px]' : 'w-11 h-11 rounded-[8px]'} object-cover shrink-0 bg-[#1C140D]`}
            decoding="async"
          />
          <div className="min-w-0 flex-1">
            {!compact && (
              <div className="flex items-center gap-1.5">
                <Music2 className="w-3 h-3 text-amber-800 dark:text-[#FACC15] shrink-0" />
                <span className="text-[10.5px] font-serif font-bold text-amber-900 dark:text-[#FACC15] truncate">
                  {isPlayingThis
                    ? 'संगीतमय भजन चल रहा है'
                    : 'इस पद का संगीतमय भजन सुनें'}
                </span>
              </div>
            )}
            <p className={`font-serif font-bold ${compact ? 'text-[12.5px] sm:text-[13px]' : 'text-xs sm:text-[13.5px]'} text-[#1C140D] dark:text-[#F5EFE6] truncate`}>
              {activeTrack.titleDevanagari}
            </p>
            <p className="text-[10.5px] font-laila text-[#6B5B4B] dark:text-[#B8AE9F] truncate">
              {activeTrack.raga ? `राग ${activeTrack.raga}` : ''}
              {activeTrack.taal ? ` · ${activeTrack.taal}` : ''}
              {!compact && activeTrack.editionBadge ? ` · ${activeTrack.editionBadge}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onOpenMusicHub && album && !compact && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenMusicHub(album.slug);
              }}
              className="h-9 px-3 rounded-full bg-white dark:bg-[#14110E] border border-amber-900/12 dark:border-[#3A3024] text-[11.5px] font-serif font-semibold text-[#5C4B3B] dark:text-[#D6CCBE] inline-flex items-center gap-1 cursor-pointer active:scale-95"
            >
              <Disc3 className="w-3.5 h-3.5" />
              <span>संग्रह</span>
            </button>
          )}
          <button
            type="button"
            disabled={isBufferingThis}
            aria-busy={isBufferingThis}
            onClick={(e) => void handleToggle(activeTrack, e)}
            className={`${compact ? 'h-8 px-3 text-[11px]' : 'h-9 px-4 text-xs'} rounded-full font-serif font-bold inline-flex items-center gap-1.5 cursor-pointer active:scale-95 disabled:opacity-70 whitespace-nowrap ${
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
            <span>{isPlayingThis ? 'रोकें' : compact ? 'सुनें' : 'भजन सुनें'}</span>
          </button>
        </div>
      </div>

      {!compact && matchedTracks.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
          {matchedTracks.map((t) => {
            const isSel = t.id === activeTrack.id;
            const isThisPlaying = musicSnap.isPlaying && musicSnap.currentTrackId === t.id;
            return (
              <button
                key={t.id}
                type="button"
                disabled={busyId === t.id}
                aria-busy={busyId === t.id}
                onClick={(e) => void handleToggle(t, e)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-serif whitespace-nowrap shrink-0 cursor-pointer border active:scale-95 ${
                  isSel || isThisPlaying
                    ? 'bg-[#FEF08A] text-[#422006] vrind-on-gold border-amber-400/60 font-bold'
                    : 'bg-white dark:bg-[#14110E] text-[#5C4B3B] dark:text-[#C7BBAE] border-amber-900/12 dark:border-[#3A3024]'
                }`}
              >
                {t.editionBadge || t.titleDevanagari}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
