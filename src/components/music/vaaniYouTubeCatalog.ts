export interface VaaniLiveStream {
  videoId: string;
  title: string;
  orientation: 'horizontal' | 'vertical';
  aiGenerated: boolean;
  youtubeUrl: string;
}

export interface VaaniUpcomingStream {
  videoId: string;
  title: string;
  scheduled: string;
  aiGenerated: boolean;
}

export interface VaaniPremiereItem {
  videoId: string;
  title: string;
  scheduledDate: string;
  scheduledTimeIst: string;
  slot: 'brahma_muhurta' | 'sandhya';
  status: string;
  aiGenerated: boolean;
  trackId: string | null;
  albumSlug: string | null;
  youtubeUrl: string;
}

export interface VaaniAiDraftItem {
  videoId: string;
  title: string;
  duration: string;
  status: string;
  aiGenerated: boolean;
  trackId: string | null;
  albumSlug: string | null;
  youtubeUrl: string;
}

export interface VaaniRdgmBhajanItem {
  num: number;
  videoId: string;
  deity: string;
  title: string;
  titleDevanagari: string;
  lyrics: string;
  mp4File: string;
  posterFile: string;
  status: string;
  aiGenerated: boolean;
  youtubeUrl: string;
  studioUrl: string;
}

export interface VaaniYouTubeCatalog {
  updatedAt: string;
  channelId: string;
  channelName: string;
  morningPremiereSlotIst: string;
  driveLinks: {
    videos: string;
    posters: string;
    deityPosters: string;
    draftSheets: string;
  };
  liveStreams: VaaniLiveStream[];
  upcomingStreams: VaaniUpcomingStream[];
  scheduledPremieres: VaaniPremiereItem[];
  aiVideoDrafts: VaaniAiDraftItem[];
  rajendraDasJiBhajans: VaaniRdgmBhajanItem[];
}

const CACHE_KEY = 'vrind_vaani_yt_catalog_v1';
const CACHE_TTL_MS = 1000 * 60 * 60 * 12;
let memCatalog: VaaniYouTubeCatalog | null = null;
let inflightCatalog: Promise<VaaniYouTubeCatalog | null> | null = null;

export function getCachedVaaniYouTubeCatalog(): VaaniYouTubeCatalog | null {
  return memCatalog;
}

export async function loadVaaniYouTubeCatalog(): Promise<VaaniYouTubeCatalog | null> {
  if (memCatalog) return memCatalog;
  if (typeof window === 'undefined') return null;

  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { ts: number; data: VaaniYouTubeCatalog };
      if (parsed?.data?.scheduledPremieres && Date.now() - parsed.ts < CACHE_TTL_MS) {
        memCatalog = parsed.data;
        return memCatalog;
      }
    }
  } catch {
    // ignore storage errors
  }

  if (inflightCatalog) return inflightCatalog;

  inflightCatalog = fetch('/data/vaani-youtube-catalog.json')
    .then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as VaaniYouTubeCatalog;
      memCatalog = data;
      try {
        window.localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), data }));
      } catch {
        // ignore quota errors
      }
      return data;
    })
    .catch(() => null)
    .finally(() => {
      inflightCatalog = null;
    });

  return inflightCatalog;
}
