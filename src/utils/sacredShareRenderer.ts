import { transliterateDevanagari } from './transliterate';
import { extractVerseDictionaryWords } from '../data/brajDictionary';
import { formatDevanagariNumerals } from '../services/cacheService';

export type ShareCardThemeId = 'parchment' | 'porcelain' | 'swarna' | 'sandhya' | 'yamuna' | 'nikunj';
export type AnyShareThemeId = ShareCardThemeId;
export type ShareLayoutStyle = 'atmospheric-blend' | 'editorial-folio' | 'framed-classic' | 'minimal-typographic';

export interface ShareVerseEntry {
  verseLabel?: string;
  lines: string[];
  meaning?: string;
}

export interface SacredSharePayload {
  /** Primary title (e.g., "बालकाण्ड, सर्ग १ • श्लोक १" or Pad title) */
  title: string;
  /** Scripture or collection name */
  scriptureName: string;
  /** Optional chapter / kanda / author subtitle */
  subtitle?: string;
  /** Optional author / sage name */
  author?: string;
  /** Verse emblem label (e.g., "॥ श्लोक १ ॥" or "॥ पद १ ॥") */
  verseLabel?: string;
  /** Primary verse lines for single picture JPG */
  lines: string[];
  /** Optional meaning / bhavarth for single picture & PDF */
  meaning?: string;
  /** Canonical share URL on path.vrindopnishad.in or bhav.vrindopnishad.in */
  shareUrl: string;
  /** Domain label shown discreetly in colophon */
  domainLabel?: string;
  /** Content segregation & filter context for dynamic Darshan photo rules */
  granthaId?: string;
  category?: string;
  raga?: string;
  searchQuery?: string;
  verseSeed?: string | number;
  /** Optional full chapter / whole document verses for multi-page PDF */
  fullDocumentTitle?: string;
  fullDocumentVerses?: ShareVerseEntry[];
}

export type CoverFocusMode = 'auto' | 'top' | 'center' | 'contain';

export interface RenderCardOptions {
  theme?: AnyShareThemeId;
  layout?: ShareLayoutStyle;
  includeMeaning?: boolean;
  includeRoman?: boolean;
  backgroundImageUrl?: string | null;
  coverFocusY?: number;
  coverFocusMode?: CoverFocusMode;
}

export interface RenderPdfOptions extends RenderCardOptions {
  maxVerses?: number;
  onProgress?: (completedPages: number, totalPages: number) => void;
}

export interface RenderedPdfResult {
  blob: Blob;
  pageCount: number;
  includedVerses: number;
  firstPageDataUrl: string;
}

export interface CardPalette {
  id: ShareCardThemeId;
  label: string;
  badgeEn: string;
  isDark: boolean;
  outerBg: string;
  cardBg: string;
  cardGlow: string;
  gold: string;
  goldSoft: string;
  goldHairline: string;
  cardBorder: string;
  innerRule: string;
  titleColor: string;
  subtitleColor: string;
  verseColor: string;
  meaningColor: string;
  capsuleBg: string;
  capsuleBorder: string;
  capsuleText: string;
  peacockBlue: string;
  brijGreen: string;
  oliveTone: string;
  blossomColor: string;
  accentBg: string;
  accentText: string;
  dividerColor: string;
  watermarkColor: string;
  logoVariant: 'light' | 'dark';
  footerText: string;
  landscapeSkyTop: string;
  landscapeSkyBottom: string;
  landscapeHorizon: string;
  landscapeSilhouette: string;
  moonColor: string;
}

export const SHARE_THEMES: Record<ShareCardThemeId, CardPalette> = {
  nikunj: {
    id: 'nikunj',
    label: 'निकुंज रात्रि',
    badgeEn: 'Nikunj Dark',
    isDark: true,
    outerBg: '#060607',
    cardBg: '#0B0B0B',
    cardGlow: '#161B1D',
    gold: '#D4AF37',
    goldSoft: '#E7CB6C',
    goldHairline: 'rgba(212, 175, 55, 0.28)',
    cardBorder: 'rgba(212, 175, 55, 0.36)',
    innerRule: 'rgba(212, 175, 55, 0.16)',
    titleColor: '#F5F2E8',
    subtitleColor: '#D4AF37',
    verseColor: '#F5F2E8',
    meaningColor: '#DFD9CA',
    capsuleBg: 'rgba(212, 175, 55, 0.06)',
    capsuleBorder: 'rgba(212, 175, 55, 0.62)',
    capsuleText: '#EFE2B8',
    peacockBlue: '#0F4C5C',
    brijGreen: '#2E4D3A',
    oliveTone: '#496E53',
    blossomColor: '#F5F2E8',
    accentBg: 'rgba(212, 175, 55, 0.14)',
    accentText: '#F3DF98',
    dividerColor: 'rgba(212, 175, 55, 0.42)',
    watermarkColor: 'rgba(245, 242, 232, 0.032)',
    logoVariant: 'dark',
    footerText: '#BEB7A7',
    landscapeSkyTop: '#070A0D',
    landscapeSkyBottom: '#13222A',
    landscapeHorizon: '#23322D',
    landscapeSilhouette: '#080C0E',
    moonColor: '#F8EAC0',
  },
  yamuna: {
    id: 'yamuna',
    label: 'यमुना कृष्ण',
    badgeEn: 'Yamuna Krishna',
    isDark: true,
    outerBg: '#050E16',
    cardBg: '#091825',
    cardGlow: '#112E42',
    gold: '#D4AF37',
    goldSoft: '#ECD37A',
    goldHairline: 'rgba(212, 175, 55, 0.30)',
    cardBorder: 'rgba(212, 175, 55, 0.40)',
    innerRule: 'rgba(212, 175, 55, 0.18)',
    titleColor: '#F5F2E8',
    subtitleColor: '#E5C665',
    verseColor: '#F5F2E8',
    meaningColor: '#DCE3E6',
    capsuleBg: 'rgba(15, 76, 92, 0.36)',
    capsuleBorder: 'rgba(212, 175, 55, 0.68)',
    capsuleText: '#F5E7B8',
    peacockBlue: '#0F4C5C',
    brijGreen: '#2E4D3A',
    oliveTone: '#4F7762',
    blossomColor: '#F4DFCC',
    accentBg: 'rgba(15, 76, 92, 0.48)',
    accentText: '#F5E7B8',
    dividerColor: 'rgba(212, 175, 55, 0.45)',
    watermarkColor: 'rgba(245, 242, 232, 0.032)',
    logoVariant: 'dark',
    footerText: '#BAC8D0',
    landscapeSkyTop: '#071422',
    landscapeSkyBottom: '#0F4C5C',
    landscapeHorizon: '#1D4D58',
    landscapeSilhouette: '#06111A',
    moonColor: '#FFF2C8',
  },
  parchment: {
    id: 'parchment',
    label: 'ब्रज सन्ध्या',
    badgeEn: 'Minimal Parchment',
    isDark: false,
    outerBg: '#E7D8BA',
    cardBg: '#F7EFE0',
    cardGlow: '#FFF9EC',
    gold: '#C49A2C',
    goldSoft: '#D4AF37',
    goldHairline: 'rgba(154, 112, 34, 0.24)',
    cardBorder: 'rgba(138, 96, 36, 0.32)',
    innerRule: 'rgba(138, 96, 36, 0.14)',
    titleColor: '#3A210E',
    subtitleColor: '#7A511D',
    verseColor: '#2A160A',
    meaningColor: '#483322',
    capsuleBg: 'rgba(212, 175, 55, 0.08)',
    capsuleBorder: 'rgba(156, 112, 34, 0.56)',
    capsuleText: '#5E3814',
    peacockBlue: '#185A6B',
    brijGreen: '#445C36',
    oliveTone: '#687A47',
    blossomColor: '#D67C65',
    accentBg: 'rgba(212, 175, 55, 0.16)',
    accentText: '#4F2D0E',
    dividerColor: 'rgba(156, 112, 34, 0.38)',
    watermarkColor: 'rgba(90, 56, 20, 0.035)',
    logoVariant: 'light',
    footerText: '#6F5840',
    landscapeSkyTop: '#EED6B2',
    landscapeSkyBottom: '#E0AC76',
    landscapeHorizon: '#C49263',
    landscapeSilhouette: '#5F4630',
    moonColor: '#FFF7D6',
  },
  porcelain: {
    id: 'porcelain',
    label: 'शुभ्र शारद',
    badgeEn: 'Gallery Ivory',
    isDark: false,
    outerBg: '#EEE8DA',
    cardBg: '#FFFDF9',
    cardGlow: '#FAF4E6',
    gold: '#B45309',
    goldSoft: '#D97706',
    goldHairline: 'rgba(180, 83, 9, 0.20)',
    cardBorder: 'rgba(180, 83, 9, 0.24)',
    innerRule: 'rgba(180, 83, 9, 0.12)',
    titleColor: '#18130E',
    subtitleColor: '#92400E',
    verseColor: '#1C140D',
    meaningColor: '#4A3C2E',
    capsuleBg: 'rgba(180, 83, 9, 0.06)',
    capsuleBorder: 'rgba(180, 83, 9, 0.42)',
    capsuleText: '#78350F',
    peacockBlue: '#0F4C5C',
    brijGreen: '#3C5941',
    oliveTone: '#5C7452',
    blossomColor: '#D97706',
    accentBg: 'rgba(254, 240, 138, 0.55)',
    accentText: '#422006',
    dividerColor: 'rgba(180, 83, 9, 0.34)',
    watermarkColor: 'rgba(28, 20, 13, 0.025)',
    logoVariant: 'light',
    footerText: '#5C4B3B',
    landscapeSkyTop: '#F3ECE0',
    landscapeSkyBottom: '#E6D6B8',
    landscapeHorizon: '#B89B74',
    landscapeSilhouette: '#4A3828',
    moonColor: '#FFFDF7',
  },
  swarna: {
    id: 'swarna',
    label: 'स्वर्ण आरती',
    badgeEn: 'Golden Aarti',
    isDark: false,
    outerBg: '#EAD29B',
    cardBg: '#FDF3D7',
    cardGlow: '#FFF7DF',
    gold: '#A16207',
    goldSoft: '#CA8A04',
    goldHairline: 'rgba(161, 98, 7, 0.28)',
    cardBorder: 'rgba(154, 52, 18, 0.30)',
    innerRule: 'rgba(161, 98, 7, 0.16)',
    titleColor: '#2B1406',
    subtitleColor: '#9A3412',
    verseColor: '#2B1406',
    meaningColor: '#522C13',
    capsuleBg: 'rgba(154, 52, 18, 0.08)',
    capsuleBorder: 'rgba(154, 52, 18, 0.48)',
    capsuleText: '#7C2D12',
    peacockBlue: '#164E63',
    brijGreen: '#445C36',
    oliveTone: '#657845',
    blossomColor: '#C2410C',
    accentBg: 'rgba(234, 179, 8, 0.22)',
    accentText: '#7C2D12',
    dividerColor: 'rgba(154, 52, 18, 0.40)',
    watermarkColor: 'rgba(124, 45, 18, 0.035)',
    logoVariant: 'light',
    footerText: '#6F3C18',
    landscapeSkyTop: '#F8DF9C',
    landscapeSkyBottom: '#E9AA52',
    landscapeHorizon: '#B66F29',
    landscapeSilhouette: '#4A240A',
    moonColor: '#FFF9DF',
  },
  sandhya: {
    id: 'sandhya',
    label: 'कुंकुम सन्ध्या',
    badgeEn: 'Crimson Sandhya',
    isDark: true,
    outerBg: '#120508',
    cardBg: '#220B10',
    cardGlow: '#401820',
    gold: '#E7B963',
    goldSoft: '#F3D388',
    goldHairline: 'rgba(231, 185, 99, 0.30)',
    cardBorder: 'rgba(231, 185, 99, 0.42)',
    innerRule: 'rgba(231, 185, 99, 0.18)',
    titleColor: '#FDF4ED',
    subtitleColor: '#F3D388',
    verseColor: '#FDF4ED',
    meaningColor: '#E8D5CD',
    capsuleBg: 'rgba(231, 185, 99, 0.10)',
    capsuleBorder: 'rgba(231, 185, 99, 0.62)',
    capsuleText: '#F8E3AE',
    peacockBlue: '#0F4C5C',
    brijGreen: '#2E4D3A',
    oliveTone: '#5C775E',
    blossomColor: '#F29F8D',
    accentBg: 'rgba(231, 185, 99, 0.16)',
    accentText: '#F8E3AE',
    dividerColor: 'rgba(231, 185, 99, 0.42)',
    watermarkColor: 'rgba(253, 244, 237, 0.032)',
    logoVariant: 'dark',
    footerText: '#D2B9B2',
    landscapeSkyTop: '#1A070B',
    landscapeSkyBottom: '#4E1622',
    landscapeHorizon: '#63282E',
    landscapeSilhouette: '#160609',
    moonColor: '#FFE5C4',
  },
};

