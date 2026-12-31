import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  ChevronUp,
  Disc3,
  ExternalLink,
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
  SlidersHorizontal,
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
import { IndicScriptSwitcher } from '../common/IndicScriptSwitcher';
import { useIndicScript } from '../../hooks/useIndicScript';
import { transliterateToIndicScript, getIndicScriptStyle } from '../../utils/indicScript';
import { PUBLISHED_ALBUMS, PUBLISHED_ALBUM_TRACKS } from '../../data/publishedMusicAlbums';
import { getAlbumBySlugOrId, getPrimaryAlbumForTrack, getTracksForAlbum } from '../../audio/padMusicBridge';
import { loadVaaniYouTubeCatalog, type VaaniYouTubeCatalog } from './vaaniYouTubeCatalog';
import type { MusicTrack, PublishedMusicAlbum } from '../../types/music';

const LazyVaaniYouTubeHub = lazy(() =>
  import('./VaaniYouTubeHub').then((m) => ({ default: m.VaaniYouTubeHub }))
);

export interface MusicSanctuaryViewProps {
  initialAlbumSlug?: string;
  isNavVisible?: boolean;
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
  | 'youtube'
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
    'vrind-album-radha-kripa-kataksh',
    'vrind-album-karni-kar-lai',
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
        'vrind-album-radha-kripa-kataksh',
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
        'vrind-album-radha-kripa-kataksh',
        'vrind-album-karni-kar-lai',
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
  { id: 'youtube', label: 'YouTube · वीडियो व लाइव', shortLabel: 'YouTube' },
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

function formatLyricDanda(line: string): string {
  return line.replace(/ ([।॥])/g, '\u00A0$1');
}

export const MusicSanctuaryView: React.FC<MusicSanctuaryViewProps> = ({
  initialAlbumSlug,
  isNavVisible = true,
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
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<'lyrics' | 'queue'>('lyrics');
  const [sheetTab, setSheetTab] = useState<'lyrics' | 'queue'>('lyrics');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [sanctuarySheetOpen, setSanctuarySheetOpen] = useState(false);
  const [lyricsFontPx, setLyricsFontPx] = useState<number>(16);
  const { script: indicScript, tamilSuperscripts } = useIndicScript();
  const indicStyle = getIndicScriptStyle(indicScript);
  const [prahar, setPrahar] = useState<PraharProfile>(DEFAULT_PRAHAR);
  const [ytCatalog, setYtCatalog] = useState<VaaniYouTubeCatalog | null>(null);

  useEffect(() => {
    let alive = true;
    void loadVaaniYouTubeCatalog().then((data) => {
      if (alive && data) setYtCatalog(data);
    });
    return () => {
      alive = false;
    };
  }, []);

  const ytByTrackId = useMemo(() => {
    const map = new Map<string, { url: string; label: string; slot?: 'brahma_muhurta' | 'sandhya' }>();
    if (!ytCatalog) return map;
    for (const d of ytCatalog.aiVideoDrafts) {
      if (d.trackId && !map.has(d.trackId)) {
        map.set(d.trackId, { url: d.youtubeUrl, label: 'YouTube' });
      }
    }
    for (const p of ytCatalog.scheduledPremieres) {
      if (p.trackId) {
        map.set(p.trackId, {
          url: p.youtubeUrl,
          label: p.slot === 'brahma_muhurta' ? '4:00 AM' : '6:30 PM',
          slot: p.slot,
        });
      }
    }
    return map;
  }, [ytCatalog]);

  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubPreviewSec, setScrubPreviewSec] = useState<number | null>(null);
  const [liveTime, setLiveTime] = useState(0);
  const [liveDuration, setLiveDuration] = useState(0);
  const [activeLyricState, setActiveLyricState] = useState(-1);

  const scrubRailRef = useRef<HTMLDivElement | null>(null);
  const sheetScrubRailRef = useRef<HTMLDivElement | null>(null);
  const scrubTargetRef = useRef<number | null>(null);
  const miniProgressArcRef = useRef<SVGCircleElement | null>(null);
  const desktopLyricsScrollRef = useRef<HTMLDivElement | null>(null);
  const sheetLyricsScrollRef = useRef<HTMLDivElement | null>(null);
  const activeLineDesktopRef = useRef<HTMLParagraphElement | null>(null);
  const activeLineSheetRef = useRef<HTMLParagraphElement | null>(null);
  const userScrolledLyricsAtRef = useRef<number>(0);
  const isSheetOpenRef = useRef(false);
  isSheetOpenRef.current = sanctuarySheetOpen;
  const activeDisplayTrackRef = useRef<MusicTrack | null>(null);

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

  // Lock body scroll when full-screen mobile Now Playing sheet is open (zero scroll bleed-through)
  useEffect(() => {
    if (!sanctuarySheetOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [sanctuarySheetOpen]);

  // Zero-flicker playback clock:
  // - Updates mobile mini-player circular arc directly via DOM ref (0 React re-renders while scrolling!)
  // - Only triggers React clock updates when the expanded sheet is open OR on desktop (>= md) where scrubber is visible
  // - Updates activeLyricState ONLY when the lyric index actually changes (~every 15-25s)
  useEffect(() => {
    const syncClock = () => {
      const s = musicEngine.getSnapshot();
      const dur = s.duration || activeDisplayTrackRef.current?.durationSec || 0;
      const pct = dur > 0 ? Math.min(100, Math.max(0, (s.currentTime / dur) * 100)) : 0;
      if (miniProgressArcRef.current) {
        miniProgressArcRef.current.setAttribute('stroke-dashoffset', (119.38 * (1 - pct / 100)).toFixed(1));
      }
      const nextLyric = estimateActiveLyricIndex(
        activeDisplayTrackRef.current?.lyricsDevanagari,
        s.currentTime,
        dur,
        s.isPlaying
      );
      setActiveLyricState((prev) => (prev === nextLyric ? prev : nextLyric));

      const shouldTickReact =
        isSheetOpenRef.current ||
        (typeof window !== 'undefined' && window.innerWidth >= 768);
      if (shouldTickReact) {
        setLiveTime(s.currentTime);
        setLiveDuration(s.duration);
      }
    };
    syncClock();
    return musicEngine.subscribe(() => syncClock());
  }, []);

  // Re-sync clock immediately whenever the user opens the expanded sheet
  useEffect(() => {
    if (!sanctuarySheetOpen) return;
    const s = musicEngine.getSnapshot();
    setLiveTime(s.currentTime);
    setLiveDuration(s.duration);
  }, [sanctuarySheetOpen]);

  const catalog = musicEngine.getCatalog();
  const prefs = musicSnap.preferences;
  const favSet = useMemo(() => new Set(prefs.favoriteTrackIds), [prefs.favoriteTrackIds]);

  const {
    containerRef: mobilePillRef,
    setItemRef: setMobilePillRef,
    pillStyle: mobilePillStyle,
  } = useSlidingIndicator<BhavCategory>(activeAlbum ? null : category, [Boolean(activeAlbum)]);

  const {
    containerRef: inspectorTabRef,
    setItemRef: setInspectorTabRef,
    pillStyle: inspectorPillStyle,
  } = useSlidingIndicator<'lyrics' | 'queue'>(inspectorTab, [sanctuarySheetOpen]);

  const {
    containerRef: sheetTabRef,
    setItemRef: setSheetTabRef,
    pillStyle: sheetPillStyle,
  } = useSlidingIndicator<'lyrics' | 'queue'>(sanctuarySheetOpen ? sheetTab : null, [sanctuarySheetOpen]);

  const activeFilterCount = (santFilter !== 'all' ? 1 : 0) + (ragaFilter !== 'all' ? 1 : 0);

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
  activeDisplayTrackRef.current = activeDisplayTrack;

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

  const activeLyricIdx =
    scrubPreviewSec !== null
      ? estimateActiveLyricIndex(
          activeDisplayTrack.lyricsDevanagari,
          effectiveTime,
          effectiveDuration,
          isDisplayingPlayingTrack
        )
      : musicSnap.currentTrack?.id === activeDisplayTrack.id
        ? activeLyricState
        : -1;

  // Inner-container-only smooth lyric follow (NEVER hijacks window scroll position!)
  useEffect(() => {
    if (activeLyricIdx < 0 || !isDisplayingPlayingTrack) return;
    if (Date.now() - userScrolledLyricsAtRef.current < 5000) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const container = sanctuarySheetOpen ? sheetLyricsScrollRef.current : desktopLyricsScrollRef.current;
    const lineEl = sanctuarySheetOpen ? activeLineSheetRef.current : activeLineDesktopRef.current;
    if (!container || !lineEl) return;
    const targetTop = Math.max(0, lineEl.offsetTop - container.clientHeight / 2 + lineEl.clientHeight / 2);
    container.scrollTo({ top: targetTop, behavior: 'smooth' });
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
      className="w-full max-w-[1440px] mx-auto px-2.5 sm:px-5 pt-2 sm:pt-4 pb-36 md:pb-28"
    >
      <div className="lg:grid lg:grid-cols-[216px_minmax(0,1fr)] xl:grid-cols-[236px_minmax(0,1fr)_328px] lg:gap-4 xl:gap-5 items-start">
        {/* 1. LEFT STICKY DEVOTIONAL RAIL (Desktop >= lg — Independently Scrollable Above Bottom Bar) */}
        <aside
          aria-label="भक्ति संगीत सूची"
          className="hidden lg:flex flex-col sticky top-20 max-h-[calc(100dvh-14rem)] overflow-hidden rounded-[24px] bg-white dark:bg-[#1E1914] border border-amber-900/10 dark:border-[#362C22]"
        >
          <div className="shrink-0 flex items-center justify-between gap-2 px-4 pt-3.5 pb-2.5 border-b border-amber-900/8 dark:border-white/[0.06]">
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
              className="w-9 h-9 rounded-full bg-[#FAF8F4] dark:bg-[#28211A] border border-amber-900/10 dark:border-[#362C22] text-[#5C4B3B] dark:text-[#D6CCBE] flex items-center justify-center cursor-pointer active:scale-95 shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scroll px-3 pt-2.5 pb-3.5 space-y-3">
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
          </div>
        </aside>

        {/* 2. CENTER DEVOTIONAL WORKSPACE */}
        <section className="min-w-0 flex flex-col gap-4">
          {/* Top Search & Minimal Quick Actions */}
          <div className="flex items-center gap-2">
            <div className="flex-1 min-w-0 flex items-center gap-2.5 rounded-full bg-white dark:bg-[#1E1914] border border-amber-900/12 dark:border-[#362C22] px-3.5 sm:px-4 h-11">
              <Search className="w-4 h-4 text-amber-800 dark:text-[#FACC15] shrink-0" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="भजन, संत, राग या बोल खोजें"
                placeholder="भजन या राग खोजें..."
                className="flex-1 min-w-0 bg-transparent text-base sm:text-sm font-laila text-[#1C140D] dark:text-[#F5EFE6] placeholder:text-[#8C7A68] dark:placeholder:text-[#9A8F80] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="खोज साफ़ करें"
                  className="w-7 h-7 rounded-full flex items-center justify-center text-neutral-500 hover:text-neutral-800 dark:text-[#B8AE9F] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {activeAlbum ? (
                <button
                  type="button"
                  onClick={() => onSelectAlbum(null)}
                  className="h-11 px-3.5 rounded-full bg-white dark:bg-[#1E1914] border border-amber-900/12 dark:border-[#362C22] text-xs font-serif font-bold text-[#1C140D] dark:text-[#F5EFE6] inline-flex items-center gap-1.5 cursor-pointer active:scale-95"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">सभी संग्रह</span>
                </button>
              ) : (
                category !== 'ambient' && category !== 'youtube' && (
                  <button
                    type="button"
                    aria-expanded={filtersOpen}
                    onClick={() => setFiltersOpen((p) => !p)}
                    className={`h-11 px-3.5 rounded-full border text-xs font-serif font-bold inline-flex items-center gap-1.5 cursor-pointer active:scale-95 transition-colors ${
                      filtersOpen || activeFilterCount > 0
                        ? 'bg-[#1C140D] text-[#FEF08A] border-[#1C140D] dark:bg-[#FEF08A] dark:text-[#422006] dark:border-[#FEF08A]'
                        : 'bg-white dark:bg-[#1E1914] border-amber-900/12 dark:border-[#362C22] text-[#1C140D] dark:text-[#F5EFE6]'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">फ़िल्टर</span>
                    {activeFilterCount > 0 && (
                      <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#FEF08A] text-[#422006] dark:bg-[#1C140D] dark:text-[#FEF08A] text-[10px] font-mono font-bold flex items-center justify-center">
                        {activeFilterCount}
                      </span>
                    )}
                  </button>
                )
              )}
              <button
                type="button"
                onClick={() => {
                  setSheetTab('lyrics');
                  setSanctuarySheetOpen(true);
                }}
                aria-label="बोल व ध्यान कक्ष खोलें"
                className="h-11 px-3.5 sm:px-4 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold text-xs font-serif font-bold inline-flex items-center gap-1.5 cursor-pointer active:scale-95"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>बोल</span>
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

          {/* SERENE COMPACT PRAHAR HERO (Home), YOUTUBE HUB, OR COLLECTION HEADER (Album Detail) */}
          {!activeAlbum && category === 'youtube' ? (
            <Suspense
              fallback={
                <div className="rounded-[24px] squircle-card bg-white dark:bg-[#1E1914] border border-amber-900/10 dark:border-[#362C22] p-6 min-h-[360px] flex flex-col items-center justify-center gap-3">
                  <IOSSpinner size="md" theme="current" />
                  <p className="font-serif text-sm text-[#5C4B3B] dark:text-[#C7BBAE]">
                    YouTube Vaani एवं लाइव संग्रह लोड हो रहा है...
                  </p>
                </div>
              }
            >
              <LazyVaaniYouTubeHub
                onPlayLinkedTrack={(tr) => handlePlayTrack(tr, PUBLISHED_ALBUM_TRACKS)}
                onSelectAlbum={(slug) => onSelectAlbum(slug)}
              />
            </Suspense>
          ) : !activeAlbum ? (
            <div
              className="rounded-[24px] bg-white dark:bg-[#1E1914] border border-amber-900/10 dark:border-[#362C22] p-3 sm:p-4 grid grid-cols-1 md:grid-cols-[0.92fr_1.08fr] gap-3 sm:gap-4 items-center"
            >
              {/* Concentric R_outer=24 - p=12 -> R_inner=12 */}
              <div className="relative w-full aspect-[21/9] md:aspect-[16/9] rounded-[12px] overflow-hidden bg-[#1C140D]">
                <img
                  src="/assets/albums/hero-sangeet-banner.webp"
                  alt="श्री बालकृष्ण वेणु प्रभात — वृन्दोपनिषद् संगीत मंदिर"
                  className="absolute inset-0 w-full h-full object-cover"
                />
              </div>
              <div className="px-0.5 sm:px-1.5 space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    suppressHydrationWarning
                    className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold text-[11px] font-serif font-bold"
                  >
                    <PraharIcon className="w-3 h-3" />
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
                  className="font-rozha text-[22px] sm:text-[28px] text-[#1C140D] dark:text-[#F5EFE6] leading-[1.2]"
                >
                  {prahar.greeting}
                </h1>
                <p
                  suppressHydrationWarning
                  className="hidden sm:block font-laila text-[13px] text-[#5C4B3B] dark:text-[#C7BBAE] leading-relaxed"
                >
                  {prahar.subtitle}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    disabled={busyKey === `prahar:${prahar.id}`}
                    aria-busy={busyKey === `prahar:${prahar.id}`}
                    onClick={() => void handlePlayPrahar()}
                    className="h-11 px-4 sm:px-5 rounded-full bg-[#1C140D] text-[#FEF08A] dark:bg-[#FEF08A] dark:text-[#422006] dark:vrind-on-gold text-xs font-serif font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer active:scale-95 disabled:opacity-65"
                  >
                    {busyKey === `prahar:${prahar.id}` ? (
                      <IOSSpinner size="xs" theme="current" />
                    ) : isPraharPlaying ? (
                      <Pause className="w-4 h-4 fill-current" />
                    ) : (
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    )}
                    <span>{isPraharPlaying ? 'रोकें' : 'प्रहर भजन सुनें'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCategory('ambient')}
                    className="h-11 px-4 rounded-full bg-[#FAF8F4] dark:bg-[#28211A] border border-amber-900/12 dark:border-[#362C22] text-xs font-serif font-semibold text-[#1C140D] dark:text-[#F5EFE6] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer active:scale-95"
                  >
                    <Music2 className="w-3.5 h-3.5 text-amber-800 dark:text-[#FACC15]" />
                    <span>ध्यान वाद्य</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div
              className="rounded-[24px] bg-white dark:bg-[#1E1914] border border-amber-900/10 dark:border-[#362C22] p-3.5 sm:p-5 grid grid-cols-1 sm:grid-cols-[200px_minmax(0,1fr)] gap-4 sm:gap-5 items-center"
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

          {/* ON-DEMAND SANT & RAGA FILTER TRAY (Smooth GPU Grid Expand — Relative to Sibling Content) */}
          {!activeAlbum && category !== 'ambient' && category !== 'youtube' && (
            <div
              aria-hidden={!(filtersOpen || activeFilterCount > 0)}
              className={`grid transition-[grid-template-rows,opacity,margin] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                filtersOpen || activeFilterCount > 0
                  ? 'grid-rows-[1fr] opacity-100 mt-0'
                  : 'grid-rows-[0fr] opacity-0 -mt-4 pointer-events-none'
              }`}
            >
              <div className="overflow-hidden">
                <div className="rounded-[20px] bg-white dark:bg-[#1E1914] border border-amber-900/10 dark:border-[#362C22] p-3 sm:p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between px-0.5">
                    <p className="text-[11.5px] font-serif font-bold text-[#6B5B4B] dark:text-[#B8AE9F]">
                      संत व राग चुनें
                    </p>
                    <div className="flex items-center gap-3">
                      {activeFilterCount > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setSantFilter('all');
                            setRagaFilter('all');
                          }}
                          className="text-[11px] font-serif font-bold text-amber-800 dark:text-[#FACC15] cursor-pointer"
                        >
                          साफ़ करें
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setFiltersOpen(false)}
                        className="text-[11px] font-serif font-semibold text-[#6B5B4B] dark:text-[#B8AE9F] cursor-pointer"
                      >
                        बंद करें
                      </button>
                    </div>
                  </div>
                  <div
                    role="group"
                    aria-label="संत व रसिक फ़िल्टर"
                    className="flex md:flex-wrap items-center gap-1.5 overflow-x-auto md:overflow-visible no-scrollbar pb-0.5 [mask-image:linear-gradient(to_right,black_calc(100%-24px),transparent)] md:[mask-image:none]"
                  >
                    {SANT_FILTERS.map((sant) => {
                      const isActive = santFilter === sant.id;
                      return (
                        <button
                          key={sant.id}
                          type="button"
                          aria-pressed={isActive}
                          tabIndex={filtersOpen || activeFilterCount > 0 ? 0 : -1}
                          onClick={() => setSantFilter(isActive && sant.id !== 'all' ? 'all' : sant.id)}
                          className={`h-9 px-3.5 rounded-full text-xs font-serif whitespace-nowrap shrink-0 cursor-pointer border transition-colors active:scale-95 ${
                            isActive
                              ? 'bg-[#1C140D] text-[#FEF08A] border-[#1C140D] dark:bg-[#FEF08A] dark:text-[#422006] dark:border-[#FEF08A] font-bold'
                              : 'bg-[#FAF8F4] dark:bg-[#251E18] text-[#5C4B3B] dark:text-[#D6CCBE] border-amber-900/10 dark:border-[#362C22]'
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
                    className="flex md:flex-wrap items-center gap-1.5 overflow-x-auto md:overflow-visible no-scrollbar pb-0.5 [mask-image:linear-gradient(to_right,black_calc(100%-24px),transparent)] md:[mask-image:none]"
                  >
                    {RAGA_FILTERS.map((rf) => {
                      const isActive = ragaFilter === rf.id;
                      return (
                        <button
                          key={rf.id}
                          type="button"
                          aria-pressed={isActive}
                          tabIndex={filtersOpen || activeFilterCount > 0 ? 0 : -1}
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
              </div>
            </div>
          )}

          {/* 6 CURATED DEVOTIONAL COLLECTIONS (Horizontal snap-peek on mobile -> 3-col grid on md+) */}
          {showAlbumGrid && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h2 className="font-rozha text-lg sm:text-xl text-[#1C140D] dark:text-[#F5EFE6]">
                  पावन संगीत संग्रह
                </h2>
                <span className="text-xs font-serif text-[#6B5B4B] dark:text-[#A39887]">
                  {PUBLISHED_ALBUMS.length} संग्रह
                </span>
              </div>
              <div className="flex md:grid md:grid-cols-2 xl:grid-cols-3 gap-2.5 sm:gap-3.5 overflow-x-auto md:overflow-visible snap-x snap-mandatory no-scrollbar pb-1 md:pb-0 -mx-2.5 px-2.5 md:mx-0 md:px-0">
                {PUBLISHED_ALBUMS.map((album) => {
                  const isAlbumActive = musicSnap.currentTrack?.albumId === album.id;
                  const isAlbumPlaying = isAlbumActive && musicSnap.isPlaying;
                  const isBusy = busyKey === `album:${album.id}`;
                  return (
                    <div
                      key={album.id}
                      className={`w-[156px] sm:w-[176px] md:w-auto shrink-0 snap-start rounded-[20px] p-2.5 border flex flex-col gap-2 transition-colors ${
                        isAlbumActive
                          ? 'bg-[#FEF3C7] dark:bg-[#2B2216] border-amber-500/50'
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
          {(!(!activeAlbum && category === 'youtube')) && (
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
                {!(category === 'all' && !activeAlbum && santFilter === 'all' && ragaFilter === 'all') && (
                  <span className="text-xs font-serif text-[#6B5B4B] dark:text-[#A39887]">
                    {visibleTracks.length} भजन
                  </span>
                )}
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
                      className={`rounded-[18px] p-2.5 sm:p-3 border flex items-center gap-2.5 sm:gap-3 ${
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
                        {ytByTrackId.get(track.id) && (
                          <a
                            href={ytByTrackId.get(track.id)!.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="YouTube पर वीडियो देखें"
                            aria-label={`YouTube पर देखें: ${track.titleDevanagari}`}
                            className={`hidden sm:inline-flex items-center gap-1 h-8 px-2.5 rounded-full text-[11px] font-mono font-bold ${
                              isCurrent
                                ? 'bg-[#422006]/12 text-[#422006]'
                                : 'bg-[#FAF6EE] dark:bg-[#28211A] text-amber-800 dark:text-[#FACC15] border border-amber-900/12 dark:border-[#362C22]'
                            }`}
                          >
                            <span>{ytByTrackId.get(track.id)!.label}</span>
                            <ExternalLink className="w-3 h-3 opacity-80" />
                          </a>
                        )}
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
          )}
        </section>

        {/* 3. RIGHT STICKY LIVE SING-ALONG & DHYAN PANEL (Desktop >= xl — Independently Scrollable Above Bottom Bar) */}
        <aside
          aria-label="पावन बोल व ध्यान साथी"
          className="hidden xl:flex flex-col sticky top-20 max-h-[calc(100dvh-14rem)] overflow-hidden rounded-[24px] bg-white dark:bg-[#1E1914] border border-amber-900/10 dark:border-[#362C22]"
        >
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scroll p-3.5 space-y-3">
          {/* Concentric: outer 24 - p 14 = 10 — compact aspect so lyrics & CTA sit comfortably inside viewport */}
          <div className="relative w-full aspect-[16/10] rounded-[12px] overflow-hidden bg-[#1C140D]">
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
            <h3 className="font-serif font-bold text-[15px] text-[#1C140D] dark:text-[#F5EFE6] leading-snug">
              {activeDisplayTrack.titleDevanagari}
            </h3>
            <p className="text-[11.5px] font-laila text-[#6B5B4B] dark:text-[#B8AE9F]">
              {activeDisplayTrack.artist}
              {activeDisplayTrack.taal ? ` · ${activeDisplayTrack.taal}` : ''}
            </p>
            {localizedInstruments.length > 0 && (
              <p className="text-[11px] font-laila text-[#5C4B3B] dark:text-[#B8AE9F]">
                वाद्य: {localizedInstruments.join(' · ')}
              </p>
            )}
          </div>

          {/* Inspector Mode Sliding Toggle: Lyrics vs Up-Next Queue */}
          <div
            ref={inspectorTabRef}
            role="tablist"
            aria-label="बोल व अगली सूची"
            className="relative grid grid-cols-2 gap-1 p-1 rounded-full bg-[#FAF8F4] dark:bg-[#14110E] border border-amber-900/10 dark:border-[#362C22]"
          >
            {inspectorPillStyle.ready && (
              <span
                aria-hidden="true"
                className="absolute top-1 bottom-1 left-0 rounded-full bg-[#FEF08A] pointer-events-none transition-[transform,width] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{
                  width: `${inspectorPillStyle.width}px`,
                  transform: `translate3d(${inspectorPillStyle.left}px, 0, 0)`,
                }}
              />
            )}
            <button
              ref={setInspectorTabRef('lyrics')}
              type="button"
              role="tab"
              aria-selected={inspectorTab === 'lyrics'}
              onClick={() => setInspectorTab('lyrics')}
              className={`relative z-10 h-8 rounded-full text-xs font-serif font-bold transition-colors cursor-pointer ${
                inspectorTab === 'lyrics'
                  ? 'text-[#422006] vrind-on-gold'
                  : 'text-[#6B5B4B] dark:text-[#B8AE9F]'
              }`}
            >
              बोल व भाव
            </button>
            <button
              ref={setInspectorTabRef('queue')}
              type="button"
              role="tab"
              aria-selected={inspectorTab === 'queue'}
              onClick={() => setInspectorTab('queue')}
              className={`relative z-10 h-8 rounded-full text-xs font-serif font-bold transition-colors cursor-pointer ${
                inspectorTab === 'queue'
                  ? 'text-[#422006] vrind-on-gold'
                  : 'text-[#6B5B4B] dark:text-[#B8AE9F]'
              }`}
            >
              अगली सूची ({visibleTracks.length})
            </button>
          </div>

          {inspectorTab === 'queue' ? (
            <div className="rounded-[12px] bg-[#FAF8F4] dark:bg-[#14110E] border border-amber-900/10 dark:border-[#362C22] p-2 space-y-1 max-h-[300px] overflow-y-auto overscroll-contain custom-scroll">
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
                <span>पावन बोल</span>
              </span>
              <div className="flex items-center gap-1">
                <IndicScriptSwitcher variant="compact" />
                <button
                  type="button"
                  onClick={() => updateLyricsFont(-1)}
                  aria-label="अक्षर छोटे करें"
                  className="h-7 px-2 rounded-full bg-white dark:bg-[#241D16] border border-amber-900/12 dark:border-[#3A3024] text-[10.5px] font-serif font-bold text-[#1C140D] dark:text-[#F5EFE6] flex items-center justify-center cursor-pointer active:scale-95"
                >
                  अ−
                </button>
                <button
                  type="button"
                  onClick={() => updateLyricsFont(1)}
                  aria-label="अक्षर बड़े करें"
                  className="h-7 px-2 rounded-full bg-white dark:bg-[#241D16] border border-amber-900/12 dark:border-[#3A3024] text-[10.5px] font-serif font-bold text-[#1C140D] dark:text-[#F5EFE6] flex items-center justify-center cursor-pointer active:scale-95"
                >
                  अ+
                </button>
              </div>
            </div>

            <div ref={desktopLyricsScrollRef} className="relative max-h-[260px] overflow-y-auto overscroll-contain space-y-1.5 pr-1 custom-scroll">
              {activeDisplayTrack.lyricsDevanagari && activeDisplayTrack.lyricsDevanagari.length > 0 ? (
                activeDisplayTrack.lyricsDevanagari.map((line, i) => {
                  const isLineActive = activeLyricIdx === i;
                  return (
                    <p
                      key={i}
                      ref={isLineActive ? activeLineDesktopRef : undefined}
                      style={{ fontSize: `${lyricsFontPx}px`, ...(indicStyle || {}) }}
                      className={`${indicScript === 'dev' ? 'font-laila' : ''} leading-[1.65] px-2.5 py-1.5 rounded-[10px] transition-colors ${
                        isLineActive
                          ? 'bg-[#FEF3C7] text-[#1C140D] dark:bg-[#33291E] dark:text-[#FEFCE8] font-semibold ring-1 ring-amber-400/50 dark:ring-[#FACC15]/40'
                          : activeLyricIdx >= 0
                            ? 'text-[#6B5B4B] dark:text-[#B8AE9F]'
                            : 'text-[#1C140D] dark:text-[#F5EFE6]'
                      }`}
                    >
                      {transliterateToIndicScript(formatLyricDanda(line), indicScript, { tamilSuperscripts })}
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
          </div>

          {(activeDisplayTrack.linkedPadSlugs?.[0] || activeDisplayTrack.linkedGranthaId) && (
            <div className="shrink-0 p-3 pt-2.5 border-t border-amber-900/8 dark:border-white/[0.06] flex flex-col gap-1.5 bg-white dark:bg-[#1E1914]">
              {activeDisplayTrack.linkedPadSlugs?.[0] && (
                <button
                  type="button"
                  onClick={() => onOpenPad(activeDisplayTrack.linkedPadSlugs![0])}
                  className="w-full h-9 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold text-xs font-serif font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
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
                  className="w-full h-8 rounded-full bg-[#FAF8F4] dark:bg-[#28211A] border border-amber-900/12 dark:border-[#362C22] text-xs font-serif font-semibold text-[#1C140D] dark:text-[#F5EFE6] inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
                >
                  <Disc3 className="w-3.5 h-3.5 text-amber-800 dark:text-[#FACC15]" />
                  <span>सम्बन्धित ग्रंथ खोलें</span>
                </button>
              )}
            </div>
          )}
        </aside>
      </div>

      {/* FULL-SCREEN NATIVE SING-ALONG & DHYAN SHEET (Zero Nested Box Clutter, Smooth GPU Entrance) */}
      {sanctuarySheetOpen && (
        <div
          className="fixed inset-0 z-[70] bg-black/65 flex items-end sm:items-center justify-center sm:p-4 vrind-sheet-backdrop"
          onClick={() => setSanctuarySheetOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="पावन बोल एवं ध्यान श्रवण कक्ष"
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg h-[92dvh] max-h-[92dvh] sm:h-[min(86dvh,760px)] sm:max-h-[min(86dvh,760px)] rounded-t-[28px] sm:rounded-[28px] bg-[#FFFDF9] dark:bg-[#16120E] border-t sm:border border-amber-900/10 dark:border-white/[0.08] px-5 pt-2.5 pb-[max(18px,env(safe-area-inset-bottom))] sm:p-6 flex flex-col gap-3.5 shadow-[0_24px_64px_rgba(0,0,0,0.42)] vrind-sheet-panel"
          >
            {/* Native Sheet Grab Handle */}
            <div className="flex justify-center sm:hidden shrink-0">
              <span aria-hidden="true" className="w-10 h-1 rounded-full bg-amber-900/20 dark:bg-white/20" />
            </div>

            {/* Clean Header */}
            <div className="flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <img
                  src={activeDisplayTrack.coverArtUrl}
                  alt={activeDisplayTrack.titleDevanagari}
                  className="w-12 h-12 rounded-[12px] object-cover shrink-0 bg-[#1C140D]"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-serif font-bold text-amber-800 dark:text-[#FACC15] truncate">
                    {activeDisplayAlbum.titleDevanagari}
                    {activeDisplayTrack.raga ? ` · राग ${activeDisplayTrack.raga}` : ''}
                  </p>
                  <h3 className="font-serif font-bold text-[15.5px] sm:text-lg text-[#1C140D] dark:text-[#F5EFE6] truncate leading-snug">
                    {activeDisplayTrack.titleDevanagari}
                  </h3>
                  <p className="text-[11.5px] font-laila text-[#6B5B4B] dark:text-[#B8AE9F] truncate">
                    {activeDisplayTrack.artist}
                    {activeDisplayTrack.taal ? ` · ${activeDisplayTrack.taal}` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSanctuarySheetOpen(false)}
                aria-label="ध्यान कक्ष बंद करें"
                className="w-10 h-10 rounded-full bg-[#F5EFE4] dark:bg-[#26201A] text-[#5C4B3B] dark:text-[#E5DCCF] flex items-center justify-center cursor-pointer active:scale-95 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Sliding Matte Mode Tabs: Lyrics | Queue */}
            <div
              ref={sheetTabRef}
              role="tablist"
              aria-label="बोल व अगली सूची"
              className="relative grid grid-cols-2 p-1 rounded-full bg-[#F5EFE4] dark:bg-[#241E18] shrink-0"
            >
              {sheetPillStyle.ready && (
                <span
                  aria-hidden="true"
                  className="absolute top-1 bottom-1 left-0 rounded-full bg-[#FEF08A] pointer-events-none transition-[transform,width] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{
                    width: `${sheetPillStyle.width}px`,
                    transform: `translate3d(${sheetPillStyle.left}px, 0, 0)`,
                  }}
                />
              )}
              <button
                ref={setSheetTabRef('lyrics')}
                type="button"
                role="tab"
                aria-selected={sheetTab === 'lyrics'}
                onClick={() => setSheetTab('lyrics')}
                className={`relative z-10 h-9 rounded-full text-xs font-serif font-bold cursor-pointer ${
                  sheetTab === 'lyrics' ? 'text-[#422006] vrind-on-gold' : 'text-[#5C4B3B] dark:text-[#D1C7B8]'
                }`}
              >
                पावन बोल
              </button>
              <button
                ref={setSheetTabRef('queue')}
                type="button"
                role="tab"
                aria-selected={sheetTab === 'queue'}
                onClick={() => setSheetTab('queue')}
                className={`relative z-10 h-9 rounded-full text-xs font-serif font-bold cursor-pointer ${
                  sheetTab === 'queue' ? 'text-[#422006] vrind-on-gold' : 'text-[#5C4B3B] dark:text-[#D1C7B8]'
                }`}
              >
                अगले भजन ({visibleTracks.length})
              </button>
            </div>

            {sheetTab === 'queue' ? (
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-1.5 pr-0.5 custom-scroll">
                {visibleTracks.map((qt, qIdx) => {
                  const isQCurrent = musicSnap.currentTrack?.id === qt.id;
                  return (
                    <button
                      key={qt.id}
                      type="button"
                      onClick={() => {
                        void handlePlayTrack(qt, visibleTracks);
                        setSheetTab('lyrics');
                      }}
                      className={`w-full p-2.5 rounded-[14px] flex items-center gap-3 text-left cursor-pointer ${
                        isQCurrent
                          ? 'bg-[#FEF08A] text-[#422006] vrind-on-gold font-bold'
                          : 'bg-[#FAF6EE] dark:bg-[#221C16] text-[#1C140D] dark:text-[#F5EFE6]'
                      }`}
                    >
                      <span className="w-5 text-[11px] font-mono opacity-70 shrink-0 text-center">{qIdx + 1}</span>
                      <img src={qt.coverArtUrl} alt="" className="w-10 h-10 rounded-[8px] object-cover shrink-0 bg-[#1C140D]" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[13.5px] font-serif truncate">{qt.titleDevanagari}</p>
                        <p className="text-[11px] font-laila opacity-75 truncate">
                          {qt.raga ? `राग ${qt.raga} · ` : ''}{fmtTime(qt.durationSec)}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              /* Open-Air Borderless Sing-Along Lyrics Stage (Zero Box-Inside-Box!) */
              <div
                ref={sheetLyricsScrollRef}
                onWheel={() => {
                  userScrolledLyricsAtRef.current = Date.now();
                }}
                onTouchMove={() => {
                  userScrolledLyricsAtRef.current = Date.now();
                }}
                className="relative flex-1 min-h-0 overflow-y-auto overscroll-contain px-1 py-4 space-y-3 text-center custom-scroll"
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
                      style={{ fontSize: `${Math.max(17, lyricsFontPx + 2)}px`, ...(indicStyle || {}) }}
                      className={`${indicScript === 'dev' ? 'font-laila' : ''} leading-[1.7] px-3.5 py-2 rounded-[14px] transition-colors ${
                        isLineActive
                          ? 'bg-[#FEF3C7] text-[#1C140D] dark:bg-[#33291E] dark:text-[#FEFCE8] font-semibold ring-1 ring-amber-400/50 dark:ring-[#FACC15]/40'
                          : activeLyricIdx >= 0
                            ? 'text-[#6B5B4B] dark:text-[#B5AA9B]'
                            : 'text-[#1C140D] dark:text-[#F5EFE6]'
                      }`}
                    >
                      {transliterateToIndicScript(formatLyricDanda(ln), indicScript, { tamilSuperscripts })}
                    </p>
                  );
                })}

                {localizedInstruments.length > 0 && (
                  <p className="pt-4 text-[11.5px] font-laila text-[#6B5B4B] dark:text-[#9E9384]">
                    वाद्य: {localizedInstruments.join(' · ')}
                  </p>
                )}
                {activeDisplayTrack.containsAiVocals && (
                  <p className="text-[10.5px] font-laila text-[#6B5B4B]/80 dark:text-[#9E9384]/80">
                    प्रामाणिक संत वाणी पर आधारित ध्वनि-संयोजित प्रस्तुति
                  </p>
                )}
              </div>
            )}

            {/* Calm Bottom Dock: Scrubber + Transport + Utility Row */}
            <div className="shrink-0 pt-2.5 border-t border-amber-900/10 dark:border-white/[0.08] space-y-2.5">
              {/* Scrubber */}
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

              {/* Primary Transport Controls */}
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
                      : 'text-[#5C4B3B] dark:text-[#D6CCBE] hover:bg-[#F5EFE4] dark:hover:bg-[#26201A]'
                  }`}
                >
                  {prefs.loopMode === 'track' ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
                </button>

                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => {
                      unlockWebAudioOnGesture();
                      void musicEngine.previousTrack();
                    }}
                    aria-label="पिछला भजन"
                    className="w-11 h-11 rounded-full bg-[#F5EFE4] dark:bg-[#26201A] text-[#1C140D] dark:text-[#F5EFE6] flex items-center justify-center cursor-pointer active:scale-95"
                  >
                    <SkipBack className="w-5 h-5" />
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
                    className="w-14 h-14 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold flex items-center justify-center cursor-pointer active:scale-95 disabled:opacity-70"
                  >
                    {musicSnap.isBuffering || busyKey === `play:${activeDisplayTrack.id}` ? (
                      <IOSSpinner size="xs" theme="amber" />
                    ) : isDisplayingPlayingTrack ? (
                      <Pause className="w-6 h-6 fill-current" />
                    ) : (
                      <Play className="w-6 h-6 fill-current ml-0.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      unlockWebAudioOnGesture();
                      void musicEngine.nextTrack();
                    }}
                    aria-label="अगला भजन"
                    className="w-11 h-11 rounded-full bg-[#F5EFE4] dark:bg-[#26201A] text-[#1C140D] dark:text-[#F5EFE6] flex items-center justify-center cursor-pointer active:scale-95"
                  >
                    <SkipForward className="w-5 h-5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => void musicEngine.setVoiceOnly(!prefs.voiceOnly)}
                  aria-label={prefs.voiceOnly ? 'ध्वनि चालू करें' : 'ध्वनि मौन करें'}
                  title={prefs.voiceOnly ? 'ध्वनि चालू करें' : 'ध्वनि मौन करें'}
                  className={`w-10 h-10 rounded-full flex items-center justify-center cursor-pointer active:scale-95 ${
                    prefs.voiceOnly
                      ? 'bg-[#FEF08A] text-[#422006] vrind-on-gold'
                      : 'text-[#5C4B3B] dark:text-[#D6CCBE] hover:bg-[#F5EFE4] dark:hover:bg-[#26201A]'
                  }`}
                >
                  {prefs.voiceOnly ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
              </div>

              {/* Compact Utility Row: Script, Font Size & Full Pad Link */}
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <div className="flex items-center gap-1.5">
                  <IndicScriptSwitcher variant="compact" />
                  <button
                    type="button"
                    onClick={() => updateLyricsFont(-2)}
                    aria-label="अक्षर छोटे करें"
                    className="h-8 px-2.5 rounded-full bg-[#F5EFE4] dark:bg-[#26201A] text-xs font-serif font-bold text-[#1C140D] dark:text-[#F5EFE6] cursor-pointer active:scale-95"
                  >
                    अ−
                  </button>
                  <button
                    type="button"
                    onClick={() => updateLyricsFont(2)}
                    aria-label="अक्षर बड़े करें"
                    className="h-8 px-2.5 rounded-full bg-[#F5EFE4] dark:bg-[#26201A] text-xs font-serif font-bold text-[#1C140D] dark:text-[#F5EFE6] cursor-pointer active:scale-95"
                  >
                    अ+
                  </button>
                </div>

                {activeDisplayTrack.linkedPadSlugs?.[0] && (
                  <button
                    type="button"
                    onClick={() => {
                      setSanctuarySheetOpen(false);
                      onOpenPad(activeDisplayTrack.linkedPadSlugs![0]);
                    }}
                    className="h-8 px-3.5 rounded-full bg-[#F5EFE4] dark:bg-[#26201A] text-[#422006] dark:text-[#FEF08A] text-xs font-serif font-bold inline-flex items-center gap-1.5 cursor-pointer active:scale-95"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>मूल पद</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* NATIVE BOTTOM-NAV-RELATIVE FLOATING MINI-PLAYER (Glides cleanly to bottom edge when nav auto-hides) */}
      <div
        role="region"
        aria-label="भक्ति संगीत नियंत्रक"
        className={`fixed ${
          isNavVisible ? 'bottom-[74px] md:bottom-5' : 'bottom-2.5 min-[380px]:bottom-3.5 md:bottom-5'
        } left-2.5 right-2.5 sm:left-5 sm:right-5 max-w-[1160px] mx-auto z-[46] transform-gpu transition-[bottom,transform,opacity] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)]`}
      >
        <div className="relative rounded-full bg-white dark:bg-[#1E1914] border border-amber-900/12 dark:border-[#3A3024] shadow-[0_14px_38px_rgba(24,24,27,0.16)] p-1.5 sm:px-3 sm:py-2 flex items-center gap-2.5 sm:gap-3.5">
          {/* Circular M3 Progress Track Framing Artwork (Zero Clipped Top Hairline, 0 React Re-Renders) */}
          <button
            type="button"
            onClick={() => {
              setSheetTab('lyrics');
              setSanctuarySheetOpen(true);
            }}
            aria-label="पावन बोल व ध्यान कक्ष खोलें"
            className="flex items-center gap-2.5 min-w-0 flex-1 md:flex-none md:w-[245px] text-left cursor-pointer"
          >
            <span className="w-[44px] h-[44px] rounded-full bg-[#FAF6EE] dark:bg-[#2A221A] flex items-center justify-center shrink-0 relative">
              <svg
                viewBox="0 0 44 44"
                className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
                aria-hidden="true"
              >
                <circle
                  cx="22"
                  cy="22"
                  r="19"
                  fill="none"
                  stroke="currentColor"
                  className="text-[#E8DFCD] dark:text-[#3E3328]"
                  strokeWidth="2.75"
                />
                <circle
                  ref={miniProgressArcRef}
                  cx="22"
                  cy="22"
                  r="19"
                  fill="none"
                  stroke="#D97706"
                  strokeWidth="2.75"
                  strokeLinecap="round"
                  strokeDasharray={119.38}
                  strokeDashoffset={119.38 * (1 - progressPct / 100)}
                />
              </svg>
              <img
                src={activeDisplayTrack.coverArtUrl}
                alt={activeDisplayTrack.titleDevanagari}
                className="w-[34px] h-[34px] rounded-full object-cover relative z-10 bg-[#1C140D]"
              />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-serif font-bold text-[13px] text-[#1C140D] dark:text-[#F5EFE6] truncate">
                {activeDisplayTrack.titleDevanagari}
              </p>
              <p className="text-[10.5px] font-laila text-[#6B5B4B] dark:text-[#B8AE9F] truncate flex items-center gap-1">
                <ChevronUp className="w-3 h-3 shrink-0 md:hidden text-amber-700 dark:text-[#FACC15]" />
                <span className="truncate">
                  {activeDisplayTrack.raga ? `राग ${activeDisplayTrack.raga}` : activeDisplayAlbum.titleDevanagari} · बोल व क्रम
                </span>
              </p>
            </div>
          </button>

          {/* Transport Controls (Minimal on mobile: Play + Next; Prev on sm+) */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                unlockWebAudioOnGesture();
                void musicEngine.previousTrack();
              }}
              aria-label="पिछला भजन"
              className="hidden sm:flex w-9 h-9 rounded-full items-center justify-center text-[#5C4B3B] dark:text-[#D6CCBE] hover:bg-[#FAF6EE] dark:hover:bg-[#28211A] cursor-pointer active:scale-95"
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
              className="w-11 h-11 sm:w-10 sm:h-10 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold flex items-center justify-center font-bold cursor-pointer active:scale-95 disabled:opacity-70"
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
          </div>
        </div>
      </div>
    </div>
  );
};
