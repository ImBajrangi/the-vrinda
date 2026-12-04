/**
 * Dynamic Developer-Configurable Darshan Picture Segregation & Selection Registry
 *
 * Developers can adjust content-to-picture mappings by:
 *   1. Editing `DARSHAN_RULES_BY_GRANTHA`, `DARSHAN_RULES_BY_CATEGORY`, or `DARSHAN_RULES_BY_TAG` below, OR
 *   2. Injecting runtime rules via `setDeveloperDarshanOverrides(...)` / `localStorage['vrind_dev_darshan_rules']`
 *      for any granthaId, category, saint/raga tag, or active filter segregation.
 */

export interface DarshanVisualChoice {
  id: string;
  src: string;
  label: string;
  mandir: string;
  /** Normalized vertical focus ratio (0.0 top .. 1.0 bottom) */
  focusY: number;
  tag?: string;
}

export interface DarshanContextQuery {
  granthaId?: string;
  category?: string;
  author?: string;
  raga?: string;
  subtitle?: string;
  searchQuery?: string;
  verseSeed?: string | number;
}

export interface DeveloperDarshanOverrides {
  byGranthaId?: Record<string, string[]>;
  byCategory?: Record<string, string[]>;
  byTag?: Record<string, string[]>;
}

/** Master catalog of curated high-resolution WebP plates in `/assets/darshan/` (Vrindavan Nikunj plates lead default fallback) */
export const MASTER_DARSHAN_PLATES: Record<string, DarshanVisualChoice> = {
  'radhavallabh-peacock': {
    id: 'radhavallabh-peacock',
    src: '/assets/darshan/radhavallabh-peacock.webp',
    label: 'राधावल्लभ',
    mandir: 'श्री राधावल्लभ मंदिर, वृन्दावन',
    focusY: 0.22,
    tag: 'रसिक वाणी',
  },
  'radharaman-yugal': {
    id: 'radharaman-yugal',
    src: '/assets/darshan/radharaman-yugal.webp',
    label: 'युगल दर्शन',
    mandir: 'श्री राधारमण मंदिर, वृन्दावन',
    focusY: 0.45,
    tag: 'निकुञ्ज',
  },
  'barsana-ladili': {
    id: 'barsana-ladili',
    src: '/assets/darshan/barsana-ladili-lal.webp',
    label: 'लाड़िली लाल',
    mandir: 'श्रीजी मंदिर, बरसाना धाम',
    focusY: 0.25,
    tag: 'बरसाना',
  },
  'barsana-nikunj': {
    id: 'barsana-nikunj',
    src: '/assets/darshan/barsana-nikunj-lata.webp',
    label: 'निकुञ्ज लता',
    mandir: 'श्री वृन्दावन निकुञ्ज',
    focusY: 0.25,
    tag: 'निकुञ्ज',
  },
  'barsana-kishori': {
    id: 'barsana-kishori',
    src: '/assets/darshan/barsana-kishori-ju.webp',
    label: 'श्री किशोरी जू',
    mandir: 'बरसाना महल झांकी',
    focusY: 0.22,
    tag: 'बरसाना',
  },
  'phoolbangla': {
    id: 'phoolbangla',
    src: '/assets/darshan/radharaman-phoolbangla.webp',
    label: 'फूल बंगला',
    mandir: 'निकुञ्ज महोत्सव दर्शन',
    focusY: 0.56,
    tag: 'फूल बंगला',
  },
  'radharaman-mukharavind': {
    id: 'radharaman-mukharavind',
    src: '/assets/darshan/radharaman-mukharavind.webp',
    label: 'मुखारविंद',
    mandir: 'श्री राधारमण लाल, वृन्दावन',
    focusY: 0.2,
    tag: 'गीता-भागवत',
  },
  'radharaman-mayur': {
    id: 'radharaman-mayur',
    src: '/assets/darshan/radharaman-mayur-mukut.webp',
    label: 'मोर मुकुट',
    mandir: 'नित्य शृंगार दर्शन',
    focusY: 0.2,
    tag: 'कृष्ण',
  },
  'radharaman-murali': {
    id: 'radharaman-murali',
    src: '/assets/darshan/radharaman-swarna-murali.webp',
    label: 'वेणु माधुरी',
    mandir: 'श्री राधारमण लाल',
    focusY: 0.38,
    tag: 'वेणु',
  },
  'radharaman-pitambar': {
    id: 'radharaman-pitambar',
    src: '/assets/darshan/radharaman-pitambar.webp',
    label: 'पीताम्बर शृंगार',
    mandir: 'श्री राधारमण देव जू',
    focusY: 0.32,
    tag: 'गीता-भागवत',
  },
  'radharaman-tribhangi': {
    id: 'radharaman-tribhangi',
    src: '/assets/darshan/radharaman-tribhangi.webp',
    label: 'त्रिभंगी लाल',
    mandir: 'श्री राधारमण मंदिर, वृन्दावन',
    focusY: 0.3,
    tag: 'कृष्ण',
  },
  'radharaman-rajat': {
    id: 'radharaman-rajat',
    src: '/assets/darshan/radharaman-rajat-singhasan.webp',
    label: 'रजत सिंहासन',
    mandir: 'श्री राधारमण देव जू',
    focusY: 0.3,
    tag: 'सिंहासन',
  },
  'barsana-radhavallabh': {
    id: 'barsana-radhavallabh',
    src: '/assets/darshan/barsana-radhavallabh-jhanki.webp',
    label: 'रसिक झांकी',
    mandir: 'श्री राधावल्लभ लाल',
    focusY: 0.28,
    tag: 'रसिक वाणी',
  },
  'barsana-mandap': {
    id: 'barsana-mandap',
    src: '/assets/darshan/barsana-mahal-mandap.webp',
    label: 'बरसाना महल',
    mandir: 'श्रीजी मन्दिर बरसाना',
    focusY: 0.35,
    tag: 'बरसाना',
  },
  'panch-aarti': {
    id: 'panch-aarti',
    src: '/assets/darshan/radharaman-panch-aarti.webp',
    label: 'संध्या आरती',
    mandir: 'श्री राधारमण मंदिर, वृन्दावन',
    focusY: 0.35,
    tag: 'आरती',
  },
  'sant-darbar': {
    id: 'sant-darbar',
    src: '/assets/darshan/sant-sewa-darbar.webp',
    label: 'संत सेवा दरबार',
    mandir: 'श्री वृन्दावन संत परिकर',
    focusY: 0.2,
    tag: 'संत',
  },
  'sant-samvad': {
    id: 'sant-samvad',
    src: '/assets/darshan/sant-satsang-samvad.webp',
    label: 'सत्संग संवाद',
    mandir: 'रसिक सत्संग दर्शन',
    focusY: 0.2,
    tag: 'संत',
  },
  'ram-darbar': {
    id: 'ram-darbar',
    src: '/assets/darshan/katha-ram-darbar.webp',
    label: 'श्री राम दरबार',
    mandir: 'अवध धाम पावन झांकी',
    focusY: 0.2,
    tag: 'रामायण',
  },
  'raghunath-ji': {
    id: 'raghunath-ji',
    src: '/assets/darshan/katha-raghunath-ji.webp',
    label: 'श्री रघुनाथ जू',
    mandir: 'श्री रघुनाथ मंदिर दर्शन',
    focusY: 0.2,
    tag: 'रामायण',
  },
  'janaki-ju': {
    id: 'janaki-ju',
    src: '/assets/darshan/katha-janaki-ju.webp',
    label: 'श्री जानकी-राघव',
    mandir: 'पावन सीताराम दर्शन',
    focusY: 0.2,
    tag: 'रामायण',
  },
  'mahotsav-dwar': {
    id: 'mahotsav-dwar',
    src: '/assets/darshan/katha-mahotsav-dwar.webp',
    label: 'महोत्सव द्वार',
    mandir: 'पावन मन्दिर प्रवेश दर्शन',
    focusY: 0.35,
    tag: 'महाग्रंथ',
  },
  'mandapa-aarti': {
    id: 'mandapa-aarti',
    src: '/assets/darshan/mandapa-aarti-seva.webp',
    label: 'मण्डप आरती',
    mandir: 'पावन आरती पारायण सेवा',
    focusY: 0.28,
    tag: 'आरती',
  },
};

