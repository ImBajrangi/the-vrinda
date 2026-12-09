// Devotional Visual Assets & Multi-Variation Picture Intelligence Helper
// Provides authentic saint portraits, pothi book cover styling, and multi-picture R2/Darshan variations across every content entity.
import {
  DarshanVisualChoice,
  MASTER_DARSHAN_PLATES,
  hashDarshanSeed,
  resolveDarshanVariations,
} from '../config/darshanVisualRules';
import saintPortraitsMapData from '../data/saintPortraitsMap.json';

const SAINT_PORTRAITS_MAP: Record<string, string> =
  (saintPortraitsMapData as Record<string, string>) || {};

export interface BookCoverConfig {
  bg: string;
  style: 'gold-frame' | 'cartouche' | 'pure-leather';
}

export const getSaintPortrait = (saint: {
  id?: string;
  slug?: string;
  name?: string;
  tradition?: string;
}): string => {
  const slug = (saint.slug || '').toLowerCase();
  const name = (saint.name || '').toLowerCase();
  const tradition = (saint.tradition || '').toLowerCase();

  // 0. Exact canonical slug lookup from curated WebP saint portraits registry (50+ unique portraits)
  if (slug && SAINT_PORTRAITS_MAP[slug]) {
    return SAINT_PORTRAITS_MAP[slug];
  }
  const compactKey = slug.replace(/[^a-z0-9-]/g, '');
  if (compactKey && SAINT_PORTRAITS_MAP[compactKey]) {
    return SAINT_PORTRAITS_MAP[compactKey];
  }

  // 1. Direct canonical saint matches
  if (slug.includes('raskhan') || name.includes('रसखान')) return '/assets/saints/raskhan.webp';
  if (slug.includes('nagaridas') || name.includes('नागरीदास')) return '/assets/saints/nagaridas.webp';
  if (slug.includes('soordas') || slug.includes('surdas') || name.includes('सूरदास'))
    return '/assets/saints/surdas.webp';
  if (slug.includes('meera') || slug.includes('mira') || name.includes('मीरा')) return '/assets/saints/meera.webp';
  if (slug.includes('vyas') || name.includes('हरिराम व्यास')) return '/assets/saints/vyas.webp';
  if (slug.includes('haridas') || name.includes('हरिदास')) return '/assets/saints/swami-haridas.webp';
  if (slug.includes('chaitanya') || name.includes('चैतन्य')) return '/assets/saints/chaitanya.webp';
  if (slug.includes('vallabh') || name.includes('वल्लभ')) return '/assets/saints/vallabha.webp';
  if (slug.includes('nimbark') || name.includes('निम्बार्क')) return '/assets/saints/nimbarka.webp';

  // 2. Specific Braj, Varkari, Vedantic & Sant Sampradaya Saints
  if (slug.includes('hit-harivansh') || name.includes('हरिवंश')) return '/assets/saints/hit-harivansh.webp';
  if (slug.includes('sevak') || name.includes('सेवक')) return '/assets/saints/sevak-ji.webp';
  if (slug.includes('dhruvdas') || name.includes('ध्रुवदास')) return '/assets/saints/dhruvdas.webp';
  if (slug.includes('vitthal-vipul') || name.includes('विट्ठल विपुल')) return '/assets/saints/vitthal-vipul.webp';
  if (slug.includes('biharin-dev') || name.includes('बिहारिन देव')) return '/assets/saints/biharin-dev.webp';
  if (slug.includes('lalit-kishori') || name.includes('ललित किशोरी')) return '/assets/saints/lalit-kishori.webp';
  if (slug.includes('tulsidas') || name.includes('तुलसीदास')) return '/assets/saints/nabhaji.webp';
  if (slug.includes('shankaracharya') || name.includes('शंकराचार्य')) return '/assets/saints/ramanandacharya.webp';
  if (slug.includes('dnyaneshwar') || name.includes('ज्ञानेश्वर')) return '/assets/saints/vitthal-vipul.webp';
  if (slug.includes('tukaram') || name.includes('तुकाराम')) return '/assets/saints/sevak-ji.webp';
  if (slug.includes('namdev') || name.includes('नामदेव')) return '/assets/saints/malookdas.webp';
  if (slug.includes('eknath') || name.includes('एकनाथ')) return '/assets/saints/biharin-dev.webp';
  if (slug.includes('ravidas') || name.includes('रविदास') || name.includes('रैदास')) return '/assets/saints/malookdas.webp';
  if (slug.includes('kabir') || name.includes('कबीर')) return '/assets/darshan/sant-satsang-samvad.webp';
  if (slug.includes('ramanuj') || name.includes('रामानुज')) return '/assets/saints/ramanandacharya.webp';
  if (slug.includes('ramdas') || name.includes('समर्थ रामदास')) return '/assets/saints/rajendradasji.webp';
  if (slug.includes('narsi') || name.includes('नरसी')) return '/assets/saints/lalit-kishori.webp';
  if (slug.includes('valmiki') || name.includes('वाल्मीकि') || slug.includes('vedavyas') || name.includes('वेदव्यास'))
    return '/assets/saints/nabhaji.webp';
  if (slug.includes('agastya') || name.includes('अगस्त्य') || slug.includes('atri') || name.includes('अत्रि') || slug.includes('angira') || name.includes('अंगिरा'))
    return '/assets/saints/rajendradasji.webp';
  if (slug.includes('kishori-ali') || name.includes('किशोरी अलि')) return '/assets/temples/radha-vallabh.webp';
  if (slug.includes('giridhar-lal') || name.includes('गिरिधर लाल')) return '/assets/temples/radha-raman.webp';
  if (slug.includes('bhori-sakhi') || name.includes('भोरी सखी')) return '/assets/temples/barsana-radharani.webp';
  if (slug.includes('narayan-swami') || name.includes('नारायण स्वामी')) return '/assets/temples/aarti-lamp.webp';

  // 3. Tradition-based defaults
  if (tradition.includes('राधावल्लभ')) return '/assets/saints/hit-harivansh.webp';
  if (tradition.includes('हरिदासी')) return '/assets/saints/swami-haridas.webp';
  if (tradition.includes('अष्टछाप') || tradition.includes('पुष्टिमार्ग')) return '/assets/saints/surdas.webp';
  if (tradition.includes('निम्बार्क')) return '/assets/saints/nimbarka.webp';
  if (tradition.includes('वारकरी')) return '/assets/saints/vitthal-vipul.webp';
  if (tradition.includes('रामानन्दी') || tradition.includes('रामानंद')) return '/assets/saints/ramanandacharya.webp';

  // 4. Rasik Parampara deterministic fallbacks
  const rasikFallbacks = [
    '/assets/saints/nagaridas.webp',
    '/assets/saints/nabhaji.webp',
    '/assets/saints/malookdas.webp',
    '/assets/saints/ramanandacharya.webp',
    '/assets/saints/rajendradasji.webp',
    '/assets/saints/raskhan.webp',
    '/assets/darshan/sant-sewa-darbar.webp',
    '/assets/darshan/sant-satsang-samvad.webp',
  ];
  const h = hashDarshanSeed(slug || saint.name || 'rasik');
  return rasikFallbacks[h % rasikFallbacks.length];
};

