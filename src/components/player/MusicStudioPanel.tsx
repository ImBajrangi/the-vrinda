/**
 * MusicStudioPanel — Lazy-Loaded Expandable Ambient Music, Playlists & Audio Mixer Sheet
 *
 * Designed strictly per Vrindopnishad UI standards:
 * - Solid Warm Porcelain / Deep Sandalwood surfaces (zero backdrop-blur)
 * - Sliding matte active capsules (`useSlidingIndicator`)
 * - Concentric nested radii, zero hover translateY, contrast-aware `aria-busy` spinners
 * - Independent Narration / Music / Effects sliders, 1-tap Voice-Only toggle,
 *   Sleep Timer with fade-out, Favorites, Recently Played, Personal Playlists,
 *   Offline Cache pinning, Data-Saver, Ashtayama Time-of-Day, and Privacy Opt-Out.
 */

import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  Bluetooth,
  Check,
  Cloud,
  Disc3,
  Download,
  Ear,
  FlaskConical,
  Heart,
  ListMusic,
  Moon,
  Music,
  Pause,
  Play,
  Plus,
  Repeat,
  Repeat1,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  WifiOff,
  Wind,
} from 'lucide-react';
import { musicEngine } from '../../audio/musicEngine';
import { unlockWebAudioOnGesture } from '../../audio/audioGesturePrimer';
import { EVIDENCE_TAG_LABELS } from '../../audio/evidenceRegistry';
import { NAAD_PITCH_CONFIG, computeSaFrequencyHz, naadAcoustics } from '../../utils/naadAcoustics';
import { BreathPacerOverlay } from '../reader/BreathPacerOverlay';
import {
  addTrackToUserPlaylist,
  createUserPlaylist,
  deleteUserPlaylist,
  toggleFavoriteTrack,
  updateMusicPreferences,
} from '../../audio/musicPreferences';
import {
  getOfflineManifest,
  getOfflineStorageStats,
  pinPlaylistOffline,
  pinTrackOffline,
  subscribeOfflineMusicCache,
  unpinTrackOffline,
  type OfflineTrackRecord,
} from '../../audio/offlineMusicCache';
import { useSlidingIndicator } from '../../hooks/useSlidingIndicator';
import { IOSSpinner } from '../common/IOSActivityIndicator';
import {
  isTrackEligibleForReadingMode,
  type ChromaticSaKey,
  type MusicEngineSnapshot,
  type MusicMood,
  type SoundProfile,
} from '../../types/music';
import { PUBLISHED_ALBUMS } from '../../data/publishedMusicAlbums';

const LazyExperimentalSoundLabSection = lazy(() =>
  import('./ExperimentalSoundLabSection').then((m) => ({ default: m.ExperimentalSoundLabSection }))
);

const LazyFocusSanctuaryView = lazy(() =>
  import('./FocusSanctuaryView').then((m) => ({ default: m.FocusSanctuaryView }))
);

const CHROMATIC_SA_KEYS: ChromaticSaKey[] = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

const SOUND_PROFILES: Array<{
  id: SoundProfile;
  label: string;
  badge: string;
  readingBlocked?: boolean;
}> = [
  { id: 'calm', label: 'Calm', badge: 'Research-supported' },
  { id: 'focus', label: 'Focus', badge: 'Experimental' },
  { id: 'devotional_uplift', label: 'Devotional Uplift', badge: 'Traditional · Listening only', readingBlocked: true },
  { id: 'sleep', label: 'Sleep (20–40m)', badge: 'Experimental' },
];

export interface MusicStudioPanelProps {
  musicSnap: MusicEngineSnapshot;
  onOpenAuthModal?: () => void;
  onOpenAdminCms?: () => void;
  onOpenMusicHub?: (albumSlug?: string) => void;
}

type StudioTab = 'focus' | 'albums' | 'tracks' | 'playlists' | 'mixer' | 'lab';

const MOOD_FILTERS: Array<{ id: 'all' | MusicMood; label: string }> = [
  { id: 'all', label: 'समस्त' },
  { id: 'devotional', label: 'भक्ति' },
  { id: 'morning', label: 'प्रातः' },
  { id: 'evening', label: 'संध्या' },
  { id: 'meditation', label: 'ध्यान' },
  { id: 'focus', label: 'स्वाध्याय' },
  { id: 'kirtan', label: 'संकीर्तन' },
  { id: 'night', label: 'शयन' },
];

function formatTimer(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}

