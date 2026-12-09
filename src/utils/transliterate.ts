/**
 * Fast client-side Devanagari to Hinglish / Roman Transliteration Utility.
 * Preserves inherent 'a' vowels before anusvara (ं), visarga (ः), and chandrabindu (ँ),
 * applies schwa-deletion strictly on vowel matras/halant/word-ends, and exposes shared
 * display-hygiene filters for verse & transliteration rendering.
 */

const DEVANAGARI_TO_HINGLISH: Record<string, string> = {
  'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo', 'ऋ': 'ri',
  'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'अं': 'an', 'अः': 'ah',
  'क': 'ka', 'ख': 'kha', 'ग': 'ga', 'घ': 'gha', 'ङ': 'nga',
  'च': 'cha', 'छ': 'chha', 'ज': 'ja', 'झ': 'jha', 'ञ': 'nya',
  'ट': 'ta', 'ठ': 'tha', 'ड': 'da', 'ढ': 'dha', 'ण': 'na',
  'त': 'ta', 'थ': 'tha', 'द': 'da', 'ध': 'dha', 'न': 'na',
  'प': 'pa', 'फ': 'pha', 'ब': 'ba', 'भ': 'bha', 'म': 'ma',
  'य': 'ya', 'र': 'ra', 'ल': 'la', 'व': 'va', 'श': 'sha', 'ष': 'sha',
  'स': 'sa', 'ह': 'ha', 'ळ': 'la', 'क्ष': 'ksha', 'त्र': 'tra', 'ज्ञ': 'gya',
  'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'ृ': 'ri',
  'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ं': 'n', 'ः': 'h', 'ँ': 'n',
  'ॅ': 'e', 'ॉ': 'o', 'ऽ': "'",
  'क़': 'qa', 'ख़': 'kha', 'ग़': 'gha', 'ज़': 'za', 'फ़': 'fa', 'ड़': 'da', 'ढ़': 'dha',
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
  '।': '|', '॥': '||'
};

const CONSONANTS = new Set([
  'क', 'ख', 'ग', 'घ', 'ङ', 'च', 'छ', 'ज', 'झ', 'ञ',
  'ट', 'ठ', 'ड', 'ढ', 'ण', 'त', 'थ', 'द', 'ध', 'न',
  'प', 'फ', 'ब', 'भ', 'म', 'य', 'र', 'ल', 'व', 'श',
  'ष', 'स', 'ह', 'ळ', 'क्ष', 'त्र', 'ज्ञ',
  'क़', 'ख़', 'ग़', 'ज़', 'फ़', 'ड़', 'ढ़'
]);

/** Only true vowel signs replace the inherent consonant 'a'; ं / ः / ँ keep it intact. */
const VOWEL_MATRAS = new Set([
  'ा', 'ि', 'ी', 'ु', 'ू', 'ृ', 'े', 'ै', 'ो', 'ौ', 'ॅ', 'ॉ'
]);

const MODIFIERS = new Set(['ं', 'ः', 'ँ']);
const LABIALS = new Set(['प', 'फ', 'ब', 'भ', 'म']);

function isPunctOrSpaceBoundary(ch: string): boolean {
  return (
    ch === '' ||
    ch === ' ' ||
    ch === '\n' ||
    ch === '\t' ||
    ch === '।' ||
    ch === '॥' ||
    ch === ',' ||
    ch === '.' ||
    ch === ';' ||
    ch === ':' ||
    ch === '?' ||
    ch === '!' ||
    ch === '"' ||
    ch === "'" ||
    ch === ')' ||
    ch === ']'
  );
}