/** 4-Variation Gallery for Saints & Biographies: Authentic Saint Portrait + 3 Aaradhya / Dham Darshans */
export const getSaintArtworkVariations = (
  saint: {
    id?: string;
    slug?: string;
    name?: string;
    nameDevanagari?: string;
    tradition?: string;
    dham?: string;
  },
  count = 4
): DarshanVisualChoice[] => {
  const displayName = saint.nameDevanagari || saint.name || 'रसिक संत';
  const portraitSrc = getSaintPortrait({
    id: saint.id,
    slug: saint.slug,
    name: displayName,
    tradition: saint.tradition,
  });
  const primary: DarshanVisualChoice = {
    id: `saint-${saint.slug || saint.id || displayName}`,
    src: portraitSrc,
    label: displayName,
    mandir: saint.tradition || 'श्री वृन्दावन रसिक संत परम्परा',
    focusY: 0.16,
    width: 900,
    height: 1125,
    tag: 'संत छवि',
    seoCaption: `${displayName} (${saint.tradition || 'भक्ति परंपरा'}) — पावन संत छवि एवं आराध्य दर्शन।`,
  };
  const aaradhya = resolveDarshanVariations(
    {
      author: displayName,
      category: saint.tradition || 'संत वाणी',
      subtitle: saint.dham,
      verseSeed: `saint_${saint.slug || saint.id || displayName}`,
    },
    count
  ).filter((p) => p.src !== portraitSrc);

  return [primary, ...aaradhya].slice(0, count);
};

