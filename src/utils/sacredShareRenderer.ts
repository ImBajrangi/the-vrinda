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
  pillSurface: string;
}

export const SHARE_THEMES: Record<ShareCardThemeId, CardPalette> = {
  porcelain: {
    id: 'porcelain',
    label: 'स्फटिक श्वेत',
    outerBg: '#F6F0E4',
    cardBg: '#FFFDF9',
    cardBorder: 'rgba(146, 64, 14, 0.16)',
    innerRule: 'rgba(180, 83, 9, 0.12)',
    titleColor: '#78350F',
    subtitleColor: '#854D0E',
    verseColor: '#160F08',
    meaningColor: '#29221A',
    accentBg: '#FEF08A',
    accentText: '#422006',
    dividerColor: 'rgba(180, 83, 9, 0.22)',
    watermarkColor: 'rgba(146, 64, 14, 0.042)',
    logoVariant: 'light',
    footerText: '#6B6257',
    pillSurface: 'rgba(250, 246, 238, 0.94)',
  },
  swarna: {
    id: 'swarna',
    label: 'स्वर्ण पत्र',
    outerBg: '#EFE0BE',
    cardBg: '#FDF6E3',
    cardBorder: 'rgba(146, 64, 14, 0.24)',
    innerRule: 'rgba(146, 64, 14, 0.15)',
    titleColor: '#6B2F0B',
    subtitleColor: '#92400E',
    verseColor: '#1A1006',
    meaningColor: '#312316',
    accentBg: '#FDE68A',
    accentText: '#422006',
    dividerColor: 'rgba(146, 64, 14, 0.28)',
    watermarkColor: 'rgba(146, 64, 14, 0.048)',
    logoVariant: 'light',
    footerText: '#6F5032',
    pillSurface: 'rgba(244, 232, 202, 0.86)',
  },
  sandhya: {
    id: 'sandhya',
    label: 'सान्ध्य चन्दन',
    outerBg: '#120C08',
    cardBg: '#1C140D',
    cardBorder: 'rgba(254, 240, 138, 0.22)',
    innerRule: 'rgba(254, 240, 138, 0.12)',
    titleColor: '#FEF08A',
    subtitleColor: '#FCD34D',
    verseColor: '#FFFDF9',
    meaningColor: '#EFE8DA',
    accentBg: '#FEF08A',
    accentText: '#422006',
    dividerColor: 'rgba(254, 240, 138, 0.24)',
    watermarkColor: 'rgba(254, 240, 138, 0.045)',
    logoVariant: 'dark',
    footerText: '#C9BEA8',
    pillSurface: 'rgba(42, 31, 21, 0.92)',
  },
};

const LAILA_FAMILY = '"Laila", "Noto Serif Devanagari", Georgia, serif';

let fontsReadyPromise: Promise<void> | null = null;
const logoCache = new Map<'light' | 'dark', Promise<HTMLImageElement | null>>();
const coverImageCache = new Map<string, Promise<HTMLImageElement | null>>();

