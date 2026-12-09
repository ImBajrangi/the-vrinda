/**
 * Shared pure SEO metadata formatters for Rasik Padas across Edge SSR, Node SSR, and React Client.
 * Keeps Google SERP titles crisp & untruncated (~55-64 chars) while maximizing Hindi + Hinglish match intent.
 */

export interface PadSeoFaqItem {
  q: string;
  a: string;
}

export function cleanPadSeoTitle(rawTitle: string): string {
  return (rawTitle || '')
    .split(' - ')[0]
    .replace(/^॥\s*|\s*॥$/g, '')
    .trim();
}

/**
 * Formats an untruncated high-CTR title (`<= ~64 chars` target) that ALWAYS preserves `author`
 * for test-seo-ssr Gate 9 compatibility while preventing ugly mid-word SERP truncation.
 */
export function formatPadSeoTitle(
  rawTitle: string,
  author: string,
  _granthaLabel?: string
): string {
  const cleanTitle = cleanPadSeoTitle(rawTitle) || 'पावन रसिक पद';
  const cleanAuthor = (author || 'रसिक संत').trim();
  const base = `${cleanTitle} — ${cleanAuthor}`;

  const withLyricsBrand = `${base} | Lyrics व भावार्थ • वृन्दोपनिषद्`;
  if (withLyricsBrand.length <= 64) return withLyricsBrand;

  const withLyricsPad = `${base} | Lyrics, पद व भावार्थ`;
  if (withLyricsPad.length <= 64) return withLyricsPad;

  const withLyricsOnly = `${base} | Lyrics व भावार्थ`;
  if (withLyricsOnly.length <= 66) return withLyricsOnly;

  const withBhavarth = `${base} | भावार्थ`;
  if (withBhavarth.length <= 68) return withBhavarth;

  return base;
}

/**
 * Generates a verse-first 145-165 char meta description with Roman/Hinglish search hook,
 * Bhavarth promise, Raga, and verified Poet/Grantha attribution.
 */
export function formatPadSeoDescription(params: {
  firstLine?: string;
  titleClean: string;
  romanTitle?: string;
  author: string;
  granthaLabel: string;
  ragaName?: string;
}): string {
  const { firstLine, titleClean, romanTitle, author, granthaLabel, ragaName } = params;
  const line = (firstLine || titleClean).replace(/\s+/g, ' ').trim();
  const excerpt = line.length > 68 ? `${line.slice(0, 66)}…` : line;
  const romanPhrase = romanTitle ? romanTitle.split(' ').slice(0, 6).join(' ').trim() : '';
  const romanHook =
    romanPhrase.length > 2
      ? ` (${romanPhrase} Lyrics in Hindi)`
      : ' (Lyrics in Hindi)';
  const ragaPart = ragaName ? ` • राग ${ragaName}` : '';
  return `«${excerpt}»${romanHook} — पढ़ें ${titleClean} का मूल पाठ व सरल हिंदी भावार्थ। रचयिता: ${author} (${granthaLabel}${ragaPart})।`;
}

/**
 * Multi-script Devanagari + Hinglish/Roman search keywords for a sacred pad.
 */
export function buildPadSeoKeywords(params: {
  padTitle: string;
  romanTitle?: string;
  author: string;
  granthaLabel: string;
  ragaName?: string;
}): string[] {
  const { padTitle, romanTitle, author, granthaLabel, ragaName } = params;
  const roman = (romanTitle || '').trim();
  const keywords = [
    padTitle,
    `${padTitle} भावार्थ`,
    `${padTitle} अर्थ`,
    `${padTitle} lyrics`,
    author,
    `${author} पद`,
    granthaLabel,
    ...(roman
      ? [
          roman,
          `${roman} lyrics`,
          `${roman} meaning in hindi`,
          `${roman} bhavarth`,
        ]
      : []),
    ...(ragaName ? [`राग ${ragaName}`, `Raga ${ragaName} padas`] : []),
    'vrindavan rasik vani',
    'braj ras padavali',
    'vrindopnishad',
  ];
  return Array.from(new Set(keywords.filter(Boolean)));
}

export interface PadSemanticProfile {
  traditionLabel: string;
  rasaLabel: string;
  bhavaLabel: string;
  focusDevanagari: string;
  essenceSummary: string;
  genreEnglish: string;
  genreLabelEnglish: string;
}

/**
 * Dynamically derives tradition, devotional focus, rasa, and schema genre from
 * actual verse text, poet metadata, collection description, and matched themes.
 */
