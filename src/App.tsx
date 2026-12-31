import { useState, useEffect, useRef, useMemo, useCallback, lazy, Suspense } from 'react';
import { Radio, Sun, Heart, Check, Sparkles, ExternalLink, PanelRightClose, PanelRightOpen, Maximize2 } from 'lucide-react';
import { FloatingNavbar, NavTab } from './components/common/FloatingNavbar';
import { useSidebarState } from './hooks/useSidebarState';
import { useSlidingIndicator } from './hooks/useSlidingIndicator';
import { DynamicNotchNavbar } from './components/common/DynamicNotchNavbar';
import { TopAnnouncementMarquee } from './components/common/TopAnnouncementMarquee';
import { SacredFooter } from './components/common/SacredFooter';
import { DateStrip, DayItem } from './components/smaran/DateStrip';
import { CategoriesRow } from './components/smaran/CategoriesRow';
import { NityaSevaCard } from './components/smaran/NityaSevaCard';
import { ArtworkGraphicSlot } from './components/common/ArtworkGraphicSlot';
import type { PillarType } from './components/smaran/SadhanaPillarModal';
import { SadhanaRingProgress } from './components/smaran/SadhanaRingProgress';
import { AshtayamaTimelineDeck } from './components/smaran/AshtayamaTimelineDeck';
import { IOSTopProgressBar, navigationProgress } from './components/common/IOSActivityIndicator';
import { SACRED_FEED_POSTS } from './data/feed';
import { SacredPad, SadhanaState, DhyanaImpactState, DhyanaSessionRecord } from './types/devotional';
import { SacredDatabase, CanonicalSaint, CanonicalGrantha, mapPadToEpicChapter } from './services/sacredDatabase';
import { normalizeEpicChapterSlug } from './utils/epicSlugs';
import { resetScrollToTop } from './utils/scrollTop';
import { safeDecodeDeep } from './utils/saintSlug';
import type { MusicEngineSnapshot, ContentMusicContext } from './types/music';
import {
  expandBookmarkAliases,
  getBookmarksAsync,
  getBookmarksSync,
  getLastReadingProgressSync,
  setPendingPositionRestore,
  subscribeSanctuaryLibrary,
  type ReadingProgressEntry,
  type SacredBookmarkRecord,
} from './services/readingProgressService';
import {
  buildHitChaurasiQueue,
  getHitChaurasiPadNumber,
  loadStoredLastAudioPadId,
  resolvePadAudioSrc,
} from './utils/chaurasiAudio';
import { seo } from './services/seoService';
import { primeSacredAudioOnGesture } from './audio/audioGesturePrimer';

type AudioEngineMod = typeof import('./utils/sacredAudioEngine');
let cachedAudioEngineMod: AudioEngineMod | null = null;
let audioEngineModPromise: Promise<AudioEngineMod> | null = null;
function loadAudioEngine(): Promise<AudioEngineMod> {
  if (cachedAudioEngineMod) return Promise.resolve(cachedAudioEngineMod);
  if (!audioEngineModPromise) {
    audioEngineModPromise = import('./utils/sacredAudioEngine').then((m) => {
      cachedAudioEngineMod = m;
      return m;
    });
  }
  return audioEngineModPromise;
}
import { toFullAssetUrl, toThumbAssetUrl } from './utils/thumbUrl';
import { useScrollDirection } from './hooks/useScrollDirection';
import {
  computePanchangForDate,
  getNextUpcomingFestival,
  getWeekPanchangDays,
  computeLiveMandirSchedule,
  getIstParts,
  getInitialSsrNow,
  TempleId,
  LiveMandirSchedule,
} from './services/panchangService';

// Note: initial baseline resolved per-render via getInitialSsrNow() in App component

// Feature-level Code Splitting with Immediate Parallel Pre-warming
// This eliminates cold chunk import latency on first tab click (0ms cache hit)
const BRAJ_SANKALPA_GEMS = [
  {
    source: 'Sri Hit Harivansh Amrit Vachan',
    quote: '“श्री राधा नाम ही मेरो सर्वस्व, वृन्दावन ही मेरो धाम”',
  },
  {
    source: 'Swami Shri Haridas • Kelimal',
    quote: '“कुञ्ज बिहारी लाड़िली, नित्य बसो मम नैनन माहिं”',
  },
  {
    source: 'Rasik Ananya Vani • Vrindavan',
    quote: '“तन मन धन सब श्री चरणन पर वारूँ, एक रति न बिसारूँ”',
  },
  {
    source: 'Shri Chaitanya Shikshashtakam',
    quote: '“तृणादपि सुनीचेन, सदा कीर्तनीयः हरिरनाम निर्मलम्”',
  },
];

function getBrajAtmosphereLabel(istMins: number): string {
  if (istMins >= 240 && istMins < 540) return 'प्रातः शीतल यमुना पवन • मंगल वेला';
  if (istMins >= 540 && istMins < 960) return 'दिव्य निकुञ्ज छाँह • मध्याह्न दर्शन';
  if (istMins >= 960 && istMins < 1200) return 'गोधूलि संध्या वेला • यमुना दीपदान';
  return 'शरद शयन चंद्रिका • निभृत कुञ्ज रस';
}
const padavaliModulePromise = typeof window !== 'undefined' ? import('./components/reader/PadavaliReader') : null;
const mahagranthModulePromise = typeof window !== 'undefined' ? import('./components/reader/MahagranthReader') : null;

const LazyPadavaliReader = lazy(() =>
  (padavaliModulePromise || import('./components/reader/PadavaliReader')).then((m) => ({ default: m.PadavaliReader }))
);
const LazyMahagranthReader = lazy(() =>
  (mahagranthModulePromise || import('./components/reader/MahagranthReader')).then((m) => ({ default: m.MahagranthReader }))
);
const LazyMilestonesView = lazy(() =>
  import('./components/milestones/MilestonesView').then((m) => ({ default: m.MilestonesView }))
);
const LazyFloatingAudioPlayer = lazy(() =>
  import('./components/player/FloatingAudioPlayer').then((m) => ({ default: m.FloatingAudioPlayer }))
);
const LazySadhanaPillarModal = lazy(() =>
  import('./components/smaran/SadhanaPillarModal').then((m) => ({ default: m.SadhanaPillarModal }))
);
const LazySpotlightSearchModal = lazy(() =>
  import('./components/common/SpotlightSearchModal').then((m) => ({ default: m.SpotlightSearchModal }))
);
const LazySaintsDirectoryModal = lazy(() =>
  import('./components/common/SaintsDirectoryModal').then((m) => ({ default: m.SaintsDirectoryModal }))
);
const LazyDhyanaFocusModal = lazy(() =>
  import('./components/focus/DhyanaFocusModal').then((m) => ({ default: m.DhyanaFocusModal }))
);
const LazyBeginnerGuideModal = lazy(() =>
  import('./components/smaran/BeginnerGuideModal').then((m) => ({ default: m.BeginnerGuideModal }))
);
const LazySavedSanctuaryModal = lazy(() =>
  import('./components/common/SavedSanctuaryModal').then((m) => ({ default: m.SavedSanctuaryModal }))
);
const LazySanctuaryAuthModal = lazy(() =>
  import('./components/common/SanctuaryAuthModal').then((m) => ({ default: m.SanctuaryAuthModal }))
);
const LazyAdminMusicCmsView = lazy(() =>
  import('./components/admin/AdminMusicCmsView').then((m) => ({ default: m.AdminMusicCmsView }))
);
const LazyReadingMusicPrompt = lazy(() =>
  import('./components/player/ReadingMusicPrompt').then((m) => ({ default: m.ReadingMusicPrompt }))
);

let musicEngineModulePromise: Promise<typeof import('./audio/musicEngine')> | null = null;
function loadMusicEngine() {
  if (!musicEngineModulePromise) {
    musicEngineModulePromise = import('./audio/musicEngine');
  }
  return musicEngineModulePromise;
}

const LazyKathaSanctuary = lazy(() =>
  import('./components/sections/KathaSanctuary').then((m) => ({ default: m.KathaSanctuary }))
);
const LazyCharitraDarshan = lazy(() =>
  import('./components/sections/CharitraDarshan').then((m) => ({ default: m.CharitraDarshan }))
);
const LazyDhamTirthaSection = lazy(() =>
  import('./components/sections/DhamTirthaSection').then((m) => ({ default: m.DhamTirthaSection }))
);
const LazyNityaUpasanaReader = lazy(() =>
  import('./components/sections/NityaUpasanaReader').then((m) => ({ default: m.NityaUpasanaReader }))
);
const LazySacredSectionsBanner = lazy(() =>
  import('./components/smaran/SacredSectionsBanner').then((m) => ({ default: m.SacredSectionsBanner }))
);
const LazyFeedCard = lazy(() =>
  import('./components/feed/FeedCard').then((m) => ({ default: m.FeedCard }))
);
const LazyTopicalGuideView = lazy(() =>
  import('./components/sections/TopicalGuideView').then((m) => ({ default: m.TopicalGuideView }))
);
const LazyKnowledgeBaseHubView = lazy(() =>
  import('./components/sections/KnowledgeBaseHubView').then((m) => ({ default: m.KnowledgeBaseHubView }))
);
const LazyGlossaryView = lazy(() =>
  import('./components/sections/GlossaryView').then((m) => ({ default: m.GlossaryView }))
);
const LazyFestivalGuideView = lazy(() =>
  import('./components/sections/FestivalGuideView').then((m) => ({ default: m.FestivalGuideView }))
);
const LazyRagaDirectoryView = lazy(() =>
  import('./components/sections/RagaDirectoryView').then((m) => ({ default: m.RagaDirectoryView }))
);
const LazyThemeHubView = lazy(() =>
  import('./components/sections/ThemeHubView').then((m) => ({ default: m.ThemeHubView }))
);
const LazyPustakalayaView = lazy(() =>
  import('./components/sections/PustakalayaView').then((m) => ({ default: m.PustakalayaView }))
);
const LazyDedicatedPadReadingView = lazy(() =>
  import('./components/reader/DedicatedPadReadingView').then((m) => ({ default: m.DedicatedPadReadingView }))
);
const LazyMusicSanctuaryView = lazy(() =>
  import('./components/music/MusicSanctuaryView').then((m) => ({ default: m.MusicSanctuaryView }))
);
const LazyHomeMusicAlbumsShelf = lazy(() =>
  import('./components/music/HomeMusicAlbumsShelf').then((m) => ({ default: m.HomeMusicAlbumsShelf }))
);
const LazyBotFleetSection = lazy(() =>
  import('./components/common/BotAvatarRoster').then((m) => ({ default: m.BotFleetSection }))
);
const LazyKineticSanctuary = lazy(() =>
  import('./components/kinetic/KineticSanctuary').then((m) => ({ default: m.KineticSanctuary }))
);
const LazyLiquidBotSpeedDial = lazy(() =>
  import('./components/common/LiquidBotSpeedDial').then((m) => ({ default: m.LiquidBotSpeedDial }))
);
const LazyAgentHubModal = lazy(() =>
  import('./features/agents/AgentHubModal').then((m) => ({ default: m.AgentHubModal }))
);
const LazySectionBotCompanion = lazy(() =>
  import('./components/common/SectionBotCompanion').then((m) => ({ default: m.SectionBotCompanion }))
);
const LazyDarshanLightboxModal = lazy(() =>
  import('./components/common/DarshanLightboxModal').then((m) => ({ default: m.DarshanLightboxModal }))
);
const LazyAnalyticsConsentManager = lazy(() =>
  import('./components/common/AnalyticsConsentManager').then((m) => ({ default: m.AnalyticsConsentManager }))
);

const TOPICAL_GUIDE_SLUGS = new Set([
  'what-is-vrindopnishad', 'meaning', 'origin', 'philosophy', 'teachings',
  'importance', 'devotion', 'faq', 'nitya-vihar-vs-nikunj-vihar', 'glossary',
  'braj-dham-places-guide', 'comparison-with-upanishads', 'guide',
  'vrindavan-devotional-heritage', 'what-is-radha-snata', 'who-is-harirae-ji',
  'what-is-madhurya-and-sakhi-bhava', 'radhavallabh-vs-gaudiya-sampradaya',
  'vrindavan-parikrama-guide', 'history-of-radhavallabh-sampradaya',
  'major-rasik-saints-of-braj', 'about', 'editorial-policy', 'sources',
  'contact', 'shri-hit-harivansh-mahaprabhu', 'shri-harirae-ji', 'vrindavan',
  'barsana', 'hit-chaurasi', 'author', 'privacy', 'terms', 'references',
]);

function ReaderLoadingSkeleton({ variant = 'reader' }: { variant?: 'reader' | 'music' }) {
  if (variant === 'music') {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label="संगीत मंदिर लोड हो रहा है"
        className="w-full max-w-[1440px] mx-auto px-2.5 sm:px-5 pt-2 sm:pt-4 pb-28 select-none animate-pulse"
      >
        <div className="lg:grid lg:grid-cols-[216px_minmax(0,1fr)] xl:grid-cols-[236px_minmax(0,1fr)_328px] lg:gap-4 xl:gap-5 items-start">
          {/* Left Rail Skeleton */}
          <div className="hidden lg:flex flex-col gap-3 rounded-[24px] bg-white dark:bg-[#1E1914] border border-amber-900/10 dark:border-[#362C22] p-4">
            <div className="w-28 h-5 rounded-full bg-amber-900/10 dark:bg-white/[0.08]" />
            <div className="space-y-2 pt-2">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className={`h-8 rounded-[12px] ${i === 1 ? 'bg-[#FEF08A]/50 dark:bg-[#FEF08A]/20' : 'bg-amber-900/[0.06] dark:bg-white/[0.05]'}`} />
              ))}
            </div>
            <div className="pt-3 border-t border-amber-900/10 dark:border-white/[0.06] space-y-2.5">
              {[1, 2, 3].map((i) => (
                <div key={i} className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-[8px] bg-amber-900/10 dark:bg-white/[0.07] shrink-0" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-3 w-4/5 rounded-full bg-amber-900/10 dark:bg-white/[0.07]" />
                    <div className="h-2.5 w-1/2 rounded-full bg-amber-900/[0.06] dark:bg-white/[0.04]" />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Center Skeleton: Search + Hero + Albums + Tracks */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <div className="flex-1 h-11 rounded-full bg-white dark:bg-[#1E1914] border border-amber-900/10 dark:border-[#362C22]" />
              <div className="w-20 h-11 rounded-full bg-amber-900/[0.06] dark:bg-white/[0.06]" />
              <div className="w-16 h-11 rounded-full bg-[#FEF08A]/60 dark:bg-[#FEF08A]/20" />
            </div>

            <div className="rounded-[24px] bg-white dark:bg-[#1E1914] border border-amber-900/10 dark:border-[#362C22] p-3.5 sm:p-4 grid grid-cols-1 md:grid-cols-[0.92fr_1.08fr] gap-4 items-center">
              <div className="aspect-[21/9] md:aspect-[16/9] rounded-[12px] bg-amber-900/[0.08] dark:bg-white/[0.06]" />
              <div className="space-y-3">
                <div className="w-24 h-5 rounded-full bg-[#FEF08A]/50 dark:bg-[#FEF08A]/20" />
                <div className="w-3/4 h-7 rounded-[10px] bg-amber-900/10 dark:bg-white/[0.08]" />
                <div className="w-full h-3.5 rounded-full bg-amber-900/[0.06] dark:bg-white/[0.05]" />
                <div className="flex gap-2 pt-1">
                  <div className="w-32 h-11 rounded-full bg-amber-900/12 dark:bg-white/[0.1]" />
                  <div className="w-24 h-11 rounded-full bg-amber-900/[0.06] dark:bg-white/[0.05]" />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className={`${i === 3 ? 'hidden xl:flex' : 'flex'} flex-col gap-2.5 rounded-[20px] bg-white dark:bg-[#1E1914] border border-amber-900/10 dark:border-[#362C22] p-2.5`}>
                  <div className="aspect-square rounded-[10px] bg-amber-900/[0.08] dark:bg-white/[0.06]" />
                  <div className="w-3/4 h-3.5 rounded-full bg-amber-900/10 dark:bg-white/[0.07]" />
                  <div className="w-1/2 h-2.5 rounded-full bg-amber-900/[0.06] dark:bg-white/[0.04]" />
                </div>
              ))}
            </div>

            <div className="space-y-2">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-[68px] rounded-[18px] bg-white dark:bg-[#1E1914] border border-amber-900/10 dark:border-[#362C22] px-3 flex items-center gap-3">
                  <div className="w-12 h-12 rounded-[8px] bg-amber-900/[0.08] dark:bg-white/[0.06] shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="w-2/5 h-3.5 rounded-full bg-amber-900/10 dark:bg-white/[0.08]" />
                    <div className="w-1/4 h-2.5 rounded-full bg-amber-900/[0.06] dark:bg-white/[0.05]" />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Lyrics Panel Skeleton */}
          <div className="hidden xl:flex flex-col gap-3 rounded-[24px] bg-white dark:bg-[#1E1914] border border-amber-900/10 dark:border-[#362C22] p-3.5">
            <div className="aspect-[16/10] rounded-[12px] bg-amber-900/[0.08] dark:bg-white/[0.06]" />
            <div className="w-3/4 h-4 rounded-full bg-amber-900/10 dark:bg-white/[0.08]" />
            <div className="w-1/2 h-3 rounded-full bg-amber-900/[0.06] dark:bg-white/[0.05]" />
            <div className="h-9 rounded-full bg-amber-900/[0.06] dark:bg-white/[0.05]" />
            <div className="space-y-2.5 pt-2">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className={`h-4 rounded-full bg-amber-900/[0.06] dark:bg-white/[0.05] ${i % 2 === 0 ? 'w-5/6' : 'w-full'}`} />
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="पावन सामग्री लोड हो रही है"
      className="w-full max-w-4xl mx-auto py-4 sm:py-6 px-1 sm:px-2 select-none animate-pulse space-y-5"
    >
      {/* Breadcrumb & Control Pills Skeleton matching real readers */}
      <div className="flex items-center justify-between gap-3">
        <div className="w-44 h-9 rounded-full bg-amber-900/[0.07] dark:bg-white/[0.06]" />
        <div className="flex items-center gap-2">
          <div className="w-20 h-9 rounded-full bg-amber-900/[0.06] dark:bg-white/[0.05]" />
          <div className="w-16 h-9 rounded-full bg-[#FEF08A]/50 dark:bg-[#FEF08A]/20" />
        </div>
      </div>

      {/* Main Reader Sheet Skeleton */}
      <div className="w-full rounded-[24px] bg-[#FFFDF9] dark:bg-[#1E1914] border border-amber-900/10 dark:border-[#362C22] p-5 sm:p-8 space-y-6">
        <div className="space-y-2.5 pb-5 border-b border-amber-900/10 dark:border-white/[0.06]">
          <div className="w-28 h-4 rounded-full bg-[#FEF08A]/50 dark:bg-[#FEF08A]/20" />
          <div className="w-3/5 h-7 rounded-[10px] bg-amber-900/10 dark:bg-white/[0.08]" />
          <div className="w-2/5 h-3.5 rounded-full bg-amber-900/[0.06] dark:bg-white/[0.05]" />
        </div>

        {/* 3 Verse / Stanza Card Skeletons */}
        {[1, 2, 3].map((idx) => (
          <div key={idx} className="rounded-[18px] bg-[#FAF8F4] dark:bg-[#16120E] border border-amber-900/[0.06] dark:border-white/[0.05] p-5 space-y-3">
            <div className="w-4/5 mx-auto h-4 rounded-full bg-amber-900/10 dark:bg-white/[0.07]" />
            <div className="w-3/5 mx-auto h-4 rounded-full bg-amber-900/[0.08] dark:bg-white/[0.06]" />
            <div className="w-11/12 h-3 rounded-full bg-amber-900/[0.05] dark:bg-white/[0.04] mt-2" />
            <div className="w-3/4 h-3 rounded-full bg-amber-900/[0.05] dark:bg-white/[0.04]" />
          </div>
        ))}
      </div>
    </div>
  );
}
import {
  loadCachedSadhanaSync,
  loadCachedSadhana,
  persistSadhana,
  computeMantraCount,
  formatDevanagariNumerals,
  getFeedInteractionsSync,
  initMultiTabSync,
  loadDhyanaImpactSync,
  loadDhyanaImpact,
  recordDhyanaSession,
} from './services/cacheService';

export type FeedTabType = 'विशेष दर्शन' | 'उत्सव धारा' | 'सेवक मंडल' | 'उर धरे' | 'धाम वार्ता';