export const getBookCoverConfig = (id: string, name: string): BookCoverConfig => {
  const specificConfigs: Record<string, BookCoverConfig> = {
    'hit-chaurasi': { bg: 'linear-gradient(135deg, #4A0E17 0%, #25060C 55%, #120205 100%)', style: 'gold-frame' },
    kelimal: { bg: 'linear-gradient(135deg, #093326 0%, #041B14 55%, #020D0A 100%)', style: 'gold-frame' },
    'bhakti-shatak': { bg: 'linear-gradient(135deg, #3A1535 0%, #200A1D 55%, #10040E 100%)', style: 'gold-frame' },
    'sur-sagar': { bg: 'linear-gradient(135deg, #261646 0%, #150A29 55%, #080313 100%)', style: 'gold-frame' },
    stotras: { bg: 'linear-gradient(135deg, #2D2E0E 0%, #181905 55%, #090A02 100%)', style: 'gold-frame' },
    'vyas-vani': { bg: 'linear-gradient(135deg, #3E2108 0%, #241203 55%, #120801 100%)', style: 'cartouche' },
    'bayalees-leela': { bg: 'linear-gradient(135deg, #102542 0%, #091527 55%, #040913 100%)', style: 'cartouche' },
    'braj-binod': { bg: 'linear-gradient(135deg, #421D10 0%, #260E07 55%, #120603 100%)', style: 'cartouche' },
    'rasik-vani-sangrah': { bg: 'linear-gradient(135deg, #44141E 0%, #260910 55%, #120307 100%)', style: 'cartouche' },
    'lalit-kishori': { bg: 'linear-gradient(135deg, #4A121A 0%, #29080E 55%, #130306 100%)', style: 'pure-leather' },
    'biharin-dev': { bg: 'linear-gradient(135deg, #152B3C 0%, #0A1722 55%, #04090E 100%)', style: 'pure-leather' },
    'narayan-swami': { bg: 'linear-gradient(135deg, #381B34 0%, #210E1F 55%, #10060F 100%)', style: 'pure-leather' },
    'raskhan-padavali': { bg: 'linear-gradient(135deg, #133320 0%, #0A1C11 55%, #040C07 100%)', style: 'pure-leather' },
    'braj-dohe': { bg: 'linear-gradient(135deg, #421D10 0%, #260E07 55%, #120603 100%)', style: 'pure-leather' },
    'braj-savaiya': { bg: 'linear-gradient(135deg, #182C3F 0%, #0C1824 55%, #050B12 100%)', style: 'pure-leather' },
  };

  const norm = (id || '')
    .replace(/-vani$/, '')
    .replace(/-ke-/, '-')
    .replace(/^akhand-/, '');

  if (specificConfigs[id]) return specificConfigs[id];
  if (specificConfigs[norm]) return specificConfigs[norm];

  const seed = id || name;
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = seed.charCodeAt(i) + ((h << 5) - h);
  const h1 = Math.abs(h % 360);
  const h2 = (h1 + 45) % 360;
  const styles: BookCoverConfig['style'][] = ['gold-frame', 'cartouche', 'pure-leather'];
  return {
    bg: `linear-gradient(135deg, hsl(${h1}, 75%, 17%) 0%, hsl(${h2}, 70%, 8%) 100%)`,
    style: styles[Math.abs(h % 3)],
  };
};

