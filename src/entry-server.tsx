import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { App } from './App';
import { NavTab } from './components/common/FloatingNavbar';
import { SacredDatabase, mapPadToEpicChapter } from './services/sacredDatabase';
import { generateSEOMetadata, SEOMetadataResult, SEOConfig } from './services/seoService';
import canonicalPadasData from './data/canonicalPadas.json';
import chapterSnippetsData from './data/chapterSnippets.json';
import padaSnippetsData from './data/padaSnippets.json';
import { normalizeEpicChapterSlug } from './utils/epicSlugs';
import { safeDecodeDeep, toAsciiSlug, transliterateDevanagari } from './utils/transliterate';
import {
  formatPadSeoTitle,
  formatPadSeoDescription,
  buildPadSeoKeywords,
} from './utils/seoTitleFormatter';
import catalogData from '../public/data/catalog.json';
import { SacredPad } from './types/devotional';

const catObj: any = (catalogData as any)?.default || catalogData || {};
const catItems: any[] = catObj.items || [];
const catAuthors: string[] = catObj.authors || [];
const catCols: string[] = catObj.cols || [];

const CATALOG_PADAS_MAP = new Map<string, { id: string; titleDevanagari: string; author: string; collectionId: string }>();
for (const item of catItems) {
  const [slug, titleDev, colIdx, authIdx] = item;
  CATALOG_PADAS_MAP.set(slug, {
    id: slug,
    titleDevanagari: titleDev,
    author: catAuthors[authIdx] || 'रसिक संत',
    collectionId: catCols[colIdx] || '',
  });
}
import { PadavaliReader } from './components/reader/PadavaliReader';
import { MahagranthReader } from './components/reader/MahagranthReader';
import { MilestonesView } from './components/milestones/MilestonesView';
import { NityaUpasanaReader } from './components/sections/NityaUpasanaReader';
import { KathaSanctuary } from './components/sections/KathaSanctuary';
import { CharitraDarshan } from './components/sections/CharitraDarshan';
import { DhamTirthaSection } from './components/sections/DhamTirthaSection';
import { TopicalGuideView } from './components/sections/TopicalGuideView';
import { KnowledgeBaseHubView } from './components/sections/KnowledgeBaseHubView';
import { GlossaryView } from './components/sections/GlossaryView';
import { FestivalGuideView } from './components/sections/FestivalGuideView';
import { RagaDirectoryView } from './components/sections/RagaDirectoryView';
import { ThemeHubView } from './components/sections/ThemeHubView';
import { PustakalayaView } from './components/sections/PustakalayaView';
import { DedicatedPadReadingView } from './components/reader/DedicatedPadReadingView';
import { FESTIVALS_BY_SLUG } from './data/festivalsData';
import brajGlossaryData from './data/brajGlossary.json';
import ragaIndexData from './data/ragaIndex.json';
import themeHubsData from './data/themeHubs.json';
import { SacredSectionsBanner } from './components/smaran/SacredSectionsBanner';
import { MusicSanctuaryView } from './components/music/MusicSanctuaryView';
import { HomeMusicAlbumsShelf } from './components/music/HomeMusicAlbumsShelf';
import { PUBLISHED_ALBUMS, PUBLISHED_ALBUM_TRACKS } from './data/publishedMusicAlbums';
import { getAlbumBySlugOrId } from './audio/padMusicBridge';
import type { SpecialViewState } from './App';
import topicalGuidesMetaData from './data/topicalGuidesMeta.json';
import fs from 'node:fs';
import path from 'node:path';

const TOPICAL_GUIDES_META = topicalGuidesMetaData as Record<
  string,
  { title: string; description: string; faqs?: { q: string; a: string }[] }
>;

// Ensure SSR server pre-warms with full 4,204 canonical padas + 43,520 catalog index for instant bot rendering and SEO extraction
function ensureDatabasePrewarmed(): void {
  if (!SacredDatabase.isLoaded()) {
    SacredDatabase.loadPadas(canonicalPadasData as any[]);
  }
  SacredDatabase.loadSearchCatalog(catObj);
}

export interface RenderResult {
  html: string;
  seo: SEOMetadataResult;
  initialState: {
    tab: NavTab;
    padId?: string;
    initialPad?: SacredPad;
  };
}

