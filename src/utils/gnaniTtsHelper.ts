import type { SacredPad } from '../types/devotional';
import { extractPurePadaTitle } from './padaTitle';

export const MAX_GNANI_TTS_CHARS = 850;
export const DEFAULT_GNANI_MODEL = 'timbre-v3.0';
export const DEFAULT_GNANI_VOICE = 'Shivani';
export const FALLBACK_GNANI_MODEL = 'timbre-v2.5';
export const FALLBACK_GNANI_VOICE = 'Nalini';

const METER_ONLY_RE =
  /^[\s*•\-–—।॥]*(?:दोहा|चौपाई|सोरठा|छन्द|छंद|श्लोक|सवैया|कवित्त|पद|श्री\s*नित्य\s*निकुञ्ज\s*रस\s*वाणी)[\s।॥:：\-–—]*$/u;

const CITATION_TAIL_RE =
  /^(?:[-–—•*]\s*.*|(?:गोस्वामी|श्री|महाप्रभु|स्वामी|महर्षि)?\s*[ऀ-ॿ\s]{2,40},\s*[ऀ-ॿ\sA-Za-z0-9\-().]{3,50}\(\s*[०-९\d]+(?:\.[०-९\d]+)?\s*\)\s*)$/u;

function cleanVerseLineForSpeech(raw: string): string {
  return String(raw || '')
    .replace(/\|\|\s*[०-९\d]+\s*\|\|/g, '')
    .replace(/॥\s*[०-९\d]+\s*॥/g, '')
    .replace(/\[\s*[०-९\d]+\s*\]/g, '')
    .replace(/^[•\-–—*]+\s*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isAttributionLine(line: string, author?: string): boolean {
  if (!line) return true;
  if (METER_ONLY_RE.test(line)) return true;
  if (/^[-–—•*]/.test(line.trim())) return true;
  if (CITATION_TAIL_RE.test(line)) return true;
  if (author && author.trim().length >= 4) {
    const cleanAuthor = author.replace(/^(श्री|स्वामी|गोस्वामी|महर्षि)\s*/u, '').trim();
    if (cleanAuthor && line.includes(cleanAuthor) && (line.includes(',') || /\(\d+/.test(line) || line.length <= author.length + 28)) {
      return true;
    }
  }
  return false;
}

/**
 * Extracts ONLY the clean core Devanagari verse text shown in the reading view,
 * excluding UI banners, repeated titles, Roman IAST, English meanings, verse numerals,
 * and author colophon citations so Gnani TTS tokens are never wasted.
 */
export function extractMainSpeakableVerseLines(pad: SacredPad): string[] {
  const rawLines: string[] = [];
  if (Array.isArray(pad.verses)) {
    for (const v of pad.verses) {
      if (Array.isArray(v?.linesDevanagari)) {
        for (const l of v.linesDevanagari) {
          const rawStr = String(l || '').trim();
          if (!rawStr) continue;
          if (/^[-–—•]/.test(rawStr)) continue;
          const cleaned = cleanVerseLineForSpeech(rawStr);
          if (cleaned) rawLines.push(cleaned);
        }
      }
    }
  }

  // Strip trailing citation/attribution lines only if real verse lines exist before them
  let verseLines = [...rawLines];
  while (verseLines.length > 1 && isAttributionLine(verseLines[verseLines.length - 1], pad.author)) {
    verseLines.pop();
  }
  verseLines = verseLines.filter((l) => !METER_ONLY_RE.test(l));

  if (verseLines.length === 0) {
    const pureTitle = cleanVerseLineForSpeech(extractPurePadaTitle(pad.titleDevanagari).title);
    return pureTitle ? [pureTitle] : [];
  }

  return verseLines;
}

export function extractMainSpeakableVerseText(pad: SacredPad, maxChars = MAX_GNANI_TTS_CHARS): string {
  const lines = extractMainSpeakableVerseLines(pad);
  if (lines.length === 0) return '';

  const joined = lines
    .map((line) => (/[।॥?!]$/.test(line) ? line : `${line}।`))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (joined.length <= maxChars) return joined;

  // Safe boundary cut at last complete sentence/verse ending to respect 1k token ceiling
  const slice = joined.slice(0, maxChars);
  const lastStop = Math.max(slice.lastIndexOf('॥'), slice.lastIndexOf('।'), slice.lastIndexOf(' '));
  return (lastStop > maxChars * 0.5 ? slice.slice(0, lastStop + 1) : slice).trim();
}

export async function computeTtsCacheHash(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .slice(0, 16)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let h = 2166136261;
  for (let i = 0; i < data.length; i++) {
    h ^= data[i];
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}