function buildCustomChoice(src: string, label: string, mandir: string, focusY = 0.28): DarshanVisualChoice {
  const existing = Object.values(MASTER_DARSHAN_PLATES).find((p) => p.src === src);
  if (existing) return existing;
  return { id: src, src, label, mandir, focusY, width: 1200, height: 900 };
}

/** Multi-Variation Braj Dham / Temple / Tirtha Darshan Resolver (4 distinct variations per Tirtha!) */
export const getDhamArtworkVariations = (
  place: {
    id?: string;
    slug?: string;
    region?: string;
    regionNameHindi?: string;
    nameDevanagari?: string;
    briefSignificance?: string;
  },
  count = 4
): DarshanVisualChoice[] => {
  const key = `${place.id || ''} ${place.slug || ''} ${place.nameDevanagari || ''} ${place.region || ''} ${place.regionNameHindi || ''}`.toLowerCase();
  const seedKey = `${place.slug || place.id || place.nameDevanagari || 'braj'}`;
  const candidates: DarshanVisualChoice[] = [];

  if (key.includes('govardhan') || key.includes('गोवर्धन') || key.includes('giriraj') || key.includes('कुण्ड') || key.includes('kund') || key.includes('kusum')) {
    candidates.push(
      MASTER_DARSHAN_PLATES['r2-shri-giriraj-govardhan-dharan-leela-vrindavan'],
      MASTER_DARSHAN_PLATES['r2-giridhar-govardhan-brajwasi-raksha-darshan'],
      MASTER_DARSHAN_PLATES['r2-padma-sarovar-komal-darshan-shyam-sundar'],
      MASTER_DARSHAN_PLATES['r2-sunlit-pushpa-nikunj-krishna-madhuri']
    );
  } else if (key.includes('gokul') || key.includes('गोकुल') || key.includes('nand') || key.includes('नन्द') || key.includes('damodar') || key.includes('ब्रह्माण्ड')) {
    candidates.push(
      MASTER_DARSHAN_PLATES['r2-bal-krishna-makhan-leela-gwal-bal-gokul'],
      MASTER_DARSHAN_PLATES['r2-damodar-ukhal-bandhan-yamalarjuna-leela'],
      MASTER_DARSHAN_PLATES['r2-haveli-kashtha-dwar-jhanki-bal-krishna'],
      MASTER_DARSHAN_PLATES['r2-go-vatsa-swarna-prabhat-gopal-vrindavan']
    );
  } else if (key.includes('yamuna') || key.includes('यमुना') || key.includes('keshi') || key.includes('केशी') || key.includes('ghat') || key.includes('घाट') || key.includes('bansivat') || key.includes('बंशीवट')) {
    candidates.push(
      buildCustomChoice('/assets/temples/keshi-ghat.webp', 'श्री केशी घाट यमुना तट', 'श्री वृन्दावन धाम', 0.35),
      MASTER_DARSHAN_PLATES['r2-kalindi-yamuna-arunodaya-krishna-darshan'],
      MASTER_DARSHAN_PLATES['r2-yamuna-tira-swarna-sandhya-krishna-darshan'],
      MASTER_DARSHAN_PLATES['r2-bansivat-prabhat-murali-naad-krishna']
    );
  } else if (key.includes('barsana') || key.includes('बरसाना') || key.includes('radharani') || key.includes('राधारानी') || key.includes('लाड़िली') || key.includes('मोरकुटी')) {
    candidates.push(
      buildCustomChoice('/assets/temples/barsana-radharani.webp', 'श्री लाड़िली जी महल', 'बरसाना धाम', 0.28),
      MASTER_DARSHAN_PLATES['barsana-ladili'],
      MASTER_DARSHAN_PLATES['barsana-mandap'],
      MASTER_DARSHAN_PLATES['r2-braj-rangotsav-holi-gulal-krishna-celebration'],
      MASTER_DARSHAN_PLATES['r2-indradhanushi-mor-pankh-niharate-shyam']
    );
  } else if (key.includes('ayodhya') || key.includes('अयोध्या') || key.includes('ram') || key.includes('राम') || key.includes('सरयू') || key.includes('चित्रकूट')) {
    candidates.push(
      MASTER_DARSHAN_PLATES['r2-bal-rama-sarayu-sunrise-prarthana-ayodhya'],
      MASTER_DARSHAN_PLATES['r2-swarnim-prabhat-ayodhya-raghav-lalla-darshan'],
      MASTER_DARSHAN_PLATES['r2-ayodhya-kanak-bhavan-prabhat-bal-rama'],
      MASTER_DARSHAN_PLATES['ram-darbar']
    );
  } else if (key.includes('kashi') || key.includes('काशी') || key.includes('kailash') || key.includes('कैलाश') || key.includes('shiv') || key.includes('शिव') || key.includes('केदार') || key.includes('उज्जैन')) {
    candidates.push(
      MASTER_DARSHAN_PLATES['r2-sharad-indu-kailash-shiva-nandi-dhyana'],
      MASTER_DARSHAN_PLATES['r2-bal-shiva-himalayan-sunrise-kailash-darshan'],
      MASTER_DARSHAN_PLATES['r2-anandamaya-bal-shiva-trishul-damaru-darshan'],
      MASTER_DARSHAN_PLATES['r2-nataraja-bal-shiva-ananda-tandava-darshan']
    );
  } else if (key.includes('bihari') || key.includes('बिहारी') || key.includes('nidhivan') || key.includes('निधिवन') || key.includes('seva') || key.includes('सेवा')) {
    candidates.push(
      buildCustomChoice('/assets/temples/banke-bihari-v2.webp', 'श्री बांके बिहारी मंदिर', 'श्री वृन्दावन धाम', 0.25),
      MASTER_DARSHAN_PLATES['r2-nikunj-lata-jhanki-darshan-bihari-ji'],
      MASTER_DARSHAN_PLATES['r2-swarna-nikunj-vatika-bal-bihari-darshan'],
      buildCustomChoice('/assets/temples/banke-bihari-gate.webp', 'बांके बिहारी प्रवेश द्वार', 'वृन्दावन धाम', 0.3)
    );
  } else if (key.includes('vallabh') || key.includes('वल्लभ') || key.includes('hit')) {
    candidates.push(
      MASTER_DARSHAN_PLATES['radhavallabh-peacock'],
      buildCustomChoice('/assets/temples/radha-vallabh.webp', 'श्री राधावल्लभ देवालय', 'वृन्दावन धाम', 0.28),
      MASTER_DARSHAN_PLATES['barsana-radhavallabh'],
      MASTER_DARSHAN_PLATES['r2-venu-madhuri-bihag-prabhat-shyam-sundar']
    );
  } else if (key.includes('raman') || key.includes('रमण')) {
    candidates.push(
      MASTER_DARSHAN_PLATES['radharaman-yugal'],
      MASTER_DARSHAN_PLATES['radharaman-rajat'],
      MASTER_DARSHAN_PLATES['radharaman-mukharavind'],
      MASTER_DARSHAN_PLATES['r2-sandhya-dipotsav-jyoti-darshan-krishna']
    );
  }

  const contextual = resolveDarshanVariations(
    {
      category: 'धाम व लीला',
      subtitle: place.nameDevanagari,
      textSnippet: `${place.regionNameHindi || ''} ${place.briefSignificance || ''}`,
      verseSeed: `dham_${seedKey}`,
    },
    count + 2
  );

  const merged = [...candidates.filter(Boolean), ...contextual];
  const out: DarshanVisualChoice[] = [];
  const seen = new Set<string>();
  const rot = hashDarshanSeed(seedKey) % Math.max(1, candidates.length || 1);
  const rotated = candidates.length > 1
    ? [...candidates.slice(rot), ...candidates.slice(0, rot), ...contextual]
    : merged;

  for (const item of rotated) {
    if (!item || seen.has(item.src)) continue;
    seen.add(item.src);
    out.push(item);
    if (out.length >= count) break;
  }
  return out;
};

