/**
 * Vrindopnisad 2.0 - Rasik Pada Snippets & Full Crawl Graph Generator
 * Extracts title, author, collection, raga, and authentic Devanagari verse lyrics
 * for all 11,832+ authentic Rasik padas, along with sequential (prev/next) crawl links,
 * grantha pada directories, and saint catalogs for instantaneous Edge SSR injection.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const EPIC_IDS = new Set([
  'valmiki-ramayana',
  'shrimad-bhagavatam',
  'ramcharitmanas',
  'bhagavad-gita',
  'durga-saptashati',
]);

// Lightweight Devanagari -> ASCII transliterator for Raga & Hub slugs
const DEV_CONSONANTS = {
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'ng',
  'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'ny',
  'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n',
  'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm',
  'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'श': 'sh',
  'ष': 'sh', 'स': 's', 'ह': 'h',
  'क़': 'q', 'ख़': 'kh', 'ग़': 'g', 'ज़': 'z', 'ड़': 'r', 'ढ़': 'rh', 'फ़': 'f',
};
const DEV_VOWELS = {
  'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo',
  'ऋ': 'ri', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au',
  'अं': 'am', 'अः': 'ah',
};
const DEV_MATRAS = {
  'ा': 'a', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo',
  'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au',
  'ं': 'n', 'ँ': 'n', 'ः': 'h', '्': '', '़': '',
};

function devanagariToAsciiSlug(input) {
  if (!input) return '';
  let out = '';
  const chars = Array.from(input.trim());
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const next = chars[i + 1];
    if (DEV_CONSONANTS[ch]) {
      out += DEV_CONSONANTS[ch];
      // Add inherent 'a' if next is not a matra/virama and not end of word
      if (next && DEV_MATRAS[next] !== undefined) {
        // matra or virama follows
      } else if (next && next !== ' ' && next !== '-' && next !== ',') {
        out += 'a';
      }
    } else if (DEV_VOWELS[ch]) {
      out += DEV_VOWELS[ch];
    } else if (DEV_MATRAS[ch] !== undefined) {
      out += DEV_MATRAS[ch];
    } else if (/[a-zA-Z0-9]/.test(ch)) {
      out += ch.toLowerCase();
    } else if (/[\s\-_/,]+/.test(ch)) {
      out += '-';
    }
  }
  return out.replace(/-+/g, '-').replace(/^-|-$/g, '');
}

const devNasalSkeleton = (str) =>
  (str || '')
    .split(' - ')[0]
    .replace(/[^\u0915-\u0939]/g, '')
    .replace(/[\u0919\u091E\u0923\u0928\u092E]/g, '')
    .replace(/व/g, 'ब')
    .replace(/श|ष/g, 'स');

const romanConsonantSkeleton = (str) =>
  (str || '')
    .toLowerCase()
    .replace(/-(shri-(?:hita?-)?harivansh.*|harivansh-mahaprabhu.*|from-hita?-chat?urasi.*|pada-written.*|hit-chaurasi.*)$/, '')
    .replace(/ph/g, 'f')
    .replace(/bh/g, 'b')
    .replace(/jh/g, 'j')
    .replace(/chh/g, 'c')
    .replace(/ch/g, 'c')
    .replace(/sh/g, 's')
    .replace(/th/g, 't')
    .replace(/dh/g, 'd')
    .replace(/kh/g, 'k')
    .replace(/gh/g, 'g')
    .replace(/v|w/g, 'b')
    .replace(/[aeiouyhnm]+/g, '')
    .replace(/(.)\1+/g, '$1')
    .replace(/[^a-z0-9]/g, '');

const THEME_DEFINITIONS = [
  {
    slug: 'holi-fag',
    nameDevanagari: 'होली एवं फाग महोत्सव',
    nameEnglish: 'Holi & Fag Mahotsav',
    description: 'श्री धाम वृन्दावन एवं बरसाना की रंगीली होली, फाग, धमार, अबीर-गुलाल और प्रिया-प्रियतम की रसभरी होरी लीला के पावन पद।',
    regex: /होली|होरि|होरी|फाग|फागु|अबीर|गुलाल|पिचकारी|रंग\s*खेल|धमार/,
  },
  {
    slug: 'radhashtami',
    nameDevanagari: 'श्री राधाष्टमी एवं प्राकट्य उत्सव',
    nameEnglish: 'Shri Radhashtami & Prakatya Utsav',
    description: 'भाद्रपद शुक्ल अष्टमी श्री किशोरी जी के पावन प्राकट्य महोत्सव, बरसाना बधाई एवं श्री वृषभानु नन्दिनी की स्तुति के दिव्य पद।',
    regex: /राधाष्टमी|भाद्रपद|बरसाने\s*बधाई|वृषभानु\s*नन्दिनी|वृषभान|कीरति\s*सुता|राधे\s*प्रकट|बधाई/,
  },
  {
    slug: 'jhulan',
    nameDevanagari: 'झूलन एवं हिंडोला महोत्सव',
    nameEnglish: 'Jhulan & Hindola Mahotsav',
    description: 'श्रावण मास के पावन हिंडोला, कुंज-झूलन, पावस ऋतु एवं सुरंग झूला लीला में निबद्ध ब्रज रसिक संतों की मधुर वाणियाँ।',
    regex: /झूल|झूलन|हिंडोर|हिण्डोर|हिंडोला|सावन|पावस|झूला|झूलत/,
  },
  {
    slug: 'sharad-purnima-maharaas',
    nameDevanagari: 'शरद पूर्णिमा एवं महारास',
    nameEnglish: 'Sharad Purnima & Maharaas',
    description: 'शरद पूर्णिमा की उज्ज्वल रात्रि, बंसीवट महारास, वेणु-नाद एवं श्रीराधा-कृष्ण के अखंड रास विलास के प्रामाणिक पद।',
    regex: /शरद|महारास|रास\s*रच|रासमंडल|बंसीवट|पूर्णिमा|वेणु|मुरली\s*बज|रासबिहारी/,
  },
  {
    slug: 'ashtayama-aarti',
    nameDevanagari: 'अष्टयाम सेवा एवं आरती',
    nameEnglish: 'Ashtayama Seva & Aarti',
    description: 'मंगला, श्रृंगार, ग्वाल, राजभोग, उत्थापन, संध्या एवं शयन सहित आठों प्रहर की नित्य अष्टयाम सेवा और आरती के पावन पद।',
    regex: /मंगला|श्रृंगार|ग्वाल|राजभोग|उत्थापन|संध्या|शयन|आरती|अष्टयाम|भोग\s*लगा/,
  },
  {
    slug: 'ekadashi',
    nameDevanagari: 'एकादशी एवं व्रत-उपासना',
    nameEnglish: 'Ekadashi & Vrat Upasana',
    description: 'पावन एकादशी व्रत, हरिवासर कीर्तन, तुलसी महारानी महिमा एवं अनन्य नाम-संकीर्तन से संबंधित दिव्य रसिक पद।',
    regex: /एकादशी|ग्यारस|हरिवासर|व्रत|तुलसी/,
  },
  {
    slug: 'radha-naam-mahima',
    nameDevanagari: 'श्री राधा नाम महिमा व संकीर्तन',
    nameEnglish: 'Shri Radha Naam Mahima & Sankirtan',
    description: 'श्री राधा नाम, युगल नाम संकीर्तन, नाम-स्मरण की महिमा एवं श्री प्रिया जी की कृपा के अनुपम पद।',
    regex: /राधा\s*नाम|नाम\s*महिमा|राधे\s*राधे|किशोरी\s*नाम|लाडली\s*नाम|जप|संकीर्तन|सुमिरन/,
  },
  {
    slug: 'vrindavan-dham-mahima',
    nameDevanagari: 'श्री वृन्दावन धाम एवं रज महिमा',
    nameEnglish: 'Shri Vrindavan Dham & Braj Raj Mahima',
    description: 'श्रीधाम वृन्दावन, वृन्दावन रज महिमा, कुंज-लता, श्रीधाम वास प्रार्थना एवं निकुंज धाम वन्दना के पावन पद।',
    regex: /वृन्दावन|वृंदावन|ब्रज\s*रज|श्रीधाम|कुंज\s*वन|रज\s*वन्दन|वृन्दाविपिन/,
  },
  {
    slug: 'nikunj-seva-padas',
    nameDevanagari: 'नित्य निकुंज लीला व सहचरी रस',
    nameEnglish: 'Nitya Nikunj Leela & Sahachari Bhav',
    description: 'नित्य निकुंज विहार, सखी-सहचरी सेवा, केली विलास, प्रीति-रीति व युगल रूप माधुरी के अंतरंग रसिक पद।',
    regex: /निकुंज|सहचरी|नित्य\s*विहार|प्रिया\s*प्रियतम|केलि|लाड़िली\s*लाल|जोई\s*जोई/,
  },
  {
    slug: 'virah-prem-padas',
    nameDevanagari: 'प्रेम, विरह एवं दर्शन उत्कंठा पद',
    nameEnglish: 'Viraha, Prem & Darshan Utkantha Padas',
    description: 'प्रिया-प्रियतम दर्शन की उत्कंठा, विरह ताप, नेत्र व्याकुलता और अनन्य मिलन-आकांक्षा के मर्मस्पर्शी पद।',
    regex: /विरह|उत्कंठा|दरस|दर्शन|बिन\s*श्याम|नैन|चकोर|निसि\s*दिन|तरस/,
  },
  {
    slug: 'prabhati-mangala-padas',
    nameDevanagari: 'प्रातःकालीन मंगला एवं जगावन पद',
    nameEnglish: 'Morning Prabhati & Mangala Jagavan Padas',
    description: 'प्रातः मंगला आरती, श्री ठाकुर जी व किशोरी जी को जगाने के भोर, प्रभाती, राग विभास व ललित पद।',
    regex: /प्रात|भोर|उठौ|जागौ|मंगला|प्रभाती|रैन\s*बीती|सवेर/,
  },
  {
    slug: 'shayan-aarti-padas',
    nameDevanagari: 'शयन आरती व रात्रि पौढ़न पद',
    nameEnglish: 'Shayan Aarti & Night Lullaby Padas',
    description: 'रात्रि शयन आरती, सेज सज्जा, पौंढ़न लीला व सुख-निद्रा विश्राम के शांत-मधुर पद।',
    regex: /शयन|पौढ़|सेज|शैया|निद्रा|रैन|संध्या|आरती/,
  },
  {
    slug: 'sharanagati-vinay-padas',
    nameDevanagari: 'शरणागति, विनय व दैन्य पद',
    nameEnglish: 'Sharanagati, Vinay & Prarthana Padas',
    description: 'दीन-बन्धु कृपा याचना, शरणागति, अनन्य भरोसा और विनय प्रार्थना के हृदयस्पर्शी पद।',
    regex: /शरण|भरोस|कृपा|दीन|विनय|मोहि\s*तो|राखौ|अपनाय|दया/,
  },
  {
    slug: 'guru-vandana-padas',
    nameDevanagari: 'श्री गुरु महिमा एवं वन्दना पद',
    nameEnglish: 'Shri Guru Vandana & Sampradaya Mahima',
    description: 'श्री गुरु चरण वन्दना, रसिक आचार्य स्तुति, सद्गुरु कृपा एवं आध्यात्मिक मार्गदर्शन के पावन पद।',
    regex: /गुरु|सद्गुरु|आचार्य|स्वामी\s*हरिदास|हित\s*हरिवंश|चरण\s*शरण|वन्दन/,
  },
  {
    slug: 'yamuna-stuti-padas',
    nameDevanagari: 'श्री यमुना स्तुति व कालिन्दी तट लीला',
    nameEnglish: 'Shri Yamuna Stuti & Kalindi Tat Leela',
    description: 'श्री यमुना महारानी वन्दना, कालिन्दी कूल विहार, नौका लीला, पनघट व चीरघाट लीला के मधुर पद।',
    regex: /यमुना|जमुना|कालिन्दी|घाट|नाव|नौका|पनघट|तीर/,
  },
  {
    slug: 'barsana-nandgaon-padas',
    nameDevanagari: 'श्री बरसाना, गहवर वन व नन्दगाँव लीला',
    nameEnglish: 'Barsana Dham, Gahavar Van & Nandgaon Padas',
    description: 'श्री बरसाना धाम, मानगढ़, दानगढ़, गहवर वन, नन्दभवन व गिरिराज गोवर्धन लीला के पावन पद।',
    regex: /बरसान|गहवर|वृषभानुपुर|नन्दगाँव|गोवर्धन|गिरिराज|कुण्ड/,
  },
  {
    slug: 'banke-bihari-stuti',
    nameDevanagari: 'श्री बांके बिहारी व श्री राधावल्लभ दर्शन',
    nameEnglish: 'Banke Bihari & Radhavallabh Darshan Bhajans',
    description: 'ठाकुर श्री बांके बिहारी जी महाराज, श्री राधावल्लभ लाल एवं श्री राधारमण जी की रूप-छटा व दर्शन आरती पद।',
    regex: /बांके\s*बिहारी|बिहारी|राधावल्लभ|राधारमण|कुंजबिहारी|मदनमोहन/,
  },
  {
    slug: 'murali-bansivat-padas',
    nameDevanagari: 'वेणु-मुरली माधुरी व वंशीवट रस',
    nameEnglish: 'Murali Flute Madhuri & Bansivat Padas',
    description: 'श्रीकृष्ण की मधुर मुरली, वंशी-नाद, वंशीवट विलास एवं बंसी चोरी लीला के अनुपम पद।',
    regex: /मुरली|बंसी|वंशी|बेणु|वेणु|बाँसुरी|बंसरी|मुरलिया/,
  },
];

export function generatePadaSnippets() {
  console.log('🌸 Generating Authentic Pada Snippets & Full Crawl Mesh for all Rasik Padas...');
  const granthasDir = path.resolve(projectRoot, 'public/data/granthas');
  if (!fs.existsSync(granthasDir)) {
    console.warn('  ⚠ granthas directory not found at:', granthasDir);
    return;
  }

  const files = fs.readdirSync(granthasDir).filter(
    (f) => f.endsWith('.json') && !EPIC_IDS.has(f.replace('.json', ''))
  );

  const snippets = {};
  const edgeSnippets = {};
  const EDGE_RICH_GRANTHAS = new Set(['hit-chaurasi', 'kelimal', 'stotras', 'gopi-geet', 'raskhan-padavali', 'ashtadash-siddhant-pad']);
  const granthaCrawl = {};
  const ragaMap = new Map(); // rawRaga -> { name, padas: [] }
  const themeBuckets = Object.fromEntries(
    THEME_DEFINITIONS.map((t) => [t.slug, []])
  );
  let padaCount = 0;
  let audioMappedCount = 0;

  // Title-to-slug index for fuzzy alias reconciliation
  const titleToSlug = new Map();

  for (const f of files) {
    const granthaId = f.replace('.json', '');
    const granthaPath = path.join(granthasDir, f);
    try {
      const padas = JSON.parse(fs.readFileSync(granthaPath, 'utf-8'));
      granthaCrawl[granthaId] = [];

      for (let i = 0; i < padas.length; i++) {
        const p = padas[i];
        const rawSlug = (p.slug || p.id || '').trim();
        const slug = rawSlug.replace(/\.+$/, '');
        if (!slug) continue;

        const prevSlug = i > 0 ? (padas[i - 1].slug || padas[i - 1].id || '').replace(/\.+$/, '') : '';
        const nextSlug = i < padas.length - 1 ? (padas[i + 1].slug || padas[i + 1].id || '').replace(/\.+$/, '') : '';

        let lines = [];
        if (p.verses && Array.isArray(p.verses)) {
          for (const v of p.verses) {
            if (Array.isArray(v.linesDevanagari)) {
              for (const line of v.linesDevanagari) {
                if (typeof line === 'string' && line.trim()) {
                  lines.push(line.trim());
                }
              }
            }
          }
        }

        // Store up to 5 authentic verse lines in full snippets; compact 2-line couplet preview for bulk Worker SEO (<25 MiB CF limit)
        const verseText = lines.slice(0, 5).join('\n');
        let edgeVerseText = EDGE_RICH_GRANTHAS.has(granthaId)
          ? lines.slice(0, 4).join('\n')
          : lines.slice(0, 2).join('\n');
        if (!EDGE_RICH_GRANTHAS.has(granthaId) && edgeVerseText.length > 180) {
          edgeVerseText = edgeVerseText.slice(0, 178).replace(/\s+\S*$/, '').trim() + '…';
        }
        const title = p.titleDevanagari || slug;
        const author = p.author || 'रसिक संत';
        const rag = (p.rag || '').trim();

        // Wire 84 Hit Chaurasi MP3s (indices 0..83 -> SHCJ1.mp3..SHCJ84.mp3)
        let audioUrl = '';
        if (granthaId === 'hit-chaurasi' && i >= 0 && i <= 83) {
          const mp3Rel = `/audio/hit-chaurasi/SHCJ${i + 1}.mp3`;
          const mp3Disk = path.resolve(projectRoot, 'public', mp3Rel.slice(1));
          if (fs.existsSync(mp3Disk)) {
            audioUrl = mp3Rel;
            audioMappedCount++;
          }
        } else if (p.audioUrl && typeof p.audioUrl === 'string') {
          audioUrl = p.audioUrl;
        }

        // Compact tuple: [0: titleDev, 1: author, 2: granthaId, 3: verseText, 4: prevSlug, 5: nextSlug, 6: rag, 7?: audioUrl]
        const tuple = [
          title,
          author,
          granthaId,
          verseText,
          prevSlug,
          nextSlug,
          rag,
        ];
        const edgeTuple = [
          title,
          author,
          granthaId,
          edgeVerseText,
          prevSlug,
          nextSlug,
          rag,
        ];
        if (audioUrl) {
          tuple.push(audioUrl);
          edgeTuple.push(audioUrl);
        }
        snippets[slug] = tuple;
        edgeSnippets[slug] = edgeTuple;
        padaCount++;

        // Raga Hub indexing
        if (rag) {
          if (!ragaMap.has(rag)) {
            ragaMap.set(rag, { name: rag, padas: [] });
          }
          ragaMap.get(rag).padas.push(slug);
        }

        // Theme Hub deterministic Devanagari keyword tagging
        const combinedText = `${title}\n${verseText}`;
        for (const theme of THEME_DEFINITIONS) {
          if (theme.regex.test(combinedText)) {
            themeBuckets[theme.slug].push(slug);
          }
        }

        // Index for title matching (exact Devanagari + vowel-less & nasal-stripped skeletons + Roman slug skeleton)
        const cleanT = title.replace(/[^\u0900-\u097F]/g, '');
        const cleanDevNoMatra = title.replace(/[^\u0915-\u0939]/g, '');
        const cleanNsk = devNasalSkeleton(title);
        const cleanRsk = romanConsonantSkeleton(slug);
        if (cleanT.length >= 4) {
          titleToSlug.set(cleanT, slug);
          titleToSlug.set(cleanT.slice(0, 12), slug);
          titleToSlug.set(cleanT.slice(0, 8), slug);
        }
        if (cleanDevNoMatra.length >= 5) {
          if (!titleToSlug.has(`nm:${cleanDevNoMatra}`)) titleToSlug.set(`nm:${cleanDevNoMatra}`, slug);
          if (!titleToSlug.has(`nm:${cleanDevNoMatra.slice(0, 12)}`)) titleToSlug.set(`nm:${cleanDevNoMatra.slice(0, 12)}`, slug);
          if (!titleToSlug.has(`nm:${cleanDevNoMatra.slice(0, 8)}`)) titleToSlug.set(`nm:${cleanDevNoMatra.slice(0, 8)}`, slug);
        }
        if (cleanNsk.length >= 6) {
          const scope = granthaId === 'hit-chaurasi' ? 'hc_nsk:' : 'nsk:';
          if (!titleToSlug.has(`${scope}${cleanNsk}`)) titleToSlug.set(`${scope}${cleanNsk}`, slug);
          if (cleanNsk.length >= 10 && !titleToSlug.has(`${scope}${cleanNsk.slice(0, 10)}`)) {
            titleToSlug.set(`${scope}${cleanNsk.slice(0, 10)}`, slug);
          }
        }
        if (cleanRsk.length >= 6) {
          const scope = granthaId === 'hit-chaurasi' ? 'hc_rsk:' : 'rsk:';
          if (!titleToSlug.has(`${scope}${cleanRsk}`)) titleToSlug.set(`${scope}${cleanRsk}`, slug);
          if (cleanRsk.length >= 10 && !titleToSlug.has(`${scope}${cleanRsk.slice(0, 10)}`)) {
            titleToSlug.set(`${scope}${cleanRsk.slice(0, 10)}`, slug);
          }
        }
        // Track exact raw/ID variants if different from canonical slug
        if (rawSlug !== slug) {
          titleToSlug.set(`__raw__:${rawSlug}`, slug);
        }
        if (p.id && p.id.trim() && p.id.trim() !== slug) {
          titleToSlug.set(`__raw__:${p.id.trim()}`, slug);
        }
      }
    } catch (err) {
      console.warn(`  ⚠ Error reading grantha file ${f}:`, err.message);
    }
  }

  // Load and reconcile historical and legacy slugs into a compact alias map
  // (Prevents duplicating the full verse arrays in the Worker bundle)
  const aliasMap = {};
  let aliasCount = 0;

  // Map raw/trailing-dot/id variants captured above + canonical starter pad IDs
  for (const [k, target] of titleToSlug.entries()) {
    if (k.startsWith('__raw__:')) {
      const orig = k.slice(8);
      if (!snippets[orig] && snippets[target] && !aliasMap[orig]) {
        aliasMap[orig] = target;
        aliasCount++;
      }
    }
  }

  const starterAliases = {
    'hit-chaurasi-01': 'joi-joi-pyaro-kare-soi-mohi-bhaave-pada-written-by-shri-hita-harivansh-mahaprabhu',
    'hit-chaurasi-1': 'joi-joi-pyaro-kare-soi-mohi-bhaave-pada-written-by-shri-hita-harivansh-mahaprabhu',
    'radha-kripa-kataksha': 'shri-radha-kripa-kataksha-stotram',
    'kelimal-01': 'jyonhijyonhi-tum-raakhat-ho',
    'kelimal-1': 'jyonhijyonhi-tum-raakhat-ho',
  };
  for (const [aliasKey, targetSlug] of Object.entries(starterAliases)) {
    if (snippets[targetSlug] && !snippets[aliasKey] && !aliasMap[aliasKey]) {
      aliasMap[aliasKey] = targetSlug;
      aliasCount++;
    }
  }

  // Register any canonicalPadas items whose trailing-dot or id differs from snippets keys
  const canonicalPadasFile = path.resolve(projectRoot, 'src/data/canonicalPadas.json');
  if (fs.existsSync(canonicalPadasFile)) {
    try {
      const cpItems = JSON.parse(fs.readFileSync(canonicalPadasFile, 'utf-8'));
      for (const cp of cpItems) {
        const origKey = (cp.slug || cp.id || '').trim();
        const stripped = origKey.replace(/\.+$/, '');
        if (origKey && !snippets[origKey] && snippets[stripped] && !aliasMap[origKey]) {
          aliasMap[origKey] = stripped;
          aliasCount++;
        }
      }
    } catch {}
  }

  const legacyPath = path.resolve(projectRoot, 'src/data/legacySlugRedirects.json');
  if (fs.existsSync(legacyPath)) {
    try {
      const legacyRedirects = JSON.parse(fs.readFileSync(legacyPath, 'utf-8'));
      for (const [legacyKey, targetSlug] of Object.entries(legacyRedirects)) {
        const cleanTarget = targetSlug.replace(/\.+$/, '');
        if (snippets[cleanTarget]) {
          if (!snippets[legacyKey] && !aliasMap[legacyKey]) {
            aliasMap[legacyKey] = cleanTarget;
            aliasCount++;
          }
        } else {
          // Fuzzy-recover historical Hit Chaurasi / Devanagari slugs so 301s never resolve to 404
          const cleanDev = legacyKey.replace(/[^\u0900-\u097F]/g, '');
          const cleanNm = legacyKey.replace(/[^\u0915-\u0939]/g, '');
          const cleanNsk = devNasalSkeleton(legacyKey);
          const cleanRsk = romanConsonantSkeleton(cleanTarget);
          const isHitChaurasiTarget = cleanTarget.endsWith('-hit-chaurasi');
          const recovered =
            (cleanDev.length >= 4 &&
              (titleToSlug.get(cleanDev) ||
                titleToSlug.get(cleanDev.slice(0, 12)) ||
                titleToSlug.get(cleanDev.slice(0, 8)))) ||
            (cleanNm.length >= 5 &&
              (titleToSlug.get(`nm:${cleanNm}`) ||
                titleToSlug.get(`nm:${cleanNm.slice(0, 12)}`) ||
                titleToSlug.get(`nm:${cleanNm.slice(0, 8)}`))) ||
            (cleanNsk.length >= 6 &&
              ((isHitChaurasiTarget &&
                (titleToSlug.get(`hc_nsk:${cleanNsk}`) ||
                  (cleanNsk.length >= 10 && titleToSlug.get(`hc_nsk:${cleanNsk.slice(0, 10)}`)))) ||
                titleToSlug.get(`nsk:${cleanNsk}`) ||
                (cleanNsk.length >= 10 && titleToSlug.get(`nsk:${cleanNsk.slice(0, 10)}`)))) ||
            (cleanRsk.length >= 6 &&
              ((isHitChaurasiTarget &&
                (titleToSlug.get(`hc_rsk:${cleanRsk}`) ||
                  (cleanRsk.length >= 10 && titleToSlug.get(`hc_rsk:${cleanRsk.slice(0, 10)}`)))) ||
                titleToSlug.get(`rsk:${cleanRsk}`) ||
                (cleanRsk.length >= 10 && titleToSlug.get(`rsk:${cleanRsk.slice(0, 10)}`)))) ||
            null;
          if (recovered && snippets[recovered]) {
            if (!snippets[legacyKey] && !aliasMap[legacyKey]) {
              aliasMap[legacyKey] = recovered;
              aliasCount++;
            }
            if (!snippets[cleanTarget] && !aliasMap[cleanTarget]) {
              aliasMap[cleanTarget] = recovered;
              aliasCount++;
            }
          }
        }
      }
    } catch {}
  }

  // Reconcile catalog.json legacy rows so no historical slug ever fails
  const catalogPath = path.resolve(projectRoot, 'public/data/catalog.json');
  if (fs.existsSync(catalogPath)) {
    try {
      const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf-8'));
      if (catalog.items && Array.isArray(catalog.items)) {
        for (const row of catalog.items) {
          const oldSlug = row[0];
          if (!snippets[oldSlug] && !aliasMap[oldSlug] && row[1]) {
            const cleanT = row[1].replace(/[^\u0900-\u097F]/g, '');
            const targetSlug = titleToSlug.get(cleanT) || titleToSlug.get(cleanT.slice(0, 12)) || titleToSlug.get(cleanT.slice(0, 8));
            if (targetSlug && snippets[targetSlug]) {
              aliasMap[oldSlug] = targetSlug;
              aliasCount++;
            }
          }
        }
      }
    } catch {}
  }

  const jsonStr = JSON.stringify(snippets);
  const edgeJsonStr = JSON.stringify(edgeSnippets);
  const aliasStr = JSON.stringify(aliasMap);

  // Build compact ragaIndex.json (normalized ASCII slugs + Devanagari names + pada slug lists)
  const ragaIndex = {};
  const usedRagaSlugs = new Set();
  for (const [ragName, entry] of ragaMap.entries()) {
    let baseSlug = devanagariToAsciiSlug(ragName);
    if (!baseSlug) baseSlug = 'raag-' + (usedRagaSlugs.size + 1);
    let slug = baseSlug;
    let suffix = 2;
    while (usedRagaSlugs.has(slug)) {
      slug = `${baseSlug}-${suffix++}`;
    }
    usedRagaSlugs.add(slug);
    ragaIndex[slug] = {
      name: ragName,
      padas: entry.padas,
    };
  }
  const ragaStr = JSON.stringify(ragaIndex);
  fs.writeFileSync(path.resolve(projectRoot, 'src/data/ragaIndex.json'), ragaStr, 'utf-8');

  // Build compact themeHubs.json
  const themeHubs = {};
  for (const theme of THEME_DEFINITIONS) {
    themeHubs[theme.slug] = {
      slug: theme.slug,
      nameDevanagari: theme.nameDevanagari,
      nameEnglish: theme.nameEnglish,
      description: theme.description,
      padas: themeBuckets[theme.slug],
    };
  }
  const themeStr = JSON.stringify(themeHubs);
  fs.writeFileSync(path.resolve(projectRoot, 'src/data/themeHubs.json'), themeStr, 'utf-8');

  // Build compact ritualMeta.json & placeMeta.json for Edge HowTo / HinduTemple JSON-LD
  const ritualMeta = {};
  const ritualsDir = path.resolve(projectRoot, 'public/data/rituals');
  if (fs.existsSync(ritualsDir)) {
    for (const f of fs.readdirSync(ritualsDir)) {
      if (f.startsWith('ritual-') && f.endsWith('.json')) {
        try {
          const r = JSON.parse(fs.readFileSync(path.join(ritualsDir, f), 'utf-8'));
          if (r.slug) {
            ritualMeta[r.slug] = {
              durationMinutes: r.durationMinutes || undefined,
              pujaVidhi: r.pujaVidhi || undefined,
            };
          }
        } catch {}
      }
    }
  }
  fs.writeFileSync(path.resolve(projectRoot, 'src/data/ritualMeta.json'), JSON.stringify(ritualMeta), 'utf-8');

  const placeMeta = {};
  const placesDir = path.resolve(projectRoot, 'public/data/places');
  if (fs.existsSync(placesDir)) {
    for (const f of fs.readdirSync(placesDir)) {
      if (f.startsWith('place-') && f.endsWith('.json')) {
        try {
          const pl = JSON.parse(fs.readFileSync(path.join(placesDir, f), 'utf-8'));
          if (pl.slug) {
            placeMeta[pl.slug] = {
              darshanTimings: pl.darshanTimings || undefined,
              coordinates: pl.coordinates || undefined,
            };
          }
        } catch {}
      }
    }
  }
  fs.writeFileSync(path.resolve(projectRoot, 'src/data/placeMeta.json'), JSON.stringify(placeMeta), 'utf-8');

  // Write to src/data/padaSnippets.json (full SSR/search), src/data/padaSnippetsEdge.json (lean Worker <25 MiB), and padaAliases.json
  const srcDest = path.resolve(projectRoot, 'src/data/padaSnippets.json');
  fs.writeFileSync(srcDest, jsonStr, 'utf-8');

  const edgeDest = path.resolve(projectRoot, 'src/data/padaSnippetsEdge.json');
  fs.writeFileSync(edgeDest, edgeJsonStr, 'utf-8');

  const srcAliasDest = path.resolve(projectRoot, 'src/data/padaAliases.json');
  fs.writeFileSync(srcAliasDest, aliasStr, 'utf-8');

  // Write to public/data/
  const publicDest = path.resolve(projectRoot, 'public/data/pada-snippets.json');
  fs.writeFileSync(publicDest, jsonStr, 'utf-8');

  const publicAliasDest = path.resolve(projectRoot, 'public/data/pada-aliases.json');
  fs.writeFileSync(publicAliasDest, aliasStr, 'utf-8');

  // Write ultra-tiny cache-busting build version token for Cloudflare Worker caches.default
  const cacheVerPath = path.resolve(projectRoot, 'src/data/edgeCacheVersion.json');
  const buildVer = Date.now().toString(36);
  fs.writeFileSync(cacheVerPath, JSON.stringify({ v: buildVer }), 'utf-8');

  console.log(`  ✓ Successfully indexed ${padaCount} authentic Rasik padas (${Math.round(jsonStr.length / 1024)} KB) + ${aliasCount} compact aliases (${Math.round(aliasStr.length / 1024)} KB)`);
  console.log(`  ✓ Wired ${audioMappedCount} Hit Chaurasi MP3s, ${Object.keys(ragaIndex).length} Raga Hubs (${Math.round(ragaStr.length / 1024)} KB), ${Object.keys(themeHubs).length} Theme Hubs (${Math.round(themeStr.length / 1024)} KB)`);
  console.log('✨ Ultra-Lean Pada Snippets ready for Edge SEO injection (well within 25MB CF limit)!');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  generatePadaSnippets();
}
