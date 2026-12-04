const GA_MEASUREMENT_ID = (import.meta.env.VITE_GA_MEASUREMENT_ID ?? '').trim();
const CONSENT_COOKIE = 'vrindopnishad_analytics_consent';
const CONSENT_MAX_AGE_SECONDS = 60 * 60 * 24 * 180;
const OPEN_PREFERENCES_EVENT = 'vrindopnishad:open-analytics-preferences';

export type AnalyticsConsent = 'granted' | 'denied';

declare global {
  interface Window {
    dataLayer?: unknown[][];
    gtag?: (...args: unknown[]) => void;
  }
}

const KNOWN_TABS = new Set([
  'smaran',
  'granthas',
  'padavali',
  'feed',
  'milestones',
  'rituals',
  'places',
  'stories',
  'biographies',
]);

const TAB_LABELS: Record<string, string> = {
  smaran: 'Home',
  granthas: 'Scriptures',
  padavali: 'Padavali',
  feed: 'Darshan feed',
  milestones: 'Milestones',
  rituals: 'Rituals',
  places: 'Places',
  stories: 'Stories',
  biographies: 'Biographies',
};

const KNOWN_PATHS: Record<string, string> = {
  about: 'About',
  author: 'Author',
  bio: 'Biography',
  biographies: 'Biographies',
  contact: 'Contact',
  festivals: 'Festivals',
  glossary: 'Glossary',
  grantha: 'Scriptures',
  guide: 'Guides',
  'knowledge-base': 'Knowledge base',
  lyrics: 'Padavali',
  pad: 'Padavali',
  pada: 'Padavali',
  padavali: 'Padavali',
  place: 'Places',
  places: 'Places',
  privacy: 'Privacy',
  raga: 'Ragas',
  ragas: 'Ragas',
  ritual: 'Rituals',
  rituals: 'Rituals',
  sant: 'Saints',
  saints: 'Saints',
  smaran: 'Home',
  story: 'Stories',
  stories: 'Stories',
  theme: 'Themes',
  themes: 'Themes',
  terms: 'Terms',
  verse: 'Padavali',
  'what-is-vrindopnishad': 'Guides',
  meaning: 'Guides',
  origin: 'Guides',
  philosophy: 'Guides',
  teachings: 'Guides',
  importance: 'Guides',
  devotion: 'Guides',
  faq: 'Guides',
  'nitya-vihar-vs-nikunj-vihar': 'Guides',
  'braj-dham-places-guide': 'Guides',
  'comparison-with-upanishads': 'Guides',
  'vrindavan-devotional-heritage': 'Guides',
  'what-is-radha-snata': 'Guides',
  'who-is-harirae-ji': 'Guides',
  'what-is-madhurya-and-sakhi-bhava': 'Guides',
  'radhavallabh-vs-gaudiya-sampradaya': 'Guides',
  'vrindavan-parikrama-guide': 'Guides',
  'history-of-radhavallabh-sampradaya': 'Guides',
  'major-rasik-saints-of-braj': 'Guides',
  'editorial-policy': 'Editorial policy',
  sources: 'Sources',
  references: 'Sources',
  'shri-hit-harivansh-mahaprabhu': 'Saints',
  'shri-harirae-ji': 'Saints',
  vrindavan: 'Places',
  barsana: 'Places',
  'hit-chaurasi': 'Padavali',
};

let tagBootstrapped = false;
let analyticsAllowed = false;
let lastNavigationKey = '';
let routeChangeTimer: number | null = null;

export function isAnalyticsConfigured(): boolean {
  return /^G-[A-Z0-9]+$/i.test(GA_MEASUREMENT_ID);
}

export function getStoredAnalyticsConsent(): AnalyticsConsent | null {
  if (typeof document === 'undefined') return null;

  const cookieMatch = document.cookie.match(
    new RegExp(`(?:^|;\\s*)${CONSENT_COOKIE}=(granted|denied)(?:;|$)`)
  );
  if (cookieMatch?.[1] === 'granted' || cookieMatch?.[1] === 'denied') {
    return cookieMatch[1];
  }

  try {
    const saved = window.localStorage.getItem(CONSENT_COOKIE)?.split(':');
    const savedConsent = saved?.[0];
    const savedAt = Number(saved?.[1]);
    const savedAge = Date.now() - savedAt;
    const isCurrent = Number.isFinite(savedAt) && savedAt > 0 && savedAge >= 0 && savedAge < CONSENT_MAX_AGE_SECONDS * 1000;
    return isCurrent && (savedConsent === 'granted' || savedConsent === 'denied') ? savedConsent : null;
  } catch {
    return null;
  }
}