export interface AppComponents {
  PadavaliReader?: React.ComponentType<any>;
  MahagranthReader?: React.ComponentType<any>;
  MilestonesView?: React.ComponentType<any>;
  NityaUpasanaReader?: React.ComponentType<any>;
  KathaSanctuary?: React.ComponentType<any>;
  CharitraDarshan?: React.ComponentType<any>;
  DhamTirthaSection?: React.ComponentType<any>;
  TopicalGuideView?: React.ComponentType<any>;
  KnowledgeBaseHubView?: React.ComponentType<any>;
  GlossaryView?: React.ComponentType<any>;
  FestivalGuideView?: React.ComponentType<any>;
  RagaDirectoryView?: React.ComponentType<any>;
  ThemeHubView?: React.ComponentType<any>;
  PustakalayaView?: React.ComponentType<any>;
  DedicatedPadReadingView?: React.ComponentType<any>;
  SacredSectionsBanner?: React.ComponentType<any>;
  MusicSanctuaryView?: React.ComponentType<any>;
  HomeMusicAlbumsShelf?: React.ComponentType<any>;
}

export type SpecialViewState =
  | { type: 'knowledge-base' }
  | { type: 'pustakalaya' }
  | { type: 'glossary'; slug?: string }
  | { type: 'festivals'; slug?: string }
  | { type: 'ragas'; slug?: string }
  | { type: 'themes'; slug?: string }
  | { type: 'pad-page'; slug: string }
  | { type: 'music'; albumSlug?: string }
  | { type: 'admin-music' }
  | null;

export interface AppProps {
  initialTab?: NavTab;
  initialPadId?: string;
  initialAuthor?: string;
  initialGranthaId?: string;
  initialGuideSlug?: string;
  initialSpecialView?: SpecialViewState;
  initialEntityLanding?: 'saint' | 'grantha';
  initialRitualSlug?: string;
  initialPlaceSlug?: string;
  initialStorySlug?: string;
  initialSaintSlug?: string;
  initialRitualData?: any;
  initialPlaceData?: any;
  initialStoryData?: any;
  initialSaintData?: any;
  components?: AppComponents;
}

interface AppRouteState {
  tab: NavTab;
  grantha: string;
  author?: string;
  chapter?: string;
  verse?: string;
  pad?: string;
  guideSlug?: string;
  specialView?: SpecialViewState;
  entityLanding?: 'saint' | 'grantha';
  ritualSlug?: string;
  placeSlug?: string;
  storySlug?: string;
  bioSlug?: string;
}

