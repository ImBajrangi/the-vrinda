// Verified Playable Kirtan Media Catalog for Vrindopnishad (path & bhav).
// Every video ID below was audited live for public availability & playable_in_embed=True (0 broken embeds).

import type { SacredPad } from '../types/devotional';

export interface NaadKirtanVideo {
  id: string;
  title: string;
  author: string;
  grantha: string;
  raga: string;
  prahar: string;
  durationSec: number;
  padId: string | null;
  lines: string[];
}

const STORAGE_KEY = 'vrind_naad_verified_videos_v1';
const CACHE_TTL_MS = 1000 * 60 * 60 * 12;

// Synchronous index of verified playable embeds mapped directly to canonical SacredPad IDs
export const SYNC_PAD_VIDEO_MAP: Record<string, NaadKirtanVideo> = {
  'lg-rhi-aas-kru-brjvas-trhti-govrdhn-ki-men': {
    id: 'J7gcSQCWtks',
    title: 'लग रही आस करूँ व्रज वास',
    author: 'घासीराम',
    grantha: 'सामान्य पद',
    raga: 'यमन कल्याण',
    prahar: 'sandhya',
    durationSec: 62,
    padId: 'lg-rhi-aas-kru-brjvas-trhti-govrdhn-ki-men',
    lines: [],
  },
  'humare-mai-shyama-ju-ko-raj': {
    id: 'APkKAj-uc-o',
    title: 'हमारें माई स्यामा जू कौ राज',
    author: 'श्री विठ्ठल विपुल देव जी महाराज',
    grantha: 'श्री विट्ठल विपुल देव जी की वाणी',
    raga: 'यमन कल्याण',
    prahar: 'bhog',
    durationSec: 524,
    padId: 'humare-mai-shyama-ju-ko-raj',
    lines: [],
  },
  'jahi-lagan-lagi-ghanasyam-ki-shri-narayan-swami-braj-vihar-yugal-chhadam-leela-6': {
    id: 'Y3h1tbpu3bo',
    title: 'जाहि लगन लगी घनश्याम की',
    author: 'श्री नारायण स्वामी',
    grantha: 'ब्रज विहार',
    raga: 'सोरठ',
    prahar: 'sandhya',
    durationSec: 322,
    padId: 'jahi-lagan-lagi-ghanasyam-ki-shri-narayan-swami-braj-vihar-yugal-chhadam-leela-6',
    lines: [],
  },
  'dekh-jiu-mai-nayan-rangilo': {
    id: 'gHvOkq04jzE',
    title: 'देख जिऊँ माई नयन रँगीलो',
    author: 'रसिक वाणी',
    grantha: 'सामान्य पद',
    raga: 'यमन कल्याण',
    prahar: 'sandhya',
    durationSec: 531,
    padId: 'dekh-jiu-mai-nayan-rangilo',
    lines: [],
  },
  'shri-giriraj-bas-men-paoon-brj-tj-baikunth-n-jaoo': {
    id: '_0tmzPGR-fA',
    title: 'श्री गिरिराज वास में पाऊँ',
    author: 'विविध रसिक संत',
    grantha: 'सामान्य पद',
    raga: 'यमन कल्याण',
    prahar: 'gwala',
    durationSec: 182,
    padId: 'shri-giriraj-bas-men-paoon-brj-tj-baikunth-n-jaoo',
    lines: [],
  },
  'pragatyo-sab-vraj-ko-singaar-shri-paramanand-das-ji': {
    id: 'KA7GDTyISIQ',
    title: 'प्रगट्यो सब ब्रज को सिंगार',
    author: 'श्री परमानन्द दास',
    grantha: 'परमानंद सागर',
    raga: 'सारंग',
    prahar: 'rajbhog',
    durationSec: 457,
    padId: 'pragatyo-sab-vraj-ko-singaar-shri-paramanand-das-ji',
    lines: [],
  },
  'bihari-tere-naina-roop-bhare-shri-lalitmohini-dev-shri-lalitmohini-dev-ju-ki-vani-43': {
    id: 'nvqSmYJSbzE',
    title: 'बिहारी तेरे नैना रूप भरे',
    author: 'श्री ललितमोहिनी देव',
    grantha: 'श्री ललितमोहिनी देव जू की वाणी',
    raga: 'बिलावल',
    prahar: 'shringar',
    durationSec: 452,
    padId: 'bihari-tere-naina-roop-bhare-shri-lalitmohini-dev-shri-lalitmohini-dev-ju-ki-vani-43',
    lines: [],
  },
  'tuv-mukh-chnd-chkor-ye-naina': {
    id: 'e1UEMMTvPvI',
    title: 'तुम मुख चंद चकोर ये नैना',
    author: 'श्री बिहारिन देव जी',
    grantha: 'रसिक वाणी',
    raga: 'यमन कल्याण',
    prahar: 'utthapan',
    durationSec: 367,
    padId: 'tuv-mukh-chnd-chkor-ye-naina',
    lines: [],
  },
  'bhn-subhdra-rakhi-bandht-bl-aru-shri-gopal-ke': {
    id: 'I0_eVFlZseg',
    title: 'बहन सुभद्रा राखी बाँधत',
    author: 'अष्टछाप वाणी',
    grantha: 'उत्सव पद',
    raga: 'बिलावल',
    prahar: 'sandhya',
    durationSec: 570,
    padId: 'bhn-subhdra-rakhi-bandht-bl-aru-shri-gopal-ke',
    lines: [],
  },
  'jay-radhe-jay-krishn-jay-vrindavan-shri-kripalu-ji-maharaj-braj-ras-madhuri-191': {
    id: '7KNzWYGVE5Y',
    title: 'जय राधे जय कृष्ण',
    author: 'जगद्गुरु श्री कृपालु जी महाराज',
    grantha: 'ब्रज रस माधुरी',
    raga: 'यमन कल्याण',
    prahar: 'sandhya',
    durationSec: 293,
    padId: 'jay-radhe-jay-krishn-jay-vrindavan-shri-kripalu-ji-maharaj-braj-ras-madhuri-191',
    lines: [],
  },
  'sharanagati-ke-6-lakshana': {
    id: 'cNoge0zBIgg',
    title: 'शरणागति के ६ लक्षण',
    author: 'वैष्णव संहिता',
    grantha: 'शरणागति प्रकरण',
    raga: 'यमन कल्याण',
    prahar: 'sandhya',
    durationSec: 442,
    padId: 'sharanagati-ke-6-lakshana',
    lines: [],
  },
};

