/**
 * Vrindopnisad 2.0 - Dynamic SEO & Schema.org Structured Data Service
 * Provides full OpenGraph, Twitter Cards, Canonical Links, and Google JSON-LD schema
 * for sacred literature, padas, granthas, and devotional views.
 * Supports both client-side DOM mutation and dynamic SSR server injection.
 */

import { SacredPad } from '../types/devotional';
import { NavTab } from '../components/common/FloatingNavbar';
import {
  formatPadSeoTitle,
  formatPadSeoDescription,
  buildPadSeoKeywords,
} from '../utils/seoTitleFormatter';

export interface SEOConfig {
  title?: string;
  description?: string;
  canonicalUrl?: string;
  keywords?: string[];
  ogType?: 'website' | 'article' | 'book';
  ogImage?: string;
  ogImageAlt?: string;
  ogImageWidth?: number;
  ogImageHeight?: number;
  imageVariations?: Array<{
    url: string;
    caption?: string;
    width?: number;
    height?: number;
  }>;
  pad?: SacredPad;
  tab?: NavTab;
  grantha?: {
    id: string;
    name: string;
    author: string;
    description?: string;
    category?: string;
    totalVerses?: number;
  };
  chapter?: {
    id: string;
    name: string;
    section?: string;
    verseCount?: number;
    granthaId: string;
    granthaName?: string;
    author?: string;
  };
  author?: {
    name: string;
    slug?: string;
    biography?: string;
    tradition?: string;
  };
  ritual?: {
    id: string;
    title: string;
    titleDevanagari: string;
    category: string;
    deity: string;
    description?: string;
  };
  place?: {
    id: string;
    name: string;
    nameDevanagari: string;
    region: string;
    significance: string;
    deity?: string;
  };
  story?: {
    id: string;
    title: string;
    titleDevanagari: string;
    summary: string;
    tradition?: string;
  };
  biography?: {
    id: string;
    name: string;
    nameDevanagari: string;
    tradition: string;
    titleHonorific?: string;
    period?: string;
  };
  guide?: {
    slug: string;
    title: string;
    description: string;
    faqs?: { q: string; a: string }[];
  };
  collection?: {
    name: string;
    description: string;
    url?: string;
  };
  festival?: {
    slug: string;
    name: string;
    description: string;
    plateImage?: string;
    faqs?: { q: string; a: string }[];
  };
  glossaryTerm?: {
    id: string;
    term: string;
    transliteration: string;
    meaning: string;
  };
  audioUrl?: string;
}

export interface SEOMetadataResult {
  title: string;
  description: string;
  canonicalUrl: string;
  keywords: string[];
  ogType: string;
  ogImage: string;
  ogImageAlt: string;
  schemas: any[];
  htmlHead: string;
}

export function getCanonicalOrigin(tabOrEpic?: NavTab | string): string {
  if (typeof window !== 'undefined') {
    const h = window.location.hostname;
    if (h === 'path.vrindopnishad.in' || h.startsWith('path.')) {
      return 'https://path.vrindopnishad.in';
    }
    if (h === 'bhav.vrindopnishad.in' || h.startsWith('bhav.')) {
      return 'https://bhav.vrindopnishad.in';
    }
  }
  if (tabOrEpic === 'granthas') {
    return 'https://path.vrindopnishad.in';
  }
  return 'https://bhav.vrindopnishad.in';
}

export const DEFAULT_SEO = {
  siteName: 'वृन्दोपनिषद् 2.0 (Vrindopnishad)',
  title: 'वृन्दोपनिषद् 2.0 • Home Sanctuary, ब्रज रस पदावली व नित्य सेवा',
  description:
    'श्री धाम वृन्दावन रसिक वाणी (हित चौरासी, केलिमाल, राधा सुधा निधि), ११,९५९ ब्रज रस पद, २४ ग्रंथ, १३१ संत व नित्य अष्टयाम सेवा का प्रामाणिक डिजिटल आश्रम।',
  keywords: [
    'Vrindavan',
    'Vrindopnishad',
    'Braj Ras',
    'Sant Vani',
    'Hit Chaurasi',
    'Radha Sudha Nidhi',
    'Kelimal',
    'Swami Haridas',
    'Hit Harivansh',
    'Ashtayama',
    'Vrindavan Panchang',
    'Braj Bhasha Lyrics Meaning',
  ],
  baseUrl: 'https://bhav.vrindopnishad.in',
  defaultImage: 'https://bhav.vrindopnishad.in/assets/temples/banke-bihari-v2.webp',
};