export function resolveShareThemePalette(theme?: AnyShareThemeId): CardPalette {
  if (theme && SHARE_THEMES[theme]) return SHARE_THEMES[theme];
  return SHARE_THEMES.parchment;
}

const TITLE_FAMILY = '"Laila", "Noto Serif Devanagari", Georgia, serif';
const VERSE_FAMILY = '"Laila", "Noto Serif Devanagari", Georgia, serif';
const ACCENT_FAMILY = '"Playfair Display", "Laila", Georgia, serif';

let fontsReadyPromise: Promise<void> | null = null;
const logoCache = new Map<'light' | 'dark', Promise<HTMLImageElement | null>>();
const coverImageCache = new Map<string, Promise<HTMLImageElement | null>>();

const EDITORIAL_ARTWORK: Record<ShareCardThemeId, { cover: string; flute: string }> = {
  nikunj: {
    cover: '/assets/editorial/nikunj-cover.webp',
    flute: '/assets/editorial/nikunj-flute.webp',
  },
  yamuna: {
    cover: '/assets/editorial/yamuna-cover.webp',
    flute: '/assets/editorial/nikunj-flute.webp',
  },
  sandhya: {
    cover: '/assets/editorial/nikunj-cover.webp',
    flute: '/assets/editorial/nikunj-flute.webp',
  },
  parchment: {
    cover: '/assets/editorial/parchment-cover.webp',
    flute: '/assets/editorial/parchment-flute.webp',
  },
  porcelain: {
    cover: '/assets/editorial/parchment-cover.webp',
    flute: '/assets/editorial/parchment-flute.webp',
  },
  swarna: {
    cover: '/assets/editorial/parchment-cover.webp',
    flute: '/assets/editorial/parchment-flute.webp',
  },
};

export async function ensureLailaFontsLoaded(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  if (!fontsReadyPromise) {
    fontsReadyPromise = (async () => {
      try {
        await document.fonts.ready;
        await Promise.allSettled([
          document.fonts.load('400 24px "Laila"'),
          document.fonts.load('500 32px "Laila"'),
          document.fonts.load('600 40px "Laila"'),
          document.fonts.load('700 54px "Laila"'),
          document.fonts.load('italic 400 20px "Playfair Display"'),
          document.fonts.load('600 20px "Playfair Display"'),
        ]);
      } catch {
        // Proceed with loaded fonts if offline/blocked
      }
    })();
  }
  await fontsReadyPromise;
}

function loadOfficialLogo(variant: 'light' | 'dark'): Promise<HTMLImageElement | null> {
  if (typeof Image === 'undefined') return Promise.resolve(null);
  const cached = logoCache.get(variant);
  if (cached) return cached;

  const src = variant === 'dark' ? '/official-logo-dark.svg' : '/official-logo.svg';
  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => {
      if (variant === 'dark') {
        const fallback = new Image();
        fallback.crossOrigin = 'anonymous';
        fallback.onload = () => resolve(fallback);
        fallback.onerror = () => resolve(null);
        fallback.src = '/official-logo.svg';
      } else {
        resolve(null);
      }
    };
    img.src = src;
  });

  logoCache.set(variant, promise);
  return promise;
}

