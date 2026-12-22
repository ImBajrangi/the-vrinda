import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  Disc3,
  Heart,
  Maximize2,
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
  Sun,
  Sunset,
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

type BhavCategory =
  | 'all'
  | 'pratah'
  | 'dhyan'
  | 'lok'
  | 'samaj'
  | 'ambient'
  | 'favorites';

type SantFilterId =
  | 'all'
  | 'meera'
  | 'surdas'
  | 'chandrasakhi'
  | 'raskhan'
  | 'tulsidas'
  | 'haridas'
  | 'hit-harivansh'
  | 'vyas'
  | 'stotra';

interface PraharProfile {
  id: 'mangala' | 'madhyahna' | 'sandhya' | 'nishith';
  greeting: string;
  label: string;
  ragaNote: string;
  subtitle: string;
  trackIds: string[];
}

const DEFAULT_PRAHAR: PraharProfile = {
  id: 'sandhya',
  greeting: 'नित्य भक्ति एवं संध्या वंदना',
  label: 'भक्ति प्रहर',
  ragaNote: 'राग भैरवी · यमन · देश',
  subtitle: 'संत मीरा बाई, तुलसीदास, चन्द्रसखी व स्वामी श्री हरिदास की पावन वाणी — शांत चित्त से सुनें और साथ गुनगुनाएँ।',
  trackIds: [
    'vrind-album-meera-tulsidas-bhakti-dhara',
    'vrind-album-radha-kripa-studio',
    'vrind-album-karni-kar-lai-studio',
    'vrind-album-meera-raskhan-baso-nainan',
    'vrind-album-meera-surdas-banke-bihari-reverb',
  ],
};

function resolveCurrentPrahar(hour: number): PraharProfile {
  if (hour >= 4 && hour < 10) {
    return {
      id: 'mangala',
      greeting: 'शुभ प्रभात · मंगला जागरण बेला',
      label: 'प्रातः प्रहर',
      ragaNote: 'राग अहीर भैरव · भैरवी · बिलावल',
      subtitle: 'प्रातःकाल के शांत रागों में श्री बालकृष्ण जागरण, केलिमाल समाज गायन एवं श्री राधा कृपा कटाक्ष।',
      trackIds: [
        'vrind-album-jago-bansiwale',
        'vrind-album-harigun-ga-lai',
        'vrind-album-haridas-sahaj-jori-samaj',
        'vrind-album-radha-kripa-studio',
        'vrind-album-hariram-vyas-charanaravind-samaj',
      ],
    };
  }
  if (hour >= 10 && hour < 17) {
    return {
      id: 'madhyahna',
      greeting: 'मध्याह्न एवं ब्रज बाल-लीला बेला',
      label: 'मध्याह्न प्रहर',
      ragaNote: 'राग भोपाली · पहाड़ी · देश · खमाज',
      subtitle: 'नन्दगाँव की वात्सल्य लीला, यमुना तट की वंशी एवं ब्रज-मेवाड़ लोक भक्ति के जीवंत स्वर।',
      trackIds: [
        'vrind-album-raskhan-surdas-braj-vatsalya',
        'vrind-album-maiya-mori-kamri',
        'vrind-album-bansi-jamuna-pe',
        'vrind-album-samdarshi',
        'vrind-album-meera-raskhan-baso-nainan',
      ],
    };
  }
  if (hour >= 17 && hour < 21) {
    return {
      id: 'sandhya',
      greeting: 'संध्या वंदना एवं रसिक समाज गायन',
      label: 'संध्या प्रहर',
      ragaNote: 'राग यमन · भैरवी · देश',
      subtitle: 'संध्या आरती व श्री बांके बिहारी वंदना के साथ मीरा-तुलसीदास संवाद और राधा कृपा कटाक्ष।',
      trackIds: [
        'vrind-album-meera-tulsidas-bhakti-dhara',
        'vrind-album-meera-surdas-banke-bihari-reverb',
        'vrind-album-radha-kripa-studio',
        'vrind-album-karni-kar-lai-studio',
        'vrind-album-gehe-radha',
      ],
    };
  }
  return {
    id: 'nishith',
    greeting: 'निशीथ ध्यान एवं शयन स्मरण बेला',
    label: 'निशीथ प्रहर',
    ragaNote: 'राग भैरवी · कान्हरा · देश',
    subtitle: 'रात्रि के एकांत में मीरा विरह, सावन वर्षा, स्वामी हरिदास केलिमाल और शांत मनन भजन।',
    trackIds: [
      'vrind-album-meera-shyam-diwani-lofi-clean',
      'vrind-album-meera-barsai-badariya-lofi-clean',
      'vrind-album-haridas-sahaj-jori-samaj',
      'vrind-album-van-mor',
      'vrind-album-meera-piya-bin-soono-folk-clean',
    ],
  };
}

const BHAV_CATEGORIES: ReadonlyArray<{ id: BhavCategory; label: string; shortLabel: string }> = [
  { id: 'all', label: `समस्त भजन (${PUBLISHED_ALBUM_TRACKS.length})`, shortLabel: 'समस्त' },
  { id: 'pratah', label: 'प्रातः व प्रभाती', shortLabel: 'प्रभाती' },
  { id: 'dhyan', label: 'ध्यान व विरह रस', shortLabel: 'ध्यान · विरह' },
  { id: 'lok', label: 'ब्रज लोक व उत्सव', shortLabel: 'लोक उत्सव' },
  { id: 'samaj', label: 'समाज गायन व स्तोत्र', shortLabel: 'समाज · स्तोत्र' },
  { id: 'ambient', label: 'शांत पठन वाद्य', shortLabel: 'पठन वाद्य' },
  { id: 'favorites', label: 'सहेजे भजन', shortLabel: 'सहेजे' },
];

const SANT_FILTERS: ReadonlyArray<{ id: SantFilterId; label: string; matchTags: string[] }> = [
  { id: 'all', label: 'सभी संत', matchTags: [] },
  { id: 'meera', label: 'संत मीरा बाई', matchTags: ['meera'] },
  { id: 'chandrasakhi', label: 'चन्द्रसखी जी', matchTags: ['chandrasakhi'] },
  { id: 'surdas', label: 'महाकवि सूरदास', matchTags: ['surdas'] },
  { id: 'raskhan', label: 'श्री रसखान', matchTags: ['raskhan'] },
  { id: 'tulsidas', label: 'गोस्वामी तुलसीदास', matchTags: ['tulsidas'] },
  { id: 'haridas', label: 'स्वामी हरिदास', matchTags: ['haridas', 'kelimal'] },
  { id: 'hit-harivansh', label: 'हित हरिवंश', matchTags: ['hit-harivansh', 'hit-chaurasi'] },
  { id: 'vyas', label: 'हरिराम व्यास', matchTags: ['hariram-vyas', 'vyas-vani'] },
  { id: 'stotra', label: 'पावन स्तोत्र व गीत', matchTags: ['sanskrit', 'sanskrit-mashup', 'shiv-tandav', 'radha-kripa', 'gehe-radha', 'bhagavad-gita', 'stuti', 'geet', 'bhishma', 'kunti', 'govinda-damodara', 'jagannath'] },
];

const RAGA_FILTERS: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'all', label: 'सभी राग' },
  { id: 'भैरव', label: 'भैरव' },
  { id: 'केदार', label: 'केदार' },
  { id: 'सारंग', label: 'सारंग' },
  { id: 'कान्हरा', label: 'कान्हरा' },
  { id: 'देश', label: 'देश' },
  { id: 'भोपाली', label: 'भोपाली' },
  { id: 'पहाड़ी', label: 'पहाड़ी' },
  { id: 'भैरवी', label: 'भैरवी' },
  { id: 'यमन', label: 'यमन' },
  { id: 'बिलावल', label: 'बिलावल' },
];

const INSTRUMENT_HINDI: Record<string, string> = {
  Tanpura: 'तानपूरा',
  Bansuri: 'बाँसुरी',
  'Pahadi Bansuri': 'पहाड़ी बाँसुरी',
  Sarangi: 'सारंगी',
  Harmonium: 'हारमोनियम',
  Tabla: 'तबला',
  Pakhawaj: 'पखावज',
  Dholak: 'ढोलक',
  Dhol: 'ढोल',
  Dholki: 'ढोलकी',
  Manjira: 'मँजीरा',
  Khartal: 'खड़ताल',
  Kamaicha: 'कमायचा',
  Ravanahatha: 'रावणहत्था',
  Tandoora: 'तंदूरा',
  Algoza: 'अलगोज़ा',
  Morchang: 'मोरचंग',
  Santoor: 'संतूर',
  Sitar: 'सितार',
  Ektara: 'इकतारा',
  Dotara: 'दोतारा',
  Damaru: 'डमरू',
  Nagara: 'नगाड़ा',
  Mridang: 'मृदंग',
  Jhanjh: 'झाँझ',
  Daph: 'ढप',
  Shehnai: 'शहनाई',
  Ghungroo: 'घुँघरू',
  'Mandir Ghanta': 'मंदिर घंटा',
  'Rudra Veena': 'रुद्र वीणा',
  Mardala: 'मर्दल',
  Gini: 'गिनी मँजीरा',
  'Rain Ambience': 'वर्षा नाद',
  'Monsoon Rain': 'सावन वर्षा',
  'Monsoon Drizzle': 'रिमझिम फुहार',
};

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}