export function derivePadSemanticProfile(params: {
  padTitle: string;
  openingVerse?: string;
  author: string;
  saintTradition?: string;
  granthaLabel: string;
  granthaCategory?: string;
  granthaDescription?: string;
  themeLabel?: string;
  ragaName?: string;
}): PadSemanticProfile {
  const {
    padTitle,
    openingVerse = '',
    author,
    saintTradition = '',
    granthaLabel,
    granthaDescription = '',
    themeLabel = '',
    ragaName = '',
  } = params;

  const haystack = `${padTitle} ${openingVerse} ${author} ${granthaLabel} ${themeLabel}`.trim();
  const cleanTrad = saintTradition.trim();

  if (/ताण्डव|शिव|शंकर|महादेव|रूद्र|रुद्र|भैरव|भोलेनाथ/u.test(haystack) && !/शिव धनुष/u.test(haystack)) {
    return {
      traditionLabel: cleanTrad || 'शैव भक्ति एवं स्तोत्र परंपरा',
      rasaLabel: 'शैव स्तुति व वीर-भक्ति रस',
      bhavaLabel: 'भगवान शिव की स्तुति व दिव्य महिमा',
      focusDevanagari: 'भगवान आशुतोष शिव के दिव्य स्वरूप, ताण्डव-महिमा और शरणागति',
      essenceSummary: `${author} द्वारा प्रस्तुत "${padTitle}" स्तोत्र भगवान शिव के ऐश्वर्य, करुणा और आत्मिक एकाग्रता का गान करता है।${granthaDescription ? ` ${granthaDescription}` : ''}`,
      genreEnglish: 'Sacred Shaiva Stotra & Devotional Hymn',
      genreLabelEnglish: 'Shaiva devotional hymn',
    };
  }

  if (/दुर्गा|भवानी|अम्बा|अम्बिका|चण्डी|काली|शैलपुत्री|लक्ष्मी|सरस्वती|परमेशानि/u.test(haystack)) {
    return {
      traditionLabel: cleanTrad || 'शाक्त (आदिशक्ति) स्तोत्र व उपासना परंपरा',
      rasaLabel: 'मातृ-भक्ति एवं स्तुति रस',
      bhavaLabel: 'भगवती शक्ति व करुणा का वंदन',
      focusDevanagari: 'आदिशक्ति जगदम्बा के करुणामय स्वरूप और अभय-वरद कृपा',
      essenceSummary: `"${padTitle}" (${granthaLabel}) में आदिशक्ति के दिव्य स्वरूप की वंदना और साधक के अंतःकरण की शुद्धि का वर्णन है।${granthaDescription ? ` ${granthaDescription}` : ''}`,
      genreEnglish: 'Sacred Devi Stotra & Shakta Devotional Hymn',
      genreLabelEnglish: 'Shakta devotional hymn',
    };
  }

  if (/सीता|सिया|रघुवर|राम\s|रामचंद्र|जानकी|अवध|अयोध्या|हनुमान|अंजनि|बजरंग|धनुष/u.test(haystack)) {
    return {
      traditionLabel: cleanTrad || 'रामाश्रयी एवं सगुण रामभक्ति परंपरा',
      rasaLabel: 'दास्य, वात्सल्य एवं श्रीराम-भक्ति रस',
      bhavaLabel: 'प्रभु श्रीसीताराम के पावन चरित्र व अनन्य निष्ठा',
      focusDevanagari: 'प्रभु श्रीराम, माता जानकी व श्रीहनुमत् भक्ति के मर्यादा-पूर्ण प्रसंग',
      essenceSummary: `${author} कृत "${padTitle}" में श्रीसीताराम जी की पावन लीला, शील-सौंदर्य व दास्य भक्ति की मार्मिक अभिव्यक्ति है।${granthaDescription ? ` ${granthaDescription}` : ''}`,
      genreEnglish: 'Sacred Ram Bhakti Pad & Devotional Verse',
      genreLabelEnglish: 'Ram Bhakti verse',
    };
  }

  if (/कबीर|कबिरा|नानक|रैदास|दादू|रहीम|नामदेव|मलूक|निर्गुण|निर्गुन|बुल्ले|संत मत|चेतावनी/u.test(haystack)) {
    return {
      traditionLabel: cleanTrad || 'संत-काव्य एवं निर्गुण-भक्ति परंपरा',
      rasaLabel: 'ज्ञान-वैराग्य एवं नाम-स्मरण रस',
      bhavaLabel: 'आत्म-जागृति, नाम-निष्ठा और सत्य का बोध',
      focusDevanagari: 'निरंतर भगवन्नाम-स्मरण, वैराग्य और आंतरिक शुचिता का उपदेश',
      essenceSummary: `${author} की यह साखी/वाणी ("${padTitle}") बाह्य आडंबरों से ऊपर उठकर प्रभु-स्मरण, विवेक और सरल भक्ति का मार्गदर्शन करती है।`,
      genreEnglish: 'Sacred Sant Vani & Spiritual Poetry',
      genreLabelEnglish: 'classical Sant Vani poem',
    };
  }

  const resolvedTradition = cleanTrad
    ? `${cleanTrad} भक्ति परंपरा`
    : /सूरदास|परमानंद|कुम्भनदास|अष्टछाप|गोविन्द स्वामी|नन्ददास/u.test(haystack)
      ? 'पुष्टिमार्ग (अष्टछाप) कृष्ण-भक्ति परंपरा'
      : 'ब्रज रसिक एवं वैष्णव भक्ति परंपरा';

  const dynamicFocus = themeLabel
    ? `${themeLabel} विषयक ब्रजभाव, श्रीराधा-कृष्ण लीला-माधुरी एवं अनन्य भक्ति`
    : 'श्री प्रिया-प्रियतम (श्रीराधा-कृष्ण) के दिव्य स्वरूप, लीला-माधुरी और अनन्य भक्ति-भाव';

  const ragaNote = ragaName ? ` राग ${ragaName} के स्वर-संयोजन के साथ यह पद गायन-ध्यान में विशेष सहायक है।` : '';

  return {
    traditionLabel: resolvedTradition,
    rasaLabel: `${themeLabel ? `${themeLabel} • ` : ''}माधुर्य व शृंगार-भक्ति रस`,
    bhavaLabel: cleanTrad ? `${cleanTrad} धारा की अनन्य रसोपासना` : 'शरणागति, लीला-गान एवं नामानुराग',
    focusDevanagari: dynamicFocus,
    essenceSummary: `${author} द्वारा रचित "${padTitle}" (${granthaLabel}) में ${dynamicFocus} का सजीव चित्रण मिलता है।${ragaNote}${granthaDescription ? ` ${granthaDescription}` : ''}`,
    genreEnglish: themeLabel ? `Sacred Indian Devotional Poetry (${themeLabel})` : 'Sacred Indian Bhakti Literature & Padavali',
    genreLabelEnglish: cleanTrad ? `${cleanTrad} devotional composition` : 'classical devotional composition',
  };
}

