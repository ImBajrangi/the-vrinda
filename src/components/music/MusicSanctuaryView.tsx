import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  Disc3,
  Heart,
  Moon,
  Music2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { seo } from '../../services/seoService';
import { musicEngine } from '../../audio/musicEngine';
import { unlockWebAudioOnGesture } from '../../audio/audioGesturePrimer';
import { toggleFavoriteTrack, updateMusicPreferences } from '../../audio/musicPreferences';
import { useMusicSelector } from '../../hooks/useMusicEngine';
import { useSlidingIndicator } from '../../hooks/useSlidingIndicator';
import { IOSSpinner } from '../common/IOSActivityIndicator';
import { PUBLISHED_ALBUMS, PUBLISHED_ALBUM_TRACKS } from '../../data/publishedMusicAlbums';
import { getAlbumBySlugOrId, getPrimaryAlbumForTrack, getTracksForAlbum } from '../../audio/padMusicBridge';
import type { MusicTrack, PublishedMusicAlbum } from '../../types/music';

export interface MusicSanctuaryViewProps {
  initialAlbumSlug?: string;
  onSelectAlbum: (slug: string | null) => void;
  onOpenPad: (slug: string) => void;
  onOpenGrantha: (granthaId: string) => void;
  onNavigateHome: () => void;
}

type CategoryFilter =
  | 'all'
  | 'vocal-perfection-studio'
  | 'sanskrit-mashups'
  | 'braj-lok-sangeet'
  | 'rasik-padavali-sangeet'
  | 'ambient'
  | 'favorites';

const CATEGORY_ITEMS: ReadonlyArray<{ id: CategoryFilter; label: string; shortLabel: string }> = [
  { id: 'all', label: 'समस्त एल्बम (२१)', shortLabel: 'समस्त' },
  { id: 'vocal-perfection-studio', label: 'स्वर-लय-तान स्टूडियो', shortLabel: 'स्टूडियो' },
  { id: 'sanskrit-mashups', label: 'संस्कृत महासंगम', shortLabel: 'संस्कृत' },
  { id: 'braj-lok-sangeet', label: 'भारतीय लोक रस', shortLabel: 'लोक रस' },
  { id: 'rasik-padavali-sangeet', label: 'रसिक पदावली', shortLabel: 'पदावली' },
  { id: 'ambient', label: 'शांत पठन वाद्य', shortLabel: 'पठन वाद्य' },
  { id: 'favorites', label: 'सहेजे गीत', shortLabel: 'सहेजे' },
];

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}