function matchesBhavCategory(track: MusicTrack, cat: BhavCategory): boolean {
  if (cat === 'all') return true;
  const tags = new Set(track.tags.map((t) => t.toLowerCase()));
  if (cat === 'pratah') {
    return (
      track.mood === 'morning' ||
      tags.has('morning') ||
      tags.has('ahir-bhairav') ||
      tags.has('radha-kripa') ||
      tags.has('haridas')
    );
  }
  if (cat === 'dhyan') {
    return (
      track.mood === 'meditation' ||
      track.mood === 'peaceful' ||
      tags.has('lofi') ||
      tags.has('reverb') ||
      tags.has('viraha') ||
      tags.has('van-mor') ||
      tags.has('acoustic')
    );
  }
  if (cat === 'lok') {
    return (
      track.mood === 'kirtan' ||
      track.albumSlug === 'braj-lok-sangeet' ||
      tags.has('folk') ||
      tags.has('folk-mashup') ||
      tags.has('vatsalya')
    );
  }
  if (cat === 'samaj') {
    return (
      tags.has('samaj-gayan') ||
      tags.has('sanskrit') ||
      tags.has('sanskrit-mashup') ||
      track.albumSlug === 'sanskrit-mashups' ||
      track.albumSlug === 'vocal-perfection-studio'
    );
  }
  return true;
}

function estimateActiveLyricIndex(
  lines: string[] | undefined,
  currentTime: number,
  duration: number,
  isPlaying: boolean
): number {
  if (!lines || lines.length === 0 || duration <= 0 || (!isPlaying && currentTime <= 0.5)) {
    return -1;
  }
  // Gentle 6% intro cushion & 6% outro cushion matching devotional alaap/fade
  const effectiveStart = Math.min(12, duration * 0.06);
  const effectiveEnd = Math.max(effectiveStart + 1, duration * 0.94);
  if (currentTime < effectiveStart) return 0;
  const ratio = Math.min(0.999, Math.max(0, (currentTime - effectiveStart) / (effectiveEnd - effectiveStart)));

  const weights = lines.map((l) => Math.max(18, l.length));
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  let acc = 0;
  for (let i = 0; i < lines.length; i++) {
    acc += weights[i] / totalWeight;
    if (ratio <= acc) return i;
  }
  return lines.length - 1;
}