export async function ensureLailaFontsLoaded(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  if (!fontsReadyPromise) {
    fontsReadyPromise = (async () => {
      try {
        await document.fonts.ready;
        await Promise.allSettled([
          document.fonts.load('400 24px "Laila"'),
          document.fonts.load('500 32px "Laila"'),
          document.fonts.load('600 38px "Laila"'),
          document.fonts.load('700 44px "Laila"'),
        ]);
      } catch {
        // Proceed with OS serif fallback if font loading is interrupted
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
  if (!clean) return '';
  if (ctx.measureText(clean).width <= maxWidth) return clean;
  let cut = clean;
  while (cut.length > 2 && ctx.measureText(`${cut}…`).width > maxWidth) {
    cut = cut.slice(0, -1);
  }
  return `${cut}…`;
}

/**
 * Calm architectural Laila watermark layer: one delicate centered emblem halo
 * + subtle signature Laila calligraphy mark instead of repetitive grid noise.
 */
function drawCalmLailaWatermarkLayer(
  ctx: CanvasRenderingContext2D,
  cardX: number,
  cardY: number,
  cardW: number,
  cardH: number,
  cardRadius: number,
  palette: CardPalette,
  logoImg: HTMLImageElement | null,
  focusCenterY?: number
) {
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, cardRadius);
  ctx.clip();

  // Whispered centered lotus crest emblem behind reading pane
  const emblemCenterY = focusCenterY ?? cardY + cardH * 0.54;
  if (logoImg) {
    ctx.save();
    ctx.globalAlpha = palette.id === 'sandhya' ? 0.036 : 0.028;
    const emblemW = Math.min(cardW * 0.34, 300);
    const emblemH = emblemW * (259 / 272);
    ctx.drawImage(
      logoImg,
      cardX + (cardW - emblemW) / 2,
      emblemCenterY - emblemH / 2,
      emblemW,
      emblemH
    );
    ctx.restore();
  }

  // Wide diagonal Hindi Laila calligraphic provenance mark — gentle, non-intrusive
  ctx.save();
  ctx.translate(cardX + cardW * 0.5, emblemCenterY);
  ctx.rotate((-18 * Math.PI) / 180);
  ctx.font = `700 ${Math.round(cardW * 0.072)}px ${LAILA_FAMILY}`;
  ctx.fillStyle = palette.watermarkColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('वृन्दोपनिषद्', 0, 0);
  ctx.restore();

  // Subtle top-right & bottom-left corner manuscript floral arcs
  const cornerAlpha = palette.id === 'sandhya' ? 0.16 : 0.18;
  ctx.save();
  ctx.strokeStyle = palette.dividerColor;
  ctx.globalAlpha = cornerAlpha;
  ctx.lineWidth = 1.4;
  const inset = 30;
  const r = 18;
  ctx.beginPath();
  ctx.arc(cardX + inset, cardY + inset, r, 0, Math.PI * 0.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cardX + cardW - inset, cardY + inset, r, Math.PI * 0.5, Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cardX + cardW - inset, cardY + cardH - inset, r, Math.PI, Math.PI * 1.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cardX + inset, cardY + cardH - inset, r, Math.PI * 1.5, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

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
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(centerX - halfSpan, y);
  ctx.lineTo(centerX - 22, y);
  ctx.moveTo(centerX + 22, y);
  ctx.lineTo(centerX + halfSpan, y);
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(centerX, y, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(centerX - 11, y, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(centerX + 11, y, 2, 0, Math.PI * 2);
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
  ctx.fillStyle = palette.id === 'sandhya' ? 'rgba(254, 240, 138, 0.10)' : '#FAF4E6';
  ctx.strokeStyle = palette.cardBorder;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (logoImg) {
    const innerPad = size * 0.2;
    const drawW = size - innerPad * 2;
    const drawH = drawW * (259 / 272);
    const drawX = x + (size - drawW) / 2;
    const drawY = y + (size - drawH) / 2;
    ctx.drawImage(logoImg, drawX, drawY, drawW, drawH);
  }
  ctx.restore();
}

/**
 * Draws hero Darshan showcase without stamp overlays cluttering the image.
 * Anchors the verse label and quiet context caption cleanly along the bottom edge.
 */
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
  focusYRatio = 0.35,
  verseLabel?: string,
  captionText?: string
) {
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.clip();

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

  // Subtle lower vignette strictly for bottom badge contrast (keeps deity face/crown 100% clear)
  if (verseLabel || captionText) {
    const grad = ctx.createLinearGradient(0, y + h * 0.68, 0, y + h);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(18, 12, 8, 0.72)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);
  }

  // Overlaid anchor badges with strict bottom/side padding
  const badgePadX = 16;
  const badgePadY = 14;
  let leftBadgeRight = x + badgePadX;

  if (verseLabel) {
    ctx.font = `700 18px ${LAILA_FAMILY}`;
    const labelW = Math.min(w * 0.45, ctx.measureText(verseLabel).width + 30);
    const pillY = y + h - badgePadY - 34;
    drawRoundedRect(ctx, x + badgePadX, pillY, labelW, 34, 17);
    ctx.fillStyle = '#FEF08A';
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#422006';
    ctx.fillText(truncateTextToWidth(ctx, verseLabel, labelW - 18), x + badgePadX + labelW / 2, pillY + 18);
    leftBadgeRight = x + badgePadX + labelW + 12;
  }

  if (captionText) {
    const availW = Math.max(120, x + w - badgePadX - leftBadgeRight);
    ctx.font = `500 16px ${LAILA_FAMILY}`;
    const trimmedCaption = truncateTextToWidth(ctx, captionText, availW - 20);
    if (trimmedCaption) {
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255, 253, 249, 0.94)';
      ctx.fillText(trimmedCaption, x + w - badgePadX, y + h - badgePadY - 16);
    }
  }

  ctx.restore();

  // Concentric inner-edge hairline bezel inside frame
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.strokeStyle = palette.cardBorder;
  ctx.lineWidth = 1.6;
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
      boxBorder: 'rgba(254, 240, 138, 0.16)',
      barColor: '#FDE047',
      kickerColor: '#FEF08A',
      versePanelBg: 'rgba(255, 253, 249, 0.032)',
    };
  }
  if (palette.id === 'swarna') {
    return {
      boxBg: 'rgba(146, 64, 14, 0.055)',
      boxBorder: 'rgba(146, 64, 14, 0.16)',
      barColor: '#B45309',
      kickerColor: '#78350F',
      versePanelBg: 'rgba(146, 64, 14, 0.03)',
    };
  }
  return {
    boxBg: 'rgba(246, 240, 228, 0.72)',
    boxBorder: 'rgba(180, 83, 9, 0.13)',
    barColor: '#CA8A04',
    kickerColor: '#78350F',
    versePanelBg: 'rgba(250, 246, 238, 0.62)',
  };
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

function measureStudyCardHeight(
  data: VerseStudyData,
  meaningLineH: number,
  glossaryLineH: number
): number {
  if (data.meaningLines.length === 0 && data.glossaryLines.length === 0) return 0;
  let h = 22;
  if (data.meaningLines.length > 0) {
    h += 28 + data.meaningLines.length * meaningLineH;
  }
  if (data.glossaryLines.length > 0) {
    if (data.meaningLines.length > 0) h += 16;
    h += 24 + data.glossaryLines.length * glossaryLineH;
  }
  return h + 18;
}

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
    radius?: number;
  }
): void {
  if (h <= 0) return;
  const tones = getStudyBoxTones(palette);
  const radius = options.radius ?? 20;

  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.fillStyle = tones.boxBg;
  ctx.fill();
  ctx.strokeStyle = tones.boxBorder;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Concentric left accent stripe (R_inner preserves curvature clarity)
  drawRoundedRect(ctx, x + 12, y + 14, 4, Math.max(20, h - 28), 2);
  ctx.fillStyle = tones.barColor;
  ctx.fill();

  const textX = x + 28;
  let curY = y + 22;
  const kickerFontSize = options.kickerSize || 18;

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
      curY += 4;
      ctx.strokeStyle = palette.dividerColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(textX, curY);
      ctx.lineTo(x + w - 20, curY);
      ctx.stroke();
      curY += 16;
    }

    ctx.font = `700 ${Math.max(15, kickerFontSize - 2)}px ${LAILA_FAMILY}`;
    ctx.fillStyle = tones.kickerColor;
    ctx.fillText('शब्द-संदर्भ', textX, curY);
    curY += 24;

    ctx.font = options.glossaryFont;
    ctx.fillStyle = palette.subtitleColor;
    for (const gLine of data.glossaryLines) {
      ctx.fillText(gLine, textX, curY);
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
      total += 10;
    }
  }
  return total;
}