/**
 * Bilingual Hindi + Hinglish/English FAQs so Google matches both vernacular and Romanized queries
 * using dynamic per-pad tradition, theme, raga, and opening line context.
 */
export function buildPadSeoFaqs(params: {
  padTitle: string;
  romanTitle?: string;
  author: string;
  granthaLabel: string;
  ragaName?: string;
  firstLine?: string;
  saintTradition?: string;
  themeLabel?: string;
  granthaDescription?: string;
  openingVerse?: string;
}): PadSeoFaqItem[] {
  const {
    padTitle,
    romanTitle,
    author,
    granthaLabel,
    ragaName,
    firstLine,
    saintTradition,
    themeLabel,
    granthaDescription,
    openingVerse,
  } = params;
  const cleanTitle = cleanPadSeoTitle(padTitle);
  const romanLabel = romanTitle || cleanTitle;
  const linePreview = (firstLine || cleanTitle).split('\n')[0].trim();
  const profile = derivePadSemanticProfile({
    padTitle: cleanTitle,
    openingVerse: openingVerse || firstLine,
    author,
    saintTradition,
    granthaLabel,
    granthaDescription,
    themeLabel,
    ragaName,
  });

  return [
    {
      q: `${cleanTitle} के रचयिता कौन हैं और यह किस ग्रंथ में संकलित है?`,
      a: `"${cleanTitle}" के रचयिता ${author} हैं। यह रचना ${profile.traditionLabel} से जुड़े पावन संग्रह "${granthaLabel}" का भाग है${ragaName ? ` और शास्त्रीय राग ${ragaName} में निबद्ध है` : ''}।`,
    },
    {
      q: `${cleanTitle} का मुख्य विषय और आध्यात्मिक संदेश क्या है?`,
      a: `«${linePreview}» से आरंभ होने वाले इस पद में ${profile.focusDevanagari} का भावपूर्ण वर्णन मिलता है।`,
    },
    {
      q: `What are the Hindi lyrics and meaning of ${romanLabel}?`,
      a: `"${romanLabel}" (${cleanTitle}) is a ${profile.genreLabelEnglish} composed by ${author} in ${granthaLabel}${ragaName ? `, set in Raga ${ragaName}` : ''}. Complete Devanagari lyrics, Roman transliteration, and Hindi meaning are presented above.`,
    },
  ];
}