/**
 * Developer Rule Map 1: By Scripture / Grantha ID (matches substrings too)
 * Easily customize or reorder picture arrays per scripture.
 */
export const DARSHAN_RULES_BY_GRANTHA: Record<string, string[]> = {
  'valmiki-ramayana': ['ram-darbar', 'raghunath-ji', 'janaki-ju', 'mahotsav-dwar', 'mandapa-aarti'],
  ramcharitmanas: ['raghunath-ji', 'ram-darbar', 'janaki-ju', 'mandapa-aarti', 'mahotsav-dwar'],
  'bhagavad-gita': ['radharaman-mukharavind', 'radharaman-tribhangi', 'radharaman-pitambar', 'radharaman-mayur'],
  'srimad-bhagavatam': ['radharaman-mayur', 'radharaman-murali', 'radharaman-yugal', 'radharaman-mukharavind', 'radharaman-rajat'],
  mahabharata: ['radharaman-pitambar', 'mandapa-aarti', 'mahotsav-dwar', 'radharaman-mukharavind'],
  'hit-chaurasi': ['radhavallabh-peacock', 'barsana-radhavallabh', 'barsana-nikunj', 'radharaman-yugal', 'phoolbangla'],
  'sevak-vani': ['radhavallabh-peacock', 'sant-darbar', 'barsana-radhavallabh', 'radharaman-yugal'],
  'bayalis-lila': ['barsana-nikunj', 'barsana-ladili', 'radharaman-yugal', 'phoolbangla'],
  'kelimal': ['radharaman-yugal', 'radharaman-murali', 'barsana-nikunj', 'radhavallabh-peacock'],
  'seva-sukh-vani': ['barsana-kishori', 'barsana-ladili', 'barsana-mandap', 'panch-aarti'],
  stotras: ['barsana-ladili', 'barsana-kishori', 'radhavallabh-peacock', 'radharaman-yugal', 'panch-aarti'],
  'radha-sudha-nidhi': ['barsana-kishori', 'radharaman-yugal', 'barsana-ladili', 'radhavallabh-peacock'],
  'prem-vatika': ['radharaman-tribhangi', 'radharaman-mayur', 'barsana-nikunj', 'radharaman-murali'],
  'gopi-geet': ['radharaman-murali', 'radharaman-mayur', 'barsana-nikunj', 'radharaman-yugal'],
  ashtadash: ['radharaman-murali', 'radharaman-yugal', 'barsana-nikunj', 'sant-darbar'],
  vrindavan: ['barsana-nikunj', 'radhavallabh-peacock', 'radharaman-yugal', 'phoolbangla'],
  'what-is-vrindopnishad': ['radharaman-yugal', 'radhavallabh-peacock', 'sant-darbar', 'barsana-nikunj'],
};

