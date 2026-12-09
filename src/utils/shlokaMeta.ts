/**
 * Deterministic Shloka Title, Hook & SEO Metadata Helpers.
 * Shared across Edge SSR (functions/[[path]].ts), client reader (MahagranthReader.tsx),
 * and build scripts to ensure 100% SSR <-> Client title/H1 parity.
 */

const SPEAKER_ONLY_LINE_RE =
  /^[\u0900-\u097F\s]{2,52}(?:उवाच|ऊचुः|ऊचु:)\s*(?:[।॥|:\-–—\d०-९.\s]*)$/u;

const META_NOISE_LINE_RE =
  /^(?:\d+\s*chapter|श्रीमद्भागवतपुराणम्\/.*|\(\s*[^)]{2,30}\s*\)|ॐ\s*नमश्चण्डिकायै|ध्यान)$/iu;

const INLINE_SPEAKER_PREFIX_RE =
  /^(?:धृतराष्ट्र|सञ्जय|संजय|श्रीभगवानुवाच|श्रीभगवान्\s*उवाच|अर्जुन\s*उवाच|सूत\s*उवाच|श्रीशुक\s*उवाच|शुक\s*उवाच|नारद\s*उवाच|सैरन्ध्रि\s*उवाच|उत्तरोवाच|कुन्त्युवाच|राजोवाच|देव्युवाच|ऋषिरुवाच|ऋषय\s*ऊचुः)\s*(?:उवाच)?\s*[:ः\-—–।॥\d०-९]*\s*/iu;

/**
 * Extracts a clean, meaningful opening-verse hook (Pratham Pada) from Devanagari shloka lines.
 * Skips standalone speaker lines like "धृतराष्ट्र उवाच" and Chhanda/metadata tags so the actual shloka content leads <title> and <h1>.
 */
export function extractShlokaHook(
  linesDevanagari: string[] | undefined,
  fallbackTitle: string,
  maxLen = 62
): string {
  const lines = (linesDevanagari || [])
    .map((l) => String(l || '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  let chosen = '';
  for (const line of lines) {
    if (SPEAKER_ONLY_LINE_RE.test(line) || META_NOISE_LINE_RE.test(line)) continue;
    const stripped = line.replace(INLINE_SPEAKER_PREFIX_RE, '').trim();
    if (stripped.length >= 6 && !META_NOISE_LINE_RE.test(stripped)) {
      chosen = stripped;
      break;
    }
  }

  if (!chosen && lines.length > 0) {
    chosen = lines[0];
  }

  if (!chosen) {
    return String(fallbackTitle || 'पावन श्लोक').trim();
  }

  // Remove trailing dandas and Devanagari/ASCII verse numerals (e.g., "॥१॥", "। 12 |")
  chosen = chosen
    .replace(/[।॥|]+\s*[\d०-९.\-–]+\s*[।॥|]*\s*$/g, '')
    .replace(/[।॥|]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (chosen.length <= maxLen) {
    return chosen || String(fallbackTitle || 'पावन श्लोक').trim();
  }

  const sliced = chosen.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(' ');
  const cleanCut = lastSpace > 24 ? sliced.slice(0, lastSpace) : sliced;
  return `${cleanCut.trim()}…`;
}

const RAMAYANA_KAND_NUMS: Record<string, string> = {
  'bal-kand': '1',
  'ayodhya-kand': '2',
  'aranya-kand': '3',
  'kishkindha-kand': '4',
  'sundar-kand': '5',
  'yuddha-kand': '6',
  'lanka-kand': '6',
  'uttar-kand': '7',
};

/**
 * Extracts numeric chapter reference label:
 * - "skandh-10-adhyay-65" -> "10.65" (so Shloka 3 becomes "10.65.3", NOT "10.3")
 * - "bal-kand-sarga-1" -> "1.1" (so Shloka 1 becomes "1.1.1")
 * - "adhyay-1" -> "1" (so Shloka 1 becomes "1.1")
 */
export function extractChapterRefNumber(chapterId: string): string {
  const clean = String(chapterId || '').trim().toLowerCase();
  const skAdMatch = clean.match(/skandh[-_](\d+)[-_]adhyay[-_](\d+)/);
  if (skAdMatch) return `${skAdMatch[1]}.${skAdMatch[2]}`;

  const kandSargaMatch = clean.match(/^([a-z-]+-kand)[-_]sarga[-_](\d+)/);
  if (kandSargaMatch && RAMAYANA_KAND_NUMS[kandSargaMatch[1]]) {
    return `${RAMAYANA_KAND_NUMS[kandSargaMatch[1]]}.${kandSargaMatch[2]}`;
  }

  const m = clean.match(/(?:adhyay|sarga)[-_](\d+)/) || clean.match(/(\d+)$/);
  return m ? m[1] : '';
}

export interface ShlokaSeoMeta {
  hook: string;
  refLabel: string;
  h1Title: string;
  metaTitle: string;
  metaDescription: string;
}

/**
 * Builds deterministic SEO <title>, <h1>, and <meta description> for an individual shloka page.
 */
export function buildShlokaSeoMeta(params: {
  epicId: string;
  epicName: string;
  epicAuthor: string;
  chapterId: string;
  chapterName: string;
  verseNumber: number | string;
  linesDevanagari?: string[];
  linesEnglish?: string[];
  fallbackTitle: string;
}): ShlokaSeoMeta {
  const {
    epicId,
    epicName,
    epicAuthor,
    chapterId,
    chapterName,
    verseNumber,
    linesDevanagari,
    linesEnglish,
    fallbackTitle,
  } = params;

  const hook = extractShlokaHook(linesDevanagari, fallbackTitle);
  const chNum = extractChapterRefNumber(chapterId);
  const vNumStr = String(verseNumber || '1').trim();
  const unitLabel = epicId === 'ramcharitmanas' ? 'दोहा/चौपाई' : 'श्लोक';
  const refLabel = chNum ? `${chNum}.${vNumStr}` : `${unitLabel} ${vNumStr}`;

  const cleanChapterShort = String(chapterName || chapterId)
    .replace(/\s*\([^)]*श्लोक[^)]*\)/g, '')
    .trim();

  const h1Title = `${hook} — ${epicName} ${refLabel}`;
  const metaTitle = `${hook} — ${epicName} ${refLabel} | ${cleanChapterShort} | वृन्दोपनिषद्`;

  const fullOpening = (linesDevanagari || []).slice(0, 2).join(' ').replace(/\s+/g, ' ').trim();
  const englishSnippet = (linesEnglish || []).slice(0, 1).join(' ').replace(/\s+/g, ' ').trim();
  const metaDescription = fullOpening
    ? `«${fullOpening}» ${epicName} (${cleanChapterShort}, ${unitLabel} ${vNumStr}) का मूल संस्कृत पाठ${englishSnippet ? ` व अर्थ: ${englishSnippet.slice(0, 110)}` : ', रोमन उच्चारण एवं भावार्थ'}। प्रणेता: ${epicAuthor}।`
    : `${epicName}, ${cleanChapterShort}, ${unitLabel} ${vNumStr} का संपूर्ण मूल पाठ, उच्चारण एवं भावार्थ। प्रणेता: ${epicAuthor}।`;

  return {
    hook,
    refLabel,
    h1Title,
    metaTitle,
    metaDescription,
  };
}