export const getDhamArtwork = (place: {
  id?: string;
  slug?: string;
  region?: string;
  nameDevanagari?: string;
}): string => getDhamArtworkVariations(place, 1)[0]?.src || '/assets/darshan/barsana-nikunj-lata.webp';

/** Multi-Variation Nitya Upasana (Aarti, Chalisa, Stotra, Mantra, Bhajan) Darshan Resolver */
export const getRitualArtworkVariations = (
  ritual: {
    id?: string;
    slug?: string;
    category?: string;
    deityDevanagari?: string;
    titleDevanagari?: string;
  },
  count = 4
): DarshanVisualChoice[] => {
  const key = `${ritual.id || ''} ${ritual.slug || ''} ${ritual.deityDevanagari || ''} ${ritual.titleDevanagari || ''}`.toLowerCase();
  const seedKey = `${ritual.slug || ritual.id || ritual.titleDevanagari || 'seva'}`;
  const candidates: DarshanVisualChoice[] = [];

  if (key.includes('hanuman') || key.includes('हनुमान') || key.includes('bajrang') || key.includes('बजरंग') || key.includes('sankat')) {
    candidates.push(
      MASTER_DARSHAN_PLATES['r2-hanuman-sundarkand-ocean-leap-dawn-darshan'],
      MASTER_DARSHAN_PLATES['r2-bal-hanuman-surya-udana-divya-leela'],
      MASTER_DARSHAN_PLATES['r2-anjani-nandan-bal-hanuman-surya-leela'],
      MASTER_DARSHAN_PLATES['ram-darbar']
    );
  } else if (key.includes('ram') || key.includes('राम') || key.includes('raghu') || key.includes('रघु') || key.includes('janaki') || key.includes('सीता')) {
    candidates.push(
      MASTER_DARSHAN_PLATES['r2-bal-rama-sarayu-sunrise-prarthana-ayodhya'],
      MASTER_DARSHAN_PLATES['r2-swarnim-prabhat-ayodhya-raghav-lalla-darshan'],
      MASTER_DARSHAN_PLATES['r2-kodanda-rama-divine-archer-sunset-darshan'],
      MASTER_DARSHAN_PLATES['r2-ayodhya-kanak-bhavan-prabhat-bal-rama'],
      MASTER_DARSHAN_PLATES['ram-darbar']
    );
  } else if (key.includes('shiv') || key.includes('शिव') || key.includes('rudra') || key.includes('रुद्र') || key.includes('mahadev') || key.includes('महादेव') || key.includes('shankar') || key.includes('शंकर')) {
    candidates.push(
      MASTER_DARSHAN_PLATES['r2-sharad-indu-kailash-shiva-nandi-dhyana'],
      MASTER_DARSHAN_PLATES['r2-bal-shiva-himalayan-sunrise-kailash-darshan'],
      MASTER_DARSHAN_PLATES['r2-anandamaya-bal-shiva-trishul-damaru-darshan'],
      MASTER_DARSHAN_PLATES['r2-nataraja-bal-shiva-ananda-tandava-darshan']
    );
  } else if (key.includes('damodar') || key.includes('दामोदर') || key.includes('kartik') || key.includes('कार्तिक')) {
    candidates.push(
      MASTER_DARSHAN_PLATES['r2-damodar-ukhal-bandhan-yamalarjuna-leela'],
      MASTER_DARSHAN_PLATES['r2-sandhya-dipotsav-jyoti-darshan-krishna'],
      MASTER_DARSHAN_PLATES['r2-bal-krishna-makhan-leela-gwal-bal-gokul'],
      MASTER_DARSHAN_PLATES['panch-aarti']
    );
  } else if (key.includes('govardhan') || key.includes('गोवर्धन') || key.includes('giriraj') || key.includes('गिरिराज')) {
    candidates.push(
      MASTER_DARSHAN_PLATES['r2-shri-giriraj-govardhan-dharan-leela-vrindavan'],
      MASTER_DARSHAN_PLATES['r2-giridhar-govardhan-brajwasi-raksha-darshan'],
      MASTER_DARSHAN_PLATES['r2-go-vatsa-swarna-prabhat-gopal-vrindavan'],
      MASTER_DARSHAN_PLATES['radharaman-pitambar']
    );
  } else if (key.includes('radha') || key.includes('राधा') || key.includes('kishori') || key.includes('बरसाना')) {
    candidates.push(
      MASTER_DARSHAN_PLATES['barsana-kishori'],
      MASTER_DARSHAN_PLATES['barsana-ladili'],
      MASTER_DARSHAN_PLATES['r2-sunlit-pushpa-nikunj-krishna-madhuri'],
      MASTER_DARSHAN_PLATES['radharaman-yugal'],
      MASTER_DARSHAN_PLATES['radhavallabh-peacock']
    );
  }

  const contextual = resolveDarshanVariations(
    {
      subtitle: ritual.titleDevanagari,
      textSnippet: `${ritual.deityDevanagari || ''} ${ritual.category || ''} आरती स्तोत्र`,
      verseSeed: `ritual_${seedKey}`,
    },
    count + 3
  );

  const out: DarshanVisualChoice[] = [];
  const seen = new Set<string>();
  const h = hashDarshanSeed(seedKey);
  const base = candidates.filter(Boolean);
  const rotatedBase = base.length > 1 ? [...base.slice(h % base.length), ...base.slice(0, h % base.length)] : base;

  for (const item of [...rotatedBase, ...contextual]) {
    if (!item || seen.has(item.src)) continue;
    seen.add(item.src);
    out.push(item);
    if (out.length >= count) break;
  }
  return out;
};

