/**
 * Deterministic Cross-Script Devanagari <-> Roman/Hinglish Phonetic & Token Engine.
 * Zero hardcoded phrase tables: normalizes anusvara/nasals, Vedic accents, Sanskrit compound
 * sub-shingles, and Roman/Hinglish consonant-vowel skeletons uniformly across build & runtime.
 */

export const DOC_TYPE_PRIORITY: Record<string, number> = {
  b: 100, // Biography
  l: 98,  // Sacred Place
  r: 97,  // Ritual / Stotra / Chalisa
  k: 96,  // Story / Katha
  d: 94,  // Topical Guide
  w: 92,  // Glossary Term
  g: 90,  // Grantha
  s: 88,  // Saint
  c: 82,  // Epic Chapter
  p: 76,  // Canonical Rasik Pad
  e: 64,  // Individual Epic Verse
};

const NASAL_CONSONANTS_TO_ANUSVARA = /([\u0919\u091E\u0923\u0928\u092E])\u094D(?=[\u0915-\u0939])/g;

const IAST_CHAR_MAP: Record<string, string> = {
  ā: 'a',
  ī: 'i',
  ū: 'u',
  ṛ: 'ri',
  ṝ: 'ri',
  ḷ: 'li',
  ḹ: 'li',
  ś: 'sh',
  ṣ: 'sh',
  ñ: 'n',
  ṇ: 'n',
  ṭ: 't',
  ḍ: 'd',
  ṅ: 'n',
  ṁ: 'n',
  ṃ: 'n',
  ḥ: 'h',
  '०': '0',
  '१': '1',
  '२': '2',
  '३': '3',
  '४': '4',
  '५': '5',
  '६': '6',
  '७': '7',
  '८': '8',
  '९': '9',
};

const IAST_OR_DIGIT_RE = /[āīūṛṝḷḹśṣñṇṭḍṅṁṃḥ०-९]/g;

/**
 * Normalizes Devanagari, IAST diacritics, numerals, and special punctuation for unified lexical matching:
 * - Unifies IAST (`rādhā` -> `radha`, `kṛṣṇa` -> `krishna`, `śrī` -> `shri`) & Devanagari numerals (`१` -> `1`)
 * - Unifies chandrabindu/nasal conjuncts (`वृन्दावन` == `वृंदावन`, `सङ्गो` == `संगो`, `सम्पूर्ण` == `संपूर्ण`)
 * - Removes nukta, Vedic swaras, zero-width joiners, and punctuation noise
 */