export const MusicStudioPanel: React.FC<MusicStudioPanelProps> = ({
  musicSnap,
  onOpenAuthModal,
  onOpenAdminCms,
  onOpenMusicHub,
}) => {
  if (typeof window !== 'undefined') (window as unknown as { __vrindTrackRender?: (k: string) => void }).__vrindTrackRender?.('MusicStudioPanel');
  const [activeTab, setActiveTab] = useState<StudioTab>('focus');
  const [moodFilter, setMoodFilter] = useState<'all' | MusicMood>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [offlineMap, setOfflineMap] = useState<Record<string, OfflineTrackRecord>>({});
  const [offlineStats, setOfflineStats] = useState<{ count: number; totalBytes: number }>({ count: 0, totalBytes: 0 });
  const [calibratingBt, setCalibratingBt] = useState(false);
  const [btBeatCount, setBtBeatCount] = useState(0);
  const [tanpuraRunning, setTanpuraRunning] = useState(() => naadAcoustics.getSnapshot().tanpuraActive);

  const { containerRef: tabBarRef, setItemRef: setTabRef, pillStyle: tabPill } = useSlidingIndicator<StudioTab>(
    activeTab,
    [musicSnap.queueTrackIds.length]
  );

  const {
    containerRef: moodBarRef,
    setItemRef: setMoodRef,
    pillStyle: moodPill,
  } = useSlidingIndicator<'all' | MusicMood>(moodFilter, [activeTab]);

  useEffect(() => {
    const unsubNaad = naadAcoustics.subscribe((s) => setTanpuraRunning(s.tanpuraActive));
    const refreshOffline = () => {
      getOfflineManifest().then(setOfflineMap).catch(() => {});
      getOfflineStorageStats().then(setOfflineStats).catch(() => {});
    };
    refreshOffline();
    const unsubCache = subscribeOfflineMusicCache(refreshOffline);
    return () => {
      unsubNaad();
      unsubCache();
    };
  }, []);

  const catalog = musicEngine.getCatalog();
  const allPlaylists = musicEngine.getAllPlaylists();
  const tracksById = useMemo(() => new Map(catalog.tracks.map((t) => [t.id, t])), [catalog.tracks]);

  const filteredTracks = useMemo(() => {
    const base = moodFilter === 'all' ? [...catalog.tracks] : catalog.tracks.filter((t) => t.mood === moodFilter);
    // Surface full multi-instrument BG Ensembles (Sitar/Tabla, Harmonium/Dholak, Shehnai, Guitar) first
    return base.sort((a, b) => {
      const aEns = a.synthesisPreset?.kind?.startsWith('ensemble-') || a.synthesisPreset?.kind === 'kirtan-pulse' ? 1 : 0;
      const bEns = b.synthesisPreset?.kind?.startsWith('ensemble-') || b.synthesisPreset?.kind === 'kirtan-pulse' ? 1 : 0;
      return bEns - aEns;
    });
  }, [catalog.tracks, moodFilter]);

  const recentTracks = useMemo(
    () =>
      musicSnap.preferences.recentTrackIds
        .map((id) => tracksById.get(id))
        .filter((t): t is NonNullable<typeof t> => Boolean(t))
        .slice(0, 6),
    [musicSnap.preferences.recentTrackIds, tracksById]
  );

  const handlePlayTrack = async (trackId: string, playlistId?: string | null) => {
    unlockWebAudioOnGesture();
    if (busyId) return;
    setBusyId(`play:${trackId}`);
    try {
      if (musicSnap.currentTrack?.id === trackId && musicSnap.isPlaying) {
        musicEngine.pause();
      } else {
        const target = tracksById.get(trackId);
        await musicEngine.playTrack(trackId, {
          playlistId: playlistId ?? target?.albumId ?? null,
          userInitiated: true,
          listeningSession: target?.collectionCategory === 'album',
        });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleOfflineTrack = async (trackId: string) => {
    const track = tracksById.get(trackId);
    if (!track || busyId) return;
    setBusyId(`off:${trackId}`);
    try {
      if (offlineMap[trackId]) {
        await unpinTrackOffline(trackId);
      } else {
        await pinTrackOffline(track);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlaylistName.trim() || busyId) return;
    setBusyId('create-pl');
    try {
      const initialIds = musicSnap.currentTrack ? [musicSnap.currentTrack.id] : [];
      await createUserPlaylist(newPlaylistName.trim(), initialIds);
      setNewPlaylistName('');
    } finally {
      setBusyId(null);
    }
  };

  const quickAmbientTracks = useMemo(() => {
    const safe = catalog.tracks.filter(
      (t) => t.status === 'published' && isTrackEligibleForReadingMode(t).eligible
    );
    return (safe.length > 0 ? safe : catalog.tracks).slice(0, 4);
  }, [catalog.tracks]);

  const prefs = musicSnap.preferences;

  return (
    <div data-testid="music-studio-panel" className="flex flex-col flex-1 min-h-0 gap-2 pt-0.5">
      {/* Compact Now-Playing Ambient Card (Single unified transport lives in bottom dock — zero duplicate playbars) */}
      <div className="shrink-0 rounded-[16px] bg-white dark:bg-[#221B14] border border-amber-900/10 dark:border-[#3A3024] p-2.5 space-y-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-[10px] overflow-hidden bg-[#EFE6D5] dark:bg-[#2E251B] border border-amber-900/10 dark:border-[#3A3024] shrink-0">
            <img
              src={musicSnap.currentTrack?.coverArtUrl || '/assets/darshan/radharaman-venu.webp'}
              alt={musicSnap.currentTrack?.titleDevanagari || 'वृन्दोपनिषद् शांत संगीत'}
              onError={(e) => {
                const img = e.currentTarget as HTMLImageElement;
                if (!img.dataset.fallbackApplied) {
                  img.dataset.fallbackApplied = '1';
                  img.src = '/assets/darshan/radharaman-venu.webp';
                }
              }}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1.5">
              <p className="font-serif font-bold text-[13.5px] text-[#1C140D] dark:text-[#F5EFE6] truncate leading-snug">
                {musicSnap.currentTrack?.titleDevanagari || 'शांत पृष्ठभूमि संगीत चुनें'}
              </p>
              {musicSnap.state === 'CROSSFADING' ? (
                <span className="px-1.5 py-0.5 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold text-[9.5px] font-mono font-bold shrink-0">
                  Fading
                </span>
              ) : musicSnap.isDucked ? (
                <span className="px-1.5 py-0.5 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold text-[9.5px] font-mono font-bold shrink-0">
                  -{Math.abs(Math.round(musicSnap.effectiveLoudnessSeparationLu))} LU
                </span>
              ) : musicSnap.isPlaying ? (
                <span className="px-1.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 text-[9.5px] font-mono font-semibold shrink-0">
                  Live
                </span>
              ) : null}
            </div>
            <p className="text-[11px] text-[#6B5B4B] dark:text-[#B8AE9F] truncate">
              {musicSnap.isSilentContext
                ? 'मौन पाठ क्षेत्र सक्रिय'
                : musicSnap.currentTrack
                  ? `${musicSnap.currentTrack.raga ? `राग ${musicSnap.currentTrack.raga} · ` : ''}${musicSnap.currentTrack.artist}`
                  : 'पठन एवं श्रवण हेतु शांत राग-आधारित वाद्य'}
            </p>
          </div>
        </div>

        {/* Clean Single-Row Scrollable Quick Action Strip (zero jagged wrapping on 360px/390px phones) */}
        <div className="flex items-center gap-1.5 flex-nowrap overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            data-testid="voice-only-toggle"
            aria-pressed={prefs.voiceOnly}
            onClick={() => void musicEngine.setVoiceOnly(!prefs.voiceOnly)}
            className={`h-8 px-2.5 rounded-full text-[11px] font-serif font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors active:scale-95 ${
              prefs.voiceOnly
                ? 'bg-[#1C140D] text-[#FEF08A] dark:bg-[#FEF08A] dark:text-[#422006] dark:vrind-on-gold'
                : 'bg-[#FAF6EE] dark:bg-[#191410] text-[#5C4B3B] dark:text-[#C4B9A8] border border-amber-900/10 dark:border-[#3A3024]'
            }`}
          >
            {prefs.voiceOnly ? <VolumeX className="w-3 h-3 shrink-0" /> : <Volume2 className="w-3 h-3 shrink-0" />}
            <span>{prefs.voiceOnly ? 'केवल स्वर ✓' : 'केवल स्वर'}</span>
          </button>

          <button
            type="button"
            data-testid="clear-voice-toggle"
            aria-pressed={prefs.clearVoiceMode}
            title="WCAG 1.4.7 Clear Voice: keeps narration at least 20 dB clearer than background sound"
            onClick={() => void musicEngine.setClearVoiceMode(!prefs.clearVoiceMode)}
            className={`h-8 px-2.5 rounded-full text-[11px] font-serif font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors active:scale-95 ${
              prefs.clearVoiceMode
                ? 'bg-[#1C140D] text-[#FEF08A] dark:bg-[#FEF08A] dark:text-[#422006] dark:vrind-on-gold'
                : 'bg-[#FAF6EE] dark:bg-[#191410] text-[#5C4B3B] dark:text-[#C4B9A8] border border-amber-900/10 dark:border-[#3A3024]'
            }`}
          >
            <Ear className="w-3 h-3 shrink-0" />
            <span>Clear Voice</span>
          </button>

          <button
            type="button"
            data-testid="breath-pacer-toggle"
            aria-pressed={prefs.breathPacerEnabled}
            onClick={() => void updateMusicPreferences({ breathPacerEnabled: !prefs.breathPacerEnabled })}
            className={`h-8 px-2.5 rounded-full text-[11px] font-serif font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer border border-amber-900/10 dark:border-[#3A3024] active:scale-95 ${
              prefs.breathPacerEnabled
                ? 'bg-[#FEF08A] text-[#422006] vrind-on-gold font-bold'
                : 'bg-[#FAF6EE] dark:bg-[#191410] text-[#5C4B3B] dark:text-[#C4B9A8]'
            }`}
          >
            <Wind className="w-3 h-3 shrink-0" />
            <span>श्वास-लय</span>
          </button>

          <button
            type="button"
            onClick={() =>
              void updateMusicPreferences({ loopMode: prefs.loopMode === 'track' ? 'playlist' : 'track' })
            }
            aria-label={prefs.loopMode === 'track' ? 'एकल लूप (Repeat One Track)' : 'सूची लूप (Loop Playlist)'}
            className={`h-8 px-2.5 rounded-full text-[11px] font-serif font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer border border-amber-900/10 dark:border-[#3A3024] active:scale-95 ${
              prefs.loopMode === 'track'
                ? 'bg-[#FEF08A] text-[#422006] vrind-on-gold'
                : 'bg-[#FAF6EE] dark:bg-[#191410] text-[#5C4B3B] dark:text-[#C4B9A8]'
            }`}
          >
            {prefs.loopMode === 'track' ? <Repeat1 className="w-3 h-3 shrink-0" /> : <Repeat className="w-3 h-3 shrink-0" />}
            <span>{prefs.loopMode === 'track' ? 'एकल' : 'लूप'}</span>
          </button>

          {musicSnap.sleepTimer.active && (
            <span
              data-testid="sleep-timer-badge"
              className="h-8 px-2.5 rounded-full bg-amber-100 dark:bg-amber-950/50 text-amber-900 dark:text-[#FACC15] text-[11px] font-mono font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <Moon className="w-3 h-3 shrink-0" />
              <span>
                {musicSnap.sleepTimer.mode === 'end-of-track'
                  ? 'ट्रैक समाप्ति'
                  : formatTimer(musicSnap.sleepTimer.remainingSec)}
              </span>
            </span>
          )}

          {onOpenMusicHub && (
            <button
              type="button"
              onClick={() => onOpenMusicHub(musicSnap.currentTrack?.albumSlug)}
              className="h-8 px-3 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold text-[11px] font-serif font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer active:scale-95"
            >
              <Disc3 className="w-3 h-3 shrink-0" />
              <span>संगीत मंदिर</span>
            </button>
          )}
        </div>

        {musicSnap.errorMessage && (
          <p role="alert" className="text-[11px] font-serif text-rose-700 dark:text-rose-300 px-0.5">
            {musicSnap.errorMessage}
          </p>
        )}

        {/* Inline Breath-Paced Chanting Relaxation Guide (~0.1 Hz / 5-7 bpm) */}
        <BreathPacerOverlay
          enabled={prefs.breathPacerEnabled}
          bpm={prefs.breathBpm}
          onChangeBpm={(nextBpm) => void updateMusicPreferences({ breathBpm: nextBpm })}
          onClose={() => void updateMusicPreferences({ breathPacerEnabled: false })}
        />
      </div>

      {/* Sliding Matte Studio Tabs (horizontally scrollable on narrow screens, zero crowding) */}
      <div
        ref={tabBarRef}
        role="tablist"
        aria-label="संगीत स्टूडियो अनुभाग"
        className="relative shrink-0 flex items-center p-1 rounded-full bg-white dark:bg-[#221B14] border border-amber-900/10 dark:border-[#3A3024] overflow-x-auto no-scrollbar"
      >
        {tabPill.ready && (
          <span
            aria-hidden="true"
            className="absolute top-1 bottom-1 left-0 rounded-full bg-[#FEF08A] pointer-events-none transition-[transform,width] duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              width: `${tabPill.width}px`,
              transform: `translate3d(${tabPill.left}px, 0, 0)`,
            }}
          />
        )}
        {(
          [
            { id: 'focus', label: 'Focus', icon: Sparkles },
            { id: 'albums', label: 'एल्बम', icon: Disc3 },
            { id: 'tracks', label: 'राग', icon: Music },
            { id: 'playlists', label: 'सूची', icon: ListMusic },
            { id: 'mixer', label: 'मिक्सर', icon: Sliders },
            { id: 'lab', label: 'Lab', icon: FlaskConical },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            ref={setTabRef(id)}
            type="button"
            role="tab"
            aria-selected={activeTab === id}
            onClick={() => setActiveTab(id)}
            className={`relative z-10 flex-1 min-h-[32px] py-1.5 px-1.5 rounded-full text-[10.5px] font-serif font-semibold inline-flex items-center justify-center gap-0.5 cursor-pointer whitespace-nowrap ${
              activeTab === id ? 'text-[#422006] font-bold vrind-on-gold' : 'text-[#5C4B3B] dark:text-[#B8AE9F]'
            }`}
          >
            <Icon className="w-3 h-3 shrink-0 hidden min-[350px]:inline-block" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Single Unified Scrollable Viewport above pinned bottom audio transport bar */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain pr-0.5 custom-scroll">
      {/* Tab 0: Calm Focus Sanctuary (Generative 4-Layer Engine + Pomodoro Timer + Low-Motion Visualizer) */}
      {activeTab === 'focus' && (
        <Suspense
          fallback={
            <div className="py-8 flex justify-center">
              <IOSSpinner size="sm" theme="amber" />
            </div>
          }
        >
          <LazyFocusSanctuaryView
            musicSnap={musicSnap}
            quickTracks={quickAmbientTracks}
            onPlayQuickTrack={(trackId) => void handlePlayTrack(trackId)}
            busyTrackId={busyId}
          />
        </Suspense>
      )}

      {/* Tab 0b: Published Vrindopnisad Studio Albums */}
      {activeTab === 'albums' && (
        <div className="space-y-2.5 pb-1">
          <div className="grid grid-cols-2 gap-2">
            {PUBLISHED_ALBUMS.map((album) => {
              const isPlayingAl = musicSnap.isPlaying && musicSnap.currentTrack?.albumId === album.id;
              return (
                <div
                  key={album.id}
                  className="rounded-[14px] p-2 bg-white dark:bg-[#1E1812] border border-amber-900/10 dark:border-[#322920] space-y-1.5"
                >
                  <div className="relative aspect-square rounded-[8px] overflow-hidden bg-[#1C140D]">
                    <img
                      src={album.coverArtUrl}
                      alt={album.titleDevanagari}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      disabled={busyId === `al:${album.id}`}
                      aria-busy={busyId === `al:${album.id}`}
                      onClick={async () => {
                        unlockWebAudioOnGesture();
                        if (busyId) return;
                        setBusyId(`al:${album.id}`);
                        try {
                          if (isPlayingAl) musicEngine.pause();
                          else await musicEngine.playPlaylist(album.id, album.featuredTrackId, { listeningSession: true });
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="absolute right-1.5 bottom-1.5 w-7 h-7 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold flex items-center justify-center cursor-pointer"
                    >
                      {busyId === `al:${album.id}` ? (
                        <IOSSpinner size="xs" theme="amber" />
                      ) : isPlayingAl ? (
                        <Pause className="w-3.5 h-3.5 fill-current" />
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                      )}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenMusicHub?.(album.slug)}
                    className="w-full text-left cursor-pointer min-w-0"
                  >
                    <p className="font-serif font-bold text-xs text-[#1C140D] dark:text-[#F5EFE6] truncate">
                      {album.titleDevanagari}
                    </p>
                    <p className="text-[10px] text-[#6B5B4B] dark:text-[#B8AE9F] truncate">
                      {album.trackIds.length} गीत · {album.eraTag}
                    </p>
                  </button>
                </div>
              );
            })}
          </div>
          {onOpenMusicHub && (
            <button
              type="button"
              onClick={() => onOpenMusicHub()}
              className="w-full h-9 rounded-full bg-[#1C140D] text-[#FEF08A] dark:bg-[#FEF08A] dark:text-[#422006] dark:vrind-on-gold text-xs font-serif font-bold cursor-pointer"
            >
              पूरा संगीत एवं एल्बम केंद्र खोलें →
            </button>
          )}
        </div>
      )}

      {/* Tab 1: Curated Ambient Library + Sliding Mood Filter + Clean Track Rows */}
      {activeTab === 'tracks' && (
        <div className="space-y-2.5 pb-1">
          {/* Mandatory Sliding Active Background Capsule for Mood Filter Strip */}
          <div
            ref={moodBarRef}
            role="tablist"
            aria-label="संगीत भाव श्रेणी"
            className="relative flex items-center gap-1 p-1 pr-3 rounded-full bg-white dark:bg-[#221B14] border border-amber-900/10 dark:border-[#3A3024] overflow-x-auto no-scrollbar"
          >
            {moodPill.ready && (
              <span
                aria-hidden="true"
                className="absolute top-1 bottom-1 left-0 rounded-full bg-[#1C140D] dark:bg-[#FEF08A] pointer-events-none transition-[transform,width] duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{
                  width: `${moodPill.width}px`,
                  transform: `translate3d(${moodPill.left}px, 0, 0)`,
                }}
              />
            )}
            {MOOD_FILTERS.map((m) => (
              <button
                key={m.id}
                ref={setMoodRef(m.id)}
                type="button"
                role="tab"
                aria-selected={moodFilter === m.id}
                onClick={() => setMoodFilter(m.id)}
                className={`relative z-10 px-3 py-1 rounded-full text-[11px] font-serif whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  moodFilter === m.id
                    ? 'text-[#FEF08A] dark:text-[#422006] dark:vrind-on-gold font-bold'
                    : 'text-[#5C4B3B] dark:text-[#C4B9A8]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {recentTracks.length > 0 && moodFilter === 'all' && (
            <div className="space-y-1">
              <p className="text-[10px] font-mono uppercase tracking-wider text-amber-900/75 dark:text-[#FACC15]/80 px-1">
                हाल में सुना गया · Recently Played
              </p>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 pr-2">
                {recentTracks.map((rt) => (
                  <button
                    key={rt.id}
                    type="button"
                    onClick={() => void handlePlayTrack(rt.id)}
                    className="px-2.5 py-1 rounded-full bg-white dark:bg-[#221B14] border border-amber-900/10 dark:border-[#3A3024] text-[11px] font-serif text-[#1C140D] dark:text-[#F5EFE6] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {rt.titleDevanagari}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            {filteredTracks.map((track) => {
              const isCurrent = musicSnap.currentTrack?.id === track.id;
              const isFav = prefs.favoriteTrackIds.includes(track.id);
              const isOff = Boolean(offlineMap[track.id]);
              const isAlbumTrack = track.collectionCategory === 'album';
              const readingSafe = isTrackEligibleForReadingMode(track).eligible;
              const lockedInReading = !isAlbumTrack && musicSnap.isReadingModeContext && !readingSafe;
              const tagInfo = EVIDENCE_TAG_LABELS[track.evidenceTag || 'TRADITIONAL'];
              return (
                <div
                  key={track.id}
                  data-testid={`music-track-${track.id}`}
                  className={`rounded-[16px] px-2.5 py-2.5 flex items-center justify-between gap-2 border transition-colors ${
                    isCurrent
                      ? 'bg-[#FEF9C3]/75 dark:bg-[#2C2316] border-amber-500/45'
                      : 'bg-white dark:bg-[#1E1812] border-amber-900/10 dark:border-[#322920]'
                  } ${lockedInReading ? 'opacity-65' : ''}`}
                >
                  <button
                    type="button"
                    disabled={busyId === `play:${track.id}` || lockedInReading}
                    aria-busy={busyId === `play:${track.id}`}
                    title={lockedInReading ? 'Listening only: rhythmic tracks are disabled during reading mode' : track.title}
                    onClick={() => void handlePlayTrack(track.id)}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer disabled:cursor-not-allowed"
                  >
                    <span
                      className={`w-9 h-9 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                        isCurrent && musicSnap.isPlaying
                          ? 'bg-[#FEF08A] text-[#422006] vrind-on-gold border-amber-400/60'
                          : 'bg-[#FAF6EE] dark:bg-[#14100C] border-amber-900/10 text-[#78350F] dark:text-[#FEF08A]'
                      }`}
                    >
                      {busyId === `play:${track.id}` ? (
                        <IOSSpinner size="xs" theme="current" />
                      ) : isCurrent && musicSnap.isPlaying ? (
                        <Pause className="w-3.5 h-3.5 fill-current" />
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="font-serif font-bold text-[13px] text-[#1C140D] dark:text-[#F5EFE6] truncate leading-snug">
                        {track.titleDevanagari}
                      </p>
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-[10.5px] text-[#6B5B4B] dark:text-[#B8AE9F] truncate">
                          {track.raga ? `राग ${track.raga}` : track.mood} · {track.instruments.slice(0, 2).join(', ')}
                        </span>
                        <span
                          title={`License: ${track.licenseType} (${track.rightsHolder})`}
                          className="px-1.5 py-0.5 rounded-full bg-[#FAF6EE] dark:bg-[#14100C] border border-amber-900/10 text-[9px] font-mono text-[#5C4B3B] dark:text-[#C4B9A8] shrink-0"
                        >
                          {lockedInReading ? 'Listening only' : tagInfo.en}
                        </span>
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void toggleFavoriteTrack(track.id)}
                      aria-label={isFav ? `पसंदीदा से हटाएँ: ${track.title}` : `पसंदीदा में जोड़ें: ${track.title}`}
                      aria-pressed={isFav}
                      className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
                        isFav ? 'text-rose-600 bg-rose-50 dark:bg-rose-950/40' : 'text-neutral-500 hover:text-rose-500'
                      }`}
                    >
                      <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
                    </button>
                    <button
                      type="button"
                      disabled={busyId === `off:${track.id}`}
                      aria-busy={busyId === `off:${track.id}`}
                      onClick={() => void handleToggleOfflineTrack(track.id)}
                      aria-label={isOff ? `ऑफ़लाइन से हटाएँ: ${track.title}` : `ऑफ़लाइन सहेजें: ${track.title}`}
                      className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
                        isOff
                          ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40'
                          : 'text-neutral-500 hover:text-amber-700'
                      }`}
                    >
                      {busyId === `off:${track.id}` ? (
                        <IOSSpinner size="xs" theme="current" />
                      ) : isOff ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tab 2: System, Editorial & Personal User Playlists */}
      {activeTab === 'playlists' && (
        <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-0.5 custom-scroll">
          <form onSubmit={handleCreatePlaylist} className="flex items-center gap-1.5">
            <input
              type="text"
              value={newPlaylistName}
              onChange={(e) => setNewPlaylistName(e.target.value)}
              placeholder="नई निजी प्लेलिस्ट बनाएँ..."
              className="flex-1 h-8 px-3 rounded-full bg-[#FAF8F4] dark:bg-[#221B14] border border-amber-900/15 dark:border-[#3A3024] text-xs text-[#1C140D] dark:text-[#F5EFE6] outline-none"
            />
            <button
              type="submit"
              disabled={busyId === 'create-pl' || !newPlaylistName.trim()}
              aria-busy={busyId === 'create-pl'}
              className="h-8 px-3 rounded-full bg-[#1C140D] text-[#FEF08A] dark:bg-[#FEF08A] dark:text-[#422006] dark:vrind-on-gold text-[11px] font-serif font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              {busyId === 'create-pl' ? <IOSSpinner size="xs" theme="current" /> : <Plus className="w-3.5 h-3.5" />}
              <span>बनाएँ</span>
            </button>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {allPlaylists.map((pl) => {
              const isActivePl = musicSnap.activePlaylistId === pl.id;
              return (
                <div
                  key={pl.id}
                  className={`rounded-[14px] p-2.5 border flex items-center justify-between gap-2 ${
                    isActivePl
                      ? 'bg-[#FEF9C3]/70 dark:bg-[#2C2316] border-amber-500/40'
                      : 'bg-[#FAF8F4] dark:bg-[#1E1812] border-amber-900/10 dark:border-[#322920]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => void musicEngine.playPlaylist(pl.id)}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="text-[9.5px] font-mono font-bold px-1.5 py-0.5 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold">
                        {pl.kind === 'system' ? 'सिस्टम' : pl.kind === 'admin' ? 'संपादकीय' : 'निजी'}
                      </span>
                      <span className="text-[10px] font-mono text-neutral-500">{pl.trackIds.length} धुन</span>
                    </div>
                    <p className="font-serif font-bold text-xs text-[#1C140D] dark:text-[#F5EFE6] truncate mt-1">
                      {pl.titleDevanagari}
                    </p>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    {pl.kind === 'user' && musicSnap.currentTrack && (
                      <button
                        type="button"
                        title="वर्तमान ट्रैक इस सूची में जोड़ें"
                        aria-label={`वर्तमान ट्रैक जोड़ें: ${pl.title}`}
                        onClick={() => void addTrackToUserPlaylist(pl.id, musicSnap.currentTrack!.id)}
                        className="w-7 h-7 rounded-full bg-white dark:bg-[#14100C] text-amber-800 dark:text-[#FEF08A] flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyId === `pl-off:${pl.id}`}
                      aria-busy={busyId === `pl-off:${pl.id}`}
                      title="प्लेलिस्ट ऑफ़लाइन सहेजें"
                      aria-label={`प्लेलिस्ट ऑफ़लाइन सहेजें: ${pl.title}`}
                      onClick={async () => {
                        setBusyId(`pl-off:${pl.id}`);
                        try {
                          await pinPlaylistOffline(pl, tracksById);
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="w-7 h-7 rounded-full bg-white dark:bg-[#14100C] text-neutral-500 hover:text-amber-700 flex items-center justify-center cursor-pointer"
                    >
                      {busyId === `pl-off:${pl.id}` ? <IOSSpinner size="xs" theme="current" /> : <Download className="w-3.5 h-3.5" />}
                    </button>
                    {pl.kind === 'user' && (
                      <button
                        type="button"
                        aria-label={`प्लेलिस्ट हटाएँ: ${pl.title}`}
                        onClick={() => void deleteUserPlaylist(pl.id)}
                        className="w-7 h-7 rounded-full bg-white dark:bg-[#14100C] text-neutral-400 hover:text-rose-600 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Active Playing Queue (cleanly consolidated inside Lists tab so primary strip stays simple) */}
          {musicSnap.queueTrackIds.length > 0 && (
            <div className="pt-2 border-t border-amber-900/10 dark:border-[#322920] space-y-1.5">
              <p className="text-[10.5px] font-mono uppercase tracking-wider text-amber-900/75 dark:text-[#FACC15]/80 px-0.5">
                सक्रिय क्रम · Active Queue ({musicSnap.queueTrackIds.length})
              </p>
              <div className="space-y-1">
                {musicSnap.queueTrackIds.slice(0, 8).map((tid, idx) => {
                  const t = tracksById.get(tid);
                  if (!t) return null;
                  const isCurrent = musicSnap.currentTrack?.id === tid;
                  return (
                    <button
                      key={`${tid}-${idx}`}
                      type="button"
                      onClick={() => void handlePlayTrack(tid, musicSnap.activePlaylistId)}
                      className={`w-full rounded-[12px] px-3 py-2 flex items-center justify-between gap-2 text-left cursor-pointer border ${
                        isCurrent
                          ? 'bg-[#FEF9C3]/70 dark:bg-[#2C2316] border-amber-500/40'
                          : 'bg-[#FAF8F4] dark:bg-[#1E1812] border-amber-900/10 dark:border-[#322920]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[10px] font-mono text-neutral-400 w-4">{idx + 1}.</span>
                        <span className="font-serif font-semibold text-xs text-[#1C140D] dark:text-[#F5EFE6] truncate">
                          {t.titleDevanagari}
                        </span>
                      </div>
                      <span className="text-[10.5px] font-mono text-neutral-500 shrink-0">
                        {formatTimer(t.durationSec)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Multi-Channel Volume Mixer, Ducking, Crossfade, Sleep Timer & Privacy */}
      {activeTab === 'mixer' && (
        <div className="space-y-3 max-h-[260px] overflow-y-auto pr-0.5 custom-scroll">
          {/* Volume Sliders */}
          <div className="rounded-[16px] bg-[#FAF8F4] dark:bg-[#1E1812] border border-amber-900/10 dark:border-[#322920] p-3 space-y-2.5">
            <label className="block space-y-1">
              <div className="flex justify-between text-[11.5px] font-serif text-[#1C140D] dark:text-[#F5EFE6]">
                <span>स्वर / पाठ (Narration Volume)</span>
                <span className="font-mono">{Math.round(prefs.narrationVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                aria-label="स्वर पाठ ध्वनि स्तर"
                value={Math.round(prefs.narrationVolume * 100)}
                onChange={(e) => void musicEngine.setNarrationVolume(Number(e.target.value) / 100)}
                className="w-full accent-amber-600 cursor-pointer"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between text-[11.5px] font-serif text-[#1C140D] dark:text-[#F5EFE6]">
                <span>पृष्ठभूमि संगीत (Ambient Music)</span>
                <span className="font-mono">{prefs.voiceOnly ? 'Off' : `${Math.round(prefs.musicVolume * 100)}%`}</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                aria-label="पृष्ठभूमि संगीत ध्वनि स्तर"
                value={prefs.voiceOnly ? 0 : Math.round(prefs.musicVolume * 100)}
                onChange={(e) => void musicEngine.setMusicVolume(Number(e.target.value) / 100)}
                className="w-full accent-amber-600 cursor-pointer"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between text-[11.5px] font-serif text-[#1C140D] dark:text-[#F5EFE6]">
                <span>घंटी व नाद (Chimes & Effects)</span>
                <span className="font-mono">{Math.round(prefs.effectsVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                aria-label="घंटी एवं नाद ध्वनि स्तर"
                value={Math.round(prefs.effectsVolume * 100)}
                onChange={(e) => void musicEngine.setEffectsVolume(Number(e.target.value) / 100)}
                className="w-full accent-amber-600 cursor-pointer"
              />
            </label>
          </div>

          {/* Generative Seed & Evolution Options (Secondary Tab Only — Keeps Focus Sanctuary Minimal) */}
          <div className="rounded-[16px] bg-[#FAF8F4] dark:bg-[#1E1812] border border-amber-900/10 dark:border-[#322920] p-3 space-y-2">
            <span className="text-[11.5px] font-serif font-bold text-[#1C140D] dark:text-[#F5EFE6] block">
              सृजन ध्वनि विकल्प (Focus Soundscape Controls)
            </span>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <button
                type="button"
                onClick={async () => {
                  const mod = await import('../../audio/generativeFocusEngine');
                  const snap = mod.generativeFocusEngine.getSnapshot();
                  mod.generativeFocusEngine.setEvolveOverTime(!snap.evolveOverTime);
                }}
                className="min-h-[36px] px-3 rounded-full bg-white dark:bg-[#14100C] border border-amber-900/10 dark:border-[#3A3024] text-[11px] font-serif text-[#1C140D] dark:text-[#F5EFE6] cursor-pointer"
              >
                Toggle Evolve Over Time (25m+)
              </button>
              <button
                type="button"
                onClick={async () => {
                  const mod = await import('../../audio/generativeFocusEngine');
                  const snap = mod.generativeFocusEngine.getSnapshot();
                  const nextSeed = mod.generativeFocusEngine.randomizeSeed();
                  if (snap.active) {
                    await mod.generativeFocusEngine.startMode(snap.modeId, { seed: nextSeed });
                  }
                }}
                className="min-h-[36px] px-3 rounded-full bg-white dark:bg-[#14100C] border border-amber-900/10 dark:border-[#3A3024] text-[11px] font-mono text-[#5C4B3B] dark:text-[#C4B9A8] cursor-pointer"
              >
                New Deterministic Seed
              </button>
            </div>
          </div>

          {/* Sleep Timer */}
          <div className="rounded-[16px] bg-[#FAF8F4] dark:bg-[#1E1812] border border-amber-900/10 dark:border-[#322920] p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11.5px] font-serif font-bold text-[#1C140D] dark:text-[#F5EFE6] inline-flex items-center gap-1.5">
                <Moon className="w-3.5 h-3.5 text-amber-700 dark:text-[#FACC15]" />
                <span>निद्रा टाइमर (Sleep Timer • 10s Fade)</span>
              </span>
              {musicSnap.sleepTimer.active && (
                <button
                  type="button"
                  onClick={() => musicEngine.setSleepTimer('off')}
                  className="text-[11px] text-rose-600 font-semibold cursor-pointer"
                >
                  रद्द करें
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[10, 15, 30, 60].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => musicEngine.setSleepTimer('minutes', m)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-mono cursor-pointer ${
                    musicSnap.sleepTimer.active && musicSnap.sleepTimer.totalMinutes === m
                      ? 'bg-[#FEF08A] text-[#422006] vrind-on-gold font-bold'
                      : 'bg-white dark:bg-[#14100C] text-[#5C4B3B] dark:text-[#C4B9A8] border border-amber-900/10 dark:border-[#3A3024]'
                  }`}
                >
                  {m}m
                </button>
              ))}
              <button
                type="button"
                onClick={() => musicEngine.setSleepTimer('end-of-track')}
                className={`px-2.5 py-1 rounded-full text-[11px] font-serif cursor-pointer ${
                  musicSnap.sleepTimer.mode === 'end-of-track'
                    ? 'bg-[#FEF08A] text-[#422006] vrind-on-gold font-bold'
                    : 'bg-white dark:bg-[#14100C] text-[#5C4B3B] dark:text-[#C4B9A8] border border-amber-900/10 dark:border-[#3A3024]'
                }`}
              >
                ट्रैक समाप्ति
              </button>
            </div>
          </div>

          {/* Sound Profiles (Calm / Focus / Devotional Uplift [Listening Only] / Sleep 20-40m + Pink Noise) */}
          <div className="rounded-[16px] bg-[#FAF8F4] dark:bg-[#1E1812] border border-amber-900/10 dark:border-[#322920] p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11.5px] font-serif font-bold text-[#1C140D] dark:text-[#F5EFE6]">
                ध्वनि प्रोफ़ाइल (Sound Profiles)
              </span>
              <span className="text-[9.5px] font-mono text-[#6B5B4B] dark:text-[#B8AE9F]">
                Tempo slow-down: Experimental
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {SOUND_PROFILES.map((prof) => {
                const blocked = Boolean(prof.readingBlocked && musicSnap.isReadingModeContext);
                const selected = prefs.soundProfile === prof.id;
                return (
                  <button
                    key={prof.id}
                    type="button"
                    data-testid={`sound-profile-${prof.id}`}
                    disabled={blocked}
                    onClick={() => void musicEngine.setSoundProfile(prof.id)}
                    className={`rounded-[12px] px-2.5 py-1.5 text-left border cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                      selected
                        ? 'bg-[#FEF08A] text-[#422006] vrind-on-gold border-amber-500/40 font-bold'
                        : 'bg-white dark:bg-[#14100C] text-[#1C140D] dark:text-[#F5EFE6] border-amber-900/10 dark:border-[#3A3024]'
                    }`}
                  >
                    <div className="text-[11px] font-serif">{prof.label}</div>
                    <div className="text-[9px] font-mono opacity-80">{prof.badge}</div>
                  </button>
                );
              })}
            </div>
            {prefs.soundProfile === 'sleep' && (
              <div className="pt-1 space-y-1.5 border-t border-amber-900/10 dark:border-[#322920]">
                <label className="flex items-center justify-between text-[11px] font-serif text-[#1C140D] dark:text-[#F5EFE6] cursor-pointer">
                  <span>Soft Pink-Noise Bed (Experimental · requires 20–40m fade timer)</span>
                  <input
                    type="checkbox"
                    checked={prefs.sleepPinkNoise && musicSnap.sleepTimer.active && musicSnap.sleepTimer.mode === 'minutes'}
                    onChange={(e) => {
                      const nextOn = e.target.checked;
                      if (nextOn && (!musicSnap.sleepTimer.active || musicSnap.sleepTimer.mode !== 'minutes')) {
                        musicEngine.setSleepTimer('minutes', Math.max(20, Math.min(40, prefs.sleepFadeMinutes || 30)));
                      }
                      void updateMusicPreferences({ sleepPinkNoise: nextOn });
                    }}
                    className="accent-amber-600 cursor-pointer"
                  />
                </label>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-serif text-[#5C4B3B] dark:text-[#C4B9A8]">
                    Fade-out Timer (20–40 min):
                  </span>
                  <div className="flex gap-1">
                    {[20, 30, 40].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => void musicEngine.startSleepSession(m, prefs.sleepPinkNoise)}
                        className={`px-2 py-0.5 rounded-full text-[10.5px] font-mono cursor-pointer ${
                          prefs.sleepFadeMinutes === m && musicSnap.sleepTimer.active
                            ? 'bg-[#1C140D] text-[#FEF08A] dark:bg-[#FEF08A] dark:text-[#422006] dark:vrind-on-gold font-bold'
                            : 'bg-white dark:bg-[#14100C] text-[#5C4B3B] dark:text-[#C4B9A8]'
                        }`}
                      >
                        {m}m
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 12-Sa Chromatic Tanpura & 432/440 Hz Tuning Preference (TRADITIONAL — Zero Health Claims) */}
          <div className="rounded-[16px] bg-[#FAF8F4] dark:bg-[#1E1812] border border-amber-900/10 dark:border-[#322920] p-3 space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5">
                <span className="text-[11.5px] font-serif font-bold text-[#1C140D] dark:text-[#F5EFE6]">
                  तानपूरा स्वर (Sa: {prefs.tanpuraSa} · {computeSaFrequencyHz(prefs.tanpuraSa, prefs.tuningHz)} Hz)
                </span>
                <span className="px-1.5 py-0.5 rounded-full bg-white dark:bg-[#14100C] text-[9px] font-mono text-[#6B5B4B] dark:text-[#C4B9A8]">
                  Traditional
                </span>
              </div>
              <div className="flex items-center gap-1">
                {([440, 432] as const).map((hz) => (
                  <button
                    key={hz}
                    type="button"
                    data-testid={`tuning-${hz}`}
                    title="Tuning preference only (no health claims)"
                    onClick={() => void musicEngine.setTuningHz(hz)}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-mono cursor-pointer ${
                      prefs.tuningHz === hz
                        ? 'bg-[#FEF08A] text-[#422006] vrind-on-gold font-bold'
                        : 'bg-white dark:bg-[#14100C] text-[#5C4B3B] dark:text-[#C4B9A8]'
                    }`}
                  >
                    {hz} Hz
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => naadAcoustics.toggleTanpura()}
                  className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-serif font-bold cursor-pointer ${
                    tanpuraRunning
                      ? 'bg-[#1C140D] text-[#FEF08A] dark:bg-[#FEF08A] dark:text-[#422006] dark:vrind-on-gold'
                      : 'bg-white dark:bg-[#14100C] text-[#5C4B3B] dark:text-[#C4B9A8] border border-amber-900/10'
                  }`}
                >
                  {tanpuraRunning ? 'रोकें' : 'तानपूरा'}
                </button>
              </div>
            </div>
            <div className="grid grid-cols-6 gap-1">
              {CHROMATIC_SA_KEYS.map((sa) => (
                <button
                  key={sa}
                  type="button"
                  title={NAAD_PITCH_CONFIG[sa].label}
                  onClick={() => void musicEngine.setTanpuraSa(sa)}
                  className={`py-1 rounded-full text-[10.5px] font-mono cursor-pointer ${
                    prefs.tanpuraSa === sa
                      ? 'bg-[#1C140D] text-[#FEF08A] dark:bg-[#FEF08A] dark:text-[#422006] dark:vrind-on-gold font-bold'
                      : 'bg-white dark:bg-[#14100C] text-[#5C4B3B] dark:text-[#C4B9A8] border border-amber-900/10 dark:border-[#3A3024]'
                  }`}
                >
                  {sa}
                </button>
              ))}
            </div>
          </div>

          {/* BS.1770 LUFS Ducking, Bluetooth Sync Calibration (<= 100ms), Crossfade & Preferences */}
          <div className="rounded-[16px] bg-[#FAF8F4] dark:bg-[#1E1812] border border-amber-900/10 dark:border-[#322920] p-3 space-y-2.5 text-[11.5px]">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-serif text-[#5C4B3B] dark:text-[#C4B9A8]">
                  BS.1770 LUFS डकिंग (1–4 kHz Carve)
                </span>
                <span className="font-mono text-[10.5px] font-bold text-[#1C140D] dark:text-[#FEF08A]">
                  {prefs.clearVoiceMode ? 'Clear Voice >= 20 dB' : `>= ${prefs.targetDuckingLu} LU`}
                </span>
              </div>
              <div className="flex gap-1 flex-wrap">
                {[
                  { lu: 10, label: '10 LU (Min)' },
                  { lu: 15, label: '15 LU (Default)' },
                  { lu: 18, label: '18 LU' },
                  { lu: 20, label: '20 dB (Clear)' },
                ].map((opt) => (
                  <button
                    key={opt.lu}
                    type="button"
                    onClick={() => {
                      if (opt.lu >= 20) void musicEngine.setClearVoiceMode(true);
                      else {
                        void musicEngine.setClearVoiceMode(false);
                        void musicEngine.setTargetDuckingLu(opt.lu, false);
                      }
                    }}
                    className={`px-2 py-0.5 rounded-full text-[10.5px] font-mono cursor-pointer ${
                      (opt.lu === 20 && prefs.clearVoiceMode) || (!prefs.clearVoiceMode && prefs.targetDuckingLu === opt.lu)
                        ? 'bg-[#FEF08A] text-[#422006] vrind-on-gold font-bold'
                        : 'bg-white dark:bg-[#14100C] text-[#5C4B3B] dark:text-[#C4B9A8]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Bluetooth Latency Calibration (<= 100 ms Highlight Sync) */}
            <div className="space-y-1.5 pt-1 border-t border-amber-900/10 dark:border-[#322920]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-serif text-[#5C4B3B] dark:text-[#C4B9A8] inline-flex items-center gap-1">
                  <Bluetooth className="w-3.5 h-3.5 text-amber-700 dark:text-[#FACC15]" />
                  <span>Bluetooth Sync Calibration</span>
                </span>
                <span className="font-mono text-[10.5px] text-[#1C140D] dark:text-[#FEF08A]">
                  {prefs.bluetoothOffsetMs > 0 ? `+${prefs.bluetoothOffsetMs}` : prefs.bluetoothOffsetMs} ms
                  {musicSnap.hardwareOutputLatencyMs > 0 ? ` (+${musicSnap.hardwareOutputLatencyMs}ms hw)` : ''}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={-300}
                  max={400}
                  step={10}
                  aria-label="Bluetooth latency offset in milliseconds"
                  value={prefs.bluetoothOffsetMs}
                  onChange={(e) => void updateMusicPreferences({ bluetoothOffsetMs: Number(e.target.value) })}
                  className="flex-1 accent-amber-600 cursor-pointer"
                />
                <button
                  type="button"
                  data-testid="bt-tap-calibrate-btn"
                  onClick={async () => {
                    const { bluetoothCalibrator } = await import('../../audio/bluetoothCalibration');
                    if (calibratingBt) {
                      bluetoothCalibrator.recordTap();
                      const snap = bluetoothCalibrator.getSnapshot();
                      setBtBeatCount(snap.samplesMs.length);
                      if (snap.samplesMs.length >= 4) {
                        bluetoothCalibrator.finish();
                        setCalibratingBt(false);
                      }
                    } else {
                      setBtBeatCount(0);
                      setCalibratingBt(true);
                      await bluetoothCalibrator.start();
                    }
                  }}
                  className="px-2.5 py-1 rounded-full bg-[#1C140D] text-[#FEF08A] dark:bg-[#FEF08A] dark:text-[#422006] dark:vrind-on-gold text-[10px] font-mono font-bold cursor-pointer shrink-0"
                >
                  {calibratingBt ? `Tap on Chime (${btBeatCount}/4)` : 'Tap Sync'}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="font-serif text-[#5C4B3B] dark:text-[#C4B9A8]">क्रॉसफ़ेड (Crossfade)</span>
              <div className="flex gap-1">
                {[0, 2, 3, 5].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => void updateMusicPreferences({ crossfadeSec: sec })}
                    className={`px-2 py-0.5 rounded-full text-[11px] font-mono cursor-pointer ${
                      prefs.crossfadeSec === sec
                        ? 'bg-[#FEF08A] text-[#422006] vrind-on-gold font-bold'
                        : 'bg-white dark:bg-[#14100C] text-[#5C4B3B] dark:text-[#C4B9A8]'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
              {[
                { key: 'useTimeOfDay', label: 'अष्टयाम प्रहर (Traditional timing)', val: prefs.useTimeOfDay },
                { key: 'dataSaver', label: 'डेटा सेवर मोड (64kbps)', val: prefs.dataSaver },
                { key: 'pauseOnTabHide', label: 'टैब बदलने पर स्वतः विराम', val: prefs.pauseOnTabHide },
                { key: 'analyticsOptOut', label: 'संगीत विश्लेषण बंद (Opt-Out)', val: prefs.analyticsOptOut },
              ].map((item) => (
                <label
                  key={item.key}
                  className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[10px] bg-white dark:bg-[#14100C] cursor-pointer"
                >
                  <span className="font-serif text-[11px] text-[#1C140D] dark:text-[#F5EFE6]">{item.label}</span>
                  <input
                    type="checkbox"
                    checked={item.val}
                    onChange={(e) => void updateMusicPreferences({ [item.key]: e.target.checked })}
                    className="accent-amber-600 cursor-pointer"
                  />
                </label>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2 pt-1 border-t border-amber-900/10 dark:border-[#322920] flex-wrap">
              <span className="text-[10.5px] font-mono text-neutral-500 inline-flex items-center gap-1">
                <WifiOff className="w-3 h-3" />
                <span>
                  ऑफ़लाइन सहेजे: {offlineStats.count} ({(offlineStats.totalBytes / (1024 * 1024)).toFixed(1)} MB)
                </span>
              </span>
              <div className="flex items-center gap-2">
                {onOpenAuthModal && (
                  <button
                    type="button"
                    onClick={onOpenAuthModal}
                    className="text-[11px] font-serif font-semibold text-amber-800 dark:text-[#FACC15] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Cloud className="w-3 h-3" />
                    <span>क्लाउड सिंक</span>
                  </button>
                )}
                {onOpenAdminCms && (
                  <button
                    type="button"
                    onClick={onOpenAdminCms}
                    className="text-[11px] font-mono text-neutral-500 hover:text-amber-700 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ShieldCheck className="w-3 h-3" />
                    <span>CMS</span>
                  </button>
                )}
              </div>
            </div>

            <p className="text-[10px] font-mono text-neutral-400">
              Shortcuts: Space (Play/Pause) • M (Mute Music) • Shift+←/→ (Prev/Next)
            </p>
          </div>
        </div>
      )}

      {/* Tab 4: Lazy-Loaded Experimental Sound Lab (Opt-In, Off by Default) */}
      {activeTab === 'lab' && (
        <Suspense
          fallback={
            <div className="py-6 flex items-center justify-center gap-2 text-xs font-serif text-neutral-500">
              <IOSSpinner size="xs" theme="current" />
              <span>Loading Experimental Lab...</span>
            </div>
          }
        >
          <LazyExperimentalSoundLabSection musicSnap={musicSnap} />
        </Suspense>
      )}
      </div>
    </div>
  );
};