export const MusicSanctuaryView: React.FC<MusicSanctuaryViewProps> = ({
  initialAlbumSlug,
  onSelectAlbum,
  onOpenPad,
  onOpenGrantha,
  onNavigateHome,
}) => {
  const activeAlbum: PublishedMusicAlbum | undefined = useMemo(
    () => getAlbumBySlugOrId(initialAlbumSlug),
    [initialAlbumSlug]
  );

  const [category, setCategory] = useState<CategoryFilter>(() =>
    activeAlbum ? (activeAlbum.slug as CategoryFilter) : 'all'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [mobileLyricsOpen, setMobileLyricsOpen] = useState(false);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubPreviewSec, setScrubPreviewSec] = useState<number | null>(null);
  const [liveTime, setLiveTime] = useState(0);
  const [liveDuration, setLiveDuration] = useState(0);
  const scrubRailRef = useRef<HTMLDivElement | null>(null);
  const scrubTargetRef = useRef<number | null>(null);

  useEffect(() => {
    if (activeAlbum) {
      setCategory(activeAlbum.slug as CategoryFilter);
    } else if (!initialAlbumSlug && category !== 'ambient' && category !== 'favorites') {
      setCategory('all');
    }
  }, [activeAlbum, initialAlbumSlug]);

  useEffect(() => {
    if (activeAlbum) {
      seo.updateSEO({
        tab: 'smaran',
        ogType: 'website',
        title: `${activeAlbum.titleDevanagari} (${activeAlbum.trackIds.length} गीत) • ${activeAlbum.title} | वृन्दोपनिषद् संगीत`,
        description: `${activeAlbum.subtitle} — ${activeAlbum.description}`.slice(0, 160),
        canonicalUrl: `https://bhav.vrindopnishad.in/music/${encodeURIComponent(activeAlbum.slug)}`,
      });
    } else {
      seo.updateSEO({
        tab: 'smaran',
        ogType: 'website',
        title: 'वृन्दोपनिषद् संगीत व एल्बम (४ एल्बम · २१ स्टूडियो भजन) • Vrindopnishad Music Sanctuary',
        description: 'सुनें श्री वृन्दोपनिषद् के ४ प्रामाणिक स्टूडियो एल्बम और २१ उच्च-गुणवत्ता भजन, संस्कृत महासंगम एवं ब्रज लोक रस — सीधे पदों व भावार्थ से जुड़े।',
        canonicalUrl: 'https://bhav.vrindopnishad.in/music',
      });
    }
  }, [activeAlbum]);

  const musicSnap = useMusicSelector(
    (s) => s,
    (a, b) =>
      a.state === b.state &&
      a.isPlaying === b.isPlaying &&
      a.isBuffering === b.isBuffering &&
      a.currentTrack?.id === b.currentTrack?.id &&
      a.activePlaylistId === b.activePlaylistId &&
      a.duration === b.duration &&
      a.errorMessage === b.errorMessage &&
      a.sleepTimer.active === b.sleepTimer.active &&
      a.sleepTimer.mode === b.sleepTimer.mode &&
      a.preferences === b.preferences
  );

  // Sync smooth time display without re-rendering outer React tree from App
  useEffect(() => {
    const syncClock = () => {
      const s = musicEngine.getSnapshot();
      setLiveTime(s.currentTime);
      setLiveDuration(s.duration);
    };
    syncClock();
    const unsub = musicEngine.subscribe((s) => {
      setLiveTime(s.currentTime);
      setLiveDuration(s.duration);
    });
    return unsub;
  }, []);

  const catalog = musicEngine.getCatalog();
  const prefs = musicSnap.preferences;
  const favSet = useMemo(() => new Set(prefs.favoriteTrackIds), [prefs.favoriteTrackIds]);

  const {
    containerRef: mobilePillRef,
    setItemRef: setMobilePillRef,
    pillStyle: mobilePillStyle,
  } = useSlidingIndicator<CategoryFilter>(activeAlbum ? null : category, [Boolean(activeAlbum)]);

  const ambientTracks = useMemo(
    () => catalog.tracks.filter((t) => t.collectionCategory !== 'album'),
    [catalog.tracks]
  );

  const visibleTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let pool: MusicTrack[];
    if (activeAlbum) {
      pool = getTracksForAlbum(activeAlbum.id);
    } else if (category === 'ambient') {
      pool = ambientTracks;
    } else if (category === 'favorites') {
      pool = [...PUBLISHED_ALBUM_TRACKS, ...ambientTracks].filter((t) => favSet.has(t.id));
    } else if (category === 'all') {
      pool = PUBLISHED_ALBUM_TRACKS;
    } else {
      pool = PUBLISHED_ALBUM_TRACKS.filter((t) => t.albumSlug === category);
    }

    if (!q) return pool;
    const searchBase = category === 'all' && !activeAlbum ? [...PUBLISHED_ALBUM_TRACKS, ...ambientTracks] : pool;
    return searchBase.filter((t) => {
      const hay = `${t.title} ${t.titleDevanagari} ${t.artist} ${t.raga || ''} ${t.taal || ''} ${t.album} ${t.tags.join(' ')}`.toLowerCase();
      return hay.includes(q);
    });
  }, [activeAlbum, category, searchQuery, ambientTracks, favSet]);

  const activeDisplayTrack: MusicTrack = useMemo(() => {
    if (musicSnap.currentTrack) return musicSnap.currentTrack;
    if (activeAlbum) {
      return (
        PUBLISHED_ALBUM_TRACKS.find((t) => t.id === activeAlbum.featuredTrackId) ||
        getTracksForAlbum(activeAlbum.id)[0] ||
        PUBLISHED_ALBUM_TRACKS[4]
      );
    }
    return PUBLISHED_ALBUM_TRACKS[4]; // Karni Kar Lai Sur-Lay Studio default preview
  }, [musicSnap.currentTrack, activeAlbum]);

  const activeDisplayAlbum = useMemo(
    () => activeAlbum || getPrimaryAlbumForTrack(activeDisplayTrack) || PUBLISHED_ALBUMS[0],
    [activeAlbum, activeDisplayTrack]
  );

  const handlePlayTrack = async (track: MusicTrack, queueOverride?: MusicTrack[]) => {
    unlockWebAudioOnGesture();
    if (busyKey) return;
    setBusyKey(`play:${track.id}`);
    try {
      if (musicSnap.currentTrack?.id === track.id && musicSnap.isPlaying) {
        musicEngine.pause();
        return;
      }
      const isAlbum = track.collectionCategory === 'album';
      const qIds = (queueOverride || (isAlbum ? PUBLISHED_ALBUM_TRACKS : ambientTracks)).map((t) => t.id);
      await musicEngine.playTrack(track.id, {
        playlistId: track.albumId || null,
        queueIds: qIds,
        userInitiated: true,
        listeningSession: isAlbum,
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handlePlayAlbum = async (album: PublishedMusicAlbum, shuffle = false) => {
    unlockWebAudioOnGesture();
    if (busyKey) return;
    setBusyKey(`album:${album.id}`);
    try {
      const albumTracks = getTracksForAlbum(album.id);
      if (albumTracks.length === 0) return;
      const ordered = shuffle
        ? [...albumTracks].sort(() => Math.random() - 0.5)
        : albumTracks;
      const isPlayingThisAlbum =
        musicSnap.isPlaying && musicSnap.currentTrack?.albumId === album.id;
      if (isPlayingThisAlbum && !shuffle) {
        musicEngine.pause();
        return;
      }
      await musicEngine.playTrack(ordered[0].id, {
        playlistId: album.id,
        queueIds: ordered.map((t) => t.id),
        userInitiated: true,
        listeningSession: true,
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleFav = async (trackId: string) => {
    if (busyKey) return;
    setBusyKey(`fav:${trackId}`);
    try {
      await toggleFavoriteTrack(trackId);
    } finally {
      setBusyKey(null);
    }
  };

  const effectiveTime = scrubPreviewSec !== null ? scrubPreviewSec : liveTime;
  const effectiveDuration = liveDuration || activeDisplayTrack.durationSec || 0;
  const progressPct = effectiveDuration > 0 ? Math.min(100, Math.max(0, (effectiveTime / effectiveDuration) * 100)) : 0;

  const computeTimeFromX = (clientX: number): number | null => {
    const rail = scrubRailRef.current;
    if (!rail || effectiveDuration <= 0) return null;
    const rect = rail.getBoundingClientRect();
    if (rect.width <= 0) return null;
    return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)) * effectiveDuration;
  };

  const albumTotalMinutes = useMemo(() => {
    if (!activeAlbum) return 0;
    const sec = getTracksForAlbum(activeAlbum.id).reduce((acc, t) => acc + (t.durationSec || 0), 0);
    return Math.max(1, Math.round(sec / 60));
  }, [activeAlbum]);

  return (
    <div
      data-testid="music-sanctuary-view"
      className="w-full max-w-[1440px] mx-auto px-2.5 sm:px-5 pt-2 sm:pt-4 pb-36 md:pb-28 overflow-x-clip"
    >
      <div className="lg:grid lg:grid-cols-[246px_minmax(0,1fr)] xl:grid-cols-[246px_minmax(0,1fr)_316px] lg:gap-5 items-start">
        {/* 1. LEFT STICKY FLOW RAIL (Desktop >= lg) */}
        <aside
          aria-label="संगीत संग्रह सूची"
          style={{ cornerShape: 'squircle' } as React.CSSProperties}
          className="hidden lg:flex flex-col gap-3 sticky top-20 rounded-[24px] bg-white dark:bg-[#1E1914] border border-amber-900/10 dark:border-[#362C22] p-3.5"
        >
          <div className="flex items-center justify-between gap-2 px-1.5">
            <div>
              <p className="text-[10px] font-mono uppercase tracking-wider text-amber-800 dark:text-[#FACC15] font-bold">
                Naad Library
              </p>
              <h2 className="font-rozha text-lg text-[#1C140D] dark:text-[#F5EFE6] leading-tight">
                वृन्दोपनिषद् संगीत
              </h2>
            </div>
            <button
              type="button"
              onClick={onNavigateHome}
              title="गृह आश्रम लौटें"
              aria-label="गृह आश्रम लौटें"
              className="w-8 h-8 rounded-full bg-[#FAF8F4] dark:bg-[#28211A] border border-amber-900/10 dark:border-[#362C22] text-[#5C4B3B] dark:text-[#D6CCBE] flex items-center justify-center cursor-pointer active:scale-95"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          </div>

          <nav className="flex flex-col gap-1" aria-label="संगीत श्रेणियाँ">
            {CATEGORY_ITEMS.map((item) => {
              const isSelected = activeAlbum ? activeAlbum.slug === item.id : category === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (
                      item.id === 'vocal-perfection-studio' ||
                      item.id === 'sanskrit-mashups' ||
                      item.id === 'braj-lok-sangeet' ||
                      item.id === 'rasik-padavali-sangeet'
                    ) {
                      onSelectAlbum(item.id);
                    } else {
                      setCategory(item.id);
                      if (activeAlbum) onSelectAlbum(null);
                    }
                  }}
                  className={`w-full px-3 py-2.5 rounded-[12px] text-left font-serif text-[13px] flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-[#FEF08A] text-[#422006] font-bold vrind-on-gold'
                      : 'text-[#5C4B3B] dark:text-[#C7BBAE] hover:bg-[#FAF6EE] dark:hover:bg-[#28211A]'
                  }`}
                >
                  <span className="truncate">{item.label}</span>
                  {item.id === 'favorites' && favSet.size > 0 && (
                    <span className="text-[10.5px] font-mono tabular-nums opacity-80">{favSet.size}</span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="pt-2 border-t border-amber-900/10 dark:border-[#362C22] space-y-1.5">
            <p className="text-[10px] font-mono uppercase tracking-wider text-neutral-500 dark:text-[#A39887] px-1.5">
              प्रकाशित एल्बम ({PUBLISHED_ALBUMS.length})
            </p>
            {PUBLISHED_ALBUMS.map((al) => {
              const isCurrent = activeAlbum?.id === al.id;
              return (
                <button
                  key={al.id}
                  type="button"
                  onClick={() => onSelectAlbum(al.slug)}
                  className={`w-full p-1.5 rounded-[12px] flex items-center gap-2.5 text-left cursor-pointer transition-colors ${
                    isCurrent
                      ? 'bg-[#FAF6EE] dark:bg-[#28211A] border border-amber-500/40'
                      : 'hover:bg-[#FAF6EE] dark:hover:bg-[#28211A] border border-transparent'
                  }`}
                >
                  <div className="w-9 h-9 rounded-[8px] overflow-hidden shrink-0 bg-[#1C140D]">
                    <img
                      src={al.coverArtUrl}
                      alt={al.titleDevanagari}
                      className="w-full h-full object-cover"
                      decoding="async"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-serif font-bold text-xs text-[#1C140D] dark:text-[#F5EFE6] truncate">
                      {al.titleDevanagari}
                    </p>
                    <p className="text-[10px] text-neutral-500 dark:text-[#A39887] truncate">
                      {al.trackIds.length} गीत · {al.eraTag}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* 2. CENTER WORKSPACE (Search + Hero / Album Detail + 4-Album Grid + Tracklist) */}
        <section className="min-w-0 flex flex-col gap-4">
          {/* Top Search & Quick Controls */}
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            <div className="flex-1 min-w-0 flex items-center gap-2 rounded-full bg-white dark:bg-[#1E1914] border border-amber-900/10 dark:border-[#362C22] px-3.5 h-11">
              <Search className="w-4 h-4 text-amber-800 dark:text-[#FACC15] shrink-0" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="गीत, राग, ताल या संत खोजें"
                placeholder="राधा, शिव ताण्डव, भैरवी, सूरदास, मीरा खोजें..."
                className="flex-1 min-w-0 bg-transparent text-sm text-[#1C140D] dark:text-[#F5EFE6] placeholder:text-neutral-500 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="खोज साफ़ करें"
                  className="text-neutral-500 hover:text-neutral-800 dark:text-[#B8AE9F] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {activeAlbum && (
                <button
                  type="button"
                  onClick={() => onSelectAlbum(null)}
                  className="h-11 px-3.5 rounded-full bg-white dark:bg-[#1E1914] border border-amber-900/10 dark:border-[#362C22] text-xs font-serif font-bold text-[#1C140D] dark:text-[#F5EFE6] inline-flex items-center gap-1.5 cursor-pointer active:scale-95"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>समस्त एल्बम</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setMobileLyricsOpen(true)}
                className="xl:hidden h-11 px-3.5 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold text-xs font-serif font-bold inline-flex items-center gap-1.5 cursor-pointer active:scale-95"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>बोल व क्रम</span>
              </button>
            </div>
          </div>

          {/* Mobile / Tablet Compact Sliding Category Strip (< lg) */}
          {!activeAlbum && (
            <div
              ref={mobilePillRef}
              role="tablist"
              aria-label="संगीत संग्रह फ़िल्टर"
              className="lg:hidden relative flex items-center gap-1 p-1 w-full min-w-0 max-w-full rounded-full bg-white dark:bg-[#1E1914] border border-amber-900/10 dark:border-[#362C22] overflow-x-auto no-scrollbar"
            >
              {mobilePillStyle.ready && (
                <span
                  aria-hidden="true"
                  className="absolute top-1 bottom-1 left-0 rounded-full bg-[#FEF08A] pointer-events-none transition-[transform,width] duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{
                    width: `${mobilePillStyle.width}px`,
                    transform: `translate3d(${mobilePillStyle.left}px, 0, 0)`,
                  }}
                />
              )}
              {CATEGORY_ITEMS.map((item) => {
                const isSel = category === item.id;
                return (
                  <button
                    key={item.id}
                    ref={setMobilePillRef(item.id)}
                    type="button"
                    role="tab"
                    aria-selected={isSel}
                    onClick={() => setCategory(item.id)}
                    className={`relative z-10 px-3 py-1.5 rounded-full text-xs font-serif whitespace-nowrap shrink-0 cursor-pointer ${
                      isSel ? 'text-[#422006] font-bold vrind-on-gold' : 'text-[#5C4B3B] dark:text-[#C7BBAE]'
                    }`}
                  >
                    {item.shortLabel}
                  </button>
                );
              })}
            </div>
          )}

          {/* HERO SPOTLIGHT (Home) OR ALBUM HEADER (Album Detail) */}
          {!activeAlbum ? (
            <div
              style={{ cornerShape: 'squircle' } as React.CSSProperties}
              className="rounded-[26px] bg-white dark:bg-[#1E1914] border border-amber-900/10 dark:border-[#362C22] p-3.5 sm:p-4 grid grid-cols-1 md:grid-cols-[1.15fr_1fr] gap-4 items-center"
            >
              <div className="relative w-full aspect-[16/9] rounded-[12px] overflow-hidden bg-[#1C140D]">
                <img
                  src="/assets/albums/hero-sangeet-banner.webp"
                  alt="श्री बालकृष्ण वेणु प्रभात — वृन्दोपनिषद् संगीत"
                  className="absolute inset-0 w-full h-full object-cover"
                />
              </div>
              <div className="px-1 sm:px-2 space-y-2.5">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold text-[11px] font-serif font-bold">
                  <Sparkles className="w-3 h-3" />
                  <span>४ एल्बम · २१ स्टूडियो भजन व १२ ध्यान वाद्य</span>
                </span>
                <h1 className="font-rozha text-2xl sm:text-[30px] text-[#1C140D] dark:text-[#F5EFE6] leading-[1.2]">
                  वृन्दोपनिषद् दिव्य संगीत केंद्र
                </h1>
                <p className="font-laila text-[13.5px] text-[#5C4B3B] dark:text-[#C7BBAE] leading-relaxed">
                  शास्त्रीय राग-ताल पर आधारित <strong>स्वर-लय-तान स्टूडियो</strong>, अप्रतिम{' '}
                  <strong>संस्कृत महासंगम</strong>, भारतीय लोक रस एवं चन्द्रसखी-मीरा पदावली — सीधे पठन पदों से जुड़े हुए।
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busyKey === `album:${PUBLISHED_ALBUMS[0].id}`}
                    aria-busy={busyKey === `album:${PUBLISHED_ALBUMS[0].id}`}
                    onClick={() => void handlePlayAlbum(PUBLISHED_ALBUMS[0])}
                    className="h-10 px-4 rounded-full bg-[#1C140D] text-[#FEF08A] dark:bg-[#FEF08A] dark:text-[#422006] dark:vrind-on-gold text-xs font-serif font-bold inline-flex items-center gap-2 cursor-pointer active:scale-95 disabled:opacity-65"
                  >
                    {busyKey === `album:${PUBLISHED_ALBUMS[0].id}` ? (
                      <IOSSpinner size="xs" theme="current" />
                    ) : musicSnap.isPlaying && musicSnap.currentTrack?.albumId === PUBLISHED_ALBUMS[0].id ? (
                      <Pause className="w-3.5 h-3.5 fill-current" />
                    ) : (
                      <Play className="w-3.5 h-3.5 fill-current" />
                    )}
                    <span>अभी सुनें · Play Studio</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCategory('ambient')}
                    className="h-10 px-4 rounded-full bg-[#FAF8F4] dark:bg-[#28211A] border border-amber-900/10 dark:border-[#362C22] text-xs font-serif font-semibold text-[#1C140D] dark:text-[#F5EFE6] inline-flex items-center gap-1.5 cursor-pointer active:scale-95"
                  >
                    <Music2 className="w-3.5 h-3.5 text-amber-700 dark:text-[#FACC15]" />
                    <span>शांत पठन वाद्य</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div
              style={{ cornerShape: 'squircle' } as React.CSSProperties}
              className="rounded-[26px] bg-white dark:bg-[#1E1914] border border-amber-900/10 dark:border-[#362C22] p-3.5 sm:p-5 grid grid-cols-1 sm:grid-cols-[200px_minmax(0,1fr)] gap-4 sm:gap-5 items-center"
            >
              <div className="relative w-full max-w-[220px] mx-auto sm:mx-0 aspect-square rounded-[14px] overflow-hidden bg-[#1C140D]">
                <img
                  src={activeAlbum.coverArtUrl}
                  alt={activeAlbum.titleDevanagari}
                  className="absolute inset-0 w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0 space-y-2.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold text-[10.5px] font-bold">
                    {activeAlbum.eraTag}
                  </span>
                  <span className="text-[11px] font-mono text-neutral-500 dark:text-[#B8AE9F]">
                    {activeAlbum.trackIds.length} गीत · ~{albumTotalMinutes} मिनट · {activeAlbum.ragaSummary}
                  </span>
                </div>
                <h1 className="font-rozha text-2xl sm:text-[32px] text-[#1C140D] dark:text-[#F5EFE6] leading-tight">
                  {activeAlbum.titleDevanagari}
                </h1>
                <p className="text-xs font-semibold text-amber-800 dark:text-[#FACC15]">
                  {activeAlbum.title} — {activeAlbum.subtitle}
                </p>
                <p className="font-laila text-[13px] text-[#5C4B3B] dark:text-[#C7BBAE] leading-relaxed">
                  {activeAlbum.description}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busyKey === `album:${activeAlbum.id}`}
                    aria-busy={busyKey === `album:${activeAlbum.id}`}
                    onClick={() => void handlePlayAlbum(activeAlbum, false)}
                    className="h-10 px-5 rounded-full bg-[#1C140D] text-[#FEF08A] dark:bg-[#FEF08A] dark:text-[#422006] dark:vrind-on-gold text-xs font-serif font-bold inline-flex items-center gap-2 cursor-pointer active:scale-95 disabled:opacity-65"
                  >
                    {busyKey === `album:${activeAlbum.id}` ? (
                      <IOSSpinner size="xs" theme="current" />
                    ) : musicSnap.isPlaying && musicSnap.currentTrack?.albumId === activeAlbum.id ? (
                      <Pause className="w-3.5 h-3.5 fill-current" />
                    ) : (
                      <Play className="w-3.5 h-3.5 fill-current" />
                    )}
                    <span>संपूर्ण एल्बम चलाएँ</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyKey === `album:${activeAlbum.id}`}
                    onClick={() => void handlePlayAlbum(activeAlbum, true)}
                    className="h-10 px-4 rounded-full bg-[#FAF8F4] dark:bg-[#28211A] border border-amber-900/10 dark:border-[#362C22] text-xs font-serif font-semibold text-[#1C140D] dark:text-[#F5EFE6] inline-flex items-center gap-1.5 cursor-pointer active:scale-95"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span>क्रम मिलाएँ</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 4 PUBLISHED ALBUMS GRID (Concentric R_outer=20, p=10 -> R_inner=10) */}
          {!activeAlbum && !searchQuery.trim() && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h2 className="font-rozha text-lg sm:text-xl text-[#1C140D] dark:text-[#F5EFE6]">
                  प्रकाशित एल्बम · Published Albums
                </h2>
                <span className="text-[11px] font-mono text-neutral-500 dark:text-[#A39887]">
                  4 Collections · 21 Tracks
                </span>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-3.5">
                {PUBLISHED_ALBUMS.map((album) => {
                  const isAlbumActive = musicSnap.currentTrack?.albumId === album.id;
                  const isAlbumPlaying = isAlbumActive && musicSnap.isPlaying;
                  const isBusy = busyKey === `album:${album.id}`;
                  return (
                    <div
                      key={album.id}
                      style={{ cornerShape: 'squircle' } as React.CSSProperties}
                      className={`rounded-[20px] p-2.5 border flex flex-col gap-2.5 transition-colors ${
                        isAlbumActive
                          ? 'bg-[#FEF9C3]/75 dark:bg-[#2B2216] border-amber-500/50'
                          : 'bg-white dark:bg-[#1E1914] border-amber-900/10 dark:border-[#362C22]'
                      }`}
                    >
                      <div className="relative w-full aspect-square rounded-[10px] overflow-hidden bg-[#1C140D]">
                        <button
                          type="button"
                          onClick={() => onSelectAlbum(album.slug)}
                          aria-label={`${album.titleDevanagari} खोलें`}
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
                          aria-label={isAlbumPlaying ? `${album.title} रोकें` : `${album.title} चलाएँ`}
                          onClick={() => void handlePlayAlbum(album)}
                          className="absolute right-2 bottom-2 w-9 h-9 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold shadow-[0_6px_16px_rgba(0,0,0,0.3)] flex items-center justify-center cursor-pointer active:scale-95 disabled:opacity-70"
                        >
                          {isBusy ? (
                            <IOSSpinner size="xs" theme="amber" />
                          ) : isAlbumPlaying ? (
                            <Pause className="w-4 h-4 fill-current" />
                          ) : (
                            <Play className="w-4 h-4 fill-current ml-0.5" />
                          )}
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => onSelectAlbum(album.slug)}
                        className="text-left min-w-0 cursor-pointer space-y-0.5 px-0.5"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[10px] font-mono font-bold text-amber-800 dark:text-[#FACC15] truncate">
                            {album.eraTag}
                          </span>
                          <span className="text-[10px] font-mono text-neutral-500 dark:text-[#A39887] shrink-0">
                            {album.trackIds.length} गीत
                          </span>
                        </div>
                        <p className="font-serif font-bold text-[13.5px] sm:text-sm text-[#1C140D] dark:text-[#F5EFE6] truncate">
                          {album.titleDevanagari}
                        </p>
                        <p className="text-[11px] text-[#6B5B4B] dark:text-[#B8AE9F] truncate">
                          {album.ragaSummary}
                        </p>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TRACKLIST EXPLORER */}
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <h2 className="font-rozha text-lg text-[#1C140D] dark:text-[#F5EFE6]">
                {activeAlbum
                  ? `${activeAlbum.titleDevanagari} · ट्रैक सूची`
                  : category === 'ambient'
                    ? 'शांत पठन वाद्य · Quiet Reading Beds'
                    : category === 'favorites'
                      ? 'सहेजे गए पसंदीदा गीत'
                      : 'सभी स्टूडियो रचनाएँ · Featured Tracks'}
              </h2>
              <span className="text-[11px] font-mono text-neutral-500 dark:text-[#A39887]">
                {visibleTracks.length} tracks
              </span>
            </div>

            {visibleTracks.length === 0 ? (
              <div className="rounded-[20px] bg-white dark:bg-[#1E1914] border border-amber-900/10 dark:border-[#362C22] p-8 text-center space-y-2">
                <p className="font-serif text-sm text-[#5C4B3B] dark:text-[#C7BBAE]">
                  कोई गीत नहीं मिला। खोज या श्रेणी बदलकर देखें।
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setCategory('all');
                  }}
                  className="px-4 py-1.5 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold text-xs font-serif font-bold cursor-pointer"
                >
                  समस्त गीत दिखाएँ
                </button>
              </div>
            ) : (
              <div className="space-y-1.5">
                {visibleTracks.map((track, idx) => {
                  const isCurrent = musicSnap.currentTrack?.id === track.id;
                  const isPlayingThis = isCurrent && musicSnap.isPlaying;
                  const isBusy = busyKey === `play:${track.id}`;
                  const isFav = favSet.has(track.id);
                  const primaryPadSlug = track.linkedPadSlugs?.[0];
                  return (
                    <div
                      key={track.id}
                      data-testid={`album-track-${track.id}`}
                      className={`rounded-[16px] p-2.5 border flex items-center gap-2.5 sm:gap-3 transition-colors ${
                        isCurrent
                          ? 'bg-[#FEF08A] text-[#422006] border-amber-500/40 vrind-on-gold'
                          : 'bg-white dark:bg-[#1E1914] border-amber-900/10 dark:border-[#362C22] text-[#1C140D] dark:text-[#F5EFE6]'
                      }`}
                    >
                      <button
                        type="button"
                        disabled={isBusy}
                        aria-busy={isBusy}
                        onClick={() => void handlePlayTrack(track, visibleTracks)}
                        aria-label={isPlayingThis ? `${track.title} रोकें` : `${track.title} चलाएँ`}
                        className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <span className="w-5 text-[11px] font-mono font-bold text-center opacity-70 shrink-0 hidden sm:inline-block">
                          {isPlayingThis ? (
                            <span className="inline-flex items-end gap-[2px] h-3" aria-hidden="true">
                              <span className="w-[2px] bg-[#422006] rounded-full animate-apple-eq-1" />
                              <span className="w-[2px] bg-[#422006] rounded-full animate-apple-eq-2" />
                              <span className="w-[2px] bg-[#422006] rounded-full animate-apple-eq-3" />
                            </span>
                          ) : (
                            idx + 1
                          )}
                        </span>

                        <div className="relative w-11 h-11 rounded-[8px] overflow-hidden shrink-0 bg-[#1C140D]">
                          <img
                            src={track.coverArtUrl}
                            alt={track.titleDevanagari}
                            className="w-full h-full object-cover"
                            decoding="async"
                          />
                          <span
                            className={`absolute inset-0 flex items-center justify-center ${
                              isPlayingThis || isBusy ? 'bg-black/45 text-[#FEF08A]' : 'bg-black/0 text-transparent hover:bg-black/35 hover:text-white'
                            } transition-colors`}
                          >
                            {isBusy ? (
                              <IOSSpinner size="xs" theme="current" />
                            ) : isPlayingThis ? (
                              <Pause className="w-4 h-4 fill-current" />
                            ) : (
                              <Play className="w-4 h-4 fill-current ml-0.5" />
                            )}
                          </span>
                        </div>

                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <p className="font-serif font-bold text-[13.5px] sm:text-sm truncate">
                              {track.titleDevanagari}
                            </p>
                            {track.editionBadge && (
                              <span
                                className={`hidden md:inline-block px-2 py-0.5 rounded-full text-[9.5px] font-mono font-bold shrink-0 ${
                                  isCurrent
                                    ? 'bg-[#422006]/10 text-[#422006]'
                                    : 'bg-[#FAF6EE] dark:bg-[#28211A] text-amber-900 dark:text-[#FACC15]'
                                }`}
                              >
                                {track.editionBadge}
                              </span>
                            )}
                          </div>
                          <p
                            className={`text-[11px] truncate ${
                              isCurrent ? 'text-[#78350F]' : 'text-[#6B5B4B] dark:text-[#B8AE9F]'
                            }`}
                          >
                            {track.raga ? `राग ${track.raga}` : track.mood}
                            {track.taal ? ` · ${track.taal}` : ''} · {track.artist}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        {primaryPadSlug && (
                          <button
                            type="button"
                            onClick={() => onOpenPad(primaryPadSlug)}
                            title="मूल पद व अर्थ पढ़ें"
                            className={`hidden sm:inline-flex items-center gap-1 h-8 px-2.5 rounded-full text-[11px] font-serif font-bold cursor-pointer ${
                              isCurrent
                                ? 'bg-[#422006] text-[#FEF08A]'
                                : 'bg-[#FAF6EE] dark:bg-[#28211A] text-[#5C4B3B] dark:text-[#E7DEC8] border border-amber-900/10 dark:border-[#362C22]'
                            }`}
                          >
                            <BookOpen className="w-3 h-3" />
                            <span>पद पढ़ें</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyKey === `fav:${track.id}`}
                          aria-busy={busyKey === `fav:${track.id}`}
                          onClick={() => void handleToggleFav(track.id)}
                          aria-label={isFav ? `सहेजे से हटाएँ: ${track.title}` : `पसंदीदा में सहेजें: ${track.title}`}
                          aria-pressed={isFav}
                          className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
                            isFav
                              ? 'text-rose-600 bg-rose-50 dark:bg-rose-950/40'
                              : isCurrent
                                ? 'text-[#422006]/75 hover:bg-black/10'
                                : 'text-neutral-500 dark:text-[#B8AE9F] hover:text-rose-500'
                          }`}
                        >
                          <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
                        </button>
                        <span className="w-10 text-right text-[11px] font-mono tabular-nums opacity-75">
                          {fmtTime(track.durationSec)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* 3. RIGHT STICKY LIVE LYRICS & COMPANION PANEL (Desktop >= xl) */}
        <aside
          aria-label="बोल व श्रवण साथी"
          style={{ cornerShape: 'squircle' } as React.CSSProperties}
          className="hidden xl:flex flex-col gap-3 sticky top-20 rounded-[24px] bg-white dark:bg-[#1E1914] border border-amber-900/10 dark:border-[#362C22] p-3.5"
        >
          <div className="relative w-full aspect-square rounded-[10px] overflow-hidden bg-[#1C140D]">
            <img
              src={activeDisplayTrack.coverArtUrl}
              alt={activeDisplayTrack.titleDevanagari}
              className="absolute inset-0 w-full h-full object-cover"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-amber-800 dark:text-[#FACC15] font-bold truncate">
                {activeDisplayAlbum.titleDevanagari}
              </span>
              {activeDisplayTrack.containsAiVocals && (
                <span className="px-2 py-0.5 rounded-full bg-[#FAF6EE] dark:bg-[#28211A] border border-amber-900/10 dark:border-[#362C22] text-[9.5px] font-mono text-neutral-600 dark:text-[#B8AE9F] shrink-0">
                  Studio Vocal
                </span>
              )}
            </div>
            <h3 className="font-serif font-bold text-base text-[#1C140D] dark:text-[#F5EFE6] leading-snug">
              {activeDisplayTrack.titleDevanagari}
            </h3>
            <p className="text-[11.5px] text-[#6B5B4B] dark:text-[#B8AE9F]">
              {activeDisplayTrack.raga ? `राग ${activeDisplayTrack.raga}` : activeDisplayTrack.mood}
              {activeDisplayTrack.taal ? ` · ${activeDisplayTrack.taal}` : ''}
            </p>
          </div>

          <div className="rounded-[12px] bg-[#FAF8F4] dark:bg-[#14110E] border border-amber-900/10 dark:border-[#362C22] p-3 max-h-[250px] overflow-y-auto space-y-1.5 custom-scroll">
            <p className="text-[10px] font-mono uppercase tracking-wider text-amber-800 dark:text-[#FACC15] font-bold">
              पावन बोल · Lyrics
            </p>
            {activeDisplayTrack.lyricsDevanagari && activeDisplayTrack.lyricsDevanagari.length > 0 ? (
              activeDisplayTrack.lyricsDevanagari.map((line, i) => (
                <p key={i} className="font-laila text-[13.5px] leading-relaxed text-[#1C140D] dark:text-[#F5EFE6]">
                  {line}
                </p>
              ))
            ) : (
              <p className="font-laila text-xs text-[#6B5B4B] dark:text-[#B8AE9F]">
                {activeDisplayTrack.deityTheme || 'शांत ध्यान एवं पठन वाद्य — बिना बोल के एकाग्र नाद।'}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            {activeDisplayTrack.linkedPadSlugs?.[0] && (
              <button
                type="button"
                onClick={() => onOpenPad(activeDisplayTrack.linkedPadSlugs![0])}
                className="w-full h-9 rounded-[10px] bg-[#FEF08A] text-[#422006] vrind-on-gold text-xs font-serif font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-98"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>सम्पूर्ण पद व भावार्थ पढ़ें</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
            {activeDisplayTrack.linkedGranthaId && (
              <button
                type="button"
                onClick={() => onOpenGrantha(activeDisplayTrack.linkedGranthaId!)}
                className="w-full h-9 rounded-[10px] bg-[#FAF8F4] dark:bg-[#28211A] border border-amber-900/10 dark:border-[#362C22] text-xs font-serif font-semibold text-[#1C140D] dark:text-[#F5EFE6] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Disc3 className="w-3.5 h-3.5 text-amber-700 dark:text-[#FACC15]" />
                <span>सम्बन्धित ग्रंथ खोलें</span>
              </button>
            )}
          </div>
        </aside>
      </div>

      {/* MOBILE / TABLET LYRICS & SLEEP DRAWER (< xl) */}
      {mobileLyricsOpen && (
        <div
          className="fixed inset-0 z-[70] bg-black/50 flex items-end sm:items-center justify-center p-3"
          onClick={() => setMobileLyricsOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="गीत बोल एवं पठन लिंक"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[24px] bg-white dark:bg-[#1E1914] border border-amber-900/10 dark:border-[#362C22] p-4 space-y-3 max-h-[82dvh] flex flex-col"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-mono uppercase tracking-wider text-amber-800 dark:text-[#FACC15] font-bold">
                  {activeDisplayAlbum.titleDevanagari}
                </p>
                <h3 className="font-serif font-bold text-base text-[#1C140D] dark:text-[#F5EFE6] truncate">
                  {activeDisplayTrack.titleDevanagari}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setMobileLyricsOpen(false)}
                aria-label="बंद करें"
                className="w-8 h-8 rounded-full bg-[#FAF6EE] dark:bg-[#28211A] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto rounded-[14px] bg-[#FAF8F4] dark:bg-[#14110E] p-3.5 space-y-1.5">
              {(activeDisplayTrack.lyricsDevanagari || ['शांत वाद्य नाद — बिना बोल']).map((ln, idx) => (
                <p key={idx} className="font-laila text-sm leading-relaxed text-[#1C140D] dark:text-[#F5EFE6]">
                  {ln}
                </p>
              ))}
            </div>
            {activeDisplayTrack.linkedPadSlugs?.[0] && (
              <button
                type="button"
                onClick={() => {
                  setMobileLyricsOpen(false);
                  onOpenPad(activeDisplayTrack.linkedPadSlugs![0]);
                }}
                className="w-full h-10 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold text-xs font-serif font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <BookOpen className="w-4 h-4" />
                <span>सम्पूर्ण पद व अर्थ पढ़ें</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* UNIFIED FLOW STUDIO BOTTOM TRANSPORT BAR */}
      <div
        role="region"
        aria-label="Music Studio Player Bar"
        className="fixed bottom-[72px] md:bottom-4 left-2.5 right-2.5 sm:left-5 sm:right-5 max-w-[1160px] mx-auto z-[46]"
      >
        <div className="rounded-full bg-white dark:bg-[#1E1914] border border-amber-900/12 dark:border-[#3A3024] shadow-[0_14px_38px_rgba(24,24,27,0.16)] p-1.5 sm:px-3 sm:py-2 flex items-center gap-2.5 sm:gap-3.5">
          <button
            type="button"
            onClick={() => setMobileLyricsOpen(true)}
            aria-label="गीत विवरण व बोल खोलें"
            className="flex items-center gap-2.5 min-w-0 flex-1 md:flex-none md:w-[235px] text-left cursor-pointer"
          >
            <img
              src={activeDisplayTrack.coverArtUrl}
              alt={activeDisplayTrack.titleDevanagari}
              className="w-10 h-10 rounded-full object-cover shrink-0 bg-[#1C140D]"
            />
            <div className="min-w-0 flex-1">
              <p className="font-serif font-bold text-xs sm:text-[13px] text-[#1C140D] dark:text-[#F5EFE6] truncate">
                {activeDisplayTrack.titleDevanagari}
              </p>
              <p className="text-[10.5px] text-[#6B5B4B] dark:text-[#B8AE9F] truncate">
                {activeDisplayTrack.raga ? `राग ${activeDisplayTrack.raga}` : activeDisplayAlbum.titleDevanagari}
              </p>
            </div>
          </button>

          {/* Transport Controls */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                unlockWebAudioOnGesture();
                void musicEngine.previousTrack();
              }}
              aria-label="पिछला गीत"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[#5C4B3B] dark:text-[#D6CCBE] hover:bg-[#FAF6EE] dark:hover:bg-[#28211A] cursor-pointer"
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={musicSnap.isBuffering || busyKey === `play:${activeDisplayTrack.id}`}
              aria-busy={musicSnap.isBuffering || busyKey === `play:${activeDisplayTrack.id}`}
              onClick={() => {
                unlockWebAudioOnGesture();
                if (musicSnap.currentTrack) {
                  void musicEngine.togglePlayPause();
                } else {
                  void handlePlayTrack(activeDisplayTrack);
                }
              }}
              aria-label={musicSnap.isPlaying ? 'रोकें' : 'चलाएँ'}
              className="w-10 h-10 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold flex items-center justify-center font-bold cursor-pointer active:scale-95 disabled:opacity-70"
            >
              {musicSnap.isBuffering || busyKey === `play:${activeDisplayTrack.id}` ? (
                <IOSSpinner size="xs" theme="amber" />
              ) : musicSnap.isPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                unlockWebAudioOnGesture();
                void musicEngine.nextTrack();
              }}
              aria-label="अगला गीत"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[#5C4B3B] dark:text-[#D6CCBE] hover:bg-[#FAF6EE] dark:hover:bg-[#28211A] cursor-pointer"
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>

          {/* Expressive M3 Scrubber (Desktop & Tablet >= md) */}
          <div className="hidden md:flex flex-1 items-center gap-2.5 min-w-0">
            <span className="text-[11px] font-mono tabular-nums text-neutral-500 dark:text-[#B8AE9F] w-9 text-right shrink-0">
              {fmtTime(effectiveTime)}
            </span>
            <div
              ref={scrubRailRef}
              role="slider"
              tabIndex={effectiveDuration > 0 ? 0 : -1}
              aria-label="संगीत समय स्थिति"
              aria-valuemin={0}
              aria-valuemax={Math.round(effectiveDuration)}
              aria-valuenow={Math.round(effectiveTime)}
              onPointerDown={(e) => {
                if (effectiveDuration <= 0) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                setIsScrubbing(true);
                const t = computeTimeFromX(e.clientX);
                if (t !== null) {
                  scrubTargetRef.current = t;
                  setScrubPreviewSec(t);
                }
              }}
              onPointerMove={(e) => {
                if (!isScrubbing) return;
                const t = computeTimeFromX(e.clientX);
                if (t !== null) {
                  scrubTargetRef.current = t;
                  setScrubPreviewSec(t);
                }
              }}
              onPointerUp={(e) => {
                if (!isScrubbing) return;
                const t = computeTimeFromX(e.clientX) ?? scrubTargetRef.current;
                setIsScrubbing(false);
                scrubTargetRef.current = null;
                setScrubPreviewSec(null);
                if (t !== null) musicEngine.seek(t);
              }}
              onPointerCancel={() => {
                setIsScrubbing(false);
                scrubTargetRef.current = null;
                setScrubPreviewSec(null);
              }}
              className="relative flex-1 h-7 flex items-center gap-1 touch-none select-none cursor-pointer"
            >
              <span
                aria-hidden="true"
                className="h-[6px] rounded-full bg-[#D97706] shrink-0"
                style={{ width: `calc((100% - ${isScrubbing ? 14 : 12}px) * ${progressPct / 100})` }}
              />
              <span
                aria-hidden="true"
                className={`w-[5px] h-[16px] rounded-full bg-[#1C140D] dark:bg-[#FEF08A] shrink-0 transition-transform duration-150 ${
                  isScrubbing ? 'scale-125' : 'scale-100'
                }`}
              />
              <span
                aria-hidden="true"
                className="flex-1 h-[6px] rounded-full bg-[#EAE4D9] dark:bg-[#362C22] min-w-0"
              />
            </div>
            <span className="text-[11px] font-mono tabular-nums text-neutral-500 dark:text-[#B8AE9F] w-9 shrink-0">
              {fmtTime(effectiveDuration)}
            </span>
          </div>

          {/* Right Quick Actions (Loop, Mute, Sleep) */}
          <div className="hidden sm:flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() =>
                void updateMusicPreferences({ loopMode: prefs.loopMode === 'track' ? 'playlist' : 'track' })
              }
              aria-label={prefs.loopMode === 'track' ? 'एकल लूप' : 'एल्बम लूप'}
              className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
                prefs.loopMode === 'track'
                  ? 'bg-[#FEF08A] text-[#422006] vrind-on-gold'
                  : 'text-[#5C4B3B] dark:text-[#D6CCBE] hover:bg-[#FAF6EE] dark:hover:bg-[#28211A]'
              }`}
            >
              {prefs.loopMode === 'track' ? <Repeat1 className="w-3.5 h-3.5" /> : <Repeat className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => void musicEngine.setVoiceOnly(!prefs.voiceOnly)}
              aria-label={prefs.voiceOnly ? 'ध्वनि चालू करें' : 'ध्वनि मौन करें'}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[#5C4B3B] dark:text-[#D6CCBE] hover:bg-[#FAF6EE] dark:hover:bg-[#28211A] cursor-pointer"
            >
              {prefs.voiceOnly ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() =>
                musicEngine.setSleepTimer(musicSnap.sleepTimer.active ? 'off' : 'minutes', 20)
              }
              title={musicSnap.sleepTimer.active ? 'शयन टाइमर बंद करें' : '२० मिनट शयन टाइमर'}
              aria-label="शयन टाइमर"
              className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
                musicSnap.sleepTimer.active
                  ? 'bg-[#FEF08A] text-[#422006] vrind-on-gold'
                  : 'text-[#5C4B3B] dark:text-[#D6CCBE] hover:bg-[#FAF6EE] dark:hover:bg-[#28211A]'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