/**
 * Developer Rule Map 2: By Content Category Segregation
 */
export const DARSHAN_RULES_BY_CATEGORY: Record<string, string[]> = {
  महाग्रंथ: ['radharaman-yugal', 'ram-darbar', 'radharaman-mukharavind', 'mandapa-aarti'],
  epics: ['ram-darbar', 'radharaman-mukharavind', 'mandapa-aarti', 'radharaman-yugal'],
  'रसिक वाणी': ['radhavallabh-peacock', 'barsana-ladili', 'barsana-nikunj', 'phoolbangla'],
  'संत वाणी': ['sant-darbar', 'sant-samvad', 'radhavallabh-peacock', 'barsana-radhavallabh'],
  'धाम व लीला': ['barsana-mandap', 'barsana-nikunj', 'phoolbangla', 'radharaman-yugal'],
};

/**
 * Developer Rule Map 3: By Saint, Raga, or Filter Tag Keyword
 */
export const DARSHAN_RULES_BY_TAG: Record<string, string[]> = {
  तुलसीदास: ['raghunath-ji', 'ram-darbar', 'janaki-ju'],
  वाल्मीकि: ['ram-darbar', 'raghunath-ji', 'janaki-ju'],
  हरिवंश: ['radhavallabh-peacock', 'barsana-radhavallabh', 'barsana-nikunj'],
  हरिदास: ['radharaman-murali', 'radharaman-yugal', 'barsana-nikunj'],
  सूरदास: ['radharaman-mayur', 'radharaman-tribhangi', 'radharaman-pitambar'],
  राधा: ['barsana-ladili', 'barsana-kishori', 'radhavallabh-peacock', 'radharaman-yugal'],
  radha: ['barsana-ladili', 'barsana-kishori', 'radhavallabh-peacock', 'radharaman-yugal'],
  कृपा: ['barsana-kishori', 'barsana-ladili', 'radharaman-yugal', 'panch-aarti'],
  वृन्दावन: ['barsana-nikunj', 'radhavallabh-peacock', 'radharaman-yugal', 'phoolbangla'],
  वृंदावन: ['barsana-nikunj', 'radhavallabh-peacock', 'radharaman-yugal', 'phoolbangla'],
  vrindavan: ['barsana-nikunj', 'radhavallabh-peacock', 'radharaman-yugal', 'phoolbangla'],
  निकुंज: ['barsana-nikunj', 'radhavallabh-peacock', 'phoolbangla', 'radharaman-yugal'],
  nikunj: ['barsana-nikunj', 'radhavallabh-peacock', 'phoolbangla', 'radharaman-yugal'],
  कृष्ण: ['radharaman-mayur', 'radharaman-murali', 'radharaman-tribhangi'],
  krishna: ['radharaman-mayur', 'radharaman-murali', 'radharaman-tribhangi'],
  स्तोत्र: ['barsana-ladili', 'panch-aarti', 'radharaman-yugal', 'barsana-kishori'],
  आरती: ['panch-aarti', 'mandapa-aarti', 'radharaman-rajat'],
  संध्या: ['panch-aarti', 'mandapa-aarti'],
  मंगला: ['radharaman-mukharavind', 'barsana-kishori'],
  मल्हार: ['barsana-nikunj', 'phoolbangla'],
  फूल: ['phoolbangla', 'barsana-nikunj'],
  बरसाना: ['barsana-ladili', 'barsana-kishori', 'barsana-mandap'],
};