function resolveCurrentRoute(): AppRouteState {
  if (typeof window === 'undefined') {
    return { tab: 'smaran', grantha: 'all' };
  }
  try {
    const params = new URLSearchParams(window.location.search);
    const qTab = params.get('tab') as NavTab | null;
    const qPad = params.get('pad');
    const qGrantha = params.get('grantha');
    const qChapter = params.get('chapter');
    const qVerse = params.get('verse');

    // Legacy and clean verse paths like /lyrics/:id, /hi/lyrics/:id, /content/:id, /verse/:id, /pada/:id, /pad/:id
    const pathMatch = window.location.pathname.match(
      /^(?:\/(?:hi|en))?\/(?:lyrics|content|verse|pada|pad)\/([^/?#]+)/i
    );
    const pathPad = pathMatch ? safeDecodeDeep(pathMatch[1]).trim() : null;
    const targetPad = qPad ? safeDecodeDeep(qPad).trim() : pathPad;

    // Clean paths: /sant/:id, /author/:id, /grantha/:id, /grantha/:id/:ch(/:shloka), /shloka/:id
    const rawPath = window.location.pathname.replace(/\/+$/, '');
    let pathGrantha: string | null = null;
    let pathChapter: string | null = null;
    let pathShloka: string | null = null;
    let pathAuthor: string | null = null;

    if (rawPath.startsWith('/shloka/')) {
      const shSlug = safeDecodeDeep(rawPath.slice(8).split('/')[0] || '').trim();
      const mappedShloka = shSlug ? mapPadToEpicChapter(shSlug) : null;
      if (mappedShloka) {
        pathGrantha = mappedShloka.grantha;
        pathChapter = mappedShloka.chapter;
        pathShloka = mappedShloka.verseId;
      }
    } else if (rawPath.startsWith('/sant/') || rawPath.startsWith('/author/')) {
      const sub = rawPath.replace(/^\/(?:sant|author)\//, '');
      const parts = sub.split('/').map((p) => safeDecodeDeep(p).trim()).filter(Boolean);
      if (parts.length === 3 && parts[1] === 'page' && /^\d+$/.test(parts[2])) {
        pathAuthor = parts[0];
      } else {
        pathAuthor = safeDecodeDeep(sub).trim();
      }
    } else if (rawPath.startsWith('/grantha/')) {
      const parts = rawPath.slice(9).split('/').map((p) => safeDecodeDeep(p).trim()).filter(Boolean);
      if (parts.length === 3 && parts[1] === 'page' && /^\d+$/.test(parts[2])) {
        pathGrantha = parts[0];
      } else if (parts.length >= 3) {
        pathGrantha = parts[0];
        pathChapter = normalizeEpicChapterSlug(parts[0], parts[1]);
        pathShloka = parts.slice(2).join('/');
      } else if (parts.length === 2) {
        pathGrantha = parts[0];
        pathChapter = normalizeEpicChapterSlug(parts[0], parts[1]);
      } else if (parts.length === 1) {
        pathGrantha = parts[0];
      }
    }

    const mappedEpic = targetPad ? mapPadToEpicChapter(targetPad) : null;

    let resolvedGrantha = qGrantha || pathGrantha || (mappedEpic ? mappedEpic.grantha : 'all');
    let resolvedChapter = qChapter
      ? normalizeEpicChapterSlug(resolvedGrantha, qChapter)
      : (pathChapter || (mappedEpic ? mappedEpic.chapter : undefined));
    let resolvedVerse = pathShloka || qVerse || (mappedEpic ? mappedEpic.verseId : undefined);
    const decodedQAuthor = safeDecodeDeep(params.get('author') || '').trim();
    const resolvedAuthor = decodedQAuthor || pathAuthor;

    // Pillar route detection
    let pillarTab: NavTab | null = null;
    if (rawPath === '/rasik-saints-of-vrindavan' || rawPath === '/rasik-vani-granthas-list') {
      pillarTab = 'padavali';
    } else if (rawPath === '/vrindavan-ashtayama-seva-darshan-timings') {
      pillarTab = 'smaran';
    } else if (rawPath === '/online-tulsi-mala-naam-jap') {
      pillarTab = 'milestones';
    }

    // If chapter query is present without grantha, detect grantha
    if ((!qGrantha || qGrantha === 'all') && resolvedChapter) {
      const decCh = decodeURIComponent(resolvedChapter).toLowerCase();
      if (/sundar|सुन्दर/i.test(decCh)) {
        resolvedGrantha = decCh.includes('sarga') ? 'valmiki-ramayana' : 'ramcharitmanas';
      } else if (decCh.includes('sarga')) {
        resolvedGrantha = 'valmiki-ramayana';
      } else if (decCh.includes('skandh')) {
        resolvedGrantha = 'shrimad-bhagavatam';
      } else if (decCh.includes('adhyay')) {
        resolvedGrantha = 'bhagavad-gita';
      }
    }

    const isEpic = (resolvedGrantha !== 'all' && SacredDatabase.isEpicGrantha(resolvedGrantha)) || !!resolvedChapter;

    const validTabs: NavTab[] = [
      'smaran',
      'granthas',
      'padavali',
      'feed',
      'milestones',
      'stories',
      'biographies',
      'places',
      'rituals',
    ];

    let determinedTab: NavTab = 'smaran';
    const cleanSlug = rawPath.replace(/^\/+/, '');
    let specialView: SpecialViewState = null;
    let guideSlug: string | undefined = undefined;

    if (rawPath === '/admin/music' || rawPath.startsWith('/admin/music/')) {
      specialView = { type: 'admin-music' };
    } else if (
      rawPath === '/music' ||
      rawPath.startsWith('/music/') ||
      rawPath === '/sangeet' ||
      rawPath.startsWith('/sangeet/') ||
      rawPath === '/albums' ||
      rawPath.startsWith('/albums/')
    ) {
      const mSlug = rawPath.replace(/^\/(?:music|sangeet|albums)\/?/, '').split('/').filter(Boolean)[0] || '';
      specialView = { type: 'music', albumSlug: mSlug ? decodeURIComponent(mSlug) : undefined };
    } else if (rawPath === '/knowledge-base' || rawPath === '/guides') {
      specialView = { type: 'knowledge-base' };
    } else if (rawPath === '/pustakalaya' || rawPath === '/books' || rawPath === '/library') {
      specialView = { type: 'pustakalaya' };
    } else if (rawPath === '/glossary' || rawPath.startsWith('/glossary/')) {
      const term = rawPath.replace(/^\/glossary\/?/, '').trim();
      specialView = { type: 'glossary', slug: term ? decodeURIComponent(term) : undefined };
    } else if (rawPath === '/festivals' || rawPath.startsWith('/festivals/') || rawPath === '/festival' || rawPath.startsWith('/festival/')) {
      const fSlug = rawPath.replace(/^\/(?:festivals|festival)\/?/, '').trim();
      specialView = { type: 'festivals', slug: fSlug ? decodeURIComponent(fSlug) : undefined };
    } else if (rawPath === '/ragas' || rawPath.startsWith('/raga/')) {
      const rSlug = rawPath.startsWith('/raga/')
        ? rawPath.slice(6).split('/').filter(Boolean)[0] || ''
        : '';
      specialView = { type: 'ragas', slug: rSlug ? decodeURIComponent(rSlug) : undefined };
    } else if (rawPath === '/themes' || rawPath.startsWith('/theme/')) {
      const tSlug = rawPath.startsWith('/theme/')
        ? rawPath.slice(7).split('/').filter(Boolean)[0] || ''
        : '';
      specialView = { type: 'themes', slug: tSlug ? decodeURIComponent(tSlug) : undefined };
    } else if (pathPad && !qTab && !mappedEpic) {
      specialView = { type: 'pad-page', slug: pathPad };
    } else if (TOPICAL_GUIDE_SLUGS.has(cleanSlug)) {
      guideSlug = cleanSlug;
    }

    let ritualSlug: string | undefined = params.get('ritual') || undefined;
    let placeSlug: string | undefined = params.get('place') || undefined;
    let storySlug: string | undefined = params.get('story') || undefined;
    let bioSlug: string | undefined = params.get('bio') || params.get('saint') || undefined;

    const normalizedQueryTab: NavTab | null =
      qTab === ('epics' as any)
        ? 'granthas'
        : qTab === ('darshan' as any)
          ? 'feed'
          : qTab === ('devotion' as any) || qTab === ('sadhana' as any)
            ? 'milestones'
            : qTab;

    if (pillarTab) {
      determinedTab = pillarTab;
    } else if (rawPath === '/padavali' || rawPath === '/pad') {
      determinedTab = 'padavali';
    } else if (rawPath === '/epics' || rawPath === '/granthas') {
      determinedTab = 'granthas';
    } else if (rawPath === '/feed' || rawPath === '/darshan') {
      determinedTab = 'feed';
    } else if (rawPath === '/milestones' || rawPath === '/sadhana' || rawPath === '/devotion') {
      determinedTab = 'milestones';
    } else if (rawPath === '/ragas' || rawPath.startsWith('/raga/') || rawPath === '/themes' || rawPath.startsWith('/theme/')) {
      determinedTab = 'padavali';
    } else if (rawPath === '/katha' || rawPath.startsWith('/stories') || rawPath.startsWith('/story/') || rawPath.startsWith('/katha/')) {
      determinedTab = 'stories';
      const sub = rawPath.replace(/^\/(?:stories|story|katha)\/?/, '').trim();
      if (sub) storySlug = decodeURIComponent(sub);
    } else if (rawPath === '/charitra' || rawPath.startsWith('/biographies') || rawPath.startsWith('/bio/') || rawPath.startsWith('/charitra/') || rawPath.startsWith('/saints-charitra')) {
      determinedTab = 'biographies';
      const sub = rawPath.replace(/^\/(?:biographies|bio|charitra)\/?/, '').trim();
      if (sub && !rawPath.startsWith('/saints-charitra')) bioSlug = decodeURIComponent(sub);
    } else if (rawPath === '/tirtha' || rawPath.startsWith('/places') || rawPath.startsWith('/place/') || rawPath.startsWith('/tirtha/') || rawPath.startsWith('/dham')) {
      determinedTab = 'places';
      const sub = rawPath.replace(/^\/(?:places|place|tirtha|dham)\/?/, '').trim();
      if (sub) placeSlug = decodeURIComponent(sub);
    } else if (rawPath === '/aarti' || rawPath.startsWith('/rituals') || rawPath.startsWith('/ritual/') || rawPath.startsWith('/aarti/') || rawPath.startsWith('/chalisa') || rawPath.startsWith('/stotra/')) {
      determinedTab = 'rituals';
      const sub = rawPath.replace(/^\/(?:rituals|ritual|aarti|chalisa|stotra)\/?/, '').trim();
      if (sub) ritualSlug = decodeURIComponent(sub);
    } else if (normalizedQueryTab && validTabs.includes(normalizedQueryTab)) {
      determinedTab = normalizedQueryTab;
    } else if (targetPad || resolvedAuthor || (resolvedGrantha !== 'all' && !SacredDatabase.isEpicGrantha(resolvedGrantha))) {
      determinedTab = 'padavali';
    } else if (isEpic) {
      determinedTab = 'granthas';
    } else if (
      (rawPath === '' || rawPath === '/') &&
      !specialView &&
      !guideSlug &&
      (window.location.hostname === 'path.vrindopnishad.in' || window.location.hostname.startsWith('path.'))
    ) {
      determinedTab = 'granthas';
    }

    const canonicalSaint = resolvedAuthor ? SacredDatabase.getSaintBySlugOrName(resolvedAuthor) : undefined;
    const entityLanding: 'saint' | 'grantha' | undefined = pathAuthor
      ? 'saint'
      : pathGrantha && !SacredDatabase.isEpicGrantha(pathGrantha) && !resolvedChapter
        ? 'grantha'
        : undefined;

    return {
      tab: determinedTab,
      grantha: resolvedGrantha,
      author: canonicalSaint ? canonicalSaint.name : (resolvedAuthor || undefined),
      chapter: resolvedChapter,
      verse: resolvedVerse,
      pad: targetPad || undefined,
      guideSlug,
      specialView,
      entityLanding,
      ritualSlug,
      placeSlug,
      storySlug,
      bioSlug,
    };
  } catch {
    return { tab: 'smaran', grantha: 'all' };
  }
}

export function App({
  initialTab,
  initialPadId,
  initialAuthor,
  initialGranthaId,
  initialGuideSlug,
  initialSpecialView,
  initialEntityLanding,
  initialRitualSlug,
  initialPlaceSlug,
  initialStorySlug,
  initialSaintSlug,
  initialRitualData,
  initialPlaceData,
  initialStoryData,
  initialSaintData,
  components,
}: AppProps & { initialEntityLanding?: 'saint' | 'grantha' } = {}) {
  const PadavaliReaderComp = components?.PadavaliReader || LazyPadavaliReader;
  const MahagranthReaderComp = components?.MahagranthReader || LazyMahagranthReader;
  const MilestonesViewComp = components?.MilestonesView || LazyMilestonesView;
  const NityaUpasanaReaderComp = components?.NityaUpasanaReader || LazyNityaUpasanaReader;
  const KathaSanctuaryComp = components?.KathaSanctuary || LazyKathaSanctuary;
  const CharitraDarshanComp = components?.CharitraDarshan || LazyCharitraDarshan;
  const DhamTirthaSectionComp = components?.DhamTirthaSection || LazyDhamTirthaSection;
  const TopicalGuideViewComp = components?.TopicalGuideView || LazyTopicalGuideView;
  const KnowledgeBaseHubViewComp = components?.KnowledgeBaseHubView || LazyKnowledgeBaseHubView;
  const GlossaryViewComp = components?.GlossaryView || LazyGlossaryView;
  const FestivalGuideViewComp = components?.FestivalGuideView || LazyFestivalGuideView;
  const RagaDirectoryViewComp = components?.RagaDirectoryView || LazyRagaDirectoryView;
  const ThemeHubViewComp = components?.ThemeHubView || LazyThemeHubView;
  const PustakalayaViewComp = components?.PustakalayaView || LazyPustakalayaView;
  const DedicatedPadReadingViewComp = components?.DedicatedPadReadingView || LazyDedicatedPadReadingView;
  const SacredSectionsBannerComp = components?.SacredSectionsBanner || LazySacredSectionsBanner;
  const MusicSanctuaryViewComp = components?.MusicSanctuaryView || LazyMusicSanctuaryView;
  const HomeMusicAlbumsShelfComp = components?.HomeMusicAlbumsShelf || LazyHomeMusicAlbumsShelf;
  const [initialRoute] = useState<AppRouteState>(() => resolveCurrentRoute());
  const [activeGuideSlug, setActiveGuideSlug] = useState<string | null>(
    () => initialGuideSlug || initialRoute.guideSlug || null
  );
  const [specialView, setSpecialView] = useState<SpecialViewState>(
    () => initialSpecialView !== undefined ? initialSpecialView : (initialRoute.specialView || null)
  );
  const [entityLanding, setEntityLanding] = useState<'saint' | 'grantha' | undefined>(
    () => initialEntityLanding ?? initialRoute.entityLanding
  );
  const [activeTab, setActiveTab] = useState<NavTab>(() => {
    if (
      initialTab &&
      [
        'smaran',
        'granthas',
        'padavali',
        'feed',
        'milestones',
        'stories',
        'biographies',
        'places',
        'rituals',
      ].includes(initialTab)
    ) {
      return initialTab;
    }
    if (initialPadId) {
      const p = SacredDatabase.getPadById(initialPadId);
      if (p && SacredDatabase.isEpicGrantha(p.collectionId)) {
        return 'granthas';
      }
      return 'padavali';
    }
    return initialRoute.tab;
  });
  const [liveNow, setLiveNow] = useState<Date>(() => getInitialSsrNow());
  const [manualSelectedDate, setManualSelectedDate] = useState<number | null>(null);
  const [isClientMounted, setIsClientMounted] = useState(false);
  const [selectedRitualSlug, setSelectedRitualSlug] = useState<string | undefined>(
    () => initialRitualSlug || initialRoute.ritualSlug
  );
  const [selectedPlaceSlug, setSelectedPlaceSlug] = useState<string | undefined>(
    () => initialPlaceSlug || initialRoute.placeSlug
  );
  const [selectedStorySlug, setSelectedStorySlug] = useState<string | undefined>(
    () => initialStorySlug || initialRoute.storySlug
  );
  const [selectedBioSlug, setSelectedBioSlug] = useState<string | undefined>(
    () => initialSaintSlug || initialRoute.bioSlug
  );
  // Keep initial SSR & client hydration identical (`null`), then populate synchronously in useEffect (prevents React #418)
  const [lastReadPad, setLastReadPad] = useState<{ slug: string; title: string } | null>(null);
  const [lastProgress, setLastProgress] = useState<ReadingProgressEntry | null>(null);

  // Automatic real-time OS dark/light theme synchronization
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = (dark: boolean) => {
      document.documentElement.classList.toggle('dark', dark);
      document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
    };
    applyTheme(mq.matches);
    const onChange = (e: MediaQueryListEvent) => applyTheme(e.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  useEffect(() => {
    const syncLastPad = () => {
      const lp = getLastReadingProgressSync();
      if (lp) {
        setLastProgress(lp);
        setLastReadPad({ slug: lp.slug, title: lp.title });
      } else {
        setLastProgress(null);
        setLastReadPad(null);
      }
    };
    syncLastPad();
    const unsubLib = subscribeSanctuaryLibrary(syncLastPad);
    window.addEventListener('vrind-last-pad-change', syncLastPad);
    window.addEventListener('storage', syncLastPad);
    return () => {
      unsubLib();
      window.removeEventListener('vrind-last-pad-change', syncLastPad);
      window.removeEventListener('storage', syncLastPad);
    };
  }, [activeTab, specialView]);

  // Pre-warm lazy reader JS chunks during browser idle time without mounting hidden DOM subtrees
  useEffect(() => {
    if (typeof window === 'undefined') return;
    setIsClientMounted(true);
    const preload = () => {
      import('./components/reader/PadavaliReader');
      import('./components/reader/MahagranthReader');
      import('./components/milestones/MilestonesView');
    };
    if ('requestIdleCallback' in window) {
      (window as any).requestIdleCallback(preload, { timeout: 800 });
    } else {
      setTimeout(preload, 300);
    }
  }, []);

  const [activeFeedTab, setActiveFeedTab] = useState<FeedTabType>('विशेष दर्शन');
  const isReadingChromeMode =
    activeTab === 'padavali' ||
    activeTab === 'granthas' ||
    activeTab === 'rituals' ||
    activeTab === 'stories' ||
    activeTab === 'biographies' ||
    activeTab === 'places' ||
    Boolean(activeGuideSlug) ||
    Boolean(specialView);
  const { showChrome } = useScrollDirection({ autoRevealOnIdle: !isReadingChromeMode });
  // Two-tier cache: synchronous initial pre-warm (0ms cold render) prevents null flash / layout shift
  const [continuousHandoff, setContinuousHandoff] = useState<{ pad: SacredPad; nonce: number } | null>(null);
  const skipNextTopScrollRef = useRef(false);
  const [sadhana, setSadhana] = useState<SadhanaState>(() => loadCachedSadhanaSync());
  const [feedVersion, setFeedVersion] = useState<number>(0);
  const [currentPad, setCurrentPad] = useState<SacredPad | null>(() => {
    const padIdToFind =
      initialPadId ||
      initialRoute.pad ||
      (typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('pad') || undefined
        : undefined);
    if (padIdToFind) {
      const found = SacredDatabase.getPadById(padIdToFind);
      if (found) return found;
    }
    return SacredDatabase.getAllPadas()[0] || null;
  });
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [showPlayer, setShowPlayer] = useState(false);
  const [isLowSpecMode, setIsLowSpecMode] = useState(false);
  const [counterTick, setCounterTick] = useState(false);
  const [beadInCurrentMala, setBeadInCurrentMala] = useState<number>(() => sadhana.beadInCurrentMala ?? 0);
  const [dhyanaImpact, setDhyanaImpact] = useState<DhyanaImpactState>(() => loadDhyanaImpactSync());
  const [isSpotlightOpen, setIsSpotlightOpen] = useState(false);
  const [isSaintsModalOpen, setIsSaintsModalOpen] = useState(false);
  const [isFocusModalOpen, setIsFocusModalOpen] = useState(false);
  const [activePillarModal, setActivePillarModal] = useState<PillarType | null>(null);
  const [isGuideModalOpen, setIsGuideModalOpen] = useState(false);
  const [isSavedLibraryOpen, setIsSavedLibraryOpen] = useState(false);
  const [mountedModals, setMountedModals] = useState({
    pillar: false,
    spotlight: false,
    saints: false,
    focus: false,
    guide: false,
    saved: false,
  });

  useEffect(() => {
    setMountedModals((prev) => {
      const pillar = prev.pillar || activePillarModal !== null;
      const spotlight = prev.spotlight || isSpotlightOpen;
      const saints = prev.saints || isSaintsModalOpen;
      const focus = prev.focus || isFocusModalOpen;
      const guide = prev.guide || isGuideModalOpen;
      const saved = prev.saved || isSavedLibraryOpen;
      if (
        pillar === prev.pillar &&
        spotlight === prev.spotlight &&
        saints === prev.saints &&
        focus === prev.focus &&
        guide === prev.guide &&
        saved === prev.saved
      ) {
        return prev;
      }
      return { pillar, spotlight, saints, focus, guide, saved };
    });
  }, [activePillarModal, isSpotlightOpen, isSaintsModalOpen, isFocusModalOpen, isGuideModalOpen, isSavedLibraryOpen]);
  const [isAffirmedSankalpa, setIsAffirmedSankalpa] = useState(false);
  const [sankalpaIdx, setSankalpaIdx] = useState(0);
  useEffect(() => {
    const updateClock = () => setLiveNow(new Date());
    updateClock();
    const timer = setInterval(updateClock, 30000);
    return () => clearInterval(timer);
  }, []);
  const [selectedEpicGranthaId, setSelectedEpicGranthaId] = useState<string>(() => {
    if (initialRoute.grantha && SacredDatabase.isEpicGrantha(initialRoute.grantha)) {
      return initialRoute.grantha;
    }
    return 'valmiki-ramayana';
  });
  const [selectedEpicChapterId, setSelectedEpicChapterId] = useState<string | undefined>(initialRoute.chapter);
  const [selectedEpicVerseId, setSelectedEpicVerseId] = useState<string | undefined>(initialRoute.verse);
  const [selectedPadavaliGranthaId, setSelectedPadavaliGranthaId] = useState<string>(() => {
    if (initialGranthaId && !SacredDatabase.isEpicGrantha(initialGranthaId)) {
      return initialGranthaId;
    }
    if (initialRoute.grantha && !SacredDatabase.isEpicGrantha(initialRoute.grantha)) {
      return initialRoute.grantha;
    }
    return 'all';
  });
  const [selectedAuthor, setSelectedAuthor] = useState<string | null>(() => {
    if (initialAuthor) {
      const decodedInitial = safeDecodeDeep(initialAuthor).trim();
      const saint = SacredDatabase.getSaintBySlugOrName(decodedInitial);
      return saint ? saint.name : decodedInitial;
    }
    if (initialRoute.author) {
      return initialRoute.author;
    }
    if (typeof window !== 'undefined') {
      try {
        const params = new URLSearchParams(window.location.search);
        const authorParam = safeDecodeDeep(params.get('author') || '').trim();
        if (authorParam) {
          const saint = SacredDatabase.getSaintBySlugOrName(authorParam);
          return saint ? saint.name : authorParam;
        }
      } catch {}
    }
    return null;
  });

  // Self-canonicalize legacy or double-encoded author URLs (e.g. /pad/... ?tab=padavali&author=%25E0...)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const url = new URL(window.location.href);
      const rawAuthor =
        url.searchParams.get('author') ||
        (url.pathname.startsWith('/sant/') && /%[0-9A-Fa-f]{2}|[^\x00-\x7F]/.test(url.pathname)
          ? url.pathname.slice(6).split('/')[0]
          : '');
      if (!rawAuthor) return;
      const decodedAuthor = safeDecodeDeep(rawAuthor).trim();
      if (!decodedAuthor) return;
      const saint = SacredDatabase.getSaintBySlugOrName(decodedAuthor);
      const applyCanonical = (slug: string) => {
        setEntityLanding('saint');
        setSelectedAuthor(saint ? saint.name : decodedAuthor);
        window.history.replaceState({}, '', `/sant/${encodeURIComponent(slug)}`);
      };
      if (saint) {
        applyCanonical(saint.slug);
      } else {
        import('./utils/transliterate')
          .then((m) => applyCanonical(m.toAsciiSlug(decodedAuthor)))
          .catch(() => {});
      }
    } catch {}
  }, []);
  const [readerSearchQuery, setReaderSearchQuery] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      try {
        const params = new URLSearchParams(window.location.search);
        const q = params.get('q');
        if (q) return q;
      } catch {}
    }
    return '';
  });
  const [activeSanctuaryStream, setActiveSanctuaryStream] = useState<'ashtayama' | 'audio' | 'dhyana'>('ashtayama');
  const [templeFilter, setTempleFilter] = useState<'all' | 'open' | 'rajbhog' | 'evening'>('all');
  const { rightCollapsed: isFeedSidebarCollapsed, toggleRight: toggleFeedSidebar } = useSidebarState('feed');
  const [feedLightboxIndex, setFeedLightboxIndex] = useState<number | null>(null);
  const feedDarshanSlides = useMemo(
    () =>
      SACRED_FEED_POSTS.map((p) => ({
        src: toFullAssetUrl(p.imageUrl),
        caption: p.imageAlt || p.authorName,
        mandir: p.authorName,
      })),
    []
  );

  const istParts = useMemo(() => getIstParts(liveNow), [liveNow]);
  const istMins = istParts.minutesOfDay;
  const weekDays = useMemo<DayItem[]>(() => getWeekPanchangDays(liveNow), [istParts.year, istParts.month, istParts.day]);
  const selectedDate = manualSelectedDate ?? istParts.day;
  const selectedDayItem = useMemo(
    () => weekDays.find((d) => d.dateNum === selectedDate) || weekDays.find((d) => d.isToday) || weekDays[0],
    [weekDays, selectedDate]
  );
  const isViewingToday = selectedDayItem?.isToday ?? true;
  const todayPanchang = useMemo(
    () => computePanchangForDate(liveNow),
    [istParts.year, istParts.month, istParts.day]
  );
  const selectedPanchang = selectedDayItem?.panchang ?? todayPanchang;
  const nextFestival = useMemo(
    () => getNextUpcomingFestival(liveNow),
    [istParts.year, istParts.month, istParts.day]
  );
  const [dbVersion, setDbVersion] = useState(0);

  // Initiate background client hydration (IndexedDB -> CDN database & cloud bookmarks)
  useEffect(() => {
    SacredDatabase.initialize();
    SacredDatabase.syncCloudBookmarks();
    return SacredDatabase.subscribe(() => {
      setDbVersion((v) => v + 1);
    });
  }, []);

  const resolvedInitialPadKeyRef = useRef<string | null>(null);
  useEffect(() => {
    const padIdToFind =
      initialPadId ||
      initialRoute.pad ||
      (typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('pad') || undefined
        : undefined);
    let foundPad: ReturnType<typeof SacredDatabase.getPadById>;
    if (padIdToFind && resolvedInitialPadKeyRef.current !== padIdToFind) {
      foundPad = SacredDatabase.getPadById(padIdToFind);
      if (foundPad) {
        resolvedInitialPadKeyRef.current = padIdToFind;
        setCurrentPad(foundPad);
      }
    }
    if (typeof window !== 'undefined') {
      const targetReady =
        !padIdToFind ||
        resolvedInitialPadKeyRef.current === padIdToFind ||
        Boolean(foundPad) ||
        (currentPad && (currentPad.id === padIdToFind || currentPad.slug === padIdToFind));
      if (targetReady) {
        requestAnimationFrame(() => {
          (window as any).__VRINDOPNISAD_HYDRATED__ = true;
          window.dispatchEvent(new Event('vrindopnisad:hydrated'));
        });
      }
    }
  }, [initialPadId, initialRoute.pad, dbVersion]);

  const featuredPad = SacredDatabase.getAllPadas()[0];

  const [isQueueLoading, setIsQueueLoading] = useState(false);
  // SSR-safe defaults so initial hydration HTML matches pre-rendered dist/index.html (hydrated immediately in useEffect)
  const [savedBookmarkCount, setSavedBookmarkCount] = useState<number>(0);
  const [bookmarkedPadIds, setBookmarkedPadIds] = useState<Set<string>>(() => new Set());
  const [musicSnap, setMusicSnap] = useState<MusicEngineSnapshot | null>(null);
  const [playerSheetView, setPlayerSheetView] = useState<'recitation' | 'music'>('recitation');
  const [playerSheetNonce, setPlayerSheetNonce] = useState<number>(0);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);

  const hitChaurasiQueue = useMemo(
    () => buildHitChaurasiQueue(SacredDatabase.getAllPadas()),
    [dbVersion]
  );

  const ensureHitChaurasiQueueLoaded = useCallback(async (): Promise<SacredPad[]> => {
    const existing = buildHitChaurasiQueue(SacredDatabase.getAllPadas());
    if (existing.length >= 84) return existing;
    setIsQueueLoading(true);
    try {
      await SacredDatabase.fetchGranthaPadas('hit-chaurasi');
      return buildHitChaurasiQueue(SacredDatabase.getAllPadas());
    } catch {
      return existing;
    } finally {
      setIsQueueLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const applyRecords = (records: SacredBookmarkRecord[]) => {
      if (!active) return;
      setSavedBookmarkCount(records.length);
      const next = new Set<string>();
      for (const r of records) {
        for (const a of expandBookmarkAliases(r.id)) next.add(a);
        if (r.padId) next.add(r.padId);
        if (r.slug) next.add(r.slug);
      }
      setBookmarkedPadIds(next);
    };
    const syncFromStore = () => {
      applyRecords(getBookmarksSync());
      getBookmarksAsync().then(applyRecords).catch(() => {});
    };
    syncFromStore();
    const unsub = subscribeSanctuaryLibrary(syncFromStore);
    return () => {
      active = false;
      unsub();
    };
  }, []);

  useEffect(() => {
    if (showPlayer && hitChaurasiQueue.length < 84) {
      ensureHitChaurasiQueueLoaded().catch(() => {});
    }
  }, [showPlayer, hitChaurasiQueue.length, ensureHitChaurasiQueueLoaded]);

  // Feed Category Tabs Elastic Indicator (auto-remeasures when switching to 'feed' tab)
  const {
    containerRef: feedTabTrackRef,
    setItemRef: setFeedTabRef,
    pillStyle: feedPillStyle,
  } = useSlidingIndicator<string>(activeFeedTab, [activeTab, specialView, activeGuideSlug]);

  // Temple Mandirs Filter Elastic Indicator (auto-remeasures when switching back to 'smaran' tab)
  const {
    containerRef: templeFilterTrackRef,
    setItemRef: setTempleFilterRef,
    pillStyle: templePillStyle,
  } = useSlidingIndicator<string>(templeFilter, [activeTab, specialView, activeGuideSlug]);

  // Global Spotlight Keyboard Shortcut (Cmd+K / Ctrl+K) — leaves Space/Arrows/1-5/M completely free for the reader
  useEffect(() => {
    const handleGlobalKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setIsSpotlightOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleGlobalKey);
    return () => window.removeEventListener('keydown', handleGlobalKey);
  }, []);

  // Client-only In-House Music Engine subscription (post-hydration -> 0 SSR mismatch, 0 entry bloat)
  useEffect(() => {
    if (!isClientMounted) return;
    let active = true;
    let unsub: (() => void) | null = null;
    loadMusicEngine()
      .then(({ musicEngine }) => {
        if (!active) return;
        musicEngine.init();
        musicEngine.setNarrationTransportHooks({
          onNext: () => handleStepAudioTrack(1),
          onPrev: () => handleStepAudioTrack(-1),
        });
        const initial = musicEngine.getSnapshot();
        setMusicSnap(initial);
        let prevKey = `${initial.state}|${initial.isPlaying}|${initial.isSilentContext}|${initial.currentTrack?.id || ''}|${initial.suggestedResolution?.trackId || ''}|${initial.lastResolution?.trackId || ''}|${initial.preferences.musicEnabled}|${initial.preferences.readingPromptDismissed}`;
        unsub = musicEngine.subscribe((snap) => {
          if (!active) return;
          const nextKey = `${snap.state}|${snap.isPlaying}|${snap.isSilentContext}|${snap.currentTrack?.id || ''}|${snap.suggestedResolution?.trackId || ''}|${snap.lastResolution?.trackId || ''}|${snap.preferences.musicEnabled}|${snap.preferences.readingPromptDismissed}`;
          if (nextKey !== prevKey) {
            prevKey = nextKey;
            setMusicSnap(snap);
          }
        });
      })
      .catch(() => {});
    return () => {
      active = false;
      unsub?.();
    };
  }, [isClientMounted]);

  // Contextual Content-to-Music Resolution across all reading & listening surfaces
  useEffect(() => {
    if (!isClientMounted) return;
    const surface: ContentMusicContext['surface'] =
      isFocusModalOpen
        ? 'dhyana'
        : specialView?.type === 'music'
          ? 'music'
          : specialView?.type === 'pad-page'
            ? 'dedicated'
          : activeTab === 'padavali'
            ? 'padavali'
            : activeTab === 'granthas'
              ? 'epic'
              : activeTab === 'rituals'
                ? 'ritual'
                : activeTab === 'stories'
                  ? 'story'
                  : activeTab === 'biographies'
                    ? 'bio'
                    : activeTab === 'places'
                      ? 'place'
                      : activeGuideSlug
                        ? 'guide'
                        : 'home';

    const ctx: ContentMusicContext = {
      surface,
      category: surface,
      granthaId:
        surface === 'epic'
          ? selectedEpicGranthaId
          : surface === 'padavali'
            ? (selectedPadavaliGranthaId !== 'all' ? selectedPadavaliGranthaId : currentPad?.collectionId)
            : currentPad?.collectionId,
      chapterId: surface === 'epic' ? selectedEpicChapterId : currentPad?.chapterId,
      contentType:
        surface === 'ritual'
          ? 'ritual'
          : surface === 'epic'
            ? 'epic_verse'
            : surface === 'padavali' || surface === 'dedicated'
              ? 'pad'
              : surface === 'story'
                ? 'story'
                : surface === 'bio'
                  ? 'bio'
                  : surface === 'place'
                    ? 'place'
                    : surface === 'guide'
                      ? 'guide'
                      : surface === 'dhyana'
                        ? 'dhyana'
                        : 'home',
      contentId:
        surface === 'ritual'
          ? (selectedRitualSlug !== undefined ? selectedRitualSlug : (initialRitualSlug || initialRoute.ritualSlug))
          : surface === 'dedicated' && specialView?.type === 'pad-page'
            ? specialView.slug
            : currentPad?.slug || currentPad?.id,
      raga: currentPad?.rag,
    };

    loadMusicEngine()
      .then(({ musicEngine }) => {
        musicEngine.applyContentContext(ctx);
      })
      .catch(() => {});
  }, [
    isClientMounted,
    activeTab,
    specialView,
    activeGuideSlug,
    isFocusModalOpen,
    selectedPadavaliGranthaId,
    selectedEpicGranthaId,
    selectedEpicChapterId,
    currentPad?.id,
    currentPad?.slug,
    currentPad?.collectionId,
    currentPad?.chapterId,
    currentPad?.rag,
    selectedRitualSlug,
    initialRitualSlug,
    initialRoute.ritualSlug,
  ]);

  // Real-time Dynamic SEO & URL Permalinks Synchronization
  useEffect(() => {
    // Do NOT overwrite entity/hub/article metadata with generic tab SEO on deep query links or clean canonical paths
    if (typeof window !== 'undefined') {
      const searchParams = new URLSearchParams(window.location.search);
      const p = window.location.pathname.replace(/\/+$/, '') || '/';
      const isCleanDeepPath =
        /^\/(?:pad|pada|lyrics|content|verse|sant|saints|grantha|raga|theme|ritual|place|story|bio|festivals|glossary|music|sangeet|albums|admin)\//i.test(p) ||
        /^\/(?:ragas|themes|glossary|festivals|knowledge-base|guides|pustakalaya|books|library|music|sangeet|albums|admin\/music|rasik-saints-of-vrindavan|vrindavan-ashtayama-seva-darshan-timings|rasik-vani-granthas-list|online-tulsi-mala-naam-jap)$/i.test(p);
      if (
        isCleanDeepPath ||
        activeGuideSlug ||
        specialView ||
        searchParams.get('pad') ||
        searchParams.get('grantha') ||
        searchParams.get('author') ||
        searchParams.get('chapter')
      ) {
        return;
      }
    }

    switch (activeTab) {
      case 'smaran':
        seo.updateSEO({
          tab: 'smaran',
          title: 'वृन्दोपनिषद् 2.0 • Home Sanctuary, दैनिक स्मरण व रसिक वाणी',
          description: 'श्री धाम वृन्दावन रसिक वाणी (हित चौरासी, केलिमाल, राधा सुधा निधि), १५,२१३ ब्रज रस पद, १३१ संत, अष्टयाम सेवा एवं नित्य नाम जप आश्रम।',
        });
        break;
      case 'granthas':
        seo.updateSEO({
          tab: 'granthas',
          title: 'सनातन महाग्रंथ पारायण • रामायण, भागवत, गीता | वृन्दोपनिषद् 2.0',
          description: 'श्रीमद् वाल्मीकि रामायण, श्रीमद्भागवत महापुराण, श्री रामचरितमानस, श्रीमद्भगवद्गीता व श्री दुर्गा सप्तशती का संपूर्ण मूल पाठ व पारायण।',
        });
        break;
      case 'padavali':
        seo.updateSEO({
          tab: 'padavali',
          title: 'ब्रज रस पद्यावली संग्रह • १५,२१३ रसिक वाणी पद | वृन्दोपनिषद् 2.0',
          description: 'श्री हित चौरासी, केलिमाल, राधा सुधा निधि, सूरसागर, मीरा पदावली व २४ रसिक ग्रंथों के मूल पाठ, रोमन उच्चारण और सरल हिंदी भावार्थ।',
        });
        break;
      case 'feed':
        seo.updateSEO({
          tab: 'feed',
          title: 'नित्य वृन्दावन धाम दर्शन • Darshan Feed | वृन्दोपनिषद् 2.0',
          description: 'श्री धाम वृन्दावन के प्रमुख मंदिरों के नित्य दर्शन, उत्सव, आरती समय व दिव्य झांकी।',
        });
        break;
      case 'milestones':
        seo.updateSEO({
          tab: 'milestones',
          title: 'दैनिक नाम साधना व तुलसी माला जप • वृन्दोपनिषद् 2.0',
          description: '१०८ मनकों की तुलसी माला, नित्य नाम जप स्ट्रीक एवं अंतरंग साधना सिद्धि।',
        });
        break;
    }
  }, [activeTab, activeGuideSlug, specialView]);

  useEffect(() => {
    if (initialRoute.grantha && initialRoute.grantha !== 'all' && !SacredDatabase.isEpicGrantha(initialRoute.grantha)) {
      SacredDatabase.fetchGranthaPadas(initialRoute.grantha).catch(() => {});
    }
  }, [initialRoute.grantha]);

  useEffect(() => {
    let isMounted = true;
    // Reconcile with persistent IndexedDB L2 cache
    loadCachedSadhana().then((cached) => {
      if (isMounted && cached) {
        setSadhana(cached);
      }
    });

    loadDhyanaImpact().then((cachedImpact) => {
      if (isMounted && cachedImpact) {
        setDhyanaImpact(cachedImpact);
      }
    });

    // Real-time synchronization across browser tabs
    const cleanupSync = initMultiTabSync((event) => {
      if (!isMounted) return;
      if (event.type === 'SADHANA_UPDATED' && event.payload) {
        setSadhana(event.payload as SadhanaState);
      } else if (event.type === 'FEED_INTERACTION_UPDATED' || event.type === 'BOOKMARKS_UPDATED') {
        setFeedVersion((v) => v + 1);
      } else if (event.type === 'DHYANA_SESSION_COMPLETED' && event.payload) {
        setDhyanaImpact(event.payload as DhyanaImpactState);
      }
    });

    return () => {
      isMounted = false;
      cleanupSync();
    };
  }, []);

  // Listen to browser back/forward buttons (popstate) for seamless navigation
  useEffect(() => {
    const handlePopState = () => {
      const nextRoute = resolveCurrentRoute();
      setActiveGuideSlug(nextRoute.guideSlug || null);
      setSpecialView(nextRoute.specialView || null);
      setEntityLanding(nextRoute.entityLanding);
      setActiveTab(nextRoute.tab);
      setSelectedAuthor(nextRoute.author || null);
      if (nextRoute.grantha && nextRoute.grantha !== 'all') {
        if (SacredDatabase.isEpicGrantha(nextRoute.grantha)) {
          setSelectedEpicGranthaId(nextRoute.grantha);
          setSelectedEpicChapterId(nextRoute.chapter);
          setSelectedEpicVerseId(nextRoute.verse);
        } else {
          setSelectedPadavaliGranthaId(nextRoute.grantha);
        }
      } else if (!nextRoute.author && nextRoute.tab === 'padavali') {
        setSelectedPadavaliGranthaId('all');
      }
      if (nextRoute.pad) {
        const p = SacredDatabase.getPadById(nextRoute.pad);
        if (p) setCurrentPad(p);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const isFirstViewEffectRef = useRef(true);
  useEffect(() => {
    if (isFirstViewEffectRef.current) {
      isFirstViewEffectRef.current = false;
      return;
    }
    if (skipNextTopScrollRef.current) {
      skipNextTopScrollRef.current = false;
      return;
    }
    resetScrollToTop();
  }, [activeTab, activeGuideSlug, specialView]);

  const handleNavigatePath = (targetPath: string, opts?: { preserveScroll?: boolean }) => {
    if (typeof window !== 'undefined') {
      try {
        window.history.pushState({}, '', targetPath);
      } catch {}
    }
    const nextRoute = resolveCurrentRoute();
    setActiveGuideSlug(nextRoute.guideSlug || null);
    setSpecialView(nextRoute.specialView || null);
    setEntityLanding(nextRoute.entityLanding);
    setActiveTab(nextRoute.tab);
    setReaderSearchQuery('');

    // Synchronize all sub-section slugs accurately (empty string clears reader detail back to directory when navigating to /rituals, /places, etc.)
    setSelectedRitualSlug(nextRoute.ritualSlug ?? (nextRoute.tab === 'rituals' ? '' : undefined));
    setSelectedPlaceSlug(nextRoute.placeSlug ?? (nextRoute.tab === 'places' ? '' : undefined));
    setSelectedStorySlug(nextRoute.storySlug ?? (nextRoute.tab === 'stories' ? '' : undefined));
    setSelectedBioSlug(nextRoute.bioSlug ?? (nextRoute.tab === 'biographies' ? '' : undefined));

    if (nextRoute.author) {
      setSelectedAuthor(nextRoute.author);
    } else if (nextRoute.specialView || nextRoute.guideSlug || nextRoute.tab !== 'padavali') {
      setSelectedAuthor(null);
    }

    if (nextRoute.grantha && nextRoute.grantha !== 'all') {
      if (SacredDatabase.isEpicGrantha(nextRoute.grantha)) {
        setSelectedEpicGranthaId(nextRoute.grantha);
        setSelectedEpicChapterId(nextRoute.chapter);
        setSelectedEpicVerseId(nextRoute.verse);
      } else {
        setSelectedPadavaliGranthaId(nextRoute.grantha);
      }
    } else if (nextRoute.tab === 'granthas') {
      setSelectedEpicChapterId(nextRoute.chapter);
      setSelectedEpicVerseId(nextRoute.verse);
    }

    if (nextRoute.pad) {
      const targetPadKey = nextRoute.pad;
      const p = SacredDatabase.getPadById(targetPadKey);
      if (p) {
        setCurrentPad(p);
        if (!SacredDatabase.isEpicGrantha(p.collectionId)) {
          setSelectedAuthor(null);
          if (p.collectionId) setSelectedPadavaliGranthaId(p.collectionId);
          setContinuousHandoff({ pad: p, nonce: Date.now() });
        }
      } else {
        SacredDatabase.fetchPadBySlug(targetPadKey)
          .then((enriched) => {
            if (!enriched) return;
            setCurrentPad(enriched);
            if (SacredDatabase.isEpicGrantha(enriched.collectionId)) {
              setSelectedEpicGranthaId(enriched.collectionId);
              if (enriched.chapterId) setSelectedEpicChapterId(enriched.chapterId);
              setSelectedEpicVerseId(enriched.slug || enriched.id);
              setActiveTab('granthas');
            } else {
              setSelectedAuthor(null);
              if (enriched.collectionId) setSelectedPadavaliGranthaId(enriched.collectionId);
              setContinuousHandoff({ pad: enriched, nonce: Date.now() });
            }
          })
          .catch(() => {});
      }
    }
    if (!opts?.preserveScroll) {
      resetScrollToTop();
    }
  };

  const handleTabSwitch = (tab: NavTab) => {
    const hadOverlay = Boolean(activeGuideSlug || specialView);
    if (activeGuideSlug) {
      setActiveGuideSlug(null);
    }
    if (specialView) {
      setSpecialView(null);
    }
    setEntityLanding(undefined);
    if (tab === activeTab && !hadOverlay) {
      resetScrollToTop();
      return;
    }
    setActiveTab(tab);
    resetScrollToTop();
    if (typeof window !== 'undefined') {
      try {
        const url = new URL(window.location.href);
        if (hadOverlay || url.pathname !== '/') {
          url.pathname = '/';
        }
        if (tab === 'smaran') {
          url.searchParams.delete('tab');
        } else {
          url.searchParams.set('tab', tab);
        }
        window.history.pushState({}, '', url.toString());
      } catch {}
    }
  };

  const handlePlayPad = (pad: SacredPad) => {
    navigationProgress.start();
    const isSamePad = currentPad?.id === pad.id;
    if (isSamePad && showPlayer && isPlayingAudio) {
      loadAudioEngine().then((m) => m.pauseAudioNow()).catch(() => {});
      setIsPlayingAudio(false);
    } else {
      primeSacredAudioOnGesture(resolvePadAudioSrc(pad) || null);
      setCurrentPad(pad);
      setPlayerSheetView('recitation');
      setShowPlayer(true);
      setIsPlayingAudio(true);
      loadAudioEngine().then((m) => m.playPadNow(pad)).catch(() => {});
      if (!resolvePadAudioSrc(pad) && (!pad.verses || pad.verses.length === 0)) {
        const slug = pad.slug || pad.id;
        if (slug) {
          SacredDatabase.fetchPadBySlug(slug)
            .then((full) => {
              if (full && full.verses && full.verses.length > 0) {
                setCurrentPad(full);
                loadAudioEngine().then((m) => m.playPadNow(full)).catch(() => {});
              } else {
                // Hydrate fallback failed — allow fallback recitation of title cleanly
                loadAudioEngine().then((m) => m.playPadNow({ ...pad, isStub: false })).catch(() => {});
              }
            })
            .catch(() => {
              loadAudioEngine().then((m) => m.playPadNow({ ...pad, isStub: false })).catch(() => {});
            });
        }
      }
    }
    requestAnimationFrame(() => {
      navigationProgress.done();
    });
  };

  const handleSelectSearchedPad = (pad: SacredPad) => {
    navigationProgress.start();
    const cleanSlug = (pad.slug || pad.id || '').trim();
    setActiveGuideSlug(null);
    setSpecialView(null);
    setEntityLanding(undefined);
    setReaderSearchQuery('');
    setIsSpotlightOpen(false);
    setCurrentPad(pad);

    if (pad.collectionId && SacredDatabase.isEpicGrantha(pad.collectionId)) {
      setSelectedAuthor(null);
      setSelectedEpicGranthaId(pad.collectionId);
      const mapped = mapPadToEpicChapter(pad.id);
      const targetCh = pad.chapterId || mapped?.chapter;
      setSelectedEpicChapterId(targetCh);
      setSelectedEpicVerseId(cleanSlug);
      setActiveTab('granthas');
      if (typeof window !== 'undefined' && cleanSlug) {
        try {
          const epicHref = targetCh
            ? `/grantha/${encodeURIComponent(pad.collectionId)}/${encodeURIComponent(targetCh)}/${encodeURIComponent(cleanSlug)}`
            : `/grantha/${encodeURIComponent(pad.collectionId)}/${encodeURIComponent(cleanSlug)}`;
          window.history.pushState({}, '', epicHref);
        } catch {}
      }
      if (!targetCh && cleanSlug) {
        SacredDatabase.fetchPadBySlug(cleanSlug)
          .then((enriched) => {
            if (!enriched) return;
            if (enriched.chapterId) setSelectedEpicChapterId(enriched.chapterId);
            setSelectedEpicVerseId(enriched.slug || enriched.id || cleanSlug);
          })
          .catch(() => {});
      }
      resetScrollToTop();
    } else {
      const targetCol = pad.collectionId || 'rasik-vani-sangrah';
      const handoffNonce = Date.now();
      skipNextTopScrollRef.current = true;
      if (cleanSlug && !SacredDatabase.getPadById(cleanSlug)) {
        SacredDatabase.appendPadas([{ ...pad, collectionId: targetCol }], { skipDeduplicate: true, silent: true });
      }
      setSelectedAuthor(null);
      setSelectedPadavaliGranthaId(targetCol);
      setContinuousHandoff({ pad, nonce: handoffNonce });
      setActiveTab('padavali');
      if (typeof window !== 'undefined') {
        try {
          const url = new URL(window.location.href);
          url.pathname = '/';
          url.searchParams.set('tab', 'padavali');
          if (targetCol !== 'all') url.searchParams.set('grantha', targetCol);
          if (cleanSlug) url.searchParams.set('pad', cleanSlug);
          url.searchParams.delete('author');
          url.searchParams.delete('chapter');
          window.history.pushState({}, '', url.toString());
        } catch {}
      }
      // Fast 1.2 KB single-pad hydration (~20ms) so searched verses render immediately even for 10 MB collections
      if (cleanSlug && (pad.isStub || !pad.verses || pad.verses.length === 0)) {
        SacredDatabase.fetchPadBySlug(cleanSlug)
          .then((enriched) => {
            if (enriched && !enriched.isStub) {
              setCurrentPad(enriched);
              if (enriched.collectionId && enriched.collectionId !== targetCol) {
                setSelectedPadavaliGranthaId(enriched.collectionId);
              }
              const identityChanged =
                enriched.collectionId !== targetCol ||
                enriched.chapterId !== pad.chapterId ||
                enriched.id !== pad.id;
              setContinuousHandoff((prev) =>
                prev && (prev.pad.id === pad.id || (cleanSlug && prev.pad.slug === cleanSlug))
                  ? { pad: enriched, nonce: identityChanged ? Date.now() : prev.nonce }
                  : prev
              );
            }
          })
          .catch(() => {});
      }
    }

    requestAnimationFrame(() => {
      navigationProgress.done();
    });
  };

  const handleSelectBook = async (granthaId: string) => {
    navigationProgress.start();
    setContinuousHandoff(null);
    setSelectedAuthor(null);
    setReaderSearchQuery('');
    resetScrollToTop();

    if (SacredDatabase.isEpicGrantha(granthaId)) {
      setSelectedEpicGranthaId(granthaId);
      setSelectedEpicChapterId(undefined);
      setSelectedEpicVerseId(undefined);
      setEntityLanding(undefined);
      setSpecialView(null);
      setActiveGuideSlug(null);
      setActiveTab('granthas');
      if (typeof window !== 'undefined') {
        try {
          const url = new URL(window.location.href);
          url.pathname = '/';
          url.searchParams.set('tab', 'granthas');
          url.searchParams.set('grantha', granthaId);
          url.searchParams.delete('author');
          url.searchParams.delete('pad');
          window.history.pushState({}, '', url.toString());
        } catch {}
      }
      requestAnimationFrame(() => {
        navigationProgress.done();
      });
      return;
    }

    setSelectedPadavaliGranthaId(granthaId);
    setEntityLanding('grantha');
    setSpecialView(null);
    setActiveGuideSlug(null);
    setActiveTab('padavali');
    if (typeof window !== 'undefined') {
      try {
        window.history.pushState({}, '', `/grantha/${encodeURIComponent(granthaId)}`);
      } catch {}
    }
    try {
      const loaded = await SacredDatabase.fetchGranthaPadas(granthaId);
      if (loaded && loaded.length > 0) {
        setCurrentPad(loaded[0]);
      }
    } catch {}
    requestAnimationFrame(() => {
      navigationProgress.done();
    });
  };

  const handleSelectAuthor = async (authorName: string) => {
    navigationProgress.start();
    const decodedAuthor = safeDecodeDeep(authorName).trim();
    const saint = SacredDatabase.getSaintBySlugOrName(decodedAuthor);
    const canonicalName = saint ? saint.name : decodedAuthor;
    const cleanSlug = saint
      ? saint.slug
      : (await import('./utils/transliterate')).toAsciiSlug(decodedAuthor);

    setSelectedPadavaliGranthaId('all');
    setContinuousHandoff(null);
    setSelectedAuthor(canonicalName);
    setEntityLanding('saint');
    setSpecialView(null);
    setActiveGuideSlug(null);
    setReaderSearchQuery('');
    setActiveTab('padavali');
    resetScrollToTop();

    if (typeof window !== 'undefined') {
      try {
        window.history.pushState({}, '', `/sant/${encodeURIComponent(cleanSlug)}`);
      } catch {}
    }

    try {
      const loaded = await SacredDatabase.ensureAuthorPadasLoaded(canonicalName);
      if (loaded && loaded.length > 0) {
        setCurrentPad(loaded[0]);
      }
    } catch {}

    requestAnimationFrame(() => {
      navigationProgress.done();
    });
  };

  const handleSelectSearchedSaint = async (saint: CanonicalSaint) => {
    handleSelectAuthor(saint.name);
    setIsSaintsModalOpen(false);
    setIsSpotlightOpen(false);
  };

  const handleSelectSearchedGrantha = (grantha: CanonicalGrantha) => {
    handleSelectBook(grantha.id);
    setIsSpotlightOpen(false);
  };

  const handleReaderSelectGranthaId = useCallback((gId: string) => {
    if (SacredDatabase.isEpicGrantha(gId)) {
      setSelectedEpicGranthaId(gId);
      setActiveTab('granthas');
    } else {
      setSelectedPadavaliGranthaId(gId);
    }
  }, []);

  const handleReaderOpenPadPage = useCallback((slug: string, p?: SacredPad) => {
    if (p) setCurrentPad(p);
    const cleanSlug = safeDecodeDeep(slug).trim();
    const pushCleanPad = (resolvedSlug: string) => {
      if (typeof window !== 'undefined') {
        try {
          window.history.pushState({}, '', `/pad/${encodeURIComponent(resolvedSlug)}`);
        } catch {}
      }
      const nextRoute = resolveCurrentRoute();
      setActiveGuideSlug(nextRoute.guideSlug || null);
      setSpecialView(nextRoute.specialView || null);
      setEntityLanding(nextRoute.entityLanding);
      setActiveTab(nextRoute.tab);
      resetScrollToTop();
    };
    if (/[\u0900-\u097F]/.test(cleanSlug)) {
      import('./utils/transliterate')
        .then((m) => pushCleanPad(m.toAsciiSlug(cleanSlug)))
        .catch(() => pushCleanPad(cleanSlug));
    } else {
      pushCleanPad(cleanSlug);
    }
  }, []);

  const handleSwitchToMahagranth = useCallback(() => {
    setActiveGuideSlug(null);
    setSpecialView(null);
    setEntityLanding(undefined);
    setActiveTab('granthas');
    resetScrollToTop();
  }, []);

  const handleOpenSpotlight = useCallback(() => setIsSpotlightOpen(true), []);

  const handleOpenMusicHub = (albumSlug?: string) => {
    handleNavigatePath(albumSlug ? `/music/${encodeURIComponent(albumSlug)}` : '/music');
  };

  const handleSelectRelation = (relationId: string) => {
    navigationProgress.start();
    if (relationId === 'ashtayama' || relationId === 'ragas') {
      setActiveTab('smaran');
      requestAnimationFrame(() => {
        setTimeout(() => {
          const el = document.getElementById('ashtayama-section');
          if (el) {
            const top = Math.max(0, el.getBoundingClientRect().top + window.scrollY - 96);
            window.scrollTo({ top, behavior: 'smooth' });
          }
        }, 60);
      });
    } else {
      setActiveTab('feed');
      resetScrollToTop();
    }
    requestAnimationFrame(() => {
      navigationProgress.done();
    });
  };

  const resolveDefaultPlayablePad = useCallback(
    (queueOverride?: SacredPad[]): SacredPad | null => {
      if (resolvePadAudioSrc(currentPad)) return currentPad;
      const queue = queueOverride && queueOverride.length > 0 ? queueOverride : hitChaurasiQueue;
      if (queue.length === 0) return SacredDatabase.getFallbackPad();
      const storedId = loadStoredLastAudioPadId();
      if (storedId) {
        const matched = queue.find((p) => p.id === storedId);
        if (matched) return matched;
      }
      return queue[0];
    },
    [currentPad, hitChaurasiQueue]
  );

  const handleTogglePlay = () => {
    if (!showPlayer) {
      setShowPlayer(true);
    }
    if (isPlayingAudio) {
      loadAudioEngine().then((m) => m.pauseAudioNow()).catch(() => {});
      setIsPlayingAudio(false);
      return;
    }
    const playable = currentPad && (resolvePadAudioSrc(currentPad) || (currentPad.verses && currentPad.verses.length > 0))
      ? currentPad
      : resolveDefaultPlayablePad();
    if (playable) {
      primeSacredAudioOnGesture(resolvePadAudioSrc(playable) || null);
      if (playable.id !== currentPad?.id) setCurrentPad(playable);
      setIsPlayingAudio(true);
      loadAudioEngine()
        .then((m) => {
          if (m.getAudioEngineSnapshot().mode === 'naad') {
            m.startNaadMeditation(playable);
          } else {
            m.playPadNow(playable);
          }
        })
        .catch(() => {});
    }
    if (hitChaurasiQueue.length < 84) {
      ensureHitChaurasiQueueLoaded().then((loaded) => {
        if (!currentPad && loaded.length > 0) {
          const fallback = resolveDefaultPlayablePad(loaded);
          if (fallback) {
            setCurrentPad(fallback);
            loadAudioEngine().then((m) => m.playPadNow(fallback)).catch(() => {});
          }
        }
      }).catch(() => {});
    }
  };

  const handleFabClick = () => {
    const nextOpen = !showPlayer;
    setShowPlayer(nextOpen);
    if (nextOpen) {
      const targetPad = resolveDefaultPlayablePad();
      if (targetPad) {
        if (targetPad.id !== currentPad?.id) {
          setCurrentPad(targetPad);
        }
        if (!isPlayingAudio) {
          primeSacredAudioOnGesture(resolvePadAudioSrc(targetPad) || null);
          setIsPlayingAudio(true);
          loadAudioEngine().then((m) => m.playPadNow(targetPad)).catch(() => {});
        }
      }
      if (hitChaurasiQueue.length < 84) {
        ensureHitChaurasiQueueLoaded().then((loaded) => {
          if (!resolvePadAudioSrc(currentPad) && loaded.length > 0) {
            const loadedDefault = resolveDefaultPlayablePad(loaded);
            if (loadedDefault) {
              setCurrentPad(loadedDefault);
              loadAudioEngine().then((m) => m.playPadNow(loadedDefault)).catch(() => {});
            }
          }
        }).catch(() => {});
      }
    }
  };

  const handleStepAudioTrack = useCallback(
    (delta: 1 | -1) => {
      const queue = hitChaurasiQueue;
      if (queue.length === 0) {
        ensureHitChaurasiQueueLoaded().then((loaded) => {
          if (loaded.length > 0) {
            const picked = loaded[delta === 1 ? 0 : loaded.length - 1];
            setCurrentPad(picked);
            setIsPlayingAudio(true);
            loadAudioEngine().then((m) => m.playPadNow(picked)).catch(() => {});
          }
        }).catch(() => {});
        return;
      }
      const activeNum = getHitChaurasiPadNumber(currentPad);
      let idx = queue.findIndex((p) => p.id === currentPad?.id);
      if (idx === -1 && activeNum !== null) {
        idx = queue.findIndex((p) => getHitChaurasiPadNumber(p) === activeNum);
      }
      const nextIdx =
        idx === -1
          ? delta === 1
            ? 0
            : queue.length - 1
          : (idx + delta + queue.length) % queue.length;
      const nextPad = queue[nextIdx];
      primeSacredAudioOnGesture(resolvePadAudioSrc(nextPad) || null);
      setCurrentPad(nextPad);
      setIsPlayingAudio(true);
      loadAudioEngine()
        .then((m) => {
          if (m.getAudioEngineSnapshot().mode === 'naad') {
            m.startNaadMeditation(nextPad);
          } else {
            m.playPadNow(nextPad);
          }
        })
        .catch(() => {});
    },
    [hitChaurasiQueue, currentPad, ensureHitChaurasiQueueLoaded]
  );

  const stepAudioTrackRef = useRef(handleStepAudioTrack);
  stepAudioTrackRef.current = handleStepAudioTrack;

  useEffect(() => {
    if (!showPlayer && !isPlayingAudio && !cachedAudioEngineMod) return;
    let active = true;
    let cleanup: (() => void) | null = null;
    loadAudioEngine()
      .then((m) => {
        if (!active) return;
        m.setAudioEndedHandler(() => stepAudioTrackRef.current(1));
        const unsub = m.subscribeAudioEngine((snap) => {
          setIsPlayingAudio(snap.isPlaying);
        });
        cleanup = () => {
          m.setAudioEndedHandler(null);
          unsub();
        };
      })
      .catch(() => {});
    return () => {
      active = false;
      cleanup?.();
    };
  }, [showPlayer, isPlayingAudio]);

  const handleSelectAudioPad = useCallback((pad: SacredPad) => {
    primeSacredAudioOnGesture(resolvePadAudioSrc(pad) || null);
    setCurrentPad(pad);
    setShowPlayer(true);
    setIsPlayingAudio(true);
    loadAudioEngine().then((m) => m.playPadNow(pad)).catch(() => {});
  }, []);

  const handleToggleAudioBookmark = useCallback(async (pad: SacredPad) => {
    try {
      await SacredDatabase.toggleBookmarkPad(pad.id, {
        kind: SacredDatabase.isEpicGrantha(pad.collectionId) ? 'epic' : 'pad',
        surface: SacredDatabase.isEpicGrantha(pad.collectionId) ? 'epic' : 'padavali',
        granthaId: pad.collectionId,
        chapterId: pad.chapterId,
      });
    } catch {}
  }, []);

  const handleResumeProgress = useCallback((entry: {
    kind: 'pad' | 'epic';
    padId: string;
    slug: string;
    granthaId?: string;
    chapterId?: string;
    stanzaIndex?: number;
    scrollY?: number;
    readingMode?: 'continuous' | 'single';
    surface?: 'padavali' | 'dedicated' | 'epic';
    route?: string;
  }) => {
    const isEpic = entry.kind === 'epic' || entry.surface === 'epic' || (entry.granthaId && SacredDatabase.isEpicGrantha(entry.granthaId));
    const slug = (entry.slug || entry.padId).trim();
    const targetSurface = isEpic
      ? 'epic'
      : entry.surface || (entry.route?.startsWith('/pad/') ? 'dedicated' : 'padavali');

    setPendingPositionRestore({
      targetPadId: entry.padId || slug,
      slug,
      kind: isEpic ? 'epic' : 'pad',
      surface: targetSurface,
      granthaId: entry.granthaId,
      chapterId: entry.chapterId,
      stanzaIndex: entry.stanzaIndex,
      scrollY: entry.scrollY,
      readingMode: entry.readingMode,
    });

    skipNextTopScrollRef.current = true;
    setActiveGuideSlug(null);
    setEntityLanding(undefined);

    if (isEpic) {
      const mapped = mapPadToEpicChapter(slug || entry.padId);
      const grantha = entry.granthaId || mapped?.grantha || 'ramcharitmanas';
      const chapter = entry.chapterId || mapped?.chapter;
      const verseId = entry.padId || slug || mapped?.verseId;
      setSpecialView(null);
      setSelectedAuthor(null);
      setSelectedEpicGranthaId(grantha);
      if (chapter) setSelectedEpicChapterId(chapter);
      if (verseId) setSelectedEpicVerseId(verseId);
      setActiveTab('granthas');
      if (typeof window !== 'undefined' && chapter && verseId) {
        try {
          window.history.pushState({}, '', `/grantha/${encodeURIComponent(grantha)}/${encodeURIComponent(chapter)}/${encodeURIComponent(verseId)}`);
        } catch {}
      }
      return;
    }

    const hydrated = SacredDatabase.getPadById(slug) || SacredDatabase.getPadById(entry.padId);
    if (hydrated) setCurrentPad(hydrated);

    if (targetSurface === 'dedicated') {
      handleNavigatePath(`/pad/${encodeURIComponent(slug)}`, { preserveScroll: true });
      return;
    }

    const targetCol = entry.granthaId || hydrated?.collectionId || 'hit-chaurasi';
    if (entry.readingMode) {
      try {
        window.localStorage.setItem('vrind_reading_mode', entry.readingMode);
      } catch {}
    }
    setSpecialView(null);
    setSelectedAuthor(null);
    setReaderSearchQuery('');
    setSelectedPadavaliGranthaId(targetCol);
    if (hydrated) {
      setContinuousHandoff({ pad: hydrated, nonce: Date.now() });
    } else if (slug) {
      SacredDatabase.fetchPadBySlug(slug).then((full) => {
        if (full) {
          setCurrentPad(full);
          setContinuousHandoff({ pad: full, nonce: Date.now() });
        }
      }).catch(() => {});
    }
    setActiveTab('padavali');
    if (typeof window !== 'undefined') {
      try {
        const u = new URL(window.location.href);
        u.pathname = '/';
        u.searchParams.set('tab', 'padavali');
        if (targetCol !== 'all') u.searchParams.set('grantha', targetCol);
        u.searchParams.set('pad', slug);
        window.history.pushState({}, '', u.toString());
      } catch {}
    }
  }, []);

  const handleOpenBookmarkRecord = useCallback(
    (bm: SacredBookmarkRecord) => {
      handleResumeProgress({
        kind: bm.kind,
        padId: bm.padId,
        slug: bm.slug,
        granthaId: bm.granthaId,
        chapterId: bm.chapterId,
        stanzaIndex: bm.stanzaIndex,
        scrollY: bm.scrollY,
        readingMode: bm.readingMode,
        surface: bm.surface,
        route: bm.route,
      });
    },
    [handleResumeProgress]
  );

  const handleOpenLyricsFromPlayer = useCallback(
    (pad?: SacredPad) => {
      const target = pad || currentPad;
      if (target) {
        setCurrentPad(target);
        if (target.collectionId && !SacredDatabase.isEpicGrantha(target.collectionId)) {
          setSelectedPadavaliGranthaId(target.collectionId);
        } else {
          setSelectedPadavaliGranthaId('hit-chaurasi');
        }
        setSelectedAuthor(null);
        setEntityLanding(undefined);
      }
      handleTabSwitch('padavali');
    },
    [currentPad]
  );

  const incrementJapa = () => {
    const updated: SadhanaState = {
      ...sadhana,
      japaCompleted: sadhana.japaCompleted + 1,
      beadInCurrentMala: 0,
    };
    setSadhana(updated);
    persistSadhana(updated);
    setCounterTick(true);
    setTimeout(() => setCounterTick(false), 320);
    setBeadInCurrentMala(0);
  };

  const handleUpdateSadhana = (updated: SadhanaState) => {
    setSadhana(updated);
    persistSadhana(updated);
  };

  const handleTapBead = () => {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(12);
      } catch {
        // Safe vibration fallback
      }
    }
    setCounterTick(true);
    setTimeout(() => setCounterTick(false), 320);

    const nextBead = beadInCurrentMala + 1;
    if (nextBead >= 108) {
      const updated: SadhanaState = {
        ...sadhana,
        japaCompleted: sadhana.japaCompleted + 1,
        beadInCurrentMala: 0,
      };
      setSadhana(updated);
      persistSadhana(updated);
      setBeadInCurrentMala(0);
    } else {
      const updated: SadhanaState = {
        ...sadhana,
        beadInCurrentMala: nextBead,
      };
      setSadhana(updated);
      persistSadhana(updated);
      setBeadInCurrentMala(nextBead);
    }
  };

  // Dynamic Sadhana & Hero Pillar metrics (computes live numbers with zero hardcoding)
  const mantraCount = computeMantraCount(sadhana);
  const mantraCountFormatted = mantraCount.toLocaleString('en-IN');
  const mantraCountDevanagari = formatDevanagariNumerals(mantraCount);
  const malasDevanagari = formatDevanagariNumerals(sadhana.japaCompleted);
  const malasTargetDevanagari = formatDevanagariNumerals(sadhana.japaTarget);

  // Dynamic Braj feed filtering (reacts to feedVersion and live IndexedDB interactions)
  const currentInteractions = getFeedInteractionsSync();
  const filteredFeedPosts = SACRED_FEED_POSTS.filter((post) => {
    // Reference feedVersion so reactive state updates trigger filtering
    if (feedVersion < 0) return true;
    const interaction = currentInteractions[post.id];
    const isBookmarked = interaction?.isBookmarked ?? post.isBookmarked ?? false;
    const isFollowing = interaction?.isFollowing ?? false;

    switch (activeFeedTab) {
      case 'विशेष दर्शन':
        return true;
      case 'उत्सव धारा':
        return (
          post.hashtags.some((tag) =>
            ['#UtsavDhara', '#MangalaDarshan', '#NikunjaRas', '#BrajParikrama', '#KartikMahotsav', '#VisheshDarshan'].includes(tag)
          ) || post.timestamp.includes('आरती') || post.timestamp.includes('राजभोग')
        );
      case 'सेवक मंडल':
        return isFollowing;
      case 'उर धरे':
        return isBookmarked;
      case 'धाम वार्ता':
        return (
          post.hashtags.some((tag) =>
            ['#DhamVarta', '#KartikMahotsav', '#BrajParikrama', '#VrindavanDham'].includes(tag)
          ) || post.id === 'post-5' || post.authorName.includes('वार्ता')
        );
      default:
        return true;
    }
  });

  const brajAtmosphere = getBrajAtmosphereLabel(istMins);
  const currentSankalpa = BRAJ_SANKALPA_GEMS[sankalpaIdx % BRAJ_SANKALPA_GEMS.length];

  const mandirStatus: Record<TempleId, LiveMandirSchedule> = {
    bihari: computeLiveMandirSchedule('bihari', istMins, istParts.month, isViewingToday, selectedPanchang),
    vallabh: computeLiveMandirSchedule('vallabh', istMins, istParts.month, isViewingToday, selectedPanchang),
    raman: computeLiveMandirSchedule('raman', istMins, istParts.month, isViewingToday, selectedPanchang),
    barsana: computeLiveMandirSchedule('barsana', istMins, istParts.month, isViewingToday, selectedPanchang),
  };
  const allMandirsList: LiveMandirSchedule[] = [
    mandirStatus.bihari,
    mandirStatus.vallabh,
    mandirStatus.raman,
    mandirStatus.barsana,
  ];
  const openMandirsList = allMandirsList.filter((m) => m.isOpen);
  const openMandirCount = openMandirsList.length;

  const isReaderTab =
    activeTab === 'padavali' ||
    activeTab === 'granthas' ||
    activeTab === 'stories' ||
    activeTab === 'rituals' ||
    activeTab === 'biographies' ||
    activeTab === 'places';

  return (
    <div
      className={`vrind-app-canvas min-h-screen w-full transition-colors duration-300 flex flex-col items-center ${isLowSpecMode ? 'low-spec' : ''}`}
    >
      {/* Authentic Apple Safari / iOS Top Loading Bar (0ms tactile feedback) */}
      <IOSTopProgressBar />

      {/* Full-Bleed FarmDirect-Style Top Announcement Marquee: visible on desktop/tablet; mobile shows clean live Prahar inside Hero */}
      <TopAnnouncementMarquee
        onSelectTab={handleTabSwitch}
        onOpenSaintsDirectory={() => setIsSaintsModalOpen(true)}
        streakDays={sadhana?.currentStreakDays ?? 1}
        isVisibleOnMobile={false}
      />

      {/* Sticky Solid Porcelain Header — consistently visible across mobile & desktop so navigation stays familiar everywhere */}
      <DynamicNotchNavbar
        activeTab={activeTab}
        activeSpecialView={specialView?.type || (activeGuideSlug ? 'guide' : null)}
        onSelectTab={handleTabSwitch}
        onNavigatePath={handleNavigatePath}
        isKnowledgeActive={Boolean(activeGuideSlug || specialView)}
        streakDays={sadhana?.currentStreakDays ?? 1}
        isPlayingAudio={isPlayingAudio}
        currentTrackTitle={currentPad?.titleDevanagari}
        onToggleAudio={handleTogglePlay}
        onOpenPlayer={handleFabClick}
        isLowSpec={isLowSpecMode}
        onToggleLowSpec={() => setIsLowSpecMode(!isLowSpecMode)}
        onOpenSearch={() => setIsSpotlightOpen(true)}
        onOpenSaved={() => setIsSavedLibraryOpen(true)}
        bookmarkCount={savedBookmarkCount}
        onOpenFocus={() => setIsFocusModalOpen(true)}
        sadhana={sadhana}
        onQuickJapa={incrementJapa}
        isVisibleOnMobile={true}
        hideOnScroll={isReadingChromeMode && !showChrome}
      />

      {/* Outer Adaptive Wrapper (overflow-x-clip keeps position:sticky smooth on Safari/WebKit) */}
      <div className={`w-full max-w-full overflow-x-clip md:max-w-6xl xl:max-w-[1440px] 2xl:max-w-[1680px] flex-1 relative px-3 sm:px-6 lg:px-8 2xl:px-12 ${isReaderTab ? 'pt-2 sm:pt-4 pb-24 md:pb-16' : 'pt-3 sm:pt-4 pb-10 md:pb-12'} box-border`}>
        {/* Main Tab Content */}
        <main className="w-full max-w-full">
          {/* Calm Non-Autoplay Reading Mode Ambience Prompt / Sacred Silence Banner (Client-only post-hydration) */}
          {isClientMounted &&
            musicSnap &&
            specialView?.type !== 'admin-music' &&
            specialView?.type !== 'music' &&
            (activeTab === 'padavali' ||
              activeTab === 'granthas' ||
              activeTab === 'rituals' ||
              activeTab === 'stories' ||
              activeTab === 'places' ||
              activeTab === 'biographies' ||
              specialView?.type === 'pad-page') && (
              <div className="mb-2 flex justify-center sm:justify-end">
                <Suspense fallback={null}>
                  <LazyReadingMusicPrompt
                    musicSnap={musicSnap}
                    onEnableMusic={async () => {
                      const { musicEngine } = await loadMusicEngine();
                      const ok = await musicEngine.enableReadingAmbienceFromGesture();
                      if (ok) {
                        setPlayerSheetView('music');
                        setShowPlayer(true);
                      }
                    }}
                    onAcceptSuggestion={async () => {
                      const { musicEngine } = await loadMusicEngine();
                      await musicEngine.acceptSuggestedMusic();
                    }}
                    onDismissPrompt={() => {
                      import('./audio/musicPreferences')
                        .then(({ updateMusicPreferences }) =>
                          updateMusicPreferences({ readingPromptDismissed: true })
                        )
                        .catch(() => {});
                    }}
                    onOpenMixer={() => {
                      setPlayerSheetView('music');
                      setPlayerSheetNonce((n) => n + 1);
                      setShowPlayer(true);
                    }}
                  />
                </Suspense>
              </div>
            )}

          {specialView?.type === 'admin-music' ? (
            <div className="w-full pb-28 md:pb-16">
              <Suspense fallback={<ReaderLoadingSkeleton />}>
                <LazyAdminMusicCmsView
                  onNavigateHome={() => handleNavigatePath('/')}
                  onOpenAuthModal={() => setIsAuthModalOpen(true)}
                />
              </Suspense>
            </div>
          ) : specialView?.type === 'music' ? (
            <div className="w-full pb-12 md:pb-8">
              <Suspense fallback={<ReaderLoadingSkeleton variant="music" />}>
                <MusicSanctuaryViewComp
                  initialAlbumSlug={specialView.albumSlug}
                  isNavVisible={showChrome}
                  onSelectAlbum={(slug: string | null) =>
                    handleNavigatePath(slug ? `/music/${encodeURIComponent(slug)}` : '/music')
                  }
                  onOpenPad={(slug: string) => handleNavigatePath(`/pad/${encodeURIComponent(slug)}`)}
                  onOpenGrantha={(granthaId: string) => handleSelectBook(granthaId)}
                  onNavigateHome={() => handleNavigatePath('/')}
                />
              </Suspense>
            </div>
          ) : specialView?.type === 'knowledge-base' ? (
            <div className="w-full pb-28 md:pb-16">
              <Suspense fallback={<ReaderLoadingSkeleton />}>
                <KnowledgeBaseHubViewComp
                  onNavigateHome={() => handleNavigatePath('/')}
                  onSelectGuide={(nextSlug: string) => handleNavigatePath(`/${nextSlug}`)}
                  onOpenGlossary={() => handleNavigatePath('/glossary')}
                  onOpenFestivals={() => handleNavigatePath('/festivals')}
                />
              </Suspense>
            </div>
          ) : specialView?.type === 'pustakalaya' ? (
            <div className="w-full pb-28 md:pb-16">
              <Suspense fallback={<ReaderLoadingSkeleton />}>
                <PustakalayaViewComp
                  onNavigateHome={() => handleNavigatePath('/')}
                  onNavigatePath={(p: string) => handleNavigatePath(p)}
                />
              </Suspense>
            </div>
          ) : specialView?.type === 'glossary' ? (
            <div className="w-full pb-28 md:pb-16">
              <Suspense fallback={<ReaderLoadingSkeleton />}>
                <GlossaryViewComp
                  initialTermSlug={specialView.slug}
                  onSelectTerm={(nextSlug: string | null) =>
                    handleNavigatePath(nextSlug ? `/glossary/${encodeURIComponent(nextSlug)}` : '/glossary')
                  }
                  onNavigateHome={() => handleNavigatePath('/')}
                  onOpenKnowledgeBase={() => handleNavigatePath('/knowledge-base')}
                  onNavigateSaint={(saintSlug: string) => {
                    setSpecialView(null);
                    handleSelectAuthor(saintSlug);
                  }}
                  onNavigateGrantha={(gSlug: string) => {
                    setSpecialView(null);
                    handleSelectBook(gSlug);
                  }}
                />
              </Suspense>
            </div>
          ) : specialView?.type === 'festivals' ? (
            <div className="w-full pb-28 md:pb-16">
              <Suspense fallback={<ReaderLoadingSkeleton />}>
                <FestivalGuideViewComp
                  initialFestivalSlug={specialView.slug}
                  onSelectFestival={(nextSlug: string | null) =>
                    handleNavigatePath(nextSlug ? `/festivals/${encodeURIComponent(nextSlug)}` : '/festivals')
                  }
                  onNavigateHome={() => handleNavigatePath('/')}
                  onOpenKnowledgeBase={() => handleNavigatePath('/knowledge-base')}
                />
              </Suspense>
            </div>
          ) : specialView?.type === 'ragas' ? (
            <div className="w-full pb-28 md:pb-16">
              <Suspense fallback={<ReaderLoadingSkeleton />}>
                <RagaDirectoryViewComp
                  initialRagaSlug={specialView.slug}
                  onSelectRaga={(nextSlug: string | null) =>
                    handleNavigatePath(nextSlug ? `/raga/${encodeURIComponent(nextSlug)}` : '/ragas')
                  }
                  onSelectPad={(slug: string, p?: SacredPad) => {
                    if (p) setCurrentPad(p);
                    handleNavigatePath(`/pad/${encodeURIComponent(slug)}`);
                  }}
                  onPlayPad={handlePlayPad}
                  onNavigateHome={() => handleNavigatePath('/')}
                  onOpenPadavali={() => handleTabSwitch('padavali')}
                />
              </Suspense>
            </div>
          ) : specialView?.type === 'themes' ? (
            <div className="w-full pb-28 md:pb-16">
              <Suspense fallback={<ReaderLoadingSkeleton />}>
                <ThemeHubViewComp
                  initialThemeSlug={specialView.slug}
                  onSelectTheme={(nextSlug: string | null) =>
                    handleNavigatePath(nextSlug ? `/theme/${encodeURIComponent(nextSlug)}` : '/themes')
                  }
                  onSelectPad={(slug: string, p?: SacredPad) => {
                    if (p) setCurrentPad(p);
                    handleNavigatePath(`/pad/${encodeURIComponent(slug)}`);
                  }}
                  onPlayPad={handlePlayPad}
                  onNavigateHome={() => handleNavigatePath('/')}
                  onOpenFestivals={() => handleNavigatePath('/festivals')}
                />
              </Suspense>
            </div>
          ) : specialView?.type === 'pad-page' ? (
            <div className="w-full pb-28 md:pb-16">
              <Suspense fallback={<ReaderLoadingSkeleton />}>
                <DedicatedPadReadingViewComp
                  padSlug={specialView.slug}
                  initialPad={
                    currentPad && (currentPad.slug === specialView.slug || currentPad.id === specialView.slug)
                      ? currentPad
                      : undefined
                  }
                  activePlayingPadId={currentPad?.id}
                  isPlayingAudio={isPlayingAudio}
                  isChromeVisible={showChrome}
                  isAudioDockOpen={showPlayer}
                  onSelectPad={(slug: string, p?: SacredPad) => {
                    if (p) setCurrentPad(p);
                    handleNavigatePath(`/pad/${encodeURIComponent(slug)}`);
                  }}
                  onPlayPad={handlePlayPad}
                  onOpenMusicHub={handleOpenMusicHub}
                  onOpenInReader={(p: SacredPad) => {
                    setCurrentPad(p);
                    setSpecialView(null);
                    setEntityLanding(undefined);

                    if (SacredDatabase.isEpicGrantha(p.collectionId)) {
                      const mapped = mapPadToEpicChapter(p.id);
                      if (mapped) {
                        setSelectedEpicGranthaId(mapped.grantha);
                        setSelectedEpicChapterId(mapped.chapter);
                        setSelectedEpicVerseId(mapped.verseId);
                      } else if (p.collectionId) {
                        setSelectedEpicGranthaId(p.collectionId);
                        if (p.chapterId) setSelectedEpicChapterId(p.chapterId);
                        setSelectedEpicVerseId(p.id);
                      }
                      setActiveTab('granthas');
                      if (typeof window !== 'undefined') {
                        try {
                          const u = new URL(window.location.href);
                          u.pathname = '/';
                          u.searchParams.set('tab', 'granthas');
                          if (p.collectionId) u.searchParams.set('grantha', p.collectionId);
                          window.history.pushState({}, '', u.toString());
                        } catch {}
                      }
                      return;
                    }

                    skipNextTopScrollRef.current = true;
                    if (typeof window !== 'undefined') {
                      try {
                        window.localStorage.setItem('vrind_reading_mode', 'continuous');
                      } catch {}
                    }
                    setSelectedAuthor(null);
                    setReaderSearchQuery('');
                    setSelectedPadavaliGranthaId(p.collectionId || 'all');
                    setContinuousHandoff({ pad: p, nonce: Date.now() });
                    setActiveTab('padavali');
                    if (typeof window !== 'undefined') {
                      try {
                        const u = new URL(window.location.href);
                        u.pathname = '/';
                        u.searchParams.set('tab', 'padavali');
                        if (p.collectionId && p.collectionId !== 'all') {
                          u.searchParams.set('grantha', p.collectionId);
                        } else {
                          u.searchParams.delete('grantha');
                        }
                        u.searchParams.set('pad', p.id);
                        window.history.pushState({}, '', u.toString());
                      } catch {}
                    }
                  }}
                  onNavigateGrantha={(gId: string) => {
                    setSpecialView(null);
                    handleSelectBook(gId);
                  }}
                  onNavigateSaint={(saintSlugOrName: string) => {
                    setSpecialView(null);
                    handleSelectAuthor(saintSlugOrName);
                  }}
                  onNavigateRaga={(rSlug: string) =>
                    handleNavigatePath(rSlug ? `/raga/${encodeURIComponent(rSlug)}` : '/ragas')
                  }
                  onNavigateHome={() => handleNavigatePath('/')}
                />
              </Suspense>
            </div>
          ) : activeGuideSlug ? (
            <div className="w-full pb-28 md:pb-16">
              <Suspense fallback={<ReaderLoadingSkeleton />}>
                <TopicalGuideViewComp
                  slug={activeGuideSlug}
                  onNavigateHome={() => handleNavigatePath('/')}
                  onSelectGuide={(nextSlug: string) => handleNavigatePath(`/${nextSlug}`)}
                  onOpenKnowledgeBase={() => handleNavigatePath('/knowledge-base')}
                />
              </Suspense>
            </div>
          ) : null}

          {/* Tab 1: Smaran (Dashboard) - Adaptive 3-Column on Desktop (xl:), 2-Column on Tablet, 1-Column on Mobile */}
          {!activeGuideSlug && !specialView && activeTab === 'smaran' && (
            <div
              className={`w-full pb-4 ${activeTab === 'smaran' ? 'block' : 'hidden'}`}
              style={{ display: activeTab === 'smaran' ? 'block' : 'none' }}
              aria-hidden={activeTab !== 'smaran'}
            >
              {/* Mobile Sanctuary Quick-Jump Rail (< md): Soft right-edge fade + optional Resume Last Read */}
              <div className="md:hidden -mx-1 px-1 mb-3 overflow-x-auto no-scrollbar [mask-image:linear-gradient(to_right,black_0,black_calc(100%-24px),transparent_100%)]">
                <div className="flex items-center gap-1.5 w-max pr-6 pb-0.5">
                  {[
                    ...(lastReadPad
                      ? [
                          {
                            label: `📖 जारी रखें: ${lastReadPad.title.slice(0, 14)}${lastReadPad.title.length > 14 ? '…' : ''}`,
                            onClick: () =>
                              lastProgress
                                ? handleResumeProgress(lastProgress)
                                : handleNavigatePath(`/pad/${encodeURIComponent(lastReadPad.slug)}`),
                            tone: 'bg-[#1C140D] text-[#FEF08A] font-bold',
                          },
                        ]
                      : []),
                    { label: 'महाग्रंथ · Epics', onClick: () => handleTabSwitch('granthas'), tone: 'bg-[#FEF08A] text-[#78350F] font-bold' },
                    { label: 'रसिक वाणी · Vani', onClick: () => handleTabSwitch('padavali'), tone: 'bg-white text-[#1C140D] border border-amber-900/10 font-semibold' },
                    { label: 'आरती व स्तोत्र', onClick: () => handleTabSwitch('rituals'), tone: 'bg-white text-[#1C140D] border border-amber-900/10 font-semibold' },
                    { label: 'दिव्य कथा', onClick: () => handleTabSwitch('stories'), tone: 'bg-white text-[#1C140D] border border-amber-900/10 font-semibold' },
                    { label: 'संत चरित्र', onClick: () => handleTabSwitch('biographies'), tone: 'bg-white text-[#1C140D] border border-amber-900/10 font-semibold' },
                    { label: 'ब्रज तीर्थ', onClick: () => handleTabSwitch('places'), tone: 'bg-white text-[#1C140D] border border-amber-900/10 font-semibold' },
                    { label: 'राग कोष', onClick: () => handleNavigatePath('/ragas'), tone: 'bg-white text-[#1C140D] border border-amber-900/10 font-semibold' },
                  ].map((pill) => (
                    <button
                      key={pill.label}
                      type="button"
                      onClick={pill.onClick}
                      className={`h-8 px-3 rounded-full text-[11.5px] font-serif whitespace-nowrap cursor-pointer active:scale-95 transition-colors shadow-2xs ${pill.tone}`}
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Daily Sadhana Sanctuary Hero Workstation (Unified Apple/Calm-Grade Station) */}
              <div className="mb-6">
                <SadhanaRingProgress
                  sadhana={sadhana}
                  mantraCountFormatted={mantraCountFormatted}
                  mantraCountDevanagari={mantraCountDevanagari}
                  malasDevanagari={malasDevanagari}
                  malasTargetDevanagari={malasTargetDevanagari}
                  beadInCurrentMala={beadInCurrentMala}
                  counterTick={counterTick}
                  handleTapBead={handleTapBead}
                  incrementJapa={incrementJapa}
                  dhyanaStillnessScore={dhyanaImpact?.metrics?.averageStillnessScore ?? 88}
                  isPlayingAudio={isPlayingAudio}
                  currentPad={currentPad}
                  onOpenPillar={(type) => setActivePillarModal(type)}
                  onToggleAudio={handleTogglePlay}
                  onOpenReader={() => handleTabSwitch('padavali')}
                  onOpenGuide={() => setIsGuideModalOpen(true)}
                  onOpenFocus={() => setIsFocusModalOpen(true)}
                  currentStreakDays={sadhana.currentStreakDays ?? 1}
                  lastReadPad={lastReadPad}
                  onResumeLastPad={
                    lastReadPad
                      ? () =>
                          lastProgress
                            ? handleResumeProgress(lastProgress)
                            : handleNavigatePath(`/pad/${encodeURIComponent(lastReadPad.slug)}`)
                      : undefined
                  }
                />
              </div>

              {/* Daily Contemplation & Dham Atmosphere Whisper Strip */}
              <div className="w-full bg-white rounded-[20px] squircle-card px-4 py-2.5 shadow-[0_2px_12px_rgba(24,24,27,0.025)] mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="w-8 h-8 rounded-[10px] bg-[#FAF6EE] flex items-center justify-center shrink-0">
                    <Heart className={`w-4 h-4 text-amber-700 ${isAffirmedSankalpa ? 'fill-amber-700' : 'fill-amber-700/15'} transition-colors`} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap text-[11px]">
                      <span className="font-laila font-bold text-amber-800">नित्य संकल्प</span>
                      <span className="text-[#71717A] truncate">• {currentSankalpa.source}</span>
                    </div>
                    <p className="font-serif font-bold text-xs sm:text-sm text-[#18181B] truncate">
                      {currentSankalpa.quote}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0 self-end sm:self-auto flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      setSankalpaIdx((idx) => (idx + 1) % BRAJ_SANKALPA_GEMS.length);
                      setIsAffirmedSankalpa(false);
                    }}
                    className="text-[11px] font-laila font-semibold text-neutral-600 hover:text-amber-900 transition-colors cursor-pointer"
                    title="अन्य रसिक संकल्प वचन देखें"
                  >
                    अन्य वचन ↻
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsAffirmedSankalpa(!isAffirmedSankalpa)}
                    className={`px-3 py-1 rounded-full text-[11px] font-laila font-bold transition-colors flex items-center gap-1 cursor-pointer ${
                      isAffirmedSankalpa
                        ? 'bg-amber-700 text-white'
                        : 'bg-[#FEF08A] hover:bg-[#FDE047] text-[#78350F]'
                    }`}
                  >
                    {isAffirmedSankalpa ? (
                      <>
                        <Check className="w-3 h-3" />
                        <span>संकल्प पूर्ण</span>
                      </>
                    ) : (
                      <span>संकल्प धारण</span>
                    )}
                  </button>

                  <span className="hidden md:inline-flex items-center gap-1.5 text-[11px] text-neutral-600 font-laila pl-2 border-l border-neutral-200">
                    <Sun className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>{brajAtmosphere}</span>
                  </span>
                </div>
              </div>

              {/* Section 1: Daily Temple Seva & Darshan Schedule (Concentric Geometry: 32/44px -> 20px Cards) */}
              <div id="daily-temple-seva-section" className="w-full bg-white rounded-[32px] sm:rounded-[44px] p-4 sm:p-5 space-y-3 sm:space-y-4 mb-6 shadow-[0_2px_16px_rgba(24,24,27,0.025)]">
                {/* Header with Real-Time Panchang Tithi */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1 sm:pb-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-serif font-bold text-lg sm:text-[22px] text-[#18181B] leading-tight">
                        Daily Temple Seva & Darshan
                      </h3>
                      <span className="text-[11px] sm:text-xs font-semibold text-amber-800 bg-amber-50 px-2.5 py-0.5 rounded-full font-mono">
                        {selectedPanchang.masaEnglish} {selectedPanchang.pakshaEnglish} {selectedPanchang.tithiNameEnglish}
                      </span>
                      {selectedPanchang.specialOccasionDevanagari && (
                        <span className="text-[11px] font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200/70 px-2.5 py-0.5 rounded-full font-laila">
                          ✦ {selectedPanchang.specialOccasionDevanagari}
                        </span>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-[#71717A] font-normal mt-1">
                      {isViewingToday
                        ? `Live IST timings across holy mandirs of Vrindavan & Barsana • ${selectedPanchang.masaDevanagari} ${selectedPanchang.pakshaDevanagari} ${selectedPanchang.tithiNameDevanagari} (${selectedPanchang.nakshatraDevanagari} नक्षत्र)`
                        : `Schedule preview for ${selectedPanchang.weekdayShort}, ${selectedPanchang.gregorianLabel} • ${selectedPanchang.masaDevanagari} ${selectedPanchang.pakshaDevanagari} ${selectedPanchang.tithiNameDevanagari}`}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleTabSwitch('feed')}
                    className="company-link text-xs sm:text-sm font-semibold text-amber-700 hover:text-amber-900 self-start sm:self-auto cursor-pointer"
                  >
                    <span>Darshan Gallery</span>
                    <span className="text-base leading-none">→</span>
                  </button>
                </div>

                {/* 7-Day Date & Tithi Strip */}
                <DateStrip
                  days={weekDays}
                  selectedDate={selectedDate}
                  onSelectDate={setManualSelectedDate}
                />

                {/* Interactive Temple Seva Filter Tabs inside Unified Concentric Pill Track */}
                <div
                  ref={templeFilterTrackRef}
                  className="relative flex items-center gap-1 p-1 rounded-full bg-[#F5EFE6]/85 w-full sm:w-fit overflow-x-auto no-scrollbar pr-4 sm:pr-1 [mask-image:linear-gradient(to_right,black_calc(100%-18px),transparent)] sm:[mask-image:none]"
                >
                  {/* Dynamic Elastic Sliding Indicator Pill */}
                  {templePillStyle.ready && (
                    <span
                      aria-hidden="true"
                      className="absolute top-1 bottom-1 rounded-full bg-[#1C140D] shadow-[0_2px_8px_rgba(28,20,13,0.16)] pointer-events-none transition-[transform,width] duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[transform,width]"
                      style={{
                        transform: `translate3d(${templePillStyle.left}px, 0, 0)`,
                        width: `${templePillStyle.width}px`,
                        left: 0,
                      }}
                    />
                  )}

                  <button
                    ref={setTempleFilterRef('all')}
                    type="button"
                    onClick={() => setTempleFilter('all')}
                    className={`relative z-10 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors duration-200 cursor-pointer select-none active:scale-95 ${
                      templeFilter === 'all'
                        ? templePillStyle.ready
                          ? 'text-[#FFFDF9] font-bold vrind-on-obsidian'
                          : 'bg-[#1C140D] text-[#FFFDF9] font-bold vrind-on-obsidian'
                        : 'text-[#5C4B3B] hover:text-[#1C140D]'
                    }`}
                  >
                    <span className="sm:hidden">All (4)</span>
                    <span className="hidden sm:inline">All Mandirs (4)</span>
                  </button>
                  <button
                    ref={setTempleFilterRef('open')}
                    type="button"
                    onClick={() => setTempleFilter('open')}
                    className={`relative z-10 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors duration-200 cursor-pointer select-none active:scale-95 ${
                      templeFilter === 'open'
                        ? templePillStyle.ready
                          ? 'text-[#FFFDF9] font-bold vrind-on-obsidian'
                          : 'bg-[#1C140D] text-[#FFFDF9] font-bold vrind-on-obsidian'
                        : 'text-[#5C4B3B] hover:text-[#1C140D]'
                    }`}
                  >
                    <span className="sm:hidden">Open ({openMandirCount})</span>
                    <span className="hidden sm:inline">Doors Open ({openMandirCount})</span>
                  </button>
                  <button
                    ref={setTempleFilterRef('rajbhog')}
                    type="button"
                    onClick={() => setTempleFilter('rajbhog')}
                    className={`relative z-10 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors duration-200 cursor-pointer select-none active:scale-95 ${
                      templeFilter === 'rajbhog'
                        ? templePillStyle.ready
                          ? 'text-[#FFFDF9] font-bold vrind-on-obsidian'
                          : 'bg-[#1C140D] text-[#FFFDF9] font-bold vrind-on-obsidian'
                        : 'text-[#5C4B3B] hover:text-[#1C140D]'
                    }`}
                  >
                    <span className="sm:hidden">Rajbhog</span>
                    <span className="hidden sm:inline">Rajbhog Darshan (2)</span>
                  </button>
                  <button
                    ref={setTempleFilterRef('evening')}
                    type="button"
                    onClick={() => setTempleFilter('evening')}
                    className={`relative z-10 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors duration-200 cursor-pointer select-none active:scale-95 ${
                      templeFilter === 'evening'
                        ? templePillStyle.ready
                          ? 'text-[#FFFDF9] font-bold vrind-on-obsidian'
                          : 'bg-[#1C140D] text-[#FFFDF9] font-bold vrind-on-obsidian'
                        : 'text-[#5C4B3B] hover:text-[#1C140D]'
                    }`}
                  >
                    <span className="sm:hidden">Sandhya</span>
                    <span className="hidden sm:inline">Sandhya &amp; Shayana (2)</span>
                  </button>
                </div>

                {/* Seva Timeline Cards: Swipeable Horizontal Carousel on Mobile (< md), Split Hero + 3-col Grid on Desktop */}
                <div className="pt-1">
                  {templeFilter === 'all' && (
                    <>
                      {/* Mobile Horizontal Snap Carousel with Peek Next Card */}
                      <div className="flex md:hidden items-stretch gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar -mx-2 px-2 pb-1">
                        {([mandirStatus.bihari, mandirStatus.vallabh, mandirStatus.raman, mandirStatus.barsana] as LiveMandirSchedule[]).map((m) => (
                          <div key={`mob-${m.templeId}`} className="w-[78vw] max-w-[300px] shrink-0 snap-start flex">
                            <NityaSevaCard
                              templeName={m.templeName}
                              sevaTitle={m.sevaTitleEnglish}
                              sevaTitleDevanagari={m.sevaTitleDevanagari}
                              praharLabel={m.praharLabel}
                              time={m.timeRangeLabel}
                              statusType={m.statusType}
                              countdownLabel={m.countdownLabel}
                              imageUrl={m.imageUrl}
                              indexNumber={m.indexNumber}
                              seamless={false}
                              onOpen={() => handleTabSwitch(m.templeId === 'vallabh' ? 'padavali' : 'feed')}
                            />
                          </div>
                        ))}
                      </div>

                      {/* Desktop Split Showcase */}
                      <div className="hidden md:block space-y-3.5">
                        <NityaSevaCard
                          templeName={mandirStatus.bihari.templeName}
                          sevaTitle={mandirStatus.bihari.sevaTitleEnglish}
                          sevaTitleDevanagari={mandirStatus.bihari.sevaTitleDevanagari}
                          praharLabel={mandirStatus.bihari.praharLabel}
                          time={mandirStatus.bihari.timeRangeLabel}
                          statusType={mandirStatus.bihari.statusType}
                          countdownLabel={mandirStatus.bihari.countdownLabel}
                          imageUrl={mandirStatus.bihari.imageUrl}
                          isHero={true}
                          indexNumber={mandirStatus.bihari.indexNumber}
                          seamless={false}
                          onOpen={() => handleTabSwitch('feed')}
                        />

                        <div className="grid grid-cols-3 gap-3.5">
                          {([mandirStatus.vallabh, mandirStatus.raman, mandirStatus.barsana] as LiveMandirSchedule[]).map((m) => (
                            <NityaSevaCard
                              key={m.templeId}
                              templeName={m.templeName}
                              sevaTitle={m.sevaTitleEnglish}
                              sevaTitleDevanagari={m.sevaTitleDevanagari}
                              praharLabel={m.praharLabel}
                              time={m.timeRangeLabel}
                              statusType={m.statusType}
                              countdownLabel={m.countdownLabel}
                              imageUrl={m.imageUrl}
                              indexNumber={m.indexNumber}
                              seamless={false}
                              onOpen={() => handleTabSwitch(m.templeId === 'vallabh' ? 'padavali' : 'feed')}
                            />
                          ))}
                        </div>
                      </div>
                    </>
                  )}

                  {templeFilter === 'open' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {openMandirsList.map((m) => (
                        <NityaSevaCard
                          key={m.templeId}
                          templeName={m.templeName}
                          sevaTitle={m.sevaTitleEnglish}
                          sevaTitleDevanagari={m.sevaTitleDevanagari}
                          praharLabel={m.praharLabel}
                          time={m.timeRangeLabel}
                          statusType={m.statusType}
                          countdownLabel={m.countdownLabel}
                          imageUrl={m.imageUrl}
                          isHero={openMandirCount === 1}
                          indexNumber={m.indexNumber}
                          seamless={false}
                          onOpen={() => handleTabSwitch(m.templeId === 'vallabh' ? 'padavali' : 'feed')}
                        />
                      ))}
                      {openMandirCount === 0 && (
                        <div className="col-span-full p-8 text-center rounded-[20px] border border-amber-900/10 bg-[#FAF8F3] text-amber-950 font-laila space-y-2">
                          <div className="font-bold text-base">
                            {isViewingToday
                              ? 'अभी श्री धाम मंदिरों में विश्राम / शयन सेवा समय है'
                              : `${selectedPanchang.gregorianLabel} • नित्य दर्शन विश्राम सारणी`}
                          </div>
                          <div className="text-xs text-neutral-600">
                            {isViewingToday
                              ? 'प्रातः मंगला आरती से पुनः दर्शन खुलते हैं — तब तक आप रसिक वाणी व अष्टयाम स्मरण कर सकते हैं।'
                              : 'ऊपर All Sacred Mandirs चुनकर इस तिथि के सभी मंदिरों की दर्शन समय-सारणी देखें।'}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {templeFilter === 'rajbhog' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {([mandirStatus.vallabh, mandirStatus.bihari] as LiveMandirSchedule[]).map((m) => (
                        <NityaSevaCard
                          key={m.templeId}
                          templeName={m.templeName}
                          sevaTitle={m.sevaTitleEnglish}
                          sevaTitleDevanagari={m.sevaTitleDevanagari}
                          praharLabel={m.praharLabel}
                          time={m.timeRangeLabel}
                          statusType={m.statusType}
                          countdownLabel={m.countdownLabel}
                          imageUrl={m.imageUrl}
                          indexNumber={m.indexNumber}
                          seamless={false}
                          onOpen={() => handleTabSwitch(m.templeId === 'vallabh' ? 'padavali' : 'feed')}
                        />
                      ))}
                    </div>
                  )}

                  {templeFilter === 'evening' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {([mandirStatus.raman, mandirStatus.barsana] as LiveMandirSchedule[]).map((m) => (
                        <NityaSevaCard
                          key={m.templeId}
                          templeName={m.templeName}
                          sevaTitle={m.sevaTitleEnglish}
                          sevaTitleDevanagari={m.sevaTitleDevanagari}
                          praharLabel={m.praharLabel}
                          time={m.timeRangeLabel}
                          statusType={m.statusType}
                          countdownLabel={m.countdownLabel}
                          imageUrl={m.imageUrl}
                          indexNumber={m.indexNumber}
                          seamless={false}
                          onOpen={() => handleTabSwitch('feed')}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Section 2: Dedicated Categories Row (Distributed: Books, Authors, Relations) */}
              <CategoriesRow
                onSelectBook={handleSelectBook}
                onSelectAuthor={handleSelectAuthor}
                onSelectRelation={handleSelectRelation}
                onOpenSaintsDirectory={() => setIsSaintsModalOpen(true)}
              />

              {/* Section 2.5: Sacred Sanatan Portals (Rituals, Stories, Biographies, Tirthas) */}
              <Suspense fallback={null}>
                <SacredSectionsBannerComp
                  onSelectTab={handleTabSwitch}
                  onSelectAuthor={handleSelectAuthor}
                />
              </Suspense>

              {/* Section 2.6: Published Sacred Studio Music Albums Showcase */}
              <Suspense fallback={null}>
                <HomeMusicAlbumsShelfComp onOpenMusicHub={handleOpenMusicHub} />
              </Suspense>

              {/* Section 2.7: FarmDirect 14-Bot Interactive Avatar Fleet */}
              {isClientMounted && (
                <Suspense fallback={null}>
                  <LazyBotFleetSection />
                </Suspense>
              )}

              {/* Section 2.8: Kinetic Living Sanctuary (GLSL Optical Carousel, Bouncing Bindu,
                  Clip-Path Bento Reel, 24h Rotary Ashtayama & Live 4-Mandir IST Dial, Velocity Train,
                  Spring-Travelling Lalita/Vishakha Duo, & Morph Pill Command Menu) */}
              {isClientMounted && (
                <Suspense fallback={null}>
                  <LazyKineticSanctuary
                    onSelectTab={handleTabSwitch}
                    onSelectBook={handleSelectBook}
                    hasAudioDock={showPlayer}
                  />
                </Suspense>
              )}

              {/* Section 3: Sacred Contemplation & Sanctuary Streams Deck (Pure White & Off-White) */}
              <div id="sanctuary-streams-section" className="w-full bg-white rounded-[32px] p-6 sm:p-7 space-y-4 mb-6">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-600 shrink-0" />
                      <h3 className="font-serif font-bold text-lg sm:text-xl text-[#18181B] leading-tight">
                        Sacred Contemplation & Sanctuary Streams
                      </h3>
                      <span className="text-xs font-semibold text-amber-800 bg-amber-50 px-2.5 py-0.5 rounded-full font-mono">
                        {todayPanchang.masaDevanagari} भाव • {todayPanchang.masaEnglish}
                      </span>
                    </div>
                    <p className="text-xs text-[#71717A] font-normal mt-1">
                      Immerse in the 24-hour Ashtayama cycle, sacred pad recordings, and dhyana stillness.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleTabSwitch('padavali')}
                    className="company-link text-xs sm:text-sm font-semibold text-amber-700 hover:text-amber-900 self-start sm:self-auto cursor-pointer"
                  >
                    <span>Scripture Reader</span>
                    <span className="text-base leading-none">→</span>
                  </button>
                </div>

                {/* 3-Stream Segmented Switcher with Elastic Sunlit-Gold Sliding Pill */}
                <div className="w-full flex justify-center">
                  <div className="relative w-full max-w-xl grid grid-cols-3 p-1 bg-[#FAF6EE] rounded-full">
                    {/* Dynamic Elastic Sliding Indicator Bar */}
                    <span
                      aria-hidden="true"
                      className="absolute top-1 bottom-1 rounded-full bg-[#FEF08A] pointer-events-none transition-transform duration-[380ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
                      style={{
                        width: 'calc((100% - 8px) / 3)',
                        left: '4px',
                        transform: `translateX(${activeSanctuaryStream === 'ashtayama' ? 0 : activeSanctuaryStream === 'audio' ? 100 : 200}%)`,
                      }}
                    />

                    <button
                      type="button"
                      onClick={() => setActiveSanctuaryStream('ashtayama')}
                      className={`relative z-10 py-2 px-3 rounded-full text-xs font-semibold transition-colors duration-200 cursor-pointer select-none flex items-center justify-center gap-1.5 ${
                        activeSanctuaryStream === 'ashtayama'
                          ? 'text-[#18181B] font-bold vrind-on-gold'
                          : 'text-[#71717A] hover:text-[#18181B]'
                      }`}
                    >
                      <Sun className={`w-3.5 h-3.5 shrink-0 transition-colors ${activeSanctuaryStream === 'ashtayama' ? 'text-[#B45309]' : 'text-[#71717A]'}`} />
                      <span className="truncate">Ashtayama 8-Watch</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveSanctuaryStream('audio')}
                      className={`relative z-10 py-2 px-3 rounded-full text-xs font-semibold transition-colors duration-200 cursor-pointer select-none flex items-center justify-center gap-1.5 ${
                        activeSanctuaryStream === 'audio'
                          ? 'text-[#18181B] font-bold vrind-on-gold'
                          : 'text-[#71717A] hover:text-[#18181B]'
                      }`}
                    >
                      <Radio className={`w-3.5 h-3.5 shrink-0 transition-colors ${activeSanctuaryStream === 'audio' ? 'text-[#B45309]' : 'text-[#71717A]'}`} />
                      <span className="truncate">Featured Shravan</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveSanctuaryStream('dhyana')}
                      className={`relative z-10 py-2 px-3 rounded-full text-xs font-semibold transition-colors duration-200 cursor-pointer select-none flex items-center justify-center gap-1.5 ${
                        activeSanctuaryStream === 'dhyana'
                          ? 'text-[#18181B] font-bold vrind-on-gold'
                          : 'text-[#71717A] hover:text-[#18181B]'
                      }`}
                    >
                      <Sparkles className={`w-3.5 h-3.5 shrink-0 transition-colors ${activeSanctuaryStream === 'dhyana' ? 'text-[#B45309]' : 'text-[#71717A]'}`} />
                      <span className="truncate">Dhyāna Sanctuary</span>
                    </button>
                  </div>
                </div>

                {/* Stream Content 1: Ashtayama Timeline */}
                {activeSanctuaryStream === 'ashtayama' && (
                  <AshtayamaTimelineDeck onExplorePrahar={() => handleTabSwitch('padavali')} />
                )}

                {/* Stream Content 2: Featured Audio Deck */}
                {activeSanctuaryStream === 'audio' && (
                  <div className="space-y-3 pt-1">
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => handlePlayPad(featuredPad)}
                      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && handlePlayPad(featuredPad)}
                      className="w-full bg-[#FAF9F5] hover:bg-[#FEFCE8] rounded-[22px] p-3.5 sm:p-4 flex items-center justify-between gap-3 sm:gap-4 transition-colors cursor-pointer select-none"
                    >
                      <div className="flex items-center gap-3.5 sm:gap-4 flex-1 min-w-0">
                        {/* Featured Pad Artwork Slot */}
                        <div className="w-16 h-16 sm:w-20 sm:h-20 shrink-0">
                          <ArtworkGraphicSlot
                            src="/assets/darshan/barsana-radhavallabh-jhanki.webp"
                            alt="श्री राधावल्लभ लाल पद श्रवण"
                            aspectRatio="square"
                            theme="amber"
                            placeholderLabel="पद आवरण"
                            placeholderCategory="music"
                            roundedClassName="rounded-[18px]"
                          />
                        </div>

                        <div className="flex flex-col min-w-0 flex-1 justify-center">
                          <div className="flex items-center justify-between gap-2 mb-0.5">
                            <span className="text-[11px] sm:text-xs font-bold text-amber-700 uppercase tracking-wider truncate">
                              {featuredPad?.titleEnglish || 'SHRI HIT CHAURASI'} • PAD 01
                            </span>
                            <div className="sm:hidden">
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800">
                                {isPlayingAudio ? 'PLAYING' : 'AUDIO'}
                              </span>
                            </div>
                          </div>

                          <h4 className="font-serif font-bold text-base sm:text-lg text-[#18181B] leading-tight truncate">
                            {featuredPad?.titleDevanagari || 'जोई जोई प्यारो करे सोई मोहि भावै'}
                          </h4>

                          <div className="flex items-center gap-1.5 text-xs text-[#71717A] mt-1 overflow-hidden whitespace-nowrap font-medium">
                            <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                            <span className="truncate">
                              By {featuredPad?.author || 'श्री हित हरिवंश महाप्रभु'} • Eternal Nikunj Ras
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col items-end justify-between shrink-0 self-stretch py-0.5 pl-2">
                        <div className="hidden sm:flex items-center gap-2">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            isPlayingAudio
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-neutral-100 text-neutral-600'
                          }`}>
                            {isPlayingAudio ? 'NOW STREAMING' : 'READY TO PLAY'}
                          </span>
                          <ExternalLink className="w-3.5 h-3.5 text-neutral-400 hover:text-neutral-600" />
                        </div>

                        <div className="flex items-center gap-2 mt-auto font-mono text-xs sm:text-sm font-semibold text-[#18181B]">
                          <div className="flex items-center gap-1">
                            <span className={`w-1 h-3 rounded-full bg-amber-600 ${isPlayingAudio ? 'animate-pulse' : 'opacity-40'}`} />
                            <span className={`w-1 h-4 rounded-full bg-amber-600 ${isPlayingAudio ? 'animate-bounce' : 'opacity-40'}`} />
                            <span className={`w-1 h-2 rounded-full bg-amber-600 ${isPlayingAudio ? 'animate-pulse' : 'opacity-40'}`} />
                          </div>
                          <span>{isPlayingAudio ? '03:45 / 08:30' : '08:30 Mins'}</span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handlePlayPad(featuredPad)}
                      className="w-full py-3 rounded-full bg-[#FEF08A] hover:bg-[#FDE047] text-[#78350F] text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <Radio className="w-4 h-4 text-amber-700" />
                      <span>{isPlayingAudio ? 'Pause Sacred Audio' : 'Listen Now (श्रवण करें)'}</span>
                    </button>
                  </div>
                )}

                {/* Stream Content 3: Dhyāna Focus Room */}
                {activeSanctuaryStream === 'dhyana' && (
                  <div className="space-y-3 pt-1">
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setIsFocusModalOpen(true)}
                      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setIsFocusModalOpen(true)}
                      className="w-full bg-[#FAF9F5] hover:bg-[#FEFCE8] rounded-[22px] p-3.5 sm:p-4 flex items-center justify-between gap-3 sm:gap-4 transition-colors cursor-pointer select-none"
                    >
                      <div className="flex items-center gap-3.5 sm:gap-4 flex-1 min-w-0">
                        {/* Dhyana Atmosphere Graphic Slot */}
                        <div className="w-16 h-16 sm:w-20 sm:h-20 shrink-0">
                          <ArtworkGraphicSlot
                            src="/assets/temples/aarti-lamp.webp"
                            alt="गहन ध्यान व शांत तानपूरा नाद"
                            aspectRatio="square"
                            theme="sky"
                            placeholderLabel="ध्यान वातावरण"
                            placeholderCategory="general"
                            roundedClassName="rounded-[18px]"
                          />
                        </div>
                        <div className="flex flex-col min-w-0 flex-1 justify-center">
                          <span className="text-[11px] sm:text-xs font-bold text-[#0284C7] uppercase tracking-wider truncate mb-0.5 font-mono">
                            गहन ध्यान कक्ष • PRANAYAMA SANCTUARY
                          </span>
                          <h4 className="font-serif font-bold text-base sm:text-lg text-[#18181B] leading-tight truncate">
                            गहन ध्यान एवं शांत तानपूरा नाद साधना
                          </h4>
                          <div className="flex items-center gap-1.5 text-xs text-[#71717A] mt-1 overflow-hidden whitespace-nowrap font-medium">
                            <Sparkles className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                            <span className="truncate">
                              श्वास-प्रश्वास तालबद्ध प्राणायाम • १०८Hz तानपूरा ध्यान
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col items-end justify-between shrink-0 self-stretch py-0.5 pl-2">
                        <div className="hidden sm:flex items-center gap-2">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-sky-50 text-sky-700">
                            SANCTUARY OPEN
                          </span>
                          <ExternalLink className="w-3.5 h-3.5 text-neutral-400 hover:text-neutral-600" />
                        </div>
                        <div className="text-xs sm:text-sm font-semibold text-[#0284C7] font-mono mt-auto">
                          Session: 12 Mins
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsFocusModalOpen(true)}
                      className="w-full py-3 rounded-full bg-[#FEF08A] hover:bg-[#FDE047] text-[#78350F] text-xs font-bold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4 text-amber-700" />
                      <span>Enter Sanctuary (ध्यान कक्ष)</span>
                      <span>→</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Tab 2: Sanatan Mahagranth Parayana (Piece-by-Piece Streaming Reader for Epics) */}
          {!activeGuideSlug && !specialView && activeTab === 'granthas' && (
            <div className="w-full">
              <Suspense fallback={<ReaderLoadingSkeleton />}>
                <MahagranthReaderComp
                  isActiveTab={activeTab === 'granthas'}
                  isChromeVisible={showChrome}
                  initialGranthaId={selectedEpicGranthaId}
                  initialChapterId={selectedEpicChapterId}
                  initialVerseId={selectedEpicVerseId}
                  onSelectGrantha={(gId) => {
                    setSelectedEpicGranthaId(gId);
                    if (typeof window !== 'undefined') {
                      try {
                        const isPath = window.location.hostname.includes('path.') || window.location.pathname.startsWith('/grantha/');
                        if (!isPath) {
                          const url = new URL(window.location.href);
                          url.searchParams.set('tab', 'granthas');
                          url.searchParams.set('grantha', gId);
                          window.history.replaceState({}, '', url.toString());
                        }
                      } catch {}
                    }
                  }}
                  onSwitchToPadavali={() => handleTabSwitch('padavali')}
                  onOpenSearch={() => setIsSpotlightOpen(true)}
                />
                <LazySectionBotCompanion
                  agentId="subal"
                  className="mt-5"
                  heading="Subal Sakha • Mahagranth Parayana Guide"
                  subtitle="Explore chapter structure and verse meanings across Ramcharitmanas, Bhagavatam & Gita"
                  quickPrompts={['Summarize Sundarkand key message', 'Open Bhagavad Gita chapters']}
                />
              </Suspense>
            </div>
          )}

          {/* Tab 3: Sacred Padavali & Chhand Sanctuary */}
          {!activeGuideSlug && !specialView && activeTab === 'padavali' && (
            <div className="w-full">
              <Suspense fallback={<ReaderLoadingSkeleton />}>
                <PadavaliReaderComp
                  isActiveTab={activeTab === 'padavali'}
                  isChromeVisible={showChrome}
                  isAudioDockOpen={showPlayer}
                  onPlayPad={handlePlayPad}
                  activePlayingPadId={currentPad?.id}
                  isPlaying={isPlayingAudio}
                  selectedGranthaId={selectedPadavaliGranthaId}
                  onSelectGranthaId={handleReaderSelectGranthaId}
                  onSelectPad={setCurrentPad}
                  selectedSearchQuery={readerSearchQuery}
                  selectedAuthor={selectedAuthor}
                  onSelectAuthor={setSelectedAuthor}
                  selectedPadId={currentPad?.id}
                  entityLanding={entityLanding}
                  continuousHandoff={continuousHandoff}
                  onOpenPadPage={handleReaderOpenPadPage}
                  initialPadId={
                    initialPadId ||
                    initialRoute.pad ||
                    (typeof window !== 'undefined'
                      ? safeDecodeDeep(new URLSearchParams(window.location.search).get('pad') || '') || undefined
                      : undefined)
                  }
                  onSwitchToMahagranth={handleSwitchToMahagranth}
                  onOpenSearch={handleOpenSpotlight}
                  onOpenMusicHub={handleOpenMusicHub}
                />
                <LazySectionBotCompanion
                  agentId="tungavidya"
                  className="mt-5"
                  heading="Tungavidya Sakhi • Rasik Padavali & Verse Scout"
                  subtitle="Search across 11,832 Rasik padas, Raga raginis, or Braj vocabulary"
                  quickPrompts={['Show Hit Chaurasi Pad 1', 'Which Raga is sung in Sandhya Aarti?']}
                />
              </Suspense>
            </div>
          )}

          {/* Tab 4: Devotional Darshan Feed */}
          {!activeGuideSlug && !specialView && activeTab === 'feed' && (
            <div className="w-full pt-1 pb-48 md:pb-28">
              <div className="w-full md:flex md:items-start gap-6">
                {/* Main Feed Column (Fluid flex-1 adapts dynamically as right Panchang sidebar expands/shrinks) */}
                <div className={`min-w-0 w-full md:flex-1 space-y-4 ${isFeedSidebarCollapsed ? 'max-w-3xl mx-auto' : ''}`}>
                  {/* Nitya Darshan Photo Strip: 1-row story strip on mobile (< sm), 6x2 gallery grid on sm+ */}
                  <div className="bg-white rounded-[20px] sm:rounded-[24px] p-2.5 sm:p-3 shadow-[0_2px_12px_rgba(24,24,27,0.025)] mb-2 sm:mb-3 space-y-2">
                    <div className="flex items-center justify-between gap-2 px-1">
                      <h2 className="font-rozha text-base sm:text-xl text-[#1C1611] truncate">
                        श्री वृन्दावन नित्य संदर्शन गैलरी
                      </h2>
                      <button
                        type="button"
                        onClick={() => setFeedLightboxIndex(0)}
                        aria-label="संपूर्ण नित्य दर्शन गैलरी पूर्ण स्क्रीन में देखें"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FEF08A] hover:bg-[#FDE047] text-[#78350F] text-[11px] font-laila font-bold transition-colors cursor-pointer shrink-0"
                      >
                        <Maximize2 className="w-3 h-3" />
                        <span>{SACRED_FEED_POSTS.length} पूर्ण दर्शन</span>
                      </button>
                    </div>
                    <div className="flex sm:grid sm:grid-cols-6 gap-2 overflow-x-auto no-scrollbar pb-0.5 sm:pb-0 snap-x">
                      {SACRED_FEED_POSTS.slice(0, 12).map((p, thumbIdx) => (
                        <button
                          key={`thumb-${p.id}`}
                          type="button"
                          onClick={() => setFeedLightboxIndex(thumbIdx)}
                          aria-label={`पूर्ण स्क्रीन दर्शन देखें: ${p.authorName}`}
                          className="group shrink-0 w-16 h-16 sm:w-auto sm:h-auto block rounded-[10px] sm:rounded-[12px] overflow-hidden aspect-square bg-[#EFE7D8] snap-start cursor-zoom-in"
                        >
                          <img
                            src={toThumbAssetUrl(p.imageUrl)}
                            alt={p.imageAlt}
                            className="w-full h-full object-cover object-[center_20%]"
                            loading={thumbIdx < 4 ? 'eager' : 'lazy'}
                            decoding="async"
                          />
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Horizontal Braj Filter Tabs: Smoothly scrollable with Elastic Sliding Pill */}
                  <div
                    ref={feedTabTrackRef}
                    className="relative flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-nowrap text-[13.5px] text-[#71717A] px-2 py-1.5 mb-2 bg-[#FAF6EE] rounded-full"
                  >
                    {/* Dynamic Elastic Sliding Indicator Bar */}
                    {feedPillStyle.ready && (
                      <span
                        aria-hidden="true"
                        className="absolute top-1.5 bottom-1.5 rounded-full bg-[#FEF08A] pointer-events-none transition-[transform,width] duration-[340ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[transform,width]"
                        style={{
                          transform: `translate3d(${feedPillStyle.left}px, 0, 0)`,
                          width: `${feedPillStyle.width}px`,
                          left: 0,
                        }}
                      />
                    )}

                    {SacredDatabase.getFeedTabs().map((tab) => {
                      const isActive = activeFeedTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          ref={setFeedTabRef(tab.id)}
                          type="button"
                          onClick={() => setActiveFeedTab(tab.id)}
                          className={`relative z-10 px-3 sm:px-3.5 py-1.5 rounded-full whitespace-nowrap transition-colors duration-200 cursor-pointer shrink-0 text-xs sm:text-[13px] ${
                            isActive
                              ? feedPillStyle.ready
                                ? 'text-[#422006] font-bold vrind-on-gold'
                                : 'bg-[#FEF08A] text-[#422006] font-bold vrind-on-gold'
                              : 'text-[#71717A] hover:text-[#18181B]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Filtered Devotional Feed Cards */}
                  <div className="space-y-4">
                    {filteredFeedPosts.length > 0 ? (
                      <Suspense fallback={<ReaderLoadingSkeleton />}>
                        {filteredFeedPosts.map((post) => {
                          const postSlideIdx = Math.max(
                            0,
                            SACRED_FEED_POSTS.findIndex((item) => item.id === post.id)
                          );
                          return (
                            <div key={post.id} id={`feed-post-${post.id}`}>
                              <LazyFeedCard
                                post={post}
                                onExpandImage={() => setFeedLightboxIndex(postSlideIdx)}
                              />
                            </div>
                          );
                        })}
                      </Suspense>
                    ) : (
                      <div className="bg-white rounded-[24px] p-8 text-center">
                        <div className="w-12 h-12 rounded-full bg-amber-50 flex items-center justify-center mx-auto mb-3">
                          <Heart className="w-6 h-6 text-amber-600" />
                        </div>
                        <h4 className="font-serif font-bold text-base text-[#18181B] mb-1">
                          {activeFeedTab === 'सेवक मंडल'
                            ? 'No Followed Temples Yet'
                            : activeFeedTab === 'उर धरे'
                            ? 'No Saved Darshan Yet'
                            : 'No darshan available in this stream'}
                        </h4>
                        <p className="text-xs text-[#71717A] max-w-sm mx-auto mb-4 leading-relaxed font-normal">
                          {activeFeedTab === 'सेवक मंडल'
                            ? "Click 'Follow' on any temple card to receive their live darshan and festival updates directly in your feed."
                            : activeFeedTab === 'उर धरे'
                            ? "Tap the bookmark icon on any darshan card to save divine moments to your personal sanctuary."
                            : 'Explore special darshan and festival highlights in the main feed.'}
                        </p>
                        <button
                          type="button"
                          onClick={() => setActiveFeedTab('विशेष दर्शन')}
                          className="px-5 py-2.5 rounded-full bg-[#FEF08A] hover:bg-[#FDE047] text-[#78350F] text-xs font-bold transition-colors cursor-pointer"
                        >
                          Explore Special Darshan →
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Sidebar on Tablet & Desktop (Expandable / Shrinkable Relative Panel) */}
                <aside
                  aria-label="Vrindavan Dham Calendar Sidebar"
                  className={`hidden md:block shrink-0 sticky top-20 sm:top-24 self-start transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isFeedSidebarCollapsed ? 'w-12' : 'w-[clamp(260px,30%,350px)]'
                  }`}
                >
                  {isFeedSidebarCollapsed ? (
                    <div className="bg-white rounded-[24px] py-3 border border-neutral-200/80 shadow-[0_4px_24px_rgba(0,0,0,0.03)] flex flex-col items-center gap-3">
                      <button
                        type="button"
                        onClick={toggleFeedSidebar}
                        aria-expanded="false"
                        aria-label="पंचांग पैनल खोलें (Expand Calendar Sidebar)"
                        title="पंचांग पैनल खोलें"
                        className="w-8 h-8 rounded-full bg-[#FEF08A] hover:bg-[#FDE047] text-[#1C140D] flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <PanelRightOpen className="w-4 h-4" />
                      </button>
                      <span className="text-[11px] font-mono font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-full">
                        {todayPanchang.istDay}
                      </span>
                      <span
                        className="text-[11px] font-laila font-semibold text-neutral-500 select-none tracking-wider py-1"
                        style={{ writingMode: 'vertical-rl' }}
                      >
                        {todayPanchang.masaDevanagari} पंचांग
                      </span>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="bg-white rounded-[24px] p-5 border border-neutral-200/80 shadow-[0_4px_24px_rgba(0,0,0,0.03)]">
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                          <h3 className="font-serif font-bold text-sm text-[#18181B] flex items-center gap-2 min-w-0">
                            <span className="truncate">Vrindavan Dham Calendar (पंचांग)</span>
                          </h3>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              data-ssr-today-date="true"
                              suppressHydrationWarning
                              className="text-[10px] bg-amber-50 text-amber-700 px-2 py-0.5 rounded-full font-bold font-mono"
                            >
                              {todayPanchang.gregorianLabel}
                            </span>
                            <button
                              type="button"
                              onClick={toggleFeedSidebar}
                              aria-expanded="true"
                              aria-label="पंचांग पैनल संक्षिप्त करें (Shrink Calendar Sidebar)"
                              title="संक्षिप्त करें (Shrink)"
                              className="w-7 h-7 rounded-full hover:bg-neutral-100 text-neutral-500 hover:text-[#18181B] flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <PanelRightClose className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <div className="text-xs text-[#52525B] space-y-2.5">
                          <div className="flex justify-between gap-2 py-1 border-b border-neutral-100">
                            <span className="text-[#71717A] shrink-0">Tithi:</span>
                            <span className="font-semibold text-[#18181B] text-right">
                              {todayPanchang.masaEnglish} {todayPanchang.pakshaEnglish} {todayPanchang.tithiNameEnglish} ({todayPanchang.masaDevanagari} {todayPanchang.pakshaDevanagari} {todayPanchang.tithiNameDevanagari})
                            </span>
                          </div>
                          <div className="flex justify-between gap-2 py-1 border-b border-neutral-100">
                            <span className="text-[#71717A] shrink-0">Nakshatra:</span>
                            <span className="font-semibold text-[#18181B] text-right">
                              {todayPanchang.nakshatraEnglish} ({todayPanchang.nakshatraDevanagari})
                            </span>
                          </div>
                          <div className="flex justify-between gap-2 py-1">
                            <span className="text-[#71717A] shrink-0">Upcoming Festival:</span>
                            <span className="font-semibold text-amber-800 text-right">
                              {nextFestival.nameDevanagari} • {nextFestival.dateLabel}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="bg-[#FFFBEB]/80 text-[#18181B] rounded-[24px] p-5 shadow-xs border border-amber-200/60">
                        <span className="text-[10.5px] text-amber-800 font-bold uppercase tracking-wider block mb-1 font-mono">
                          Daily Darshan Niyam
                        </span>
                        <p className="text-xs leading-relaxed text-[#52525B]">
                          Reciting or listening to at least one sacred pad after morning and afternoon darshan deepens inner stillness and joy.
                        </p>
                      </div>
                    </div>
                  )}
                </aside>
              </div>
              <div className="mt-5">
                <Suspense fallback={null}>
                  <LazySectionBotCompanion
                    agentId="vasudama"
                    heading="Vasudama Sakha • Yamuna & Sacred Vrindavan Guide"
                    subtitle="Ask about Shri Yamunashtakam, sacred Ghat darshan, or seasonal Vrindavan seva"
                    quickPrompts={['Share Yamunashtakam insight', 'Which temples are open right now?']}
                  />
                </Suspense>
              </div>
              {feedLightboxIndex !== null && (
                <Suspense fallback={null}>
                  <LazyDarshanLightboxModal
                    slides={feedDarshanSlides}
                    activeIndex={feedLightboxIndex}
                    onChangeIndex={setFeedLightboxIndex}
                    onClose={() => setFeedLightboxIndex(null)}
                  />
                </Suspense>
              )}
            </div>
          )}

          {/* Tab 5: Milestones & Streaks */}
          {!activeGuideSlug && !specialView && activeTab === 'milestones' && (
            <div className="w-full pb-48 md:pb-28">
              <Suspense fallback={<ReaderLoadingSkeleton />}>
                <MilestonesViewComp onBack={() => handleTabSwitch('smaran')} />
                <LazySectionBotCompanion
                  agentId="champaka"
                  className="mt-5"
                  heading="Champakalata Sakhi • Ashtayama Watch Companion"
                  subtitle="Track 8-watch daily contemplation windows, Japa consistency & sadhana progress"
                  quickPrompts={['Current Ashtayama prahar now', 'Best evening devotion routine?']}
                />
              </Suspense>
            </div>
          )}

          {/* Tab 6: Nitya Upasana (Ritual Aartis, Chalisas, Stotras) */}
          {!activeGuideSlug && !specialView && activeTab === 'rituals' && (
            <div className="w-full pb-4">
              <Suspense fallback={<ReaderLoadingSkeleton />}>
                <NityaUpasanaReaderComp
                  initialRitualSlug={selectedRitualSlug !== undefined ? selectedRitualSlug : (initialRitualSlug || initialRoute.ritualSlug)}
                  initialRitual={initialRitualData}
                  onSelectRitual={(slug: string) => setSelectedRitualSlug(slug || '')}
                />
              </Suspense>
            </div>
          )}

          {/* Tab 7: Katha Sanctuary (Sacred Stories & Leelas) */}
          {!activeGuideSlug && !specialView && activeTab === 'stories' && (
            <div className="w-full pb-4">
              <Suspense fallback={<ReaderLoadingSkeleton />}>
                <KathaSanctuaryComp
                  initialStorySlug={selectedStorySlug !== undefined ? selectedStorySlug : (initialStorySlug || initialRoute.storySlug)}
                  initialStory={initialStoryData}
                  onSelectStory={(slug: string) => setSelectedStorySlug(slug || '')}
                  onNavigateToPadavali={() => handleTabSwitch('padavali')}
                />
              </Suspense>
            </div>
          )}

          {/* Tab 8: Charitra Darshan (Saint & Rishi Biographies) */}
          {!activeGuideSlug && !specialView && activeTab === 'biographies' && (
            <div className="w-full pb-4">
              <Suspense fallback={<ReaderLoadingSkeleton />}>
                <CharitraDarshanComp
                  initialSaintSlug={selectedBioSlug !== undefined ? selectedBioSlug : (initialSaintSlug || initialRoute.bioSlug)}
                  initialBio={initialSaintData}
                  onSelectSaint={(slug: string) => setSelectedBioSlug(slug || '')}
                  onNavigateToPadavali={(saintName?: string) => {
                    if (saintName) {
                      handleSelectAuthor(saintName);
                    } else {
                      handleTabSwitch('padavali');
                    }
                  }}
                />
              </Suspense>
            </div>
          )}

          {/* Tab 9: Dham & Tirtha Section (Sacred Places) */}
          {!activeGuideSlug && !specialView && activeTab === 'places' && (
            <div className="w-full pb-4">
              <Suspense fallback={<ReaderLoadingSkeleton />}>
                <DhamTirthaSectionComp
                  initialPlaceSlug={selectedPlaceSlug !== undefined ? selectedPlaceSlug : (initialPlaceSlug || initialRoute.placeSlug)}
                  initialPlace={initialPlaceData}
                  onSelectPlace={(slug: string) => setSelectedPlaceSlug(slug || '')}
                />
              </Suspense>
            </div>
          )}
        </main>

        {/* Floating Ambient Shravan & In-House Music Player (Unified Persistent Dock) */}
        {(showPlayer || Boolean(musicSnap?.isPlaying)) && specialView?.type !== 'music' && (
          <Suspense fallback={null}>
            <LazyFloatingAudioPlayer
              currentPad={currentPad}
              queue={hitChaurasiQueue}
              queueLoading={isQueueLoading}
              isPlaying={isPlayingAudio}
              isNavVisible={showChrome}
              isBookmarked={Boolean(currentPad && bookmarkedPadIds.has(currentPad.id))}
              bookmarkedIds={bookmarkedPadIds}
              initialSheetView={playerSheetView}
              openSheetNonce={playerSheetNonce}
              onTogglePlay={handleTogglePlay}
              onClose={() => {
                // Synchronously align UI visibility with pause so closing never flickers/remounts mid-fade
                setIsPlayingAudio(false);
                setShowPlayer(false);
                setMusicSnap((prev) => (prev ? { ...prev, isPlaying: false, state: 'PAUSED' } : prev));
                loadAudioEngine().then((m) => m.pauseAudioNow()).catch(() => {});
                loadMusicEngine().then(({ musicEngine }) => musicEngine.pause({ softFadeSec: 0.45 })).catch(() => {});
                import('./utils/naadAcoustics').then((m) => m.naadAcoustics.stopTanpura()).catch(() => {});
              }}
              onNext={() => handleStepAudioTrack(1)}
              onPrev={() => handleStepAudioTrack(-1)}
              onSelectPad={handleSelectAudioPad}
              onToggleBookmark={handleToggleAudioBookmark}
              onOpenLyrics={handleOpenLyricsFromPlayer}
              onOpenAuthModal={() => setIsAuthModalOpen(true)}
              onOpenAdminCms={() => handleNavigatePath('/admin/music')}
              onOpenMusicHub={handleOpenMusicHub}
            />
          </Suspense>
        )}

        {/* Mobile Floating Bottom Ambient Scrim: Whisper-light theme-synced fade (Zero GPU blur overhead) */}
        <div
          className={`md:hidden fixed bottom-0 left-0 right-0 ${showPlayer ? 'h-24' : 'h-14'} vrind-bottom-scrim pointer-events-none z-30 transition-opacity duration-300 ${
            showChrome || showPlayer ? 'opacity-100' : 'opacity-0'
          }`}
          aria-hidden="true"
        />

        {/* Floating Navbar (Mobile Only < md, with Auto-Hide on Scroll) */}
        <FloatingNavbar
          activeTab={activeTab}
          activeSpecialView={specialView?.type || (activeGuideSlug ? 'guide' : null)}
          onSelectTab={handleTabSwitch}
          onOpenFab={handleFabClick}
          isPlayingAudio={isPlayingAudio}
          isVisible={showChrome}
        />

        {/* Sacred Devotional Pillar Control Modal */}
        {mountedModals.pillar && (
          <Suspense fallback={null}>
            <LazySadhanaPillarModal
              isOpen={activePillarModal !== null}
              pillarType={activePillarModal}
              onClose={() => setActivePillarModal(null)}
              sadhana={sadhana}
              onUpdateSadhana={handleUpdateSadhana}
              onOpenFocusModal={() => setIsFocusModalOpen(true)}
              onOpenPadavaliReader={() => handleTabSwitch('padavali')}
              onToggleAudio={handleTogglePlay}
              isPlayingAudio={isPlayingAudio}
              currentPad={currentPad}
              onOpenPlayer={handleFabClick}
            />
          </Suspense>
        )}

        {/* Global Apple Spotlight Search Modal (Cmd+K) */}
        {mountedModals.spotlight && (
          <Suspense fallback={null}>
            <LazySpotlightSearchModal
              isOpen={isSpotlightOpen}
              onClose={() => setIsSpotlightOpen(false)}
              onSelectPad={handleSelectSearchedPad}
              onSelectSaint={handleSelectSearchedSaint}
              onSelectGrantha={handleSelectSearchedGrantha}
              onNavigateRoute={(route: string) => {
                handleNavigatePath(route);
                setIsSpotlightOpen(false);
              }}
            />
          </Suspense>
        )}

        {/* Rasik Saints Directory Modal (128 Saints) */}
        {mountedModals.saints && (
          <Suspense fallback={null}>
            <LazySaintsDirectoryModal
              isOpen={isSaintsModalOpen}
              onClose={() => setIsSaintsModalOpen(false)}
              onSelectSaint={handleSelectSearchedSaint}
            />
          </Suspense>
        )}

        {/* Dhyana Mental Focus Sanctuary Modal & Cognitive Impact */}
        {mountedModals.focus && (
          <Suspense fallback={null}>
            <LazyDhyanaFocusModal
              isOpen={isFocusModalOpen}
              onClose={() => setIsFocusModalOpen(false)}
              onAddJapaMala={incrementJapa}
              onSessionComplete={async (session: DhyanaSessionRecord) => {
                const updatedImpact = await recordDhyanaSession(session);
                setDhyanaImpact(updatedImpact);
                const sessionMins = Math.round(session.durationSeconds / 60);
                const updated: SadhanaState = {
                  ...sadhana,
                  dhyanaMinutesCompleted: (sadhana.dhyanaMinutesCompleted || 0) + sessionMins,
                  chittaShantiScore: session.stillnessScore,
                  manasiSewaMinutes: (sadhana.manasiSewaMinutes || 0) + sessionMins,
                };
                setSadhana(updated);
                persistSadhana(updated);
              }}
              isLowSpec={isLowSpecMode}
            />
          </Suspense>
        )}

        {/* Beginner Sacred Sadhana Quick Guide Modal */}
        {mountedModals.guide && (
          <Suspense fallback={null}>
            <LazyBeginnerGuideModal
              isOpen={isGuideModalOpen}
              onClose={() => setIsGuideModalOpen(false)}
              onStartChanting={() => {
                setIsGuideModalOpen(false);
                setActivePillarModal('japa');
              }}
              onOpenPlayer={() => {
                setIsGuideModalOpen(false);
                setShowPlayer(true);
                setIsPlayingAudio(true);
              }}
              onOpenReader={() => {
                setIsGuideModalOpen(false);
                handleTabSwitch('padavali');
              }}
            />
          </Suspense>
        )}

        {/* Saved Bookmarks, Reading History & Cross-Device Backup Drawer */}
        {mountedModals.saved && (
          <Suspense fallback={null}>
            <LazySavedSanctuaryModal
              isOpen={isSavedLibraryOpen}
              onClose={() => setIsSavedLibraryOpen(false)}
              onOpenBookmark={handleOpenBookmarkRecord}
              onResumeProgress={handleResumeProgress}
            />
          </Suspense>
        )}

        {/* Supabase Auth Modal (Cloud Sync & Admin CMS Access) */}
        {isAuthModalOpen && (
          <Suspense fallback={null}>
            <LazySanctuaryAuthModal
              isOpen={isAuthModalOpen}
              onClose={() => setIsAuthModalOpen(false)}
              onAuthChanged={() => {
                import('./audio/musicPreferences')
                  .then(({ syncMusicPreferencesFromCloud }) => syncMusicPreferencesFromCloud())
                  .catch(() => {});
              }}
            />
          </Suspense>
        )}

        {/* FarmDirect Interactive 14-Bot Speed Dial & 3-Pane AI Workbench Modal (Client-Only Lazy) */}
        {isClientMounted && (
          <Suspense fallback={null}>
            <LazyLiquidBotSpeedDial
              onOpenSearch={() => setIsSpotlightOpen(true)}
              onNavigatePadavali={() => handleTabSwitch('padavali')}
              hasFloatingAudio={showPlayer}
            />
            <LazyAgentHubModal />
            <LazyAnalyticsConsentManager
              isChromeVisible={showChrome}
              isAudioDockOpen={showPlayer || specialView?.type === 'music' || Boolean(musicSnap?.isPlaying)}
            />
          </Suspense>
        )}
      </div>

      {/* Full-Bleed Flush-Bottom Editorial Footer (Zero floating margins on left/right/bottom) */}
      {(!isReaderTab || Boolean(activeGuideSlug) || Boolean(specialView)) && (activeGuideSlug || specialView || activeTab !== 'feed') && (
        <SacredFooter
          onSelectTab={handleTabSwitch}
          onNavigatePath={handleNavigatePath}
        />
      )}
    </div>
  );
}
export default App;