function buildLicensableImageObjects(
  primaryUrl: string,
  primaryAlt: string,
  primaryWidth = 1254,
  primaryHeight = 1254,
  variations?: Array<{ url: string; caption?: string; width?: number; height?: number }>
) {
  const seen = new Set<string>();
  const rawList = [
    { url: primaryUrl, caption: primaryAlt, width: primaryWidth, height: primaryHeight },
    ...(variations || []),
  ]
    .filter((item) => {
      if (!item?.url || seen.has(item.url)) return false;
      seen.add(item.url);
      return true;
    })
    .slice(0, 4);

  return rawList.map((img, idx) => ({
    '@type': 'ImageObject',
    url: img.url,
    contentUrl: img.url,
    width: img.width || 1254,
    height: img.height || 1254,
    encodingFormat: 'image/webp',
    caption: img.caption || primaryAlt,
    ...(idx === 0 ? { representativeOfPage: true } : {}),
    creditText: 'वृन्दोपनिषद् 2.0 (Vrindopnishad)',
    copyrightNotice: '© वृन्दोपनिषद् 2.0 (Vrindopnishad)',
    license: 'https://bhav.vrindopnishad.in/about',
    acquireLicensePage: 'https://bhav.vrindopnishad.in/about',
  }));
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Pure generator for dynamic SEO tags, canonical URL, and Schema.org JSON-LD structured data.
 * Safe to execute on both Node.js (SSR) and browser environments.
 */
export function generateSEOMetadata(config: SEOConfig = {}): SEOMetadataResult {
  const padSlug = config.pad ? (config.pad.slug || config.pad.id) : undefined;
  let title = config.title;
  let description = config.description;

  if (config.pad && !title) {
    const pad = config.pad;
    const granthaLabel = (config.grantha?.name) || pad.collectionId || 'रसिक वाणी';
    title = formatPadSeoTitle(pad.titleDevanagari, pad.author || 'रसिक संत', granthaLabel);
  } else if (title) {
    title =
      config.pad || /वृन्दोपनिषद्|vrindopnishad/i.test(title)
        ? title
        : title.length <= 48
        ? `${title} | वृन्दोपनिषद् 2.0`
        : `${title} • वृन्दोपनिषद्`;
  } else {
    title = DEFAULT_SEO.title;
  }

  if (config.pad && !description) {
    const pad = config.pad;
    const titleClean = pad.titleDevanagari.split(' - ')[0].trim();
    const firstLine = pad.verses?.[0]?.linesDevanagari?.[0] || titleClean;
    const romanHook =
      pad.verses?.[0]?.linesTransliteration?.[0] ||
      (pad.slug || pad.id || '').replace(/-/g, ' ');
    const granthaLabel = (config.grantha?.name) || pad.collectionId || 'रसिक वाणी संग्रह';
    description = formatPadSeoDescription({
      firstLine,
      titleClean,
      romanTitle: romanHook,
      author: pad.author || 'रसिक संत',
      granthaLabel,
      ragaName: pad.rag,
    });
  } else if (!description) {
    description = DEFAULT_SEO.description;
  }

  const runtimeBaseUrl = getCanonicalOrigin(config.tab);
  const canonicalUrl =
    config.canonicalUrl ||
    (padSlug
      ? `${runtimeBaseUrl}/pad/${encodeURIComponent(padSlug)}`
      : typeof window !== 'undefined'
      ? window.location.href
      : runtimeBaseUrl);
  const ogImage = config.ogImage || `${runtimeBaseUrl}/assets/temples/banke-bihari-v2.webp`;
  const ogImageAlt =
    config.ogImageAlt ||
    (config.pad
      ? `${config.pad.author || 'रसिक संत'} — ${config.pad.titleDevanagari.split(' - ')[0].trim()} चित्र`
      : config.author
      ? `${config.author.name} — श्री धाम वृन्दावन रसिक संत चित्र`
      : config.biography
      ? `${config.biography.nameDevanagari} — संत जीवन चरित्र चित्र`
      : config.place
      ? `${config.place.nameDevanagari} — दिव्य तीर्थ धाम दर्शन चित्र`
      : config.ritual
      ? `${config.ritual.titleDevanagari} — नित्य उपासना दर्शन चित्र`
      : config.story
      ? `${config.story.titleDevanagari} — पावन कथा व ब्रज लीला चित्र`
      : config.festival
      ? `${config.festival.name} — ब्रज महोत्सव दिव्य दर्शन`
      : 'श्री बांके बिहारी जी एवं वृन्दावन धाम दिव्य दर्शन — वृन्दोपनिषद् 2.0');
  const ogType = config.ogType || (config.pad ? 'article' : 'website');
  const keywords =
    config.keywords ||
    (config.pad
      ? buildPadSeoKeywords({
          padTitle: config.pad.titleDevanagari.split(' - ')[0].trim(),
          romanTitle: (config.pad.slug || config.pad.id || '').replace(/-/g, ' '),
          author: config.pad.author || 'रसिक संत',
          granthaLabel: (config.grantha?.name) || config.pad.collectionId || 'रसिक वाणी',
          ragaName: config.pad.rag,
        })
      : DEFAULT_SEO.keywords);

  const schemas: any[] = [
    // 1. Website Schema with Sitelinks Searchbox
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      '@id': `${DEFAULT_SEO.baseUrl}/#website`,
      name: DEFAULT_SEO.siteName,
      url: DEFAULT_SEO.baseUrl,
      description: DEFAULT_SEO.description,
      inLanguage: ['hi', 'sa', 'en'],
      publisher: {
        '@id': `${DEFAULT_SEO.baseUrl}/#organization`,
      },
      potentialAction: {
        '@type': 'SearchAction',
        target: `${DEFAULT_SEO.baseUrl}/?tab=padavali&q={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    },
    // 2. Religious Organization / Organization Schema
    {
      '@context': 'https://schema.org',
      '@type': ['ReligiousOrganization', 'Organization'],
      '@id': `${DEFAULT_SEO.baseUrl}/#organization`,
      name: DEFAULT_SEO.siteName,
      url: DEFAULT_SEO.baseUrl,
      logo: `${DEFAULT_SEO.baseUrl}/official-logo.svg`,
      description: 'Vrindavan Sacred Rasik Heritage & Canonical Pada Sanctuary',
    },
  ];

  // 3. Structured Data for specific Sacred Pada
  if (config.pad) {
    const pad = config.pad;
    const stanzaSample =
      pad.verses?.[0]?.linesDevanagari?.join(' ') || pad.titleDevanagari;
    const padSchema: any = {
      '@context': 'https://schema.org',
      '@type': 'CreativeWork',
      '@id': `${canonicalUrl}#verse`,
      headline: pad.titleDevanagari,
      alternativeHeadline: pad.titleEnglish,
      name: pad.titleDevanagari,
      author: {
        '@type': 'Person',
        name: pad.author || 'श्री ब्रज रसिक परंपरा',
      },
      genre: 'Sacred Devotional Braj Pada',
      inLanguage: 'hi',
      text: stanzaSample,
      musicalKey: pad.rag,
      speakable: {
        '@type': 'SpeakableSpecification',
        cssSelector: ['.verse-body', '.sanctuary-ssr-title', 'h1'],
      },
      publisher: {
        '@id': `${DEFAULT_SEO.baseUrl}/#organization`,
      },
      isPartOf: {
        '@id': `${DEFAULT_SEO.baseUrl}/#website`,
      },
      url: canonicalUrl,
      image: buildLicensableImageObjects(
        ogImage,
        ogImageAlt,
        config.ogImageWidth,
        config.ogImageHeight,
        config.imageVariations
      ),
    };

    if (pad.rag) {
      schemas.push({
        '@context': 'https://schema.org',
        '@type': 'MusicComposition',
        '@id': `${canonicalUrl}#composition`,
        name: pad.titleDevanagari,
        composer: {
          '@type': 'Person',
          name: pad.author || 'श्री ब्रज रसिक परंपरा',
        },
        inLanguage: 'hi',
        musicalKey: `राग ${pad.rag}`,
        text: stanzaSample,
      });
    }

    if (config.audioUrl || pad.audioUrl) {
      padSchema.audio = {
        '@type': 'AudioObject',
        '@id': `${canonicalUrl}#audio`,
        name: `${pad.titleDevanagari} • Sacred Audio Recitation`,
        contentUrl: config.audioUrl || pad.audioUrl,
        encodingFormat: 'audio/mpeg',
        inLanguage: 'hi',
      };
    }

    schemas.push(padSchema);

    // Breadcrumb Schema
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Home Sanctuary',
          item: DEFAULT_SEO.baseUrl,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Scriptures Repository',
          item: `${DEFAULT_SEO.baseUrl}/padavali`,
        },
        {
          '@type': 'ListItem',
          position: 3,
          name: pad.collectionId || 'Braj Ras Vani',
          item: `${DEFAULT_SEO.baseUrl}/grantha/${encodeURIComponent(pad.collectionId || '')}`,
        },
        {
          '@type': 'ListItem',
          position: 4,
          name: pad.titleDevanagari,
          item: canonicalUrl,
        },
      ],
    });

    // 3b. FAQPage Schema for Google FAQ Rich Snippets
    const titleClean = pad.titleDevanagari.split(' - ')[0].trim();
    const granthaLabel = pad.collectionId || 'रसिक वाणी संग्रह';
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      '@id': `${canonicalUrl}#faq`,
      mainEntity: [
        {
          '@type': 'Question',
          name: `${titleClean} के रचयिता कौन हैं और यह किस परंपरा का अंग है?`,
          acceptedAnswer: {
            '@type': 'Answer',
            text: `इस पावन पद के रचयिता परम पूज्य ${pad.author || 'रसिक संत'} जी हैं। यह पद श्री धाम वृन्दावन की नित्य निकुंज रस उपासना परंपरा का पावन अंग है।`,
          },
        },
        {
          '@type': 'Question',
          name: `यह पद किस राग व पावन संग्रह में संकलित है?`,
          acceptedAnswer: {
            '@type': 'Answer',
            text: `यह पद '${granthaLabel}' संग्रह में संकलित है${pad.rag ? ` और शास्त्रीय राग ${pad.rag} में निबद्ध है` : ''}। रसिक संतों द्वारा इसका गायन अत्यंत प्रेम व भावपूर्ण रीति से किया जाता है।`,
          },
        },
        {
          '@type': 'Question',
          name: `${titleClean} का आध्यात्मिक भावार्थ क्या है?`,
          acceptedAnswer: {
            '@type': 'Answer',
            text: `${titleClean} में श्री प्रिया-प्रियतम (श्रीराधा-कृष्ण) के नित्य निकुंज विलास, अनन्य प्रेम, रूप-माधुरी एवं युगल चरण शरणागति का अनुपम निरूपण है।`,
          },
        },
        {
          '@type': 'Question',
          name: `क्या वृन्दोपनिषद् पर इस पद का शुद्ध मूल पाठ उपलब्ध है?`,
          acceptedAnswer: {
            '@type': 'Answer',
            text: `हाँ, वृन्दोपनिषद् 2.0 पर ${titleClean} का संपूर्ण प्रामाणिक पाठ, शुद्ध देवनागरी लिपि, रचयिता परिचय, संबंधित पद व भावार्थ नित्य स्वाध्याय हेतु उपलब्ध है।`,
          },
        },
      ],
    });
  } else if (config.chapter) {
    // 4. Chapter & Article Schema for Monumental Epic Chapters (bhav & path portals)
    const ch = config.chapter;
    const chapterOrigin = canonicalUrl.startsWith('https://bhav.vrindopnishad.in')
      ? 'https://bhav.vrindopnishad.in'
      : canonicalUrl.startsWith('https://path.vrindopnishad.in')
      ? 'https://path.vrindopnishad.in'
      : getCanonicalOrigin(config.tab);
    const epicBookUrl = `${chapterOrigin}/grantha/${encodeURIComponent(ch.granthaId)}`;
    const epicRootUrl =
      chapterOrigin === 'https://bhav.vrindopnishad.in'
        ? `${chapterOrigin}/granthas`
        : `${chapterOrigin}/`;
    schemas.push({
      '@context': 'https://schema.org',
      '@type': ['Chapter', 'Article'],
      '@id': `${canonicalUrl}#chapter`,
      name: ch.name,
      headline: `${ch.granthaName || ch.granthaId} — ${ch.name}`,
      description: config.description || `${ch.name} complete text and study`,
      inLanguage: ['hi', 'sa', 'en'],
      numberOfPages: ch.verseCount || undefined,
      author: ch.author ? { '@type': 'Person', name: ch.author } : undefined,
      publisher: { '@id': `${DEFAULT_SEO.baseUrl}/#organization` },
      mainEntityOfPage: { '@type': 'WebPage', '@id': canonicalUrl },
      isPartOf: {
        '@type': 'Book',
        '@id': `${epicBookUrl}#book`,
        name: ch.granthaName || ch.granthaId,
        author: ch.author ? { '@type': 'Person', name: ch.author } : undefined,
      },
      url: canonicalUrl,
      image: buildLicensableImageObjects(
        ogImage,
        ogImageAlt,
        config.ogImageWidth,
        config.ogImageHeight,
        config.imageVariations
      ),
    });

    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Sanatan Mahagranth Parayana',
          item: epicRootUrl,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: ch.granthaName || ch.granthaId,
          item: epicBookUrl,
        },
        {
          '@type': 'ListItem',
          position: 3,
          name: ch.name,
          item: canonicalUrl,
        },
      ],
    });
  } else if (config.grantha) {
    // 5. Book Schema for Epics and Major Scriptures
    const g = config.grantha;
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'Book',
      '@id': `${canonicalUrl}#book`,
      name: g.name,
      author: {
        '@type': 'Person',
        name: g.author,
      },
      description: g.description,
      inLanguage: ['hi', 'sa'],
      publisher: {
        '@id': `${DEFAULT_SEO.baseUrl}/#organization`,
      },
      isPartOf: {
        '@id': `${DEFAULT_SEO.baseUrl}/#website`,
      },
      url: canonicalUrl,
    });

    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Home Sanctuary',
          item: DEFAULT_SEO.baseUrl,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: g.category === 'mahagranth' ? 'Mahagranth Parayana' : 'Scriptures Repository',
          item: `${DEFAULT_SEO.baseUrl}/?tab=${g.category === 'mahagranth' ? 'granthas' : 'padavali'}`,
        },
        {
          '@type': 'ListItem',
          position: 3,
          name: g.name,
          item: canonicalUrl,
        },
      ],
    });
  } else if (config.author) {
    // 6. ProfilePage & Person Schema for Canonical Saints
    const a = config.author;
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'ProfilePage',
      '@id': `${canonicalUrl}#profile`,
      mainEntity: {
        '@type': 'Person',
        '@id': `${canonicalUrl}#person`,
        name: a.name,
        description: a.biography,
        memberOf: a.tradition ? { '@type': 'Organization', name: a.tradition } : undefined,
      },
      url: canonicalUrl,
    });

    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Home Sanctuary',
          item: DEFAULT_SEO.baseUrl,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Saints & Acharyas',
          item: `${DEFAULT_SEO.baseUrl}/rasik-saints-of-vrindavan`,
        },
        {
          '@type': 'ListItem',
          position: 3,
          name: a.name,
          item: canonicalUrl,
        },
      ],
    });
  } else if (config.ritual) {
    // 7. Ritual Schema (Article / HowTo) for Aartis, Chalisas, and Stotras
    const r = config.ritual;
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'Article',
      '@id': `${canonicalUrl}#ritual`,
      headline: r.titleDevanagari,
      name: r.titleDevanagari,
      description: r.description || `${r.titleDevanagari} • प्रामाणिक मूल पाठ, भावार्थ व नित्य स्तुति।`,
      inLanguage: ['hi', 'sa'],
      genre: 'Sacred Ritual Hymn',
      publisher: {
        '@id': `${DEFAULT_SEO.baseUrl}/#organization`,
      },
      isPartOf: {
        '@id': `${DEFAULT_SEO.baseUrl}/#website`,
      },
      url: canonicalUrl,
      image: buildLicensableImageObjects(ogImage, ogImageAlt, config.ogImageWidth, config.ogImageHeight, config.imageVariations),
    });

    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Home Sanctuary',
          item: DEFAULT_SEO.baseUrl,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Nitya Upasana',
          item: `${DEFAULT_SEO.baseUrl}/rituals`,
        },
        {
          '@type': 'ListItem',
          position: 3,
          name: r.titleDevanagari,
          item: canonicalUrl,
        },
      ],
    });
  } else if (config.place) {
    // 8. Place Schema for Sacred Dhams and Tirthas
    const p = config.place;
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'Place',
      '@id': `${canonicalUrl}#place`,
      name: p.nameDevanagari,
      description: p.significance,
      address: {
        '@type': 'PostalAddress',
        addressRegion: p.region,
        addressCountry: 'IN',
      },
      url: canonicalUrl,
      image: buildLicensableImageObjects(ogImage, ogImageAlt, config.ogImageWidth, config.ogImageHeight, config.imageVariations),
    });

    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Home Sanctuary',
          item: DEFAULT_SEO.baseUrl,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Sacred Places & Dhams',
          item: `${DEFAULT_SEO.baseUrl}/places`,
        },
        {
          '@type': 'ListItem',
          position: 3,
          name: p.nameDevanagari,
          item: canonicalUrl,
        },
      ],
    });
  } else if (config.story) {
    // 9. Story Schema for Sacred Kathas & Leelas
    const s = config.story;
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'Article',
      '@id': `${canonicalUrl}#story`,
      headline: s.titleDevanagari,
      name: s.titleDevanagari,
      description: s.summary,
      inLanguage: 'hi',
      genre: 'Sacred Puranic Leela',
      publisher: {
        '@id': `${DEFAULT_SEO.baseUrl}/#organization`,
      },
      url: canonicalUrl,
      image: buildLicensableImageObjects(ogImage, ogImageAlt, config.ogImageWidth, config.ogImageHeight, config.imageVariations),
    });

    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Home Sanctuary',
          item: DEFAULT_SEO.baseUrl,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Katha Sanctuary',
          item: `${DEFAULT_SEO.baseUrl}/stories`,
        },
        {
          '@type': 'ListItem',
          position: 3,
          name: s.titleDevanagari,
          item: canonicalUrl,
        },
      ],
    });
  } else if (config.biography) {
    // 10. Biography Schema for Saint and Rishi Profiles
    const b = config.biography;
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'ProfilePage',
      '@id': `${canonicalUrl}#profile`,
      mainEntity: {
        '@type': 'Person',
        name: b.nameDevanagari,
        honorificPrefix: b.titleHonorific,
        memberOf: b.tradition ? { '@type': 'Organization', name: b.tradition } : undefined,
      },
      url: canonicalUrl,
    });

    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Home Sanctuary',
          item: DEFAULT_SEO.baseUrl,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Charitra Darshan',
          item: `${DEFAULT_SEO.baseUrl}/biographies`,
        },
        {
          '@type': 'ListItem',
          position: 3,
          name: b.nameDevanagari,
          item: canonicalUrl,
        },
      ],
    });
  } else if (config.guide) {
    const g = config.guide;
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'Article',
      '@id': `${canonicalUrl}#article`,
      headline: g.title,
      description: g.description,
      inLanguage: ['hi', 'en'],
      author: {
        '@type': 'Organization',
        name: 'वृन्दोपनिषद् 2.0 Sansthan',
        url: DEFAULT_SEO.baseUrl,
      },
      publisher: {
        '@id': `${DEFAULT_SEO.baseUrl}/#organization`,
      },
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': canonicalUrl,
      },
      url: canonicalUrl,
      image: buildLicensableImageObjects(ogImage, ogImageAlt, config.ogImageWidth, config.ogImageHeight, config.imageVariations),
    });

    if (g.faqs && g.faqs.length > 0) {
      schemas.push({
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        '@id': `${canonicalUrl}#faq`,
        mainEntity: g.faqs.map((item) => ({
          '@type': 'Question',
          name: item.q,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.a,
          },
        })),
      });
    }

    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Home Sanctuary',
          item: DEFAULT_SEO.baseUrl,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: g.title,
          item: canonicalUrl,
        },
      ],
    });
  } else if (config.festival) {
    const f = config.festival;
    const fImg = f.plateImage
      ? (f.plateImage.startsWith('http') ? f.plateImage : `${DEFAULT_SEO.baseUrl}${f.plateImage}`)
      : ogImage;
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'Article',
      '@id': `${canonicalUrl}#article`,
      headline: f.name,
      description: f.description,
      inLanguage: ['hi', 'en'],
      author: {
        '@type': 'Organization',
        name: 'वृन्दोपनिषद् 2.0 Sansthan',
        url: DEFAULT_SEO.baseUrl,
      },
      publisher: { '@id': `${DEFAULT_SEO.baseUrl}/#organization` },
      datePublished: '2026-01-15T00:00:00+05:30',
      dateModified: '2026-11-27T00:00:00+05:30',
      image: buildLicensableImageObjects(
        fImg,
        ogImageAlt,
        config.ogImageWidth,
        config.ogImageHeight,
        config.imageVariations
      ),
      mainEntityOfPage: { '@type': 'WebPage', '@id': canonicalUrl },
      url: canonicalUrl,
    });
    if (f.faqs && f.faqs.length > 0) {
      schemas.push({
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        '@id': `${canonicalUrl}#faq`,
        mainEntity: f.faqs.map((item) => ({
          '@type': 'Question',
          name: item.q,
          acceptedAnswer: { '@type': 'Answer', text: item.a },
        })),
      });
    }
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home Sanctuary', item: DEFAULT_SEO.baseUrl },
        { '@type': 'ListItem', position: 2, name: 'ब्रज महोत्सव', item: `${DEFAULT_SEO.baseUrl}/festivals` },
        { '@type': 'ListItem', position: 3, name: f.name, item: canonicalUrl },
      ],
    });
  } else if (config.glossaryTerm) {
    const gt = config.glossaryTerm;
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'DefinedTerm',
      '@id': `${canonicalUrl}#term`,
      name: gt.term,
      alternateName: gt.transliteration,
      description: gt.meaning,
      inDefinedTermSet: {
        '@type': 'DefinedTermSet',
        name: 'ब्रज रस एवं निकुंज उपासना शब्दकोश',
        url: `${DEFAULT_SEO.baseUrl}/glossary`,
      },
      url: canonicalUrl,
    });
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home Sanctuary', item: DEFAULT_SEO.baseUrl },
        { '@type': 'ListItem', position: 2, name: 'ब्रज शब्दकोश', item: `${DEFAULT_SEO.baseUrl}/glossary` },
        { '@type': 'ListItem', position: 3, name: gt.term, item: canonicalUrl },
      ],
    });
  } else if (config.collection) {
    const c = config.collection;
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      '@id': `${canonicalUrl}#collection`,
      name: c.name,
      description: c.description,
      url: c.url || canonicalUrl,
    });
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home Sanctuary', item: DEFAULT_SEO.baseUrl },
        { '@type': 'ListItem', position: 2, name: c.name, item: canonicalUrl },
      ],
    });
  }

  const escapedTitle = escapeHtml(title);
  const escapedDesc = escapeHtml(description);
  const escapedKeywords = escapeHtml(keywords.join(', '));
  const escapedCanonical = escapeHtml(canonicalUrl);
  const escapedOgImage = escapeHtml(ogImage);
  const escapedOgImageAlt = escapeHtml(ogImageAlt);

  const headLines = [
    `<title>${escapedTitle}</title>`,
    `<meta name="title" content="${escapedTitle}" />`,
    `<meta name="description" content="${escapedDesc}" />`,
    `<meta name="keywords" content="${escapedKeywords}" />`,
    `<meta name="author" content="वृन्दोपनिषद् 2.0 Sansthan" />`,
    `<meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1" />`,
    `<link rel="canonical" href="${escapedCanonical}" />`,
    `<meta property="og:site_name" content="${escapeHtml(DEFAULT_SEO.siteName)}" />`,
    `<meta property="og:title" content="${escapedTitle}" />`,
    `<meta property="og:description" content="${escapedDesc}" />`,
    `<meta property="og:url" content="${escapedCanonical}" />`,
    `<meta property="og:type" content="${ogType}" />`,
    `<meta property="og:image" content="${escapedOgImage}" />`,
    `<meta property="og:image:type" content="image/webp" />`,
    `<meta property="og:image:width" content="${config.ogImageWidth || 1254}" />`,
    `<meta property="og:image:height" content="${config.ogImageHeight || 1254}" />`,
    `<meta property="og:image:alt" content="${escapedOgImageAlt}" />`,
    `<meta property="og:locale" content="hi_IN" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapedTitle}" />`,
    `<meta name="twitter:description" content="${escapedDesc}" />`,
    `<meta name="twitter:image" content="${escapedOgImage}" />`,
    `<meta name="twitter:image:alt" content="${escapedOgImageAlt}" />`,
    `<script id="vrindopnisad-schema" type="application/ld+json">\n${JSON.stringify(schemas, null, 2)}\n</script>`,
  ];

  return {
    title,
    description,
    canonicalUrl,
    keywords,
    ogType,
    ogImage,
    ogImageAlt,
    schemas,
    htmlHead: headLines.join('\n    '),
  };
}