export function transliterateDevanagari(text: string): string {
  if (!text) return '';
  let result = '';
  const chars = Array.from(text);

  for (let i = 0; i < chars.length; i++) {
    const char = chars[i];
    const nextChar = chars[i + 1] || '';

    const nuqtaCombo = char + nextChar;
    if (DEVANAGARI_TO_HINGLISH[nuqtaCombo] !== undefined) {
      result += DEVANAGARI_TO_HINGLISH[nuqtaCombo];
      i++;
      continue;
    }

    if (char === '्') {
      if (result.endsWith('a')) {
        result = result.slice(0, -1);
      }
      continue;
    }

    if (char === 'ं') {
      // Anusvara at word end or before labials renders as 'm' (पुण्यं -> punyam, संशयः -> sanshayah)
      result += isPunctOrSpaceBoundary(nextChar) || LABIALS.has(nextChar) ? 'm' : 'n';
      continue;
    }

    if (MODIFIERS.has(char)) {
      result += DEVANAGARI_TO_HINGLISH[char];
      continue;
    }

    const mapped = DEVANAGARI_TO_HINGLISH[char];
    if (mapped !== undefined) {
      if (char === '।' || char === '॥') {
        result += (result.endsWith(' ') || result.length === 0 ? '' : ' ') + mapped + ' ';
        continue;
      }
      result += mapped;

      if (CONSONANTS.has(char)) {
        const nextHasVowelMatra = VOWEL_MATRAS.has(nextChar);
        const nextIsHalant = nextChar === '्';
        const nextIsWordEnd = isPunctOrSpaceBoundary(nextChar);
        const prevChar = i > 0 ? chars[i - 1] : '';
        const prevWasHalant = prevChar === '्';

        // Strip trailing inherent 'a' on non-Sanskrit word-final consonants (except conjunct tails like मद्भक्त or standalone single syllables)
        if (nextHasVowelMatra || nextIsHalant || (nextIsWordEnd && !prevWasHalant && result.length > 2)) {
          if (result.endsWith('a')) {
            result = result.slice(0, -1);
          }
        }
      }
    } else {
      result += char;
    }
  }

  return result
    .replace(/\s+/g, ' ')
    .trim();
}

const SCRAPED_GLOSSARY_LINE_RE = /\([A-Za-z0-9.~]+\)\s*=|^\s*[;:,.\-=]+\s*$/;

/** Returns true when a line is a raw scraped SanskritDocuments ITRANS dictionary gloss or stray semicolon stub. */
export function isScrapedGlossaryNoise(line: string): boolean {
  const s = String(line || '').trim();
  if (!s) return true;
  if (SCRAPED_GLOSSARY_LINE_RE.test(s)) return true;
  if (/^अर्थ\s*:\s*$/i.test(s)) return true;
  return false;
}

/** Filters scraped dictionary/footnote residue from verse lines at render time as defense-in-depth. */
export function cleanVerseDisplayLines(lines: string[]): string[] {
  if (!Array.isArray(lines) || lines.length === 0) return [];
  const filtered: string[] = [];
  for (const raw of lines) {
    let s = String(raw || '').trim();
    if (!s || isScrapedGlossaryNoise(s)) continue;
    s = s
      .replace(/(?:॥|।)\s*\[([0-9०-९]+)\]\s*$/u, ' ॥$1॥')
      .replace(/\s*\[[0-9०-९]+\]\s*$/u, '')
      .replace(/\s*अर्थ\s*:\s*$/u, '')
      .trim();
    if (s && !isScrapedGlossaryNoise(s)) {
      filtered.push(s);
    }
  }
  return filtered.length > 0 ? filtered : lines;
}

import { safeDecodeDeep, stripSaintHonorifics, compactSaintKey } from './saintSlug';
export { safeDecodeDeep, stripSaintHonorifics, compactSaintKey };

/**
 * Produces a clean lowercase ASCII SEO slug from any Devanagari or mixed input.
 */
export function toAsciiSlug(text: string): string {
  const decoded = safeDecodeDeep(text).trim();
  if (!decoded) return 'rasik-sant';
  const asciiSource = /[\u0900-\u097F]/.test(decoded) ? transliterateDevanagari(decoded) : decoded;
  const slug = asciiSource
    .toLowerCase()
    .replace(/['’"`.,।॥|]+/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'rasik-sant';
}
