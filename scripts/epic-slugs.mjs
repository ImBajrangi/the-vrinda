/**
 * Vrindopnisad 2.0 - Epic Chapter Slug Transliteration Utility
 * Maps Devanagari Kand names, numerals, and terms to clean, SEO-optimized Hinglish slugs.
 * Eliminates percent-encoded URLs (%E0%A4...) for Valmiki Ramayana, Ramcharitmanas, Bhagavatam, Gita, Durga Saptashati.
 */

export const DEV_DIGITS_MAP = {
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4',
  '५': '5', '६': '6', '७': '7', '८': '8', '९': '9'
};

export function toAsciiDigits(str) {
  return str.replace(/[०-९]/g, (d) => DEV_DIGITS_MAP[d] || d);
}

export const KAND_SLUG_MAP = {
  'बालकाण्ड': 'bal-kand',
  'अयोध्याकाण्ड': 'ayodhya-kand',
  'अरण्यकाण्ड': 'aranya-kand',
  'किष्किन्धाकाण्ड': 'kishkindha-kand',
  'किष्किंधाकाण्ड': 'kishkindha-kand',
  'सुन्दरकाण्ड': 'sundar-kand',
  'सुंदरकाण्ड': 'sundar-kand',
  'युद्धकाण्ड': 'yuddha-kand',
  'लंकाकाण्ड': 'lanka-kand',
  'उत्तरकाण्ड': 'uttar-kand',
};

export const REVERSE_KAND_MAP = {
  'bal-kand': 'बालकाण्ड',
  'ayodhya-kand': 'अयोध्याकाण्ड',
  'aranya-kand': 'अरण्यकाण्ड',
  'kishkindha-kand': 'किष्किन्धाकाण्ड',
  'sundar-kand': 'सुन्दरकाण्ड',
  'yuddha-kand': 'युद्धकाण्ड',
  'uttar-kand': 'उत्तरकाण्ड',
  'lanka-kand': 'लंकाकाण्ड',
};

export function normalizeEpicChapterSlug(granthaId, chapterId) {
  if (!chapterId) return chapterId;
  let ch = decodeURIComponent(chapterId).trim();
  ch = toAsciiDigits(ch);

  if (granthaId === 'valmiki-ramayana') {
    for (const [kand, slug] of Object.entries(KAND_SLUG_MAP)) {
      if (ch.includes(kand)) {
        ch = ch.replace(kand, slug);
        break;
      }
    }
    ch = ch.replace(/सर्ग/g, 'sarga');
    ch = ch.replace(/[,:：]/g, ' ');
    ch = ch.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    return ch;
  }

  if (granthaId === 'ramcharitmanas') {
    for (const [kand, slug] of Object.entries(KAND_SLUG_MAP)) {
      if (ch.includes(kand)) {
        return slug;
      }
    }
    if (ch.startsWith('kand-')) {
      const rest = ch.replace(/^kand-/, '').toLowerCase();
      for (const slug of Object.values(KAND_SLUG_MAP)) {
        if (rest === slug || rest.replace(/-/g, '') === slug.replace(/-/g, '')) {
          return slug;
        }
      }
      const numMatch = rest.match(/\d+/);
      if (numMatch) {
        const order = ['', 'bal-kand', 'ayodhya-kand', 'aranya-kand', 'kishkindha-kand', 'sundar-kand', 'lanka-kand', 'uttar-kand'];
        const n = parseInt(numMatch[0], 10);
        if (n >= 1 && n <= 7) return order[n];
      }
    }
    const cleanLower = ch.toLowerCase().replace(/[^a-z0-9]/g, '');
    for (const slug of Object.values(KAND_SLUG_MAP)) {
      if (cleanLower === slug.replace(/-/g, '')) {
        return slug;
      }
    }
    return ch.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }

  if (granthaId === 'shrimad-bhagavatam') {
    const skMatch = ch.match(/स्कन्ध\s*(\d+)/i) || ch.match(/skandh[_\-\s]*(\d+)/i);
    const adMatch = ch.match(/अध्याय\s*(\d+)/i) || ch.match(/adhyay[_\-\s]*(\d+)/i);
    if (skMatch && adMatch) {
      return `skandh-${skMatch[1]}-adhyay-${adMatch[1]}`;
    }
    ch = ch.replace(/स्कन्ध/g, 'skandh').replace(/अध्याय/g, 'adhyay');
    return ch.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }

  if (granthaId === 'bhagavad-gita' || granthaId === 'durga-saptashati') {
    const numMatch = ch.match(/(\d+)/);
    if (numMatch) {
      return `adhyay-${numMatch[1]}`;
    }
    ch = ch.replace(/अध्याय/g, 'adhyay');
    return ch.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }

  return ch.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

const SLUG_DEV_TO_ROMAN = {
  अ: 'a', आ: 'aa', इ: 'i', ई: 'ee', उ: 'u', ऊ: 'oo', ऋ: 'ri',
  ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au', अं: 'an', अः: 'ah',
  क: 'ka', ख: 'kha', ग: 'ga', घ: 'gha', ङ: 'nga',
  च: 'cha', छ: 'chha', ज: 'ja', झ: 'jha', ञ: 'nya',
  ट: 'ta', ठ: 'tha', ड: 'da', ढ: 'dha', ण: 'na',
  त: 'ta', थ: 'tha', द: 'da', ध: 'dha', न: 'na',
  प: 'pa', फ: 'pha', ब: 'ba', भ: 'bha', म: 'ma',
  य: 'ya', र: 'ra', ल: 'la', व: 'va', श: 'sha', ष: 'sha',
  स: 'sa', ह: 'ha', ळ: 'la', क्ष: 'ksha', त्र: 'tra', ज्ञ: 'gya',
  'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'ृ': 'ri',
  'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ं': 'n', 'ः': 'h', 'ँ': 'n',
  'ॅ': 'e', 'ॉ': 'o', 'ॐ': 'om',
  'क़': 'qa', 'ख़': 'kha', 'ग़': 'gha', 'ज़': 'za', 'फ़': 'fa', 'ड़': 'da', 'ढ़': 'dha',
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
  'ऽ': '', '।': ' ', '॥': ' ',
};

const SLUG_CONSONANTS = new Set([
  'क', 'ख', 'ग', 'घ', 'ङ', 'च', 'छ', 'ज', 'झ', 'ञ',
  'ट', 'ठ', 'ड', 'ढ', 'ण', 'त', 'थ', 'द', 'ध', 'न',
  'प', 'फ', 'ब', 'भ', 'म', 'य', 'र', 'ल', 'व', 'श',
  'ष', 'स', 'ह', 'ळ', 'क्ष', 'त्र', 'ज्ञ',
  'क़', 'ख़', 'ग़', 'ज़', 'फ़', 'ड़', 'ढ़',
]);

const SLUG_MATRAS = new Set([
  'ा', 'ि', 'ी', 'ु', 'ू', 'ृ', 'े', 'ै', 'ो', 'ौ', 'ॅ', 'ॉ',
]);

const SPEAKER_LINE_RE =
  /^[\u0900-\u097F\s]{2,52}(?:उवाच|ऊचुः|ऊचु:)\s*(?:[।॥|:\-–—\d०-९.\s]*)$/u;

const NOISE_SLUG_LINE_RE =
  /^(?:\d+\s*chapter|श्रीमद्भागवतपुराणम्\/.*|\(\s*[^)]{2,30}\s*\)|ॐ\s*नमश्चण्डिकायै|ध्यान)$/iu;