export const FALLBACK_PLAYABLE_VIDEOS: NaadKirtanVideo[] = Object.values(SYNC_PAD_VIDEO_MAP);

let memCache: NaadKirtanVideo[] | null = null;
let inflight: Promise<NaadKirtanVideo[]> | null = null;

export function findSyncVideoForPad(
  padId?: string | null,
  padSlug?: string | null,
  routeSlug?: string | null
): NaadKirtanVideo | null {
  for (const key of [padId, padSlug, routeSlug]) {
    if (key && SYNC_PAD_VIDEO_MAP[key]) {
      return SYNC_PAD_VIDEO_MAP[key];
    }
  }
  return null;
}

export async function loadVerifiedKirtanVideos(): Promise<NaadKirtanVideo[]> {
  if (memCache) return memCache;
  if (typeof window === 'undefined') return FALLBACK_PLAYABLE_VIDEOS;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { ts: number; items: NaadKirtanVideo[] };
      if (Array.isArray(parsed.items) && parsed.items.length > 0 && Date.now() - parsed.ts < CACHE_TTL_MS) {
        memCache = parsed.items;
        return memCache;
      }
    }
  } catch {}

  if (inflight) return inflight;

  inflight = fetch('/data/naad-kirtan-media.json')
    .then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const list = (await res.json()) as NaadKirtanVideo[];
      if (Array.isArray(list) && list.length > 0) {
        memCache = list;
        try {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ts: Date.now(), items: list }));
        } catch {}
        return list;
      }
      return FALLBACK_PLAYABLE_VIDEOS;
    })
    .catch(() => FALLBACK_PLAYABLE_VIDEOS)
    .finally(() => {
      inflight = null;
    });

  return inflight;
}

export function resolveBestVideoForPad(
  pad: SacredPad | null | undefined,
  catalog: NaadKirtanVideo[]
): NaadKirtanVideo {
  const pool = catalog.length > 0 ? catalog : FALLBACK_PLAYABLE_VIDEOS;
  if (pad) {
    const direct =
      pool.find((v) => v.padId && (v.padId === pad.id || v.padId === pad.slug)) ||
      findSyncVideoForPad(pad.id, pad.slug);
    if (direct) return direct;
  }
  const rag = (pad?.rag || '').trim().toLowerCase();
  if (rag) {
    const ragaHit = pool.find((v) => v.raga.toLowerCase().includes(rag));
    if (ragaHit) return ragaHit;
  }
  return pool[0];
}

export interface YTEmbedController {
  playVideo: () => void;
  pauseVideo: () => void;
  loadVideoById: (id: string) => void;
  seekTo: (sec: number, allowSeekAhead: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  destroy: () => void;
}

export interface YTEmbedNamespace {
  Player: new (
    el: HTMLElement,
    opts: {
      videoId: string;
      host?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (e: { target: YTEmbedController }) => void;
        onStateChange?: (e: { data: number; target: YTEmbedController }) => void;
        onError?: (e: { data: number }) => void;
      };
    }
  ) => YTEmbedController;
  PlayerState: { PLAYING: number; PAUSED: number; ENDED: number };
}

let ytApiPromise: Promise<YTEmbedNamespace> | null = null;

export function loadYouTubeEmbedAPI(): Promise<YTEmbedNamespace> {
  if (typeof window === 'undefined') return Promise.reject(new Error('No DOM'));
  const w = window as unknown as { YT?: YTEmbedNamespace; onYouTubeIframeAPIReady?: () => void };
  if (w.YT?.Player) return Promise.resolve(w.YT);
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<YTEmbedNamespace>((resolve, reject) => {
    const prev = w.onYouTubeIframeAPIReady;
    const timer = window.setTimeout(() => {
      ytApiPromise = null;
      reject(new Error('YouTube API timeout'));
    }, 10000);

    w.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timer);
      if (typeof prev === 'function') prev();
      if (w.YT?.Player) {
        resolve(w.YT);
      } else {
        ytApiPromise = null;
        reject(new Error('YouTube API unavailable'));
      }
    };

    if (!document.querySelector('script[data-vrind-yt-api="true"]')) {
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.async = true;
      s.dataset.vrindYtApi = 'true';
      s.onerror = () => {
        window.clearTimeout(timer);
        ytApiPromise = null;
        reject(new Error('Script load error'));
      };
      document.head.appendChild(s);
    }
  });

  return ytApiPromise;
}