/**
 * Renders a creative, balanced, collectible JPEG poster (`1080px` wide)
 * with compact editorial masthead, adaptive Darshan showcase, authentic Laila Hindi
 * script & subtle signature watermark, and welcoming colophon.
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
  const outerPad = 36;
  const cardX = outerPad;
  const cardY = outerPad;
  const cardW = W - outerPad * 2; // 1008
  const cardRadius = 40;
  const innerInset = 18;
  const innerRadius = cardRadius - innerInset; // 22 (R_inner = R_outer - p)
  const contentPadX = 80;
  const textMaxW = W - contentPadX * 2; // 920

  const probeCanvas = document.createElement('canvas');
  probeCanvas.width = W;
  probeCanvas.height = 80;
  const pCtx = probeCanvas.getContext('2d')!;

  const lineCount = payload.lines.length;
  const verseFontSize = lineCount > 10 ? 33 : lineCount > 6 ? 37 : 41;
  const verseLineHeight = Math.round(verseFontSize * 1.66);
  pCtx.font = `600 ${verseFontSize}px ${LAILA_FAMILY}`;
  const wrappedVerseLines = wrapTextLines(pCtx, payload.lines, textMaxW - 36);

  const romanFontSize = lineCount > 10 ? 20 : 22;
  const romanLineHeight = Math.round(romanFontSize * 1.48);
  pCtx.font = `italic 500 ${romanFontSize}px ${LAILA_FAMILY}`;
  const rawRomanLines = includeRoman
    ? payload.lines.map((l) => transliterateDevanagari(l)).filter(Boolean)
    : [];
  const wrappedRomanLines = rawRomanLines.length > 0 ? wrapTextLines(pCtx, rawRomanLines, textMaxW - 44) : [];

  const studyBoxPadTextW = textMaxW - 44;
  const meaningFontSize = 24;
  const meaningLineHeight = Math.round(meaningFontSize * 1.6);
  const glossaryFontSize = 18.5;
  const glossaryLineHeight = Math.round(glossaryFontSize * 1.48);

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

  const ragaLabel =
    payload.raga && !(payload.subtitle || '').includes(payload.raga)
      ? `राग ${payload.raga}`
      : undefined;
  const subtitleParts = [payload.subtitle, payload.author, ragaLabel]
    .filter((v, idx, arr) => Boolean(v) && arr.indexOf(v) === idx)
    .join(' • ');

  // Adaptive showcase geometry: keep faces/shringar full while reserving generous breathing space
  const frameMaxW = cardW - 96; // 912
  const coverImgRatio = coverImg
    ? coverImg.naturalWidth / Math.max(1, coverImg.naturalHeight)
    : 1.5;
  const maxPlateH = coverImgRatio < 0.95 ? 540 : 450;
  const minPlateH = 340;
  const projectedH = Math.round(frameMaxW / Math.max(0.55, coverImgRatio));
  const darshanFrameW = frameMaxW;
  const darshanFrameH = coverImg
    ? Math.min(maxPlateH, Math.max(minPlateH, projectedH))
    : 0;

  // Compact top bar geometry (horizontal single row masthead -> 68px!)
  const mastheadH = 74;
  const typographicHeaderH = coverImg
    ? 0
    : (subtitleParts ? 38 : 0) + (payload.verseLabel ? 54 : 0) + 36;
  const topSectionH = 26 + mastheadH + 18 + (coverImg ? darshanFrameH + 22 : typographicHeaderH);

  const verseBodyH = measureCoupletVerseHeight(wrappedVerseLines, verseLineHeight);
  const romanBodyH =
    wrappedRomanLines.length > 0 ? 32 + wrappedRomanLines.length * romanLineHeight : 0;
  const sanctuaryEnclosureH = verseBodyH + romanBodyH + 46;
  const studyGapAndBoxH = studyBoxH > 0 ? 22 + studyBoxH + 12 : 12;
  const footerH = 98;

  const naturalCardH = topSectionH + sanctuaryEnclosureH + studyGapAndBoxH + footerH;
  const minH = coverImg ? 1060 : 860;
  const cardH = Math.max(minH - outerPad * 2, naturalCardH);
  const H = cardH + outerPad * 2;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // 1. Ambient outer frame
  ctx.fillStyle = palette.outerBg;
  ctx.fillRect(0, 0, W, H);

  // 2. Elevated sanctuary sheet + crisp concentric manuscript rules
  ctx.save();
  ctx.shadowColor = palette.id === 'sandhya' ? 'rgba(0,0,0,0.45)' : 'rgba(28, 20, 13, 0.08)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 10;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, cardRadius);
  ctx.fillStyle = palette.cardBg;
  ctx.fill();
  ctx.restore();

  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, cardRadius);
  ctx.strokeStyle = palette.cardBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  drawRoundedRect(
    ctx,
    cardX + innerInset,
    cardY + innerInset,
    cardW - innerInset * 2,
    cardH - innerInset * 2,
    innerRadius
  );
  ctx.strokeStyle = palette.innerRule;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  const readingFocusCenterY = cardY + topSectionH + sanctuaryEnclosureH * 0.52;
  drawCalmLailaWatermarkLayer(
    ctx,
    cardX,
    cardY,
    cardW,
    cardH,
    cardRadius,
    palette,
    logoImg,
    readingFocusCenterY
  );

  // 3. Compact Editorial Masthead (single row: Logo Seal + Brand Left, Scripture Capsule Right)
  const mastPadX = cardX + 48;
  const mastRightX = cardX + cardW - 48;
  const mastCenterY = cardY + 26 + mastheadH / 2;

  drawLogoSeal(ctx, logoImg, mastPadX, mastCenterY - 22, 44, palette);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `700 22px ${LAILA_FAMILY}`;
  ctx.fillStyle = palette.titleColor;
  ctx.fillText('वृन्दोपनिषद्', mastPadX + 56, mastCenterY - 9);

  ctx.font = `500 14.5px ${LAILA_FAMILY}`;
  ctx.fillStyle = palette.footerText;
  ctx.fillText('निःशुल्क सनातन वाङ्मय एवं भक्ति कोष', mastPadX + 56, mastCenterY + 14);

  // Right Scripture Pill
  const scriptureDisplay = payload.scriptureName || 'वृन्दोपनिषद् संग्रह';
  ctx.font = `700 17px ${LAILA_FAMILY}`;
  const pillMaxW = 340;
  const clippedScripture = truncateTextToWidth(ctx, scriptureDisplay, pillMaxW - 28);
  const pillW = Math.min(pillMaxW, ctx.measureText(clippedScripture).width + 32);
  drawRoundedRect(ctx, mastRightX - pillW, mastCenterY - 19, pillW, 38, 19);
  ctx.fillStyle = palette.pillSurface;
  ctx.fill();
  ctx.strokeStyle = palette.cardBorder;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = palette.titleColor;
  ctx.fillText(clippedScripture, mastRightX - pillW / 2, mastCenterY + 1);

  // Masthead divider
  const mastRuleY = cardY + 26 + mastheadH + 6;
  ctx.strokeStyle = palette.dividerColor;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(mastPadX, mastRuleY);
  ctx.lineTo(mastRightX, mastRuleY);
  ctx.stroke();

  let y = mastRuleY + 18;
  const cx = W / 2;

  // 4. Hero Darshan Artwork Showcase OR Illuminated Typographic Crest
  if (coverImg) {
    drawEditorialDarshanShowcase(
      ctx,
      coverImg,
      mastPadX,
      y,
      darshanFrameW,
      darshanFrameH,
      24,
      palette,
      options.coverFocusMode || 'auto',
      options.coverFocusY ?? 0.35,
      payload.verseLabel,
      subtitleParts || undefined
    );
    y += darshanFrameH + 22;
  } else {
    y += 10;
    if (subtitleParts) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `600 22px ${LAILA_FAMILY}`;
      ctx.fillStyle = palette.subtitleColor;
      ctx.fillText(truncateTextToWidth(ctx, subtitleParts, textMaxW), cx, y);
      y += 38;
    }
    if (payload.verseLabel) {
      ctx.font = `700 20px ${LAILA_FAMILY}`;
      const vPillW = Math.min(textMaxW, ctx.measureText(payload.verseLabel).width + 44);
      drawRoundedRect(ctx, cx - vPillW / 2, y - 16, vPillW, 38, 19);
      ctx.fillStyle = palette.accentBg;
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillStyle = palette.accentText;
      ctx.fillText(payload.verseLabel, cx, y + 4);
      y += 42;
    }
    drawOrnamentalRule(ctx, cx, y + 4, 150, palette.dividerColor);
    y += 22;
  }

  // 5. Balanced Mool Path Sanctuary Panel + Comprehension Card
  const contentAreaBottom = cardY + cardH - footerH;
  const totalBodyBlockH = sanctuaryEnclosureH + (studyBoxH > 0 ? 22 + studyBoxH : 0);
  const extraSpace = Math.max(0, contentAreaBottom - y - totalBodyBlockH);
  y += Math.round(extraSpace * 0.4);

  const studyTones = getStudyBoxTones(palette);
  const versePanelX = mastPadX;
  const versePanelW = frameMaxW;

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

  if (wrappedRomanLines.length > 0) {
    y += 4;
    ctx.font = `italic 500 ${romanFontSize}px ${LAILA_FAMILY}`;
    ctx.fillStyle = palette.subtitleColor;
    for (const rLine of wrappedRomanLines) {
      ctx.fillText(rLine, cx, y);
      y += romanLineHeight;
    }
    y += 8;
  }

  y += 18;

  if (studyBoxH > 0) {
    drawStudyComprehensionCard(ctx, versePanelX, y, versePanelW, studyBoxH, palette, studyData, {
      meaningFont: `400 ${meaningFontSize}px ${LAILA_FAMILY}`,
      meaningLineH: meaningLineHeight,
      glossaryFont: `500 ${glossaryFontSize}px ${LAILA_FAMILY}`,
      glossaryLineH: glossaryLineHeight,
      kickerSize: 18,
      radius: 20,
    });
  }

  // 6. Quiet Inviting Brand Footer (free access signal without spam)
  const footerTop = cardY + cardH - footerH + 14;
  ctx.strokeStyle = palette.dividerColor;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(mastPadX, footerTop);
  ctx.lineTo(mastRightX, footerTop);
  ctx.stroke();

  const footerRowY = footerTop + 42;
  drawLogoSeal(ctx, logoImg, mastPadX, footerRowY - 17, 34, palette);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `700 18.5px ${LAILA_FAMILY}`;
  ctx.fillStyle = palette.titleColor;
  ctx.fillText('संपूर्ण पाठ, सरल अर्थ व श्रवण निःशुल्क पधारें', mastPadX + 46, footerRowY - 9);

  ctx.font = `500 14.5px ${LAILA_FAMILY}`;
  ctx.fillStyle = palette.footerText;
  ctx.fillText('Vrindopnishad • प्रामाणिक सनातन एवं ब्रज रसिक संग्रह', mastPadX + 46, footerRowY + 13);

  const domainText = `${getDomainDisplay(payload)} →`;
  ctx.font = '700 17px system-ui, -apple-system, sans-serif';
  const badgeW = Math.min(300, ctx.measureText(domainText).width + 30);
  const badgeX = mastRightX - badgeW;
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
  const width = canvas.width;
  const height = canvas.height;
  try {
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Failed to generate JPEG image'))),
        'image/jpeg',
        0.9
      );
    });
    return { blob, dataUrl, width, height };
  } finally {
    // Release GPU canvas bitmap immediately so low-memory mobile tabs stay fast
    canvas.width = 0;
    canvas.height = 0;
  }
}

/**
 * Pure zero-dependency PDF 1.4 binary builder wrapping 120-DPI A4 JPEG pages cleanly.
 */