export function render(url: string = '/', options?: { origin?: string }): RenderResult {
  ensureDatabasePrewarmed();
  let tab: NavTab = 'smaran';
  let padId: string | undefined;
  let authorQuery: string | undefined;
  let granthaQuery: string | undefined;
  let chapterQuery: string | undefined;
  let ritualQuery: string | undefined;
  let placeQuery: string | undefined;
  let storyQuery: string | undefined;
  let bioQuery: string | undefined;
  let guideSlug: string | undefined;
  let specialView: SpecialViewState = null;
  let entityLanding: 'saint' | 'grantha' | undefined;
  let parsedPathname = '';
  let ritualData: any;
  let placeData: any;
  let storyData: any;
  let bioData: any;

  try {
    const parsed = new URL(url, 'https://path.vrindopnishad.in');
    parsedPathname = parsed.pathname.replace(/\/+$/, '');
    const qTab = parsed.searchParams.get('tab') as NavTab;
    const qPad = parsed.searchParams.get('pad');
    const qAuthorRaw = parsed.searchParams.get('author');
    const qAuthor = qAuthorRaw ? safeDecodeDeep(qAuthorRaw).trim() : null;
    const qGrantha = parsed.searchParams.get('grantha');
    const qChapter = parsed.searchParams.get('chapter');
    const qRitual = parsed.searchParams.get('ritual');
    const qPlace = parsed.searchParams.get('place');
    const qStory = parsed.searchParams.get('story');
    const qBio = parsed.searchParams.get('bio');

    if (qAuthor) {
      const matchedAuthorSaint = SacredDatabase.getSaintBySlugOrName(qAuthor);
      authorQuery = matchedAuthorSaint ? matchedAuthorSaint.name : qAuthor;
    }
    if (qGrantha) granthaQuery = qGrantha;
    if (qChapter) {
      chapterQuery = qChapter;
      tab = 'granthas';
    }
    if (qRitual) ritualQuery = qRitual;
    if (qPlace) placeQuery = qPlace;
    if (qStory) storyQuery = qStory;
    if (qBio) bioQuery = qBio;

    if (qTab && ['smaran', 'granthas', 'padavali', 'feed', 'milestones', 'stories', 'biographies', 'places', 'rituals'].includes(qTab)) {
      tab = qTab;
    }
    if (qPad || qAuthor) {
      tab = 'padavali';
    } else if (qGrantha) {
      if (['valmiki-ramayana', 'shrimad-bhagavatam', 'ramcharitmanas', 'bhagavad-gita', 'durga-saptashati'].includes(qGrantha)) {
        tab = 'granthas';
      } else {
        tab = 'padavali';
      }
    }
    if (qPad) {
      padId = qPad;
    }

    // Pathname support: /pad/:id, /sant/:id, /grantha/:id, /grantha/:id/:ch, pillar paths, etc.
    const pathname = parsedPathname;
    if (pathname.startsWith('/pad/')) {
      padId = decodeURIComponent(pathname.replace('/pad/', '')).trim();
      tab = 'padavali';
      if (!qTab && !mapPadToEpicChapter(padId)) {
        specialView = { type: 'pad-page', slug: padId };
      }
    } else if (/^\/(?:hi|en)\/(?:lyrics|content|verse|pada|pad)\/|\/(?:lyrics|content|verse|pada)\//.test(pathname)) {
      const m = pathname.match(/^(?:\/(?:hi|en))?\/(?:lyrics|content|verse|pada|pad)\/([^/?#]+)/i);
      if (m) {
        padId = decodeURIComponent(m[1]).trim();
        tab = 'padavali';
        if (!qTab && !mapPadToEpicChapter(padId)) {
          specialView = { type: 'pad-page', slug: padId };
        }
      }
    } else if (pathname.startsWith('/sant/') || pathname.startsWith('/author/')) {
      const sub = pathname.replace(/^\/(?:sant|author)\//, '');
      const parts = sub.split('/').map((p) => safeDecodeDeep(p).trim()).filter(Boolean);
      const rawAuthorSlug = parts.length === 3 && parts[1] === 'page' ? parts[0] : safeDecodeDeep(sub).trim();
      const matchedPathSaint = SacredDatabase.getSaintBySlugOrName(rawAuthorSlug);
      authorQuery = matchedPathSaint ? matchedPathSaint.name : rawAuthorSlug;
      tab = 'padavali';
      if (pathname.startsWith('/sant/')) entityLanding = 'saint';
    } else if (pathname.startsWith('/grantha/')) {
      const parts = pathname.slice(9).split('/').map((p) => decodeURIComponent(p).trim()).filter(Boolean);
      if (parts.length === 3 && parts[1] === 'page' && /^\d+$/.test(parts[2])) {
        granthaQuery = parts[0];
        tab = 'padavali';
        entityLanding = 'grantha';
      } else if (parts.length >= 2) {
        granthaQuery = parts[0];
        chapterQuery = parts.slice(1).join('/');
        tab = 'granthas';
      } else if (parts.length === 1) {
        granthaQuery = parts[0];
        if (['valmiki-ramayana', 'shrimad-bhagavatam', 'ramcharitmanas', 'bhagavad-gita', 'durga-saptashati'].includes(granthaQuery)) {
          tab = 'granthas';
        } else {
          tab = 'padavali';
          entityLanding = 'grantha';
        }
      }
    } else if (pathname === '/rituals' || pathname.startsWith('/rituals/') || pathname.startsWith('/ritual/') || pathname.startsWith('/aarti/') || pathname.startsWith('/chalisa/') || pathname.startsWith('/stotra/')) {
      tab = 'rituals';
      const sub = pathname.replace(/^\/(?:rituals|ritual|aarti|chalisa|stotra)\/?/, '').trim();
      if (sub) ritualQuery = decodeURIComponent(sub);
    } else if (pathname === '/places' || pathname.startsWith('/places/') || pathname.startsWith('/place/') || pathname.startsWith('/tirtha/') || pathname.startsWith('/dham/')) {
      tab = 'places';
      const sub = pathname.replace(/^\/(?:places|place|tirtha|dham)\/?/, '').trim();
      if (sub) placeQuery = decodeURIComponent(sub);
    } else if (pathname === '/stories' || pathname.startsWith('/stories/') || pathname.startsWith('/story/') || pathname.startsWith('/katha/')) {
      tab = 'stories';
      const sub = pathname.replace(/^\/(?:stories|story|katha)\/?/, '').trim();
      if (sub) storyQuery = decodeURIComponent(sub);
    } else if (pathname === '/biographies' || pathname.startsWith('/biographies/') || pathname.startsWith('/bio/') || pathname.startsWith('/charitra/')) {
      tab = 'biographies';
      const sub = pathname.replace(/^\/(?:biographies|bio|charitra)\/?/, '').trim();
      if (sub) bioQuery = decodeURIComponent(sub);
    } else if (pathname === '/rasik-saints-of-vrindavan') {
      tab = 'padavali';
    } else if (pathname === '/vrindavan-ashtayama-seva-darshan-timings') {
      tab = 'smaran';
    } else if (pathname === '/rasik-vani-granthas-list') {
      tab = 'padavali';
    } else if (pathname === '/online-tulsi-mala-naam-jap') {
      tab = 'milestones';
    } else if (pathname === '/padavali') {
      tab = 'padavali';
    } else if (pathname === '/granthas') {
      tab = 'granthas';
    } else if (pathname === '/feed') {
      tab = 'feed';
    } else if (pathname === '/milestones') {
      tab = 'milestones';
    } else if (pathname === '/smaran') {
      tab = 'smaran';
    } else if (pathname === '/knowledge-base' || pathname === '/guides') {
      specialView = { type: 'knowledge-base' };
    } else if (pathname === '/pustakalaya' || pathname === '/books' || pathname === '/library') {
      specialView = { type: 'pustakalaya' };
    } else if (
      pathname === '/music' ||
      pathname.startsWith('/music/') ||
      pathname === '/sangeet' ||
      pathname.startsWith('/sangeet/') ||
      pathname === '/albums' ||
      pathname.startsWith('/albums/')
    ) {
      const mSlug = pathname.replace(/^\/(?:music|sangeet|albums)\/?/, '').split('/').filter(Boolean)[0] || '';
      specialView = { type: 'music', albumSlug: mSlug ? decodeURIComponent(mSlug) : undefined };
    } else if (pathname === '/glossary' || pathname.startsWith('/glossary/')) {
      const sub = pathname.replace(/^\/glossary\/?/, '').trim();
      specialView = { type: 'glossary', slug: sub ? decodeURIComponent(sub) : undefined };
    } else if (pathname === '/festivals' || pathname.startsWith('/festivals/')) {
      const sub = pathname.replace(/^\/festivals\/?/, '').trim();
      specialView = { type: 'festivals', slug: sub ? decodeURIComponent(sub) : undefined };
    } else if (pathname === '/ragas' || pathname.startsWith('/raga/')) {
      const rSlug = pathname.startsWith('/raga/')
        ? pathname.slice(6).split('/').filter(Boolean)[0] || ''
        : '';
      specialView = { type: 'ragas', slug: rSlug ? decodeURIComponent(rSlug) : undefined };
      tab = 'padavali';
    } else if (pathname === '/themes' || pathname.startsWith('/theme/')) {
      const tSlug = pathname.startsWith('/theme/')
        ? pathname.slice(7).split('/').filter(Boolean)[0] || ''
        : '';
      specialView = { type: 'themes', slug: tSlug ? decodeURIComponent(tSlug) : undefined };
      tab = 'padavali';
    } else {
      const cleanSlug = pathname.replace(/^\/+/, '');
      if (TOPICAL_GUIDES_META[cleanSlug]) {
        guideSlug = cleanSlug;
      }
    }
  } catch {
    tab = 'smaran';
  }

  // Look up specific pad if requested for deep-link SEO
  let pad = padId ? SacredDatabase.getPadById(padId) : undefined;
  if (!pad && padId) {
    const fromCat = CATALOG_PADAS_MAP.get(padId) || CATALOG_PADAS_MAP.get(decodeURIComponent(padId).trim());
    if (fromCat) {
      pad = {
        id: fromCat.id,
        slug: fromCat.id,
        titleDevanagari: fromCat.titleDevanagari,
        titleEnglish: fromCat.id,
        author: fromCat.author,
        collectionId: fromCat.collectionId,
        rag: '',
        index: 1,
        verses: [{
          stanzaNumber: 1,
          linesDevanagari: [fromCat.titleDevanagari],
          linesEnglish: [],
        }],
      };
    }
  }

  // Domain Canonical Ownership:
  // Both bhav.vrindopnishad.in and path.vrindopnishad.in index Granthas, Epics, Chapters, Padawalis & Saints.
  // Default origin when no explicit host is passed preserves existing SSR/unit expectations while honoring options.origin.
  const isGranthasView = tab === 'granthas' || (granthaQuery && ['valmiki-ramayana', 'shrimad-bhagavatam', 'ramcharitmanas', 'bhagavad-gita', 'durga-saptashati'].includes(granthaQuery));
  const canonicalDomain = options?.origin || (isGranthasView ? 'https://path.vrindopnishad.in' : 'https://bhav.vrindopnishad.in');

  let seoConfig: SEOConfig = {
    tab,
    canonicalUrl: `${canonicalDomain}${url}`,
  };

  const epicsMeta: Record<string, { name: string; author: string; desc: string }> = {
    'valmiki-ramayana': { name: 'श्रीमद् वाल्मीकि रामायण', author: 'महर्षि वाल्मीकि', desc: 'आदिकवि महर्षि वाल्मीकि प्रणीत प्रभु श्री राम के पावन चरित्र का अमर महाकाव्य' },
    'shrimad-bhagavatam': { name: 'श्रीमद् भागवत महापुराण', author: 'महर्षि वेदव्यास', desc: 'परमहंस संहिता, श्रीकृष्ण लीलामृत एवं अमलरस की सर्वोच्च भागवती ज्ञानधारा' },
    'ramcharitmanas': { name: 'श्री रामचरितमानस', author: 'गोस्वामी तुलसीदास', desc: 'कलयुग तारक प्रभु श्री राम के पावन चरित्र का अवधी महाकाव्य' },
    'bhagavad-gita': { name: 'श्रीमद्भगवद्गीता', author: 'महर्षि वेदव्यास', desc: 'कुरुक्षेत्र के समरांगण में योगेश्वर श्रीकृष्ण द्वारा अर्जुन को दिया गया आत्मज्ञान' },
    'durga-saptashati': { name: 'श्री दुर्गा सप्तशती', author: 'महर्षि मार्कण्डेय', desc: 'मार्कण्डेय पुराणान्तर्गत आदिशक्ति माँ भगवती के प्राकट्य व महात्म्य की पवित्र सप्तशती' },
  };

  if (pad) {
    const slug = pad.slug || pad.id;
    const firstLine = pad.verses?.[0]?.linesDevanagari?.[0] || '';
    const romanHook =
      pad.verses?.[0]?.linesTransliteration?.[0] ||
      (firstLine ? transliterateDevanagari(firstLine) : slug.replace(/-/g, ' '));
    const granthaMeta = pad.collectionId ? SacredDatabase.getGranthaById(pad.collectionId) : null;
    const titleClean = pad.titleDevanagari.split(' - ')[0].trim();
    const granthaLabel = granthaMeta ? granthaMeta.name : (pad.collectionId || 'रसिक वाणी');
    const snippetTuple = (padaSnippetsData as Record<string, any[]>)[slug] || (padaSnippetsData as Record<string, any[]>)[pad.id];
    const resolvedAudioPath = pad.audioUrl || (snippetTuple && snippetTuple[7]) || undefined;
    const resolvedAudioUrl = resolvedAudioPath
      ? (resolvedAudioPath.startsWith('http') ? resolvedAudioPath : `https://bhav.vrindopnishad.in${resolvedAudioPath}`)
      : undefined;

    seoConfig = {
      tab: 'padavali',
      pad,
      title: formatPadSeoTitle(titleClean, pad.author || 'रसिक संत', granthaLabel),
      description: formatPadSeoDescription({
        firstLine,
        titleClean,
        romanTitle: romanHook,
        author: pad.author || 'रसिक संत',
        granthaLabel,
        ragaName: pad.rag,
      }),
      keywords: buildPadSeoKeywords({
        padTitle: titleClean,
        romanTitle: romanHook,
        author: pad.author || 'रसिक संत',
        granthaLabel,
        ragaName: pad.rag,
      }),
      canonicalUrl: `https://bhav.vrindopnishad.in/pad/${encodeURIComponent(slug)}`,
      audioUrl: resolvedAudioUrl,
    };
  } else if (authorQuery) {
    const saint = SacredDatabase.getSaintBySlugOrName(authorQuery);
    const saintName = saint ? saint.name : authorQuery;
    const tradition = saint ? ` (${saint.tradition})` : '';
    const bio = saint?.biography ? `${saint.biography} ` : '';
    seoConfig = {
      tab: 'padavali',
      title: `${saintName}${tradition} • रसिक संत पदावली | वृन्दोपनिषद् 2.0`,
      description: `${bio}${saintName} की समस्त पावन पदों व वाणियों का प्रामाणिक संग्रह। वृन्दोपनिषद् 2.0`,
      canonicalUrl: `https://bhav.vrindopnishad.in/sant/${saint?.slug || toAsciiSlug(authorQuery)}`,
      author: saint ? {
        name: saint.name,
        slug: saint.slug,
        biography: saint.biography,
        tradition: saint.tradition,
      } : {
        name: authorQuery,
      },
    };
  } else if (granthaQuery && epicsMeta[granthaQuery]) {
    const e = epicsMeta[granthaQuery];
    if (chapterQuery) {
      const normalizedCh = normalizeEpicChapterSlug(granthaQuery, chapterQuery);
      const snippetKey = `${granthaQuery}:${normalizedCh}`;
      const snippet = (chapterSnippetsData as Record<string, any>)[snippetKey];
      const chName = snippet ? snippet.chapterName : chapterQuery;
      const snippetVerse = snippet?.openingVerse ? `«${snippet.openingVerse}» ` : '';
      const verseCountText = snippet?.verseCount ? ` (${snippet.verseCount} श्लोक)` : '';

      seoConfig = {
        tab: 'granthas',
        title: `${chName} (${e.name}) • प्रणेता: ${e.author} | वृन्दोपनिषद् 2.0`,
        description: `${snippetVerse}${e.name} का पावन अध्याय ${chName}${verseCountText}। प्रणेता: ${e.author}। वृन्दोपनिषद् 2.0`,
        canonicalUrl: `${canonicalDomain}/grantha/${encodeURIComponent(granthaQuery)}/${encodeURIComponent(normalizedCh)}`,
        grantha: {
          id: granthaQuery,
          name: e.name,
          author: e.author,
          description: e.desc,
          category: 'Sanatan Mahagranth',
        },
        chapter: {
          id: normalizedCh,
          name: chName,
          verseCount: snippet?.verseCount || undefined,
          granthaId: granthaQuery,
          granthaName: e.name,
          author: e.author,
        },
      };
    } else {
      seoConfig = {
        tab: 'granthas',
        title: `${e.name} (${e.author}) • संपूर्ण मूल पाठ व पारायण | वृन्दोपनिषद् 2.0`,
        description: `${e.desc}। प्रणेता: ${e.author}। वृन्दोपनिषद् 2.0`,
        canonicalUrl: `${canonicalDomain}/grantha/${encodeURIComponent(granthaQuery)}`,
        grantha: {
          id: granthaQuery,
          name: e.name,
          author: e.author,
          description: e.desc,
          category: 'Sanatan Mahagranth',
        },
      };
    }
  } else if (granthaQuery) {
    const grantha = SacredDatabase.getGranthaById(granthaQuery);
    const gName = grantha ? grantha.name : granthaQuery;
    const gAuthor = grantha ? ` (${grantha.author})` : '';
    const gDesc = grantha?.description ? `${grantha.description} ` : '';
    const romanGrantha = (grantha?.id || granthaQuery).replace(/-/g, ' ');
    seoConfig = {
      tab: 'padavali',
      title: `${gName}${gAuthor} • संपूर्ण मूल पाठ, पद संग्रह व भावार्थ | वृन्दोपनिषद्`,
      description: `${gDesc}${gName} (${romanGrantha}) के समस्त पावन पदों का मूल पाठ, रोमन उच्चारण व सरल भावार्थ।`,
      keywords: [gName, romanGrantha, `${romanGrantha} lyrics meaning`, `${gName} पद`, grantha?.author || '', 'vrindopnishad'].filter(Boolean),
      canonicalUrl: `https://bhav.vrindopnishad.in/grantha/${grantha?.id || encodeURIComponent(granthaQuery)}`,
      grantha: {
        id: grantha?.id || granthaQuery,
        name: gName,
        author: grantha?.author || '',
        description: gDesc,
        category: 'Rasik Vani',
      },
    };
  } else if (parsedPathname === '/rasik-saints-of-vrindavan') {
    seoConfig = {
      tab: 'padavali',
      title: 'श्री धाम वृन्दावन रसिक संत मंडल एवं वाणी परंपरा | वृन्दोपनिषद् 2.0',
      description: 'श्री स्वामी हरिदास, श्री हित हरिवंश महाप्रभु, श्री व्यास जी, रसखान, मीराबाई सहित १३१ प्रामाणिक रसिक संतों का पावन जीवन चरित्र, संप्रदाय एवं अमृत वाणी संग्रह।',
      canonicalUrl: 'https://bhav.vrindopnishad.in/rasik-saints-of-vrindavan',
    };
  } else if (parsedPathname === '/vrindavan-ashtayama-seva-darshan-timings') {
    seoConfig = {
      tab: 'smaran',
      title: 'श्री धाम वृन्दावन अष्टयाम सेवा व दर्शन समय | वृन्दोपनिषद् 2.0',
      description: 'श्री धाम वृन्दावन के समस्त आठों प्रहर (मंगला, श्रृंगार, ग्वाल, राजभोग, उत्थापन, भोग, संध्या, शयन) की नित्य अष्टयाम सेवा, मंदिर दर्शन समय व लीला चिंतन।',
      canonicalUrl: 'https://bhav.vrindopnishad.in/vrindavan-ashtayama-seva-darshan-timings',
    };
  } else if (parsedPathname === '/rasik-vani-granthas-list') {
    seoConfig = {
      tab: 'padavali',
      title: 'श्री वृन्दावन रसिक वाणी ग्रंथ सूची (Hit Chaurasi, Kelimal) | वृन्दोपनिषद्',
      description: 'श्री हित चौरासी, श्री केलिमाल, श्री राधा सुधा निधि, सूरसागर, बयालीस लीला सहित समस्त २४ प्रामाणिक रसिक वाणी ग्रंथों की सम्पूर्ण सूची एवं मूल पाठ।',
      canonicalUrl: 'https://bhav.vrindopnishad.in/rasik-vani-granthas-list',
    };
  } else if (parsedPathname === '/online-tulsi-mala-naam-jap') {
    seoConfig = {
      tab: 'milestones',
      title: 'ऑनलाइन तुलसी माला जप एवं नित्य नाम साधना | वृन्दोपनिषद् 2.0',
      description: '१०८ मनकों की पावन तुलसी माला द्वारा श्री राधा नाम, महामंत्र जप, दैनिक जप चक्र एवं अखंड साधना संकल्प काउंटर।',
      canonicalUrl: 'https://bhav.vrindopnishad.in/online-tulsi-mala-naam-jap',
    };
  } else if (ritualQuery) {
    try {
      const resolvedRitualQuery = ritualQuery === 'gayatri-mantra' ? 'maa-gayatri' : ritualQuery;
      const p = path.resolve(process.cwd(), `public/data/rituals/ritual-${resolvedRitualQuery}.json`);
      if (fs.existsSync(p)) {
        const r = JSON.parse(fs.readFileSync(p, 'utf-8'));
        ritualData = r;
        seoConfig = {
          tab: 'rituals',
          title: `${r.titleDevanagari} • संपूर्ण पाठ, भावार्थ व नित्य स्तुति | वृन्दोपनिषद् 2.0`,
          description: `${r.titleDevanagari} का प्रामाणिक मूल पाठ, विधि एवं भावार्थ। नित्य उपासना संग्रह।`,
          canonicalUrl: `https://bhav.vrindopnishad.in/ritual/${r.slug}`,
          ritual: {
            id: r.id,
            title: r.title,
            titleDevanagari: r.titleDevanagari,
            category: r.category,
            deity: r.deityDevanagari || r.deity,
            description: r.pujaVidhi,
          },
        };
      }
    } catch {}
  } else if (placeQuery) {
    try {
      const p = path.resolve(process.cwd(), `public/data/places/place-${placeQuery}.json`);
      if (fs.existsSync(p)) {
        const pl = JSON.parse(fs.readFileSync(p, 'utf-8'));
        placeData = pl;
        seoConfig = {
          tab: 'places',
          title: `${pl.nameDevanagari} (${pl.regionNameHindi}) • दर्शन, इतिहास व महात्म्य | वृन्दोपनिषद् 2.0`,
          description: `${pl.briefSignificance}। श्री धाम दर्शन, समय-सारणी एवं इतिहास।`,
          canonicalUrl: `https://bhav.vrindopnishad.in/place/${pl.slug}`,
          place: {
            id: pl.id,
            name: pl.name,
            nameDevanagari: pl.nameDevanagari,
            region: pl.regionNameHindi,
            significance: pl.briefSignificance,
            deity: pl.deityDevanagari,
          },
        };
      }
    } catch {}
  } else if (storyQuery) {
    try {
      const p = path.resolve(process.cwd(), `public/data/stories/ch-${storyQuery}.json`);
      if (fs.existsSync(p)) {
        const st = JSON.parse(fs.readFileSync(p, 'utf-8'));
        storyData = st;
        seoConfig = {
          tab: 'stories',
          title: `${st.titleDevanagari} • संपूर्ण दिव्य कथा व आध्यात्मिक मर्म | वृन्दोपनिषद् 2.0`,
          description: `${st.summary}। पावन पौराणिक आख्यान एवं ब्रज लीला।`,
          canonicalUrl: `https://bhav.vrindopnishad.in/story/${st.slug}`,
          story: {
            id: st.id,
            title: st.title,
            titleDevanagari: st.titleDevanagari,
            summary: st.summary,
            tradition: st.tradition,
          },
        };
      }
    } catch {}
  } else if (bioQuery) {
    try {
      const p = path.resolve(process.cwd(), `public/data/biographies/bio-${bioQuery}.json`);
      if (fs.existsSync(p)) {
        const b = JSON.parse(fs.readFileSync(p, 'utf-8'));
        bioData = b;
        seoConfig = {
          tab: 'biographies',
          title: `${b.nameDevanagari} (${b.titleHonorific}) • जीवन चरित्र, दर्शन व वाणी | वृन्दोपनिषद् 2.0`,
          description: `${b.nameDevanagari} का पावन जीवन चरित, गुरु परंपरा, संप्रदाय एवं अमृत शिक्षाएं।`,
          canonicalUrl: `https://bhav.vrindopnishad.in/bio/${b.slug}`,
          biography: {
            id: b.id,
            name: b.name,
            nameDevanagari: b.nameDevanagari,
            tradition: b.tradition,
            titleHonorific: b.titleHonorific,
            period: b.period,
          },
        };
      }
    } catch {}
  } else if (specialView?.type === 'knowledge-base') {
    seoConfig = {
      tab: 'smaran',
      ogType: 'website',
      title: 'सनातन ज्ञानकोश एवं रसिक विकी (Vrindopnishad Knowledge Base) • ३५+ मार्गदर्शिकाएँ',
      description: 'वृन्दावन भक्ति दर्शन, नित्य विहार, अचिन्त्य भेदाभेद, राधावल्लभ व गौड़ीय सम्प्रदाय इतिहास, परिक्रमा मार्ग, उत्सव एवं आध्यात्मिक शब्दावली का सम्पूर्ण विकी।',
      canonicalUrl: 'https://bhav.vrindopnishad.in/knowledge-base',
      collection: {
        name: 'वृन्दोपनिषद् सनातन ज्ञानकोश (Knowledge Base)',
        description: 'वृन्दावन भक्ति दर्शन, सम्प्रदाय, परिक्रमा, उत्सव और शब्दावली का अध्ययन केंद्र।',
        url: 'https://bhav.vrindopnishad.in/knowledge-base',
      },
    };
  } else if (specialView?.type === 'pustakalaya') {
    seoConfig = {
      tab: 'smaran',
      ogType: 'website',
      title: 'श्री वृन्दोपनिषद् पवित्र ग्रंथ पुस्तकालय (Sacred PDF Pustakalaya) • गीताप्रेस व भक्तमाल',
      description: 'श्री रामचरितमानस, साधक संजीवनी, श्री भक्तमाल (४ खण्ड), शुक सुधा, सुन्दरकाण्ड, श्रीरामरक्षा व श्रीविष्णु सहस्रनाम प्रामाणिक PDF पठन व डाउनलोड हेतु।',
      canonicalUrl: 'https://bhav.vrindopnishad.in/pustakalaya',
      collection: {
        name: 'श्री वृन्दोपनिषद् पवित्र ग्रंथ पुस्तकालय',
        description: 'गीताप्रेस एवं वैष्णव परम्परा के प्रामाणिक ग्रंथों का नि:शुल्क PDF पठन एवं डाउनलोड केन्द्र।',
        url: 'https://bhav.vrindopnishad.in/pustakalaya',
      },
    };
  } else if (specialView?.type === 'music') {
    const album = specialView.albumSlug ? getAlbumBySlugOrId(specialView.albumSlug) : undefined;
    if (album) {
      seoConfig = {
        tab: 'smaran',
        ogType: 'website',
        ogImage: `https://bhav.vrindopnishad.in${album.coverArtUrl}`,
        ogImageWidth: 640,
        ogImageHeight: 640,
        title: `${album.titleDevanagari} (${album.trackIds.length} भजन) • ${album.title} | वृन्दोपनिषद् संगीत`,
        description: `${album.subtitle} — ${album.description}`.slice(0, 160),
        canonicalUrl: `https://bhav.vrindopnishad.in/music/${encodeURIComponent(album.slug)}`,
        collection: {
          name: `${album.titleDevanagari} — ${album.title}`,
          description: album.description,
          url: `https://bhav.vrindopnishad.in/music/${encodeURIComponent(album.slug)}`,
        },
      };
    } else {
      seoConfig = {
        tab: 'smaran',
        ogType: 'website',
        ogImage: 'https://bhav.vrindopnishad.in/assets/albums/hero-sangeet-banner.webp',
        ogImageWidth: 1280,
        ogImageHeight: 720,
        title: `वृन्दोपनिषद् संगीत मंदिर (${PUBLISHED_ALBUMS.length} संग्रह · ${PUBLISHED_ALBUM_TRACKS.length} भजन) | वृन्दोपनिषद् 2.0`,
        description: 'स्वर-लय-तान स्टूडियो, संस्कृत महासंगम, भारतीय लोक रस एवं ब्रज रसिक पदावली एल्बम — बोल, राग व सीधे पद पाठ सहित।',
        canonicalUrl: 'https://bhav.vrindopnishad.in/music',
        collection: {
          name: 'वृन्दोपनिषद् नाद स्टूडियो संगीत एवं एल्बम',
          description: `${PUBLISHED_ALBUMS.length} स्टूडियो एल्बम, संस्कृत महासंगम एवं ब्रज रसिक पदावली संगीत संग्रह।`,
          url: 'https://bhav.vrindopnishad.in/music',
        },
      };
    }
  } else if (specialView?.type === 'festivals') {
    const f = specialView.slug ? FESTIVALS_BY_SLUG[specialView.slug] : undefined;
    if (f) {
      seoConfig = {
        tab: 'smaran',
        ogType: 'article',
        ogImage: `https://bhav.vrindopnishad.in${f.plateImage}`,
        title: `${f.hindiName} • इतिहास, विधि व राग | वृन्दोपनिषद् 2.0`,
        description: f.descriptionHi,
        canonicalUrl: `https://bhav.vrindopnishad.in/festivals/${encodeURIComponent(f.slug)}`,
        festival: {
          slug: f.slug,
          name: f.hindiName,
          description: f.descriptionHi,
          plateImage: f.plateImage,
          faqs: (f.faqs || []).map((q) => ({ q: q.questionHi, a: q.answerHi })),
        },
      };
    } else {
      seoConfig = {
        tab: 'smaran',
        ogType: 'website',
        title: 'श्री वृन्दावन एवं ब्रज महोत्सव धरोहर (झूलन, राधाष्टमी, शरद रास, होरी) | वृन्दोपनिषद् 2.0',
        description: 'सावन झूलन यात्रा, श्री राधाष्टमी, शरद पूर्णिमा महारास, ब्रज होरी व जन्माष्टमी उत्सव का इतिहास, राग एवं दर्शन विधि।',
        canonicalUrl: 'https://bhav.vrindopnishad.in/festivals',
        collection: {
          name: 'श्री वृन्दावन एवं ब्रज महोत्सव धरोहर',
          description: 'ब्रजमण्डल के ६ प्रमुख उत्सव, राग एवं मंदिर सेवा विधि।',
          url: 'https://bhav.vrindopnishad.in/festivals',
        },
      };
    }
  } else if (specialView?.type === 'glossary') {
    const terms = (Array.isArray(brajGlossaryData) ? brajGlossaryData : (brajGlossaryData as any)?.default || []) as any[];
    const g = specialView.slug ? terms.find((t) => t.id === specialView.slug) : undefined;
    if (g) {
      seoConfig = {
        tab: 'smaran',
        ogType: 'article',
        title: `${g.term} (${g.transliteration}) — अर्थ एवं ब्रज रस सन्दर्भ | वृन्दोपनिषद् 2.0`,
        description: g.meaningDevanagari,
        canonicalUrl: `https://bhav.vrindopnishad.in/glossary/${encodeURIComponent(g.id)}`,
        glossaryTerm: {
          id: g.id,
          term: g.term,
          transliteration: g.transliteration,
          meaning: g.meaningDevanagari,
        },
      };
    } else {
      seoConfig = {
        tab: 'smaran',
        ogType: 'website',
        title: `ब्रजभाषा आध्यात्मिक शब्दकोश (${terms.length} सिद्धांत व ७०+ पद शब्द) • Braj Glossary | वृन्दोपनिषद् 2.0`,
        description: 'नित्य विहार, निकुंज, मंजरी भाव, सखी भाव, राधा दास्य व ब्रज रसिक वाणी शब्दार्थ का सम्पूर्ण पारिभाषिक शब्दकोश।',
        canonicalUrl: 'https://bhav.vrindopnishad.in/glossary',
        collection: {
          name: 'ब्रज रस एवं निकुंज उपासना शब्दकोश',
          description: 'ब्रज रसिक भक्ति के पारिभाषिक सिद्धांत एवं पद शब्दावली।',
          url: 'https://bhav.vrindopnishad.in/glossary',
        },
      };
    }
  } else if (specialView?.type === 'ragas') {
    const rMap = ((ragaIndexData as any)?.default || ragaIndexData || {}) as Record<
      string,
      { name: string; padas: string[] }
    >;
    const rInfo = specialView.slug ? rMap[specialView.slug] : undefined;
    if (rInfo && specialView.slug) {
      seoConfig = {
        tab: 'padavali',
        ogType: 'website',
        title: `राग ${rInfo.name} के पावन पद (${rInfo.padas.length} पद) • ब्रज रसिक संगीत | वृन्दोपनिषद् 2.0`,
        description: `शास्त्रीय राग ${rInfo.name} में निबद्ध ${rInfo.padas.length} प्रामाणिक ब्रज रसिक पदों का मूल पाठ, रचयिता एवं भावार्थ संग्रह।`,
        canonicalUrl: `https://bhav.vrindopnishad.in/raga/${encodeURIComponent(specialView.slug)}`,
        collection: {
          name: `राग ${rInfo.name} पद संग्रह`,
          description: `शास्त्रीय राग ${rInfo.name} में निबद्ध ब्रज रसिक पद।`,
          url: `https://bhav.vrindopnishad.in/raga/${encodeURIComponent(specialView.slug)}`,
        },
      };
    } else {
      const rCount = Object.keys(rMap).length;
      seoConfig = {
        tab: 'padavali',
        ogType: 'website',
        title: `शास्त्रीय राग कोष (${rCount} राग) • ब्रज रस पदावली | वृन्दोपनिषद् 2.0`,
        description: `श्री वृन्दावन रसिक वाणी में निबद्ध ${rCount} शास्त्रीय एवं ब्रज लोक रागों (विभास, कल्याण, केदार, बिलावल, सारंग, मलार) के समस्त पावन पदों का संग्रह।`,
        canonicalUrl: 'https://bhav.vrindopnishad.in/ragas',
        collection: {
          name: 'श्री वृन्दावन शास्त्रीय राग कोष',
          description: `${rCount} शास्त्रीय रागों के पावन पद संग्रह।`,
          url: 'https://bhav.vrindopnishad.in/ragas',
        },
      };
    }
  } else if (specialView?.type === 'themes') {
    const tMap = ((themeHubsData as any)?.default || themeHubsData || {}) as Record<
      string,
      { slug: string; nameDevanagari: string; nameEnglish: string; description: string; padas: string[] }
    >;
    const tInfo = specialView.slug ? tMap[specialView.slug] : undefined;
    if (tInfo) {
      seoConfig = {
        tab: 'padavali',
        ogType: 'website',
        title: `${tInfo.nameDevanagari} (${tInfo.padas.length} पावन पद) • ${tInfo.nameEnglish} | वृन्दोपनिषद् 2.0`,
        description: tInfo.description,
        canonicalUrl: `https://bhav.vrindopnishad.in/theme/${encodeURIComponent(tInfo.slug)}`,
        collection: {
          name: tInfo.nameDevanagari,
          description: tInfo.description,
          url: `https://bhav.vrindopnishad.in/theme/${encodeURIComponent(tInfo.slug)}`,
        },
      };
    } else {
      seoConfig = {
        tab: 'padavali',
        ogType: 'website',
        title: 'ब्रज उत्सव एवं लीला प्रसंग संग्रह (Themes & Festivals) | वृन्दोपनिषद् 2.0',
        description: 'होली-फाग, श्री राधाष्टमी, झूलन महोत्सव, शरद पूर्णिमा महारास, अष्टयाम सेवा एवं एकादशी व्रत के पावन पदों का विषयवार संग्रह।',
        canonicalUrl: 'https://bhav.vrindopnishad.in/themes',
        collection: {
          name: 'ब्रज उत्सव व लीला प्रसंग संग्रह',
          description: 'ब्रज लीला व उत्सव प्रसंगों के पावन पद।',
          url: 'https://bhav.vrindopnishad.in/themes',
        },
      };
    }
  } else if (guideSlug && TOPICAL_GUIDES_META[guideSlug]) {
    const gMeta = TOPICAL_GUIDES_META[guideSlug];
    seoConfig = {
      tab: 'smaran',
      ogType: 'article',
      title: gMeta.title,
      description: gMeta.description,
      canonicalUrl: `https://bhav.vrindopnishad.in/${guideSlug}`,
      guide: {
        slug: guideSlug,
        title: gMeta.title,
        description: gMeta.description,
        faqs: gMeta.faqs,
      },
    };
  } else {
    switch (tab) {
      case 'smaran':
        seoConfig.title = 'वृन्दोपनिषद् 2.0 • Home Sanctuary, ब्रज रस पदावली व नित्य सेवा';
        seoConfig.description = 'श्री धाम वृन्दावन रसिक वाणी (हित चौरासी, केलिमाल, राधा सुधा निधि), ११,९५९ ब्रज रस पद, २४ ग्रंथ, १३१ रसिक संत, स्तोत्र व नित्य अष्टयाम सेवा का प्रामाणिक डिजिटल आश्रम।';
        seoConfig.canonicalUrl = 'https://bhav.vrindopnishad.in/';
        break;
      case 'granthas':
        seoConfig.title = 'Sanatan Mahagranth Parayana • ५ अमर महाकाव्य एवं १,०२१ अध्याय (Path Vrindopnishad)';
        seoConfig.description = 'श्रीमद् वाल्मीकि रामायण (७ काण्ड), श्रीमद्भागवत महापुराण (१२ स्कन्ध), श्री रामचरितमानस, श्रीमद्भगवद्गीता व श्री दुर्गा सप्तशती के ३५,९५५ प्रामाणिक श्लोकों का संपूर्ण मूल पाठ व पारायण।';
        seoConfig.canonicalUrl =
          options?.origin === 'https://bhav.vrindopnishad.in'
            ? 'https://bhav.vrindopnishad.in/granthas'
            : parsedPathname === '/granthas' && !options?.origin
            ? 'https://path.vrindopnishad.in/'
            : `${canonicalDomain}/`;
        break;
      case 'padavali':
        seoConfig.title = 'ब्रज रस पद्यावली संग्रह • ११,९५९ पावन रसिक वाणी पद व २४ संकलन | वृन्दोपनिषद्';
        seoConfig.description = 'श्री हित चौरासी, केलिमाल, राधा सुधा निधि, सूरसागर, मीरा पदावली, बयालीस लीला सहित २४ प्रामाणिक ब्रज रसिक वाणी ग्रंथों का अखंड संग्रह।';
        seoConfig.canonicalUrl = 'https://bhav.vrindopnishad.in/padavali';
        break;
      case 'feed':
        seoConfig.title = 'Darshan Feed • नित्य वृन्दावन धाम दर्शन | वृन्दोपनिषद्';
        seoConfig.description = 'श्री वृन्दावन धाम के प्रमुख मंदिरों के प्रत्यक्ष दर्शन, उत्सव, आरती व नित्य विलास।';
        seoConfig.canonicalUrl = 'https://bhav.vrindopnishad.in/feed';
        break;
      case 'milestones':
        seoConfig.title = 'Devotion Milestones • अखंड निष्ठा व साधना सोपान | वृन्दोपनिषद्';
        seoConfig.description = 'अखंड साधना स्ट्रीक, अंतरंग ध्यान सिद्धि एवं श्रीजी कृपा के पावन सोपान।';
        seoConfig.canonicalUrl = 'https://bhav.vrindopnishad.in/milestones';
        break;
      case 'rituals':
        seoConfig.title = 'Nitya Upasana • ३१+ नित्य आरती, चालीसा, स्तोत्र व अष्टक संग्रह | वृन्दोपनिषद् 2.0';
        seoConfig.description = 'श्री राधा चालीसा, कुंजबिहारी आरती, हनुमान चालीसा, शिव तांडव स्तोत्र, यमुनाष्टकम् सहित सम्पूर्ण सनातन नित्य उपासना संग्रह।';
        seoConfig.canonicalUrl = 'https://bhav.vrindopnishad.in/rituals';
        break;
      case 'places':
        seoConfig.title = 'Sacred Places & Dham Darshan • ३३+ पवित्र धाम, तीर्थ व दिव्य लीला स्थल | वृन्दोपनिषद् 2.0';
        seoConfig.description = 'श्री निधिवन राज, सेवा कुंज, राधावल्लभ मंदिर, गोवर्धन, राधा कुण्ड, बरसाना, अयोध्या, काशी, केदारनाथ सहित पावन तीर्थ दर्शन व इतिहास।';
        seoConfig.canonicalUrl = 'https://bhav.vrindopnishad.in/places';
        break;
      case 'stories':
        seoConfig.title = 'Katha Sanctuary • २२+ दिव्य पौराणिक कथाएं एवं ब्रज लीला प्रसंग | वृन्दोपनिषद् 2.0';
        seoConfig.description = 'श्री महारास लीला, शबरी भक्ति, गोवर्धन धारण, नरसी मेहता हुंडी, करमाबाई खिचड़ी, गजेन्द्र मोक्ष सहित प्रेरणादायक भक्ति कथाएं।';
        seoConfig.canonicalUrl = 'https://bhav.vrindopnishad.in/stories';
        break;
      case 'biographies':
        seoConfig.title = 'Charitra Darshan • २५+ पूज्य रसिक संत, महर्षि व आचार्य चरित्र | वृन्दोपनिषद् 2.0';
        seoConfig.description = 'श्री चैतन्य महाप्रभु, वल्लभाचार्य, निम्बार्काचार्य, स्वामी हरिदास, हित हरिवंश, सूरदास, तुलसीदास, मीराबाई, एकनाथ, तुकाराम के पावन जीवन चरित।';
        seoConfig.canonicalUrl = 'https://bhav.vrindopnishad.in/biographies';
        break;
    }
  }

  const seo = generateSEOMetadata(seoConfig);

  const html = renderToString(
    <StrictMode>
      <App
        initialTab={tab}
        initialPadId={padId}
        initialAuthor={authorQuery}
        initialGranthaId={granthaQuery}
        initialGuideSlug={guideSlug}
        initialSpecialView={specialView}
        initialEntityLanding={entityLanding}
        initialRitualSlug={ritualQuery}
        initialPlaceSlug={placeQuery}
        initialStorySlug={storyQuery}
        initialSaintSlug={bioQuery}
        initialRitualData={ritualData}
        initialPlaceData={placeData}
        initialStoryData={storyData}
        initialSaintData={bioData}
        components={{
          PadavaliReader,
          MahagranthReader,
          MilestonesView,
          NityaUpasanaReader,
          KathaSanctuary,
          CharitraDarshan,
          DhamTirthaSection,
          TopicalGuideView,
          KnowledgeBaseHubView,
          GlossaryView,
          FestivalGuideView,
          RagaDirectoryView,
          ThemeHubView,
          PustakalayaView,
          DedicatedPadReadingView,
          SacredSectionsBanner,
          MusicSanctuaryView,
          HomeMusicAlbumsShelf,
        }}
      />
    </StrictMode>
  );

  return {
    html,
    seo,
    initialState: {
      tab,
      padId,
      initialPad: pad,
    },
  };
}

export { mapPadToEpicChapter } from './services/sacredDatabase';
