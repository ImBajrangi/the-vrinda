import { transliterateDevanagari } from './transliterate';
import { extractVerseDictionaryWords } from '../data/brajDictionary';

export type ShareCardThemeId = 'porcelain' | 'swarna' | 'sandhya';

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
  /** Verse emblem label (e.g., "॥ श्लोक १ ॥") */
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
  theme?: ShareCardThemeId;
  includeMeaning?: boolean;
  includeRoman?: boolean;
  backgroundImageUrl?: string | null;
  coverFocusY?: number;
  coverFocusMode?: CoverFocusMode;
}

interface CardPalette {
  id: ShareCardThemeId;
  label: string;
  outerBg: string;
  cardBg: string;
  cardBorder: string;
  innerRule: string;
  titleColor: string;
  subtitleColor: string;
  verseColor: string;
  meaningColor: string;
  accentBg: string;
  accentText: string;
  dividerColor: string;
  watermarkColor: string;
  logoVariant: 'light' | 'dark';
  footerText: string;
}

export const SHARE_THEMES: Record<ShareCardThemeId, CardPalette> = {
  porcelain: {
    id: 'porcelain',
    label: 'स्फटिक श्वेत',
    outerBg: '#FAF6EE',
    cardBg: '#FFFDF9',
    cardBorder: 'rgba(146, 64, 14, 0.16)',
    innerRule: 'rgba(180, 83, 9, 0.12)',
    titleColor: '#78350F',
    subtitleColor: '#92400E',
    verseColor: '#1C140D',
    meaningColor: '#44403C',
    accentBg: '#FEF08A',
    accentText: '#78350F',
    dividerColor: 'rgba(180, 83, 9, 0.22)',
    watermarkColor: 'rgba(146, 64, 14, 0.042)',
    logoVariant: 'light',
    footerText: '#78716C',
  },
  swarna: {
    id: 'swarna',
    label: 'स्वर्ण पत्र',
    outerBg: '#F4E8CA',
    cardBg: '#FDF6E3',
    cardBorder: 'rgba(146, 64, 14, 0.24)',
    innerRule: 'rgba(146, 64, 14, 0.15)',
    titleColor: '#6B2F0B',
    subtitleColor: '#9A4A12',
    verseColor: '#23160B',
    meaningColor: '#4E3824',
    accentBg: '#FDE68A',
    accentText: '#6B2F0B',
    dividerColor: 'rgba(146, 64, 14, 0.28)',
    watermarkColor: 'rgba(146, 64, 14, 0.05)',
    logoVariant: 'light',
    footerText: '#7C5836',
  },
  sandhya: {
    id: 'sandhya',
    label: 'सान्ध्य चन्दन',
    outerBg: '#140E09',
    cardBg: '#1C140D',
    cardBorder: 'rgba(254, 240, 138, 0.22)',
    innerRule: 'rgba(254, 240, 138, 0.12)',
    titleColor: '#FEF08A',
    subtitleColor: '#FCD34D',
    verseColor: '#FFFDF9',
    meaningColor: '#E7E0D3',
    accentBg: '#3A2818',
    accentText: '#FEF08A',
    dividerColor: 'rgba(254, 240, 138, 0.24)',
    watermarkColor: 'rgba(254, 240, 138, 0.048)',
    logoVariant: 'dark',
    footerText: '#C9BEA8',
  },
};

const LAILA_FAMILY = '"Laila", "Noto Serif Devanagari", Georgia, serif';

let fontsReadyPromise: Promise<void> | null = null;
const logoCache = new Map<'light' | 'dark', Promise<HTMLImageElement | null>>();