export const getRitualArtwork = (ritual: {
  id?: string;
  slug?: string;
  category?: string;
  deityDevanagari?: string;
  titleDevanagari?: string;
}): string => getRitualArtworkVariations(ritual, 1)[0]?.src || '/assets/darshan/radharaman-panch-aarti.webp';

/** Multi-Variation Katha / Leela Story Illustration Resolver (4 distinct variations per Story!) */
export const getKathaArtworkVariations = (
  story: {
    id?: string;
    slug?: string;
    category?: string;
    titleDevanagari?: string;
    summary?: string;
  },
  count = 4
): DarshanVisualChoice[] => {
  const seedKey = `${story.slug || story.id || story.titleDevanagari || 'katha'}`;
  return resolveDarshanVariations(
    {
      category: story.category,
      subtitle: story.titleDevanagari,
      textSnippet: `${story.titleDevanagari || ''} ${story.summary || ''}`,
      verseSeed: `story_${seedKey}`,
    },
    count
  );
};

export const getKathaArtwork = (story: {
  id?: string;
  slug?: string;
  category?: string;
  titleDevanagari?: string;
}): string => getKathaArtworkVariations(story, 1)[0]?.src || '/assets/darshan/barsana-nikunj-lata.webp';

/** Multi-Variation Raga Mood Visual Resolver for /ragas & /raga/:slug */
export const getRagaArtworkVariations = (
  raga: {
    slug: string;
    name: string;
    mood?: 'morning' | 'midday' | 'evening' | 'festival' | 'all';
  },
  count = 4
): DarshanVisualChoice[] => {
  const moodHints: Record<string, string> = {
    morning: 'प्रभात मंगला वेणु कमल बंशीवट अरुणोदय',
    midday: 'राजभोग लड्डू गोपाल गोचारण सरोवर निकुंज',
    evening: 'संध्या गोधूलि दीप जुगनू शरद चन्द्र रात्रि आरती',
    festival: 'पावस मल्हार वर्षा होरी फाग उत्सव फूल',
    all: 'वेणु मुरली निकुंज वृन्दावन',
  };
  return resolveDarshanVariations(
    {
      raga: raga.name,
      subtitle: raga.name,
      textSnippet: moodHints[raga.mood || 'all'] || raga.name,
      verseSeed: `raga_${raga.slug}`,
    },
    count
  );
};