const LYRICS_FONT_KEY = 'vrind_music_lyrics_font_px';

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

  const [category, setCategory] = useState<BhavCategory>('all');
  const [santFilter, setSantFilter] = useState<SantFilterId>('all');
  const [ragaFilter, setRagaFilter] = useState<string>('all');
  const [inspectorTab, setInspectorTab] = useState<'lyrics' | 'queue'>('lyrics');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [sanctuarySheetOpen, setSanctuarySheetOpen] = useState(false);
  const [lyricsFontPx, setLyricsFontPx] = useState<number>(16);
  const [prahar, setPrahar] = useState<PraharProfile>(DEFAULT_PRAHAR);

  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubPreviewSec, setScrubPreviewSec] = useState<number | null>(null);
  const [liveTime, setLiveTime] = useState(0);
  const [liveDuration, setLiveDuration] = useState(0);

  const scrubRailRef = useRef<HTMLDivElement | null>(null);
  const sheetScrubRailRef = useRef<HTMLDivElement | null>(null);
  const scrubTargetRef = useRef<number | null>(null);
  const activeLineDesktopRef = useRef<HTMLParagraphElement | null>(null);
  const activeLineSheetRef = useRef<HTMLParagraphElement | null>(null);
  const userScrolledLyricsAtRef = useRef<number>(0);

  // Client-only hydration-safe Prahar + saved elder-friendly lyrics font size
  useEffect(() => {
    try {
      setPrahar(resolveCurrentPrahar(new Date().getHours()));
      const saved = Number(localStorage.getItem(LYRICS_FONT_KEY));
      if (Number.isFinite(saved) && saved >= 14 && saved <= 26) {
        setLyricsFontPx(saved);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const updateLyricsFont = (delta: number) => {
    setLyricsFontPx((prev) => {
      const next = Math.min(26, Math.max(14, prev + delta));
      try {
        localStorage.setItem(LYRICS_FONT_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  useEffect(() => {
    if (activeAlbum) {
      setSantFilter('all');
    }
  }, [activeAlbum]);

  useEffect(() => {
    if (activeAlbum) {
      seo.updateSEO({
        tab: 'smaran',
        ogType: 'website',
        title: `${activeAlbum.titleDevanagari} (${activeAlbum.trackIds.length} भजन) • ${activeAlbum.title} | वृन्दोपनिषद् संगीत`,
        description: `${activeAlbum.subtitle} — ${activeAlbum.description}`.slice(0, 160),
        canonicalUrl: `https://bhav.vrindopnishad.in/music/${encodeURIComponent(activeAlbum.slug)}`,
      });
    } else {
      seo.updateSEO({
        tab: 'smaran',
        ogType: 'website',
        title: `वृन्दोपनिषद् संगीत मंदिर (${PUBLISHED_ALBUMS.length} संग्रह · ${PUBLISHED_ALBUM_TRACKS.length} भजन) • Vrindopnishad Music Sanctuary`,
        description: `सुनें श्री वृन्दोपनिषद् के ${PUBLISHED_ALBUMS.length} पावन संगीत संग्रह और ${PUBLISHED_ALBUM_TRACKS.length} भजन — मीरा बाई, सूरदास, रसखान, चन्द्रसखी, स्वामी हरिदास समाज गायन एवं संस्कृत स्तोत्र।`,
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
  } = useSlidingIndicator<BhavCategory>(activeAlbum ? null : category, [Boolean(activeAlbum)]);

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
    } else {
      pool = PUBLISHED_ALBUM_TRACKS.filter((t) => matchesBhavCategory(t, category));
    }

    if (!activeAlbum && category !== 'ambient' && santFilter !== 'all') {
      const santSpec = SANT_FILTERS.find((s) => s.id === santFilter);
      if (santSpec && santSpec.matchTags.length > 0) {
        pool = pool.filter((t) => {
          const tTags = t.tags.map((x) => x.toLowerCase());
          return santSpec.matchTags.some((mt) => tTags.includes(mt));
        });
      }
    }

    if (!activeAlbum && ragaFilter !== 'all') {
      pool = pool.filter((t) => (t.raga || '').includes(ragaFilter));
    }

    if (!q) return pool;
    const searchBase =
      category === 'all' && santFilter === 'all' && ragaFilter === 'all' && !activeAlbum
        ? [...PUBLISHED_ALBUM_TRACKS, ...ambientTracks]
        : pool;
    return searchBase.filter((t) => {
      const hay = `${t.title} ${t.titleDevanagari} ${t.artist} ${t.raga || ''} ${t.taal || ''} ${t.album} ${t.deityTheme || ''} ${(t.lyricsDevanagari || []).join(' ')} ${t.tags.join(' ')}`.toLowerCase();
      return hay.includes(q);
    });
  }, [activeAlbum, category, santFilter, ragaFilter, searchQuery, ambientTracks, favSet]);

  const activeDisplayTrack: MusicTrack = useMemo(() => {
    if (musicSnap.currentTrack) return musicSnap.currentTrack;
    if (activeAlbum) {
      return (
        PUBLISHED_ALBUM_TRACKS.find((t) => t.id === activeAlbum.featuredTrackId) ||
        getTracksForAlbum(activeAlbum.id)[0] ||
        PUBLISHED_ALBUM_TRACKS[0]
      );
    }
    const praharFirst = PUBLISHED_ALBUM_TRACKS.find((t) => t.id === prahar.trackIds[0]);
    return praharFirst || PUBLISHED_ALBUM_TRACKS[0];
  }, [musicSnap.currentTrack, activeAlbum, prahar]);

  const activeDisplayAlbum = useMemo(
    () => activeAlbum || getPrimaryAlbumForTrack(activeDisplayTrack) || PUBLISHED_ALBUMS[0],
    [activeAlbum, activeDisplayTrack]
  );

  const isDisplayingPlayingTrack =
    musicSnap.currentTrack?.id === activeDisplayTrack.id && musicSnap.isPlaying;

  const effectiveTime =
    musicSnap.currentTrack?.id === activeDisplayTrack.id
      ? scrubPreviewSec !== null
        ? scrubPreviewSec
        : liveTime
      : 0;
  const effectiveDuration =
    (musicSnap.currentTrack?.id === activeDisplayTrack.id ? liveDuration : 0) ||
    activeDisplayTrack.durationSec ||
    0;
  const progressPct =
    effectiveDuration > 0
      ? Math.min(100, Math.max(0, (effectiveTime / effectiveDuration) * 100))
      : 0;

  const activeLyricIdx = useMemo(
    () =>
      estimateActiveLyricIndex(
        activeDisplayTrack.lyricsDevanagari,
        effectiveTime,
        effectiveDuration,
        isDisplayingPlayingTrack
      ),
    [activeDisplayTrack.lyricsDevanagari, effectiveTime, effectiveDuration, isDisplayingPlayingTrack]
  );

  // Gentle auto-scroll to active lyric line unless user manually scrolled recently or prefers reduced motion
  useEffect(() => {
    if (activeLyricIdx < 0 || !isDisplayingPlayingTrack) return;
    if (Date.now() - userScrolledLyricsAtRef.current < 5000) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const targetEl = sanctuarySheetOpen ? activeLineSheetRef.current : activeLineDesktopRef.current;
    targetEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [activeLyricIdx, isDisplayingPlayingTrack, sanctuarySheetOpen]);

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

  const handlePlayPrahar = async () => {
    unlockWebAudioOnGesture();
    if (busyKey) return;
    setBusyKey(`prahar:${prahar.id}`);
    try {
      const praharTracks = prahar.trackIds
        .map((id) => PUBLISHED_ALBUM_TRACKS.find((t) => t.id === id))
        .filter((t): t is MusicTrack => Boolean(t));
      if (praharTracks.length === 0) return;
      const isPlayingFirst =
        musicSnap.isPlaying && prahar.trackIds.includes(musicSnap.currentTrack?.id || '');
      if (isPlayingFirst) {
        musicEngine.pause();
        return;
      }
      await musicEngine.playTrack(praharTracks[0].id, {
        playlistId: praharTracks[0].albumId || null,
        queueIds: praharTracks.map((t) => t.id),
        userInitiated: true,
        listeningSession: true,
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

  const computeTimeFromX = (
    clientX: number,
    railEl: HTMLDivElement | null
  ): number | null => {
    if (!railEl || effectiveDuration <= 0) return null;
    const rect = railEl.getBoundingClientRect();
    if (rect.width <= 0) return null;
    return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)) * effectiveDuration;
  };

  const albumTotalMinutes = useMemo(() => {
    if (!activeAlbum) return 0;
    const sec = getTracksForAlbum(activeAlbum.id).reduce((acc, t) => acc + (t.durationSec || 0), 0);
    return Math.max(1, Math.round(sec / 60));
  }, [activeAlbum]);

  const localizedInstruments = useMemo(() => {
    return (activeDisplayTrack.instruments || [])
      .slice(0, 4)
      .map((inst) => INSTRUMENT_HINDI[inst] || inst);
  }, [activeDisplayTrack.instruments]);

  const PraharIcon =
    prahar.id === 'mangala' ? Sun : prahar.id === 'nishith' ? Moon : Sunset;

  const isPraharPlaying =
    musicSnap.isPlaying && prahar.trackIds.includes(musicSnap.currentTrack?.id || '');

  const showAlbumGrid =
    !activeAlbum && !searchQuery.trim() && category === 'all' && santFilter === 'all' && ragaFilter === 'all';

  return (
    <div
      data-testid="music-sanctuary-view"
      className="w-full max-w-[1440px] mx-auto px-2.5 sm:px-5 pt-2 sm:pt-4 pb-36 md:pb-28 overflow-x-clip"
    >
      <div className="lg:grid lg:grid-cols-[248px_minmax(0,1fr)] xl:grid-cols-[248px_minmax(0,1fr)_336px] lg:gap-5 items-start">
        {/* 1. LEFT STICKY DEVOTIONAL RAIL (Desktop >= lg — Zero Duplicate Listings) */}
        <aside
          aria-label="भक्ति संगीत सूची"
          style={{ cornerShape: 'squircle' } as React.CSSProperties}
          className="hidden lg:flex flex-col gap-3.5 sticky top-20 rounded-[24px] bg-white dark:bg-[#1E1914] border border-amber-900/10 dark:border-[#362C22] p-3.5"
        >
          <div className="flex items-center justify-between gap-2 px-1.5">
            <div>
              <p className="text-[11px] font-serif font-bold text-amber-800 dark:text-[#FACC15]">
                अष्टयाम भक्ति संगीत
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
              className="w-9 h-9 rounded-full bg-[#FAF8F4] dark:bg-[#28211A] border border-amber-900/10 dark:border-[#362C22] text-[#5C4B3B] dark:text-[#D6CCBE] flex items-center justify-center cursor-pointer active:scale-95"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-1">
            <p className="text-[10.5px] font-serif font-bold text-neutral-500 dark:text-[#A39887] px-2">
              भाव व प्रहर के अनुसार
            </p>
            <nav className="flex flex-col gap-0.5" aria-label="भाव एवं प्रहर श्रेणियाँ">
              {BHAV_CATEGORIES.map((item) => {
                const isSelected = !activeAlbum && category === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setCategory(item.id);
                      if (activeAlbum) onSelectAlbum(null);
                    }}
                    className={`w-full px-3 py-2 rounded-[12px] text-left font-serif text-[13.5px] flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-[#FEF08A] text-[#422006] font-bold vrind-on-gold'
                        : 'text-[#5C4B3B] dark:text-[#C7BBAE] hover:bg-[#FAF6EE] dark:hover:bg-[#28211A]'
                    }`}
                  >
                    <span className="truncate">{item.label}</span>
                    {item.id === 'favorites' && favSet.size > 0 && (
                      <span className="text-[11px] font-mono tabular-nums opacity-80">{favSet.size}</span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="pt-2.5 border-t border-amber-900/10 dark:border-[#362C22] space-y-1.5">
            <p className="text-[10.5px] font-serif font-bold text-neutral-500 dark:text-[#A39887] px-2">
              संगीतमय संग्रह ({PUBLISHED_ALBUMS.length})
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
                  <div className="w-9 h-9 rounded-[6px] overflow-hidden shrink-0 bg-[#1C140D]">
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
                    <p className="text-[10.5px] font-laila text-[#6B5B4B] dark:text-[#A39887] truncate">
                      {al.trackIds.length} भजन · {al.eraTag}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* 2. CENTER DEVOTIONAL WORKSPACE */}
        <section className="min-w-0 flex flex-col gap-4">
          {/* Top Search & Quick Actions */}
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            <div className="flex-1 min-w-0 flex items-center gap-2.5 rounded-full bg-white dark:bg-[#1E1914] border border-amber-900/12 dark:border-[#362C22] px-4 h-11">
              <Search className="w-4 h-4 text-amber-800 dark:text-[#FACC15] shrink-0" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="भजन, संत, राग या बोल खोजें"
                placeholder="मीरा, सूरदास, चन्द्रसखी, राग भैरवी, बांके बिहारी खोजें..."
                className="flex-1 min-w-0 bg-transparent text-sm font-laila text-[#1C140D] dark:text-[#F5EFE6] placeholder:text-[#8C7A68] dark:placeholder:text-[#9A8F80] focus:outline-none"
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
                  className="h-11 px-3.5 rounded-full bg-white dark:bg-[#1E1914] border border-amber-900/12 dark:border-[#362C22] text-xs font-serif font-bold text-[#1C140D] dark:text-[#F5EFE6] inline-flex items-center gap-1.5 cursor-pointer active:scale-95"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>सभी संग्रह</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setSanctuarySheetOpen(true)}
                className="h-11 px-4 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold text-xs font-serif font-bold inline-flex items-center gap-1.5 cursor-pointer active:scale-95"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>बोल व ध्यान</span>
              </button>
            </div>
          </div>

          {/* Mobile / Tablet Bhav & Prahar Sliding Pill Strip (< lg) */}
          {!activeAlbum && (
            <div
              ref={mobilePillRef}
              role="tablist"
              aria-label="भाव एवं प्रहर फ़िल्टर"
              className="lg:hidden relative flex items-center gap-1 p-1 w-full min-w-0 max-w-full rounded-full bg-white dark:bg-[#1E1914] border border-amber-900/12 dark:border-[#362C22] overflow-x-auto no-scrollbar"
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
              {BHAV_CATEGORIES.map((item) => {
                const isSel = category === item.id;
                return (
                  <button
                    key={item.id}
                    ref={setMobilePillRef(item.id)}
                    type="button"
                    role="tab"
                    aria-selected={isSel}
                    onClick={() => setCategory(item.id)}
                    className={`relative z-10 px-3.5 py-2 rounded-full text-xs font-serif whitespace-nowrap shrink-0 cursor-pointer ${
                      isSel
                        ? `${mobilePillStyle.ready ? '' : 'bg-[#FEF08A] '}text-[#422006] font-bold vrind-on-gold`
                        : 'text-[#5C4B3B] dark:text-[#C7BBAE]'
                    }`}
                  >
                    {item.shortLabel}
                  </button>
                );
              })}
            </div>
          )}

          {/* SERENE PRAHAR HERO (Home) OR COLLECTION HEADER (Album Detail) */}
          {!activeAlbum ? (
            <div
              style={{ cornerShape: 'squircle' } as React.CSSProperties}
              className="rounded-[26px] bg-white dark:bg-[#1E1914] border border-amber-900/10 dark:border-[#362C22] p-3.5 sm:p-4 grid grid-cols-1 md:grid-cols-[1.08fr_1fr] gap-4 items-center"
            >
              {/* Concentric R_outer=26 - p=14 (3.5) -> R_inner=12 */}
              <div className="relative w-full aspect-[16/9] rounded-[12px] overflow-hidden bg-[#1C140D]">
                <img
                  src="/assets/albums/hero-sangeet-banner.webp"
                  alt="श्री बालकृष्ण वेणु प्रभात — वृन्दोपनिषद् संगीत मंदिर"
                  className="absolute inset-0 w-full h-full object-cover"
                />
              </div>
              <div className="px-1 sm:px-2 space-y-2.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    suppressHydrationWarning
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold text-[11px] font-serif font-bold"
                  >
                    <PraharIcon className="w-3.5 h-3.5" />
                    <span>{prahar.label}</span>
                  </span>
                  <span
                    suppressHydrationWarning
                    className="text-[11px] font-serif text-amber-800 dark:text-[#FACC15]"
                  >
                    {prahar.ragaNote}
                  </span>
                </div>
                <h1
                  suppressHydrationWarning
                  className="font-rozha text-2xl sm:text-[29px] text-[#1C140D] dark:text-[#F5EFE6] leading-[1.22]"
                >
                  {prahar.greeting}
                </h1>
                <p
                  suppressHydrationWarning
                  className="font-laila text-[13.5px] text-[#5C4B3B] dark:text-[#C7BBAE] leading-relaxed"
                >
                  {prahar.subtitle}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busyKey === `prahar:${prahar.id}`}
                    aria-busy={busyKey === `prahar:${prahar.id}`}
                    onClick={() => void handlePlayPrahar()}
                    className="h-11 px-5 rounded-full bg-[#1C140D] text-[#FEF08A] dark:bg-[#FEF08A] dark:text-[#422006] dark:vrind-on-gold text-xs font-serif font-bold inline-flex items-center gap-2 cursor-pointer active:scale-95 disabled:opacity-65"
                  >
                    {busyKey === `prahar:${prahar.id}` ? (
                      <IOSSpinner size="xs" theme="current" />
                    ) : isPraharPlaying ? (
                      <Pause className="w-4 h-4 fill-current" />
                    ) : (
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    )}
                    <span>{isPraharPlaying ? 'श्रवण रोकें' : 'इस प्रहर के भजन सुनें'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCategory('samaj');
                      setSantFilter('stotra');
                    }}
                    className="h-11 px-4 rounded-full bg-[#FAF8F4] dark:bg-[#28211A] border border-amber-900/12 dark:border-[#362C22] text-xs font-serif font-semibold text-[#1C140D] dark:text-[#F5EFE6] inline-flex items-center gap-1.5 cursor-pointer active:scale-95"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-800 dark:text-[#FACC15]" />
                    <span>स्तुति व गीत</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCategory('ambient')}
                    className="h-11 px-4 rounded-full bg-[#FAF8F4] dark:bg-[#28211A] border border-amber-900/12 dark:border-[#362C22] text-xs font-serif font-semibold text-[#1C140D] dark:text-[#F5EFE6] inline-flex items-center gap-1.5 cursor-pointer active:scale-95"
                  >
                    <Music2 className="w-3.5 h-3.5 text-amber-800 dark:text-[#FACC15]" />
                    <span>शांत ध्यान वाद्य</span>
                  </button>
                </div>
                {musicSnap.currentTrack && (
                  <div className="mt-2 pt-2.5 border-t border-amber-900/10 dark:border-[#362C22] flex items-center justify-between gap-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-[10.5px] font-serif font-bold text-amber-800 dark:text-[#FACC15] truncate">
                        अभी बज रहा है · {musicSnap.currentTrack.raga ? `राग ${musicSnap.currentTrack.raga}` : 'भक्ति संगीत'}
                      </p>
                      <p className="text-xs font-serif font-bold text-[#1C140D] dark:text-[#F5EFE6] truncate">
                        {musicSnap.currentTrack.titleDevanagari}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void musicEngine.previousTrack()}
                        aria-label="पिछला भजन"
                        className="w-8 h-8 rounded-full bg-[#FAF8F4] dark:bg-[#28211A] border border-amber-900/12 dark:border-[#362C22] text-[#1C140D] dark:text-[#F5EFE6] flex items-center justify-center cursor-pointer active:scale-95"
                      >
                        <SkipBack className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handlePlayTrack(activeDisplayTrack, visibleTracks)}
                        aria-label={isDisplayingPlayingTrack ? 'रोकें' : 'बजाएँ'}
                        className="w-9 h-9 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold flex items-center justify-center cursor-pointer active:scale-95"
                      >
                        {isDisplayingPlayingTrack ? (
                          <Pause className="w-4 h-4 fill-current" />
                        ) : (
                          <Play className="w-4 h-4 fill-current ml-0.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void musicEngine.nextTrack()}
                        aria-label="अगला भजन"
                        className="w-8 h-8 rounded-full bg-[#FAF8F4] dark:bg-[#28211A] border border-amber-900/12 dark:border-[#362C22] text-[#1C140D] dark:text-[#F5EFE6] flex items-center justify-center cursor-pointer active:scale-95"
                      >
                        <SkipForward className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div
              style={{ cornerShape: 'squircle' } as React.CSSProperties}
              className="rounded-[26px] bg-white dark:bg-[#1E1914] border border-amber-900/10 dark:border-[#362C22] p-3.5 sm:p-5 grid grid-cols-1 sm:grid-cols-[200px_minmax(0,1fr)] gap-4 sm:gap-5 items-center"
            >
              <div className="relative w-full max-w-[220px] mx-auto sm:mx-0 aspect-square rounded-[12px] overflow-hidden bg-[#1C140D]">
                <img
                  src={activeAlbum.coverArtUrl}
                  alt={activeAlbum.titleDevanagari}
                  className="absolute inset-0 w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0 space-y-2.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold text-[11px] font-serif font-bold">
                    {activeAlbum.eraTag}
                  </span>
                  <span className="text-[11.5px] font-laila text-[#6B5B4B] dark:text-[#B8AE9F]">
                    {activeAlbum.trackIds.length} भजन · लगभग {albumTotalMinutes} मिनट · राग {activeAlbum.ragaSummary}
                  </span>
                </div>
                <h1 className="font-rozha text-2xl sm:text-[32px] text-[#1C140D] dark:text-[#F5EFE6] leading-tight">
                  {activeAlbum.titleDevanagari}
                </h1>
                <p className="text-xs sm:text-[13px] font-serif font-semibold text-amber-800 dark:text-[#FACC15]">
                  {activeAlbum.subtitle}
                </p>
                <p className="font-laila text-[13.5px] text-[#5C4B3B] dark:text-[#C7BBAE] leading-relaxed">
                  {activeAlbum.description}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busyKey === `album:${activeAlbum.id}`}
                    aria-busy={busyKey === `album:${activeAlbum.id}`}
                    onClick={() => void handlePlayAlbum(activeAlbum, false)}
                    className="h-11 px-5 rounded-full bg-[#1C140D] text-[#FEF08A] dark:bg-[#FEF08A] dark:text-[#422006] dark:vrind-on-gold text-xs font-serif font-bold inline-flex items-center gap-2 cursor-pointer active:scale-95 disabled:opacity-65"
                  >
                    {busyKey === `album:${activeAlbum.id}` ? (
                      <IOSSpinner size="xs" theme="current" />
                    ) : musicSnap.isPlaying && musicSnap.currentTrack?.albumId === activeAlbum.id ? (
                      <Pause className="w-4 h-4 fill-current" />
                    ) : (
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    )}
                    <span>संपूर्ण संग्रह सुनें</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyKey === `album:${activeAlbum.id}`}
                    onClick={() => void handlePlayAlbum(activeAlbum, true)}
                    className="h-11 px-4 rounded-full bg-[#FAF8F4] dark:bg-[#28211A] border border-amber-900/12 dark:border-[#362C22] text-xs font-serif font-semibold text-[#1C140D] dark:text-[#F5EFE6] inline-flex items-center gap-1.5 cursor-pointer active:scale-95"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span>क्रम मिलाएँ</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ONE-TAP SANT / RASIK CHIPS (Instant Devotional Discovery Without Typing) */}
          {!activeAlbum && category !== 'ambient' && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-1">
                <p className="text-[11.5px] font-serif font-bold text-[#6B5B4B] dark:text-[#B8AE9F]">
                  संतों की वाणी चुनें
                </p>
                {(santFilter !== 'all' || ragaFilter !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSantFilter('all');
                      setRagaFilter('all');
                    }}
                    className="text-[11px] font-serif font-bold text-amber-800 dark:text-[#FACC15] cursor-pointer"
                  >
                    फ़िल्टर हटाएँ
                  </button>
                )}
              </div>
              <div
                role="group"
                aria-label="संत व रसिक फ़िल्टर"
                className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
              >
                {SANT_FILTERS.map((sant) => {
                  const isActive = santFilter === sant.id;
                  return (
                    <button
                      key={sant.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setSantFilter(isActive && sant.id !== 'all' ? 'all' : sant.id)}
                      className={`h-9 px-3.5 rounded-full text-xs font-serif whitespace-nowrap shrink-0 cursor-pointer border transition-colors active:scale-95 ${
                        isActive
                          ? 'bg-[#1C140D] text-[#FEF08A] border-[#1C140D] dark:bg-[#FEF08A] dark:text-[#422006] dark:border-[#FEF08A] font-bold'
                          : 'bg-white dark:bg-[#1E1914] text-[#5C4B3B] dark:text-[#D6CCBE] border-amber-900/12 dark:border-[#362C22]'
                      }`}
                    >
                      {sant.label}
                    </button>
                  );
                })}
              </div>
              <div
                role="group"
                aria-label="राग के अनुसार फ़िल्टर"
                className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
              >
                {RAGA_FILTERS.map((rf) => {
                  const isActive = ragaFilter === rf.id;
                  return (
                    <button
                      key={rf.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setRagaFilter(isActive && rf.id !== 'all' ? 'all' : rf.id)}
                      className={`h-8 px-3 rounded-full text-[11.5px] font-serif whitespace-nowrap shrink-0 cursor-pointer border transition-colors active:scale-95 ${
                        isActive
                          ? 'bg-[#FEF08A] text-[#422006] border-amber-500/40 vrind-on-gold font-bold'
                          : 'bg-[#FAF8F4] dark:bg-[#251E18] text-[#6B5B4B] dark:text-[#C7BBAE] border-amber-900/10 dark:border-[#362C22]'
                      }`}
                    >
                      {rf.id === 'all' ? rf.label : `राग ${rf.label}`}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 6 CURATED DEVOTIONAL COLLECTIONS GRID (Concentric R_outer=20, p=10 -> R_inner=10) */}
          {showAlbumGrid && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h2 className="font-rozha text-lg sm:text-xl text-[#1C140D] dark:text-[#F5EFE6]">
                  पावन संगीत संग्रह
                </h2>
                <span className="text-xs font-serif text-[#6B5B4B] dark:text-[#A39887]">
                  {PUBLISHED_ALBUMS.length} संग्रह · {PUBLISHED_ALBUM_TRACKS.length} भजन
                </span>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-3.5">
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
                          aria-label={isAlbumPlaying ? `${album.titleDevanagari} रोकें` : `${album.titleDevanagari} सुनें`}
                          onClick={() => void handlePlayAlbum(album)}
                          className="absolute right-2 bottom-2 w-10 h-10 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold shadow-[0_6px_16px_rgba(0,0,0,0.3)] flex items-center justify-center cursor-pointer active:scale-95 disabled:opacity-70"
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
                          <span className="text-[10.5px] font-serif font-bold text-amber-800 dark:text-[#FACC15] truncate">
                            {album.eraTag}
                          </span>
                          <span className="text-[10.5px] font-serif text-[#6B5B4B] dark:text-[#A39887] shrink-0">
                            {album.trackIds.length} भजन
                          </span>
                        </div>
                        <p className="font-serif font-bold text-[14px] sm:text-[15px] text-[#1C140D] dark:text-[#F5EFE6] truncate">
                          {album.titleDevanagari}
                        </p>
                        <p className="text-[11px] font-laila text-[#6B5B4B] dark:text-[#B8AE9F] truncate">
                          राग: {album.ragaSummary}
                        </p>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* BREATHABLE DEVOTIONAL TRACKLIST */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <h2 className="font-rozha text-lg sm:text-xl text-[#1C140D] dark:text-[#F5EFE6]">
                {activeAlbum
                  ? `${activeAlbum.titleDevanagari} · भजन सूची`
                  : category === 'ambient'
                    ? 'शांत पठन एवं ध्यान वाद्य'
                    : category === 'favorites'
                      ? 'सहेजे गए पसंदीदा भजन'
                      : santFilter !== 'all'
                        ? `${SANT_FILTERS.find((s) => s.id === santFilter)?.label || ''} के भजन${ragaFilter !== 'all' ? ` · राग ${ragaFilter}` : ''}`
                        : ragaFilter !== 'all'
                          ? `राग ${ragaFilter} के भजन व स्तोत्र`
                          : BHAV_CATEGORIES.find((c) => c.id === category)?.label || 'भजन एवं पदावली सूची'}
              </h2>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-serif text-[#6B5B4B] dark:text-[#A39887]">
                  {visibleTracks.length} भजन
                </span>
                {visibleTracks.length > 0 && (
                  <>
                    <button
                      type="button"
                      disabled={busyKey === `play:${visibleTracks[0].id}`}
                      aria-busy={busyKey === `play:${visibleTracks[0].id}`}
                      onClick={() => void handlePlayTrack(visibleTracks[0], visibleTracks)}
                      className="h-8 px-3 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold text-[11.5px] font-serif font-bold inline-flex items-center gap-1 cursor-pointer active:scale-95 disabled:opacity-65"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>सभी बजाएँ</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const shuffled = [...visibleTracks].sort(() => Math.random() - 0.5);
                        if (shuffled[0]) void handlePlayTrack(shuffled[0], shuffled);
                      }}
                      className="h-8 px-3 rounded-full bg-white dark:bg-[#1E1914] border border-amber-900/12 dark:border-[#362C22] text-[11.5px] font-serif font-semibold text-[#1C140D] dark:text-[#F5EFE6] inline-flex items-center gap-1 cursor-pointer active:scale-95"
                    >
                      <Shuffle className="w-3 h-3 text-amber-800 dark:text-[#FACC15]" />
                      <span>शफ़ल</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {visibleTracks.length === 0 ? (
              <div className="rounded-[20px] bg-white dark:bg-[#1E1914] border border-amber-900/10 dark:border-[#362C22] p-8 text-center space-y-3">
                <p className="font-laila text-sm text-[#5C4B3B] dark:text-[#C7BBAE]">
                  इस चयन में अभी कोई भजन नहीं मिला। कृपया खोज या भाव श्रेणी बदलकर देखें।
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setCategory('all');
                    setSantFilter('all');
                    setRagaFilter('all');
                  }}
                  className="h-10 px-5 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold text-xs font-serif font-bold cursor-pointer active:scale-95"
                >
                  समस्त भजन दिखाएँ
                </button>
              </div>
            ) : (
              <div className="space-y-2">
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
                      style={{ cornerShape: 'squircle' } as React.CSSProperties}
                      className={`rounded-[18px] p-2.5 sm:p-3 border flex items-center gap-2.5 sm:gap-3 transition-colors ${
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
                        aria-label={isPlayingThis ? `${track.titleDevanagari} रोकें` : `${track.titleDevanagari} सुनें`}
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

                        {/* Concentric: outer 18 - p 10 = 8 */}
                        <div className="relative w-12 h-12 rounded-[8px] overflow-hidden shrink-0 bg-[#1C140D]">
                          <img
                            src={track.coverArtUrl}
                            alt={track.titleDevanagari}
                            className="w-full h-full object-cover"
                            decoding="async"
                          />
                          <span
                            className={`absolute inset-0 flex items-center justify-center ${
                              isPlayingThis || isBusy
                                ? 'bg-black/55 text-[#FEF08A]'
                                : 'bg-black/40 text-white'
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
                            <p className="font-serif font-bold text-[14px] sm:text-[15px] truncate leading-snug">
                              {track.titleDevanagari}
                            </p>
                            {track.editionBadge && (
                              <span
                                className={`hidden md:inline-block px-2 py-0.5 rounded-full text-[10px] font-serif font-semibold shrink-0 ${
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
                            className={`text-[11.5px] font-laila truncate ${
                              isCurrent ? 'text-[#78350F]' : 'text-[#6B5B4B] dark:text-[#B8AE9F]'
                            }`}
                          >
                            {track.artist}
                            {track.raga ? ` · राग ${track.raga}` : ''}
                            {track.taal ? ` · ${track.taal}` : ''}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        {primaryPadSlug && (
                          <button
                            type="button"
                            onClick={() => onOpenPad(primaryPadSlug)}
                            title="मूल पद व भावार्थ पढ़ें"
                            className={`hidden sm:inline-flex items-center gap-1 h-9 px-3 rounded-full text-[11.5px] font-serif font-bold cursor-pointer active:scale-95 ${
                              isCurrent
                                ? 'bg-[#422006] text-[#FEF08A]'
                                : 'bg-[#FAF6EE] dark:bg-[#28211A] text-[#5C4B3B] dark:text-[#E7DEC8] border border-amber-900/12 dark:border-[#362C22]'
                            }`}
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                            <span>पद पढ़ें</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyKey === `fav:${track.id}`}
                          aria-busy={busyKey === `fav:${track.id}`}
                          onClick={() => void handleToggleFav(track.id)}
                          aria-label={isFav ? `सहेजे से हटाएँ: ${track.titleDevanagari}` : `पसंदीदा में सहेजें: ${track.titleDevanagari}`}
                          aria-pressed={isFav}
                          className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer active:scale-95 ${
                            isFav
                              ? isCurrent
                                ? 'bg-[#422006] text-[#FDA4AF]'
                                : 'text-rose-600 bg-rose-50 dark:bg-rose-950/50 dark:text-rose-300'
                              : isCurrent
                                ? 'text-[#422006] hover:bg-black/10'
                                : 'text-[#7A6A58] dark:text-[#B8AE9F] hover:text-rose-500'
                          }`}
                        >
                          <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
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

        {/* 3. RIGHT STICKY LIVE SING-ALONG & DHYAN PANEL (Desktop >= xl) */}
        <aside
          aria-label="पावन बोल व ध्यान साथी"
          style={{ cornerShape: 'squircle' } as React.CSSProperties}
          className="hidden xl:flex flex-col gap-3 sticky top-20 rounded-[24px] bg-white dark:bg-[#1E1914] border border-amber-900/10 dark:border-[#362C22] p-3.5"
        >
          {/* Concentric: outer 24 - p 14 = 10 */}
          <div className="relative w-full aspect-square rounded-[10px] overflow-hidden bg-[#1C140D]">
            <img
              src={activeDisplayTrack.coverArtUrl}
              alt={activeDisplayTrack.titleDevanagari}
              className="absolute inset-0 w-full h-full object-cover"
            />
            <button
              type="button"
              onClick={() => setSanctuarySheetOpen(true)}
              title="पूर्ण ध्यान एवं बोल दृश्य खोलें"
              aria-label="पूर्ण ध्यान एवं बोल दृश्य खोलें"
              className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-black/55 text-[#FEF08A] flex items-center justify-center cursor-pointer active:scale-95"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-serif font-bold text-amber-800 dark:text-[#FACC15] truncate">
                {activeDisplayAlbum.titleDevanagari}
              </span>
              {activeDisplayTrack.raga && (
                <span className="px-2 py-0.5 rounded-full bg-[#FAF6EE] dark:bg-[#28211A] border border-amber-900/10 dark:border-[#362C22] text-[10px] font-serif text-[#5C4B3B] dark:text-[#D6CCBE] shrink-0">
                  राग {activeDisplayTrack.raga}
                </span>
              )}
            </div>
            <h3 className="font-serif font-bold text-base text-[#1C140D] dark:text-[#F5EFE6] leading-snug">
              {activeDisplayTrack.titleDevanagari}
            </h3>
            <p className="text-[12px] font-laila text-[#6B5B4B] dark:text-[#B8AE9F]">
              {activeDisplayTrack.artist}
              {activeDisplayTrack.taal ? ` · ${activeDisplayTrack.taal}` : ''}
            </p>
            {localizedInstruments.length > 0 && (
              <p className="text-[11px] font-laila text-[#5C4B3B] dark:text-[#B8AE9F]">
                वाद्य: {localizedInstruments.join(' · ')}
              </p>
            )}
          </div>

          {/* Inspector Mode Toggle: Lyrics vs Up-Next Queue */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-full bg-[#FAF8F4] dark:bg-[#14110E] border border-amber-900/10 dark:border-[#362C22]">
            <button
              type="button"
              onClick={() => setInspectorTab('lyrics')}
              className={`h-8 rounded-full text-xs font-serif font-bold transition-colors cursor-pointer ${
                inspectorTab === 'lyrics'
                  ? 'bg-[#FEF08A] text-[#422006] vrind-on-gold'
                  : 'text-[#6B5B4B] dark:text-[#B8AE9F]'
              }`}
            >
              बोल व भाव
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab('queue')}
              className={`h-8 rounded-full text-xs font-serif font-bold transition-colors cursor-pointer ${
                inspectorTab === 'queue'
                  ? 'bg-[#FEF08A] text-[#422006] vrind-on-gold'
                  : 'text-[#6B5B4B] dark:text-[#B8AE9F]'
              }`}
            >
              अगली सूची ({visibleTracks.length})
            </button>
          </div>

          {inspectorTab === 'queue' ? (
            <div className="rounded-[12px] bg-[#FAF8F4] dark:bg-[#14110E] border border-amber-900/10 dark:border-[#362C22] p-2.5 space-y-1.5 max-h-[290px] overflow-y-auto custom-scroll">
              {visibleTracks.map((qt, qIdx) => {
                const isQCurrent = musicSnap.currentTrack?.id === qt.id;
                return (
                  <button
                    key={qt.id}
                    type="button"
                    onClick={() => void handlePlayTrack(qt, visibleTracks)}
                    className={`w-full p-2 rounded-[10px] flex items-center gap-2 text-left cursor-pointer transition-colors ${
                      isQCurrent
                        ? 'bg-[#FEF08A] text-[#422006] vrind-on-gold font-bold'
                        : 'hover:bg-white dark:hover:bg-[#1E1914] text-[#1C140D] dark:text-[#F5EFE6]'
                    }`}
                  >
                    <span className="w-4 text-[10px] font-mono opacity-70 shrink-0">{qIdx + 1}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-serif truncate">{qt.titleDevanagari}</p>
                      <p className="text-[10px] font-laila opacity-75 truncate">
                        {qt.raga ? `राग ${qt.raga} · ` : ''}{fmtTime(qt.durationSec)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
          /* Synchronized Sing-Along Devanagari Lyrics with Font Size Control */
          <div
            onWheel={() => {
              userScrolledLyricsAtRef.current = Date.now();
            }}
            onTouchMove={() => {
              userScrolledLyricsAtRef.current = Date.now();
            }}
            className="rounded-[12px] bg-[#FAF8F4] dark:bg-[#14110E] border border-amber-900/10 dark:border-[#362C22] p-3 space-y-2"
          >
            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-amber-900/10 dark:border-[#2E251C]">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-serif font-bold text-amber-800 dark:text-[#FACC15]">
                <Sparkles className="w-3 h-3" />
                <span>पावन बोल · साथ गुनगुनाएँ</span>
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => updateLyricsFont(-1)}
                  aria-label="अक्षर छोटे करें"
                  className="w-6 h-6 rounded-full bg-white dark:bg-[#241D16] border border-amber-900/12 dark:border-[#3A3024] text-[10px] font-serif font-bold text-[#1C140D] dark:text-[#F5EFE6] flex items-center justify-center cursor-pointer active:scale-95"
                >
                  अ−
                </button>
                <button
                  type="button"
                  onClick={() => updateLyricsFont(1)}
                  aria-label="अक्षर बड़े करें"
                  className="w-6 h-6 rounded-full bg-white dark:bg-[#241D16] border border-amber-900/12 dark:border-[#3A3024] text-[10px] font-serif font-bold text-[#1C140D] dark:text-[#F5EFE6] flex items-center justify-center cursor-pointer active:scale-95"
                >
                  अ+
                </button>
              </div>
            </div>

            <div className="max-h-[250px] overflow-y-auto space-y-1.5 pr-1 custom-scroll">
              {activeDisplayTrack.lyricsDevanagari && activeDisplayTrack.lyricsDevanagari.length > 0 ? (
                activeDisplayTrack.lyricsDevanagari.map((line, i) => {
                  const isLineActive = activeLyricIdx === i;
                  return (
                    <p
                      key={i}
                      ref={isLineActive ? activeLineDesktopRef : undefined}
                      style={{ fontSize: `${lyricsFontPx}px` }}
                      className={`font-laila leading-[1.65] px-2 py-1 rounded-[8px] transition-colors ${
                        isLineActive
                          ? 'bg-[#FEF08A]/65 dark:bg-[#FACC15]/15 text-[#1C140D] dark:text-[#FFFBEB] font-semibold'
                          : activeLyricIdx >= 0
                            ? 'text-[#5C4B3B]/80 dark:text-[#C7BBAE]/75'
                            : 'text-[#1C140D] dark:text-[#F5EFE6]'
                      }`}
                    >
                      {line}
                    </p>
                  );
                })
              ) : (
                <p className="font-laila text-xs leading-relaxed text-[#6B5B4B] dark:text-[#B8AE9F]">
                  {activeDisplayTrack.deityTheme || 'शांत ध्यान एवं पठन वाद्य — बिना बोल के एकाग्र नाद।'}
                </p>
              )}
            </div>

            {activeDisplayTrack.containsAiVocals && (
              <p className="text-[10px] font-laila text-[#5C4B3B] dark:text-[#B8AE9F] pt-1 border-t border-amber-900/8 dark:border-[#2A221A]">
                प्रामाणिक संत वाणी पर आधारित ध्वनि-संयोजित प्रस्तुति
              </p>
            )}
          </div>
          )}

          <div className="flex flex-col gap-1.5">
            {activeDisplayTrack.linkedPadSlugs?.[0] && (
              <button
                type="button"
                onClick={() => onOpenPad(activeDisplayTrack.linkedPadSlugs![0])}
                className="w-full h-10 rounded-[10px] bg-[#FEF08A] text-[#422006] vrind-on-gold text-xs font-serif font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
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
                className="w-full h-9 rounded-[10px] bg-[#FAF8F4] dark:bg-[#28211A] border border-amber-900/12 dark:border-[#362C22] text-xs font-serif font-semibold text-[#1C140D] dark:text-[#F5EFE6] inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
              >
                <Disc3 className="w-3.5 h-3.5 text-amber-800 dark:text-[#FACC15]" />
                <span>सम्बन्धित ग्रंथ खोलें</span>
              </button>
            )}
          </div>
        </aside>
      </div>

      {/* FULL-SCREEN IMMERSIVE SING-ALONG & DHYAN SANCTUARY SHEET (Mobile & Desktop) */}
      {sanctuarySheetOpen && (
        <div
          className="fixed inset-0 z-[70] bg-black/60 flex items-end sm:items-center justify-center p-2.5 sm:p-4"
          onClick={() => setSanctuarySheetOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="पावन बोल एवं ध्यान श्रवण कक्ष"
            onClick={(e) => e.stopPropagation()}
            style={{ cornerShape: 'squircle' } as React.CSSProperties}
            className="w-full max-w-xl h-[86dvh] max-h-[86dvh] sm:h-[82dvh] sm:max-h-[82dvh] rounded-[26px] bg-[#FFFDF9] dark:bg-[#191410] border border-amber-900/12 dark:border-[#3A3024] p-4 sm:p-5 flex flex-col gap-3.5 shadow-[0_24px_60px_rgba(0,0,0,0.35)]"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <img
                  src={activeDisplayTrack.coverArtUrl}
                  alt={activeDisplayTrack.titleDevanagari}
                  className="w-12 h-12 rounded-[10px] object-cover shrink-0 bg-[#1C140D]"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-serif font-bold text-amber-800 dark:text-[#FACC15] truncate">
                    {activeDisplayAlbum.titleDevanagari}
                    {activeDisplayTrack.raga ? ` · राग ${activeDisplayTrack.raga}` : ''}
                  </p>
                  <h3 className="font-serif font-bold text-base sm:text-lg text-[#1C140D] dark:text-[#F5EFE6] truncate">
                    {activeDisplayTrack.titleDevanagari}
                  </h3>
                  <p className="text-xs font-laila text-[#6B5B4B] dark:text-[#B8AE9F] truncate">
                    {activeDisplayTrack.artist}
                    {activeDisplayTrack.taal ? ` · ${activeDisplayTrack.taal}` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSanctuarySheetOpen(false)}
                aria-label="ध्यान कक्ष बंद करें"
                className="w-9 h-9 rounded-full bg-[#FAF6EE] dark:bg-[#28211A] text-[#5C4B3B] dark:text-[#D6CCBE] flex items-center justify-center cursor-pointer active:scale-95 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Elder-Friendly Font Controls & Context Bar */}
            <div className="flex items-center justify-between gap-2 flex-wrap px-1">
              <span className="text-xs font-serif font-bold text-amber-900 dark:text-[#FACC15] inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>शुद्ध देवनागरी बोल (साथ गाएँ)</span>
              </span>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-serif text-[#6B5B4B] dark:text-[#B8AE9F]">अक्षर आकार:</span>
                <button
                  type="button"
                  onClick={() => updateLyricsFont(-2)}
                  aria-label="अक्षर छोटे करें"
                  className="h-8 px-2.5 rounded-full bg-[#FAF6EE] dark:bg-[#28211A] border border-amber-900/12 dark:border-[#3A3024] text-xs font-serif font-bold text-[#1C140D] dark:text-[#F5EFE6] cursor-pointer active:scale-95"
                >
                  अ−
                </button>
                <button
                  type="button"
                  onClick={() => updateLyricsFont(2)}
                  aria-label="अक्षर बड़े करें"
                  className="h-8 px-2.5 rounded-full bg-[#FAF6EE] dark:bg-[#28211A] border border-amber-900/12 dark:border-[#3A3024] text-xs font-serif font-bold text-[#1C140D] dark:text-[#F5EFE6] cursor-pointer active:scale-95"
                >
                  अ+
                </button>
              </div>
            </div>

            {/* Scrollable Synced Sing-Along Lyrics Body */}
            <div
              onWheel={() => {
                userScrolledLyricsAtRef.current = Date.now();
              }}
              onTouchMove={() => {
                userScrolledLyricsAtRef.current = Date.now();
              }}
              className="flex-1 overflow-y-auto rounded-[16px] bg-[#FAF7F0] dark:bg-[#120F0C] border border-amber-900/10 dark:border-[#2E251C] p-4 sm:p-5 space-y-2.5 text-center custom-scroll"
            >
              {(activeDisplayTrack.lyricsDevanagari && activeDisplayTrack.lyricsDevanagari.length > 0
                ? activeDisplayTrack.lyricsDevanagari
                : [activeDisplayTrack.deityTheme || 'शांत ध्यान एवं पठन वाद्य — बिना बोल के एकाग्र नाद।']
              ).map((ln, idx) => {
                const isLineActive = activeLyricIdx === idx;
                return (
                  <p
                    key={idx}
                    ref={isLineActive ? activeLineSheetRef : undefined}
                    style={{ fontSize: `${Math.max(16, lyricsFontPx + 2)}px` }}
                    className={`font-laila leading-[1.75] px-3 py-1.5 rounded-[10px] transition-colors ${
                      isLineActive
                        ? 'bg-[#FEF08A]/70 dark:bg-[#FACC15]/15 text-[#1C140D] dark:text-[#FFFBEB] font-semibold'
                        : activeLyricIdx >= 0
                          ? 'text-[#5C4B3B]/80 dark:text-[#C7BBAE]/75'
                          : 'text-[#1C140D] dark:text-[#F5EFE6]'
                    }`}
                  >
                    {ln}
                  </p>
                );
              })}

              {localizedInstruments.length > 0 && (
                <p className="pt-3 text-xs font-laila text-[#5C4B3B] dark:text-[#B8AE9F]">
                  प्रमुख वाद्य: {localizedInstruments.join(' · ')}
                </p>
              )}
              {activeDisplayTrack.containsAiVocals && (
                <p className="text-[11px] font-laila text-[#5C4B3B] dark:text-[#B8AE9F]">
                  प्रामाणिक संत वाणी पर आधारित ध्वनि-संयोजित प्रस्तुति
                </p>
              )}
            </div>

            {/* Integrated Scrubber & Full Transport (Solves Mobile Seeking & Controls) */}
            <div className="space-y-2.5 pt-1">
              <div className="flex items-center gap-2.5">
                <span className="text-[11px] font-mono tabular-nums text-[#6B5B4B] dark:text-[#B8AE9F] w-9 text-right shrink-0">
                  {fmtTime(effectiveTime)}
                </span>
                <div
                  ref={sheetScrubRailRef}
                  role="slider"
                  tabIndex={effectiveDuration > 0 ? 0 : -1}
                  aria-label="भजन समय स्थिति"
                  aria-valuemin={0}
                  aria-valuemax={Math.round(effectiveDuration)}
                  aria-valuenow={Math.round(effectiveTime)}
                  onPointerDown={(e) => {
                    if (effectiveDuration <= 0) return;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setIsScrubbing(true);
                    const t = computeTimeFromX(e.clientX, sheetScrubRailRef.current);
                    if (t !== null) {
                      scrubTargetRef.current = t;
                      setScrubPreviewSec(t);
                    }
                  }}
                  onPointerMove={(e) => {
                    if (!isScrubbing) return;
                    const t = computeTimeFromX(e.clientX, sheetScrubRailRef.current);
                    if (t !== null) {
                      scrubTargetRef.current = t;
                      setScrubPreviewSec(t);
                    }
                  }}
                  onPointerUp={(e) => {
                    if (!isScrubbing) return;
                    const t =
                      computeTimeFromX(e.clientX, sheetScrubRailRef.current) ??
                      scrubTargetRef.current;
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
                  className="relative flex-1 h-8 flex items-center gap-1 touch-none select-none cursor-pointer"
                >
                  <span
                    aria-hidden="true"
                    className="h-[6px] rounded-full bg-[#D97706] shrink-0"
                    style={{
                      width: `calc((100% - ${isScrubbing ? 14 : 12}px) * ${progressPct / 100})`,
                    }}
                  />
                  <span
                    aria-hidden="true"
                    className="w-[6px] h-[16px] rounded-full bg-[#1C140D] dark:bg-[#FEF08A] shrink-0"
                  />
                  <span
                    aria-hidden="true"
                    className="flex-1 h-[6px] rounded-full bg-[#EAE4D9] dark:bg-[#362C22] min-w-0"
                  />
                </div>
                <span className="text-[11px] font-mono tabular-nums text-[#6B5B4B] dark:text-[#B8AE9F] w-9 shrink-0">
                  {fmtTime(effectiveDuration)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void updateMusicPreferences({
                      loopMode: prefs.loopMode === 'track' ? 'playlist' : 'track',
                    })
                  }
                  aria-label={prefs.loopMode === 'track' ? 'एकल दोहराव सक्रिय' : 'एकल दोहराव चालू करें'}
                  className={`w-10 h-10 rounded-full flex items-center justify-center cursor-pointer active:scale-95 ${
                    prefs.loopMode === 'track'
                      ? 'bg-[#FEF08A] text-[#422006] vrind-on-gold'
                      : 'bg-[#FAF6EE] dark:bg-[#28211A] text-[#5C4B3B] dark:text-[#D6CCBE]'
                  }`}
                >
                  {prefs.loopMode === 'track' ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
                </button>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      unlockWebAudioOnGesture();
                      void musicEngine.previousTrack();
                    }}
                    aria-label="पिछला भजन"
                    className="w-10 h-10 rounded-full bg-[#FAF6EE] dark:bg-[#28211A] text-[#1C140D] dark:text-[#F5EFE6] flex items-center justify-center cursor-pointer active:scale-95"
                  >
                    <SkipBack className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={musicSnap.isBuffering || busyKey === `play:${activeDisplayTrack.id}`}
                    aria-busy={musicSnap.isBuffering || busyKey === `play:${activeDisplayTrack.id}`}
                    onClick={() => {
                      unlockWebAudioOnGesture();
                      if (musicSnap.currentTrack?.id === activeDisplayTrack.id) {
                        void musicEngine.togglePlayPause();
                      } else {
                        void handlePlayTrack(activeDisplayTrack);
                      }
                    }}
                    aria-label={isDisplayingPlayingTrack ? 'रोकें' : 'सुनें'}
                    className="w-12 h-12 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold flex items-center justify-center cursor-pointer active:scale-95 disabled:opacity-70"
                  >
                    {musicSnap.isBuffering || busyKey === `play:${activeDisplayTrack.id}` ? (
                      <IOSSpinner size="xs" theme="amber" />
                    ) : isDisplayingPlayingTrack ? (
                      <Pause className="w-5 h-5 fill-current" />
                    ) : (
                      <Play className="w-5 h-5 fill-current ml-0.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      unlockWebAudioOnGesture();
                      void musicEngine.nextTrack();
                    }}
                    aria-label="अगला भजन"
                    className="w-10 h-10 rounded-full bg-[#FAF6EE] dark:bg-[#28211A] text-[#1C140D] dark:text-[#F5EFE6] flex items-center justify-center cursor-pointer active:scale-95"
                  >
                    <SkipForward className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    musicEngine.setSleepTimer(musicSnap.sleepTimer.active ? 'off' : 'minutes', 20)
                  }
                  aria-label="२० मिनट शयन टाइमर"
                  title={musicSnap.sleepTimer.active ? 'शयन टाइमर बंद करें' : '२० मिनट शयन टाइमर'}
                  className={`w-10 h-10 rounded-full flex items-center justify-center cursor-pointer active:scale-95 ${
                    musicSnap.sleepTimer.active
                      ? 'bg-[#FEF08A] text-[#422006] vrind-on-gold'
                      : 'bg-[#FAF6EE] dark:bg-[#28211A] text-[#5C4B3B] dark:text-[#D6CCBE]'
                  }`}
                >
                  <Moon className="w-4 h-4" />
                </button>
              </div>

              {activeDisplayTrack.linkedPadSlugs?.[0] && (
                <button
                  type="button"
                  onClick={() => {
                    setSanctuarySheetOpen(false);
                    onOpenPad(activeDisplayTrack.linkedPadSlugs![0]);
                  }}
                  className="w-full h-11 rounded-full bg-[#1C140D] text-[#FEF08A] dark:bg-[#FEF08A] dark:text-[#422006] dark:vrind-on-gold text-xs font-serif font-bold flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>सम्पूर्ण पद व भावार्थ पढ़ें</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* CALM FLOATING BOTTOM TRANSPORT BAR (With Mobile Live Progress Hairline) */}
      <div
        role="region"
        aria-label="भक्ति संगीत नियंत्रक"
        className="fixed bottom-[72px] md:bottom-4 left-2.5 right-2.5 sm:left-5 sm:right-5 max-w-[1160px] mx-auto z-[46]"
      >
        <div className="relative overflow-hidden rounded-full bg-white dark:bg-[#1E1914] border border-amber-900/12 dark:border-[#3A3024] shadow-[0_14px_38px_rgba(24,24,27,0.16)] p-1.5 sm:px-3 sm:py-2 flex items-center gap-2.5 sm:gap-3.5">
          {/* Mobile Hairline Progress Bar so mobile listeners always see live flow */}
          {progressPct > 0 && (
            <div
              aria-hidden="true"
              className="md:hidden absolute top-0 left-5 right-5 h-[2.5px] bg-amber-900/10 dark:bg-white/10 rounded-full overflow-hidden"
            >
              <div
                className="h-full bg-[#D97706] dark:bg-[#FACC15]"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          )}

          <button
            type="button"
            onClick={() => setSanctuarySheetOpen(true)}
            aria-label="पावन बोल व ध्यान कक्ष खोलें"
            className="flex items-center gap-2.5 min-w-0 flex-1 md:flex-none md:w-[245px] text-left cursor-pointer"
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
              <p className="text-[10.5px] font-laila text-[#6B5B4B] dark:text-[#B8AE9F] truncate">
                {activeDisplayTrack.raga ? `राग ${activeDisplayTrack.raga}` : activeDisplayAlbum.titleDevanagari} · बोल देखें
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
              aria-label="पिछला भजन"
              className="w-9 h-9 rounded-full flex items-center justify-center text-[#5C4B3B] dark:text-[#D6CCBE] hover:bg-[#FAF6EE] dark:hover:bg-[#28211A] cursor-pointer active:scale-95"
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
              aria-label={musicSnap.isPlaying ? 'रोकें' : 'सुनें'}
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
              aria-label="अगला भजन"
              className="w-9 h-9 rounded-full flex items-center justify-center text-[#5C4B3B] dark:text-[#D6CCBE] hover:bg-[#FAF6EE] dark:hover:bg-[#28211A] cursor-pointer active:scale-95"
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>

          {/* Expressive M3 Scrubber (Desktop & Tablet >= md) */}
          <div className="hidden md:flex flex-1 items-center gap-2.5 min-w-0">
            <span className="text-[11px] font-mono tabular-nums text-[#5C4B3B] dark:text-[#C7BBAE] w-9 text-right shrink-0">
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
                const t = computeTimeFromX(e.clientX, scrubRailRef.current);
                if (t !== null) {
                  scrubTargetRef.current = t;
                  setScrubPreviewSec(t);
                }
              }}
              onPointerMove={(e) => {
                if (!isScrubbing) return;
                const t = computeTimeFromX(e.clientX, scrubRailRef.current);
                if (t !== null) {
                  scrubTargetRef.current = t;
                  setScrubPreviewSec(t);
                }
              }}
              onPointerUp={(e) => {
                if (!isScrubbing) return;
                const t =
                  computeTimeFromX(e.clientX, scrubRailRef.current) ?? scrubTargetRef.current;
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
            <span className="text-[11px] font-mono tabular-nums text-[#5C4B3B] dark:text-[#C7BBAE] w-9 shrink-0">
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
              aria-label={prefs.loopMode === 'track' ? 'एकल लूप' : 'संग्रह लूप'}
              className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer active:scale-95 ${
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
              className="w-9 h-9 rounded-full flex items-center justify-center text-[#5C4B3B] dark:text-[#D6CCBE] hover:bg-[#FAF6EE] dark:hover:bg-[#28211A] cursor-pointer active:scale-95"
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
              className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer active:scale-95 ${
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