function buildPdfFromJpegs(
  pages: Array<{ jpegBytes: Uint8Array; width: number; height: number }>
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
  const kidRefs: string[] = [];
  for (let i = 0; i < pageCount; i++) {
    kidRefs.push(`${3 + i * 3} 0 R`);
  }

  offsets[1] = bytePos;
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  offsets[2] = bytePos;
  pushStr(`2 0 obj\n<< /Type /Pages /Kids [${kidRefs.join(' ')}] /Count ${pageCount} >>\nendobj\n`);

  for (let i = 0; i < pageCount; i++) {
    const pageObj = 3 + i * 3;
    const contentObj = 4 + i * 3;
    const imgObj = 5 + i * 3;
    const { jpegBytes, width, height } = pages[i];

    offsets[pageObj] = bytePos;
    pushStr(
      `${pageObj} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ptW} ${ptH}] /Resources << /XObject << /Im0 ${imgObj} 0 R >> >> /Contents ${contentObj} 0 R >>\nendobj\n`
    );

    const streamCmd = `q ${ptW} 0 0 ${ptH} 0 0 cm /Im0 Do Q`;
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

const PDF_W = 1000;
const PDF_H = 1414; // Exact A4 ratio at crisp 120 DPI (~35% faster render & smaller file vs 150 DPI)
const PDF_CARD_PAD = 28;

/**
 * Builds the ephemeral A4 sheet background + border + watermark once per export,
 * released cleanly inside `finally` so mobile browsers never accumulate GPU surfaces.
 */
function buildA4MasterCanvas(
  palette: CardPalette,
  logoImg: HTMLImageElement | null
): HTMLCanvasElement {
  const master = document.createElement('canvas');
  master.width = PDF_W;
  master.height = PDF_H;
  const ctx = master.getContext('2d')!;

  const cardX = PDF_CARD_PAD;
  const cardY = PDF_CARD_PAD;
  const cardW = PDF_W - PDF_CARD_PAD * 2;
  const cardH = PDF_H - PDF_CARD_PAD * 2;
  const cardRadius = 26;
  const innerInset = 12;

  ctx.fillStyle = palette.outerBg;
  ctx.fillRect(0, 0, PDF_W, PDF_H);

  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, cardRadius);
  ctx.fillStyle = palette.cardBg;
  ctx.fill();
  ctx.strokeStyle = palette.cardBorder;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  drawRoundedRect(
    ctx,
    cardX + innerInset,
    cardY + innerInset,
    cardW - innerInset * 2,
    cardH - innerInset * 2,
    cardRadius - innerInset
  );
  ctx.strokeStyle = palette.innerRule;
  ctx.lineWidth = 1;
  ctx.stroke();

  drawRoundedRect(ctx, cardX + 22, cardY + 56, 3.5, cardH - 112, 2);
  ctx.fillStyle = palette.dividerColor;
  ctx.fill();

  drawCalmLailaWatermarkLayer(
    ctx,
    cardX,
    cardY,
    cardW,
    cardH,
    cardRadius,
    palette,
    logoImg,
    PDF_H * 0.54
  );

  const leftX = cardX + 54;
  const rightEdgeX = cardX + cardW - 54;
  const footerY = cardY + cardH - 46;
  ctx.strokeStyle = palette.dividerColor;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(leftX, footerY - 24);
  ctx.lineTo(rightEdgeX, footerY - 24);
  ctx.stroke();

  if (logoImg) {
    ctx.drawImage(logoImg, leftX, footerY - 10, 20, 19);
  }

  return master;
}

function paintA4PageShell(
  ctx: CanvasRenderingContext2D,
  masterTemplate: HTMLCanvasElement,
  palette: CardPalette,
  logoImg: HTMLImageElement | null,
  coverImg: HTMLImageElement | null,
  docTitle: string,
  subtitle: string | undefined,
  domainLabel: string,
  isFirstPage: boolean,
  studyLegend?: string
): { startY: number; maxY: number; contentW: number; leftX: number; footerY: number; rightEdgeX: number } {
  ctx.clearRect(0, 0, PDF_W, PDF_H);
  ctx.drawImage(masterTemplate, 0, 0);

  const cardX = PDF_CARD_PAD;
  const cardY = PDF_CARD_PAD;
  const cardW = PDF_W - PDF_CARD_PAD * 2;
  const cardH = PDF_H - PDF_CARD_PAD * 2;

  const leftX = cardX + 54;
  const rightEdgeX = cardX + cardW - 54;
  const contentW = cardW - 108;
  let y = cardY + 46;

  if (isFirstPage) {
    const bannerH = coverImg ? 124 : 114;
    const bannerRadius = 18;
    const tones = getStudyBoxTones(palette);

    drawRoundedRect(ctx, leftX, y, contentW, bannerH, bannerRadius);
    ctx.fillStyle = tones.versePanelBg;
    ctx.fill();
    ctx.strokeStyle = palette.innerRule;
    ctx.lineWidth = 1.1;
    ctx.stroke();

    let textStartX = leftX + 20;
    let textAvailW = contentW - 40;

    if (coverImg) {
      const thumbW = 148;
      const thumbH = 98;
      const thumbX = leftX + 14;
      const thumbY = y + (bannerH - thumbH) / 2;
      drawEditorialDarshanShowcase(
        ctx,
        coverImg,
        thumbX,
        thumbY,
        thumbW,
        thumbH,
        12,
        palette,
        'auto',
        0.35
      );
      textStartX = thumbX + thumbW + 20;
      textAvailW = rightEdgeX - textStartX - 18;
    } else {
      drawLogoSeal(ctx, logoImg, leftX + 18, y + 26, 62, palette);
      textStartX = leftX + 96;
      textAvailW = rightEdgeX - textStartX - 18;
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    ctx.font = `700 14.5px ${LAILA_FAMILY}`;
    ctx.fillStyle = palette.subtitleColor;
    ctx.fillText('वृन्दोपनिषद् • निःशुल्क स्वाध्याय पुस्तिका', textStartX, y + 26);

    ctx.font = `700 28px ${LAILA_FAMILY}`;
    ctx.fillStyle = palette.titleColor;
    const clippedTitle = truncateTextToWidth(ctx, docTitle, textAvailW);
    ctx.fillText(clippedTitle, textStartX, y + 58);

    const subText = [subtitle, studyLegend].filter(Boolean).join('  •  ');
    if (subText) {
      ctx.font = `500 15.5px ${LAILA_FAMILY}`;
      ctx.fillStyle = palette.footerText;
      ctx.fillText(truncateTextToWidth(ctx, subText, textAvailW), textStartX, y + 92);
    }

    y += bannerH + 34;
  } else {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `700 16px ${LAILA_FAMILY}`;
    ctx.fillStyle = palette.titleColor;
    ctx.fillText(truncateTextToWidth(ctx, docTitle, contentW - 180), leftX, y + 4);

    ctx.textAlign = 'right';
    ctx.font = `600 14.5px ${LAILA_FAMILY}`;
    ctx.fillStyle = palette.subtitleColor;
    ctx.fillText('वृन्दोपनिषद् संग्रह', rightEdgeX, y + 4);

    y += 26;
    ctx.strokeStyle = palette.dividerColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(leftX, y);
    ctx.lineTo(rightEdgeX, y);
    ctx.stroke();
    y += 30;
  }

  const footerY = cardY + cardH - 46;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `600 14.5px ${LAILA_FAMILY}`;
  ctx.fillStyle = palette.footerText;
  ctx.fillText(
    `वृन्दोपनिषद् • निःशुल्क मूल पाठ, भावार्थ एवं श्रवण (${domainLabel})`,
    leftX + (logoImg ? 28 : 0),
    footerY
  );

  return { startY: y, maxY: footerY - 48, contentW, leftX, footerY, rightEdgeX };
}

function yieldControl(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

type PdfDrawOp =
  | { type: 'badge'; y: number; badgeLabel: string; raga?: string }
  | { type: 'verseLine'; y: number; text: string }
  | { type: 'romanLine'; y: number; text: string }
  | { type: 'studyCard'; y: number; h: number; studyData: VerseStudyData }
  | { type: 'meaningLine'; y: number; text: string }
  | { type: 'rule'; y: number };

/**
 * Low-memory OOM-proof multi-page A4 Pothi PDF generator:
 * Pass 1 computes lightweight page layout ops without allocating bitmaps;
 * Pass 2 recycles ONE single A4 canvas (`~5.6 MB` VRAM total) across any page count.
 */
export async function renderWholeContentPdfBlob(
  payload: SacredSharePayload,
  options: RenderPdfOptions = {}
): Promise<RenderedPdfResult> {
  await ensureLailaFontsLoaded();
  const palette = SHARE_THEMES[options.theme || 'porcelain'];
  const includeInsights = options.includeMeaning !== false;
  const includeRoman = Boolean(options.includeRoman);
  const [logoImg, coverImg] = await Promise.all([
    loadOfficialLogo(palette.logoVariant),
    loadCoverImage(options.backgroundImageUrl),
  ]);
  const domainLabel = getDomainDisplay(payload);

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

  const maxVerses = options.maxVerses ?? 80;
  const verses = sourceVerses.slice(0, maxVerses);
  const docTitle = payload.fullDocumentTitle || payload.scriptureName || payload.title;
  const subtitle = [payload.subtitle, payload.author].filter(Boolean).join(' • ') || undefined;
  const studyLegend = [
    `कुल ${verses.length} पद/श्लोक`,
    includeRoman ? 'रोमन उच्चारण' : null,
    includeInsights ? 'भावार्थ सहित' : 'मूल पाठ',
  ]
    .filter(Boolean)
    .join(' • ');

  const cardX = PDF_CARD_PAD;
  const cardY = PDF_CARD_PAD;
  const cardW = PDF_W - PDF_CARD_PAD * 2;
  const cardH = PDF_H - PDF_CARD_PAD * 2;
  const leftX = cardX + 54;
  const rightEdgeX = cardX + cardW - 54;
  const contentW = cardW - 108;
  const footerY = cardY + cardH - 46;
  const maxY = footerY - 48;
  const firstPageStartY = cardY + 46 + (coverImg ? 124 : 114) + 34;
  const nextPageStartY = cardY + 46 + 56;
  const cx = PDF_W / 2;

  const pdfVerseFontSize = 27;
  const pdfVerseLineH = 44;
  const pdfRomanFontSize = 16.5;
  const pdfRomanLineH = 26;
  const pdfMeaningFontSize = 20;
  const pdfMeaningLineH = 31;
  const pdfGlossaryFontSize = 16;
  const pdfGlossaryLineH = 24;

  // Tiny probe canvas for exact font measurement without allocating full A4 bitmaps
  const probeCanvas = document.createElement('canvas');
  probeCanvas.width = 16;
  probeCanvas.height = 16;
  const probeCtx = probeCanvas.getContext('2d')!;

  const pagesOps: PdfDrawOp[][] = [[]];
  let currentOps = pagesOps[0];
  let y = firstPageStartY;

  const pushPage = () => {
    currentOps = [];
    pagesOps.push(currentOps);
    y = nextPageStartY;
  };

  for (let idx = 0; idx < verses.length; idx++) {
    const entry = verses[idx];
    probeCtx.font = `600 ${pdfVerseFontSize}px ${LAILA_FAMILY}`;
    const wrappedLines = wrapTextLines(probeCtx, entry.lines, contentW - 48);

    probeCtx.font = `italic 500 ${pdfRomanFontSize}px ${LAILA_FAMILY}`;
    const rawRoman = includeRoman
      ? entry.lines.map((l) => transliterateDevanagari(l)).filter(Boolean)
      : [];
    const wrappedRoman = rawRoman.length > 0 ? wrapTextLines(probeCtx, rawRoman, contentW - 56) : [];

    const studyData = buildVerseStudyData(
      probeCtx,
      entry.lines,
      entry.meaning,
      contentW - 52,
      `400 ${pdfMeaningFontSize}px ${LAILA_FAMILY}`,
      `500 ${pdfGlossaryFontSize}px ${LAILA_FAMILY}`,
      includeInsights
    );
    const studyBoxH = measureStudyCardHeight(studyData, pdfMeaningLineH, pdfGlossaryLineH);

    const verseBodyH = measureCoupletVerseHeight(wrappedLines, pdfVerseLineH);
    const blockHeight =
      34 + verseBodyH + (wrappedRoman.length > 0 ? wrappedRoman.length * pdfRomanLineH + 14 : 0) + (studyBoxH > 0 ? 12 + studyBoxH : 0) + 26;

    if (y > (pagesOps.length === 1 ? firstPageStartY : nextPageStartY) && y + blockHeight > maxY) {
      pushPage();
    }

    currentOps.push({
      type: 'badge',
      y,
      badgeLabel: entry.verseLabel || `॥ क्रम ${idx + 1} ॥`,
      raga: payload.raga,
    });
    y += 38;

    for (let i = 0; i < wrappedLines.length; i++) {
      if (y > maxY) pushPage();
      currentOps.push({ type: 'verseLine', y, text: wrappedLines[i] });
      y += pdfVerseLineH;
      if (wrappedLines.length >= 4 && i % 2 === 1 && i < wrappedLines.length - 1) {
        y += 10;
      }
    }

    if (wrappedRoman.length > 0) {
      y += 2;
      for (const rLine of wrappedRoman) {
        if (y > maxY) pushPage();
        currentOps.push({ type: 'romanLine', y, text: rLine });
        y += pdfRomanLineH;
      }
    }

    if (studyBoxH > 0) {
      y += 8;
      if (y + studyBoxH > maxY && y > (pagesOps.length === 1 ? firstPageStartY : nextPageStartY)) {
        pushPage();
      }
      if (y + studyBoxH <= maxY + 24) {
        currentOps.push({ type: 'studyCard', y, h: studyBoxH, studyData });
        y += studyBoxH + 12;
      } else {
        for (const mLine of studyData.meaningLines) {
          if (y > maxY) pushPage();
          currentOps.push({ type: 'meaningLine', y, text: mLine });
          y += pdfMeaningLineH;
        }
      }
    }

    y += 12;
    currentOps.push({ type: 'rule', y });
    y += 24;
  }

  probeCanvas.width = 0;
  probeCanvas.height = 0;

  // Pass 2: Recycle ONE single A4 canvas page-by-page (<6 MB total VRAM regardless of page count)
  const masterTemplate = buildA4MasterCanvas(palette, logoImg);
  const workCanvas = document.createElement('canvas');
  workCanvas.width = PDF_W;
  workCanvas.height = PDF_H;
  const ctx = workCanvas.getContext('2d')!;
  const totalPages = pagesOps.length;
  const jpegPages: Array<{ jpegBytes: Uint8Array; width: number; height: number }> = [];
  let firstPageDataUrl = '';

  try {
    for (let pIdx = 0; pIdx < totalPages; pIdx++) {
      paintA4PageShell(
        ctx,
        masterTemplate,
        palette,
        logoImg,
        pIdx === 0 ? coverImg : null,
        docTitle,
        subtitle,
        domainLabel,
        pIdx === 0,
        studyLegend
      );

      for (const op of pagesOps[pIdx]) {
        if (op.type === 'badge') {
          ctx.font = `700 15.5px ${LAILA_FAMILY}`;
          const badgeW = Math.min(contentW - 100, ctx.measureText(op.badgeLabel).width + 28);
          drawRoundedRect(ctx, leftX, op.y - 14, badgeW, 28, 14);
          ctx.fillStyle = palette.pillSurface;
          ctx.fill();
          ctx.strokeStyle = palette.innerRule;
          ctx.lineWidth = 1;
          ctx.stroke();

          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = palette.titleColor;
          ctx.fillText(op.badgeLabel, leftX + badgeW / 2, op.y + 1);

          if (op.raga) {
            ctx.textAlign = 'right';
            ctx.font = `500 14.5px ${LAILA_FAMILY}`;
            ctx.fillStyle = palette.footerText;
            ctx.fillText(`राग ${op.raga}`, leftX + contentW, op.y + 1);
          }
        } else if (op.type === 'verseLine') {
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = `600 ${pdfVerseFontSize}px ${LAILA_FAMILY}`;
          ctx.fillStyle = palette.verseColor;
          ctx.fillText(op.text, cx, op.y);
        } else if (op.type === 'romanLine') {
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = `italic 500 ${pdfRomanFontSize}px ${LAILA_FAMILY}`;
          ctx.fillStyle = palette.subtitleColor;
          ctx.fillText(op.text, cx, op.y);
        } else if (op.type === 'studyCard') {
          drawStudyComprehensionCard(ctx, leftX, op.y, contentW, op.h, palette, op.studyData, {
            meaningFont: `400 ${pdfMeaningFontSize}px ${LAILA_FAMILY}`,
            meaningLineH: pdfMeaningLineH,
            glossaryFont: `500 ${pdfGlossaryFontSize}px ${LAILA_FAMILY}`,
            glossaryLineH: pdfGlossaryLineH,
            kickerSize: 16,
            radius: 14,
          });
        } else if (op.type === 'meaningLine') {
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.font = `400 ${pdfMeaningFontSize}px ${LAILA_FAMILY}`;
          ctx.fillStyle = palette.meaningColor;
          ctx.fillText(op.text, leftX + 14, op.y);
        } else if (op.type === 'rule') {
          drawOrnamentalRule(ctx, cx, op.y, 80, palette.dividerColor);
        }
      }

      // Stamp exact page number
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.font = `600 15px ${LAILA_FAMILY}`;
      ctx.fillStyle = palette.subtitleColor;
      ctx.fillText(`पृष्ठ ${pIdx + 1} / ${totalPages}`, rightEdgeX, footerY);

      if (pIdx === 0) {
        firstPageDataUrl = workCanvas.toDataURL('image/jpeg', 0.84);
      }

      const blob = await new Promise<Blob>((resolve, reject) => {
        workCanvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Failed to render PDF page'))),
          'image/jpeg',
          0.86
        );
      });
      const buf = new Uint8Array(await blob.arrayBuffer());
      jpegPages.push({ jpegBytes: buf, width: PDF_W, height: PDF_H });
      options.onProgress?.(pIdx + 1, totalPages);

      if (pIdx < totalPages - 1) {
        await yieldControl();
      }
    }

    return {
      blob: buildPdfFromJpegs(jpegPages),
      pageCount: jpegPages.length,
      includedVerses: verses.length,
      firstPageDataUrl,
    };
  } finally {
    // Zero out canvas dimensions immediately to reclaim GPU VRAM
    workCanvas.width = 0;
    workCanvas.height = 0;
    masterTemplate.width = 0;
    masterTemplate.height = 0;
  }
}