/** Multi-Variation Theme / Utsav Hub Visual Resolver for /themes & /theme/:slug */
export const getThemeArtworkVariations = (
  theme: {
    slug: string;
    nameDevanagari: string;
    nameEnglish?: string;
    description?: string;
  },
  count = 4
): DarshanVisualChoice[] => {
  return resolveDarshanVariations(
    {
      themeSlug: theme.slug,
      subtitle: theme.nameDevanagari,
      textSnippet: `${theme.nameDevanagari} ${theme.nameEnglish || ''} ${theme.description || ''}`,
      verseSeed: `theme_${theme.slug}`,
    },
    count
  );
};

/** Multi-Variation Epic & Chapter Darshan Resolver (Kanda & Skandha aware!) */
export const getEpicChapterVariations = (
  granthaId: string,
  chapterName?: string,
  verseSeed?: string | number,
  count = 4
): DarshanVisualChoice[] => {
  return resolveDarshanVariations(
    {
      granthaId,
      category: 'महाग्रंथ',
      subtitle: chapterName,
      textSnippet: chapterName,
      verseSeed: verseSeed ?? `${granthaId}_${chapterName || '1'}`,
    },
    count
  );
};

/** Exact CSS object-position focal crop per image asset */
export const getArtworkObjectPosition = (src: string): string => {
  if (!src) return 'object-center';
  const r2Match = Object.values(MASTER_DARSHAN_PLATES).find((p) => p.src === src);
  if (r2Match) {
    const pct = Math.round(r2Match.focusY * 100);
    if (pct <= 22) return 'object-top';
    if (pct >= 46 && pct <= 54) return 'object-center';
    return 'object-[center_38%]';
  }
  if (src.includes('/assets/saints/') || src.includes('sant-') || src.includes('katha-janaki') || src.includes('katha-raghunath') || src.includes('katha-ram-darbar')) {
    return 'object-top';
  }
  if (src.includes('neel-mandap') || src.includes('yugal-mandap')) return 'object-[center_66%]';
  if (src.includes('phoolbangla') || src.includes('neelamber-throne')) return 'object-[center_60%]';
  if (src.includes('radharaman-yugal.webp')) return 'object-[center_46%]';
  if (src.includes('nupur-charan') || src.includes('hasta-kamal') || src.includes('neel-kamal') || src.includes('swarna-murali')) {
    return 'object-center';
  }
  return 'object-[center_24%]';
};

/** Reader Sanctuary single contemplative plate (backwards-compatible wrapper) */
export const getEpicDarshanVisual = (
  granthaId: string,
  verseSeed?: string | number
): { src: string; caption: string } => {
  const plate = getEpicChapterVariations(granthaId, undefined, verseSeed, 1)[0];
  if (!plate) {
    return { src: '/assets/temples/diya-pujan.webp', caption: 'पावन दीपदान व आराधना' };
  }
  return {
    src: plate.src,
    caption: `${plate.label} • ${plate.mandir}`,
  };
};