const STORAGE_KEY = 'vrind_dev_darshan_rules';
let runtimeOverrides: DeveloperDarshanOverrides | null = null;

export function setDeveloperDarshanOverrides(overrides: DeveloperDarshanOverrides | null): void {
  runtimeOverrides = overrides;
  if (typeof window !== 'undefined') {
    try {
      if (overrides) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(overrides));
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {}
  }
}

function getActiveOverrides(): DeveloperDarshanOverrides | null {
  if (runtimeOverrides) return runtimeOverrides;
  if (typeof window !== 'undefined') {
    const winGlobal = (window as unknown as { __VRIND_DARSHAN_RULES__?: DeveloperDarshanOverrides })
      .__VRIND_DARSHAN_RULES__;
    if (winGlobal) return winGlobal;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        runtimeOverrides = JSON.parse(raw) as DeveloperDarshanOverrides;
        return runtimeOverrides;
      }
    } catch {}
  }
  return null;
}

function hashSeed(input: string | number | undefined): number {
  const s = String(input ?? '1');
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = (h * 31 + s.charCodeAt(i)) >>> 0;
  }
  return h;
}

/**
 * Resolves a dynamic contextual picture list and rotated primary recommendation
 * based on scripture (`granthaId`), category segregation, saint/raga filters,
 * and verse index — never falling back to a single static photo.
 */