function loadCoverImage(url?: string | null): Promise<HTMLImageElement | null> {
  if (!url || typeof Image === 'undefined') return Promise.resolve(null);
  if (!url.startsWith('blob:') && !url.startsWith('data:')) {
    const cached = coverImageCache.get(url);
    if (cached) return cached;
  }
  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    if (!url.startsWith('blob:') && !url.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
  if (!url.startsWith('blob:') && !url.startsWith('data:')) {
    coverImageCache.set(url, promise);
  }
  return promise;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  rawParagraphs: string[],
  maxWidth: number
): string[] {
  const result: string[] = [];

  for (const raw of rawParagraphs) {
    const clean = (raw || '').replace(/\r/g, '').trim();
    if (!clean) continue;

    const subLines = clean.split('\n');
    for (const sub of subLines) {
      const lineText = sub.trim();
      if (!lineText) continue;

      if (ctx.measureText(lineText).width <= maxWidth) {
        result.push(lineText);
        continue;
      }

      const words = lineText.split(/\s+/).filter(Boolean);
      let current = '';

      for (const word of words) {
        const candidate = current ? `${current} ${word}` : word;
        if (ctx.measureText(candidate).width <= maxWidth) {
          current = candidate;
        } else {
          if (current) {
            result.push(current);
            current = '';
          }
          if (ctx.measureText(word).width > maxWidth) {
            let chunk = '';
            for (const ch of Array.from(word)) {
              const nextChunk = chunk + ch;
              if (ctx.measureText(nextChunk).width > maxWidth && chunk) {
                result.push(chunk);
                chunk = ch;
              } else {
                chunk = nextChunk;
              }
            }
            current = chunk;
          } else {
            current = word;
          }
        }
      }

      if (current) {
        result.push(current);
      }
    }
  }

  return result;
}

function truncateTextToWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  const clean = (text || '').trim();
  if (!clean || maxWidth <= 0) return '';
  if (ctx.measureText(clean).width <= maxWidth) return clean;
  const suffix = '…';
  let lo = 0;
  let hi = clean.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const slice = clean.slice(0, mid) + suffix;
    if (ctx.measureText(slice).width <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return lo > 0 ? clean.slice(0, lo) + suffix : '';
}

function normalizeCaptionTitle(text: string): string {
  return (text || '').trim();
}

function normalizeDocumentHeading(payload: SacredSharePayload): string {
  const raw = (payload.fullDocumentTitle || payload.scriptureName || payload.title || '').trim();
  const parts = raw
    .split(/\s*[•|—]\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
  const unique = parts.filter((p, idx) => parts.indexOf(p) === idx);
  return unique.join(' • ') || raw;
}

/** Splits honorific ("श्री " / "श्रीमद् ") cleanly from cover titles for classic stacked typography */
function splitHonorificCoverTitle(title: string): { honorific?: string; mainTitle: string } {
  const clean = title.trim();
  for (const prefix of ['श्री ', 'श्रीमद् ', 'श्रीमत ']) {
    if (clean.startsWith(prefix) && clean.length > prefix.length + 2) {
      return { honorific: prefix.trim(), mainTitle: clean.slice(prefix.length).trim() };
    }
  }
  return { mainTitle: clean };
}

/**
 * Draws an artwork vignette onto an offscreen canvas with an elliptical destination-in alpha mask
 * so ALL 4 edges feather smoothly to true transparent (0 alpha) without any rectangular border or grey halo.
 */
function drawFeatheredIllustration(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dstX: number,
  dstY: number,
  dstW: number,
  dstH: number,
  mode: 'radial-vignette' | 'vertical-rise',
  blendMode: GlobalCompositeOperation = 'source-over',
  alpha = 1
) {
  const tmp = document.createElement('canvas');
  tmp.width = Math.max(2, Math.round(dstW));
  tmp.height = Math.max(2, Math.round(dstH));
  const tCtx = tmp.getContext('2d')!;
  tCtx.imageSmoothingEnabled = true;
  tCtx.imageSmoothingQuality = 'high';

  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const boxRatio = tmp.width / Math.max(1, tmp.height);
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;
  if (imgRatio > boxRatio) {
    sw = Math.round(img.naturalHeight * boxRatio);
    sx = Math.round((img.naturalWidth - sw) / 2);
  } else {
    sh = Math.round(img.naturalWidth / boxRatio);
    sy = Math.round((img.naturalHeight - sh) * 0.45);
  }
  tCtx.drawImage(img, sx, sy, sw, sh, 0, 0, tmp.width, tmp.height);

  tCtx.globalCompositeOperation = 'destination-in';
  if (mode === 'vertical-rise') {
    const g = tCtx.createLinearGradient(0, 0, 0, tmp.height);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.28, 'rgba(0,0,0,0.88)');
    g.addColorStop(0.86, 'rgba(0,0,0,1)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    tCtx.fillStyle = g;
    tCtx.fillRect(0, 0, tmp.width, tmp.height);
  } else {
    tCtx.save();
    tCtx.translate(tmp.width / 2, tmp.height / 2);
    tCtx.scale(tmp.width / 2, tmp.height / 2);
    const rg = tCtx.createRadialGradient(0, 0, 0.25, 0, 0, 0.98);
    rg.addColorStop(0, 'rgba(0,0,0,1)');
    rg.addColorStop(0.58, 'rgba(0,0,0,0.94)');
    rg.addColorStop(0.84, 'rgba(0,0,0,0.35)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    tCtx.fillStyle = rg;
    tCtx.fillRect(-1.1, -1.1, 2.2, 2.2);
    tCtx.restore();
  }

  ctx.save();
  ctx.globalCompositeOperation = blendMode;
  ctx.globalAlpha = alpha;
  ctx.drawImage(tmp, dstX, dstY, dstW, dstH);
  ctx.restore();

  tmp.width = 0;
  tmp.height = 0;
}

/* ============================================================================
 * 4 SIGNATURE SPIRITUAL MOTIFS (Vector-clean parametric Canvas art)
 * 1. कमल (Gold Lotus) · 2. मोरपंख (Morpankh) · 3. बाँसुरी (Bansuri) · 4. वन-लता (Vana-Lata)
 * ==========================================================================*/

/** 1. Fine Antique Gold Geometric Lotus Blossom */
function drawGoldLotusMotif(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  goldColor: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.strokeStyle = goldColor;
  ctx.fillStyle = goldColor;
  ctx.lineWidth = 1.5;
  ctx.lineJoin = 'round';

  // Center upright lotus petal
  ctx.beginPath();
  ctx.moveTo(0, 7);
  ctx.bezierCurveTo(-7, -2, -6, -12, 0, -17);
  ctx.bezierCurveTo(6, -12, 7, -2, 0, 7);
  ctx.stroke();

  // Inner flanking petals (±26°)
  for (const dir of [-1, 1]) {
    ctx.save();
    ctx.rotate(dir * 0.46);
    ctx.beginPath();
    ctx.moveTo(0, 7);
    ctx.bezierCurveTo(-5, -1, -5, -10, 0, -15);
    ctx.bezierCurveTo(5, -10, 5, -1, 0, 7);
    ctx.stroke();
    ctx.restore();
  }

  // Outer spread petals (±54°)
  for (const dir of [-1, 1]) {
    ctx.save();
    ctx.rotate(dir * 0.94);
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.bezierCurveTo(-4, 0, -4, -9, 0, -13);
    ctx.bezierCurveTo(4, -9, 4, 0, 0, 8);
    ctx.stroke();
    ctx.restore();
  }

  // Delicate calyx bowl arc underneath
  ctx.beginPath();
  ctx.moveTo(-14, 7);
  ctx.quadraticCurveTo(0, 12, 14, 7);
  ctx.stroke();

  // Subtle center bindu
  ctx.beginPath();
  ctx.arc(0, -5, 1.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/** Fine horizontal divider centered with the Gold Lotus */
function drawLotusRuleDivider(
  ctx: CanvasRenderingContext2D,
  cx: number,
  y: number,
  halfSpan: number,
  palette: CardPalette
) {
  ctx.save();
  const clearR = 24;
  if (halfSpan > clearR + 12) {
    const gradLeft = ctx.createLinearGradient(cx - halfSpan, y, cx - clearR, y);
    gradLeft.addColorStop(0, 'rgba(212, 175, 55, 0)');
    gradLeft.addColorStop(0.55, palette.dividerColor);
    gradLeft.addColorStop(1, palette.gold);
    ctx.strokeStyle = gradLeft;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx - halfSpan, y);
    ctx.lineTo(cx - clearR, y);
    ctx.stroke();

    const gradRight = ctx.createLinearGradient(cx + clearR, y, cx + halfSpan, y);
    gradRight.addColorStop(0, palette.gold);
    gradRight.addColorStop(0.45, palette.dividerColor);
    gradRight.addColorStop(1, 'rgba(212, 175, 55, 0)');
    ctx.strokeStyle = gradRight;
    ctx.beginPath();
    ctx.moveTo(cx + clearR, y);
    ctx.lineTo(cx + halfSpan, y);
    ctx.stroke();
  }
  drawGoldLotusMotif(ctx, cx, y + 2, 0.92, palette.gold);
  ctx.restore();
}

/** Crisp horizontal running header rule flaking scripture name */
function drawRunningHeaderRule(
  ctx: CanvasRenderingContext2D,
  cx: number,
  y: number,
  totalW: number,
  scriptureName: string,
  palette: CardPalette
) {
  ctx.save();
  ctx.font = `600 18px ${VERSE_FAMILY}`;
  const cleanName = truncateTextToWidth(ctx, normalizeCaptionTitle(scriptureName), totalW * 0.54);
  const textW = ctx.measureText(cleanName).width;
  const gap = 18;
  const lineStart = cx - totalW / 2;
  const lineEnd = cx + totalW / 2;
  const leftLineEnd = cx - textW / 2 - gap;
  const rightLineStart = cx + textW / 2 + gap;

  ctx.strokeStyle = palette.goldHairline;
  ctx.lineWidth = 1;
  if (leftLineEnd > lineStart) {
    ctx.beginPath();
    ctx.moveTo(lineStart, y);
    ctx.lineTo(leftLineEnd, y);
    ctx.stroke();
  }
  if (rightLineStart < lineEnd) {
    ctx.beginPath();
    ctx.moveTo(rightLineStart, y);
    ctx.lineTo(lineEnd, y);
    ctx.stroke();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = palette.subtitleColor;
  ctx.fillText(cleanName, cx, y + 1);
  ctx.restore();
}

/** 2. Iridescent Morpankh (Peacock Feather) Motif */
function drawMorpankhMotif(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  angleDeg: number,
  palette: CardPalette
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((angleDeg * Math.PI) / 180);
  ctx.scale(scale, scale);

  // Subtle green-gold radiating barbules along upper plume
  ctx.strokeStyle = palette.gold;
  ctx.lineWidth = 0.9;
  for (let i = -8; i <= 8; i++) {
    const t = i / 8;
    const baseY = -6 + Math.abs(t) * 18;
    const tipX = t * 24;
    const tipY = -28 + Math.abs(t) * 20;
    ctx.globalAlpha = 0.42 + (1 - Math.abs(t)) * 0.35;
    ctx.beginPath();
    ctx.moveTo(0, baseY);
    ctx.quadraticCurveTo(tipX * 0.65, baseY - 12, tipX, tipY);
    ctx.stroke();
  }

  // Lower stem barbules
  for (let s = 10; s <= 40; s += 5) {
    ctx.globalAlpha = 0.38;
    const spread = Math.max(4, 16 - s * 0.25);
    ctx.beginPath();
    ctx.moveTo(0, s);
    ctx.lineTo(-spread, s + 8);
    ctx.moveTo(0, s);
    ctx.lineTo(spread, s + 8);
    ctx.stroke();
  }

  // Outer Brij Olive-Green Plume Halo
  ctx.globalAlpha = 0.88;
  ctx.beginPath();
  ctx.ellipse(0, -14, 14, 18, 0, 0, Math.PI * 2);
  ctx.fillStyle = palette.brijGreen;
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = palette.gold;
  ctx.stroke();

  // Middle Gold Crest Ring
  ctx.globalAlpha = 0.95;
  ctx.beginPath();
  ctx.ellipse(0, -15, 9.8, 12.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = palette.goldSoft;
  ctx.fill();

  // Inner Peacock Sapphire Blue Eye
  ctx.beginPath();
  ctx.ellipse(0, -15.5, 6.8, 9.0, 0, 0, Math.PI * 2);
  ctx.fillStyle = palette.peacockBlue;
  ctx.fill();

  // Heart crescent cutout
  ctx.beginPath();
  ctx.ellipse(0, -13.5, 3.6, 5.2, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#07131B';
  ctx.fill();

  // Luminous Gold Rachis Quill Stem
  ctx.globalAlpha = 0.92;
  ctx.strokeStyle = palette.gold;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-2, 46);
  ctx.quadraticCurveTo(1, 18, 0, -14);
  ctx.stroke();

  ctx.restore();
}

/** 3. Refined Golden Bamboo Flute (Bansuri) Motif */
function drawBansuriMotif(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  length: number,
  angleDeg: number,
  palette: CardPalette
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((angleDeg * Math.PI) / 180);

  const half = length / 2;
  const r = 6.5;

  // Slender tapered flute cylinder
  const tubeGrad = ctx.createLinearGradient(0, -r, 0, r);
  tubeGrad.addColorStop(0, palette.goldSoft);
  tubeGrad.addColorStop(0.45, palette.gold);
  tubeGrad.addColorStop(1, palette.isDark ? '#705212' : '#7D5817');

  drawRoundedRect(ctx, -half, -r, length, r * 2, r);
  ctx.fillStyle = tubeGrad;
  ctx.fill();
  ctx.strokeStyle = palette.goldHairline;
  ctx.lineWidth = 0.8;
  ctx.stroke();

  // Decorative silk & gold bands near ends
  ctx.fillStyle = palette.peacockBlue;
  for (const bx of [-half + length * 0.14, -half + length * 0.17, half - length * 0.09]) {
    ctx.fillRect(bx, -r, 3.2, r * 2);
  }

  // Embouchure & 6 traditional finger tone holes
  ctx.fillStyle = palette.isDark ? '#0B0B0B' : '#3A210E';
  const embX = -half + length * 0.24;
  ctx.beginPath();
  ctx.ellipse(embX, 0, 3.6, 2.8, 0, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 6; i++) {
    const hx = -half + length * (0.42 + i * 0.072);
    ctx.beginPath();
    ctx.ellipse(hx, 0, 2.7, 2.3, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/** Restrained Morpankh + Bansuri Devotional Vignette */
function drawDevotionalRestingSignature(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  palette: CardPalette
) {
  ctx.save();
  ctx.globalAlpha = palette.isDark ? 0.88 : 0.78;
  drawMorpankhMotif(ctx, cx + 18, cy - 8, 1.02, 24, palette);
  drawBansuriMotif(ctx, cx - 10, cy + 12, 220, -4, palette);
  ctx.restore();
}

/** 4. Airy Vana-Lata (Kadamb / Jasmine Botanical Foliage Corner — Cover & Posters Only) */
function drawVanaLataCorner(
  ctx: CanvasRenderingContext2D,
  originX: number,
  originY: number,
  span: number,
  flipX: boolean,
  palette: CardPalette
) {
  ctx.save();
  ctx.translate(originX, originY);
  if (flipX) ctx.scale(-1, 1);
  ctx.globalAlpha = palette.isDark ? 0.56 : 0.44;

  // Main creeping stem arcs
  ctx.strokeStyle = palette.oliveTone;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, 12);
  ctx.bezierCurveTo(span * 0.32, span * 0.14, span * 0.45, span * 0.48, span * 0.16, span * 0.82);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.bezierCurveTo(span * 0.44, span * 0.08, span * 0.78, span * 0.16, span * 0.96, span * 0.06);
  ctx.stroke();

  // Gentle pointed leaves
  const leaves = [
    { x: span * 0.18, y: span * 0.16, ang: 0.7, len: 19 },
    { x: span * 0.28, y: span * 0.34, ang: 1.15, len: 22 },
    { x: span * 0.25, y: span * 0.56, ang: 1.5, len: 18 },
    { x: span * 0.42, y: span * 0.11, ang: -0.3, len: 21 },
    { x: span * 0.66, y: span * 0.12, ang: 0.15, len: 19 },
    { x: span * 0.12, y: span * 0.44, ang: 2.2, len: 16 },
  ];

  for (const lf of leaves) {
    ctx.save();
    ctx.translate(lf.x, lf.y);
    ctx.rotate(lf.ang);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(lf.len * 0.5, -lf.len * 0.32, lf.len, 0);
    ctx.quadraticCurveTo(lf.len * 0.5, lf.len * 0.32, 0, 0);
    ctx.fillStyle = palette.brijGreen;
    ctx.fill();
    ctx.strokeStyle = palette.oliveTone;
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.restore();
  }

  // Tiny 5-petal Jasmine blossoms
  const blossoms = [
    { x: span * 0.22, y: span * 0.24, r: 5.5 },
    { x: span * 0.54, y: span * 0.14, r: 4.8 },
    { x: span * 0.21, y: span * 0.68, r: 4.2 },
  ];
  for (const bl of blossoms) {
    ctx.save();
    ctx.translate(bl.x, bl.y);
    ctx.fillStyle = palette.blossomColor;
    for (let k = 0; k < 5; k++) {
      ctx.rotate((Math.PI * 2) / 5);
      ctx.beginPath();
      ctx.ellipse(bl.r, 0, bl.r * 0.72, bl.r * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = palette.gold;
    ctx.beginPath();
    ctx.arc(0, 0, 1.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

/** Graceful Cusped Temple Arch (Mehraab) cradling Morpankh emblem on Cover Page */
function drawMehraabArchHeader(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  archW: number,
  archH: number,
  palette: CardPalette
) {
  ctx.save();
  const half = archW / 2;
  ctx.strokeStyle = palette.gold;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx - half, topY + archH);
  ctx.lineTo(cx - half, topY + archH * 0.52);
  ctx.quadraticCurveTo(cx - half * 0.65, topY + archH * 0.28, cx - half * 0.34, topY + archH * 0.22);
  ctx.quadraticCurveTo(cx - half * 0.12, topY + archH * 0.14, cx, topY);
  ctx.quadraticCurveTo(cx + half * 0.12, topY + archH * 0.14, cx + half * 0.34, topY + archH * 0.22);
  ctx.quadraticCurveTo(cx + half * 0.65, topY + archH * 0.28, cx + half, topY + archH * 0.52);
  ctx.lineTo(cx + half, topY + archH);
  ctx.stroke();
  ctx.restore();
}

/** Serene Yamuna Moonlit Ghat / Braj Sandhya Landscape Silhouette for Cover Artwork */
function drawAtmosphereCoverScene(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  palette: CardPalette
) {
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, 14);
  ctx.clip();

  // Sky -> Yamuna River vertical atmosphere
  const horizonY = y + h * 0.62;
  const skyGrad = ctx.createLinearGradient(0, y, 0, horizonY);
  skyGrad.addColorStop(0, 'rgba(0,0,0,0)');
  skyGrad.addColorStop(0.28, palette.landscapeSkyTop);
  skyGrad.addColorStop(1, palette.landscapeSkyBottom);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(x, y, w, horizonY - y);

  // Luminous Moon / Sandhya Sun Orb + Soft Reflection
  const orbX = x + w * 0.58;
  const orbY = horizonY - h * 0.22;
  const glowGrad = ctx.createRadialGradient(orbX, orbY, 4, orbX, orbY, 96);
  glowGrad.addColorStop(0, palette.moonColor);
  glowGrad.addColorStop(0.26, palette.isDark ? 'rgba(212, 175, 55, 0.35)' : 'rgba(255, 224, 150, 0.55)');
  glowGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glowGrad;
  ctx.fillRect(x, y, w, h);

  ctx.beginPath();
  ctx.arc(orbX, orbY, 21, 0, Math.PI * 2);
  ctx.fillStyle = palette.moonColor;
  ctx.fill();

  // Yamuna River Water + Shimmering Light Path
  const waterGrad = ctx.createLinearGradient(0, horizonY, 0, y + h);
  waterGrad.addColorStop(0, palette.landscapeSkyBottom);
  waterGrad.addColorStop(1, palette.cardBg);
  ctx.fillStyle = waterGrad;
  ctx.fillRect(x, horizonY, w, y + h - horizonY);

  ctx.fillStyle = palette.moonColor;
  for (let i = 0; i < 12; i++) {
    const ry = horizonY + 8 + i * 7.5;
    const rw = Math.max(12, 54 - i * 2.8);
    ctx.globalAlpha = Math.max(0.08, 0.36 - i * 0.025);
    drawRoundedRect(ctx, orbX - rw / 2 + Math.sin(i * 1.3) * 4, ry, rw, 2.2, 1);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Distant Vrindavan Temple Chhatri Dome Silhouettes along Ghat
  ctx.fillStyle = palette.landscapeSilhouette;
  ctx.beginPath();
  ctx.moveTo(x, horizonY + 4);
  ctx.lineTo(x + w * 0.58, horizonY + 4);
  ctx.lineTo(x + w * 0.64, horizonY - 10);
  // Central Chhatri Pavilion
  ctx.lineTo(x + w * 0.72, horizonY - 12);
  ctx.lineTo(x + w * 0.72, horizonY - 34);
  ctx.quadraticCurveTo(x + w * 0.78, horizonY - 62, x + w * 0.84, horizonY - 34);
  ctx.lineTo(x + w * 0.84, horizonY - 12);
  // Secondary small dome
  ctx.lineTo(x + w * 0.89, horizonY - 24);
  ctx.quadraticCurveTo(x + w * 0.92, horizonY - 38, x + w * 0.95, horizonY - 24);
  ctx.lineTo(x + w, horizonY - 10);
  ctx.lineTo(x + w, horizonY + 12);
  ctx.lineTo(x, horizonY + 12);
  ctx.closePath();
  ctx.fill();

  // Warm tiny lantern glow inside Chhatri
  ctx.fillStyle = palette.goldSoft;
  ctx.globalAlpha = palette.isDark ? 0.75 : 0.45;
  ctx.beginPath();
  ctx.arc(x + w * 0.78, horizonY - 22, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Soft seamless fade into top & bottom edges of page canvas
  const fadeTop = ctx.createLinearGradient(0, y, 0, y + 60);
  fadeTop.addColorStop(0, palette.cardBg);
  fadeTop.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = fadeTop;
  ctx.fillRect(x, y, w, 60);

  const fadeBottom = ctx.createLinearGradient(0, y + h - 42, 0, y + h);
  fadeBottom.addColorStop(0, 'rgba(0,0,0,0)');
  fadeBottom.addColorStop(1, palette.cardBg);
  ctx.fillStyle = fadeBottom;
  ctx.fillRect(x, y + h - 42, w, 42);

  ctx.restore();
}

/** Computes cover crop rectangle inside (x, y, w, h) honoring CoverFocusMode & focusYRatio */
function drawCoveredImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  focusMode: CoverFocusMode = 'auto',
  focusYRatio = 0.35
) {
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const boxRatio = w / Math.max(1, h);
  let drawW = w;
  let drawH = h;
  let drawX = x;
  let drawY = y;

  if (focusMode === 'contain') {
    if (imgRatio > boxRatio) {
      drawW = w;
      drawH = w / Math.max(0.01, imgRatio);
      drawY = y + (h - drawH) / 2;
    } else {
      drawH = h;
      drawW = h * imgRatio;
      drawX = x + (w - drawW) / 2;
    }
  } else {
    const yRatio =
      focusMode === 'top' ? 0.14 : focusMode === 'center' ? 0.5 : Math.min(0.85, Math.max(0.1, focusYRatio));
    if (imgRatio > boxRatio) {
      drawH = h;
      drawW = h * imgRatio;
      drawX = x + (w - drawW) / 2;
    } else {
      drawW = w;
      drawH = w / Math.max(0.01, imgRatio);
      drawY = y + (h - drawH) * yRatio;
    }
  }
  ctx.drawImage(img, drawX, drawY, drawW, drawH);
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? `${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`
      : clean.slice(0, 6);
  const num = Number.parseInt(full, 16);
  if (!Number.isFinite(num)) return `rgba(28, 20, 13, ${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Modern Artist Style 1: Luminous Seamless Merge ("दीप्ति विलय")
 * Bleeds artwork gently across the upper canvas with a smooth multi-stop vertical luminosity
 * fade + side edge softness so photography & calligraphy share one uninterrupted canvas.
 */
function drawAtmosphericMergedHero(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  palette: CardPalette,
  focusMode: CoverFocusMode = 'auto',
  focusYRatio = 0.28
) {
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.clip();

  ctx.fillStyle = palette.cardBg;
  ctx.fillRect(x, y, w, h);

  drawCoveredImage(ctx, img, x, y, w, h, focusMode, Math.min(0.42, focusYRatio));

  // Top readability scrim matching exact card surface so scripture eyebrow stays crisp
  const topScrim = ctx.createLinearGradient(0, y, 0, y + 128);
  topScrim.addColorStop(0, hexToRgba(palette.cardBg, 0.94));
  topScrim.addColorStop(0.44, hexToRgba(palette.cardBg, 0.56));
  topScrim.addColorStop(1, hexToRgba(palette.cardBg, 0));
  ctx.fillStyle = topScrim;
  ctx.fillRect(x, y, w, 128);

  // Soft lateral side vignettes dissolving hard rectangular side walls cleanly
  const sideSpan = Math.round(w * 0.14);
  const leftFade = ctx.createLinearGradient(x, 0, x + sideSpan, 0);
  leftFade.addColorStop(0, hexToRgba(palette.cardBg, 0.72));
  leftFade.addColorStop(1, hexToRgba(palette.cardBg, 0));
  ctx.fillStyle = leftFade;
  ctx.fillRect(x, y, sideSpan, h);

  const rightFade = ctx.createLinearGradient(x + w - sideSpan, 0, x + w, 0);
  rightFade.addColorStop(0, hexToRgba(palette.cardBg, 0));
  rightFade.addColorStop(1, hexToRgba(palette.cardBg, 0.72));
  ctx.fillStyle = rightFade;
  ctx.fillRect(x + w - sideSpan, y, sideSpan, h);

  // Deep multi-stop atmospheric dissolve reaching 100% palette.cardBg 28px above base edge
  const fadeStart = y + Math.round(h * 0.44);
  const fadeEnd = y + h - 26;
  const mergeGrad = ctx.createLinearGradient(0, fadeStart, 0, fadeEnd);
  mergeGrad.addColorStop(0, hexToRgba(palette.cardBg, 0));
  mergeGrad.addColorStop(0.42, hexToRgba(palette.cardBg, 0.48));
  mergeGrad.addColorStop(0.76, hexToRgba(palette.cardBg, 0.90));
  mergeGrad.addColorStop(1, palette.cardBg);
  ctx.fillStyle = mergeGrad;
  ctx.fillRect(x, fadeStart, w, fadeEnd - fadeStart + 2);

  // Solid base cover cap across bottom 28px guaranteeing zero edge or overflow stripe
  ctx.fillStyle = palette.cardBg;
  ctx.fillRect(x, fadeEnd - 2, w, h - (fadeEnd - y) + 6);

  ctx.restore();
}

/**
 * Modern Artist Style 2: Feathered Split Panel for `editorial-folio` spread
 * Keeps portrait proportions un-cropped while blending cleanly rightward into typography!
 */
function drawEditorialFolioPortraitPanel(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  palette: CardPalette,
  focusMode: CoverFocusMode = 'auto',
  focusYRatio = 0.25
) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.arcTo(x, y + h, x, y + h - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
  ctx.clip();

  ctx.fillStyle = palette.cardBg;
  ctx.fillRect(x, y, w, h);

  drawCoveredImage(ctx, img, x, y, w, h, focusMode, focusYRatio);

  // Soft rightward gradient feather dissolving artwork smoothly into exact palette surface
  const featherW = Math.round(w * 0.36);
  const rightMelt = ctx.createLinearGradient(x + w - featherW, 0, x + w, 0);
  rightMelt.addColorStop(0, hexToRgba(palette.cardBg, 0));
  rightMelt.addColorStop(0.62, hexToRgba(palette.cardBg, 0.72));
  rightMelt.addColorStop(1, palette.cardBg);
  ctx.fillStyle = rightMelt;
  ctx.fillRect(x + w - featherW, y, featherW + 2, h);

  ctx.restore();
}

/** Draws focal user-selected Darshan illustration cleanly without clutter stamps or dark grey fade artifacts */
function drawEditorialDarshanShowcase(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  palette: CardPalette,
  focusMode: CoverFocusMode = 'auto',
  focusYRatio = 0.35
) {
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.clip();

  ctx.fillStyle = palette.cardBg;
  ctx.fillRect(x, y, w, h);

  drawCoveredImage(ctx, img, x, y, w, h, focusMode, focusYRatio);
  ctx.restore();

  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.strokeStyle = palette.goldHairline;
  ctx.lineWidth = 1.25;
  ctx.stroke();
  ctx.restore();
}

/** Small outlined gold capsule pill ("॥ पद १ ॥") */
function drawOutlinedVerseCapsule(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  label: string,
  palette: CardPalette,
  fontSize = 19,
  maxWidth = 420
) {
  ctx.save();
  ctx.font = `600 ${fontSize}px ${VERSE_FAMILY}`;
  const trimmed = truncateTextToWidth(ctx, label, maxWidth - 40);
  const pillW = Math.min(maxWidth, Math.max(126, ctx.measureText(trimmed).width + 44));
  const pillH = Math.round(fontSize * 1.88);
  const r = pillH / 2;

  drawRoundedRect(ctx, cx - pillW / 2, cy - pillH / 2, pillW, pillH, r);
  ctx.fillStyle = palette.capsuleBg;
  ctx.fill();
  ctx.strokeStyle = palette.capsuleBorder;
  ctx.lineWidth = 1.25;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = palette.capsuleText;
  ctx.fillText(trimmed, cx, cy + 1);
  ctx.restore();
}

function drawAtmosphericBackdrop(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  palette: CardPalette,
  logoImg: HTMLImageElement | null,
  withBorder: boolean
) {
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.clip();

  ctx.fillStyle = palette.cardBg;
  ctx.fillRect(x, y, w, h);

  // Whispered soft candlelight glow behind center typography
  const rad = ctx.createRadialGradient(x + w * 0.5, y + h * 0.44, 24, x + w * 0.5, y + h * 0.44, w * 0.72);
  rad.addColorStop(0, palette.cardGlow);
  rad.addColorStop(1, palette.cardBg);
  ctx.globalAlpha = 0.72;
  ctx.fillStyle = rad;
  ctx.fillRect(x, y, w, h);
  ctx.globalAlpha = 1;

  // Faint non-intrusive sanctuary crest behind poem
  if (logoImg) {
    ctx.save();
    ctx.globalAlpha = palette.isDark ? 0.024 : 0.022;
    const ew = Math.min(w * 0.3, 250);
    const eh = ew * (259 / 272);
    ctx.drawImage(logoImg, x + (w - ew) / 2, y + h * 0.5 - eh / 2, ew, eh);
    ctx.restore();
  }

  ctx.restore();

  if (withBorder) {
    ctx.save();
    drawRoundedRect(ctx, x, y, w, h, radius);
    ctx.strokeStyle = palette.cardBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }
}

function getDomainDisplay(payload: SacredSharePayload): string {
  if (payload.domainLabel) return payload.domainLabel;
  try {
    const url = new URL(payload.shareUrl);
    return url.hostname;
  } catch {
    return 'bhav.vrindopnishad.in';
  }
}

interface VerseStudyData {
  meaningLines: string[];
  glossaryLines: string[];
}

function buildVerseStudyData(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  meaning: string | undefined,
  maxTextWidth: number,
  meaningFont: string,
  glossaryFont: string,
  enabled: boolean
): VerseStudyData {
  if (!enabled) return { meaningLines: [], glossaryLines: [] };

  let meaningLines: string[] = [];
  if (meaning && meaning.trim()) {
    ctx.font = meaningFont;
    meaningLines = wrapTextLines(ctx, [meaning.trim()], maxTextWidth);
  }

  let glossaryLines: string[] = [];
  const terms = extractVerseDictionaryWords(lines.join(' ')).slice(0, 3);
  if (terms.length > 0) {
    ctx.font = glossaryFont;
    const joined = terms.map((t) => `${t.word} (${t.translit}): ${t.meaning}`).join('  •  ');
    glossaryLines = wrapTextLines(ctx, [joined], maxTextWidth);
  }

  return { meaningLines, glossaryLines };
}

function measureStudyHeight(
  data: VerseStudyData,
  meaningLineH: number,
  glossaryLineH: number
): number {
  if (data.meaningLines.length === 0 && data.glossaryLines.length === 0) return 0;
  let h = 16;
  if (data.meaningLines.length > 0) {
    h += 28 + data.meaningLines.length * meaningLineH;
  }
  if (data.glossaryLines.length > 0) {
    if (data.meaningLines.length > 0) h += 16;
    h += 24 + data.glossaryLines.length * glossaryLineH;
  }
  return h + 12;
}

function drawEditorialStudyNotes(
  ctx: CanvasRenderingContext2D,
  cx: number,
  leftX: number,
  _maxW: number,
  y: number,
  palette: CardPalette,
  data: VerseStudyData,
  options: {
    meaningFont: string;
    meaningLineH: number;
    glossaryFont: string;
    glossaryLineH: number;
    centered?: boolean;
  }
): void {
  let curY = y + 8;
  ctx.save();
  ctx.textBaseline = 'middle';

  if (data.meaningLines.length > 0) {
    ctx.textAlign = 'center';
    ctx.font = `600 17px ${VERSE_FAMILY}`;
    ctx.fillStyle = palette.subtitleColor;
    ctx.fillText('भावार्थ एवं मर्म', cx, curY);
    curY += 28;

    ctx.font = options.meaningFont;
    ctx.fillStyle = palette.meaningColor;
    ctx.textAlign = options.centered ? 'center' : 'left';
    const textAnchorX = options.centered ? cx : leftX;
    for (const mLine of data.meaningLines) {
      ctx.fillText(mLine, textAnchorX, curY);
      curY += options.meaningLineH;
    }
  }

  if (data.glossaryLines.length > 0) {
    if (data.meaningLines.length > 0) curY += 12;
    ctx.textAlign = 'center';
    ctx.font = `600 15px ${VERSE_FAMILY}`;
    ctx.fillStyle = palette.subtitleColor;
    ctx.fillText('शब्द-संदर्भ', cx, curY);
    curY += 22;

    ctx.font = options.glossaryFont;
    ctx.fillStyle = palette.footerText;
    for (const gLine of data.glossaryLines) {
      ctx.fillText(gLine, cx, curY);
      curY += options.glossaryLineH;
    }
  }
  ctx.restore();
}

function measureCoupletVerseHeight(wrappedLines: string[], lineHeight: number): number {
  if (wrappedLines.length === 0) return 0;
  let total = 0;
  for (let i = 0; i < wrappedLines.length; i++) {
    total += lineHeight;
    if (wrappedLines.length >= 4 && i % 2 === 1 && i < wrappedLines.length - 1) {
      total += 12;
    }
  }
  return total;
}

/**
 * Renders the collectible single-verse Poster JPEG (`1080px` wide) embodying:
 * "Less decoration. More devotion. More poetry. One identity, two atmospheres."
 */
export async function renderSingleShareCardCanvas(
  payload: SacredSharePayload,
  options: RenderCardOptions = {}
): Promise<HTMLCanvasElement> {
  await ensureLailaFontsLoaded();
  const palette = resolveShareThemePalette(options.theme);
  const includeInsights = options.includeMeaning !== false;
  const includeRoman = Boolean(options.includeRoman);
  const requestedLayout = options.layout;
  const rawCoverImg = requestedLayout === 'minimal-typographic' ? null : await loadCoverImage(options.backgroundImageUrl);
  const layout: ShareLayoutStyle =
    requestedLayout || (rawCoverImg ? 'atmospheric-blend' : 'minimal-typographic');
  const coverImg = layout === 'minimal-typographic' ? null : rawCoverImg;

  const [logoImg, fluteArtImg] = await Promise.all([
    loadOfficialLogo(palette.logoVariant),
    loadCoverImage(EDITORIAL_ARTWORK[palette.id].flute),
  ]);

  // LAYOUT B: Modern Asymmetric Magazine Folio Spread (1280 x 880+) — keeps vertical portraits un-cropped!
  if (layout === 'editorial-folio' && coverImg) {
    const W = 1320;
    const outerPad = 30;
    const cardX = outerPad;
    const cardY = outerPad;
    const cardW = W - outerPad * 2; // 1260
    const cardRadius = 26;
    const leftImgW = 528; // matches portrait 0.62..0.80 cleanly!
    const textX = cardX + leftImgW + 52;
    const textW = cardX + cardW - 56 - textX;
    const cxText = textX + textW / 2;

    const probeCanvas = document.createElement('canvas');
    probeCanvas.width = W;
    probeCanvas.height = 80;
    const pCtx = probeCanvas.getContext('2d')!;

    const lineCount = payload.lines.length;
    const verseFontSize = lineCount > 10 ? 29 : lineCount > 6 ? 33 : 38;
    const verseLineHeight = Math.round(verseFontSize * 1.66);
    pCtx.font = `500 ${verseFontSize}px ${VERSE_FAMILY}`;
    const wrappedVerseLines = wrapTextLines(pCtx, payload.lines, textW);

    const romanFontSize = lineCount > 10 ? 17 : 20;
    const romanLineHeight = Math.round(romanFontSize * 1.46);
    pCtx.font = `italic 400 ${romanFontSize}px ${ACCENT_FAMILY}`;
    const rawRomanLines = includeRoman
      ? payload.lines.map((l) => transliterateDevanagari(l)).filter(Boolean)
      : [];
    const wrappedRomanLines = rawRomanLines.length > 0 ? wrapTextLines(pCtx, rawRomanLines, textW) : [];

    const meaningFontSize = 20;
    const meaningLineHeight = Math.round(meaningFontSize * 1.56);
    const glossaryFontSize = 16;
    const glossaryLineHeight = Math.round(glossaryFontSize * 1.44);
    const studyData = buildVerseStudyData(
      pCtx,
      payload.lines,
      payload.meaning,
      textW,
      `400 ${meaningFontSize}px ${VERSE_FAMILY}`,
      `400 ${glossaryFontSize}px ${VERSE_FAMILY}`,
      includeInsights
    );
    const studyBoxH = measureStudyHeight(studyData, meaningLineHeight, glossaryLineHeight);

    const verseBodyH = measureCoupletVerseHeight(wrappedVerseLines, verseLineHeight);
    const romanBodyH = wrappedRomanLines.length > 0 ? 24 + wrappedRomanLines.length * romanLineHeight : 0;
    const contentH =
      140 +
      (payload.verseLabel ? 46 : 0) +
      (payload.raga || payload.author ? 34 : 0) +
      verseBodyH +
      romanBodyH +
      (studyBoxH > 0 ? studyBoxH + 34 : 28) +
      88;

    const cardH = Math.max(820, contentH);
    const H = cardH + outerPad * 2;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = palette.outerBg;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.shadowColor = palette.isDark ? 'rgba(0,0,0,0.58)' : 'rgba(58, 33, 14, 0.14)';
    ctx.shadowBlur = 30;
    ctx.shadowOffsetY = 10;
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, cardRadius);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.restore();

    drawAtmosphericBackdrop(ctx, cardX, cardY, cardW, cardH, cardRadius, palette, logoImg, true);
    drawEditorialFolioPortraitPanel(
      ctx,
      coverImg,
      cardX + 1,
      cardY + 1,
      leftImgW,
      cardH - 2,
      cardRadius - 1,
      palette,
      options.coverFocusMode || 'auto',
      options.coverFocusY ?? 0.26
    );

    // Subtle vertical editorial rule framing the typographic sanctuary
    ctx.save();
    ctx.strokeStyle = palette.goldHairline;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(textX - 24, cardY + 54);
    ctx.lineTo(textX - 24, cardY + cardH - 54);
    ctx.stroke();
    ctx.restore();

    let ry = cardY + 62;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `700 18px ${VERSE_FAMILY}`;
    ctx.fillStyle = palette.subtitleColor;
    ctx.fillText(truncateTextToWidth(ctx, payload.scriptureName || 'वृन्दोपनिषद् संग्रह', textW - 20), textX, ry);
    ry += 38;

    if (payload.verseLabel) {
      const capW = Math.min(260, ctx.measureText(payload.verseLabel).width + 44);
      drawOutlinedVerseCapsule(ctx, textX + capW / 2, ry + 8, payload.verseLabel, palette, 17, 320);
      ry += 44;
    }

    const subMeta = [
      payload.author && payload.author !== payload.scriptureName ? payload.author : undefined,
      payload.raga ? `राग ${payload.raga}` : undefined,
    ]
      .filter(Boolean)
      .join('  •  ');
    if (subMeta) {
      ctx.textAlign = 'left';
      ctx.font = `italic 500 17px ${VERSE_FAMILY}`;
      ctx.fillStyle = palette.subtitleColor;
      ctx.fillText(truncateTextToWidth(ctx, subMeta, textW), textX, ry + 6);
      ry += 34;
    }

    // Center remaining poem gracefully vertically
    const remSpace = Math.max(0, cardY + cardH - 96 - ry - (verseBodyH + romanBodyH + studyBoxH + 24));
    ry += Math.round(remSpace * 0.35) + 12;

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `500 ${verseFontSize}px ${VERSE_FAMILY}`;
    ctx.fillStyle = palette.verseColor;
    for (let i = 0; i < wrappedVerseLines.length; i++) {
      ctx.fillText(wrappedVerseLines[i], textX, ry);
      ry += verseLineHeight;
      if (wrappedVerseLines.length >= 4 && i % 2 === 1 && i < wrappedVerseLines.length - 1) {
        ry += 10;
      }
    }

    if (wrappedRomanLines.length > 0) {
      ry += 8;
      ctx.font = `italic 400 ${romanFontSize}px ${ACCENT_FAMILY}`;
      ctx.fillStyle = palette.footerText;
      for (const rLine of wrappedRomanLines) {
        ctx.fillText(rLine, textX, ry);
        ry += romanLineHeight;
      }
    }

    if (studyBoxH > 0) {
      ry += 18;
      ctx.strokeStyle = palette.goldHairline;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(textX, ry);
      ctx.lineTo(textX + Math.min(textW, 240), ry);
      ctx.stroke();
      ry += 18;
      drawEditorialStudyNotes(ctx, cxText, textX, textW, ry, palette, studyData, {
        meaningFont: `400 ${meaningFontSize}px ${VERSE_FAMILY}`,
        meaningLineH: meaningLineHeight,
        glossaryFont: `400 ${glossaryFontSize}px ${VERSE_FAMILY}`,
        glossaryLineH: glossaryLineHeight,
        centered: false,
      });
    }

    const fY = cardY + cardH - 46;
    ctx.strokeStyle = palette.goldHairline;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(textX, fY - 26);
    ctx.lineTo(cardX + cardW - 56, fY - 26);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.font = `600 18px ${TITLE_FAMILY}`;
    ctx.fillStyle = palette.titleColor;
    ctx.fillText('वृन्दोपनिषद्', textX, fY);
    ctx.textAlign = 'right';
    ctx.font = `italic 500 16px ${ACCENT_FAMILY}`;
    ctx.fillStyle = palette.subtitleColor;
    ctx.fillText(getDomainDisplay(payload), cardX + cardW - 56, fY);

    probeCanvas.width = 0;
    probeCanvas.height = 0;
    return canvas;
  }

  const W = 1080;
  const outerPad = 32;
  const cardX = outerPad;
  const cardY = outerPad;
  const cardW = W - outerPad * 2; // 1016
  const cardRadius = 28;
  const contentPadX = 86;
  const textMaxW = W - contentPadX * 2; // 908
  const cx = W / 2;

  const probeCanvas = document.createElement('canvas');
  probeCanvas.width = W;
  probeCanvas.height = 80;
  const pCtx = probeCanvas.getContext('2d')!;

  const lineCount = payload.lines.length;
  const verseFontSize = lineCount > 10 ? 33 : lineCount > 6 ? 38 : 44;
  const verseLineHeight = Math.round(verseFontSize * 1.72);
  pCtx.font = `500 ${verseFontSize}px ${VERSE_FAMILY}`;
  const wrappedVerseLines = wrapTextLines(pCtx, payload.lines, textMaxW);

  const romanFontSize = lineCount > 10 ? 20 : 23;
  const romanLineHeight = Math.round(romanFontSize * 1.5);
  pCtx.font = `italic 400 ${romanFontSize}px ${ACCENT_FAMILY}`;
  const rawRomanLines = includeRoman
    ? payload.lines.map((l) => transliterateDevanagari(l)).filter(Boolean)
    : [];
  const wrappedRomanLines = rawRomanLines.length > 0 ? wrapTextLines(pCtx, rawRomanLines, textMaxW - 24) : [];

  const meaningFontSize = 23;
  const meaningLineHeight = Math.round(meaningFontSize * 1.62);
  const glossaryFontSize = 18;
  const glossaryLineHeight = Math.round(glossaryFontSize * 1.48);

  const studyData = buildVerseStudyData(
    pCtx,
    payload.lines,
    payload.meaning,
    textMaxW - 40,
    `400 ${meaningFontSize}px ${VERSE_FAMILY}`,
    `400 ${glossaryFontSize}px ${VERSE_FAMILY}`,
    includeInsights
  );
  const studyBoxH = measureStudyHeight(studyData, meaningLineHeight, glossaryLineHeight);

  // Dynamic Aspect-Aware Plate Geometry (preserves portrait Mukut & full face cleanly!)
  const isAtmospheric = layout === 'atmospheric-blend' && Boolean(coverImg);
  const frameMaxW = isAtmospheric ? cardW - 4 : cardW - 120;
  const coverImgRatio = coverImg
    ? coverImg.naturalWidth / Math.max(1, coverImg.naturalHeight)
    : 1.5;
  const maxPlateH = isAtmospheric
    ? (coverImgRatio < 0.9 ? 700 : 580)
    : (coverImgRatio < 0.9 ? 620 : coverImgRatio <= 1.15 ? 540 : 410);
  const minPlateH = isAtmospheric ? 470 : 320;
  const projectedH = Math.round(frameMaxW / Math.max(0.62, coverImgRatio));
  const darshanFrameW = frameMaxW;
  const darshanFrameH = coverImg
    ? Math.min(maxPlateH, Math.max(minPlateH, projectedH))
    : 0;

  const runningHeaderH = isAtmospheric ? 24 : 56;
  const capsuleAndMetaH = (payload.verseLabel ? 54 : 0) + (payload.raga || payload.author ? 38 : 0);
  const heroSectionH = coverImg
    ? (isAtmospheric ? darshanFrameH - 28 + capsuleAndMetaH : darshanFrameH + 34 + capsuleAndMetaH)
    : 122 + capsuleAndMetaH;

  const verseBodyH = measureCoupletVerseHeight(wrappedVerseLines, verseLineHeight);
  const romanBodyH = wrappedRomanLines.length > 0 ? 30 + wrappedRomanLines.length * romanLineHeight : 0;
  const lotusDividerH = 44;
  const studySectionH = studyBoxH > 0 ? studyBoxH + 22 : 0;
  const signatureArtH = coverImg ? 18 : 138;
  const footerH = 74;

  const naturalCardH =
    44 +
    runningHeaderH +
    heroSectionH +
    verseBodyH +
    romanBodyH +
    lotusDividerH +
    studySectionH +
    signatureArtH +
    footerH;

  const minH = coverImg ? 1240 : 1080;
  const cardH = Math.max(minH - outerPad * 2, naturalCardH);
  const H = cardH + outerPad * 2;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = palette.outerBg;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.shadowColor = palette.isDark ? 'rgba(0,0,0,0.55)' : 'rgba(58, 33, 14, 0.14)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 12;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, cardRadius);
  ctx.fillStyle = palette.cardBg;
  ctx.fill();
  ctx.restore();

  drawAtmosphericBackdrop(ctx, cardX, cardY, cardW, cardH, cardRadius, palette, logoImg, true);

  let y = cardY + 58;
  if (isAtmospheric && coverImg) {
    // Seamless luminous edge-free upper composition
    drawAtmosphericMergedHero(
      ctx,
      coverImg,
      cardX + 2,
      cardY + 2,
      cardW - 4,
      darshanFrameH,
      cardRadius - 2,
      palette,
      options.coverFocusMode || 'auto',
      options.coverFocusY ?? 0.25
    );
    drawRunningHeaderRule(
      ctx,
      cx,
      cardY + 42,
      cardW - 140,
      payload.scriptureName || 'वृन्दोपनिषद् संग्रह',
      palette
    );
    y = cardY + darshanFrameH - 18;
  } else {
    drawVanaLataCorner(ctx, cardX + 2, cardY + 2, 165, false, palette);
    drawRunningHeaderRule(
      ctx,
      cx,
      y,
      cardW - 140,
      payload.scriptureName || 'वृन्दोपनिषद् संग्रह',
      palette
    );
    y += 38;

    if (coverImg) {
      drawEditorialDarshanShowcase(
        ctx,
        coverImg,
        cx - darshanFrameW / 2,
        y,
        darshanFrameW,
        darshanFrameH,
        20,
        palette,
        options.coverFocusMode || 'auto',
        options.coverFocusY ?? 0.32
      );
      y += darshanFrameH + 34;
    } else {
      drawMehraabArchHeader(ctx, cx, y + 6, 220, 68, palette);
      drawMorpankhMotif(ctx, cx, y + 48, 0.85, 8, palette);
      y += 108;
    }
  }

  const contentAreaBottom = cardY + cardH - footerH - signatureArtH;
  const totalPoemAreaH = capsuleAndMetaH + verseBodyH + romanBodyH + lotusDividerH + studySectionH;
  const extraSpace = Math.max(0, contentAreaBottom - y - totalPoemAreaH);
  y += Math.round(extraSpace * 0.36);

  if (payload.verseLabel) {
    drawOutlinedVerseCapsule(ctx, cx, y + 12, payload.verseLabel, palette, 19, 400);
    y += 48;
  }

  const subMeta = [
    payload.author && payload.author !== payload.scriptureName ? payload.author : undefined,
    payload.raga ? `राग ${payload.raga}` : undefined,
  ]
    .filter(Boolean)
    .join('  •  ');
  if (subMeta) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `italic 500 18.5px ${VERSE_FAMILY}`;
    ctx.fillStyle = palette.subtitleColor;
    ctx.fillText(truncateTextToWidth(ctx, subMeta, textMaxW), cx, y + 4);
    y += 34;
  }

  y += 22;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `500 ${verseFontSize}px ${VERSE_FAMILY}`;
  ctx.fillStyle = palette.verseColor;
  for (let i = 0; i < wrappedVerseLines.length; i++) {
    ctx.fillText(wrappedVerseLines[i], cx, y);
    y += verseLineHeight;
    if (wrappedVerseLines.length >= 4 && i % 2 === 1 && i < wrappedVerseLines.length - 1) {
      y += 12;
    }
  }

  if (wrappedRomanLines.length > 0) {
    y += 10;
    ctx.font = `italic 400 ${romanFontSize}px ${ACCENT_FAMILY}`;
    ctx.fillStyle = palette.footerText;
    for (const rLine of wrappedRomanLines) {
      ctx.fillText(rLine, cx, y);
      y += romanLineHeight;
    }
  }

  y += 16;
  drawLotusRuleDivider(ctx, cx, y, 220, palette);
  y += 28;

  if (studyBoxH > 0) {
    drawEditorialStudyNotes(ctx, cx, contentPadX + 20, textMaxW - 40, y, palette, studyData, {
      meaningFont: `400 ${meaningFontSize}px ${VERSE_FAMILY}`,
      meaningLineH: meaningLineHeight,
      glossaryFont: `400 ${glossaryFontSize}px ${VERSE_FAMILY}`,
      glossaryLineH: glossaryLineHeight,
      centered: true,
    });
  }

  // Quiet Seamless Flute + Morpankh Watercolor Vignette when no hero photo banner is used
  const footerLineY = cardY + cardH - footerH;
  if (!coverImg) {
    if (fluteArtImg) {
      const fW = 310;
      const fH = 173;
      drawFeatheredIllustration(
        ctx,
        fluteArtImg,
        cx - fW / 2,
        footerLineY - fH + 14,
        fW,
        fH,
        'radial-vignette',
        palette.isDark ? 'lighten' : 'multiply',
        0.95
      );
    } else {
      drawDevotionalRestingSignature(ctx, cx, footerLineY - 46, palette);
    }
  }

  ctx.strokeStyle = palette.goldHairline;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cardX + 68, footerLineY);
  ctx.lineTo(cardX + cardW - 68, footerLineY);
  ctx.stroke();

  const footerCenterY = footerLineY + 34;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `600 20px ${TITLE_FAMILY}`;
  ctx.fillStyle = palette.titleColor;
  ctx.fillText('वृन्दोपनिषद्', cardX + 70, footerCenterY);

  const domainText = `${getDomainDisplay(payload)}`;
  ctx.textAlign = 'right';
  ctx.font = `italic 500 17px ${ACCENT_FAMILY}`;
  ctx.fillStyle = palette.subtitleColor;
  ctx.fillText(domainText, cardX + cardW - 70, footerCenterY);

  probeCanvas.width = 0;
  probeCanvas.height = 0;
  return canvas;
}

export async function renderSingleShareCardImageBlob(
  payload: SacredSharePayload,
  options: RenderCardOptions = {},
  mimeType: 'image/webp' | 'image/jpeg' = 'image/webp',
  quality = 0.91
): Promise<{ blob: Blob; dataUrl: string; width: number; height: number; mimeType: 'image/webp' | 'image/jpeg' }> {
  const canvas = await renderSingleShareCardCanvas(payload, options);
  const width = canvas.width;
  const height = canvas.height;
  try {
    const dataUrl = canvas.toDataURL(mimeType, quality);
    const effectiveMime: 'image/webp' | 'image/jpeg' = dataUrl.startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg';
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error(`Failed to generate ${effectiveMime} image`))),
        effectiveMime,
        quality
      );
    });
    return { blob, dataUrl, width, height, mimeType: effectiveMime };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

export async function renderSingleShareCardWebpBlob(
  payload: SacredSharePayload,
  options: RenderCardOptions = {}
): Promise<{ blob: Blob; dataUrl: string; width: number; height: number; mimeType: 'image/webp' | 'image/jpeg' }> {
  return renderSingleShareCardImageBlob(payload, options, 'image/webp', 0.91);
}

export async function renderSingleShareCardJpegBlob(
  payload: SacredSharePayload,
  options: RenderCardOptions = {}
): Promise<{ blob: Blob; dataUrl: string; width: number; height: number }> {
  const res = await renderSingleShareCardImageBlob(payload, options, 'image/jpeg', 0.91);
  return { blob: res.blob, dataUrl: res.dataUrl, width: res.width, height: res.height };
}

/**
 * Pure zero-dependency PDF 1.4 binary builder wrapping 120-DPI A4 JPEG pages cleanly.
 */
function encodePdfUtf16Hex(raw: string): string {
  const s = String(raw || '').slice(0, 320);
  let hex = 'FEFF';
  for (let i = 0; i < s.length; i++) {
    hex += s.charCodeAt(i).toString(16).padStart(4, '0').toUpperCase();
  }
  return `<${hex}>`;
}

function sanitizePdfAsciiLiteral(raw: string): string {
  return String(raw || '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1400);
}

interface PdfMetadataInput {
  title?: string;
  author?: string;
  subject?: string;
  keywords?: string;
}

function buildPdfFromJpegs(
  pages: Array<{ jpegBytes: Uint8Array; width: number; height: number; searchableText?: string }>,
  meta?: PdfMetadataInput
): Blob {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let bytePos = 0;

  const pushStr = (s: string) => {
    const bytes = encoder.encode(s);
    chunks.push(bytes);
    bytePos += bytes.length;
  };

  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    bytePos += b.length;
  };

  const ptW = '595.28';
  const ptH = '841.89';

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  const pageCount = pages.length;
  const firstPageObjId = 5;
  const kidRefs: string[] = [];
  for (let i = 0; i < pageCount; i++) {
    kidRefs.push(`${firstPageObjId + i * 3} 0 R`);
  }

  offsets[1] = bytePos;
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  offsets[2] = bytePos;
  pushStr(`2 0 obj\n<< /Type /Pages /Kids [${kidRefs.join(' ')}] /Count ${pageCount} >>\nendobj\n`);

  offsets[3] = bytePos;
  pushStr('3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n');

  offsets[4] = bytePos;
  const infoFields = [
    `/Title ${encodePdfUtf16Hex(meta?.title || 'Vrindopnishad Sacred Scripture')}`,
    `/Author ${encodePdfUtf16Hex(meta?.author || 'Vrindopnishad 2.0')}`,
    `/Subject ${encodePdfUtf16Hex(meta?.subject || 'Sacred Braj & Sanatan Scripture Edition — bhav.vrindopnishad.in')}`,
    ...(meta?.keywords ? [`/Keywords ${encodePdfUtf16Hex(meta.keywords)}`] : []),
    `/Creator ${encodePdfUtf16Hex('Vrindopnishad 2.0 (bhav.vrindopnishad.in)')}`,
    `/Producer ${encodePdfUtf16Hex('Vrindopnishad Sacred Archive Pipeline')}`,
  ].join(' ');
  pushStr(`4 0 obj\n<< ${infoFields} >>\nendobj\n`);

  for (let i = 0; i < pageCount; i++) {
    const pageObj = firstPageObjId + i * 3;
    const contentObj = pageObj + 1;
    const imgObj = pageObj + 2;
    const { jpegBytes, width, height, searchableText } = pages[i];

    offsets[pageObj] = bytePos;
    pushStr(
      `${pageObj} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ptW} ${ptH}] /Resources << /Font << /F1 3 0 R >> /XObject << /Im0 ${imgObj} 0 R >> >> /Contents ${contentObj} 0 R >>\nendobj\n`
    );

    const hiddenAscii = sanitizePdfAsciiLiteral(searchableText || '');
    const textLayer = hiddenAscii
      ? `\nBT /F1 7 Tf 3 Tr 24 14 Td (${hiddenAscii}) Tj ET`
      : '';
    const streamCmd = `q ${ptW} 0 0 ${ptH} 0 0 cm /Im0 Do Q${textLayer}`;
    offsets[contentObj] = bytePos;
    pushStr(
      `${contentObj} 0 obj\n<< /Length ${streamCmd.length} >>\nstream\n${streamCmd}\nendstream\nendobj\n`
    );

    offsets[imgObj] = bytePos;
    pushStr(
      `${imgObj} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
    );
    pushBytes(jpegBytes);
    pushStr('\nendstream\nendobj\n');
  }

  const totalObjs = firstPageObjId + pageCount * 3;
  const xrefStart = bytePos;
  pushStr(`xref\n0 ${totalObjs}\n`);
  pushStr('0000000000 65535 f \n');
  for (let id = 1; id < totalObjs; id++) {
    pushStr(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${totalObjs} /Root 1 0 R /Info 4 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`);

  return new Blob(chunks as BlobPart[], { type: 'application/pdf' });
}

const PDF_W = 1000;
const PDF_H = 1414; // Exact A4 ratio at crisp 120 DPI
const PDF_PAD = 24;

/**
 * Interior poetry spread canvas master (NO heavy borders on interior poetry pages).
 */
function buildA4InteriorMasterCanvas(
  palette: CardPalette,
  logoImg: HTMLImageElement | null
): HTMLCanvasElement {
  const master = document.createElement('canvas');
  master.width = PDF_W;
  master.height = PDF_H;
  const ctx = master.getContext('2d')!;

  ctx.fillStyle = palette.outerBg;
  ctx.fillRect(0, 0, PDF_W, PDF_H);

  drawAtmosphericBackdrop(
    ctx,
    PDF_PAD,
    PDF_PAD,
    PDF_W - PDF_PAD * 2,
    PDF_H - PDF_PAD * 2,
    18,
    palette,
    logoImg,
    false
  );

  // Subtle quiet footer divider rule on interior pages
  const leftX = PDF_PAD + 68;
  const rightX = PDF_W - PDF_PAD - 68;
  const footerY = PDF_H - PDF_PAD - 52;
  ctx.strokeStyle = palette.goldHairline;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(leftX, footerY - 26);
  ctx.lineTo(rightX, footerY - 26);
  ctx.stroke();

  return master;
}

/**
 * Page Type 1: Dedicated A4 Cover Page
 * - Concentric decorative gold perimeter + gentle top-left Vana-Lata vines
 * - Mehraab Arch + Morpankh emblem
 * - Centered large Title ("Hind SemiBold")
 * - Gold Lotus divider + Subtitle
 * - ONE serene focal illustration (User Darshan plate OR native Moonlit Yamuna Ghat)
 */
function renderA4CoverPage(
  ctx: CanvasRenderingContext2D,
  palette: CardPalette,
  logoImg: HTMLImageElement | null,
  themeCoverImg: HTMLImageElement | null,
  userDarshanImg: HTMLImageElement | null,
  docTitle: string,
  subtitle: string | undefined,
  totalVerses: number,
  _options: RenderCardOptions
) {
  const cardX = PDF_PAD;
  const cardY = PDF_PAD;
  const cardW = PDF_W - PDF_PAD * 2;
  const cardH = PDF_H - PDF_PAD * 2;
  const cx = PDF_W / 2;

  ctx.fillStyle = palette.outerBg;
  ctx.fillRect(0, 0, PDF_W, PDF_H);

  drawAtmosphericBackdrop(ctx, cardX, cardY, cardW, cardH, 24, palette, logoImg, true);

  // Use bespoke full-bleed cover illustration unless a custom user photograph overrides it
  if (userDarshanImg) {
    const sceneW = cardW - 110;
    const sceneH = 420;
    const sceneY = cardY + cardH - sceneH - 96;
    drawFeatheredIllustration(
      ctx,
      userDarshanImg,
      cx - sceneW / 2,
      sceneY,
      sceneW,
      sceneH,
      'vertical-rise',
      'source-over',
      0.95
    );
    drawVanaLataCorner(ctx, cardX + 16, cardY + 16, 185, false, palette);
  } else if (themeCoverImg) {
    ctx.save();
    drawRoundedRect(ctx, cardX + 1, cardY + 1, cardW - 2, cardH - 2, 23);
    ctx.clip();

    const imgRatio = themeCoverImg.naturalWidth / Math.max(1, themeCoverImg.naturalHeight);
    const boxRatio = cardW / cardH;
    let dw = cardW;
    let dh = cardH;
    let dx = cardX;
    let dy = cardY;
    if (imgRatio > boxRatio) {
      dw = cardH * imgRatio;
      dx = cardX + (cardW - dw) / 2;
    } else {
      dh = cardW / Math.max(0.01, imgRatio);
      dy = cardY + (cardH - dh) / 2;
    }
    ctx.drawImage(themeCoverImg, dx, dy, dw, dh);

    // Gentle matching edge tint along very bottom 64px so cover footer stays high-contrast without grey smudge
    const [cr, cg, cb] = palette.isDark ? [11, 11, 11] : [247, 239, 224];
    const footScrim = ctx.createLinearGradient(0, cardY + cardH - 72, 0, cardY + cardH);
    footScrim.addColorStop(0, `rgba(${cr},${cg},${cb},0)`);
    footScrim.addColorStop(1, `rgba(${cr},${cg},${cb},0.88)`);
    ctx.fillStyle = footScrim;
    ctx.fillRect(cardX, cardY + cardH - 72, cardW, 72);
    ctx.restore();
  } else {
    drawAtmosphereCoverScene(ctx, cardX + 44, cardY + cardH - 510, cardW - 88, 420, palette);
    drawVanaLataCorner(ctx, cardX + 16, cardY + 16, 185, false, palette);
  }

  // Refined Antique Gold Perimeter Border STRICTLY on Cover Page
  drawRoundedRect(ctx, cardX + 14, cardY + 14, cardW - 28, cardH - 28, 16);
  ctx.strokeStyle = palette.cardBorder;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Cusped Mehraab Temple Arch + Iridescent Morpankh Crest
  const archTopY = cardY + 132;
  drawMehraabArchHeader(ctx, cx, archTopY, 330, 126, palette);
  drawMorpankhMotif(ctx, cx, archTopY + 78, 1.05, 8, palette);

  // Centered Book Title in Laila Bold (graceful two-line stacked honorific when present)
  const { honorific, mainTitle } = splitHonorificCoverTitle(docTitle);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = palette.titleColor;

  let titleY = archTopY + 190;
  if (honorific) {
    ctx.font = `600 42px ${TITLE_FAMILY}`;
    ctx.fillText(honorific, cx, titleY);
    titleY += 62;
  }

  ctx.font = `700 ${honorific ? 62 : 54}px ${TITLE_FAMILY}`;
  const wrappedTitle = wrapTextLines(ctx, [mainTitle], cardW - 200).slice(0, 2);
  for (const tLine of wrappedTitle) {
    ctx.fillText(tLine, cx, titleY);
    titleY += 72;
  }

  // Fine Gold Lotus Divider below Title
  const lotusY = titleY + 10;
  drawLotusRuleDivider(ctx, cx, lotusY, 175, palette);

  // Subtitle + Devanagari Verse Count
  const subParts = [subtitle, `कुल ${formatDevanagariNumerals(totalVerses)} पद / श्लोक`]
    .filter(Boolean)
    .join('  •  ');
  ctx.font = `500 20px ${VERSE_FAMILY}`;
  ctx.fillStyle = palette.subtitleColor;
  ctx.fillText(truncateTextToWidth(ctx, subParts, cardW - 180), cx, lotusY + 42);

  // Quiet Centered Cover Footer pill strip ("•  •  •    वृन्दोपनिषद्    •  •  •")
  const coverFooterY = cardY + cardH - 44;
  ctx.font = `600 22px ${TITLE_FAMILY}`;
  ctx.fillStyle = palette.isDark ? '#F5DF96' : palette.titleColor;
  ctx.fillText('•  •  •    वृन्दोपनिषद्    •  •  •', cx, coverFooterY);
}

function paintA4PoetryHeaderAndFooter(
  ctx: CanvasRenderingContext2D,
  masterTemplate: HTMLCanvasElement,
  palette: CardPalette,
  docTitle: string,
  pageIdx: number,
  totalPages: number,
  isOpeningPage: boolean
): { startY: number; maxY: number; contentW: number; leftX: number; rightX: number; footerY: number } {
  ctx.clearRect(0, 0, PDF_W, PDF_H);
  ctx.drawImage(masterTemplate, 0, 0);

  const cardX = PDF_PAD;
  const cardY = PDF_PAD;
  const cardW = PDF_W - PDF_PAD * 2;
  const cardH = PDF_H - PDF_PAD * 2;
  const leftX = cardX + 68;
  const rightX = cardX + cardW - 68;
  const contentW = rightX - leftX;
  const cx = PDF_W / 2;

  // Running minimalist scripture header on every poetry page
  const headerY = cardY + 52;
  drawRunningHeaderRule(ctx, cx, headerY, contentW, docTitle, palette);

  const footerY = cardY + cardH - 52;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `600 17.5px ${TITLE_FAMILY}`;
  ctx.fillStyle = palette.footerText;
  ctx.fillText('वृन्दोपनिषद्', leftX, footerY);

  ctx.textAlign = 'right';
  ctx.font = `500 16.5px ${VERSE_FAMILY}`;
  ctx.fillStyle = palette.subtitleColor;
  const pageText = `${formatDevanagariNumerals(pageIdx + 1)} / ${formatDevanagariNumerals(totalPages)}`;
  ctx.fillText(pageText, rightX, footerY);

  return {
    startY: headerY + 56,
    maxY: isOpeningPage ? footerY - 122 : footerY - 56,
    contentW,
    leftX,
    rightX,
    footerY,
  };
}

function yieldControl(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

type PdfDrawOp =
  | { type: 'capsule'; y: number; label: string; raga?: string }
  | { type: 'verseLine'; y: number; text: string }
  | { type: 'romanLine'; y: number; text: string }
  | { type: 'meaningKicker'; y: number; label: string }
  | { type: 'meaningLine'; y: number; text: string }
  | { type: 'glossaryLine'; y: number; text: string }
  | { type: 'lotusDivider'; y: number };

/**
 * Low-memory OOM-proof multi-page A4 Pothi PDF generator:
 * Establishes three purposeful page types:
 * 1. Cover Page (Page 1 when >=2 entries): Title + Focal Illustration + Morpankh + Lotus + Vana-Lata
 * 2. Opening Poetry Page: Generous centered verse + subtle Bansuri+Morpankh closing vignette
 * 3. Interior Poetry Spreads (3..N): Clean restrained pages focusing 100% on poetry + fine gold lotus dividers
 */
export async function renderWholeContentPdfBlob(
  payload: SacredSharePayload,
  options: RenderPdfOptions = {}
): Promise<RenderedPdfResult> {
  await ensureLailaFontsLoaded();
  const palette = resolveShareThemePalette(options.theme);
  const includeInsights = options.includeMeaning !== false;
  const includeRoman = Boolean(options.includeRoman);
  const [logoImg, userDarshanImg, themeCoverImg, fluteArtImg] = await Promise.all([
    loadOfficialLogo(palette.logoVariant),
    loadCoverImage(options.backgroundImageUrl),
    loadCoverImage(EDITORIAL_ARTWORK[palette.id].cover),
    loadCoverImage(EDITORIAL_ARTWORK[palette.id].flute),
  ]);

  const sourceVerses: ShareVerseEntry[] =
    payload.fullDocumentVerses && payload.fullDocumentVerses.length > 0
      ? payload.fullDocumentVerses
      : [
          {
            verseLabel: payload.verseLabel,
            lines: payload.lines,
            meaning: payload.meaning,
          },
        ];

  const maxVerses = options.maxVerses ?? 85;
  const verses = sourceVerses.slice(0, maxVerses);
  const hasSeparateCover = verses.length > 1;
  const docTitle = normalizeDocumentHeading(payload);
  const subtitlePartsRaw = [payload.subtitle, payload.author]
    .filter((v): v is string => Boolean(v && !docTitle.includes(v.trim())));
  const subtitle = subtitlePartsRaw
    .filter((v, i, arr) => arr.indexOf(v) === i)
    .join(' • ') || undefined;

  const cardW = PDF_W - PDF_PAD * 2;
  const cardH = PDF_H - PDF_PAD * 2;
  const leftX = PDF_PAD + 68;
  const rightX = PDF_PAD + cardW - 68;
  const contentW = rightX - leftX;
  const cx = PDF_W / 2;

  const headerY = PDF_PAD + 52;
  const poetryStartY = headerY + 56;
  const footerY = PDF_PAD + cardH - 52;
  const openingMaxY = footerY - 122; // Leaves calm space for ONE Bansuri+Morpankh signature on opening poetry page
  const interiorMaxY = footerY - 58;

  const pdfVerseFontSize = 29;
  const pdfVerseLineH = 50;
  const pdfRomanFontSize = 16.5;
  const pdfRomanLineH = 26;
  const pdfMeaningFontSize = 19.5;
  const pdfMeaningLineH = 32;
  const pdfGlossaryFontSize = 15.5;
  const pdfGlossaryLineH = 24;

  const probeCanvas = document.createElement('canvas');
  probeCanvas.width = 16;
  probeCanvas.height = 16;
  const probeCtx = probeCanvas.getContext('2d')!;

  const poetryPagesOps: PdfDrawOp[][] = [[]];
  let currentOps = poetryPagesOps[0];
  let y = poetryStartY;

  const currentMaxY = () => (poetryPagesOps.length === 1 ? openingMaxY : interiorMaxY);

  const pushPage = () => {
    currentOps = [];
    poetryPagesOps.push(currentOps);
    y = poetryStartY;
  };

  for (let idx = 0; idx < verses.length; idx++) {
    const entry = verses[idx];
    probeCtx.font = `500 ${pdfVerseFontSize}px ${VERSE_FAMILY}`;
    const wrappedLines = wrapTextLines(probeCtx, entry.lines, contentW - 40);

    probeCtx.font = `italic 400 ${pdfRomanFontSize}px ${ACCENT_FAMILY}`;
    const rawRoman = includeRoman
      ? entry.lines.map((l) => transliterateDevanagari(l)).filter(Boolean)
      : [];
    const wrappedRoman = rawRoman.length > 0 ? wrapTextLines(probeCtx, rawRoman, contentW - 64) : [];

    const studyData = buildVerseStudyData(
      probeCtx,
      entry.lines,
      entry.meaning,
      contentW - 60,
      `400 ${pdfMeaningFontSize}px ${VERSE_FAMILY}`,
      `400 ${pdfGlossaryFontSize}px ${VERSE_FAMILY}`,
      includeInsights
    );

    const verseBodyH = measureCoupletVerseHeight(wrappedLines, pdfVerseLineH);
    const romanH = wrappedRoman.length > 0 ? wrappedRoman.length * pdfRomanLineH + 14 : 0;
    const studyH = measureStudyHeight(studyData, pdfMeaningLineH, pdfGlossaryLineH);

    const blockEst = 46 + verseBodyH + romanH + studyH + 38;
    if (y > poetryStartY + 10 && y + blockEst > currentMaxY()) {
      pushPage();
    }

    currentOps.push({
      type: 'capsule',
      y: y + 10,
      label: entry.verseLabel || `॥ क्रम ${formatDevanagariNumerals(idx + 1)} ॥`,
      raga: payload.raga,
    });
    y += 52;

    for (let i = 0; i < wrappedLines.length; i++) {
      if (y > currentMaxY()) pushPage();
      currentOps.push({ type: 'verseLine', y, text: wrappedLines[i] });
      y += pdfVerseLineH;
      if (wrappedLines.length >= 4 && i % 2 === 1 && i < wrappedLines.length - 1) {
        y += 12;
      }
    }

    if (wrappedRoman.length > 0) {
      y += 4;
      for (const rLine of wrappedRoman) {
        if (y > currentMaxY()) pushPage();
        currentOps.push({ type: 'romanLine', y, text: rLine });
        y += pdfRomanLineH;
      }
    }

    if (studyData.meaningLines.length > 0 || studyData.glossaryLines.length > 0) {
      y += 10;
      if (studyData.meaningLines.length > 0) {
        if (y + 32 > currentMaxY()) pushPage();
        currentOps.push({ type: 'meaningKicker', y, label: 'भावार्थ' });
        y += 28;
        for (const mLine of studyData.meaningLines) {
          if (y > currentMaxY()) pushPage();
          currentOps.push({ type: 'meaningLine', y, text: mLine });
          y += pdfMeaningLineH;
        }
      }
      if (studyData.glossaryLines.length > 0) {
        y += 6;
        for (const gLine of studyData.glossaryLines) {
          if (y > currentMaxY()) pushPage();
          currentOps.push({ type: 'glossaryLine', y, text: gLine });
          y += pdfGlossaryLineH;
        }
      }
    }

    y += 16;
    if (y <= currentMaxY()) {
      currentOps.push({ type: 'lotusDivider', y });
      y += 38;
    }
  }

  probeCanvas.width = 0;
  probeCanvas.height = 0;

  const totalPages = (hasSeparateCover ? 1 : 0) + poetryPagesOps.length;
  const masterTemplate = buildA4InteriorMasterCanvas(palette, logoImg);
  const workCanvas = document.createElement('canvas');
  workCanvas.width = PDF_W;
  workCanvas.height = PDF_H;
  const ctx = workCanvas.getContext('2d')!;
  const jpegPages: Array<{ jpegBytes: Uint8Array; width: number; height: number; searchableText?: string }> = [];
  let firstPageDataUrl = '';

  const commitCanvasPage = async (pIdx: number, searchableText = '') => {
    if (pIdx === 0) {
      firstPageDataUrl = workCanvas.toDataURL('image/jpeg', 0.82);
    }
    const blob = await new Promise<Blob>((resolve, reject) => {
      workCanvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Failed to render PDF page'))),
        'image/jpeg',
        0.81
      );
    });
    const buf = new Uint8Array(await blob.arrayBuffer());
    jpegPages.push({ jpegBytes: buf, width: PDF_W, height: PDF_H, searchableText });
    options.onProgress?.(pIdx + 1, totalPages);
    if (pIdx < totalPages - 1) {
      await yieldControl();
    }
  };

  try {
    let globalPageIndex = 0;

    // 1. Page Type 1: Dedicated Book Cover Page (when >=2 entries)
    if (hasSeparateCover) {
      renderA4CoverPage(
        ctx,
        palette,
        logoImg,
        themeCoverImg,
        userDarshanImg,
        docTitle,
        subtitle,
        verses.length,
        options
      );
      const coverSearchText = [
        transliterateDevanagari(docTitle),
        transliterateDevanagari(subtitle || ''),
        payload.scriptureName ? transliterateDevanagari(payload.scriptureName) : '',
        payload.shareUrl,
      ]
        .filter(Boolean)
        .join(' | ');
      await commitCanvasPage(globalPageIndex, coverSearchText);
      globalPageIndex++;
    }

    // 2 & 3. Opening Poetry Page & Pure Interior Poetry Pages
    for (let p = 0; p < poetryPagesOps.length; p++) {
      const isOpeningPage = p === 0;
      paintA4PoetryHeaderAndFooter(
        ctx,
        masterTemplate,
        palette,
        docTitle,
        globalPageIndex,
        totalPages,
        isOpeningPage
      );

      for (const op of poetryPagesOps[p]) {
        if (op.type === 'capsule') {
          drawOutlinedVerseCapsule(ctx, cx, op.y, op.label, palette, 16.5, 340);
        } else if (op.type === 'verseLine') {
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = `500 ${pdfVerseFontSize}px ${VERSE_FAMILY}`;
          ctx.fillStyle = palette.verseColor;
          ctx.fillText(op.text, cx, op.y);
        } else if (op.type === 'romanLine') {
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = `italic 400 ${pdfRomanFontSize}px ${ACCENT_FAMILY}`;
          ctx.fillStyle = palette.footerText;
          ctx.fillText(op.text, cx, op.y);
        } else if (op.type === 'meaningKicker') {
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = `600 15.5px ${VERSE_FAMILY}`;
          ctx.fillStyle = palette.subtitleColor;
          ctx.fillText(op.label, cx, op.y);
        } else if (op.type === 'meaningLine') {
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = `400 ${pdfMeaningFontSize}px ${VERSE_FAMILY}`;
          ctx.fillStyle = palette.meaningColor;
          ctx.fillText(op.text, cx, op.y);
        } else if (op.type === 'glossaryLine') {
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = `400 ${pdfGlossaryFontSize}px ${VERSE_FAMILY}`;
          ctx.fillStyle = palette.footerText;
          ctx.fillText(op.text, cx, op.y);
        } else if (op.type === 'lotusDivider') {
          drawLotusRuleDivider(ctx, cx, op.y, 160, palette);
        }
      }

      // Resting Bansuri + Morpankh watercolor still-life on Opening Poetry Page ONLY
      if (isOpeningPage) {
        if (fluteArtImg) {
          const fW = 286;
          const fH = 160;
          drawFeatheredIllustration(
            ctx,
            fluteArtImg,
            cx - fW / 2,
            footerY - fH + 6,
            fW,
            fH,
            'radial-vignette',
            palette.isDark ? 'lighten' : 'multiply',
            0.95
          );
        } else {
          drawDevotionalRestingSignature(ctx, cx, footerY - 64, palette);
        }
      }

      const pageSearchText = poetryPagesOps[p]
        .map((op) => {
          if (op.type === 'verseLine' || op.type === 'meaningLine') return transliterateDevanagari(op.text);
          if (op.type === 'romanLine') return op.text;
          if (op.type === 'capsule') return transliterateDevanagari(op.label);
          return '';
        })
        .filter(Boolean)
        .concat(payload.shareUrl)
        .join(' | ');
      await commitCanvasPage(globalPageIndex, pageSearchText);
      globalPageIndex++;
    }

    return {
      blob: buildPdfFromJpegs(jpegPages, {
        title: `${docTitle}${payload.author ? ` — ${payload.author}` : ''}`,
        author: payload.author || payload.scriptureName || 'Vrindopnishad',
        subject: `${payload.scriptureName} • ${payload.shareUrl}`,
        keywords: [
          docTitle,
          transliterateDevanagari(docTitle),
          payload.author || '',
          payload.raga ? `Raga ${payload.raga}` : '',
          'Vrindopnishad',
        ]
          .filter(Boolean)
          .join(', '),
      }),
      pageCount: jpegPages.length,
      includedVerses: verses.length,
      firstPageDataUrl,
    };
  } finally {
    workCanvas.width = 0;
    workCanvas.height = 0;
    masterTemplate.width = 0;
    masterTemplate.height = 0;
  }
}