export function saveAnalyticsConsent(consent: AnalyticsConsent): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  try {
    window.localStorage.setItem(CONSENT_COOKIE, `${consent}:${Date.now()}`);
  } catch {
    // The consent cookie below remains the persistence fallback.
  }

  const host = window.location.hostname;
  const sharedDomain = host === 'vrindopnishad.in' || host.endsWith('.vrindopnishad.in');
  const domainAttribute = sharedDomain ? '; Domain=.vrindopnishad.in' : '';
  const secureAttribute = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${CONSENT_COOKIE}=${consent}; Max-Age=${CONSENT_MAX_AGE_SECONDS}; Path=/${domainAttribute}; SameSite=Lax${secureAttribute}`;
}

export function openAnalyticsPreferences(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(OPEN_PREFERENCES_EVENT));
  }
}

export function subscribeToAnalyticsPreferences(onOpen: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  window.addEventListener(OPEN_PREFERENCES_EVENT, onOpen);
  return () => window.removeEventListener(OPEN_PREFERENCES_EVENT, onOpen);
}

function getGtag(): NonNullable<Window['gtag']> {
  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || ((...args: unknown[]) => window.dataLayer!.push(args));
  return window.gtag;
}

function consentSettings(analyticsStorage: 'granted' | 'denied') {
  return {
    analytics_storage: analyticsStorage,
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  };
}

function initializeGoogleTag(): void {
  const gtag = getGtag();

  if (tagBootstrapped) {
    gtag('consent', 'update', consentSettings('granted'));
    return;
  }

  // Set consent before configuring the tag; ads-related consent stays denied.
  gtag('consent', 'default', consentSettings('denied'));
  gtag('js', new Date());
  gtag('consent', 'update', consentSettings('granted'));
  gtag('config', GA_MEASUREMENT_ID, {
    send_page_view: false,
    cookie_domain: 'auto',
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  });

  const script = document.createElement('script');
  script.id = 'vrindopnishad-google-tag';
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_MEASUREMENT_ID)}`;
  document.head.appendChild(script);
  tagBootstrapped = true;
}

function getSanitizedPageView(): { location: string; title: string; navigationKey: string } {
  const currentUrl = new URL(window.location.href);
  const routeSegments = currentUrl.pathname.split('/').filter(Boolean);
  const firstSegment = (routeSegments[0] ?? '').toLowerCase();
  const routeGroup = KNOWN_PATHS[firstSegment] ? `/${firstSegment}` : routeSegments.length ? '/content' : '/';
  const tab = currentUrl.searchParams.get('tab')?.toLowerCase() ?? '';
  const safeTab = KNOWN_TABS.has(tab) ? tab : '';

  const pageUrl = new URL(currentUrl.origin);
  pageUrl.pathname = routeGroup;
  if (routeGroup === '/' && safeTab && safeTab !== 'smaran') {
    pageUrl.searchParams.set('tab', safeTab);
  }

  const label = routeGroup === '/' ? TAB_LABELS[safeTab || 'smaran'] : KNOWN_PATHS[firstSegment];
  return {
    location: pageUrl.toString(),
    title: `Vrindopnishad | ${label || (routeGroup === '/content' ? 'Content' : 'Home')}`,
    // This raw key is used only in memory to detect route changes; it is never sent to Google.
    navigationKey: `${currentUrl.pathname}${currentUrl.search}${currentUrl.hash}`,
  };
}

function sendPageView(): void {
  const gtag = window.gtag;
  if (!analyticsAllowed || !gtag) return;
  const page = getSanitizedPageView();
  if (page.navigationKey === lastNavigationKey) return;

  const previousLocation = lastNavigationKey ? getSafeLocationFromKey(lastNavigationKey) : getSafeReferrer();
  gtag('event', 'page_view', {
    page_location: page.location,
    page_title: page.title,
    page_referrer: previousLocation,
  });
  lastNavigationKey = page.navigationKey;
}

function getSafeLocationFromKey(navigationKey: string): string {
  try {
    const previous = new URL(navigationKey, window.location.origin);
    const previousPath = previous.pathname.split('/').filter(Boolean)[0]?.toLowerCase() ?? '';
    const routeGroup = KNOWN_PATHS[previousPath] ? `/${previousPath}` : previous.pathname.split('/').filter(Boolean).length ? '/content' : '/';
    const safeTab = previous.searchParams.get('tab')?.toLowerCase() ?? '';
    const url = new URL(window.location.origin);
    url.pathname = routeGroup;
    if (routeGroup === '/' && KNOWN_TABS.has(safeTab) && safeTab !== 'smaran') {
      url.searchParams.set('tab', safeTab);
    }
    return url.toString();
  } catch {
    return '';
  }
}

function getSafeReferrer(): string {
  if (!document.referrer) return '';
  try {
    return `${new URL(document.referrer).origin}/`;
  } catch {
    return '';
  }
}

function schedulePageView(): void {
  if (routeChangeTimer !== null) window.clearTimeout(routeChangeTimer);
  routeChangeTimer = window.setTimeout(() => {
    routeChangeTimer = null;
    sendPageView();
  }, 0);
}

export function startAnalytics(): () => void {
  if (!isAnalyticsConfigured() || typeof window === 'undefined') return () => undefined;

  analyticsAllowed = true;
  initializeGoogleTag();
  sendPageView();

  const originalPushState = window.history.pushState;
  const originalReplaceState = window.history.replaceState;
  const wrappedPushState: History['pushState'] = function (this: History, data, unused, url) {
    originalPushState.call(this, data, unused, url);
    schedulePageView();
  };
  const wrappedReplaceState: History['replaceState'] = function (this: History, data, unused, url) {
    originalReplaceState.call(this, data, unused, url);
    schedulePageView();
  };
  const onPopState = () => schedulePageView();

  window.history.pushState = wrappedPushState;
  window.history.replaceState = wrappedReplaceState;
  window.addEventListener('popstate', onPopState);

  return () => {
    if (routeChangeTimer !== null) {
      window.clearTimeout(routeChangeTimer);
      routeChangeTimer = null;
    }
    window.removeEventListener('popstate', onPopState);
    if (window.history.pushState === wrappedPushState) window.history.pushState = originalPushState;
    if (window.history.replaceState === wrappedReplaceState) window.history.replaceState = originalReplaceState;
  };
}

export function stopAnalytics(): void {
  analyticsAllowed = false;
  lastNavigationKey = '';
  if (routeChangeTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(routeChangeTimer);
    routeChangeTimer = null;
  }
  if (tagBootstrapped && typeof window !== 'undefined') {
    window.gtag?.('consent', 'update', consentSettings('denied'));
  }
}