export function resolveDarshanChoicesForContent(context: DarshanContextQuery): {
  recommended: DarshanVisualChoice;
  choices: DarshanVisualChoice[];
  matchedRuleLabel: string;
} {
  const overrides = getActiveOverrides();
  const granthaKey = (context.granthaId || '').toLowerCase().trim();
  const categoryKey = (context.category || '').toLowerCase().trim();
  const searchSpace = [
    context.category,
    context.author,
    context.raga,
    context.subtitle,
    context.searchQuery,
    context.granthaId,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  let matchedIds: string[] = [];
  let matchedRuleLabel = 'नित्य संदर्शन';

  // 1. Exact or substring match from Developer Overrides (byGranthaId)
  if (granthaKey && overrides?.byGranthaId) {
    for (const [k, ids] of Object.entries(overrides.byGranthaId)) {
      if (granthaKey.includes(k.toLowerCase())) {
        matchedIds.push(...ids);
        matchedRuleLabel = 'डेवलपर नियम';
      }
    }
  }

  // 2. Match built-in Grantha / Scripture Rules
  if (granthaKey) {
    for (const [k, ids] of Object.entries(DARSHAN_RULES_BY_GRANTHA)) {
      if (granthaKey.includes(k.toLowerCase())) {
        matchedIds.push(...ids);
        matchedRuleLabel = 'ग्रंथ-संदर्भ दर्शन';
      }
    }
  }

  // 3. Match Developer Tag Overrides + built-in Saint/Raga/Filter Tags
  const combinedTagMap = { ...DARSHAN_RULES_BY_TAG, ...(overrides?.byTag || {}) };
  for (const [tag, ids] of Object.entries(combinedTagMap)) {
    if (searchSpace.includes(tag.toLowerCase())) {
      matchedIds.push(...ids);
      if (matchedRuleLabel === 'नित्य संदर्शन') matchedRuleLabel = `${tag} संदर्भ`;
    }
  }

  // 4. Match Category Segregation Rules
  const combinedCatMap = { ...DARSHAN_RULES_BY_CATEGORY, ...(overrides?.byCategory || {}) };
  if (categoryKey) {
    for (const [cat, ids] of Object.entries(combinedCatMap)) {
      if (categoryKey.includes(cat.toLowerCase())) {
        matchedIds.push(...ids);
        if (matchedRuleLabel === 'नित्य संदर्शन') matchedRuleLabel = `${cat} दर्शन`;
      }
    }
  }

  // Deduplicate matched IDs while preserving contextual priority order
  const uniqueIds: string[] = [];
  const seen = new Set<string>();
  for (const id of matchedIds) {
    if (MASTER_DARSHAN_PLATES[id] && !seen.has(id)) {
      seen.add(id);
      uniqueIds.push(id);
    }
  }

  // Append remaining catalog plates gracefully so user/developer always has full pool
  const allKeys = Object.keys(MASTER_DARSHAN_PLATES);
  for (const key of allKeys) {
    if (!seen.has(key)) {
      seen.add(key);
      uniqueIds.push(key);
    }
  }

  const orderedPool = uniqueIds.map((id) => MASTER_DARSHAN_PLATES[id]);
  // Rotate cleanly within top contextual matches (top 4) so consecutive verses feel alive
  const contextualWindow = matchedIds.length > 0 ? Math.min(4, matchedIds.length) : 6;
  const rotIdx = hashSeed(context.verseSeed) % contextualWindow;
  const recommended = orderedPool[rotIdx] || orderedPool[0];

  // Move rotated recommendation cleanly first if helpful, keeping contextual siblings visible
  const choices = [
    recommended,
    ...orderedPool.filter((item) => item.id !== recommended.id),
  ];

  return { recommended, choices, matchedRuleLabel };
}