const INLINE_SPEAKER_RE =
  /^(?:धृतराष्ट्र|सञ्जय|संजय|श्रीभगवानुवाच|श्रीभगवान्\s*उवाच|अर्जुन\s*उवाच|सूत\s*उवाच|श्रीशुक\s*उवाच|शुक\s*उवाच|नारद\s*उवाच|सैरन्ध्रि\s*उवाच|उत्तरोवाच|कुन्त्युवाच|राजोवाच|देव्युवाच|ऋषिरुवाच|ऋषय\s*ऊचुः)\s*(?:उवाच)?\s*[:ः\-—–।॥\d०-९]*\s*/iu;

export function transliterateForSlug(text) {
  if (!text) return '';
  let out = '';
  const chars = Array.from(String(text));
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const next = chars[i + 1] || '';
    const combo = ch + next;
    if (SLUG_DEV_TO_ROMAN[combo] !== undefined) {
      out += SLUG_DEV_TO_ROMAN[combo];
      i++;
      continue;
    }
    if (ch === '्') {
      if (out.endsWith('a')) out = out.slice(0, -1);
      continue;
    }
    const mapped = SLUG_DEV_TO_ROMAN[ch];
    if (mapped !== undefined) {
      out += mapped;
      // Sanskrit keeps inherent 'a' at word boundaries; only replace inherent 'a' before a vowel matra or halant
      if (SLUG_CONSONANTS.has(ch) && (SLUG_MATRAS.has(next) || next === '्') && out.endsWith('a')) {
        out = out.slice(0, -1);
      }
    } else {
      out += ch;
    }
  }
  return out
    .toLowerCase()
    .replace(/['’"`.,।॥]+/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Generates an SEO-friendly, content-first canonical shloka slug:
 * e.g. "chiram-nah-pahi-dasharha-shlok-3" (while keeping pad.id intact for 301 redirects).
 */
export function buildEpicShlokaSlug(epicId, pad, indexInChapter = 0) {
  const vNum = pad?.verseNumber || indexInChapter + 1;
  const rawId = String(pad?.id || '').trim();
  const unitWord = epicId === 'ramcharitmanas' && /doha/i.test(rawId) ? 'doha' : 'shlok';

  const lines = [];
  for (const st of pad?.verses || []) {
    for (const l of st?.linesDevanagari || []) {
      const clean = String(l || '').replace(/\s+/g, ' ').trim();
      if (clean) lines.push(clean);
    }
  }

  let chosen = '';
  for (const l of lines) {
    if (SPEAKER_LINE_RE.test(l) || NOISE_SLUG_LINE_RE.test(l)) continue;
    const stripped = l.replace(INLINE_SPEAKER_RE, '').trim();
    if (stripped.length >= 6 && !NOISE_SLUG_LINE_RE.test(stripped)) {
      chosen = stripped;
      break;
    }
  }
  if (!chosen && lines.length > 0) chosen = lines[0];
  chosen = chosen
    .replace(/[।॥|]+\s*[\d०-९.\-–]+\s*[।॥|]*\s*$/g, '')
    .replace(/[।॥|]+$/g, '')
    .trim();

  let hookAscii = chosen ? transliterateForSlug(chosen) : '';
  const words = hookAscii.split('-').filter(Boolean).slice(0, 5);
  hookAscii = words.join('-');
  if (hookAscii.length > 44) {
    const sliced = hookAscii.slice(0, 44);
    const lastDash = sliced.lastIndexOf('-');
    hookAscii = (lastDash >= 16 ? sliced.slice(0, lastDash) : sliced).replace(/-+$/g, '');
  }

  if (hookAscii && hookAscii.length >= 4) {
    return `${hookAscii}-${unitWord}-${vNum}`;
  }
  return String(pad?.slug || pad?.id || `${epicId}-${unitWord}-${vNum}`).trim();
}