export async function ensureLailaFontsLoaded(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  if (!fontsReadyPromise) {
    fontsReadyPromise = (async () => {
      try {
        await document.fonts.ready;
        await Promise.allSettled([
          document.fonts.load('400 28px "Laila"'),
          document.fonts.load('500 34px "Laila"'),
          document.fonts.load('600 38px "Laila"'),
          document.fonts.load('700 46px "Laila"'),
        ]);
      } catch {
        // Proceed cleanly with OS fallback serif if blocked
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

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/**
 * Word-wraps text cleanly against real canvas glyph widths so Devanagari
 * matras and long compound words never clip or bleed across card margins.
 */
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
          // Break single oversized token safely on character boundaries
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

/**
 * Draws a subtle diagonal Hindi Laila watermark lattice clipped strictly to the
 * inner parchment card so verses stay vivid while brand provenance travels cleanly.
 */
function drawLailaWatermarkLayer(
  ctx: CanvasRenderingContext2D,
  cardX: number,
  cardY: number,
  cardW: number,
  cardH: number,
  cardRadius: number,
  palette: CardPalette,
  logoImg: HTMLImageElement | null
) {
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, cardRadius);
  ctx.clip();

  // Gentle soft center lotus-crest halo
  if (logoImg) {
    ctx.save();
    ctx.globalAlpha = palette.id === 'sandhya' ? 0.04 : 0.032;
    const emblemW = Math.min(cardW * 0.44, 380);
    const emblemH = emblemW * (259 / 272);
    ctx.drawImage(
      logoImg,
      cardX + (cardW - emblemW) / 2,
      cardY + (cardH - emblemH) / 2,
      emblemW,
      emblemH
    );
    ctx.restore();
  }

  // Diagonal Laila watermark grid ("वृन्दोपनिषद्")
  ctx.translate(cardX + cardW / 2, cardY + cardH / 2);
  ctx.rotate((-26 * Math.PI) / 180);
  ctx.font = `600 32px ${LAILA_FAMILY}`;
  ctx.fillStyle = palette.watermarkColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const span = Math.max(cardW, cardH) * 1.45;
  const stepX = 360;
  const stepY = 230;
  let rowIndex = 0;

  for (let y = -span / 2; y <= span / 2; y += stepY) {
    const stagger = rowIndex % 2 === 0 ? 0 : stepX / 2;
    for (let x = -span / 2 - stepX; x <= span / 2 + stepX; x += stepX) {
      ctx.fillText('वृन्दोपनिषद्', x + stagger, y);
    }
    rowIndex++;
  }

  ctx.restore();
}

function drawOrnamentalRule(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  y: number,
  halfSpan: number,
  color: string
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(centerX - halfSpan, y);
  ctx.lineTo(centerX - 24, y);
  ctx.moveTo(centerX + 24, y);
  ctx.lineTo(centerX + halfSpan, y);
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(centerX, y, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(centerX - 13, y, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(centerX + 13, y, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawLogoSeal(
  ctx: CanvasRenderingContext2D,
  logoImg: HTMLImageElement | null,
  x: number,
  y: number,
  size: number,
  palette: CardPalette
) {
  ctx.save();
  // Circular badge backing respecting contrast on dark/light themes
  ctx.fillStyle = palette.id === 'sandhya' ? 'rgba(255, 253, 249, 0.08)' : '#FAF4E6';
  ctx.strokeStyle = palette.cardBorder;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (logoImg) {
    const innerPad = size * 0.22;
    const drawW = size - innerPad * 2;
    const drawH = drawW * (259 / 272);
    const drawX = x + (size - drawW) / 2;
    const drawY = y + (size - drawH) / 2;
    ctx.drawImage(logoImg, drawX, drawY, drawW, drawH);
  }
  ctx.restore();
}

const coverImageCache = new Map<string, Promise<HTMLImageElement | null>>();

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

/**
 * Draws an adaptive, full-clarity Darshan frame preserving natural aspect ratio
 * and configurable focal alignment (`auto`, `top`, `center`, or full-frame `contain`).
 */
function drawFramedDarshanPlate(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  palette: CardPalette,
  logoImg: HTMLImageElement | null,
  focusMode: CoverFocusMode = 'auto',
  focusYRatio = 0.35
) {
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.clip();

  // Backing fill when in full-frame contain mode
  ctx.fillStyle = palette.outerBg;
  ctx.fillRect(x, y, w, h);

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

  // Subtle whisper bottom merge only for wide cropped frames so faces/shringar never wash out
  if (focusMode !== 'contain') {
    const grad = ctx.createLinearGradient(0, y + h * 0.78, 0, y + h);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(
      1,
      palette.id === 'sandhya'
        ? 'rgba(28, 20, 13, 0.48)'
        : palette.id === 'swarna'
        ? 'rgba(253, 246, 227, 0.34)'
        : 'rgba(255, 253, 249, 0.34)'
    );
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);
  }

  // Discreet bottom-right corner Hindi Laila seal inside photo frame
  ctx.font = `600 16px ${LAILA_FAMILY}`;
  const mark = 'वृन्दोपनिषद्';
  const markW = ctx.measureText(mark).width + (logoImg ? 38 : 20);
  const markX = x + w - markW - 12;
  const markY = y + h - 36;
  drawRoundedRect(ctx, markX, markY, markW, 24, 12);
  ctx.fillStyle = 'rgba(28, 20, 13, 0.56)';
  ctx.fill();
  if (logoImg) {
    ctx.drawImage(logoImg, markX + 7, markY + 4, 16, 15);
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FEF08A';
  ctx.fillText(mark, markX + (logoImg ? 28 : 10), markY + 13);

  ctx.restore();

  // Crisp double-ring devotional photo matting
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.strokeStyle = palette.cardBorder;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function getDomainDisplay(payload: SacredSharePayload): string {
  if (payload.domainLabel) return payload.domainLabel;
  try {
    const url = new URL(payload.shareUrl);
    return url.hostname;
  } catch {
    return 'path.vrindopnishad.in';
  }
}

interface VerseStudyData {
  meaningLines: string[];
  glossaryLines: string[];
}

interface StudyBoxTones {
  boxBg: string;
  boxBorder: string;
  barColor: string;
  kickerColor: string;
  versePanelBg: string;
}

function getStudyBoxTones(palette: CardPalette): StudyBoxTones {
  if (palette.id === 'sandhya') {
    return {
      boxBg: 'rgba(254, 240, 138, 0.055)',
      boxBorder: 'rgba(254, 240, 138, 0.18)',
      barColor: '#FDE047',
      kickerColor: '#FEF08A',
      versePanelBg: 'rgba(255, 253, 249, 0.03)',
    };
  }
  if (palette.id === 'swarna') {
    return {
      boxBg: 'rgba(146, 64, 14, 0.05)',
      boxBorder: 'rgba(146, 64, 14, 0.16)',
      barColor: '#B45309',
      kickerColor: '#78350F',
      versePanelBg: 'rgba(146, 64, 14, 0.03)',
    };
  }
  return {
    boxBg: 'rgba(250, 246, 238, 0.92)',
    boxBorder: 'rgba(180, 83, 9, 0.14)',
    barColor: '#D97706',
    kickerColor: '#92400E',
    versePanelBg: 'rgba(250, 246, 238, 0.65)',
  };
}

/**
 * Extracts wrapped Bhavarth (meaning) and Braj/Sanskrit Key Vocabulary (शब्दार्थ)
 * so both Share JPG posters and A4 Study PDFs prioritize reading clarity & comprehension.
 */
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
    const rawEntries = terms.map(
      (t) => `• ${t.word} (${t.translit}): ${t.meaning}`
    );
    glossaryLines = wrapTextLines(ctx, rawEntries, maxTextWidth);
  }

  return { meaningLines, glossaryLines };
}

/**
 * Measures height needed for a left-aligned study comprehension card (Bhavarth + Glossary).
 */
function measureStudyCardHeight(
  data: VerseStudyData,
  meaningLineH: number,
  glossaryLineH: number
): number {
  if (data.meaningLines.length === 0 && data.glossaryLines.length === 0) return 0;
  let h = 24; // top & bottom inner padding baseline
  if (data.meaningLines.length > 0) {
    h += 28 + data.meaningLines.length * meaningLineH;
  }
  if (data.glossaryLines.length > 0) {
    if (data.meaningLines.length > 0) h += 18;
    h += 26 + data.glossaryLines.length * glossaryLineH;
  }
  return h + 20;
}

/**
 * Renders a left-aligned comprehension card (accent vertical stripe, clear kicker,
 * readable prose Bhavarth, and key Braj/Sanskrit lexicon glossary).
 */
function drawStudyComprehensionCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  palette: CardPalette,
  data: VerseStudyData,
  options: {
    meaningFont: string;
    meaningLineH: number;
    glossaryFont: string;
    glossaryLineH: number;
    kickerSize?: number;
  }
): void {
  if (h <= 0) return;
  const tones = getStudyBoxTones(palette);
  const radius = 18;

  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.fillStyle = tones.boxBg;
  ctx.fill();
  ctx.strokeStyle = tones.boxBorder;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Concentric-inset left editorial vertical gold/amber stripe
  drawRoundedRect(ctx, x + 12, y + 14, 4.5, Math.max(20, h - 28), 3);
  ctx.fillStyle = tones.barColor;
  ctx.fill();

  const textX = x + 30;
  let curY = y + 24;
  const kickerFontSize = options.kickerSize || 19;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  if (data.meaningLines.length > 0) {
    ctx.font = `700 ${kickerFontSize}px ${LAILA_FAMILY}`;
    ctx.fillStyle = tones.kickerColor;
    ctx.fillText('सरल भावार्थ एवं तात्पर्य', textX, curY);
    curY += 28;

    ctx.font = options.meaningFont;
    ctx.fillStyle = palette.meaningColor;
    for (const mLine of data.meaningLines) {
      ctx.fillText(mLine, textX, curY);
      curY += options.meaningLineH;
    }
  }

  if (data.glossaryLines.length > 0) {
    if (data.meaningLines.length > 0) {
      curY += 6;
      ctx.strokeStyle = palette.dividerColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(textX, curY);
      ctx.lineTo(x + w - 24, curY);
      ctx.stroke();
      curY += 16;
    }

    ctx.font = `700 ${Math.max(16, kickerFontSize - 2)}px ${LAILA_FAMILY}`;
    ctx.fillStyle = tones.kickerColor;
    ctx.fillText('प्रमुख ब्रज-संस्कृत शब्दार्थ', textX, curY);
    curY += 26;

    ctx.font = options.glossaryFont;
    ctx.fillStyle = palette.subtitleColor;
    for (const gLine of data.glossaryLines) {
      ctx.fillText(gLine, textX, curY);
      curY += options.glossaryLineH;
    }
  }
  ctx.restore();
}

/**
 * Counts extra couplet breathing pixels so rhyming verses read with natural cadence.
 */
function measureCoupletVerseHeight(wrappedLines: string[], lineHeight: number): number {
  if (wrappedLines.length === 0) return 0;
  let total = 0;
  for (let i = 0; i < wrappedLines.length; i++) {
    total += lineHeight;
    if (wrappedLines.length >= 4 && i % 2 === 1 && i < wrappedLines.length - 1) {
      total += 10;
    }
  }
  return total;
}

/**
 * Renders a single high-resolution branded JPEG card (`1080px` wide, auto-sized
 * height >= `1280px`) with zero cutoffs, exact concentric framing (`R_inner = R_outer - p`),
 * Hindi Laila typography for both verse & watermark, and official brand crest.
 */
export async function renderSingleShareCardCanvas(
  payload: SacredSharePayload,
  options: RenderCardOptions = {}
): Promise<HTMLCanvasElement> {
  await ensureLailaFontsLoaded();
  const palette = SHARE_THEMES[options.theme || 'porcelain'];
  const includeInsights = options.includeMeaning !== false;
  const includeRoman = Boolean(options.includeRoman);
  const [logoImg, coverImg] = await Promise.all([
    loadOfficialLogo(palette.logoVariant),
    loadCoverImage(options.backgroundImageUrl),
  ]);

  const W = 1080;
  const outerPad = 42;
  const cardX = outerPad;
  const cardY = outerPad;
  const cardW = W - outerPad * 2; // 996
  const cardRadius = 40;
  const innerInset = 18;
  const innerRadius = cardRadius - innerInset; // Concentric R_inner = R_outer - padding = 22
  const contentPadX = 84;
  const textMaxW = W - contentPadX * 2; // 912

  // Probe canvas for exact typographic measurements before creating final bitmap
  const probeCanvas = document.createElement('canvas');
  probeCanvas.width = W;
  probeCanvas.height = 100;
  const pCtx = probeCanvas.getContext('2d')!;

  const lineCount = payload.lines.length;
  const verseFontSize = lineCount > 10 ? 34 : lineCount > 6 ? 38 : 42;
  const verseLineHeight = Math.round(verseFontSize * 1.66);
  pCtx.font = `600 ${verseFontSize}px ${LAILA_FAMILY}`;
  const wrappedVerseLines = wrapTextLines(pCtx, payload.lines, textMaxW - 28);

  const romanFontSize = lineCount > 10 ? 21 : 23;
  const romanLineHeight = Math.round(romanFontSize * 1.5);
  pCtx.font = `italic 500 ${romanFontSize}px ${LAILA_FAMILY}`;
  const rawRomanLines = includeRoman
    ? payload.lines.map((l) => transliterateDevanagari(l)).filter(Boolean)
    : [];
  const wrappedRomanLines = rawRomanLines.length > 0 ? wrapTextLines(pCtx, rawRomanLines, textMaxW - 36) : [];

  const studyBoxPadTextW = textMaxW - 44;
  const meaningFontSize = 25;
  const meaningLineHeight = Math.round(meaningFontSize * 1.62);
  const glossaryFontSize = 20;
  const glossaryLineHeight = Math.round(glossaryFontSize * 1.5);

  const studyData = buildVerseStudyData(
    pCtx,
    payload.lines,
    payload.meaning,
    studyBoxPadTextW,
    `400 ${meaningFontSize}px ${LAILA_FAMILY}`,
    `500 ${glossaryFontSize}px ${LAILA_FAMILY}`,
    includeInsights
  );
  const studyBoxH = measureStudyCardHeight(studyData, meaningLineHeight, glossaryLineHeight);

  pCtx.font = `700 32px ${LAILA_FAMILY}`;
  const scriptureLines = wrapTextLines(pCtx, [payload.scriptureName || 'वृन्दोपनिषद्'], textMaxW - 80);

  const subtitleParts = [payload.subtitle, payload.author, payload.raga ? `राग ${payload.raga}` : undefined]
    .filter(Boolean)
    .join(' • ');
  pCtx.font = `500 23px ${LAILA_FAMILY}`;
  const subtitleLines = subtitleParts ? wrapTextLines(pCtx, [subtitleParts], textMaxW - 60) : [];

  // Calculate adaptive natural portrait/landscape frame geometry so Deity crowns & faces stay unclipped
  const coverImgRatio = coverImg
    ? coverImg.naturalWidth / Math.max(1, coverImg.naturalHeight)
    : 1.5;
  const maxPlateW = cardW - 112; // 884
  const maxPlateH = 740;
  const projectedH = Math.round(maxPlateW / Math.max(0.45, coverImgRatio));
  const adaptivePlateW = coverImg
    ? projectedH > maxPlateH
      ? Math.min(maxPlateW, Math.max(540, Math.round(maxPlateH * coverImgRatio)))
      : maxPlateW
    : 0;
  const darshanFrameH = coverImg
    ? Math.min(maxPlateH, Math.max(420, Math.round(adaptivePlateW / Math.max(0.45, coverImgRatio))))
    : 0;

  // Vertical layout measurements (zero clipping possible)
  const headerTopPad = coverImg ? 42 : 54;
  const logoBadgeSize = coverImg ? 58 : 70;
  const brandLabelH = 36;
  const scriptureH = scriptureLines.length * 42;
  const subtitleH = subtitleLines.length > 0 ? subtitleLines.length * 32 + 6 : 0;
  const darshanGapH = coverImg ? 28 : 0;
  const pillH = payload.verseLabel ? 56 : 0;
  const topSectionH =
    headerTopPad +
    logoBadgeSize +
    14 +
    brandLabelH +
    22 +
    scriptureH +
    subtitleH +
    darshanGapH +
    darshanFrameH +
    22 +
    pillH +
    22;

  const verseBodyH = measureCoupletVerseHeight(wrappedVerseLines, verseLineHeight);
  const romanBodyH =
    wrappedRomanLines.length > 0 ? 34 + wrappedRomanLines.length * romanLineHeight : 0;
  const sanctuaryEnclosureH = verseBodyH + romanBodyH + 46;
  const studyGapAndBoxH = studyBoxH > 0 ? 28 + studyBoxH + 14 : 18;
  const footerH = 124;

  const naturalCardH = topSectionH + sanctuaryEnclosureH + studyGapAndBoxH + footerH;
  const minH = coverImg ? 1320 : 1120;
  const cardH = Math.max(minH - outerPad * 2, naturalCardH);
  const H = cardH + outerPad * 2;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // 1. Outer ambient parchment frame
  ctx.fillStyle = palette.outerBg;
  ctx.fillRect(0, 0, W, H);

  // 2. Elevated Inner Card
  ctx.save();
  ctx.shadowColor = palette.id === 'sandhya' ? 'rgba(0,0,0,0.45)' : 'rgba(28, 20, 13, 0.08)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 12;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, cardRadius);
  ctx.fillStyle = palette.cardBg;
  ctx.fill();
  ctx.restore();

  // Outer card crisp hairline border
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, cardRadius);
  ctx.strokeStyle = palette.cardBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Concentric inner double manuscript rule
  drawRoundedRect(
    ctx,
    cardX + innerInset,
    cardY + innerInset,
    cardW - innerInset * 2,
    cardH - innerInset * 2,
    innerRadius
  );
  ctx.strokeStyle = palette.innerRule;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // 3. Creative Hindi Laila Watermark & Faint Center Emblem
  drawLailaWatermarkLayer(ctx, cardX, cardY, cardW, cardH, cardRadius, palette, logoImg);

  // 4. Draw Header Brand & Scripture Identity
  const cx = W / 2;
  let y = cardY + headerTopPad;

  drawLogoSeal(ctx, logoImg, cx - logoBadgeSize / 2, y, logoBadgeSize, palette);
  y += logoBadgeSize + 18;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 24px ${LAILA_FAMILY}`;
  ctx.fillStyle = palette.subtitleColor;
  ctx.fillText('वृन्दोपनिषद्', cx, y);
  y += 30;

  drawOrnamentalRule(ctx, cx, y, 180, palette.dividerColor);
  y += 32;

  ctx.font = `700 32px ${LAILA_FAMILY}`;
  ctx.fillStyle = palette.titleColor;
  for (const sLine of scriptureLines) {
    ctx.fillText(sLine, cx, y);
    y += 42;
  }

  if (subtitleLines.length > 0) {
    y += 4;
    ctx.font = `500 23px ${LAILA_FAMILY}`;
    ctx.fillStyle = palette.subtitleColor;
    for (const subLine of subtitleLines) {
      ctx.fillText(subLine, cx, y);
      y += 32;
    }
  }

  if (coverImg) {
    y += 22;
    const plateX = cardX + (cardW - adaptivePlateW) / 2;
    drawFramedDarshanPlate(
      ctx,
      coverImg,
      plateX,
      y,
      adaptivePlateW,
      darshanFrameH,
      26,
      palette,
      logoImg,
      options.coverFocusMode || 'auto',
      options.coverFocusY ?? 0.35
    );
    y += darshanFrameH + 14;
  }

  if (payload.verseLabel) {
    y += 20;
    ctx.font = `700 22px ${LAILA_FAMILY}`;
    const labelW = Math.min(textMaxW, ctx.measureText(payload.verseLabel).width + 52);
    const pillX = cx - labelW / 2;
    const pillY = y;
    drawRoundedRect(ctx, pillX, pillY, labelW, 44, 22);
    ctx.fillStyle = palette.accentBg;
    ctx.fill();
    ctx.fillStyle = palette.accentText;
    ctx.fillText(payload.verseLabel, cx, pillY + 23);
    y += 62;
  } else {
    y += 18;
  }

  // 5. Vertically balance Mool Path Sanctuary Box & Left-Aligned Comprehension Card
  const contentAreaBottom = cardY + cardH - footerH;
  const totalBodyBlockH = sanctuaryEnclosureH + (studyBoxH > 0 ? 28 + studyBoxH : 0);
  const extraSpace = Math.max(0, contentAreaBottom - y - totalBodyBlockH);
  y += Math.round(extraSpace * 0.36) + 12;

  const studyTones = getStudyBoxTones(palette);
  const versePanelX = contentPadX - 12;
  const versePanelW = textMaxW + 24;

  // Soft Sanctuary Frame surrounding Mool Path + Roman Guide
  ctx.save();
  drawRoundedRect(ctx, versePanelX, y, versePanelW, sanctuaryEnclosureH, 22);
  ctx.fillStyle = studyTones.versePanelBg;
  ctx.fill();
  ctx.strokeStyle = palette.innerRule;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();

  y += 30;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `600 ${verseFontSize}px ${LAILA_FAMILY}`;
  ctx.fillStyle = palette.verseColor;
  for (let i = 0; i < wrappedVerseLines.length; i++) {
    ctx.fillText(wrappedVerseLines[i], cx, y);
    y += verseLineHeight;
    if (wrappedVerseLines.length >= 4 && i % 2 === 1 && i < wrappedVerseLines.length - 1) {
      y += 10;
    }
  }

  // Render Roman Pronunciation with explicit cue below Devanagari
  if (wrappedRomanLines.length > 0) {
    y += 6;
    ctx.font = `700 15px ${LAILA_FAMILY}`;
    ctx.fillStyle = palette.footerText;
    ctx.fillText('— सरल उच्चारण —', cx, y);
    y += 24;
    ctx.font = `italic 500 ${romanFontSize}px ${LAILA_FAMILY}`;
    ctx.fillStyle = palette.subtitleColor;
    for (const rLine of wrappedRomanLines) {
      ctx.fillText(rLine, cx, y);
      y += romanLineHeight;
    }
  }

  y += 24;

  // Left-aligned Comprehension Box (Bhavarth + Key Braj/Sanskrit Lexicon)
  if (studyBoxH > 0) {
    drawStudyComprehensionCard(ctx, versePanelX, y, versePanelW, studyBoxH, palette, studyData, {
      meaningFont: `400 ${meaningFontSize}px ${LAILA_FAMILY}`,
      meaningLineH: meaningLineHeight,
      glossaryFont: `500 ${glossaryFontSize}px ${LAILA_FAMILY}`,
      glossaryLineH: glossaryLineHeight,
      kickerSize: 20,
    });
  }

  // 6. Editorial Marketing Footer Colophon (never intrusive, clean brand recall)
  const footerTop = cardY + cardH - footerH + 22;
  ctx.strokeStyle = palette.dividerColor;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(cardX + 56, footerTop);
  ctx.lineTo(cardX + cardW - 56, footerTop);
  ctx.stroke();

  const footerRowY = footerTop + 44;
  const miniLogoSize = 36;
  drawLogoSeal(ctx, logoImg, cardX + 56, footerRowY - miniLogoSize / 2, miniLogoSize, palette);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `700 22px ${LAILA_FAMILY}`;
  ctx.fillStyle = palette.titleColor;
  ctx.fillText('वृन्दोपनिषद्', cardX + 56 + miniLogoSize + 14, footerRowY - 10);

  ctx.font = `400 17px ${LAILA_FAMILY}`;
  ctx.fillStyle = palette.footerText;
  ctx.fillText('सनातन वाङ्मय एवं भक्ति रसिक कोष', cardX + 56 + miniLogoSize + 14, footerRowY + 16);

  // Subtle right-side URL badge
  const domainText = getDomainDisplay(payload);
  ctx.font = '600 19px system-ui, -apple-system, sans-serif';
  const badgeW = ctx.measureText(domainText).width + 32;
  const badgeX = cardX + cardW - 56 - badgeW;
  drawRoundedRect(ctx, badgeX, footerRowY - 18, badgeW, 36, 18);
  ctx.fillStyle = palette.accentBg;
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.fillStyle = palette.accentText;
  ctx.fillText(domainText, badgeX + badgeW / 2, footerRowY);

  return canvas;
}

export async function renderSingleShareCardJpegBlob(
  payload: SacredSharePayload,
  options: RenderCardOptions = {}
): Promise<{ blob: Blob; dataUrl: string; width: number; height: number }> {
  const canvas = await renderSingleShareCardCanvas(payload, options);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.93);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to generate JPEG image'))),
      'image/jpeg',
      0.93
    );
  });
  return { blob, dataUrl, width: canvas.width, height: canvas.height };
}

/**
 * Pure zero-dependency PDF 1.4 binary builder wrapping 150-DPI A4 JPEG pages cleanly.
 */
function buildPdfFromJpegs(
  pages: Array<{ jpegBytes: Uint8Array; width: number; height: number }>
): Blob {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0]; // index 0 = free obj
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

  // Standard A4 portrait points (595.28 x 841.89 pt)
  const ptW = '595.28';
  const ptH = '841.89';

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  const pageCount = pages.length;
  const kidRefs: string[] = [];
  for (let i = 0; i < pageCount; i++) {
    kidRefs.push(`${3 + i * 3} 0 R`);
  }

  // Object 1: Catalog
  offsets[1] = bytePos;
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // Object 2: Pages
  offsets[2] = bytePos;
  pushStr(`2 0 obj\n<< /Type /Pages /Kids [${kidRefs.join(' ')}] /Count ${pageCount} >>\nendobj\n`);

  for (let i = 0; i < pageCount; i++) {
    const pageObj = 3 + i * 3;
    const contentObj = 4 + i * 3;
    const imgObj = 5 + i * 3;
    const { jpegBytes, width, height } = pages[i];

    // Page Object
    offsets[pageObj] = bytePos;
    pushStr(
      `${pageObj} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ptW} ${ptH}] /Resources << /XObject << /Im0 ${imgObj} 0 R >> >> /Contents ${contentObj} 0 R >>\nendobj\n`
    );

    // Content Stream drawing full-bleed JPEG page
    const streamCmd = `q ${ptW} 0 0 ${ptH} 0 0 cm /Im0 Do Q`;
    offsets[contentObj] = bytePos;
    pushStr(
      `${contentObj} 0 obj\n<< /Length ${streamCmd.length} >>\nstream\n${streamCmd}\nendstream\nendobj\n`
    );

    // JPEG Image XObject
    offsets[imgObj] = bytePos;
    pushStr(
      `${imgObj} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
    );
    pushBytes(jpegBytes);
    pushStr('\nendstream\nendobj\n');
  }

  const totalObjs = 2 + pageCount * 3 + 1;
  const xrefStart = bytePos;
  pushStr(`xref\n0 ${totalObjs}\n`);
  pushStr('0000000000 65535 f \n');
  for (let id = 1; id < totalObjs; id++) {
    pushStr(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${totalObjs} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`);

  return new Blob(chunks as BlobPart[], { type: 'application/pdf' });
}

function createA4PageCanvas(
  palette: CardPalette,
  logoImg: HTMLImageElement | null,
  docTitle: string,
  subtitle: string | undefined,
  domainLabel: string,
  isFirstPage: boolean,
  studyLegend?: string
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; startY: number; maxY: number; contentW: number; leftX: number; footerY: number; rightEdgeX: number } {
  // 150 DPI A4 Portrait (1240 x 1754)
  const W = 1240;
  const H = 1754;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const outerPad = 36;
  const cardX = outerPad;
  const cardY = outerPad;
  const cardW = W - outerPad * 2;
  const cardH = H - outerPad * 2;
  const cardRadius = 32;

  ctx.fillStyle = palette.outerBg;
  ctx.fillRect(0, 0, W, H);

  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, cardRadius);
  ctx.fillStyle = palette.cardBg;
  ctx.fill();
  ctx.strokeStyle = palette.cardBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Concentric inner frame
  const inset = 14;
  drawRoundedRect(ctx, cardX + inset, cardY + inset, cardW - inset * 2, cardH - inset * 2, cardRadius - inset);
  ctx.strokeStyle = palette.innerRule;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Creative Laila Watermark
  drawLailaWatermarkLayer(ctx, cardX, cardY, cardW, cardH, cardRadius, palette, logoImg);

  const leftX = cardX + 68;
  const rightEdgeX = cardX + cardW - 68;
  const contentW = cardW - 136;
  let y = cardY + 56;

  if (isFirstPage) {
    const sealSize = 62;
    drawLogoSeal(ctx, logoImg, W / 2 - sealSize / 2, y, sealSize, palette);
    y += sealSize + 18;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 22px ${LAILA_FAMILY}`;
    ctx.fillStyle = palette.subtitleColor;
    ctx.fillText('वृन्दोपनिषद् • अध्ययन संस्करण', W / 2, y);
    y += 32;

    ctx.font = `700 34px ${LAILA_FAMILY}`;
    ctx.fillStyle = palette.titleColor;
    const titleLines = wrapTextLines(ctx, [docTitle], contentW - 40);
    for (const tLine of titleLines) {
      ctx.fillText(tLine, W / 2, y);
      y += 42;
    }

    if (subtitle) {
      ctx.font = `500 22px ${LAILA_FAMILY}`;
      ctx.fillStyle = palette.subtitleColor;
      ctx.fillText(subtitle, W / 2, y + 2);
      y += 30;
    }

    if (studyLegend) {
      y += 8;
      ctx.font = `600 17px ${LAILA_FAMILY}`;
      const legW = Math.min(contentW - 40, ctx.measureText(studyLegend).width + 44);
      drawRoundedRect(ctx, W / 2 - legW / 2, y - 16, legW, 32, 16);
      ctx.fillStyle = palette.accentBg;
      ctx.fill();
      ctx.fillStyle = palette.accentText;
      ctx.fillText(studyLegend, W / 2, y + 1);
      y += 28;
    }

    drawOrnamentalRule(ctx, W / 2, y + 10, 220, palette.dividerColor);
    y += 42;
  } else {
    // Compact continuation header
    drawLogoSeal(ctx, logoImg, leftX, y - 6, 36, palette);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `700 20px ${LAILA_FAMILY}`;
    ctx.fillStyle = palette.titleColor;
    ctx.fillText(docTitle, leftX + 48, y + 12);

    ctx.textAlign = 'right';
    ctx.font = `600 18px ${LAILA_FAMILY}`;
    ctx.fillStyle = palette.subtitleColor;
    ctx.fillText('वृन्दोपनिषद्', rightEdgeX, y + 12);

    y += 42;
    ctx.strokeStyle = palette.dividerColor;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(leftX, y);
    ctx.lineTo(rightEdgeX, y);
    ctx.stroke();
    y += 34;
  }

  // Footer colophon baseline on every page (page X / Y stamped cleanly after layout completion)
  const footerY = cardY + cardH - 54;
  ctx.strokeStyle = palette.dividerColor;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(leftX, footerY - 28);
  ctx.lineTo(rightEdgeX, footerY - 28);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `600 18px ${LAILA_FAMILY}`;
  ctx.fillStyle = palette.footerText;
  ctx.fillText(`वृन्दोपनिषद् • ${domainLabel}`, leftX, footerY);

  return { canvas, ctx, startY: y, maxY: footerY - 56, contentW, leftX, footerY, rightEdgeX };
}

/**
 * Generates a study-grade multi-page A4 Pothi PDF containing structured verse headers,
 * Hindi Laila script, phonetic pronunciation, left-aligned Bhavarth callouts, and Braj/Sanskrit glossary notes.
 */
export async function renderWholeContentPdfBlob(
  payload: SacredSharePayload,
  options: RenderCardOptions & { maxVerses?: number } = {}
): Promise<{ blob: Blob; pageCount: number; includedVerses: number }> {
  await ensureLailaFontsLoaded();
  const palette = SHARE_THEMES[options.theme || 'porcelain'];
  const includeInsights = options.includeMeaning !== false;
  const includeRoman = Boolean(options.includeRoman);
  const logoImg = await loadOfficialLogo(palette.logoVariant);
  const domainLabel = getDomainDisplay(payload);
  const studyTones = getStudyBoxTones(palette);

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

  const maxVerses = options.maxVerses ?? 120;
  const verses = sourceVerses.slice(0, maxVerses);
  const docTitle = payload.fullDocumentTitle || payload.scriptureName || payload.title;
  const subtitle = [payload.subtitle, payload.author].filter(Boolean).join(' • ') || undefined;
  const studyLegend = [
    `कुल ${verses.length} पद/श्लोक`,
    includeRoman ? 'सरल उच्चारण' : null,
    includeInsights ? 'भावार्थ व शब्दार्थ सहित' : 'मूल पाठ',
  ]
    .filter(Boolean)
    .join('  •  ');

  const builtPages: Array<ReturnType<typeof createA4PageCanvas>> = [];
  let page = createA4PageCanvas(palette, logoImg, docTitle, subtitle, domainLabel, true, studyLegend);
  let y = page.startY;
  const cx = page.canvas.width / 2;

  const pdfMeaningFontSize = 21;
  const pdfMeaningLineH = 32;
  const pdfGlossaryFontSize = 18;
  const pdfGlossaryLineH = 27;

  for (let idx = 0; idx < verses.length; idx++) {
    const entry = verses[idx];
    const { ctx, contentW, leftX } = page;
    ctx.font = `600 28px ${LAILA_FAMILY}`;
    const wrappedLines = wrapTextLines(ctx, entry.lines, contentW - 56);

    ctx.font = `italic 500 18px ${LAILA_FAMILY}`;
    const rawRoman = includeRoman
      ? entry.lines.map((l) => transliterateDevanagari(l)).filter(Boolean)
      : [];
    const wrappedRoman = rawRoman.length > 0 ? wrapTextLines(ctx, rawRoman, contentW - 64) : [];

    const studyData = buildVerseStudyData(
      ctx,
      entry.lines,
      entry.meaning,
      contentW - 60,
      `400 ${pdfMeaningFontSize}px ${LAILA_FAMILY}`,
      `500 ${pdfGlossaryFontSize}px ${LAILA_FAMILY}`,
      includeInsights
    );
    const studyBoxH = measureStudyCardHeight(studyData, pdfMeaningLineH, pdfGlossaryLineH);

    const verseBodyH = measureCoupletVerseHeight(wrappedLines, 44);
    const headerBarH = 44;
    const romanH = wrappedRoman.length > 0 ? wrappedRoman.length * 28 + 18 : 0;
    const studyTotalH = studyBoxH > 0 ? 18 + studyBoxH : 0;
    const blockHeight = headerBarH + verseBodyH + romanH + studyTotalH + 34;

    // Move entire verse study block to next A4 page unless it alone exceeds a fresh sheet
    if (y > page.startY && y + blockHeight > page.maxY) {
      builtPages.push(page);
      page = createA4PageCanvas(palette, logoImg, docTitle, subtitle, domainLabel, false);
      y = page.startY;
    }

    // 1. Anchored Verse Header Strip
    const badgeLabel = entry.verseLabel || `॥ क्रम ${idx + 1} ॥`;
    drawRoundedRect(page.ctx, leftX, y - 16, contentW, 34, 10);
    page.ctx.fillStyle = studyTones.versePanelBg;
    page.ctx.fill();

    page.ctx.textAlign = 'left';
    page.ctx.textBaseline = 'middle';
    page.ctx.font = `700 19px ${LAILA_FAMILY}`;
    page.ctx.fillStyle = palette.titleColor;
    page.ctx.fillText(badgeLabel, leftX + 16, y + 1);

    if (payload.raga) {
      page.ctx.textAlign = 'right';
      page.ctx.font = `500 17px ${LAILA_FAMILY}`;
      page.ctx.fillStyle = palette.footerText;
      page.ctx.fillText(`राग ${payload.raga}`, leftX + contentW - 16, y + 1);
    }
    y += 46;

    // 2. Centered Mool Path
    page.ctx.textAlign = 'center';
    page.ctx.textBaseline = 'middle';
    page.ctx.font = `600 28px ${LAILA_FAMILY}`;
    page.ctx.fillStyle = palette.verseColor;
    for (let i = 0; i < wrappedLines.length; i++) {
      if (y > page.maxY) {
        builtPages.push(page);
        page = createA4PageCanvas(palette, logoImg, docTitle, subtitle, domainLabel, false);
        y = page.startY;
        page.ctx.textAlign = 'center';
        page.ctx.textBaseline = 'middle';
        page.ctx.font = `600 28px ${LAILA_FAMILY}`;
        page.ctx.fillStyle = palette.verseColor;
      }
      page.ctx.fillText(wrappedLines[i], cx, y);
      y += 44;
      if (wrappedLines.length >= 4 && i % 2 === 1 && i < wrappedLines.length - 1) {
        y += 10;
      }
    }

    // 3. Phonetic Pronunciation
    if (wrappedRoman.length > 0) {
      y += 4;
      page.ctx.textAlign = 'center';
      page.ctx.textBaseline = 'middle';
      page.ctx.font = `italic 500 18px ${LAILA_FAMILY}`;
      page.ctx.fillStyle = palette.subtitleColor;
      for (const rLine of wrappedRoman) {
        if (y > page.maxY) {
          builtPages.push(page);
          page = createA4PageCanvas(palette, logoImg, docTitle, subtitle, domainLabel, false);
          y = page.startY;
          page.ctx.textAlign = 'center';
          page.ctx.textBaseline = 'middle';
          page.ctx.font = `italic 500 18px ${LAILA_FAMILY}`;
          page.ctx.fillStyle = palette.subtitleColor;
        }
        page.ctx.fillText(rLine, cx, y);
        y += 28;
      }
    }

    // 4. Left-Aligned Comprehension & Word-Meaning Study Box
    if (studyBoxH > 0) {
      y += 10;
      if (y + studyBoxH > page.maxY && y > page.startY) {
        builtPages.push(page);
        page = createA4PageCanvas(palette, logoImg, docTitle, subtitle, domainLabel, false);
        y = page.startY;
      }
      if (y + studyBoxH <= page.maxY + 24) {
        drawStudyComprehensionCard(page.ctx, leftX, y, contentW, studyBoxH, palette, studyData, {
          meaningFont: `400 ${pdfMeaningFontSize}px ${LAILA_FAMILY}`,
          meaningLineH: pdfMeaningLineH,
          glossaryFont: `500 ${pdfGlossaryFontSize}px ${LAILA_FAMILY}`,
          glossaryLineH: pdfGlossaryLineH,
          kickerSize: 18,
        });
        y += studyBoxH + 14;
      } else {
        // Ultra-long purport split cleanly line-by-line across page breaks
        page.ctx.textAlign = 'left';
        page.ctx.font = `400 ${pdfMeaningFontSize}px ${LAILA_FAMILY}`;
        page.ctx.fillStyle = palette.meaningColor;
        for (const mLine of studyData.meaningLines) {
          if (y > page.maxY) {
            builtPages.push(page);
            page = createA4PageCanvas(palette, logoImg, docTitle, subtitle, domainLabel, false);
            y = page.startY;
            page.ctx.textAlign = 'left';
            page.ctx.font = `400 ${pdfMeaningFontSize}px ${LAILA_FAMILY}`;
            page.ctx.fillStyle = palette.meaningColor;
          }
          page.ctx.fillText(mLine, leftX + 20, y);
          y += pdfMeaningLineH;
        }
      }
    }

    y += 16;
    drawOrnamentalRule(page.ctx, cx, y, 110, palette.dividerColor);
    y += 30;
  }

  builtPages.push(page);

  // Final stamp: crisp "पृष्ठ X / Y" page numbering across all A4 sheets
  const totalPages = builtPages.length;
  builtPages.forEach((p, idx) => {
    p.ctx.textAlign = 'right';
    p.ctx.textBaseline = 'middle';
    p.ctx.font = `600 18px ${LAILA_FAMILY}`;
    p.ctx.fillStyle = palette.subtitleColor;
    p.ctx.fillText(`पृष्ठ ${idx + 1} / ${totalPages}`, p.rightEdgeX, p.footerY);
  });

  const pageCanvases = builtPages.map((p) => p.canvas);

  const jpegPages = await Promise.all(
    pageCanvases.map(async (c) => {
      const blob = await new Promise<Blob>((resolve, reject) => {
        c.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Failed to render PDF page'))),
          'image/jpeg',
          0.9
        );
      });
      const buf = new Uint8Array(await blob.arrayBuffer());
      return { jpegBytes: buf, width: c.width, height: c.height };
    })
  );

  return {
    blob: buildPdfFromJpegs(jpegPages),
    pageCount: jpegPages.length,
    includedVerses: verses.length,
  };
}