export function normalizeSearchText(input: string): string {
  if (!input) return '';
  return String(input)
    .normalize('NFC')
    .toLowerCase()
    .replace(IAST_OR_DIGIT_RE, (ch) => IAST_CHAR_MAP[ch] ?? ch)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // Strip any residual Latin combining diacritics while preserving Devanagari marks
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF\u0951-\u0954]/g, '') // Vedic pitch & ZWJ
    .replace(/\u093C/g, '') // nukta
    .replace(/\u0901/g, '\u0902') // chandrabindu -> anusvara
    .replace(NASAL_CONSONANTS_TO_ANUSVARA, '\u0902') // ङ्/ञ्/ण्/न्/म् + हलन्त -> ं
    .replace(/[\u0964\u0965\|।॥.,;:!?'"‘’“”()\[\]{}\/\\–—\-_*•·…~@#%^&+=<>]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const PHONETIC_DEV_MAP: Record<string, string> = {
  अ: 'a', आ: 'a', इ: 'i', ई: 'i', उ: 'u', ऊ: 'u', ऋ: 'ri', ॠ: 'ri',
  ए: 'e', ऐ: 'e', ओ: 'o', औ: 'o',
  'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'ृ': 'ri',
  'े': 'e', 'ै': 'e', 'ो': 'o', 'ौ': 'o',
  'ं': 'n', 'ँ': 'n', 'ः': 'h', '्': '', 'ऽ': '',
  क: 'k', ख: 'kh', ग: 'g', घ: 'gh', ङ: 'n',
  च: 'ch', छ: 'ch', ज: 'j', झ: 'jh', ञ: 'n',
  ट: 't', ठ: 'th', ड: 'd', ढ: 'dh', ण: 'n',
  त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n',
  प: 'p', फ: 'ph', ब: 'b', भ: 'bh', म: 'm',
  य: 'y', र: 'r', ल: 'l', व: 'v', श: 'sh', ष: 'sh', स: 's', ह: 'h',
  क़: 'k', ख़: 'kh', ग़: 'g', ज़: 'j', ड़: 'r', ढ़: 'rh', फ़: 'ph', य़: 'y',
};

const VOWEL_OR_HALANT_OR_SPACE = new Set([
  'ा', 'ि', 'ी', 'ु', 'ू', 'ृ', 'े', 'ै', 'ो', 'ौ', 'ं', 'ँ', 'ः', '्', ' ',
]);

/**
 * Converts mixed Devanagari / IAST / Hinglish text into an invariant phonetic Latin representation.
 * Both `वृन्दावन` and `brindavan` / `vrindavan`, `क्रीडतो` and `kridato`, `यत्राभङ्ग` and `yatrabhang`
 * collapse cleanly into compatible consonant skeletons.
 */
export function toPhoneticLatin(input: string): string {
  if (!input) return '';
  const norm = normalizeSearchText(input);
  let out = '';
  const chars = Array.from(norm);
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    // Treat Devanagari conjunct `ज्ञ` (`ज + ् + ञ`) as `gy` for natural Hinglish queries (`ज्ञान` <-> `gyan`)
    if (ch === 'ज' && chars[i + 1] === '्' && chars[i + 2] === 'ञ') {
      out += 'gy';
      const after = chars[i + 3];
      if (after && !VOWEL_OR_HALANT_OR_SPACE.has(after)) {
        out += 'a';
      }
      i += 2;
      continue;
    }
    const mapped = PHONETIC_DEV_MAP[ch];
    if (mapped !== undefined) {
      out += mapped;
      const isConsonant = ch >= 'क' && ch <= 'ह';
      if (isConsonant) {
        const next = chars[i + 1];
        if (next && !VOWEL_OR_HALANT_OR_SPACE.has(next)) {
          out += 'a';
        }
      }
    } else if (/[a-z0-9\s]/.test(ch)) {
      out += ch;
    } else {
      out += ' ';
    }
  }
  return out
    .replace(/aa+/g, 'a')
    .replace(/ee+|ii+/g, 'i')
    .replace(/oo+|uu+/g, 'u')
    .replace(/ru/g, 'ri')
    .replace(/jn/g, 'gy')
    .replace(/au/g, 'o')
    .replace(/ai/g, 'e')
    .replace(/ph/g, 'f')
    .replace(/w/g, 'v')
    .replace(/z/g, 'j')
    .replace(/x/g, 'ksh')
    .replace(/ks/g, 'ksh')
    .replace(/\b([a-z]{3,})a\b/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Generates common Braj/Hinglish orthographic query spelling variants
 * (`b<->v`, `s<->sh`, `ri<->ru`, `gy<->jn`) to broaden shard lookups without index rebuilds.
 */
export function expandQueryPhoneticVariants(query: string): string[] {
  const basePhon = toPhoneticLatin(query);
  if (!basePhon) return [];
  const variants = new Set<string>([basePhon]);

  // Swap common v/b and sh/s phonetic alternations per query word
  const words = basePhon.split(' ').filter(Boolean);
  for (const w of words) {
    if (w.startsWith('b')) variants.add('v' + w.slice(1));
    if (w.startsWith('v')) variants.add('b' + w.slice(1));
    if (w.includes('v')) variants.add(w.replace(/v/g, 'b'));
    if (w.includes('b')) variants.add(w.replace(/b/g, 'v'));
    if (w.includes('sh')) variants.add(w.replace(/sh/g, 's'));
    else if (w.includes('s')) variants.add(w.replace(/\bs/g, 'sh'));
  }

  return Array.from(variants);
}

/**
 * Shared bilingual matcher supporting Devanagari, IAST diacritics, partial prefixes,
 * Hinglish phonetic spelling variants, and consonant skeletons across all readers & modals.
 */
export function matchesBilingualSearch(query: string, ...fields: Array<string | undefined | null>): boolean {
  const qNorm = normalizeSearchText(query);
  if (!qNorm) return true;

  const qRawTokens = qNorm.split(' ').filter(Boolean);
  const qPhonetic = toPhoneticLatin(qNorm);
  const qPhonTokens = qPhonetic ? qPhonetic.split(' ').filter(Boolean) : [];
  const qSkelTokens = qPhonTokens.map((t) => toConsonantSkeleton(t)).filter((s) => s.length >= 2);

  let joinedNorm = '';
  let joinedPhon = '';
  for (const f of fields) {
    if (!f) continue;
    const fNorm = normalizeSearchText(f);
    if (!fNorm) continue;
    if (fNorm.includes(qNorm)) return true;
    joinedNorm += (joinedNorm ? ' ' : '') + fNorm;
  }

  if (qRawTokens.length > 1 && joinedNorm && qRawTokens.every((tok) => joinedNorm.includes(tok))) {
    return true;
  }

  if (qPhonetic.length >= 2 && joinedNorm) {
    joinedPhon = toPhoneticLatin(joinedNorm);
    const joinedWords = joinedPhon.split(' ').filter(Boolean);
    if (joinedPhon.includes(qPhonetic)) return true;

    // Spelling-tolerant per-token phonetic/prefix/skeleton check across all query tokens
    const joinedSkel = toConsonantSkeleton(joinedPhon);
    const allTokensMatch =
      qPhonTokens.length > 0 &&
      qPhonTokens.every((tok, idx) => {
        if (joinedPhon.includes(tok)) return true;
        // Tolerate b<->v interchange (bihari/vihari, brindavan/vrindavan) and partial prefix >= 3 chars
        const altB = tok.replace(/v/g, 'b');
        const altV = tok.replace(/b/g, 'v');
        if (joinedPhon.includes(altB) || joinedPhon.includes(altV)) return true;
        if (tok.length >= 3 && joinedWords.some((jw) => jw.startsWith(tok) || jw.startsWith(altB) || jw.startsWith(altV))) {
          return true;
        }
        const sk = qSkelTokens[idx];
        return Boolean(sk && sk.length >= 3 && joinedSkel.includes(sk));
      });
    if (allTokensMatch) return true;
  }

  return false;
}

/**
 * Collapses aspirated/vowel variants into a pure consonant skeleton (`s:<skeleton>`)
 * so Hinglish typos (`vrndvn`, `bihari`, `kripalu`, `yatrabhang`, `mahamrit`) match robustly.
 */
export function toConsonantSkeleton(romanWord: string): string {
  if (!romanWord) return '';
  const sk = romanWord
    .toLowerCase()
    .replace(/chh/g, 'c')
    .replace(/ch/g, 'c')
    .replace(/sh/g, 's')
    .replace(/ph/g, 'f')
    .replace(/bh/g, 'b')
    .replace(/gh/g, 'g')
    .replace(/dh/g, 'd')
    .replace(/jh/g, 'j')
    .replace(/kh/g, 'k')
    .replace(/th/g, 't')
    .replace(/[vw]/g, 'b')
    .replace(/z/g, 'j')
    .replace(/q/g, 'k')
    .replace(/[aeiouh]+/g, '')
    .replace(/[^a-z0-9]/g, '')
    .replace(/(.)\1+/g, '$1');
  return sk;
}

export function fnv1aHex(token: string, buckets = 256): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < token.length; i++) {
    h ^= token.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  const idx = (h >>> 0) % buckets;
  return idx.toString(16).padStart(2, '0');
}

const WORD_TOKEN_CACHE = new Map<string, { tokens: string[]; devChars?: string[] }>();
const WORD_TOKEN_CACHE_MAX = typeof window === 'undefined' ? 350000 : 12000;

function computeWordTokens(w: string, hasDev: boolean): { tokens: string[]; devChars?: string[] } {
  const cached = WORD_TOKEN_CACHE.get(w);
  if (cached) return cached;

  const outTokens: string[] = [w];
  let devChars: string[] | undefined;

  if (hasDev) {
    const chars = Array.from(w);
    if (chars.length >= 4) outTokens.push('p:' + chars.slice(0, 4).join(''));
    if (chars.length >= 6) outTokens.push('p:' + chars.slice(0, 6).join(''));
    if (chars.length >= 7) devChars = chars;

    const lat = toPhoneticLatin(w);
    for (const lw of lat.split(' ')) {
      if (lw.length >= 3) {
        outTokens.push('r:' + lw.slice(0, 12));
        if (lw.length >= 7) outTokens.push('rp:' + lw.slice(0, 6));
        const sk = toConsonantSkeleton(lw);
        if (sk.length >= 3) {
          outTokens.push('s:' + sk.slice(0, 8));
          if (sk.length >= 6) outTokens.push('sp:' + sk.slice(0, 5));
        }
      }
    }
  } else {
    const cleanLat = w.replace(/[^a-z0-9]/g, '');
    if (cleanLat.length >= 3) {
      outTokens.push(cleanLat);
      if (cleanLat.length >= 5) outTokens.push('p:' + cleanLat.slice(0, 4));
      const ph = toPhoneticLatin(cleanLat);
      if (ph.length >= 3) {
        outTokens.push('r:' + ph.slice(0, 12));
        if (ph.length >= 7) outTokens.push('rp:' + ph.slice(0, 6));
        const sk = toConsonantSkeleton(ph);
        if (sk.length >= 3) {
          outTokens.push('s:' + sk.slice(0, 8));
          if (sk.length >= 6) outTokens.push('sp:' + sk.slice(0, 5));
        }
      }
    }
  }

  const entry = { tokens: outTokens, devChars };
  if (WORD_TOKEN_CACHE.size < WORD_TOKEN_CACHE_MAX) {
    WORD_TOKEN_CACHE.set(w, entry);
  }
  return entry;
}

/**
 * Extracts high-signal index/query tokens in 2 passes so long verses NEVER starve trailing words:
 * - Pass 1: Every normalized word, stem prefix (`p:`), Roman phonetic (`r:`), and skeleton (`s:`/`sp:`)
 * - Pass 2: Sliding Devanagari sub-shingles (`g:`) inside long compound samasas
 */
export function extractSearchTokens(
  input: string,
  opts: { isQuery?: boolean; maxTokens?: number } = {}
): string[] {
  const { isQuery = false, maxTokens = 260 } = opts;
  const norm = normalizeSearchText(input);
  if (!norm) return [];

  const tokens = new Set<string>();
  const words = norm.split(' ').filter((w) => w.length >= 2 || (isQuery && w.length === 1 && /[\u0900-\u097F0-9]/.test(w)));
  const compoundWords: Array<{ chars: string[]; word: string }> = [];

  // Pass 1: Index all whole words, stems, Roman phonetics & consonant skeletons first (memoized per word!)
  for (let wi = 0; wi < words.length; wi++) {
    const w = words[wi];
    if (tokens.size >= maxTokens) break;
    const hasDev = /[\u0900-\u097F]/.test(w);
    const { tokens: wToks, devChars } = computeWordTokens(w, hasDev);
    for (let i = 0; i < wToks.length; i++) {
      tokens.add(wToks[i]);
    }
    if (isQuery && !hasDev && w.length >= 4) {
      // Expand phonetic spelling variants for Hinglish queries (`brindavan` -> `vrindavan`, `karmanye` -> `karmnye`)
      for (const variant of expandQueryPhoneticVariants(w)) {
        if (tokens.size >= maxTokens) break;
        const { tokens: vToks } = computeWordTokens(variant, false);
        for (const vt of vToks) tokens.add(vt);
      }
      const elided = w.replace(/([a-z])a(?=[nm])/g, '$1');
      if (elided !== w && elided.length >= 4) {
        const { tokens: eToks } = computeWordTokens(elided, false);
        for (const et of eToks) tokens.add(et);
      }
      // Join adjacent Roman words to match unsplit Sanskrit compounds (`karmanye vadhikaraste` -> `karmanyevadhikaraste`)
      const nextW = words[wi + 1];
      if (nextW && /^[a-z]{3,}$/.test(nextW) && /^[a-z]{3,}$/.test(w)) {
        const joined = `${w}${nextW}`;
        const { tokens: jToks } = computeWordTokens(joined, false);
        for (const jt of jToks) tokens.add(jt);
      }
    }
    if (devChars) {
      compoundWords.push({ chars: devChars, word: w });
    }
  }

  // Pass 2: Sliding Devanagari sub-shingles inside compound Sanskrit samasas
  for (const cw of compoundWords) {
    if (tokens.size >= maxTokens) break;
    const step = isQuery ? 1 : 2;
    const limit = isQuery ? cw.chars.length - 4 : Math.min(cw.chars.length - 4, 24);
    for (let i = 1; i <= limit; i += step) {
      tokens.add('g:' + cw.chars.slice(i, i + 4).join(''));
      if (tokens.size >= maxTokens) break;
    }
  }

  return Array.from(tokens).slice(0, maxTokens);
}

export function getSearchTokenWeight(tok: string): number {
  if (tok.startsWith('sp:')) return 2.2;
  if (tok.startsWith('rp:')) return 2.8;
  if (tok.startsWith('g:')) return 2.6;
  if (tok.startsWith('s:')) return 3.6;
  if (tok.startsWith('p:')) return 3.0;
  if (tok.startsWith('r:')) return 4.2;
  return 6.0;
}

export function matchesSearchScope(type: string, scope: string): boolean {
  if (scope === 'all') return true;
  if (scope === 'padas') return type === 'p';
  if (scope === 'rituals') return type === 'r';
  if (scope === 'places') return type === 'l';
  if (scope === 'stories') return type === 'k';
  if (scope === 'epics') return type === 'e' || type === 'c';
  if (scope === 'saints') return type === 's' || type === 'b';
  if (scope === 'granthas') return type === 'g' || type === 'c' || type === 'e';
  if (scope === 'sections') return type === 'b' || type === 'l' || type === 'r' || type === 'k' || type === 'd' || type === 'w';
  return true;
}

export function scoreCandidateTextMatch(
  rawQuery: string,
  title: string,
  sub: string,
  excerpt: string,
  hasSem = false,
  hasLex = true
): { boost: number; matchedBy: 'exact' | 'phonetic' | 'semantic' | 'hybrid' } {
  const normQ = normalizeSearchText(rawQuery);
  const queryPhon = toPhoneticLatin(rawQuery);
  const querySkel = toConsonantSkeleton(queryPhon);
  const wordParts = normQ.split(' ').filter((w) => w.length >= 2);
  const queryPhonWords = queryPhon.split(' ').filter(Boolean);

  const titleNorm = normalizeSearchText(title);
  const hayNorm = normalizeSearchText(`${title} ${sub} ${excerpt}`);
  const titlePhon = toPhoneticLatin(titleNorm);
  const hayPhon = toPhoneticLatin(`${title} ${sub} ${excerpt}`);
  const titleSkel = toConsonantSkeleton(titlePhon);
  const haySkel = toConsonantSkeleton(hayPhon);

  let boost = 0;
  let matchedBy: 'exact' | 'phonetic' | 'semantic' | 'hybrid' = hasSem ? 'semantic' : 'phonetic';

  if (normQ.length >= 2 && titleNorm === normQ) {
    boost = 220;
    matchedBy = 'exact';
  } else if (normQ.length >= 2 && titleNorm.startsWith(normQ)) {
    boost = 175;
    matchedBy = 'exact';
  } else if (normQ.length >= 2 && titleNorm.includes(normQ)) {
    boost = 148;
    matchedBy = 'exact';
  } else if (wordParts.length >= 2 && wordParts.every((w) => titleNorm.includes(w))) {
    boost = 122;
    matchedBy = 'exact';
  } else if (normQ.length >= 2 && hayNorm.includes(normQ)) {
    boost = 96;
    matchedBy = 'exact';
  } else if (wordParts.length >= 2 && wordParts.every((w) => hayNorm.includes(w))) {
    boost = 78;
    matchedBy = 'exact';
  } else if (queryPhon.length >= 3 && titlePhon.includes(queryPhon)) {
    boost = titlePhon === queryPhon ? 130 : titlePhon.startsWith(queryPhon) ? 105 : 85;
    matchedBy = 'phonetic';
  } else if (
    wordParts.length >= 1 &&
    wordParts.some((w) => w.length >= 3) &&
    wordParts.every((w) => titleNorm.split(' ').some((tw) => tw.startsWith(w)))
  ) {
    boost = 82;
    matchedBy = 'exact';
  } else if (queryPhon.length >= 3 && hayPhon.includes(queryPhon)) {
    boost = 68;
    matchedBy = 'phonetic';
  } else if (queryPhonWords.length >= 2 && queryPhonWords.every((pw) => hayPhon.includes(pw))) {
    boost = 58;
    matchedBy = 'phonetic';
  } else if (querySkel.length >= 6 && haySkel.includes(querySkel)) {
    boost = 118;
    matchedBy = 'phonetic';
  } else if (querySkel.length >= 3 && titleSkel.includes(querySkel)) {
    boost = 54;
    matchedBy = 'phonetic';
  } else if (querySkel.length >= 4 && haySkel.includes(querySkel)) {
    boost = 44;
    matchedBy = 'phonetic';
  }

  if (hasSem && hasLex && matchedBy !== 'exact') {
    matchedBy = 'hybrid';
  }

  return { boost, matchedBy };
}