class SEOService {
  private static instance: SEOService;

  private constructor() {}

  public static getInstance(): SEOService {
    if (!SEOService.instance) {
      SEOService.instance = new SEOService();
    }
    return SEOService.instance;
  }

  /**
   * Set or update dynamic meta tags in the document head (Client DOM)
   */
  public updateSEO(config: SEOConfig = {}): void {
    if (typeof document === 'undefined') return;

    const metadata = generateSEOMetadata(config);

    // 1. Update Document Title
    document.title = metadata.title;

    // 2. Standard Meta Tags
    this.setMetaTag('name', 'description', metadata.description);
    this.setMetaTag('name', 'keywords', metadata.keywords.join(', '));

    // 3. Canonical Link
    this.setCanonicalLink(metadata.canonicalUrl);

    // 4. OpenGraph Tags
    this.setMetaTag('property', 'og:site_name', DEFAULT_SEO.siteName);
    this.setMetaTag('property', 'og:title', metadata.title);
    this.setMetaTag('property', 'og:description', metadata.description);
    this.setMetaTag('property', 'og:url', metadata.canonicalUrl);
    this.setMetaTag('property', 'og:type', metadata.ogType);
    this.setMetaTag('property', 'og:image', metadata.ogImage);
    this.setMetaTag('property', 'og:image:type', 'image/webp');
    this.setMetaTag('property', 'og:image:width', String(config.ogImageWidth || 1254));
    this.setMetaTag('property', 'og:image:height', String(config.ogImageHeight || 1254));
    this.setMetaTag('property', 'og:image:alt', metadata.ogImageAlt);
    this.setMetaTag('property', 'og:locale', 'hi_IN');

    // 5. Twitter Card Tags
    this.setMetaTag('name', 'twitter:card', 'summary_large_image');
    this.setMetaTag('name', 'twitter:title', metadata.title);
    this.setMetaTag('name', 'twitter:description', metadata.description);
    this.setMetaTag('name', 'twitter:image', metadata.ogImage);
    this.setMetaTag('name', 'twitter:image:alt', metadata.ogImageAlt);

    // 6. Structured Data (JSON-LD)
    let script = document.getElementById('vrindopnisad-schema') as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement('script');
      script.id = 'vrindopnisad-schema';
      script.type = 'application/ld+json';
      document.head.appendChild(script);
    }
    script.textContent = JSON.stringify(metadata.schemas, null, 2);
  }

  private setMetaTag(attrName: 'name' | 'property', attrValue: string, content: string): void {
    if (!content) return;
    let element = document.querySelector(`meta[${attrName}="${attrValue}"]`) as HTMLMetaElement | null;
    if (!element) {
      element = document.createElement('meta');
      element.setAttribute(attrName, attrValue);
      document.head.appendChild(element);
    }
    element.content = content;
  }

  private setCanonicalLink(url: string): void {
    let link = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement('link');
      link.rel = 'canonical';
      document.head.appendChild(link);
    }
    link.href = url;
  }
}

export const seo = SEOService.getInstance();
