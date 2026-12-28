/**
 * Vrindopnisad 2.0 - Cloudflare Pages Functions Edge Interceptor
 * Dynamically handles edge SEO, 301 cross-domain redirects, multi-domain canonical ownership,
 * pre-rendered static HTML routing for all 29 collections, response-level content injection for all 781 chapters,
 * dynamic JSON-LD Schema.org graphs, and staging noindex protection for the-vrinda.pages.dev.
 */

import canonicalGranthasData from '../src/data/canonicalGranthas.json';
import canonicalSaintsData from '../src/data/canonicalSaints.json';
import sectionRedirectsData from '../src/data/sectionRedirects.json';
import topicalGuidesMetaData from '../src/data/topicalGuidesMeta.json';
import brajGlossaryData from '../src/data/brajGlossary.json';
import edgeCacheVersionData from '../src/data/edgeCacheVersion.json';
import celebratedPadasData from '../src/data/celebratedPadas.json';
import {
  buildPadBackchainLinksAsync as buildLazyPadBackchains,
} from './edgeBackchains';
import {
  fetchMatchedSaintSlice,
  loadBioEntry,
  loadBioKeys,
  loadEpicChapterList,
  loadEpicChapterSnippet,
  loadGranthaCrawlMeta,
  loadGranthaCrawlPage,
  loadPadThemes,
  loadPlaceEntry,
  loadRagaDetail,
  loadRagasMeta,
  loadRitualEntry,
  loadSaintsDir,
  loadStoryEntry,
  loadThemeItem,
  loadThemesMeta,
  lookupLegacyRedirectTarget,
  lookupPadaRecordDirect,
  lookupPadaTupleDirect,
  matchSaintDirEntries,
  recoverMissingPadSlugAsync,
  resolveAliasChain,
  resolvePadDirectOrAlias,
  type PadaPrecomputedMeta,
  type PadaSnippetTuple,
} from './edgeDataLoaders';
import { FESTIVALS_BY_SLUG, FESTIVALS_LIST } from '../src/data/festivalsData';
import { KNOWLEDGE_CATALOG } from '../src/data/knowledgeCatalog';
import { stripSaintHonorifics, compactSaintKey, toAsciiSlug, transliterateDevanagari } from '../src/utils/transliterate';
import {
  formatPadSeoTitle,
  formatPadSeoDescription,
  buildPadSeoKeywords,
  buildPadSeoFaqs,
  derivePadSemanticProfile,
} from '../src/utils/seoTitleFormatter';
import {
  getSaintPortrait,
  getSaintArtworkVariations,
  getDhamArtwork,
  getDhamArtworkVariations,
  getRitualArtwork,
  getRitualArtworkVariations,
  getKathaArtwork,
  getKathaArtworkVariations,
  getRagaArtworkVariations,
  getThemeArtworkVariations,
  getEpicChapterVariations,
} from '../src/services/devotionalVisuals';
import {
  resolveDarshanChoicesForContent,
  resolveDarshanVariations,
  type DarshanVisualChoice,
} from '../src/config/darshanVisualRules';
import {
  handleTtsApi,
  handleHybridSearchApi,
  handleR2ArtifactCacheApi,
  handleR2QuotaStatsApi,
  loadCanonicalPdfMap,
  renderLiveBooksSitemapXml,
  renderLivePdfAtomFeedXml,
  toPublicPdfUrl,
  tryServeFromR2,
  type CanonicalPdfEntry,
  type EdgeEnv,
} from './apiHandlers';
import { PUSTAKALAYA_BOOKS } from '../src/data/pustakalayaCatalog';
import { PUBLISHED_ALBUMS, PUBLISHED_ALBUM_TRACKS } from '../src/data/publishedMusicAlbums';
import { handleMusicApi } from './musicApiHandlers';
import { handlePosterAndEmbedRequest } from './seoPosterAndEmbed';
import {
  handleAgentMcpRequest,
  shouldServeMarkdown,
  buildMarkdownForRoute,
} from './agentMcpHandlers';
import { computePanchangForDate } from '../src/services/panchangService';
import { buildShlokaSeoMeta } from '../src/utils/shlokaMeta';

function escapeHtml(text: unknown): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

interface EdgeEpicVerseRow {
  id?: string;
  slug?: string;
  titleDevanagari?: string;
  verseNumber?: number | string;
  bhavarth?: string;
  verses?: Array<{
    stanzaNumber?: number;
    linesDevanagari?: string[];
    linesTransliteration?: string[];
    linesEnglish?: string[];
  }>;
}

// Bounded isolate cache for /data/epics/<epic>/index.json chapter->filename maps and recent chapter chunks (~200 KB max)
const EPIC_FILE_MAP_CACHE = new Map<string, Map<string, string>>();
const EPIC_CHAPTER_VERSES_LRU = new Map<string, EdgeEpicVerseRow[]>();
const EPIC_CHAPTER_VERSES_LRU_MAX = 4;

async function fetchFullEpicChapterVerses(
  env: Env,
  origin: string,
  granthaId: string,
  chapterId: string
): Promise<EdgeEpicVerseRow[]> {
  if (!env?.ASSETS?.fetch) return [];
  const verseCacheKey = `${granthaId}:${chapterId}`;
  const cachedVerses = EPIC_CHAPTER_VERSES_LRU.get(verseCacheKey);
  if (cachedVerses) return cachedVerses;
  try {
    let chMap = EPIC_FILE_MAP_CACHE.get(granthaId);
    if (!chMap) {
      const indexUrl = `${origin}/data/epics/${encodeURIComponent(granthaId)}/index.json`;
      const indexRes = await env.ASSETS.fetch(new Request(indexUrl));
      if (!indexRes.ok) return [];
      const indexJson = (await indexRes.json()) as {
        chapters?: Array<{ id?: string; file?: string }>;
      };
      chMap = new Map<string, string>();
      for (const c of indexJson.chapters || []) {
        if (c.id && c.file) chMap.set(c.id, c.file);
      }
      if (EPIC_FILE_MAP_CACHE.size < 10) {
        EPIC_FILE_MAP_CACHE.set(granthaId, chMap);
      }
    }
    const fileName = chMap.get(chapterId);
    if (!fileName) return [];
    const chunkUrl = `${origin}/data/epics/${encodeURIComponent(granthaId)}/${encodeURIComponent(fileName)}`;
    const chunkRes = await env.ASSETS.fetch(new Request(chunkUrl));
    if (!chunkRes.ok) return [];
    const parsed = await chunkRes.json();
    const rows = Array.isArray(parsed) ? (parsed as EdgeEpicVerseRow[]) : [];
    if (rows.length > 0) {
      if (EPIC_CHAPTER_VERSES_LRU.has(verseCacheKey)) EPIC_CHAPTER_VERSES_LRU.delete(verseCacheKey);
      EPIC_CHAPTER_VERSES_LRU.set(verseCacheKey, rows);
      if (EPIC_CHAPTER_VERSES_LRU.size > EPIC_CHAPTER_VERSES_LRU_MAX) {
        const oldest = EPIC_CHAPTER_VERSES_LRU.keys().next().value;
        if (oldest !== undefined) EPIC_CHAPTER_VERSES_LRU.delete(oldest);
      }
    }
    return rows;
  } catch {
    return [];
  }
}

async function resolveCanonicalShlokaUrl(
  env: Env,
  origin: string,
  grantha: string,
  chapter: string,
  verseIdOrSlug: string,
  canonicalHost = 'https://path.vrindopnishad.in'
): Promise<string> {
  const cleanChapter = normalizeEpicChapterSlug(grantha, chapter);
  const baseUrl = `${canonicalHost}/grantha/${encodeURIComponent(grantha)}/${encodeURIComponent(cleanChapter)}`;
  if (!verseIdOrSlug) return baseUrl;
  const qClean = String(verseIdOrSlug).trim();
  const qLower = qClean.toLowerCase();
  const verses = await fetchFullEpicChapterVerses(env, origin, grantha, cleanChapter);
  if (verses.length > 0) {
    let matched = verses.find((row) => {
      const rSlug = (row.slug || row.id || '').trim();
      return rSlug === qClean || row.id === qClean || rSlug.toLowerCase() === qLower || (row.id || '').toLowerCase() === qLower;
    });
    if (!matched) {
      matched = verses.find((row, idx) => {
        const vStr = String(row.verseNumber || idx + 1);
        return (
          vStr === qClean ||
          qLower === `shlok-${vStr}` ||
          qLower === `doha-${vStr}` ||
          qLower === `chaupai-${vStr}` ||
          qLower.endsWith(`-shlok-${vStr}`) ||
          qLower.endsWith(`-doha-${vStr}`)
        );
      });
    }
    if (matched) {
      const resolvedSlug = (matched.slug || matched.id || qClean).trim();
      return `${baseUrl}/${encodeURIComponent(resolvedSlug)}`;
    }
  }
  return `${baseUrl}/${encodeURIComponent(qClean)}`;
}

function toBhavAssetUrl(assetPath: string, baseOrigin = 'https://path.vrindopnishad.in'): string {
  if (!assetPath) return `${baseOrigin}/assets/temples/banke-bihari-v2.webp`;
  return assetPath.startsWith('http') ? assetPath : `${baseOrigin}${assetPath.startsWith('/') ? assetPath : `/${assetPath}`}`;
}

function buildSchemaImageObjects(
  variations: DarshanVisualChoice[],
  baseDomain: string,
  entityLabel: string,
  entitySubtitle?: string
): Array<Record<string, unknown>> {
  const seen = new Set<string>();
  const uniqueList = variations.filter((v) => {
    if (!v?.src || seen.has(v.src)) return false;
    seen.add(v.src);
    return true;
  }).slice(0, 4);

  return uniqueList.map((v, idx) => {
    const absUrl = toBhavAssetUrl(v.src, baseDomain);
    return {
      '@type': 'ImageObject',
      'url': absUrl,
      'contentUrl': absUrl,
      'width': v.width || 1254,
      'height': v.height || 1254,
      'encodingFormat': 'image/webp',
      'name': `${entityLabel} — ${v.label}`,
      'caption':
        v.seoCaption ||
        `${entityLabel}${entitySubtitle ? ` (${entitySubtitle})` : ''} — ${v.label}${v.mandir ? `, ${v.mandir}` : ''} | वृन्दोपनिषद्`,
      ...(idx === 0 ? { 'representativeOfPage': true } : {}),
      'creditText': 'वृन्दोपनिषद् 2.0 (Vrindopnishad)',
      'copyrightNotice': '© वृन्दोपनिषद् 2.0 (Vrindopnishad)',
      'license': 'https://bhav.vrindopnishad.in/about',
      'acquireLicensePage': 'https://bhav.vrindopnishad.in/about',
      ...(v.geo ? { 'contentLocation': { '@type': 'Place', 'name': v.geo } } : {}),
    };
  });
}

function buildSsrDarshanGalleryHtml(
  variations: DarshanVisualChoice[],
  entityLabel: string,
  entitySubtitle?: string
): string {
  const uniqueList = variations.filter((v, idx, arr) => v?.src && arr.findIndex((x) => x.src === v.src) === idx).slice(0, 4);
  if (!uniqueList.length) return '';
  const lead = uniqueList[0];
  const extras = uniqueList.slice(1);
  const leadFocusPct = Math.round((lead.focusY ?? 0.35) * 100);
  const leadAlt = `${entityLabel}${entitySubtitle ? ` (${entitySubtitle})` : ''} — ${lead.label} | ${lead.mandir} दर्शन`;
  return `
        <figure class="sanctuary-ssr-gallery" style="margin: 0 0 1.5rem 0; overflow: hidden; border-radius: 1rem; border: 1px solid #fde68a; background: #fffdf9;">
          <img src="${lead.src}" alt="${escapeHtml(leadAlt)}" width="${lead.width || 1254}" height="${lead.height || 1254}" fetchpriority="high" style="width: 100%; max-height: 300px; object-fit: cover; object-position: center ${leadFocusPct}%; display: block;" />
          ${extras.length > 0 ? `<div style="display: grid; grid-template-columns: repeat(${extras.length}, minmax(0, 1fr)); gap: 0.45rem; padding: 0.5rem; border-top: 1px solid #fef3c7; background: #faf8f4;">
            ${extras.map((ex, i) => `<img src="${ex.src}" alt="${escapeHtml(`${entityLabel} — ${ex.label} (रूप ${i + 2})`)}" width="${ex.width || 1254}" height="${ex.height || 1254}" loading="lazy" style="width: 100%; height: 68px; object-fit: cover; border-radius: 0.5rem; display: block;" />`).join('')}
          </div>` : ''}
          <figcaption style="padding: 0.55rem 0.95rem; font-size: 0.8rem; color: #78350f; border-top: 1px solid #fef3c7;">${escapeHtml(lead.label)}${lead.mandir ? ` • ${escapeHtml(lead.mandir)}` : ''} • ${uniqueList.length} दिव्य दर्शन रूप</figcaption>
        </figure>`;
}

function cleanPadAnchorTitle(rawTitle: string): string {
  return String(rawTitle || '')
    .split(/\s+[-–—]\s+/)[0]
    .replace(/\s*\([^)]*(?:पद|राग|भाव|अर्थ|संस्कृत)[^)]*\)\s*$/u, '')
    .trim() || String(rawTitle || '').trim();
}

interface Env extends EdgeEnv { }

const EDGE_CACHE_VERSION: string = (edgeCacheVersionData as any)?.v || 'v1';

function buildCachedRedirect(targetUrl: string, status = 301): Response {
  return new Response(null, {
    status,
    headers: {
      Location: targetUrl,
      'Cache-Control': 'public, max-age=3600, s-maxage=604800, stale-while-revalidate=604800',
      'CDN-Cache-Control': 'public, max-age=604800',
      'Cloudflare-CDN-Cache-Control': 'public, max-age=604800',
    },
  });
}

async function resolveAnyPadBySlug(
  rawId: string,
  requestUrl: string,
  env: EdgeEnv
): Promise<{ slug: string; tuple: PadaSnippetTuple; meta?: PadaPrecomputedMeta } | null> {
  const direct = await resolvePadDirectOrAlias(rawId, requestUrl, env);
  if (direct) return direct;
  const recovered = await recoverMissingPadSlugAsync(rawId, requestUrl, env);
  if (recovered) {
    const rec = await lookupPadaRecordDirect(recovered, requestUrl, env);
    if (rec) return { slug: recovered, tuple: rec.tuple, meta: rec.meta };
  }
  return null;
}

const GRANTHA_ALIASES: Record<string, string> = {
  'shri-hit-chaurasi': 'hit-chaurasi',
  'hita-chaurasi': 'hit-chaurasi',
  'sri-hit-chaurasi': 'hit-chaurasi',
  'shri-kelimal': 'kelimal',
  'shri-radha-sudha-nidhi': 'hit-chaurasi',
  'radha-sudha-nidhi': 'hit-chaurasi',
  'radha-sudha-shataka': 'hit-chaurasi',
  'shri-radha-upasudha-nidhi-10': 'hit-chaurasi',
  'shri-sfut-vani': 'hit-chaurasi',
  'shri-hit-sfut-vani': 'hit-chaurasi',
  'radha-govind-git': 'bhakti-shatak',
  'shyama-shyam-gita': 'bhakti-shatak',
  'prem-ras-madira': 'bhakti-shatak',
  'prata-smaran-stotra': 'stotras',
  'ras-man-ke-pada': 'rasik-vani-sangrah',
  'bayalis-leela': 'bayalees-leela',
  'shrringar-shata': 'bayalees-leela',
  'shrringar-ras-ke-dohe': 'bayalees-leela',
  'ashtadash-pada': 'kelimal',
  'shri-haridasa': 'kelimal',
  'svami-shri-haridas-ji': 'kelimal',
  'nikunj-ras-vallari': 'braj-dham-mahatmya',
  'braj-dham-lila': 'braj-dham-mahatmya',
  'shri-radha-shataka': 'braj-binod',
  'vrindavan-shataka': 'braj-binod',
  'sri-radhika-maharas': 'braj-dohe',
  'braj-ke-sevaiya': 'braj-savaiya',
  'anurag-ras': 'narayan-swami-vani',
  'braj-vilasa': 'rasik-vani-sangrah',
  'ras-ke-pada': 'rasik-vani-sangrah',
  'sri-radhika-tapani-upnishad': 'rasik-vani-sangrah',
  'shri-radha-chatushloki': 'rasik-vani-sangrah',
  'shodash-gita': 'rasik-vani-sangrah',
  'vrindavan-rahasy-vinoda': 'rasik-vani-sangrah',
  'krishn-janm-khnda': 'rasik-vani-sangrah',
  'vallabh-sakhi': 'rasik-vani-sangrah',
  'pad-ratnakara': 'rasik-vani-sangrah',
  'prem-bhakti-chndrika': 'rasik-vani-sangrah',
  'sanat-kumar-snhita': 'rasik-vani-sangrah',
};

const SAINT_ALIASES: Record<string, { kind: 'sant' | 'pad' | 'grantha' | 'guide' | 'bio'; target: string }> = {
  'shri-hathi-radha-sudha-shatak': { kind: 'sant', target: 'hathi-ji' },
  'shri-hathi': { kind: 'sant', target: 'hathi-ji' },
  'shri-biharin-dev-biharin-dev-siddhant-ki-sakhi': { kind: 'sant', target: 'biharin-dev-ji' },
  'shri-biharin-dev': { kind: 'sant', target: 'biharin-dev-ji' },
  'shri-biharin-deva': { kind: 'sant', target: 'biharin-dev-ji' },
  'shri-agradasa': { kind: 'sant', target: 'agra-ali' },
  'shri-vnshi-ali': { kind: 'sant', target: 'vanshi-ali-ji' },
  'shri-nagaridasa': { kind: 'sant', target: 'nagaridas' },
  'shri-nagaridas-maharaj-savnt-sinha': { kind: 'sant', target: 'nagaridas' },
  'priyasharana': { kind: 'sant', target: 'priyasharan-ji' },
  'shri-vitthal-vipul-deva': { kind: 'sant', target: 'vitthal-vipul-bihari' },
  'shri-viththal-vipul-dev-ju-ki-vani': { kind: 'sant', target: 'vitthal-vipul-bihari' },
  'shri-kumbhanadas-ji-ki-vani': { kind: 'sant', target: 'kumbhandas' },
  'shri-ramasakhi-maharaja': { kind: 'sant', target: 'ramsakhi-ji' },
  'shri-rasik-deva': { kind: 'sant', target: 'rooprasik' },
  'shri-lalit-kishori-dev-ju-ki-vani': { kind: 'grantha', target: 'lalit-kishori-vani' },
  'shri-ladaili-lala': { kind: 'sant', target: 'lalit-ladaiti' },
  'shri-radhacharan-dasa': { kind: 'sant', target: 'krishnachandra-radhacharan-das' },
  'shri-keli-sakhi': { kind: 'pad', target: 'jagat-mein-jaagai-jaako-bhaag-shri-keli-sakhi-ji' },
  'krishnayamal-tntra': { kind: 'pad', target: 'radhapriyamayurasya-yatra-radhekshanaprabham-krishnayamal-tantra-167' },
  'braj-dham-lila': { kind: 'grantha', target: 'braj-dham-mahatmya' },
  'braj-ke-sevaiya': { kind: 'grantha', target: 'braj-savaiya' },
  'sanat-kumar-snhita': { kind: 'grantha', target: 'rasik-vani-sangrah' },
  'jagadguru-shri-nimbarkacharya': { kind: 'bio', target: 'jagadguru-nimbarkacharya' },
  'shri-hit-chndr-lal-gosvami': { kind: 'guide', target: 'rasik-saints-of-vrindavan' },
  'shri-kashthajihv-svami': { kind: 'guide', target: 'rasik-saints-of-vrindavan' },
  'shri-chndr-lal-gosvami-ji': { kind: 'guide', target: 'rasik-saints-of-vrindavan' },
};

// Cloudflare Workers / Pages runtime ambient type definitions
interface CFElement {
  getAttribute(name: string): string | null;
  hasAttribute(name: string): boolean;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
  before(content: string, extra?: { html?: boolean }): void;
  after(content: string, extra?: { html?: boolean }): void;
  prepend(content: string, extra?: { html?: boolean }): void;
  append(content: string, extra?: { html?: boolean }): void;
  setInnerContent(content: string, extra?: { html?: boolean }): void;
  remove(): void;
  removeAndKeepContent(): void;
  tagName: string;
}

interface CFHTMLRewriter {
  on(selector: string, handlers: { element?: (el: CFElement) => void }): CFHTMLRewriter;
  onDocument(handlers: { comments?: (comment: unknown) => void; text?: (text: unknown) => void }): CFHTMLRewriter;
  transform(response: Response): Response;
}

declare const HTMLRewriter: {
  prototype: CFHTMLRewriter;
  new(): CFHTMLRewriter;
};

type PagesFunction<T = Record<string, unknown>> = (context: {
  request: Request;
  next: (input?: Request | string, init?: RequestInit) => Promise<Response>;
  env: T;
  params: Record<string, string | string[]>;
  data: Record<string, unknown>;
  waitUntil: (promise: Promise<unknown>) => void;
}) => Promise<Response>;

const EPICS_META: Record<string, { name: string; author: string; desc: string }> = {
  'valmiki-ramayana': {
    name: 'श्रीमद् वाल्मीकि रामायण',
    author: 'महर्षि वाल्मीकि',
    desc: 'आदिकवि महर्षि वाल्मीकि प्रणीत प्रभु श्री राम के पावन चरित्र का अमर महाकाव्य',
  },
  'shrimad-bhagavatam': {
    name: 'श्रीमद् भागवत महापुराण',
    author: 'महर्षि वेदव्यास',
    desc: 'परमहंस संहिता, श्रीकृष्ण लीलामृत एवं अमलरस की सर्वोच्च भागवती ज्ञानधारा',
  },
  'ramcharitmanas': {
    name: 'श्री रामचरितमानस',
    author: 'गोस्वामी तुलसीदास',
    desc: 'कलयुग तारक प्रभु श्री राम के पावन चरित्र का अवधी महाकाव्य',
  },
  'bhagavad-gita': {
    name: 'श्रीमद्भगवद्गीता',
    author: 'महर्षि वेदव्यास',
    desc: 'कुरुक्षेत्र के समरांगण में योगेश्वर श्रीकृष्ण द्वारा अर्जुन को दिया गया आत्मज्ञान',
  },
  'durga-saptashati': {
    name: 'श्री दुर्गा सप्तशती',
    author: 'महर्षि मार्कण्डेय',
    desc: 'मार्कण्डेय पुराणान्तर्गत आदिशक्ति माँ भगवती के प्राकट्य व महात्म्य की पवित्र सप्तशती',
  },
};

const EPIC_SECTIONS: Record<string, Array<{ slug: string; name: string; subtitle: string; unitPlural: string }>> = {
  'shrimad-bhagavatam': [
    { slug: 'skandh-1', name: 'प्रथम स्कन्ध', subtitle: 'सृष्टि एवं भक्त चरित्र लीला', unitPlural: 'अध्याय' },
    { slug: 'skandh-2', name: 'द्वितीय स्कन्ध', subtitle: 'विराट रूप एवं भागवत धर्म', unitPlural: 'अध्याय' },
    { slug: 'skandh-3', name: 'तृतीय स्कन्ध', subtitle: 'कपिल गीता एवं वराह अवतार', unitPlural: 'अध्याय' },
    { slug: 'skandh-4', name: 'चतुर्थ स्कन्ध', subtitle: 'ध्रुव चरित्र एवं सती चरित्र', unitPlural: 'अध्याय' },
    { slug: 'skandh-5', name: 'पञ्चम स्कन्ध', subtitle: 'ऋषभदेव एवं जड़भरत चरित्र', unitPlural: 'अध्याय' },
    { slug: 'skandh-6', name: 'षष्ठ स्कन्ध', subtitle: 'अजामिल एवं वृत्रासुर चरित्र', unitPlural: 'अध्याय' },
    { slug: 'skandh-7', name: 'सप्तम स्कन्ध', subtitle: 'प्रह्लाद चरित्र एवं नृसिंह अवतार', unitPlural: 'अध्याय' },
    { slug: 'skandh-8', name: 'अष्टम स्कन्ध', subtitle: 'गजेन्द्र मोक्ष एवं वामन अवतार', unitPlural: 'अध्याय' },
    { slug: 'skandh-9', name: 'नवम स्कन्ध', subtitle: 'सूर्यवंश एवं श्रीराम चरित्र', unitPlural: 'अध्याय' },
    { slug: 'skandh-10', name: 'दशम स्कन्ध', subtitle: 'श्रीकृष्ण बाल, रास एवं द्वारका लीला', unitPlural: 'अध्याय' },
    { slug: 'skandh-11', name: 'एकादश स्कन्ध', subtitle: 'उद्धव गीता एवं ज्ञानोपदेश', unitPlural: 'अध्याय' },
    { slug: 'skandh-12', name: 'द्वादश स्कन्ध', subtitle: 'कलिधर्म एवं भागवत उपसंहार', unitPlural: 'अध्याय' },
  ],
  'valmiki-ramayana': [
    { slug: 'bal-kand', name: 'बालकाण्ड', subtitle: 'श्रीराम अवतार एवं सीता विवाह', unitPlural: 'सर्ग' },
    { slug: 'ayodhya-kand', name: 'अयोध्याकाण्ड', subtitle: 'वनगमन एवं भरत मिलाप', unitPlural: 'सर्ग' },
    { slug: 'aranya-kand', name: 'अरण्यकाण्ड', subtitle: 'दण्डकवन, शबरी एवं सीता हरण', unitPlural: 'सर्ग' },
    { slug: 'kishkindha-kand', name: 'किष्किन्धाकाण्ड', subtitle: 'सुग्रीव मैत्री एवं सीता अन्वेषण', unitPlural: 'सर्ग' },
    { slug: 'sundar-kand', name: 'सुन्दरकाण्ड', subtitle: 'हनुमान लंका गमन एवं अशोक वाटिका', unitPlural: 'सर्ग' },
    { slug: 'yuddha-kand', name: 'युद्धकाण्ड', subtitle: 'रावण वध एवं श्रीराम राज्याभिषेक', unitPlural: 'सर्ग' },
    { slug: 'uttar-kand', name: 'उत्तरकाण्ड', subtitle: 'रामराज्य, लव-कुश एवं महाप्रस्थान', unitPlural: 'सर्ग' },
  ],
};

// Epic chapter lists are pre-sorted at build time under /data/edge/chapters/<epic>/list.json

function extractChapterSampleTitle(openingVerse: string, fallbackName: string): string {
  const parts = String(openingVerse || '')
    .split(/[•\n]+/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const BOILERPLATE_RE = /^(?:॥\s*(?:श्लोक|दोहा|चौपाई|सोरठा|छन्द)\s*॥|.*(?:उवाच|ऊचुः)\s*[।:]?\s*)$/u;
  const raw = parts.find((p) => !BOILERPLATE_RE.test(p) && p.length >= 12) || parts[0] || '';
  const cleaned = raw.replace(/[॥।]+\s*[०-९\d]*\s*[॥।]*$/u, '').trim();
  if (!cleaned || cleaned === fallbackName) return fallbackName;
  if (cleaned.length <= 58) return cleaned;
  const cut = cleaned.slice(0, 58);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 24 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}

const saintsList: any[] = Array.isArray(canonicalSaintsData)
  ? canonicalSaintsData
  : (canonicalSaintsData as any)?.default || [];

const granthasList: any[] = Array.isArray(canonicalGranthasData)
  ? canonicalGranthasData
  : (canonicalGranthasData as any)?.default || [];

type GranthaMetaEntry = { id: string; name: string; author: string; description: string; category?: string };
type SaintMetaEntry = { id: string; name: string; slug: string; tradition?: string; biography?: string };
type GlossaryMetaEntry = { id: string; term: string; transliteration: string; meaningDevanagari: string; context?: string };

let _granthasMap: Map<string, GranthaMetaEntry> | null = null;
function getGranthasMap(): Map<string, GranthaMetaEntry> {
  if (_granthasMap) return _granthasMap;
  const m = new Map<string, GranthaMetaEntry>();
  for (const g of granthasList) {
    m.set(g.id, g);
    if (g.slug && g.slug !== g.id) m.set(g.slug, g);
  }
  _granthasMap = m;
  return m;
}

let _saintsMaps: { direct: Map<string, SaintMetaEntry>; compact: Map<string, SaintMetaEntry> } | null = null;
function getSaintsMaps() {
  if (_saintsMaps) return _saintsMaps;
  const direct = new Map<string, SaintMetaEntry>();
  const compact = new Map<string, SaintMetaEntry>();
  for (const s of saintsList) {
    if (s.slug) {
      direct.set(s.slug, s);
      direct.set(s.slug.toLowerCase(), s);
      const cSlug = compactSaintKey(s.slug);
      if (cSlug && !compact.has(cSlug)) compact.set(cSlug, s);
    }
    if (s.nameEng) {
      const k = s.nameEng.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      direct.set(k, s);
      const cEng = compactSaintKey(s.nameEng);
      if (cEng && !compact.has(cEng)) compact.set(cEng, s);
    }
    if (s.name) {
      direct.set(s.name, s);
      direct.set(s.name.toLowerCase(), s);
      const cName = compactSaintKey(s.name);
      if (cName && !compact.has(cName)) compact.set(cName, s);
    }
  }
  _saintsMaps = { direct, compact };
  return _saintsMaps;
}

function resolveEdgeSaint(raw: string | null | undefined) {
  if (!raw) return undefined;
  const decoded = safeDecodeURIComponent(raw).trim();
  if (!decoded) return undefined;
  const { direct: directMap, compact: compactMap } = getSaintsMaps();
  const lower = decoded.toLowerCase();
  const direct = directMap.get(decoded) || directMap.get(lower);
  if (direct) return direct;
  const stripped = stripSaintHonorifics(decoded);
  if (stripped) {
    const hit = directMap.get(stripped);
    if (hit) return hit;
  }
  const compact = compactSaintKey(decoded);
  if (compact) {
    const compactHit = compactMap.get(compact);
    if (compactHit) return compactHit;
  }
  return undefined;
}

const brajGlossaryList: GlossaryMetaEntry[] =
  Array.isArray(brajGlossaryData) ? brajGlossaryData : (brajGlossaryData as any)?.default || [];
let _glossaryMap: Map<string, GlossaryMetaEntry> | null = null;
function getGlossaryMap(): Map<string, GlossaryMetaEntry> {
  if (_glossaryMap) return _glossaryMap;
  _glossaryMap = new Map(brajGlossaryList.map((g) => [g.id, g]));
  return _glossaryMap;
}

let _prerenderedGranthaIds: Set<string> | null = null;
function getPrerenderedGranthaIds(): Set<string> {
  if (!_prerenderedGranthaIds) {
    _prerenderedGranthaIds = new Set(granthasList.map((g: any) => g.id).filter(Boolean));
  }
  return _prerenderedGranthaIds;
}

let _prerenderedSaintSlugs: Set<string> | null = null;
function hasPrerenderedSaintSlug(slug: string): boolean {
  if (!_prerenderedSaintSlugs) {
    _prerenderedSaintSlugs = new Set(saintsList.map((s: any) => s.slug || s.id).filter(Boolean));
  }
  return _prerenderedSaintSlugs.has(slug);
}

const CELEBRATED_PAD_SLUGS: string[] = Array.isArray(celebratedPadasData)
  ? celebratedPadasData
  : (celebratedPadasData as any)?.default || [];
let _prerenderedPadSlugs: Set<string> | null = null;
function hasPrerenderedPadSlug(slug: string): boolean {
  if (!_prerenderedPadSlugs) {
    _prerenderedPadSlugs = new Set([
      'radheju-merau-janam-sudharau',
      'shri-radha-kripa-kataksha-stotram',
      'bainu-maai-baajai-bansivat-shri-hita-harivansh-mahaprabhu-shri-hit-chaurasi-64',
      'main-to-govardhan-ko-jaun-meri-veer-shri-chandrasakhi-ji',
      'radhika-ravan-ki-murlika-shravan-suni-shri-chaturbhujdas-ji',
      ...CELEBRATED_PAD_SLUGS,
    ]);
  }
  return _prerenderedPadSlugs.has(slug);
}

const TOPICAL_GUIDES_META = (
  (topicalGuidesMetaData as any)?.default || topicalGuidesMetaData || {}
) as Record<string, { title: string; description: string; faqs?: { q: string; a: string }[] }>;

const SECTION_REDIRECTS = (
  (sectionRedirectsData as any)?.default || sectionRedirectsData || {}
) as {
  rituals?: Record<string, string>;
  stories?: Record<string, string>;
  biographies?: Record<string, string>;
  saints?: Record<string, string>;
};

function safeDecodeURIComponent(value: string): string {
  if (!value) return '';
  let current = value;
  for (let i = 0; i < 3; i++) {
    if (!/%[0-9A-Fa-f]{2}/.test(current)) break;
    try {
      const next = decodeURIComponent(current);
      if (next === current) break;
      current = next;
    } catch {
      break;
    }
  }
  return current;
}

const REMOVED_STORY_SLUGS = new Set([
  'bhaktmaal-granth-kya-hai',
  'bhaktmaal-granth-ki-rachna-kaise-hui',
  'bhaktmaal-ka-mahatmya',
  'dwadash-mahabhagwata',
  'dwadash-mahabhagwat-yamraj',
  'dwadash-mahabhagwata-devarishi-narad',
  'shri-ramanujacharya',
]);

function notFoundResponse(message = 'Not Found'): Response {
  return new Response(
    `<!doctype html><html lang="hi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><meta name="robots" content="noindex, nofollow"><title>404 • पृष्ठ उपलब्ध नहीं | वृन्दोपनिषद् 2.0</title></head><body style="margin:0;min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:2rem 1.25rem;background:#FAF8F5;color:#1c1917;font-family:-apple-system,BlinkMacSystemFont,'Noto Serif Devanagari',sans-serif;text-align:center;"><main style="max-width:460px;width:100%;background:#FFFFFF;border:1px solid rgba(28,20,13,0.08);border-radius:24px;padding:2rem 1.5rem;box-shadow:0 8px 28px rgba(24,24,27,0.06);"><div style="display:inline-block;padding:0.25rem 0.75rem;border-radius:9999px;background:#FEF08A;color:#78350F;font-size:12px;font-weight:700;margin-bottom:0.75rem;">वृन्दोपनिषद् 2.0</div><h1 style="font-size:1.35rem;line-height:1.4;margin:0 0 0.75rem 0;">404 — ${message}</h1><p style="font-size:0.95rem;color:#57534e;margin:0 0 1.25rem 0;">यह पावन पृष्ठ स्थानांतरित हो चुका है अथवा उपलब्ध नहीं है।</p><a href="https://bhav.vrindopnishad.in/" style="display:inline-block;padding:0.65rem 1.25rem;border-radius:9999px;background:#1C140D;color:#FEF08A;text-decoration:none;font-size:0.95rem;font-weight:600;">वृन्दोपनिषद् मुख्य पृष्ठ पर लौटें</a></main></body></html>`,
    {
      status: 404,
      headers: {
        'Content-Type': 'text/html; charset=UTF-8',
        'X-Robots-Tag': 'noindex, nofollow',
        'Cache-Control': 'public, max-age=300',
      },
    }
  );
}

// BackchainItem type lives in ./edgeBackchains

const SAINT_KNOWLEDGE_GRAPH: Record<string, string[]> = {
  'swami-haridas': [
    'https://www.wikidata.org/wiki/Q11158580',
    'https://en.wikipedia.org/wiki/Swami_Haridas',
    'https://hi.wikipedia.org/wiki/%E0%A4%B8%E0%A5%8D%E0%A4%B5%E0%A4%BE%E0%A4%AE%E0%A5%80_%E0%A4%B9%E0%A4%B0%E0%A4%BF%E0%A4%A6%E0%A4%BE%E0%A4%B8',
  ],
  'shri-hita-harivansh-mahaprabhu': [
    'https://www.wikidata.org/wiki/Q5871638',
    'https://en.wikipedia.org/wiki/Hith_Harivansh_Mahaprabhu',
    'https://hi.wikipedia.org/wiki/%E0%A4%B9%E0%A4%BF%E0%A4%A4_%E0%A4%B9%E0%A4%B0%E0%A4%BF%E0%A4%B5%E0%A4%82%E0%A4%B6_%E0%A4%AE%E0%A4%B9%E0%A4%BE%E0%A4%AA%E0%A5%8D%E0%A4%B0%E0%A4%AD%E0%A5%81',
  ],
  'surdas': [
    'https://www.wikidata.org/wiki/Q12457813',
    'https://en.wikipedia.org/wiki/Surdas',
    'https://hi.wikipedia.org/wiki/%E0%A4%B8%E0%A5%82%E0%A4%B0%E0%A4%A6%E0%A4%BE%E0%A4%B8',
  ],
  'raskhan': [
    'https://www.wikidata.org/wiki/Q3635334',
    'https://en.wikipedia.org/wiki/Raskhan',
    'https://hi.wikipedia.org/wiki/%E0%A4%B0%E0%A4%B8%E0%A4%96%E0%A4%BE%E0%A4%A8',
  ],
  'meera-bai': [
    'https://www.wikidata.org/wiki/Q300185',
    'https://en.wikipedia.org/wiki/Mirabai',
    'https://hi.wikipedia.org/wiki/%E0%A4%AE%E0%A5%80%E0%A4%B0%E0%A4%BE%E0%A4%AC%E0%A4%BE%E0%A4%88',
  ],
  'chaitanya-mahaprabhu': [
    'https://www.wikidata.org/wiki/Q192207',
    'https://en.wikipedia.org/wiki/Chaitanya_Mahaprabhu',
    'https://hi.wikipedia.org/wiki/%E0%A4%9A%E0%A5%88%E0%A4%A4%E0%A4%A8%E0%A5%8D%E0%A4%AF_%E0%A4%AE%E0%A4%B9%E0%A4%BE%E0%A4%AA%E0%A5%8D%E0%A4%B0%E0%A4%AD%E0%A5%81',
  ],
  'tulsidas': [
    'https://www.wikidata.org/wiki/Q312610',
    'https://en.wikipedia.org/wiki/Tulsidas',
    'https://hi.wikipedia.org/wiki/%E0%A4%A4%E0%A5%81%E0%A4%B2%E0%A4%B8%E0%A5%80%E0%A4%A6%E0%A4%BE%E0%A4%B8',
  ],
  'nimbarkacharya': [
    'https://www.wikidata.org/wiki/Q3349767',
    'https://en.wikipedia.org/wiki/Nimbarka',
  ],
  'vallabhacharya': [
    'https://www.wikidata.org/wiki/Q2722108',
    'https://en.wikipedia.org/wiki/Vallabha',
  ],
  'nagaridas': [
    'https://www.wikidata.org/wiki/Q7428581',
    'https://en.wikipedia.org/wiki/Sawant_Singh',
  ],
  'maharishi-valmiki': [
    'https://www.wikidata.org/wiki/Q462000',
    'https://en.wikipedia.org/wiki/Valmiki',
  ],
  'maharishi-vedavyasa': [
    'https://www.wikidata.org/wiki/Q167384',
    'https://en.wikipedia.org/wiki/Vyasa',
  ],
  'prabodhananda-sarasvati': [
    'https://www.wikidata.org/wiki/Q4379309',
  ],
};

function getSaintSameAs(authorName: string): string[] | undefined {
  if (!authorName) return undefined;
  const lower = authorName.toLowerCase();
  if (/हरिदास|haridas/i.test(lower)) return SAINT_KNOWLEDGE_GRAPH['swami-haridas'];
  if (/हरिवंश|harivansh/i.test(lower)) return SAINT_KNOWLEDGE_GRAPH['shri-hita-harivansh-mahaprabhu'];
  if (/सूरदास|surdas/i.test(lower)) return SAINT_KNOWLEDGE_GRAPH['surdas'];
  if (/रसखान|raskhan/i.test(lower)) return SAINT_KNOWLEDGE_GRAPH['raskhan'];
  if (/मीरा|meera|mira/i.test(lower)) return SAINT_KNOWLEDGE_GRAPH['meera-bai'];
  if (/चैतन्य|chaitanya/i.test(lower)) return SAINT_KNOWLEDGE_GRAPH['chaitanya-mahaprabhu'];
  if (/तुलसी|tulsidas/i.test(lower)) return SAINT_KNOWLEDGE_GRAPH['tulsidas'];
  if (/निम्बार्क|nimbarka/i.test(lower)) return SAINT_KNOWLEDGE_GRAPH['nimbarkacharya'];
  if (/वल्लभ|vallabha/i.test(lower)) return SAINT_KNOWLEDGE_GRAPH['vallabhacharya'];
  if (/नागरी|nagaridas|सावंत/i.test(lower)) return SAINT_KNOWLEDGE_GRAPH['nagaridas'];
  if (/वाल्मीकि|valmiki/i.test(lower)) return SAINT_KNOWLEDGE_GRAPH['maharishi-valmiki'];
  if (/वेदव्यास|vedavyasa/i.test(lower)) return SAINT_KNOWLEDGE_GRAPH['maharishi-vedavyasa'];
  if (/प्रबोधानन्द|prabodhananda/i.test(lower)) return SAINT_KNOWLEDGE_GRAPH['prabodhananda-sarasvati'];
  return undefined;
}

const KAND_SLUG_MAP: Record<string, string> = {
  'बालकाण्ड': 'bal-kand',
  'अयोध्याकाण्ड': 'ayodhya-kand',
  'अरण्यकाण्ड': 'aranya-kand',
  'किष्किन्धाकाण्ड': 'kishkindha-kand',
  'सुन्दरकाण्ड': 'sundar-kand',
  'युद्धकाण्ड': 'yuddha-kand',
  'उत्तरकाण्ड': 'uttar-kand',
  'लंकाकाण्ड': 'lanka-kand',
};

function normalizeEpicChapterSlug(granthaId: string, chapterId: string): string {
  if (!chapterId) return chapterId;
  let ch = decodeURIComponent(chapterId).trim();

  if (granthaId === 'valmiki-ramayana') {
    for (const [kand, slug] of Object.entries(KAND_SLUG_MAP)) {
      if (ch.startsWith(kand)) {
        ch = ch.replace(kand, slug);
        break;
      }
    }
    return ch.toLowerCase().replace(/_/g, '-');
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
    return ch.toLowerCase();
  }

  return ch;
}

async function getChapterSnippetAsync(
  granthaId: string,
  chapterId: string,
  requestUrl: string,
  env: EdgeEnv
) {
  const norm = normalizeEpicChapterSlug(granthaId, chapterId);
  return loadEpicChapterSnippet(granthaId, norm, chapterId, requestUrl, env);
}

function mapPadToEpicChapter(padId: string): { grantha: string; chapter: string; verseId: string } | null {
  if (!padId) return null;
  const clean = decodeURIComponent(padId).trim();

  // 1. Ramcharitmanas (e.g. ramcharitmanas-kand-5-doha-14)
  const rcMatch = clean.match(/^ramcharitmanas(?:-kand)?[-_](\d+|[a-zA-Z]+)(?:[-_](?:doha|chaupai)[-_](\d+.*))?$/i);
  if (rcMatch || clean.startsWith('ramcharitmanas')) {
    const kands = ['', 'bal-kand', 'ayodhya-kand', 'aranya-kand', 'kishkindha-kand', 'sundar-kand', 'lanka-kand', 'uttar-kand'];
    const kNum = rcMatch ? parseInt(rcMatch[1], 10) : 0;
    let kandSlug = '';
    if (kNum >= 1 && kNum <= 7) {
      kandSlug = kands[kNum];
    } else if (/sundar|सुन्दर/i.test(clean)) {
      kandSlug = 'sundar-kand';
    } else if (/bal|बाल/i.test(clean)) {
      kandSlug = 'bal-kand';
    } else if (/ayodhya|अयोध्या/i.test(clean)) {
      kandSlug = 'ayodhya-kand';
    } else if (/aranya|अरण्य/i.test(clean)) {
      kandSlug = 'aranya-kand';
    } else if (/kishkindha|किष्किन्धा/i.test(clean)) {
      kandSlug = 'kishkindha-kand';
    } else if (/lanka|लंका/i.test(clean)) {
      kandSlug = 'lanka-kand';
    } else if (/uttar|उत्तर/i.test(clean)) {
      kandSlug = 'uttar-kand';
    }
    return {
      grantha: 'ramcharitmanas',
      chapter: kandSlug || 'sundar-kand',
      verseId: clean,
    };
  }

  // 2. Valmiki Ramayana (e.g. valmiki-ramayana-5-sarga-4-shlok-12)
  const vrMatch = clean.match(/^valmiki-ramayana(?:-kand)?[-_](\d+)[-_]sarga[-_](\d+)/i);
  if (vrMatch || clean.startsWith('valmiki-ramayana')) {
    const kands = ['', 'bal-kand', 'ayodhya-kand', 'aranya-kand', 'kishkindha-kand', 'sundar-kand', 'yuddha-kand', 'uttar-kand'];
    const kNum = vrMatch ? parseInt(vrMatch[1], 10) : (/sundar|सुन्दर/i.test(clean) ? 5 : 1);
    const sNum = vrMatch ? parseInt(vrMatch[2], 10) : 1;
    const kandSlug = kands[kNum] || 'bal-kand';
    return {
      grantha: 'valmiki-ramayana',
      chapter: `${kandSlug}-sarga-${sNum}`,
      verseId: clean,
    };
  }

  // 3. Shrimad Bhagavatam (e.g. shrimad-bhagwat-skandh-1-adhyay-1-shlok-1 or ...-shrimad-bhagwatam-111424)
  const sbCompactMatch = clean.match(/shrimad-bhag(?:a)?watam[-_](\d{1,2})(\d{2})(\d{2})$/i);
  if (sbCompactMatch) {
    return {
      grantha: 'shrimad-bhagavatam',
      chapter: `skandh-${parseInt(sbCompactMatch[1], 10)}-adhyay-${parseInt(sbCompactMatch[2], 10)}`,
      verseId: String(parseInt(sbCompactMatch[3], 10)),
    };
  }
  const sbMatch = clean.match(/^shrimad-bhagwat[-_]skandh[-_](\d+)[-_]adhyay[-_](\d+)/i) ||
    clean.match(/^shrimad-bhagavatam[-_]skandh[-_](\d+)[-_]adhyay[-_](\d+)/i);
  if (sbMatch) {
    return {
      grantha: 'shrimad-bhagavatam',
      chapter: `skandh-${sbMatch[1]}-adhyay-${sbMatch[2]}`,
      verseId: clean,
    };
  }

  // 4. Bhagavad Gita (e.g. shrimad-bhagavad-gita-adhyay-1-shlok-1)
  const bgMatch = clean.match(/^(?:shrimad-)?bhagavad-gita[-_]adhyay[-_](\d+)/i) ||
    clean.match(/^gita[-_]adhyay[-_](\d+)/i);
  if (bgMatch) {
    return {
      grantha: 'bhagavad-gita',
      chapter: `adhyay-${bgMatch[1]}`,
      verseId: clean,
    };
  }

  // 5. Durga Saptashati (e.g. durga-saptashati-adhyay-1-shlok-1)
  const dsMatch = clean.match(/^durga-saptashati[-_]adhyay[-_](\d+)/i);
  if (dsMatch) {
    return {
      grantha: 'durga-saptashati',
      chapter: `adhyay-${dsMatch[1]}`,
      verseId: clean,
    };
  }

  return null;
}

const KNOWN_PADAS_META: Record<string, { title: string; author: string; desc: string; sampleVerse?: string }> = {
  'radheju-merau-janam-sudharau': {
    title: 'राधेजू मेरौ जनम सुधारौ',
    author: 'श्री हित हरिवंश महाप्रभु',
    desc: 'राधेजू मेरौ जनम सुधारौ। नित्य निकुंज रस व किशोरी जी की अनन्य कृपा का पावन पद। वृन्दोपनिषद् 2.0',
    sampleVerse: 'राधेजू मेरौ जनम सुधारौ।\nकरहु कृपा करुणामयी राधे, अपनौ जानि उर धारौ॥',
  },
  'shri-radha-kripa-kataksha-stotram': {
    title: 'श्री राधा कृपा कटाक्ष स्तोत्रम्',
    author: 'उर्ध्वान्नाय तंत्र',
    desc: 'मुनीन्द्रवृन्दवन्दिते त्रिलोकशोकहारिणी। श्री राधा रानी के पावन कृपा कटाक्ष का दिव्य स्तोत्र। वृन्दोपनिषद् 2.0',
    sampleVerse: 'मुनीन्द्रवृन्दवन्दिते त्रिलोकशोकहारिणी, प्रसन्नास्यपङ्कजे निकुञ्जभूविलासिनी।\nव्रजेन्द्रभानुगोपिके नमामि राधिके सदा, कदा करिष्यसीह मां कृपाकटाक्षभाजनम्॥',
  },
  'bainu-maai-baajai-bansivat-shri-hita-harivansh-mahaprabhu-shri-hit-chaurasi-64': {
    title: 'बैनु मैं बाजै बंसीवट',
    author: 'श्री हित हरिवंश महाप्रभु',
    desc: 'श्री हित चौरासी पद ६४: बैनु मैं बाजै बंसीवट। नित्य विलास व ब्रज रस का अमर पद। वृन्दोपनिषद् 2.0',
    sampleVerse: 'बैनु मैं बाजै बंसीवट।\nसुनत सखी आनंदित भईं, तजि गृह सुख कुल वट॥',
  },
  'bainu-mai-baje-bansivat-shri-hita-harivansh-mahaprabhu-shri-hit-chaurasi-64': {
    title: 'बैनु मैं बाजै बंसीवट',
    author: 'श्री हित हरिवंश महाप्रभु',
    desc: 'श्री हित चौरासी पद ६४: बैनु मैं बाजै बंसीवट। नित्य विलास व ब्रज रस का अमर पद। वृन्दोपनिषद् 2.0',
    sampleVerse: 'बैनु मैं बाजै बंसीवट।\nसुनत सखी आनंदित भईं, तजि गृह सुख कुल वट॥',
  },
};

function formatSlug(slug: string): string {
  return slug
    .split('-')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

class ElementAttributeModifier {
  private value: string;
  private attributeName: string;

  constructor(attributeName: string, value: string) {
    this.attributeName = attributeName;
    this.value = value;
  }

  element(el: CFElement) {
    el.setAttribute(this.attributeName, this.value);
  }
}

class ElementTextModifier {
  private content: string;

  constructor(content: string) {
    this.content = content;
  }

  element(el: CFElement) {
    el.setInnerContent(this.content);
  }
}

class ElementHtmlModifier {
  private content: string;

  constructor(content: string) {
    this.content = content;
  }

  element(el: CFElement) {
    el.setInnerContent(this.content, { html: true });
  }
}

export const onRequest: PagesFunction<Env> = async (context) => {
  const { request } = context;
  const reqUrl = new URL(request.url);
  const hostLower = reqUrl.hostname.toLowerCase();
  const isStagingHost = hostLower.endsWith('.pages.dev') || hostLower.includes('vercel.app');
  const isCacheableMethod = request.method === 'GET' || request.method === 'HEAD';
  const pathnameLower = reqUrl.pathname.toLowerCase();

  // Short-circuit vulnerability scanner probes at <0.05 ms CPU with zero asset/R2 lookups
  if (
    pathnameLower.endsWith('.php') ||
    pathnameLower.endsWith('.asp') ||
    pathnameLower.endsWith('.aspx') ||
    pathnameLower.endsWith('.cgi') ||
    pathnameLower.startsWith('/wp-') ||
    pathnameLower === '/.env' ||
    pathnameLower.startsWith('/.git')
  ) {
    return notFoundResponse('Not Found');
  }

  const wantsMarkdown = shouldServeMarkdown(request);
  const bypassEdgeCache = reqUrl.searchParams.get('nocache') === '1';
  let edgeCache: Cache | null = null;
  let cacheKey: Request | null = null;
  if (
    isCacheableMethod &&
    !isStagingHost &&
    !bypassEdgeCache &&
    (!pathnameLower.startsWith('/api/') || pathnameLower === '/api/pad') &&
    pathnameLower !== '/mcp' &&
    typeof caches !== 'undefined' &&
    (caches as any).default
  ) {
    try {
      edgeCache = (caches as any).default as Cache;
      const cacheUrl = new URL(reqUrl.toString());
      const allowedParams = new Set([
        'pad', 'grantha', 'author', 'chapter', 'verse', 'tab', 'q', 'slug', 'url', 'v', 'theme', 'key', 'page',
      ]);
      for (const key of Array.from(cacheUrl.searchParams.keys())) {
        if (!allowedParams.has(key)) {
          cacheUrl.searchParams.delete(key);
        }
      }
      if (wantsMarkdown) cacheUrl.searchParams.set('_fmt', 'md');
      // Partition homepage cache key by IST date so daily Panchang refreshes automatically at midnight IST
      if (pathnameLower === '/') {
        const istDate = new Date(Date.now() + 19800000).toISOString().slice(0, 10);
        cacheUrl.searchParams.set('_d', istDate);
      }
      cacheUrl.searchParams.set('_ecv', EDGE_CACHE_VERSION);
      cacheKey = new Request(cacheUrl.toString(), { method: 'GET' });
      const cachedHit: Response | undefined = await edgeCache.match(cacheKey);
      if (cachedHit) {
        const hitHeaders = new Headers(cachedHit.headers);
        hitHeaders.set('X-Vrind-Edge-Cache', 'HIT');
        return new Response(request.method === 'HEAD' ? null : cachedHit.body, {
          status: cachedHit.status,
          statusText: cachedHit.statusText,
          headers: hitHeaders,
        });
      }
    } catch { }
  }

  const response = await handleEdgeRequest(context);

  if (
    edgeCache &&
    cacheKey &&
    request.method === 'GET' &&
    (response.status === 200 || response.status === 301 || response.status === 404) &&
    !response.headers.get('Cache-Control')?.includes('no-store')
  ) {
    try {
      const outHeaders = new Headers(response.headers);
      if (response.status === 301 && !outHeaders.get('Cache-Control')) {
        outHeaders.set('Cache-Control', 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800');
      } else if (response.status === 404 && !outHeaders.get('Cache-Control')) {
        outHeaders.set('Cache-Control', 'public, max-age=300, s-maxage=3600');
      }
      outHeaders.set('X-Vrind-Edge-Cache', 'MISS');
      const finalResponse = new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: outHeaders,
      });
      if (typeof context.waitUntil === 'function') {
        context.waitUntil(edgeCache.put(cacheKey, finalResponse.clone()));
      } else {
        await edgeCache.put(cacheKey, finalResponse.clone());
      }
      return finalResponse;
    } catch { }
  }

  return response;
};

const ALLOWED_GROQ_MODELS = new Set([
  'qwen/qwen3.8-27b',
  'openai/gpt-oss-20b',
  'openai/gpt-oss-120b',
  'allam-2-7b',
]);

async function handleBotChatApi(request: Request, env: Env): Promise<Response> {
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex, nofollow',
  };

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (request.method !== 'POST') {
    return Response.json({ error: 'Method not allowed' }, { status: 405, headers: corsHeaders });
  }

  const groqKey = (env.GROQ_API_KEY || '').trim();
  if (!groqKey) {
    return Response.json({ error: 'missing_key' }, { status: 503, headers: corsHeaders });
  }

  let payload: {
    model?: string;
    messages?: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
    temperature?: number;
    max_tokens?: number;
    stream?: boolean;
  };
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400, headers: corsHeaders });
  }

  const rawMessages = Array.isArray(payload?.messages) ? payload.messages : [];
  if (rawMessages.length === 0) {
    return Response.json({ error: 'Messages required' }, { status: 400, headers: corsHeaders });
  }

  const sanitizedMessages = rawMessages
    .slice(-14)
    .filter((m) => m && typeof m.content === 'string' && m.content.trim().length > 0)
    .map((m) => ({
      role: m.role === 'system' || m.role === 'assistant' ? m.role : 'user',
      content: m.content.slice(0, 6000),
    }));

  const requestedModel = typeof payload.model === 'string' ? payload.model.trim() : '';
  const model = ALLOWED_GROQ_MODELS.has(requestedModel) ? requestedModel : 'qwen/qwen3.8-27b';
  const maxTokens = Math.min(Math.max(Number(payload.max_tokens) || 650, 64), 1200);
  const temperature = Math.min(Math.max(Number(payload.temperature) ?? 0.45, 0), 1.2);
  const stream = Boolean(payload.stream);

  const upstream = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${groqKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      messages: sanitizedMessages,
      temperature,
      max_tokens: maxTokens,
      stream,
    }),
  });

  if (!upstream.ok) {
    const errText = await upstream.text().catch(() => '');
    return new Response(errText || JSON.stringify({ error: `Groq upstream HTTP ${upstream.status}` }), {
      status: upstream.status,
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/json',
      },
    });
  }

  if (stream && upstream.body) {
    return new Response(upstream.body, {
      status: 200,
      headers: {
        ...corsHeaders,
        'Content-Type': 'text/event-stream; charset=utf-8',
      },
    });
  }

  const jsonBody = await upstream.text();
  return new Response(jsonBody, {
    status: 200,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}

const handleEdgeRequest: PagesFunction<Env> = async (context) => {
  const { request, next } = context;
  const url = new URL(request.url);

  const host = url.hostname;
  const isLocalHost = host === 'localhost' || host === '127.0.0.1';
  const isStaging = host.endsWith('.pages.dev') || host.includes('vercel.app') || (isLocalHost && !request.headers.get('x-forwarded-host'));
  const isBhavHost = host === 'bhav.vrindopnishad.in' || host.startsWith('bhav.');
  const isPathDomain = host === 'path.vrindopnishad.in' || host.startsWith('path.');
  const canonicalBaseDomain = isBhavHost ? 'https://bhav.vrindopnishad.in' : 'https://path.vrindopnishad.in';
  const bhavCanonicalDomain = 'https://bhav.vrindopnishad.in';
  const pathname = url.pathname.replace(/\/+$/, '') || '/';

  // Edge API routes (bypass 301 apex redirects & static caching)
  if (pathname === '/api/bot-chat') {
    return handleBotChatApi(request, context.env);
  }
  if (pathname === '/api/tts') {
    return handleTtsApi(request, context.env, context);
  }
  if (pathname === '/api/r2-cache') {
    return handleR2ArtifactCacheApi(request, context.env, context);
  }
  if (pathname === '/api/r2-stats') {
    return handleR2QuotaStatsApi(request, context.env.VRIND_R2 || context.env.vrindopnishad_media);
  }
  if (pathname === '/api/search') {
    return handleHybridSearchApi(request, context.env, context, EDGE_CACHE_VERSION);
  }
  if (pathname.startsWith('/api/music') || pathname.startsWith('/api/admin/music')) {
    return handleMusicApi(request, context.env, context);
  }

  const buildLazyAgentCtx = () => ({
    pathname,
    origin: canonicalBaseDomain,
    isPathDomain,
    requestUrl: request.url,
    env: context.env,
    epicsMeta: EPICS_META,
    granthasList,
    saintsList,
    resolvePadBySlug: (rawSlug: string) => resolveAnyPadBySlug(rawSlug, request.url, context.env),
    resolveChapterByKey: async (granthaId: string, chapterId: string) => {
      const direct = await getChapterSnippetAsync(granthaId, chapterId, request.url, context.env);
      if (direct) return direct;
      const list = await loadEpicChapterList(granthaId, undefined, request.url, context.env);
      const hit = list.find((c) => c.id === chapterId || c.id.endsWith(`-${chapterId}`));
      return hit ? await getChapterSnippetAsync(granthaId, hit.id, request.url, context.env) : null;
    },
  });

  if (
    pathname === '/mcp' ||
    pathname.startsWith('/.well-known/') ||
    pathname === '/openapi.json' ||
    pathname === '/api/openapi.json'
  ) {
    const agentResponse = await handleAgentMcpRequest(request, buildLazyAgentCtx());
    if (agentResponse) {
      return agentResponse;
    }
  }

  if (
    pathname === '/embed.js' ||
    pathname === '/embed/daily' ||
    pathname.startsWith('/embed/pad/') ||
    pathname === '/poster/daily' ||
    pathname === '/poster/daily.svg' ||
    pathname.startsWith('/poster/pad/') ||
    pathname === '/api/verse-poster'
  ) {
    let miniPadaSnippets: Record<string, PadaSnippetTuple> = {};
    if (pathname !== '/embed.js') {
      const rawTarget =
        pathname === '/embed/daily' || pathname === '/poster/daily' || pathname === '/poster/daily.svg'
          ? 'daily'
          : pathname === '/api/verse-poster'
            ? url.searchParams.get('slug') || 'daily'
            : pathname.startsWith('/embed/pad/')
              ? pathname.slice('/embed/pad/'.length)
              : pathname.slice('/poster/pad/'.length);
      const dayPool = CELEBRATED_PAD_SLUGS.length > 0 ? CELEBRATED_PAD_SLUGS : ['radheju-merau-janam-sudharau'];
      const cleanedTarget = decodeURIComponent(rawTarget).replace(/\.svg$/i, '').replace(/^\/+|\/+$/g, '');
      const effectiveTarget =
        !cleanedTarget || cleanedTarget === 'daily'
          ? dayPool[Math.floor(Date.now() / 86400000) % dayPool.length] || 'radheju-merau-janam-sudharau'
          : cleanedTarget;
      const hit = await resolvePadDirectOrAlias(effectiveTarget, request.url, context.env);
      if (hit) {
        miniPadaSnippets[effectiveTarget] = hit.tuple;
        miniPadaSnippets[hit.slug] = hit.tuple;
      }
    }
    const posterEmbedRes = handlePosterAndEmbedRequest(request, {
      padaSnippets: miniPadaSnippets,
      padaAliases: {},
      celebratedSlugs: CELEBRATED_PAD_SLUGS,
      granthasMap: getGranthasMap(),
      resolveDarshanPlate: (opts) => resolveDarshanChoicesForContent(opts).recommended,
      formatSlug,
      baseDomain: bhavCanonicalDomain,
    });
    if (posterEmbedRes) {
      return posterEmbedRes;
    }
  }
  if (pathname === '/admin/music' || pathname.startsWith('/admin/music/')) {
    const assetRes = await context.next();
    const headers = new Headers(assetRes.headers);
    headers.set('X-Robots-Tag', 'noindex, nofollow');
    headers.set('Cache-Control', 'no-store');
    return new Response(assetRes.body, { status: assetRes.status, headers });
  }
  if (pathname === '/api/pad') {
    const rawSlug = safeDecodeURIComponent(url.searchParams.get('slug') || '').trim();
    if (!rawSlug) {
      return new Response(JSON.stringify({ error: 'Missing slug parameter' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
      });
    }
    const resolvedPad = await resolveAnyPadBySlug(rawSlug, request.url, context.env);
    if (!resolvedPad) {
      return new Response(JSON.stringify({ found: false }), {
        status: 404,
        headers: { 'Content-Type': 'application/json; charset=UTF-8', 'Cache-Control': 'public, max-age=300' },
      });
    }
    const { slug: finalSlug, tuple: snippet, meta } = resolvedPad;
    const lines = (snippet[3] || '').split(/\n+/).map((l) => l.trim()).filter(Boolean);
    const padPayload = {
      id: finalSlug,
      slug: finalSlug,
      titleDevanagari: snippet[0] || '',
      author: snippet[1] || 'श्री रसिक परंपरा',
      collectionId: snippet[2] || 'rasik-vani-sangrah',
      rag: snippet[6] || '',
      verses: lines.length > 0 ? [{ stanzaNumber: 1, linesDevanagari: lines }] : [],
    };
    const prevId = meta?.pe || snippet[4] || '';
    const nextId = meta?.ne || snippet[5] || '';
    let prevTitle = meta?.pt || '';
    let nextTitle = meta?.nt || '';
    let prevCollection = '';
    let nextCollection = '';
    let prevAuthor = '';
    let nextAuthor = '';
    if ((prevId && !prevTitle) || (nextId && !nextTitle)) {
      const [prevRes, nextRes] = await Promise.all([
        prevId ? resolvePadDirectOrAlias(prevId, request.url, context.env) : Promise.resolve(null),
        nextId ? resolvePadDirectOrAlias(nextId, request.url, context.env) : Promise.resolve(null),
      ]);
      if (prevRes) {
        prevTitle = prevRes.tuple[0];
        prevAuthor = prevRes.tuple[1];
        prevCollection = prevRes.tuple[2];
      }
      if (nextRes) {
        nextTitle = nextRes.tuple[0];
        nextAuthor = nextRes.tuple[1];
        nextCollection = nextRes.tuple[2];
      }
    }
    return new Response(
      JSON.stringify({
        found: true,
        pad: padPayload,
        prev: prevId && prevTitle ? { id: prevId, slug: prevId, titleDevanagari: prevTitle, author: prevAuthor || snippet[1] || 'रसिक संत', collectionId: prevCollection || snippet[2] || 'rasik-vani-sangrah' } : null,
        next: nextId && nextTitle ? { id: nextId, slug: nextId, titleDevanagari: nextTitle, author: nextAuthor || snippet[1] || 'रसिक संत', collectionId: nextCollection || snippet[2] || 'rasik-vani-sangrah' } : null,
      }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=UTF-8',
          'Cache-Control': 'public, max-age=3600, s-maxage=604800, stale-while-revalidate=604800',
          'CDN-Cache-Control': 'public, max-age=604800',
          'Cloudflare-CDN-Cache-Control': 'public, max-age=604800',
        },
      }
    );
  }

  // 0. Apex & WWW Canonical 301 Redirection to path.vrindopnishad.in
  if ((host === 'vrindopnishad.in' || host === 'www.vrindopnishad.in') && !isStaging) {
    const cleanUrl = new URL(`https://path.vrindopnishad.in${pathname === '/' ? '' : pathname}${url.search}`);
    return buildCachedRedirect(cleanUrl.toString(), 301);
  }

  // 2. Dynamic Robots.txt routing per domain (bhav vs path vs staging)
  if (pathname === '/robots.txt') {
    if (isStaging) {
      return new Response('# Staging & Preview Environments - Do Not Index\nUser-agent: *\nDisallow: /\n', {
        status: 200,
        headers: {
          'Content-Type': 'text/plain; charset=UTF-8',
          'Cache-Control': 'no-store, no-cache, must-revalidate',
          'X-Robots-Tag': 'noindex, nofollow',
        },
      });
    }

    const robotsBody = [
      '# https://www.robotstxt.org/robotstxt.html',
      '# Vrindopnisad 2.0 - Universal Search, Meta AI, MCP & AI Agent Retrieval Directives',
      '',
      'User-agent: *',
      'Allow: /',
      'Allow: /api/search',
      'Allow: /api/pad',
      'Allow: /mcp',
      'Allow: /openapi.json',
      'Allow: /llms.txt',
      'Allow: /llms-full.txt',
      'Allow: /.well-known/',
      'Disallow: /api/tts',
      'Disallow: /api/r2-cache',
      'Disallow: /api/r2-stats',
      'Disallow: /api/music/',
      'Disallow: /api/admin/',
      'Disallow: /api/bot-chat',
      'Disallow: /admin/',
      'Content-Signal: search=yes, ai-input=yes, ai-train=yes',
      '',
      '# Explicit permissions for Primary Search Engines',
      'User-agent: Googlebot',
      'Allow: /',
      '',
      'User-agent: Googlebot-Image',
      'Allow: /',
      '',
      'User-agent: Bingbot',
      'Allow: /',
      '',
      'User-agent: YandexBot',
      'Allow: /',
      'Crawl-delay: 15',
      '',
      'User-agent: DuckDuckBot',
      'Allow: /',
      '',
      'User-agent: Baiduspider',
      'Allow: /',
      'Crawl-delay: 5',
      '',
      'User-agent: Applebot',
      'Allow: /',
      '',
      '# Generative Engine Optimization (GEO), Meta AI, MCP & AI Retrieval Crawlers',
      'User-agent: Meta-ExternalAgent',
      'Allow: /',
      '',
      'User-agent: Meta-ExternalFetcher',
      'Allow: /',
      '',
      'User-agent: FacebookBot',
      'Allow: /',
      '',
      'User-agent: GPTBot',
      'Allow: /',
      '',
      'User-agent: ChatGPT-User',
      'Allow: /',
      '',
      'User-agent: OAI-SearchBot',
      'Allow: /',
      '',
      'User-agent: PerplexityBot',
      'Allow: /',
      '',
      'User-agent: Perplexity-User',
      'Allow: /',
      '',
      'User-agent: ClaudeBot',
      'Allow: /',
      '',
      'User-agent: Claude-Web',
      'Allow: /',
      '',
      'User-agent: Anthropic-AI',
      'Allow: /',
      '',
      'User-agent: Google-Extended',
      'Allow: /',
      '',
      'User-agent: Applebot-Extended',
      'Allow: /',
      '',
      'User-agent: DuckAssistBot',
      'Allow: /',
      '',
      'User-agent: MistralAI-User',
      'Allow: /',
      '',
      'User-agent: Amazonbot',
      'Disallow: /',
      '',
      'User-agent: cohere-ai',
      'Allow: /',
      'Crawl-delay: 3',
      '',
      'User-agent: CCBot',
      'Disallow: /',
      '',
      'User-agent: Reflectionbot',
      'Disallow: /',
      '',
      'User-agent: DataForSeoBot',
      'Disallow: /',
      '',
      'User-agent: Bytespider',
      'Disallow: /',
      '',
      'User-agent: AhrefsBot',
      'Disallow: /',
      '',
      'User-agent: SemrushBot',
      'Disallow: /',
      '',
      'User-agent: MJ12bot',
      'Disallow: /',
      '',
      'User-agent: DotBot',
      'Disallow: /',
      '',
      'User-agent: PetalBot',
      'Disallow: /',
      '',
      '# Sitemaps, LLM Feeds & Agent Discovery',
      ...(isBhavHost
        ? [
          'Sitemap: https://bhav.vrindopnishad.in/sitemap.xml',
          'Sitemap: https://bhav.vrindopnishad.in/sitemap-books.xml',
          'Sitemap: https://bhav.vrindopnishad.in/sitemap-images.xml',
          'Sitemap: https://bhav.vrindopnishad.in/feed.xml',
          'Sitemap: https://bhav.vrindopnishad.in/feed-pdfs.xml',
          'Sitemap: https://path.vrindopnishad.in/sitemap.xml',
          '',
          'Host: https://bhav.vrindopnishad.in',
        ]
        : [
          'Sitemap: https://path.vrindopnishad.in/sitemap.xml',
          'Sitemap: https://path.vrindopnishad.in/sitemap-path-images.xml',
          'Sitemap: https://path.vrindopnishad.in/feed-path.xml',
          'Sitemap: https://bhav.vrindopnishad.in/sitemap.xml',
          '',
          'Host: https://path.vrindopnishad.in',
        ]),
      '',
    ].join('\n');

    return new Response(robotsBody, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=UTF-8',
        'Cache-Control': 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
      },
    });
  }

  // Live Dynamic R2 Books & User-Generated Canonical PDF Sitemap + WebSub Atom Feed
  if (pathname === '/sitemap-books.xml' || pathname === '/feed-pdfs.xml') {
    const r2Bucket = context.env.VRIND_R2 || context.env.vrindopnishad_media;
    const isFeed = pathname === '/feed-pdfs.xml';
    const staticPdfPaths = PUSTAKALAYA_BOOKS.flatMap((b) => b.volumes.map((v) => v.pdfPath));
    const popCache =
      request.method === 'GET' && typeof caches !== 'undefined' && (caches as any).default
        ? ((caches as any).default as Cache)
        : null;
    const popKey = new Request(`https://bhav.vrindopnishad.in${pathname}`, { method: 'GET' });
    if (popCache) {
      try {
        const hit = await popCache.match(popKey);
        if (hit) return hit;
      } catch {}
    }

    const xml = isFeed
      ? await renderLivePdfAtomFeedXml(r2Bucket, staticPdfPaths)
      : await renderLiveBooksSitemapXml(r2Bucket, staticPdfPaths);

    const xmlRes = new Response(request.method === 'HEAD' ? null : xml, {
      status: 200,
      headers: {
        'Content-Type': isFeed ? 'application/atom+xml; charset=UTF-8' : 'application/xml; charset=UTF-8',
        'Cache-Control': 'public, max-age=1800, s-maxage=1800, stale-while-revalidate=3600',
        'X-Robots-Tag': 'noindex, follow',
      },
    });
    if (popCache && request.method === 'GET') {
      context.waitUntil(popCache.put(popKey, xmlRes.clone()).catch(() => {}));
    }
    return xmlRes;
  }

  // 3. Intelligent Sitemap Routing & Fix for .xml.gz encoding error
  // Map legacy .xml.gz sitemap requests to canonical uncompressed .xml sitemaps via 301
  if (pathname === '/sitemap-padas.xml.gz' || pathname === '/sitemap-path-padas.xml.gz') {
    return buildCachedRedirect(`${canonicalBaseDomain}/sitemap-padas.xml`, 301);
  }

  // 3.0 Legacy /sitemaps/* 301 Permanent Redirects
  if (pathname.startsWith('/sitemaps/')) {
    const file = pathname.slice('/sitemaps/'.length).toLowerCase();
    const baseDomain = isPathDomain ? 'https://path.vrindopnishad.in' : canonicalBaseDomain;
    if (file.includes('saint')) {
      return buildCachedRedirect(`${canonicalBaseDomain}/sitemap-saints.xml`, 301);
    }
    if (file.includes('grantha')) {
      return buildCachedRedirect(
        isPathDomain
          ? 'https://path.vrindopnishad.in/sitemap-path-granthas.xml'
          : `${canonicalBaseDomain}/sitemap-granthas.xml`,
        301
      );
    }
    if (file.includes('pada')) {
      const partMatch = file.match(/padas?-(\d+)/);
      const part = partMatch ? partMatch[1] : '1';
      return buildCachedRedirect(`${canonicalBaseDomain}/sitemap-padas-${part}.xml`, 301);
    }
    if (file.includes('image')) {
      return buildCachedRedirect(`${canonicalBaseDomain}/sitemap-images.xml`, 301);
    }
    if (file.includes('main')) {
      return buildCachedRedirect(
        isPathDomain
          ? 'https://path.vrindopnishad.in/sitemap-path-main.xml'
          : `${canonicalBaseDomain}/sitemap-main.xml`,
        301
      );
    }
    return buildCachedRedirect(`${baseDomain}/sitemap.xml`, 301);
  }

  const resolveSaintUrlSingleHop = (rawSlug: string): string => {
    const lower = rawSlug.trim().toLowerCase();
    const saintMergedTarget = SECTION_REDIRECTS.saints?.[lower] || SECTION_REDIRECTS.saints?.[rawSlug.trim()];
    if (saintMergedTarget) {
      return `${canonicalBaseDomain}/sant/${encodeURIComponent(saintMergedTarget)}`;
    }
    const alias = SAINT_ALIASES[lower];
    if (alias) {
      if (alias.kind === 'pad') return `https://bhav.vrindopnishad.in/pad/${encodeURIComponent(alias.target)}`;
      if (alias.kind === 'grantha') return `${canonicalBaseDomain}/grantha/${encodeURIComponent(alias.target)}`;
      if (alias.kind === 'guide') return `${canonicalBaseDomain}/${encodeURIComponent(alias.target)}`;
      if (alias.kind === 'bio') return `${canonicalBaseDomain}/bio/${encodeURIComponent(alias.target)}`;
      return `${canonicalBaseDomain}/sant/${encodeURIComponent(alias.target)}`;
    }
    const matchedSaint =
      resolveEdgeSaint(rawSlug) ||
      (lower.endsWith('a') ? resolveEdgeSaint(lower.slice(0, -1)) : undefined);
    if (matchedSaint?.slug) {
      return `${canonicalBaseDomain}/sant/${encodeURIComponent(matchedSaint.slug)}`;
    }
    return `${canonicalBaseDomain}/sant/${encodeURIComponent(rawSlug)}`;
  };

  const resolveGranthaUrlSingleHop = (rawSlug: string): string => {
    const lower = rawSlug.trim().toLowerCase();
    const base = lower.replace(/-\d+$/, '');
    if (EPICS_META[lower]) {
      return `${canonicalBaseDomain}/grantha/${encodeURIComponent(lower)}`;
    }
    const gAlias = GRANTHA_ALIASES[lower] || GRANTHA_ALIASES[base];
    if (gAlias) {
      return `${canonicalBaseDomain}/grantha/${encodeURIComponent(gAlias)}`;
    }
    const sAlias = SAINT_ALIASES[lower];
    if (sAlias) {
      return resolveSaintUrlSingleHop(lower);
    }
    if (getGranthasMap().has(lower) || getGranthasMap().has(base)) {
      const gTarget = getGranthasMap().has(lower) ? lower : base;
      return `${canonicalBaseDomain}/grantha/${encodeURIComponent(gTarget)}`;
    }
    return `${canonicalBaseDomain}/grantha/${encodeURIComponent(rawSlug)}`;
  };

  // Serve R2-backed sacred PDFs (/books/*.pdf) & cached artifacts (/r2/*) BEFORE legacy /books -> /grantha 301 rules
  if (pathname.startsWith('/r2/')) {
    const objectKey = pathname.slice(4);
    const isRangeReq = Boolean(request.headers.get('range'));
    const edgePopCache = (typeof caches !== 'undefined' && (caches as any).default)
      ? ((caches as any).default as Cache)
      : null;
    const edgeCacheKey = new Request(url.toString(), { method: 'GET' });
    if (edgePopCache && request.method === 'GET' && !isRangeReq) {
      const popHit = await edgePopCache.match(edgeCacheKey);
      if (popHit) return popHit;
    }
    const r2Res = await tryServeFromR2(context.env, objectKey, request);
    if (r2Res) {
      if (edgePopCache && request.method === 'GET' && !isRangeReq && r2Res.status === 200) {
        context.waitUntil(edgePopCache.put(edgeCacheKey, r2Res.clone()).catch(() => {}));
      }
      return r2Res;
    }
    return new Response('404 Not Found: R2 object not found.', {
      status: 404,
      headers: {
        'Content-Type': 'text/plain; charset=UTF-8',
        'X-Robots-Tag': 'noindex, nofollow',
        'Cache-Control': 'no-store',
      },
    });
  }
  if (pathname.startsWith('/books/') && pathname.toLowerCase().endsWith('.pdf')) {
    const r2Res = await tryServeFromR2(context.env, pathname, request);
    if (r2Res) return r2Res;
    return new Response('404 Not Found: Sacred PDF book not found in R2 storage.', {
      status: 404,
      headers: { 'Content-Type': 'text/plain; charset=UTF-8', 'Cache-Control': 'public, max-age=60' },
    });
  }

  // 3.0b Plural & Legacy Sant-Vaani Route Single-Hop 301 Redirects
  const legacySaintMatch = pathname.match(/^(?:\/(?:hi|en))?\/(?:saints|saint|sants)\/([^/?#]+)/i) ||
    pathname.match(/^\/(?:hi|en)\/sant\/([^/?#]+)/i);
  if (legacySaintMatch) {
    const slug = safeDecodeURIComponent(legacySaintMatch[1]).trim();
    return buildCachedRedirect(resolveSaintUrlSingleHop(slug), 301);
  }

  const legacyGranthaMatch = !pathname.toLowerCase().endsWith('.pdf')
    ? (pathname.match(/^(?:\/(?:hi|en))?\/(?:granthas|books?)\/([^/?#]+)/i) ||
      pathname.match(/^\/(?:hi|en)\/grantha\/([^/?#]+)/i))
    : null;
  if (legacyGranthaMatch) {
    const slug = safeDecodeURIComponent(legacyGranthaMatch[1]).trim();
    return buildCachedRedirect(resolveGranthaUrlSingleHop(slug), 301);
  }

  const legacyRagaMatch = pathname.match(/^(?:\/(?:hi|en))?\/ragas\/([^/?#]+)/i);
  if (legacyRagaMatch) {
    const slug = safeDecodeURIComponent(legacyRagaMatch[1]).trim();
    return buildCachedRedirect(`${canonicalBaseDomain}/raga/${encodeURIComponent(slug)}`, 301);
  }

  const langGlossaryMatch = pathname.match(/^\/(?:hi|en)\/glossary(\/[^/?#]+)?/i);
  if (langGlossaryMatch) {
    const sub = langGlossaryMatch[1] || '';
    return buildCachedRedirect(`${canonicalBaseDomain}/glossary${sub}`, 301);
  }

  const langFestivalsMatch = pathname.match(/^\/(?:hi|en)\/festivals?(\/[^/?#]+)?/i);
  if (langFestivalsMatch) {
    const sub = langFestivalsMatch[1] || '';
    return buildCachedRedirect(`${canonicalBaseDomain}/festivals${sub}`, 301);
  }

  const langKbMatch = pathname.match(/^\/(?:hi|en)\/(?:knowledge-base|guides)/i);
  if (langKbMatch) {
    return buildCachedRedirect(`${canonicalBaseDomain}/knowledge-base`, 301);
  }

  // 3.1 Legacy & indexed verse URL 301 redirects (/lyrics/:id, /hi/lyrics/:id, /content/:id, /verse/:id, /pada/:id, /pad/:id)
  const legacyMatch = pathname.match(/^(?:\/(?:hi|en))?\/(?:lyrics|content|verse|pada|pad)\/([^/?#]+)/i);
  if (legacyMatch) {
    const rawPad = safeDecodeURIComponent(legacyMatch[1]).trim();
    const mappedEpic = mapPadToEpicChapter(rawPad);
    if (mappedEpic) {
      const targetEpicUrl = await resolveCanonicalShlokaUrl(
        context.env,
        url.origin,
        mappedEpic.grantha,
        mappedEpic.chapter,
        mappedEpic.verseId,
        canonicalBaseDomain
      );
      return buildCachedRedirect(targetEpicUrl, 301);
    } else {
      const resolvedLegacy = await resolveAnyPadBySlug(rawPad, request.url, context.env);
      const canonicalSingleHop = resolvedLegacy?.slug || rawPad;
      const rawAuthorParam = url.searchParams.get('author');
      const hasDirtyPadQuery = Boolean(rawAuthorParam || url.searchParams.get('tab'));
      if (hasDirtyPadQuery && !isStaging) {
        if (rawAuthorParam) {
          const matchedSaint = resolveEdgeSaint(rawAuthorParam);
          if (matchedSaint?.slug) {
            return buildCachedRedirect(
              `${canonicalBaseDomain}/sant/${encodeURIComponent(matchedSaint.slug)}`,
              301
            );
          }
        }
        return buildCachedRedirect(
          `${bhavCanonicalDomain}/pad/${encodeURIComponent(canonicalSingleHop)}`,
          301
        );
      }
      const isCleanOnBhav =
        (isBhavHost || isStaging) &&
        !url.pathname.endsWith('/') &&
        canonicalSingleHop === rawPad &&
        (pathname === `/pad/${encodeURIComponent(rawPad)}` || pathname === `/pad/${rawPad}`);
      if (!isCleanOnBhav) {
        return buildCachedRedirect(
          `${bhavCanonicalDomain}/pad/${encodeURIComponent(canonicalSingleHop)}`,
          301
        );
      }
    }
  }

  // 3.2 Trailing slash normalization (run AFTER legacy rewrites so /lyrics/slug/ resolves in 1 hop)
  if (url.pathname.length > 1 && url.pathname.endsWith('/')) {
    const cleanUrl = new URL(request.url);
    cleanUrl.pathname = url.pathname.replace(/\/+$/, '');
    return buildCachedRedirect(cleanUrl.toString(), 301);
  }

  if (isPathDomain) {
    if (pathname === '/sitemap.xml') {
      return next(new Request(new URL('/sitemap-path.xml', request.url).toString(), request));
    }
    if (pathname === '/sitemap-main.xml') {
      return next(new Request(new URL('/sitemap-path-main.xml', request.url).toString(), request));
    }
    if (pathname === '/sitemap-granthas.xml') {
      return next(new Request(new URL('/sitemap-path-granthas.xml', request.url).toString(), request));
    }
    if (pathname === '/sitemap-saints.xml') {
      return next(new Request(new URL('/sitemap-path-saints.xml', request.url).toString(), request));
    }
    if (pathname === '/sitemap-ragas.xml') {
      return next(new Request(new URL('/sitemap-path-ragas.xml', request.url).toString(), request));
    }
    if (pathname === '/sitemap-themes.xml') {
      return next(new Request(new URL('/sitemap-path-themes.xml', request.url).toString(), request));
    }
    if (pathname === '/sitemap-images.xml') {
      return next(new Request(new URL('/sitemap-path-images.xml', request.url).toString(), request));
    }
    if (pathname === '/feed.xml' || pathname === '/rss.xml') {
      return next(new Request(new URL('/feed-path.xml', request.url).toString(), request));
    }
  }

  // Fast-path for non-HTML static assets (note: /r2/ & /books/*.pdf already handled above)
  const staticExtensions = [
    '.js', '.css', '.png', '.webp', '.jpg', '.jpeg', '.gif', '.svg',
    '.ico', '.xml', '.gz', '.json', '.webmanifest', '.woff', '.woff2', '.ttf', '.mp3', '.pdf',
  ];
  if (
    pathname.startsWith('/assets/') ||
    pathname.startsWith('/media/') ||
    pathname.startsWith('/audio/') ||
    pathname.startsWith('/data/') ||
    pathname.startsWith('/.well-known/') ||
    staticExtensions.some((ext) => pathname.endsWith(ext))
  ) {
    // Serve R2-offloaded media (/media/*) and audio (/audio/*) directly from Cloudflare R2 (`vrindopnishad-media`)
    // with Cloudflare POP Edge Cache (`caches.default` on GET 200) and HTTP 206 byte-range streaming
    if (
      (pathname.startsWith('/media/') || pathname.startsWith('/audio/')) &&
      (context.env.VRIND_R2 || context.env.vrindopnishad_media)
    ) {
      const isRangeReq = Boolean(request.headers.get('range'));
      const r2Cache = (caches as unknown as { default?: Cache }).default;
      const r2CacheKey = new Request(url.toString(), { method: 'GET' });
      if (r2Cache && request.method === 'GET' && !isRangeReq) {
        const hit = await r2Cache.match(r2CacheKey);
        if (hit) return hit;
      }
      const r2Direct = await tryServeFromR2(context.env, pathname, request);
      if (r2Direct) {
        if (r2Cache && request.method === 'GET' && !isRangeReq && r2Direct.status === 200) {
          context.waitUntil(r2Cache.put(r2CacheKey, r2Direct.clone()));
        }
        return r2Direct;
      }
    }

    const res = await next();

    // Try optional R2 bucket offload before returning 404 for static audio/images/data chunks
    if ((context.env.VRIND_R2 || context.env.vrindopnishad_media) && (res.status === 404 || (res.headers.get('content-type') || '').includes('text/html'))) {
      const r2Fallback = await tryServeFromR2(context.env, pathname, request);
      if (r2Fallback) return r2Fallback;
    }

    // Guard: Prevent Cloudflare Pages SPA fallback from returning index.html with 200 OK for missing XML/sitemap files
    // Guard: Prevent Cloudflare Pages SPA fallback from returning index.html with 200 OK for missing /assets/ or XML files
    if (pathname.startsWith('/assets/') && (res.headers.get('content-type') || '').includes('text/html')) {
      return new Response('404 Not Found: Static asset does not exist.', {
        status: 404,
        headers: {
          'Content-Type': 'text/plain; charset=UTF-8',
          'X-Robots-Tag': 'noindex, nofollow',
          'Cache-Control': 'public, max-age=60',
        },
      });
    }
    if (
      (pathname.endsWith('.json') || pathname.endsWith('.webmanifest') || pathname.startsWith('/.well-known/')) &&
      (res.headers.get('content-type') || '').includes('text/html')
    ) {
      return new Response(JSON.stringify({ error: 'Not Found', path: pathname }), {
        status: 404,
        headers: {
          'Content-Type': 'application/json; charset=UTF-8',
          'X-Robots-Tag': 'noindex, nofollow',
          'Cache-Control': 'public, max-age=60',
        },
      });
    }
    // Inspect response body prefix (not just content-type, since _headers forces application/xml on /*.xml)
    if (pathname.endsWith('.xml') || pathname.endsWith('.xml.gz')) {
      const contentTypeHeader = res.headers.get('content-type') || '';
      let isHtmlFallback = contentTypeHeader.includes('text/html');
      if (!isHtmlFallback && pathname.endsWith('.xml')) {
        try {
          const bodyPrefix = (await res.clone().text()).slice(0, 200).trimStart().toLowerCase();
          if (bodyPrefix.startsWith('<!doctype') || bodyPrefix.startsWith('<html')) {
            isHtmlFallback = true;
          }
        } catch { }
      }
      if (isHtmlFallback) {
        return new Response('404 Not Found: XML resource does not exist.', {
          status: 404,
          headers: {
            'Content-Type': 'text/plain; charset=UTF-8',
            'X-Robots-Tag': 'noindex, nofollow',
            'Cache-Control': 'public, max-age=300',
          },
        });
      }
    }

    const headers = new Headers(res.headers);
    if (isStaging) {
      headers.set('X-Robots-Tag', 'noindex, nofollow');
    } else if (res.status === 200) {
      // Maximize Cloudflare CDN Cache Hit Rate
      if (
        pathname.startsWith('/assets/') ||
        (pathname.startsWith('/data/') && !pathname.endsWith('manifest.json') && !pathname.endsWith('catalog.json'))
      ) {
        headers.set('Cache-Control', 'public, max-age=31536000, immutable');
        headers.set('CDN-Cache-Control', 'public, max-age=31536000');
        headers.set('Cloudflare-CDN-Cache-Control', 'public, max-age=31536000');
      } else if (pathname.endsWith('.xml') || pathname.endsWith('.txt')) {
        headers.set('Cache-Control', 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800');
        headers.set('CDN-Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
        headers.set('Cloudflare-CDN-Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
      }
    }
    return new Response(res.body, {
      status: res.status,
      statusText: res.statusText,
      headers,
    });
  }

  // Clean static route parsing: /pad/:id, /shloka/:id, /sant/:id(/page/:n), /grantha/:id(/page/:n), /grantha/:id/:ch(/:shloka)
  let pathPad: string | null = null;
  let pathGrantha: string | null = null;
  let pathChapter: string | null = null;
  let pathShloka: string | null = null;
  let pathAuthor: string | null = null;
  let granthaPageNum = 1;
  let saintPageNum = 1;
  let isPaginatedGrantha = false;
  let isPaginatedSaint = false;

  if (pathname.startsWith('/shloka/')) {
    const rawShloka = safeDecodeURIComponent(pathname.slice(8).split('/')[0] || '').trim();
    const mappedShloka = rawShloka ? mapPadToEpicChapter(rawShloka) : null;
    if (mappedShloka) {
      const targetUrl = await resolveCanonicalShlokaUrl(
        context.env,
        url.origin,
        mappedShloka.grantha,
        mappedShloka.chapter,
        mappedShloka.verseId,
        canonicalBaseDomain
      );
      return buildCachedRedirect(targetUrl, 301);
    }
    return notFoundResponse('यह श्लोक पृष्ठ उपलब्ध नहीं है (Shloka Not Found)');
  } else if (pathname.startsWith('/pad/')) {
    pathPad = safeDecodeURIComponent(pathname.slice(5)).trim();
  } else if (pathname.startsWith('/sant/') || pathname.startsWith('/author/')) {
    const sub = pathname.replace(/^\/(?:sant|author)\//, '');
    const parts = sub.split('/').map((p) => safeDecodeURIComponent(p).trim()).filter(Boolean);
    if (parts.length === 3 && parts[1] === 'page' && /^\d+$/.test(parts[2])) {
      pathAuthor = parts[0];
      saintPageNum = Math.max(1, parseInt(parts[2], 10));
      isPaginatedSaint = true;
    } else {
      pathAuthor = safeDecodeURIComponent(sub).trim();
    }
    if (!isStaging && pathAuthor) {
      const lowerAuth = pathAuthor.trim().toLowerCase();
      const mergedSaintTarget = SECTION_REDIRECTS.saints?.[lowerAuth] || SECTION_REDIRECTS.saints?.[pathAuthor.trim()];
      if (mergedSaintTarget) {
        return buildCachedRedirect(
          `${canonicalBaseDomain}/sant/${encodeURIComponent(mergedSaintTarget)}${isPaginatedSaint ? `/page/${saintPageNum}` : ''}`,
          301
        );
      }
      if (SAINT_ALIASES[lowerAuth]) {
        const targetUrl = resolveSaintUrlSingleHop(pathAuthor);
        const suffix = isPaginatedSaint && targetUrl.includes('/sant/') ? `/page/${saintPageNum}` : '';
        return buildCachedRedirect(`${targetUrl}${suffix}`, 301);
      }
      const matchedPathSaint = resolveEdgeSaint(pathAuthor) || (lowerAuth.endsWith('a') ? resolveEdgeSaint(lowerAuth.slice(0, -1)) : undefined);
      const rawSeg = sub.split('/').filter(Boolean)[0] || '';
      if (matchedPathSaint?.slug && (rawSeg !== matchedPathSaint.slug || pathname.startsWith('/author/'))) {
        return buildCachedRedirect(
          `${canonicalBaseDomain}/sant/${encodeURIComponent(matchedPathSaint.slug)}${isPaginatedSaint ? `/page/${saintPageNum}` : ''}`,
          301
        );
      }
    }
  } else if (pathname.startsWith('/grantha/')) {
    const rawParts = pathname.slice(9).split('/').filter(Boolean);
    const parts = pathname.slice(9).split('/').map((p) => safeDecodeURIComponent(p).trim()).filter(Boolean);
    if (parts.length === 3 && parts[1] === 'page' && /^\d+$/.test(parts[2])) {
      pathGrantha = parts[0];
      granthaPageNum = Math.max(1, parseInt(parts[2], 10));
      isPaginatedGrantha = true;
    } else if (parts.length >= 3) {
      pathGrantha = parts[0];
      pathChapter = parts[1];
      pathShloka = parts.slice(2).join('/');
      if (pathGrantha === 'valmiki-ramayana' || pathGrantha === 'ramcharitmanas') {
        const cleanCh = normalizeEpicChapterSlug(pathGrantha, pathChapter);
        const rawCh = rawParts[1] || '';
        if (cleanCh && (rawCh !== cleanCh || rawCh.includes('%') || /[^\x00-\x7F]/.test(rawCh))) {
          return buildCachedRedirect(
            `${canonicalBaseDomain}/grantha/${encodeURIComponent(pathGrantha)}/${encodeURIComponent(cleanCh)}/${encodeURIComponent(pathShloka)}`,
            301
          );
        }
        pathChapter = cleanCh;
      }
    } else if (parts.length === 2) {
      pathGrantha = parts[0];
      pathChapter = parts[1];
      // If chapter contains percent-encoding or non-ASCII Devanagari or non-canonical format, 301 redirect to clean Hinglish!
      if (pathGrantha === 'valmiki-ramayana' || pathGrantha === 'ramcharitmanas') {
        const cleanCh = normalizeEpicChapterSlug(pathGrantha, pathChapter);
        const rawCh = rawParts.slice(1).join('/');
        if (cleanCh && (rawCh !== cleanCh || rawCh.includes('%') || /[^\x00-\x7F]/.test(rawCh))) {
          return buildCachedRedirect(`${canonicalBaseDomain}/grantha/${encodeURIComponent(pathGrantha)}/${encodeURIComponent(cleanCh)}`, 301);
        }
      }
    } else if (parts.length === 1) {
      pathGrantha = parts[0];
      if (!isStaging && pathGrantha) {
        const lowerGr = pathGrantha.trim().toLowerCase();
        const baseGr = lowerGr.replace(/-\d+$/, '');
        if (GRANTHA_ALIASES[lowerGr] || GRANTHA_ALIASES[baseGr] || SAINT_ALIASES[lowerGr]) {
          return buildCachedRedirect(resolveGranthaUrlSingleHop(pathGrantha), 301);
        }
      }
    }
  }

  // Parse queries and determine active domain & tab
  const qTab = url.searchParams.get('tab');
  const qPad = safeDecodeURIComponent(url.searchParams.get('pad') || '').trim() || pathPad;
  const qGrantha = url.searchParams.get('grantha') || pathGrantha;
  const rawQueryAuthor = safeDecodeURIComponent(url.searchParams.get('author') || '').trim();
  const qAuthor = rawQueryAuthor || pathAuthor;
  if (!isStaging && rawQueryAuthor) {
    const matchedQuerySaint = resolveEdgeSaint(rawQueryAuthor);
    if (matchedQuerySaint?.slug) {
      return buildCachedRedirect(
        `${canonicalBaseDomain}/sant/${encodeURIComponent(matchedQuerySaint.slug)}`,
        301
      );
    }
  }
  const qChapter = url.searchParams.get('chapter') || pathChapter;
  const qShloka = safeDecodeURIComponent(url.searchParams.get('verse') || '').trim() || pathShloka;

  // 3b. Legacy Slug 301 Permanent Redirects (converts non-ASCII/encoded slugs to clean Hinglish ASCII)
  const rawPadTarget = qPad || pathPad;
  if (rawPadTarget && !isStaging) {
    const decodedPadTarget = safeDecodeURIComponent(rawPadTarget).trim().toLowerCase();
    const candidateRedirect =
      (await lookupLegacyRedirectTarget(rawPadTarget, request.url, context.env)) ||
      (await lookupLegacyRedirectTarget(decodedPadTarget, request.url, context.env));
    if (candidateRedirect && candidateRedirect !== rawPadTarget) {
      const resolvedRedirect =
        (await resolveAliasChain([candidateRedirect, rawPadTarget, decodedPadTarget], request.url, context.env)) ||
        candidateRedirect;
      const mappedRedirectEpic = mapPadToEpicChapter(resolvedRedirect);
      if (mappedRedirectEpic) {
        return buildCachedRedirect(
          `${canonicalBaseDomain}/grantha/${encodeURIComponent(mappedRedirectEpic.grantha)}/${encodeURIComponent(mappedRedirectEpic.chapter)}/${encodeURIComponent(mappedRedirectEpic.verseId)}`,
          301
        );
      }
      const isResolvableTarget = Boolean(
        (await lookupPadaTupleDirect(resolvedRedirect, request.url, context.env)) ||
        KNOWN_PADAS_META[resolvedRedirect]
      );
      if (isResolvableTarget) {
        return buildCachedRedirect(`${canonicalBaseDomain}/pad/${encodeURIComponent(resolvedRedirect)}`, 301);
      }
    }
  }

  // 4. Dual-Active Portal Routing: bhav keeps all Ras/Home/Saint/Collection data active; path serves EVERYTHING (Epics + all bhav data)
  const epicPad = qPad ? mapPadToEpicChapter(qPad) : null;

  if (!isStaging) {
    if (pathname === '/grantha/all') {
      return buildCachedRedirect(`${canonicalBaseDomain}/rasik-vani-granthas-list`, 301);
    }
    if (epicPad) {
      const targetUrl = await resolveCanonicalShlokaUrl(
        context.env,
        url.origin,
        epicPad.grantha,
        epicPad.chapter,
        epicPad.verseId,
        canonicalBaseDomain
      );
      return buildCachedRedirect(targetUrl, 301);
    }
    if (qGrantha && EPICS_META[qGrantha] && (url.searchParams.has('grantha') || url.searchParams.has('chapter') || url.searchParams.has('verse'))) {
      const cleanCh = qChapter ? normalizeEpicChapterSlug(qGrantha, qChapter) : '';
      if (cleanCh && qShloka) {
        const targetUrl = await resolveCanonicalShlokaUrl(
          context.env,
          url.origin,
          qGrantha,
          cleanCh,
          qShloka,
          canonicalBaseDomain
        );
        return buildCachedRedirect(targetUrl, 301);
      }
      const targetChapter = cleanCh ? `/${encodeURIComponent(cleanCh)}` : '';
      return buildCachedRedirect(`${canonicalBaseDomain}/grantha/${encodeURIComponent(qGrantha)}${targetChapter}`, 301);
    }
  }

  let activeTab = isPathDomain ? 'granthas' : 'smaran';
  if (qTab && ['smaran', 'padavali', 'granthas', 'feed', 'milestones'].includes(qTab)) {
    activeTab = qTab;
  } else if (qPad || qAuthor) {
    activeTab = 'padavali';
  } else if (qGrantha) {
    if (EPICS_META[qGrantha]) {
      activeTab = 'granthas';
    } else {
      activeTab = 'padavali';
    }
  } else if (pathname === '/granthas' || pathname.startsWith('/grantha/')) {
    activeTab = 'granthas';
  } else if (pathname === '/padavali' || pathname.startsWith('/pad/')) {
    activeTab = 'padavali';
  } else if (pathname === '/feed') {
    activeTab = 'feed';
  } else if (pathname === '/milestones') {
    activeTab = 'milestones';
  }

  // Markdown Content Negotiation for AI Web Fetchers sending explicit Accept: text/markdown
  if (shouldServeMarkdown(request)) {
    const mdResponse = await buildMarkdownForRoute(url, buildLazyAgentCtx());
    if (mdResponse) {
      return mdResponse;
    }
  }

  // 5. Overlap Pages HTML asset fetch concurrently with route shard lookups
  const baseAssetPromise = next();
  let consumedBaseAsset = false;
  try {
  // Build entity SEO metadata and Schema.org graph
  let title = isPathDomain
    ? 'सनातन महाग्रंथ पारायण पीठ • संपूर्ण वाल्मीकि रामायण, भागवत, रामचरितमानस, भगवद्गीता | वृन्दोपनिषद्'
    : 'वृन्दोपनिषद् • Sacred Vrindavan Braj Ras Sanctuary, Sant Padavali & Daily Seva';
  let description = isPathDomain
    ? 'सनातन महाग्रंथ पारायण पीठ (path.vrindopnishad.in) — श्रीमद् वाल्मीकि रामायण (६४८ सर्ग), श्रीमद्भागवत महापुराण (३३५ अध्याय), श्री रामचरितमानस (७ काण्ड), श्रीमद्भगवद्गीता (७०१ श्लोक) एवं श्री दुर्गा सप्तशती के ३९,२३८ प्रामाणिक श्लोकों का संपूर्ण मूल पाठ व अर्थ।'
    : 'Dedicated sanctuary for Vrindavan Braj Rasik Vani & Sant Sahitya. Explore 14,492 authentic Rasik padas across 24 collections (Hit Chaurasi, Radha Sudha Nidhi, Kelimal), 128 Saints, Sanskrit stotras & Ashtayama seva.';
  const cleanSearchParams = new URLSearchParams(url.searchParams);
  for (const key of Array.from(cleanSearchParams.keys())) {
    if (/^(?:utm_|fbclid$|gclid$|_gl$|mc_)/i.test(key)) {
      cleanSearchParams.delete(key);
    }
  }
  const cleanSearch = cleanSearchParams.toString();
  let canonicalUrl = `${canonicalBaseDomain}${pathname === '/' ? '/' : pathname}${cleanSearch ? `?${cleanSearch}` : ''}`;
  let entitySchema: Record<string, unknown> | null = null;
  const extraSchemas: Record<string, unknown>[] = [];
  let customKeywords: string | null = null;
  let customOgImage: string | null = null;
  let customOgImageAlt: string | null = null;
  let customOgImageWidth = 1200;
  let customOgImageHeight = 1200;
  let dynamicRootHtml: string | null = null;
  let hasPrerenderedStaticRoot = false;
  let prevLinkUrl: string | null = null;
  let nextLinkUrl: string | null = null;

  const padId = qPad || pathPad;

  if (padId) {
    const cleanPadId = safeDecodeURIComponent(padId).trim();
    const strippedPadId = cleanPadId.replace(/\.+$/, '');
    const [resolvedDirect, r2PdfMap] = await Promise.all([
      resolvePadDirectOrAlias(padId, request.url, context.env),
      loadCanonicalPdfMap(
        context.env.VRIND_R2 || context.env.vrindopnishad_media
      ).catch((): Record<string, CanonicalPdfEntry> => ({})),
    ]);
    const known =
      KNOWN_PADAS_META[cleanPadId] ||
      KNOWN_PADAS_META[strippedPadId] ||
      KNOWN_PADAS_META[padId] ||
      (resolvedDirect ? KNOWN_PADAS_META[resolvedDirect.slug] : undefined);

    if (!resolvedDirect && !known) {
      const recoveredSlug = await recoverMissingPadSlugAsync(cleanPadId, request.url, context.env);
      if (recoveredSlug && (await lookupPadaTupleDirect(recoveredSlug, request.url, context.env))) {
        return buildCachedRedirect(
          `${canonicalBaseDomain}/pad/${encodeURIComponent(recoveredSlug)}`,
          301
        );
      }
      return notFoundResponse('यह पावन पद उपलब्ध नहीं है (Pad Not Found)');
    }

    const canonicalPadSlug = resolvedDirect?.slug || cleanPadId;
    const snippet = resolvedDirect?.tuple || null;
    const preMeta = resolvedDirect?.meta;
    const effectiveSlug = canonicalPadSlug;

    const padTitle = known?.title || snippet?.[0] || formatSlug(cleanPadId);
    const padAuthor = known?.author || snippet?.[1] || 'रसिक संत';
    const granthaId = snippet?.[2] || '';
    const granthaMeta = granthaId ? getGranthasMap().get(granthaId) : null;
    const granthaLabel = granthaMeta?.name || 'रसिक वाणी संग्रह';
    const granthaCategory = granthaMeta?.category === 'mahagranth' ? 'सनातन महाग्रंथ' : 'पावन वाणी संग्रह';
    const openingVerse = known?.sampleVerse || snippet?.[3] || '';
    const prevSlug = snippet?.[4] || '';
    const nextSlug = snippet?.[5] || '';
    const ragName = snippet?.[6] || '';
    const romanTitle = formatSlug(canonicalPadSlug);
    const authorSaint = resolveEdgeSaint(padAuthor);
    const saintLink = authorSaint?.slug ? `/sant/${encodeURIComponent(authorSaint.slug)}` : '/rasik-saints-of-vrindavan';
    const granthaLink = granthaId ? `/grantha/${encodeURIComponent(granthaId)}` : '/rasik-vani-granthas-list';

    let prevTitle = preMeta?.pt || '';
    let nextTitle = preMeta?.nt || '';
    let resolvedRagaSlug = preMeta?.rs || (ragName ? toAsciiSlug(ragName) : '');
    let padThemes = preMeta?.th || [];
    let relatedPadas: [string, string, string][] = [];

    if (preMeta && Array.isArray(preMeta.bc)) {
      const reasonMap: Record<string, string> = {
        g: `${granthaLabel} • क्रमबद्ध शृंखला`,
        s: `${padAuthor} • वाणी शृंखला`,
        r: `राग ${ragName} • रागानुबंध`,
        t: padThemes[0]?.nameDevanagari ? `${padThemes[0].nameDevanagari} • विषय शृंखला` : 'विषय शृंखला',
      };
      relatedPadas = preMeta.bc.map(([s, t, c]) => [s, t, reasonMap[c] || reasonMap.g]);
    } else if (!known || snippet) {
      const [prevResolved, nextResolved, ragasMeta, directThemes, fallbackThemes] = await Promise.all([
        prevSlug && !prevTitle ? resolvePadDirectOrAlias(prevSlug, request.url, context.env) : Promise.resolve(null),
        nextSlug && !nextTitle ? resolvePadDirectOrAlias(nextSlug, request.url, context.env) : Promise.resolve(null),
        ragName && !preMeta?.rs ? loadRagasMeta(request.url, context.env) : Promise.resolve(null),
        padThemes.length === 0 ? loadPadThemes(canonicalPadSlug, request.url, context.env) : Promise.resolve(padThemes),
        padThemes.length === 0 && cleanPadId !== canonicalPadSlug ? loadPadThemes(cleanPadId, request.url, context.env) : Promise.resolve([]),
      ]);
      if (prevResolved?.tuple?.[0]) prevTitle = prevResolved.tuple[0];
      if (nextResolved?.tuple?.[0]) nextTitle = nextResolved.tuple[0];
      if (ragasMeta?.nameToSlug?.[ragName.trim().toLowerCase()]) {
        resolvedRagaSlug = ragasMeta.nameToSlug[ragName.trim().toLowerCase()];
      }
      padThemes = directThemes.length > 0 ? directThemes : fallbackThemes;
      const backchainLinks = await buildLazyPadBackchains({
        currentSlug: canonicalPadSlug,
        granthaId,
        granthaLabel,
        padAuthor,
        ragName,
        ragaSlug: resolvedRagaSlug,
        padThemes,
        requestUrl: request.url,
        env: context.env,
      });
      relatedPadas = backchainLinks.map((b) => [b.slug, b.title, b.reason] as [string, string, string]);
    }

    const padProfile = derivePadSemanticProfile({
      padTitle: cleanPadAnchorTitle(padTitle),
      openingVerse,
      author: padAuthor,
      saintTradition: authorSaint?.tradition,
      granthaLabel,
      granthaCategory: granthaMeta?.category,
      granthaDescription: granthaMeta?.description,
      themeLabel: padThemes[0]?.nameDevanagari,
      ragaName: ragName,
    });

    const titleClean = cleanPadAnchorTitle(padTitle);
    const padPortraitRel = getSaintPortrait({ name: padAuthor });
    const padVariations = resolveDarshanVariations(
      {
        granthaId,
        category: granthaCategory,
        author: padAuthor,
        raga: ragName,
        subtitle: titleClean,
        textSnippet: openingVerse,
        verseSeed: canonicalPadSlug,
      },
      4
    );
    const padDarshanPlate = padVariations[0] || resolveDarshanChoicesForContent({
      granthaId,
      category: granthaCategory,
      author: padAuthor,
      raga: ragName,
      verseSeed: canonicalPadSlug,
    }).recommended;
    const padFeaturedImgRel = padDarshanPlate?.src || padPortraitRel;
    customOgImage = toBhavAssetUrl(padFeaturedImgRel, bhavCanonicalDomain);
    customOgImageWidth = padDarshanPlate?.width || 1254;
    customOgImageHeight = padDarshanPlate?.height || 1254;
    customOgImageAlt = `${padDarshanPlate?.label || titleClean} — ${padAuthor} (${granthaLabel}) श्री वृन्दावन दर्शन चित्र`;
    const firstLinePreview = openingVerse ? openingVerse.split('\n')[0].trim() : titleClean;
    const romanOpeningPreview = firstLinePreview ? transliterateDevanagari(firstLinePreview) : romanTitle;
    const romanVerseFull = openingVerse ? transliterateDevanagari(openingVerse) : romanTitle;
    title = formatPadSeoTitle(titleClean, padAuthor, granthaLabel);
    description = formatPadSeoDescription({
      firstLine: firstLinePreview,
      titleClean,
      romanTitle: romanOpeningPreview,
      author: padAuthor,
      granthaLabel,
      ragaName: ragName,
    });
    canonicalUrl = `${bhavCanonicalDomain}/pad/${encodeURIComponent(canonicalPadSlug)}`;

    customKeywords = buildPadSeoKeywords({
      padTitle: titleClean,
      romanTitle: romanOpeningPreview || romanTitle,
      author: padAuthor,
      granthaLabel,
      ragaName: ragName,
    }).join(', ');

    const authorSameAs = getSaintSameAs(padAuthor);
    const padAudioPath = snippet?.[7] || undefined;
    const padAudioUrl = padAudioPath
      ? (padAudioPath.startsWith('http') ? padAudioPath : `${bhavCanonicalDomain}${padAudioPath}`)
      : undefined;
    if (hasPrerenderedPadSlug(cleanPadId) || hasPrerenderedPadSlug(effectiveSlug)) {
      hasPrerenderedStaticRoot = true;
    }

    const r2PadPdfEntry =
      r2PdfMap[canonicalPadSlug] ||
      r2PdfMap[cleanPadId] ||
      r2PdfMap[effectiveSlug];

    const padPosterUrl = `${bhavCanonicalDomain}/poster/pad/${encodeURIComponent(canonicalPadSlug)}`;
    const padPosterImageObject = {
      '@type': 'ImageObject',
      'url': padPosterUrl,
      'contentUrl': padPosterUrl,
      'width': 1200,
      'height': 800,
      'encodingFormat': 'image/svg+xml',
      'name': `${titleClean} — ${padAuthor} (${granthaLabel}) देवनागरी पद चित्र`,
      'caption': `${titleClean} • ${padAuthor} (${granthaLabel})${ragName ? ` • राग ${ragName}` : ''} — ${firstLinePreview} | bhav.vrindopnishad.in`,
      'representativeOfPage': true,
      'creditText': 'वृन्दोपनिषद् 2.0 (Vrindopnishad)',
      'copyrightNotice': '© वृन्दोपनिषद् 2.0 (Vrindopnishad)',
      'license': 'https://bhav.vrindopnishad.in/about',
    };

    entitySchema = {
      '@type': 'CreativeWork',
      '@id': `${canonicalUrl}#creativework`,
      'headline': titleClean,
      'name': padTitle,
      'alternativeHeadline': `${romanTitle} Lyrics in Hindi & Braj Bhasha`,
      'image': [
        padPosterImageObject,
        ...buildSchemaImageObjects(
          padVariations,
          bhavCanonicalDomain,
          titleClean,
          `${padAuthor} • ${granthaLabel}`
        ),
      ],
      'author': {
        '@type': 'Person',
        'name': padAuthor,
        ...(authorSameAs ? { 'sameAs': authorSameAs } : {}),
      },
      'genre': padProfile.genreEnglish,
      'inLanguage': ['hi', 'sa', 'en'],
      'text': openingVerse || padTitle,
      'speakable': {
        '@type': 'SpeakableSpecification',
        'cssSelector': ['.verse-body', '.sanctuary-ssr-title'],
      },
      'isPartOf': {
        '@type': 'WebSite',
        'name': 'वृन्दोपनिषद् 2.0 (Vrindopnishad)',
        'url': `${canonicalBaseDomain}/`,
      },
      ...(padAudioUrl ? {
        'audio': {
          '@id': `${canonicalUrl}#audio`,
        },
      } : {}),
    };

    if (padAudioUrl) {
      extraSchemas.push({
        '@type': 'AudioObject',
        '@id': `${canonicalUrl}#audio`,
        'name': `${padTitle} • Sacred Audio Recitation`,
        'contentUrl': padAudioUrl,
        'encodingFormat': 'audio/mpeg',
        'inLanguage': 'hi',
      });
    }

    if (ragName) {
      extraSchemas.push({
        '@type': 'MusicComposition',
        '@id': `${canonicalUrl}#composition`,
        'name': padTitle,
        'composer': {
          '@type': 'Person',
          'name': padAuthor,
          ...(authorSameAs ? { 'sameAs': authorSameAs } : {}),
        },
        'inLanguage': 'hi',
        'musicalKey': `राग ${ragName}`,
        'text': openingVerse || padTitle,
      });
    }

    const padFaqs = buildPadSeoFaqs({
      padTitle: titleClean,
      romanTitle: romanOpeningPreview || romanTitle,
      author: padAuthor,
      granthaLabel,
      ragaName: ragName,
      firstLine: firstLinePreview,
      saintTradition: authorSaint?.tradition,
      themeLabel: padThemes[0]?.nameDevanagari,
      granthaDescription: granthaMeta?.description,
      openingVerse,
    });

    extraSchemas.push({
      '@type': 'BreadcrumbList',
      '@id': `${canonicalUrl}#breadcrumb`,
      'itemListElement': [
        {
          '@type': 'ListItem',
          'position': 1,
          'name': 'वृन्दोपनिषद्',
          'item': `${bhavCanonicalDomain}/`,
        },
        {
          '@type': 'ListItem',
          'position': 2,
          'name': granthaLabel,
          'item': granthaId ? `${bhavCanonicalDomain}/grantha/${encodeURIComponent(granthaId)}` : `${bhavCanonicalDomain}/rasik-vani-granthas-list`,
        },
        {
          '@type': 'ListItem',
          'position': 3,
          'name': padTitle,
          'item': canonicalUrl,
        },
      ],
    });

    extraSchemas.push({
      '@type': 'FAQPage',
      '@id': `${canonicalUrl}#faq`,
      'mainEntity': padFaqs.map((fq) => ({
        '@type': 'Question',
        'name': fq.q,
        'acceptedAnswer': {
          '@type': 'Answer',
          'text': fq.a,
        },
      })),
    });

    dynamicRootHtml = `
      <article class="sanctuary-ssr-content" style="max-width: 860px; margin: 0 auto; padding: 2.5rem 1.25rem; font-family: 'Noto Serif Devanagari', Georgia, serif; color: #1c1917; line-height: 1.8;">
        <!-- Breadcrumb Navigation with Microdata -->
        <nav aria-label="Breadcrumb" style="margin-bottom: 1.5rem; font-size: 0.875rem;">
          <ol itemscope itemtype="https://schema.org/BreadcrumbList" style="display: flex; flex-wrap: wrap; list-style: none; padding: 0; margin: 0; gap: 0.5rem; color: #b45309;">
            <li itemprop="itemListElement" itemscope itemtype="https://schema.org/ListItem">
              <a itemprop="item" href="/" style="color: #b45309; text-decoration: none;"><span itemprop="name">वृन्दोपनिषद् 2.0</span></a>
              <meta itemprop="position" content="1" />
            </li>
            <li style="color: #d97706;">&rsaquo;</li>
            <li itemprop="itemListElement" itemscope itemtype="https://schema.org/ListItem">
              <a itemprop="item" href="${granthaLink}" style="color: #b45309; text-decoration: none;"><span itemprop="name">${granthaLabel}</span></a>
              <meta itemprop="position" content="2" />
            </li>
            <li style="color: #d97706;">&rsaquo;</li>
            <li itemprop="itemListElement" itemscope itemtype="https://schema.org/ListItem">
              <span itemprop="name" style="color: #78716c;">${padTitle}</span>
              <meta itemprop="position" content="3" />
            </li>
          </ol>
        </nav>

        <!-- Article Header -->
        <header style="margin-bottom: 2rem; border-bottom: 2px solid #fef3c7; padding-bottom: 1.5rem;">
          <div style="display: flex; gap: 0.5rem; flex-wrap: wrap; margin-bottom: 0.75rem;">
            <span style="display: inline-block; padding: 0.25rem 0.75rem; border-radius: 9999px; font-size: 0.75rem; font-weight: 600; background-color: #fef3c7; color: #92400e;">${granthaCategory}</span>
            <span style="display: inline-block; padding: 0.25rem 0.75rem; border-radius: 9999px; font-size: 0.75rem; font-weight: 600; background-color: #fae8ff; color: #86198f;">${granthaLabel}</span>
          </div>
          <div style="display: flex; align-items: center; gap: 0.85rem; margin-top: 0.25rem;">
            <img src="${padPortraitRel}" alt="${padAuthor} — श्री वृन्दावन रसिक संत चित्र" width="48" height="48" style="width: 48px; height: 48px; border-radius: 9999px; object-fit: cover; object-position: top; flex-shrink: 0; border: 1px solid #fde68a;" />
            <div>
              <h1 class="sanctuary-ssr-title" style="font-size: 2.1rem; font-weight: 700; line-height: 1.25; color: #1c1917; margin: 0 0 0.25rem 0;">${titleClean}</h1>
              <p style="font-size: 1rem; color: #78716c; margin: 0;">रचयिता: <strong style="color: #b45309;">${padAuthor}</strong> • संग्रह: <strong>${granthaLabel}</strong>${ragName ? ` • राग ${ragName}` : ''}</p>
            </div>
          </div>
          <p style="font-size: 0.85rem; color: #a8a29e; margin-top: 0.4rem;">Hinglish / Roman: <em>${romanTitle}</em> • भाषा: ब्रजभाषा / संस्कृत</p>
        </header>

        ${buildSsrDarshanGalleryHtml(padVariations, titleClean, `${padAuthor} • ${granthaLabel}`)}

        <figure class="sanctuary-ssr-verse-poster" style="margin: 0 0 1.5rem 0; overflow: hidden; border-radius: 1rem; border: 1px solid #fde68a; background: #fffdf8;">
          <img src="/poster/pad/${encodeURIComponent(canonicalPadSlug)}" alt="${escapeHtml(`${titleClean} — ${padAuthor} (${granthaLabel})${ragName ? ` राग ${ragName}` : ''} देवनागरी पद चित्र | ${firstLinePreview}`)}" width="1200" height="800" loading="lazy" style="width: 100%; height: auto; display: block;" />
          <figcaption style="padding: 0.55rem 0.9rem; font-size: 0.78rem; color: #785A3A; border-top: 1px solid #fef3c7;">${escapeHtml(`${titleClean} — ${padAuthor} • ${granthaLabel} (bhav.vrindopnishad.in)`)}</figcaption>
        </figure>

        <!-- Sequential Crawl Navigation (Bidirectional Mesh) -->
        ${(prevSlug || nextSlug) ? `
        <nav class="pad-navigation" aria-label="पद क्रम नेविगेशन" style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 1rem; margin: 1.5rem 0; padding: 1rem 1.25rem; background: #fffbeb; border: 1px solid #fde68a; border-radius: 0.75rem;">
          ${prevSlug ? `<a href="/pad/${encodeURIComponent(prevSlug)}" style="color: #b45309; text-decoration: none; font-weight: 600; font-size: 0.95rem; display: flex; align-items: center; gap: 0.5rem;"><span>&larr;</span> <span>पिछला पद: ${cleanPadAnchorTitle(prevTitle || 'पूर्व पद')}</span></a>` : '<span></span>'}
          ${nextSlug ? `<a href="/pad/${encodeURIComponent(nextSlug)}" style="color: #b45309; text-decoration: none; font-weight: 600; font-size: 0.95rem; display: flex; align-items: center; gap: 0.5rem;"><span>अगला पद: ${cleanPadAnchorTitle(nextTitle || 'अग्रिम पद')}</span> <span>&rarr;</span></a>` : '<span></span>'}
        </nav>
        ` : ''}

        <!-- Authentic Sacred Verse Body -->
        <section class="verse-body" style="font-size: 1.35rem; line-height: 2.1; color: #292524; background: linear-gradient(180deg, #fffbeb 0%, #fef9c3 100%); padding: 2rem; border-radius: 1rem; border: 1px solid #fde68a; white-space: pre-line; box-shadow: 0 4px 12px rgba(217, 119, 6, 0.06); text-align: center;">
          ${openingVerse || `${padTitle} के पावन पद का अखंड स्वाध्याय व चिंतन।`}
        </section>

        <!-- Roman / Hinglish Lyrics Block for Bilingual Search Discoverability -->
        <section id="pad-roman-lyrics" style="margin-top: 1.25rem; background: #fafaf9; border: 1px solid #e7e5e4; border-radius: 0.75rem; padding: 1.25rem;">
          <h2 style="font-size: 1.05rem; font-weight: 700; color: #78350f; margin: 0 0 0.5rem 0;">${romanOpeningPreview} — Roman Lyrics &amp; Hinglish Transliteration</h2>
          <p style="font-size: 0.95rem; line-height: 1.75; color: #44403c; white-space: pre-line; margin: 0;">${romanVerseFull}</p>
        </section>

        ${(resolvedRagaSlug || padThemes.length > 0) ? `
        <div style="margin-top: 1rem; display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center;">
          ${resolvedRagaSlug ? `<a href="/raga/${encodeURIComponent(resolvedRagaSlug)}" style="display: inline-block; padding: 0.35rem 0.85rem; background: #fef3c7; border: 1px solid #fde68a; border-radius: 9999px; color: #78350f; font-size: 0.8rem; font-weight: 600; text-decoration: none;">राग ${ragName} के समस्त पद</a>` : ''}
          ${padThemes.map((th) => `<a href="/theme/${encodeURIComponent(th.slug)}" style="display: inline-block; padding: 0.35rem 0.85rem; background: #fff; border: 1px solid #e7e5e4; border-radius: 9999px; color: #78350f; font-size: 0.8rem; font-weight: 600; text-decoration: none;">${th.nameDevanagari}</a>`).join('')}
        </div>
        ` : ''}

        <!-- Devotional Engagement Action Bar (WhatsApp Share, Jap, Bhavarth) -->
        <div class="devotional-action-bar" style="margin-top: 1rem; display: flex; flex-wrap: wrap; justify-content: center; gap: 0.75rem;">
          <a href="https://api.whatsapp.com/send?text=${encodeURIComponent(`🌸 ${padTitle} (${padAuthor})\n«${openingVerse.split('\n')[0] || ''}»\n📖 पूरा पद, भावार्थ व व्याख्या यहाँ पढ़ें:\n${canonicalBaseDomain}/pad/${encodeURIComponent(cleanPadId)}`)}" target="_blank" rel="noopener noreferrer" style="display: inline-flex; align-items: center; gap: 0.5rem; padding: 0.5rem 1rem; background: #25d366; color: #ffffff; border-radius: 9999px; text-decoration: none; font-size: 0.85rem; font-weight: 600;">
            <span> व्हाट्सएप पर साझा करें</span>
          </a>
          <a href="/online-tulsi-mala-naam-jap" style="display: inline-flex; align-items: center; gap: 0.5rem; padding: 0.5rem 1rem; background: #fff; border: 1px solid #fde68a; color: #78350f; border-radius: 9999px; text-decoration: none; font-size: 0.85rem; font-weight: 600;">
            <span> नित्य नाम जप माला</span>
          </a>
          <a href="#pad-bhavarth" style="display: inline-flex; align-items: center; gap: 0.5rem; padding: 0.5rem 1rem; background: #fff; border: 1px solid #fde68a; color: #78350f; border-radius: 9999px; text-decoration: none; font-size: 0.85rem; font-weight: 600;">
            <span>भावार्थ व साधना</span>
          </a>
          ${r2PadPdfEntry ? `<a href="${escapeHtml(toPublicPdfUrl(r2PadPdfEntry.key, canonicalBaseDomain))}" type="application/pdf" style="display: inline-flex; align-items: center; gap: 0.5rem; padding: 0.5rem 1rem; background: #fff; border: 1px solid #d97706; color: #92400e; border-radius: 9999px; text-decoration: none; font-size: 0.85rem; font-weight: 600;"><span>पावन PDF पुस्तक पढ़ें</span></a>` : ''}
        </div>

        <!-- Spiritual Essence Card (Dynamically Derived from Verse, Saint Tradition, Theme & Grantha) -->
        <section style="margin-top: 1.5rem; background: #fffdf5; border: 1px solid #fed7aa; border-radius: 0.75rem; padding: 1.25rem;">
          <h2 style="font-size: 1.15rem; font-weight: 700; color: #9a3412; margin: 0 0 0.5rem 0; display: flex; align-items: center; gap: 0.5rem;">
            <span>पद का मुख्य आध्यात्मिक भाव (Spiritual Essence)</span>
          </h2>
          <div style="font-size: 0.95rem; line-height: 1.8; color: #431407;">
            <p style="margin: 0 0 0.5rem 0;">
              <strong>रस निष्पत्ति:</strong> ${escapeHtml(padProfile.rasaLabel)} • <strong>भाव धारा:</strong> ${escapeHtml(padProfile.bhavaLabel)}
            </p>
            <p style="margin: 0; color: #7c2d12;">
              ${escapeHtml(padProfile.essenceSummary)}
            </p>
          </div>
        </section>

        <!-- Sacred Meaning / Spiritual Context -->
        <section id="pad-bhavarth" style="margin-top: 1.5rem; background-color: #fafaf9; border-radius: 0.75rem; border: 1px solid #f5f5f4; padding: 1.5rem;">
          <h2 style="font-size: 1.25rem; font-weight: 600; color: #78350f; margin: 0 0 0.75rem 0;">पावन भाव व अनुशीलन</h2>
          <p style="font-size: 1rem; line-height: 1.8; color: #44403c; margin: 0;">
            <strong>«${titleClean}»</strong> ${escapeHtml(padProfile.traditionLabel)} अंतर्गत <em>${granthaLabel}</em> संग्रह की प्रामाणिक रचना है${ragName ? ` (शास्त्रीय राग <strong>${ragName}</strong>)` : ''}।${authorSaint?.biography ? ` रचयिता <strong>${padAuthor}</strong> (${escapeHtml(authorSaint.biography)})` : ` <strong>${padAuthor}</strong> जी`} की इस वाणी में «${escapeHtml(firstLinePreview)}» के माध्यम से ${escapeHtml(padProfile.focusDevanagari)} का अनुशीलन किया गया है।
          </p>
        </section>

        <!-- Structured Metadata Table -->
        <section style="margin-top: 2rem;">
          <h2 style="font-size: 1.25rem; font-weight: 600; color: #78350f; margin: 0 0 0.75rem 0;">ग्रंथ एवं संत विवरण</h2>
          <table style="width: 100%; border-collapse: collapse; font-size: 0.95rem; border: 1px solid #e7e5e4;">
            <tr style="background-color: #f5f5f4;"><td style="padding: 0.75rem; border: 1px solid #e7e5e4; font-weight: 600;">पद शीर्षक (Title)</td><td style="padding: 0.75rem; border: 1px solid #e7e5e4;">${padTitle} (${romanTitle})</td></tr>
            <tr><td style="padding: 0.75rem; border: 1px solid #e7e5e4; font-weight: 600;">रचयिता (Author)</td><td style="padding: 0.75rem; border: 1px solid #e7e5e4;"><a href="${saintLink}" style="color: #b45309; text-decoration: underline;">${padAuthor}</a></td></tr>
            <tr style="background-color: #f5f5f4;"><td style="padding: 0.75rem; border: 1px solid #e7e5e4; font-weight: 600;">संग्रह (Grantha)</td><td style="padding: 0.75rem; border: 1px solid #e7e5e4;"><a href="${granthaLink}" style="color: #b45309; text-decoration: underline;">${granthaLabel}</a></td></tr>
            ${ragName ? `<tr><td style="padding: 0.75rem; border: 1px solid #e7e5e4; font-weight: 600;">राग (Raga)</td><td style="padding: 0.75rem; border: 1px solid #e7e5e4;">राग ${ragName}</td></tr>` : ''}
            <tr style="background-color: #f5f5f4;"><td style="padding: 0.75rem; border: 1px solid #e7e5e4; font-weight: 600;">साधना धारा (Tradition)</td><td style="padding: 0.75rem; border: 1px solid #e7e5e4;">${escapeHtml(padProfile.traditionLabel)}</td></tr>
          </table>
        </section>

        <!-- Related Padas Backchain Mesh (Multi-Axis Expander Graph) -->
        ${relatedPadas.length > 0 ? `
        <section style="margin-top: 2rem; background: #ffffff; padding: 1.5rem; border: 1px solid #fde68a; border-radius: 0.75rem; box-shadow: 0 2px 8px rgba(217, 119, 6, 0.05);">
          <h2 style="font-size: 1.25rem; font-weight: 600; color: #78350f; margin: 0 0 1rem 0;">📖 ${granthaLabel} व संबंधित पावन पद शृंखला</h2>
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 0.75rem;">
            ${relatedPadas.map(([rSlug, rTitle, rReason]) => `
              <a href="/pad/${encodeURIComponent(rSlug)}" style="display: block; padding: 0.75rem 1rem; background: #fffbeb; border: 1px solid #fef3c7; border-radius: 0.5rem; color: #1c1917; text-decoration: none; font-size: 0.95rem; font-weight: 500;">
                <strong style="color: #78350f; display: block;">${cleanPadAnchorTitle(rTitle)} &rarr;</strong>
                <span style="font-size: 0.78rem; color: #78716c;">${escapeHtml(rReason || `${granthaLabel} • मूल पाठ व भावार्थ`)}</span>
              </a>
            `).join('')}
          </div>
        </section>
        ` : ''}

        <!-- Google FAQ Rich Snippets Section -->
        <section style="margin-top: 2rem; background-color: #fffbeb; border: 1px solid #fef3c7; border-radius: 0.75rem; padding: 1.5rem;">
          <h2 style="font-size: 1.25rem; font-weight: 600; color: #92400e; margin: 0 0 1rem 0;">अक्सर पूछे जाने वाले प्रश्न (FAQ)</h2>
          ${padFaqs.map((fq) => `
          <details open style="margin-bottom: 0.75rem; padding: 0.75rem; background-color: #ffffff; border-radius: 0.5rem; border: 1px solid #fef3c7;">
            <summary style="font-weight: 600; color: #78350f; cursor: pointer;">${fq.q}</summary>
            <p style="margin: 0.5rem 0 0 0; color: #44403c; font-size: 0.95rem;">${fq.a}</p>
          </details>`).join('')}
        </section>

        <!-- Internal Cross-Linking Grid (Zero Dead Ends for Crawlers) -->
        <section style="margin-top: 2rem; padding: 1.5rem; background-color: #fafaf9; border-radius: 0.75rem; border: 1px solid #e7e5e4;">
          <h2 style="font-size: 1.25rem; font-weight: 600; color: #44403c; margin: 0 0 1rem 0;">संबंधित पावन पद व स्वाध्याय</h2>
          <ul style="list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 0.75rem;">
            <li><a href="${granthaLink}" style="color: #b45309; text-decoration: none; display: block; padding: 0.5rem 0.75rem; background: #fff; border: 1px solid #e7e5e4; border-radius: 0.5rem;">📖 ${granthaLabel} के समस्त पद &rarr;</a></li>
            <li><a href="${saintLink}" style="color: #b45309; text-decoration: none; display: block; padding: 0.5rem 0.75rem; background: #fff; border: 1px solid #e7e5e4; border-radius: 0.5rem;">🌸 ${padAuthor} की समस्त पावन रचनाएँ &rarr;</a></li>
            <li><a href="/feed" style="color: #b45309; text-decoration: none; display: block; padding: 0.5rem 0.75rem; background: #fff; border: 1px solid #e7e5e4; border-radius: 0.5rem;">🛕 श्री धाम वृन्दावन मंदिर दर्शन &rarr;</a></li>
            <li><a href="/" style="color: #b45309; text-decoration: none; display: block; padding: 0.5rem 0.75rem; background: #fff; border: 1px solid #e7e5e4; border-radius: 0.5rem;">📿 नित्य अष्टयाम सेवा व नाम जप &rarr;</a></li>
          </ul>
        </section>

        <!-- Footer Colophon -->
        <footer style="margin-top: 2.5rem; padding-top: 1.25rem; border-top: 1px solid #e7e5e4; font-size: 0.875rem; color: #a8a29e; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem;">
          <span>वृन्दोपनिषद् • Digital Sanctuary for Nitya Nikunj Ras</span>
          <a href="${canonicalUrl}" style="color: #b45309; text-decoration: underline;">मूल पाठ व स्वाध्याय</a>
        </footer>
      </article>
    `;
  } else if (qAuthor) {
    const saint = resolveEdgeSaint(qAuthor);
    const saintName = saint ? saint.name : formatSlug(qAuthor);
    const saintCanonicalSlug = saint?.slug || toAsciiSlug(qAuthor);

    const saintsDir = await loadSaintsDir(request.url, context.env);
    const matchedEntries = matchSaintDirEntries(saintsDir, saintName, saint?.name, qAuthor);
    const totalSaintPadas = matchedEntries.reduce((sum, entry) => sum + entry[3], 0);

    if (!saint && totalSaintPadas === 0) {
      const lowerSaint = safeDecodeURIComponent(qAuthor).trim().toLowerCase();
      const strippedSaint = lowerSaint.replace(/-\d+$/, '');
      const aliasHit = SAINT_ALIASES[lowerSaint] || SAINT_ALIASES[strippedSaint];
      if (aliasHit) {
        const dest =
          aliasHit.kind === 'sant'
            ? `/sant/${encodeURIComponent(aliasHit.target)}`
            : aliasHit.kind === 'pad'
              ? `/pad/${encodeURIComponent(aliasHit.target)}`
              : aliasHit.kind === 'grantha'
                ? `/grantha/${encodeURIComponent(aliasHit.target)}`
                : `/${aliasHit.target}`;
        return buildCachedRedirect(`${canonicalBaseDomain}${dest}`, 301);
      }
      const noHonorific = strippedSaint.replace(/^(?:shri|sri|sant|goswami|swami)-/, '');
      const matchedSaint = resolveEdgeSaint(noHonorific) || resolveEdgeSaint(`${noHonorific}-ji`);
      if (matchedSaint) {
        return buildCachedRedirect(
          `${canonicalBaseDomain}/sant/${encodeURIComponent(matchedSaint.slug || noHonorific)}`,
          301
        );
      }
      return notFoundResponse('यह रसिक संत पृष्ठ उपलब्ध नहीं है (Saint Not Found)');
    }

    const PAGE_SIZE = 100;
    const totalSaintPages = Math.max(1, Math.ceil(totalSaintPadas / PAGE_SIZE));
    if (isPaginatedSaint && saintPageNum > totalSaintPages) {
      return notFoundResponse('संत पदावली पृष्ठ उपलब्ध नहीं है (Page Not Found)');
    }
    const currentSaintPage = isPaginatedSaint ? saintPageNum : 1;
    const { items: pagedSaintPadas } = totalSaintPadas > 0
      ? await fetchMatchedSaintSlice(matchedEntries, currentSaintPage, PAGE_SIZE, request.url, context.env)
      : { items: [] as [string, string][] };
    const saintBaseUrl = `${bhavCanonicalDomain}/sant/${encodeURIComponent(saintCanonicalSlug)}`;
    if (currentSaintPage > 1) {
      prevLinkUrl = currentSaintPage === 2 ? saintBaseUrl : `${saintBaseUrl}/page/${currentSaintPage - 1}`;
    }
    if (currentSaintPage < totalSaintPages) {
      nextLinkUrl = `${saintBaseUrl}/page/${currentSaintPage + 1}`;
    }
    if (!isPaginatedSaint && hasPrerenderedSaintSlug(saintCanonicalSlug)) {
      hasPrerenderedStaticRoot = true;
    }

    const saintPortraitRel = getSaintPortrait({ slug: saintCanonicalSlug, name: saintName, tradition: saint?.tradition });
    const saintVariations = getSaintArtworkVariations({ slug: saintCanonicalSlug, name: saintName, tradition: saint?.tradition }, 4);
    customOgImage = toBhavAssetUrl(saintPortraitRel, bhavCanonicalDomain);
    customOgImageWidth = saintVariations[0]?.width || 1200;
    customOgImageHeight = saintVariations[0]?.height || 1200;
    customOgImageAlt = `${saintName} — श्री वृन्दावन रसिक संत जीवन चरित्र व वाणी चित्र`;
    title = `${saintName}${currentSaintPage > 1 ? ` (पृष्ठ ${currentSaintPage})` : ''} — जीवन चरित्र व ${totalSaintPadas} पावन पद${saint?.tradition ? ` (${saint.tradition})` : ''} | वृन्दोपनिषद्`;
    description = `परम पूज्य ${saintName} जी का प्रामाणिक जीवन चरित्र, निकुंज उपासना, संप्रदाय${saint?.tradition ? ` (${saint.tradition})` : ''} एवं समस्त ${totalSaintPadas} पावन पदों का मूल पाठ व भावार्थ संग्रह।`;
    canonicalUrl = currentSaintPage > 1 ? `${saintBaseUrl}/page/${currentSaintPage}` : saintBaseUrl;

    const saintSameAs = getSaintSameAs(saintName);
    const saintImagesSchema = buildSchemaImageObjects(saintVariations, bhavCanonicalDomain, saintName, saint?.tradition);

    entitySchema = {
      '@type': 'ProfilePage',
      'headline': `${saintName} - रसिक संत परंपरा`,
      'image': saintImagesSchema,
      'mainEntity': {
        '@type': 'Person',
        'name': saintName,
        'image': saintImagesSchema,
        'description': saint?.biography || `${saintName} - ब्रज निकुंज रस व पावन वाणी के प्रणेता।`,
        ...(saint?.tradition ? { 'knowsAbout': saint.tradition } : {}),
        ...(saintSameAs ? { 'sameAs': saintSameAs } : {}),
      },
    };

    const saintPaginationHtml = totalSaintPages > 1 ? `
      <nav aria-label="Pagination" style="margin-top: 1.5rem; display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center;">
        ${prevLinkUrl ? `<a href="${prevLinkUrl}" style="padding: 0.4rem 0.85rem; background: #fef3c7; color: #92400e; border-radius: 0.5rem; text-decoration: none; font-weight: 600;">&larr; पिछला पृष्ठ</a>` : ''}
        <span style="font-size: 0.9rem; color: #78716c;">पृष्ठ ${currentSaintPage} / ${totalSaintPages} (कुल ${totalSaintPadas} पद)</span>
        ${nextLinkUrl ? `<a href="${nextLinkUrl}" style="padding: 0.4rem 0.85rem; background: #fef3c7; color: #92400e; border-radius: 0.5rem; text-decoration: none; font-weight: 600;">अगला पृष्ठ &rarr;</a>` : ''}
      </nav>
    ` : '';

    dynamicRootHtml = `
      <article class="sanctuary-ssr-content" style="max-width: 820px; margin: 0 auto; padding: 2.5rem 1.25rem; font-family: 'Noto Serif Devanagari', serif;">
        <nav style="margin-bottom: 1.5rem; font-size: 0.875rem; color: #b45309;">
          <a href="/" style="color: #b45309; text-decoration: none;">वृन्दोपनिषद् 2.0</a> &rsaquo; <a href="/rasik-saints-of-vrindavan" style="color: #b45309; text-decoration: none;">संत परंपरा</a> &rsaquo; <span>${saintName}</span>
        </nav>
        <header style="margin-bottom: 2rem; display: flex; align-items: center; gap: 1rem;">
          <img src="${saintPortraitRel}" alt="${saintName} — ${saint?.tradition || 'रसिक संत परंपरा'} जीवन चरित्र चित्र" width="64" height="64" style="width: 64px; height: 64px; border-radius: 9999px; object-fit: cover; object-position: top; flex-shrink: 0; border: 2px solid #fde68a;" />
          <div>
            <span style="display: inline-block; padding: 0.25rem 0.75rem; border-radius: 9999px; font-size: 0.75rem; font-weight: 600; background-color: #fef3c7; color: #92400e; margin-bottom: 0.5rem;">रसिक संत परंपरा</span>
            <h1 style="font-size: 2rem; font-weight: 700; line-height: 1.3; color: #1c1917; margin: 0 0 0.4rem 0;">${saintName}</h1>
            <p style="font-size: 0.95rem; color: #78716c; margin: 0;">${saint?.tradition ? `संप्रदाय: ${saint.tradition} • ` : ''}कुल ${totalSaintPadas} पावन पद व भावार्थ</p>
          </div>
        </header>
        <p style="font-size: 1.1rem; line-height: 1.8; color: #44403c; margin-bottom: 1.25rem;">${description}</p>
        ${buildSsrDarshanGalleryHtml(saintVariations, saintName, saint?.tradition)}

        <!-- Saint Pada Directory (Spidering Discovery Mesh) -->
        ${pagedSaintPadas.length > 0 ? `
        <section style="margin-top: 2rem; background: #ffffff; padding: 1.25rem; border: 1px solid #fde68a; border-radius: 0.75rem; box-shadow: 0 2px 8px rgba(217, 119, 6, 0.05);">
          <h2 style="font-size: 1.25rem; font-weight: 600; color: #78350f; margin: 0 0 1rem 0;">🌸 ${saintName} के पावन पद एवं अमृत वाणियाँ (कुल ${totalSaintPadas} पद)</h2>
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 0.75rem;">
            ${pagedSaintPadas.map(([pSlug, pTitle]) => `
              <a href="/pad/${encodeURIComponent(pSlug)}" style="display: block; padding: 0.75rem 1rem; background: #fffbeb; border: 1px solid #fef3c7; border-radius: 0.5rem; color: #1c1917; text-decoration: none; font-size: 0.95rem; font-weight: 500;">
                <strong style="color: #78350f; display: block;">${cleanPadAnchorTitle(pTitle)} &rarr;</strong>
                <span style="font-size: 0.78rem; color: #78716c;">${saintName} • मूल पाठ व भावार्थ</span>
              </a>
            `).join('')}
          </div>
          ${saintPaginationHtml}
        </section>
        ` : ''}

        <!-- FAQ Rich Snippets -->
        <section style="margin-top: 2rem; background-color: #fffbeb; border: 1px solid #fef3c7; border-radius: 0.75rem; padding: 1.25rem;">
          <h2 style="font-size: 1.25rem; font-weight: 600; color: #92400e; margin: 0 0 1rem 0;">अक्सर पूछे जाने वाले प्रश्न (FAQ)</h2>
          <details open style="margin-bottom: 0.75rem; padding: 0.75rem; background-color: #ffffff; border-radius: 0.5rem; border: 1px solid #fef3c7;">
            <summary style="font-weight: 600; color: #78350f; cursor: pointer;">${saintName} किस परंपरा/संप्रदाय से संबद्ध हैं?</summary>
            <p style="margin: 0.5rem 0 0 0; color: #44403c; font-size: 0.95rem;">${saintName} जी ${saint?.tradition ? `<strong>${saint.tradition}</strong>` : 'श्री वृन्दावन नित्य निकुंज रस परंपरा'} के परम पूज्य संत हैं।</p>
          </details>
          <details open style="padding: 0.75rem; background-color: #ffffff; border-radius: 0.5rem; border: 1px solid #fef3c7;">
            <summary style="font-weight: 600; color: #78350f; cursor: pointer;">वृन्दोपनिषद् में ${saintName} के कितने पद उपलब्ध हैं?</summary>
            <p style="margin: 0.5rem 0 0 0; color: #44403c; font-size: 0.95rem;">वृन्दोपनिषद् डिजिटल आर्काइव में ${saintName} जी के <strong>${totalSaintPadas || 'अनेक'}</strong> प्रामाणिक पद एवं वाणियाँ मूल पाठ, भावार्थ व स्वर-राग सहित उपलब्ध हैं।</p>
          </details>
        </section>

        <!-- Cross-Linking Navigation -->
        <section style="margin-top: 2rem; padding: 1.25rem; background-color: #fafaf9; border-radius: 0.75rem; border: 1px solid #e7e5e4;">
          <h2 style="font-size: 1.25rem; font-weight: 600; color: #44403c; margin: 0 0 1rem 0;">संत मंडल एवं अन्य पावन संग्रह</h2>
          <ul style="list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 0.75rem;">
            <li><a href="/rasik-saints-of-vrindavan" style="color: #b45309; text-decoration: none; display: block; padding: 0.5rem 0.75rem; background: #fff; border: 1px solid #e7e5e4; border-radius: 0.5rem;">🌸 १३१ रसिक संतों का जीवन चरित &rarr;</a></li>
            <li><a href="/rasik-vani-granthas-list" style="color: #b45309; text-decoration: none; display: block; padding: 0.5rem 0.75rem; background: #fff; border: 1px solid #e7e5e4; border-radius: 0.5rem;">📖 प्रमुख रसिक वाणी ग्रंथ &rarr;</a></li>
            <li><a href="/padavali" style="color: #b45309; text-decoration: none; display: block; padding: 0.5rem 0.75rem; background: #fff; border: 1px solid #e7e5e4; border-radius: 0.5rem;">📜 ४४,०००+ समस्त पावन पद &rarr;</a></li>
            <li><a href="/" style="color: #b45309; text-decoration: none; display: block; padding: 0.5rem 0.75rem; background: #fff; border: 1px solid #e7e5e4; border-radius: 0.5rem;">📿 नित्य सेवा व अष्टयाम स्मरण &rarr;</a></li>
          </ul>
        </section>

        <!-- Footer Colophon -->
        <footer style="margin-top: 2.5rem; padding-top: 1.25rem; border-top: 1px solid #e7e5e4; font-size: 0.875rem; color: #a8a29e; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem;">
          <span>वृन्दोपनिषद् 2.0 • Digital Sanctuary for Rasik Saints</span>
          <a href="${canonicalUrl}" style="color: #b45309; text-decoration: underline;">संत वाणी स्वाध्याय</a>
        </footer>
      </article>
    `;
  } else if (qGrantha && EPICS_META[qGrantha]) {
    const epic = EPICS_META[qGrantha];
    const epicSections = EPIC_SECTIONS[qGrantha] || [];
    if (qChapter || epicPad?.chapter) {
      let targetChapter = qChapter || epicPad!.chapter;
      targetChapter = normalizeEpicChapterSlug(qGrantha, targetChapter);
      if (qGrantha === 'ramcharitmanas') {
        const decCh = decodeURIComponent(targetChapter).toLowerCase();
        if (/sundar|सुन्दर/i.test(decCh)) {
          targetChapter = 'sundar-kand';
        }
      } else if (qGrantha === 'valmiki-ramayana') {
        const decCh = decodeURIComponent(targetChapter).toLowerCase();
        if (/sundar|सुन्दर/i.test(decCh) && !decCh.includes('-sarga-')) {
          targetChapter = 'sundar-kand';
        }
      }
      const matchedSection = epicSections.find((s) => s.slug === targetChapter);
      if (matchedSection) {
        const secChapters = await loadEpicChapterList(qGrantha, matchedSection.slug, request.url, context.env);
        const totalVerses = secChapters.reduce((sum, c) => sum + (c.verseCount || 0), 0);
        const secVariations = getEpicChapterVariations(qGrantha, matchedSection.name, matchedSection.subtitle, 4);
        if (secVariations[0]) {
          customOgImage = toBhavAssetUrl(secVariations[0].src, canonicalBaseDomain);
          customOgImageWidth = secVariations[0].width || 1254;
          customOgImageHeight = secVariations[0].height || 1254;
          customOgImageAlt = `${epic.name} — ${matchedSection.name} दिव्य दर्शन चित्र`;
        }
        title = `${matchedSection.name} (${matchedSection.subtitle}) — ${epic.name} • समस्त ${secChapters.length} ${matchedSection.unitPlural} | वृन्दोपनिषद्`;
        description = `${epic.name} के ${matchedSection.name} (${matchedSection.subtitle}) के सभी ${secChapters.length} ${matchedSection.unitPlural} (${totalVerses.toLocaleString('en-US')} श्लोक) का संपूर्ण मूल संस्कृत पाठ एवं पारायण। प्रणेता: ${epic.author}।`;
        canonicalUrl = `${canonicalBaseDomain}/grantha/${encodeURIComponent(qGrantha)}/${encodeURIComponent(matchedSection.slug)}`;
        customKeywords = [
          `${epic.name} ${matchedSection.name}`,
          matchedSection.name,
          matchedSection.subtitle,
          epic.name,
          epic.author,
          `${formatSlug(qGrantha)} ${formatSlug(matchedSection.slug)}`,
          'sanatan mahagranth parayana',
          'vrindopnisad path',
        ].join(', ');
        entitySchema = {
          '@type': 'CollectionPage',
          '@id': `${canonicalUrl}#section`,
          'name': `${epic.name} — ${matchedSection.name} (${matchedSection.subtitle})`,
          'description': description,
          'image': buildSchemaImageObjects(secVariations, canonicalBaseDomain, `${epic.name} • ${matchedSection.name}`, matchedSection.subtitle),
          'url': canonicalUrl,
          'inLanguage': ['hi', 'sa'],
          'isPartOf': {
            '@type': 'Book',
            '@id': `${canonicalBaseDomain}/grantha/${encodeURIComponent(qGrantha)}#book`,
            'name': epic.name,
          },
        };
        const epicRootHref = isBhavHost ? `${canonicalBaseDomain}/granthas` : `${canonicalBaseDomain}/`;
        extraSchemas.push({
          '@type': 'BreadcrumbList',
          '@id': `${canonicalUrl}#breadcrumb`,
          'itemListElement': [
            { '@type': 'ListItem', 'position': 1, 'name': 'महाग्रंथ पारायण', 'item': epicRootHref },
            { '@type': 'ListItem', 'position': 2, 'name': epic.name, 'item': `${canonicalBaseDomain}/grantha/${encodeURIComponent(qGrantha)}` },
            { '@type': 'ListItem', 'position': 3, 'name': matchedSection.name, 'item': canonicalUrl },
          ],
        });
        dynamicRootHtml = `
          <article class="sanctuary-ssr-content" style="max-width: 920px; margin: 0 auto; padding: 2.5rem 1.25rem; font-family: 'Noto Serif Devanagari', Georgia, serif; color: #1c1917; line-height: 1.8;">
            <nav aria-label="Breadcrumb" style="margin-bottom: 1.5rem; font-size: 0.875rem;">
              <a href="${epicRootHref}" style="color: #b45309; text-decoration: none;">महाग्रंथ पारायण</a> &rsaquo;
              <a href="${canonicalBaseDomain}/grantha/${encodeURIComponent(qGrantha)}" style="color: #b45309; text-decoration: none;">${epic.name}</a> &rsaquo;
              <span style="color: #78716c;">${matchedSection.name}</span>
            </nav>
            <header style="margin-bottom: 2rem; border-bottom: 2px solid #fef3c7; padding-bottom: 1.5rem;">
              <h1 class="sanctuary-ssr-title" style="font-size: 2.1rem; font-weight: 700; color: #1c1917; margin: 0 0 0.5rem 0;">${epic.name} — ${matchedSection.name}</h1>
              <p style="font-size: 1.05rem; color: #78716c; margin: 0;">${matchedSection.subtitle} • कुल ${secChapters.length} ${matchedSection.unitPlural} • ${totalVerses.toLocaleString('en-US')} श्लोक • प्रणेता: <strong>${epic.author}</strong></p>
            </header>
            ${buildSsrDarshanGalleryHtml(secVariations, `${epic.name} • ${matchedSection.name}`, matchedSection.subtitle)}
            <section style="margin-bottom: 2rem;">
              <h2 style="font-size: 1.25rem; font-weight: 600; color: #78350f; margin: 0 0 1rem 0;">${matchedSection.name} के समस्त ${matchedSection.unitPlural} सूचकांक</h2>
              <ul style="list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 0.75rem;">
                ${secChapters.map((c) => {
          const cSample = c.sampleTitle || c.chapterName;
          return `
                  <li>
                    <a href="${canonicalBaseDomain}/grantha/${encodeURIComponent(qGrantha)}/${encodeURIComponent(c.id)}" style="display: block; padding: 0.75rem 1rem; background: #fffbeb; border: 1px solid #fde68a; border-radius: 0.5rem; color: #78350f; text-decoration: none; font-weight: 600;">
                      <div style="color: #1c1917;">${cSample}</div>
                      <div style="font-size: 0.8rem; color: #78716c; font-weight: 500; margin-top: 0.2rem;">${c.chapterName} • ${c.verseCount} श्लोक &rarr;</div>
                    </a>
                  </li>
                `;
        }).join('')}
              </ul>
            </section>
            <section style="margin-top: 2rem; padding: 1.5rem; background: #fafaf9; border-radius: 0.75rem; border: 1px solid #e7e5e4;">
              <h2 style="font-size: 1.15rem; font-weight: 600; color: #44403c; margin: 0 0 0.75rem 0;">${epic.name} के अन्य ${matchedSection.unitPlural === 'सर्ग' ? 'काण्ड' : 'स्कन्ध'}</h2>
              <div style="display: flex; flex-wrap: wrap; gap: 0.5rem;">
                ${epicSections.map((sec) => `
                  <a href="${canonicalBaseDomain}/grantha/${encodeURIComponent(qGrantha)}/${encodeURIComponent(sec.slug)}" style="display: inline-block; padding: 0.4rem 0.85rem; background: ${sec.slug === matchedSection.slug ? '#fef08a' : '#fff'}; border: 1px solid #e7e5e4; border-radius: 9999px; color: #78350f; text-decoration: none; font-size: 0.875rem; font-weight: 600;">${sec.name}</a>
                `).join('')}
              </div>
            </section>
          </article>
        `;
      } else {
        const [chSnippet, chapterVerses, allEpicChapters] = await Promise.all([
          getChapterSnippetAsync(qGrantha, targetChapter, request.url, context.env),
          fetchFullEpicChapterVerses(context.env, url.origin, qGrantha, targetChapter),
          loadEpicChapterList(qGrantha, undefined, request.url, context.env),
        ]);
        const chName = chSnippet ? chSnippet.chapterName : targetChapter;
        const liveOpeningFromChunk = chapterVerses[0]?.verses?.[0]?.linesDevanagari?.slice(0, 2).join(' • ') || '';
        const chOpeningVerse = liveOpeningFromChunk || chSnippet?.openingVerse || `${epic.name} का पावन अध्याय ${chName}`;
        const chSampleTitle = extractChapterSampleTitle(chOpeningVerse, chName);
        const chVerseCount = chapterVerses.length || chSnippet?.verseCount || 0;
        const parentSection = epicSections.find((s) => targetChapter.startsWith(`${s.slug}-`)) || null;
        const chIdx = allEpicChapters.findIndex((c) => c.id === targetChapter);
        const prevCh = chIdx > 0 ? allEpicChapters[chIdx - 1] : null;
        const nextCh = chIdx >= 0 && chIdx < allEpicChapters.length - 1 ? allEpicChapters[chIdx + 1] : null;
        const siblingStart = Math.max(0, chIdx - 6);
        const siblingChapters = allEpicChapters.slice(siblingStart, siblingStart + 14).filter((c) => c.id !== targetChapter);
        const epicAuthorSameAs = getSaintSameAs(epic.author);
        const epicRootHref = isBhavHost ? `${canonicalBaseDomain}/granthas` : `${canonicalBaseDomain}/`;
        const epicBookUrl = `${canonicalBaseDomain}/grantha/${encodeURIComponent(qGrantha)}`;
        const chapterCanonicalUrl = `${canonicalBaseDomain}/grantha/${encodeURIComponent(qGrantha)}/${encodeURIComponent(targetChapter)}`;

        if (qShloka && chapterVerses.length > 0) {
          const qLower = qShloka.toLowerCase();
          let shlokaIdx = chapterVerses.findIndex((row) => {
            const rSlug = (row.slug || row.id || '').trim();
            return rSlug === qShloka || row.id === qShloka || rSlug.toLowerCase() === qLower || (row.id || '').toLowerCase() === qLower;
          });
          if (shlokaIdx === -1) {
            shlokaIdx = chapterVerses.findIndex((row, idx) => {
              const vStr = String(row.verseNumber || idx + 1);
              return (
                vStr === qShloka ||
                qLower === `shlok-${vStr}` ||
                qLower === `doha-${vStr}` ||
                qLower === `chaupai-${vStr}` ||
                qLower.endsWith(`-shlok-${vStr}`) ||
                qLower.endsWith(`-doha-${vStr}`)
              );
            });
          }

          if (shlokaIdx === -1) {
            return notFoundResponse('यह पावन श्लोक उपलब्ध नहीं है (Shloka Not Found)');
          }

          const matchedRow = chapterVerses[shlokaIdx];
          const shlokaSlug = (matchedRow.slug || matchedRow.id || `${targetChapter}-shlok-${matchedRow.verseNumber || shlokaIdx + 1}`).trim();
          if (qShloka !== shlokaSlug && !isStaging) {
            return buildCachedRedirect(`${chapterCanonicalUrl}/${encodeURIComponent(shlokaSlug)}`, 301);
          }

          const vNum = matchedRow.verseNumber || shlokaIdx + 1;
          const allDevLines = (matchedRow.verses || []).flatMap((st) => st.linesDevanagari || []).filter(Boolean);
          const allEngLines = (matchedRow.verses || []).flatMap((st) => st.linesEnglish || []).filter(Boolean);
          const shlokaSeo = buildShlokaSeoMeta({
            epicId: qGrantha,
            epicName: epic.name,
            epicAuthor: epic.author,
            chapterId: targetChapter,
            chapterName: chName,
            verseNumber: vNum,
            linesDevanagari: allDevLines,
            linesEnglish: allEngLines,
            fallbackTitle: matchedRow.titleDevanagari || `${chName}, श्लोक ${vNum}`,
          });

          title = shlokaSeo.metaTitle;
          description = shlokaSeo.metaDescription;
          canonicalUrl = `${chapterCanonicalUrl}/${encodeURIComponent(shlokaSlug)}`;

          const prevShlokaRow = shlokaIdx > 0 ? chapterVerses[shlokaIdx - 1] : null;
          const nextShlokaRow = shlokaIdx < chapterVerses.length - 1 ? chapterVerses[shlokaIdx + 1] : null;
          const prevShlokaSlug = prevShlokaRow
            ? (prevShlokaRow.slug || prevShlokaRow.id || `${targetChapter}-shlok-${prevShlokaRow.verseNumber || shlokaIdx}`).trim()
            : null;
          const nextShlokaSlug = nextShlokaRow
            ? (nextShlokaRow.slug || nextShlokaRow.id || `${targetChapter}-shlok-${nextShlokaRow.verseNumber || shlokaIdx + 2}`).trim()
            : null;

          if (prevShlokaSlug) prevLinkUrl = `${chapterCanonicalUrl}/${encodeURIComponent(prevShlokaSlug)}`;
          if (nextShlokaSlug) nextLinkUrl = `${chapterCanonicalUrl}/${encodeURIComponent(nextShlokaSlug)}`;

          customKeywords = [
            shlokaSeo.hook,
            epic.name,
            chName,
            `${epic.name} ${shlokaSeo.refLabel}`,
            epic.author,
            `${formatSlug(shlokaSlug)}`,
            'sanskrit shloka meaning',
            'vrindopnisad path',
          ].filter(Boolean).join(', ');

          const shlokaVariations = getEpicChapterVariations(
            qGrantha,
            chName,
            parentSection?.name || matchedRow.titleDevanagari || '',
            4
          );
          if (shlokaVariations[0]) {
            customOgImage = toBhavAssetUrl(shlokaVariations[0].src, canonicalBaseDomain);
            customOgImageWidth = shlokaVariations[0].width || 1254;
            customOgImageHeight = shlokaVariations[0].height || 1254;
            customOgImageAlt = `${shlokaSeo.h1Title} — ${shlokaVariations[0].label}`;
          }

          entitySchema = {
            '@type': 'Article',
            '@id': `${canonicalUrl}#shloka`,
            'headline': shlokaSeo.h1Title,
            'name': shlokaSeo.h1Title,
            'alternateName': `${formatSlug(shlokaSlug)} (${epic.name} ${shlokaSeo.refLabel})`,
            'description': description,
            'image': buildSchemaImageObjects(shlokaVariations, canonicalBaseDomain, shlokaSeo.h1Title, epic.name),
            'text': allDevLines.join('\n'),
            'inLanguage': ['sa', 'hi', 'en'],
            'author': {
              '@type': 'Person',
              'name': epic.author,
              ...(epicAuthorSameAs ? { 'sameAs': epicAuthorSameAs } : {}),
            },
            'publisher': {
              '@type': ['ReligiousOrganization', 'Organization'],
              '@id': `${canonicalBaseDomain}/#organization`,
              'name': 'वृन्दोपनिषद् (Vrindopnishad)',
              'url': `${canonicalBaseDomain}/`,
            },
            'mainEntityOfPage': { '@type': 'WebPage', '@id': canonicalUrl },
            'isPartOf': {
              '@type': 'Chapter',
              '@id': `${chapterCanonicalUrl}#chapter`,
              'name': `${epic.name} — ${chName}`,
              'url': chapterCanonicalUrl,
            },
          };

          const faqShlokaMeaning =
            matchedRow.bhavarth ||
            allEngLines.join(' ').trim() ||
            `«${allDevLines.slice(0, 2).join(' ')}» — ${epic.name} (${chName}, श्लोक ${vNum}) का प्रामाणिक मूल संस्कृत पाठ एवं शास्त्रीय मर्म।`;
          extraSchemas.push({
            '@type': 'FAQPage',
            '@id': `${canonicalUrl}#faq`,
            'mainEntity': [
              {
                '@type': 'Question',
                'name': `«${shlokaSeo.hook}» (${epic.name} ${shlokaSeo.refLabel}) का मूल पाठ और भावार्थ क्या है?`,
                'acceptedAnswer': {
                  '@type': 'Answer',
                  'text': faqShlokaMeaning,
                },
              },
              {
                '@type': 'Question',
                'name': `${epic.name} ${shlokaSeo.refLabel} किस अध्याय में स्थित है और इसके प्रणेता कौन हैं?`,
                'acceptedAnswer': {
                  '@type': 'Answer',
                  'text': `यह पावन श्लोक ${epic.name} के ${chName} (श्लोक ${vNum}) में संकलित है, जिसके रचयिता ${epic.author} हैं।`,
                },
              },
            ],
          });

          const shlokaBreadcrumb: Array<Record<string, unknown>> = [
            { '@type': 'ListItem', 'position': 1, 'name': 'महाग्रंथ पारायण', 'item': epicRootHref },
            { '@type': 'ListItem', 'position': 2, 'name': epic.name, 'item': epicBookUrl },
          ];
          if (parentSection) {
            shlokaBreadcrumb.push({ '@type': 'ListItem', 'position': 3, 'name': parentSection.name, 'item': `${epicBookUrl}/${encodeURIComponent(parentSection.slug)}` });
          }
          shlokaBreadcrumb.push({ '@type': 'ListItem', 'position': shlokaBreadcrumb.length + 1, 'name': chName, 'item': chapterCanonicalUrl });
          shlokaBreadcrumb.push({ '@type': 'ListItem', 'position': shlokaBreadcrumb.length + 1, 'name': shlokaSeo.hook, 'item': canonicalUrl });

          extraSchemas.push({
            '@type': 'BreadcrumbList',
            '@id': `${canonicalUrl}#breadcrumb`,
            'itemListElement': shlokaBreadcrumb,
          });

          const formatSsrEpicStanza = (rawDevanagari: string[]) => {
            const citTags: string[] = [];
            const devLines = (rawDevanagari || [])
              .filter(Boolean)
              .map((rawLine) => String(rawLine).replace(/\s+/g, ' ').trim())
              .filter((line) => line && !/^(?:\d+\s*chapter|श्रीमद्भागवतपुराणम्\/.*|\(\s*[^)]{2,30}\s*\)|ॐ\s*नमश्चण्डिकायै|ध्यान)$/iu.test(line))
              .map((line) => {
                const m = line.match(/\s*(?:॥|।।)\s*([\d०-९]+(?:\.[\d०-९]+)*(?:\s*[खगघक]?))\s*(?:॥|।।)\s*$/u);
                if (m) {
                  citTags.push(m[1].trim());
                  const head = line.slice(0, m.index).trim();
                  if (!head) return '';
                  return /[।॥|]$/.test(head) ? head : `${head} ।`;
                }
                return line;
              })
              .filter(Boolean);
            const bottomCit =
              citTags.length === 1
                ? `<div style="margin-top:0.45rem;text-align:center;font-size:0.85rem;font-weight:600;color:#92400e;">।।${escapeHtml(citTags[0])}।।</div>`
                : citTags.length > 1
                  ? `<div style="margin-top:0.45rem;text-align:center;font-size:0.85rem;font-weight:600;color:#92400e;">।।${escapeHtml(citTags[0])} – ${escapeHtml(citTags[citTags.length - 1])}।।</div>`
                  : '';
            return { devLines, bottomCit };
          };

          const shlokaStanzasHtml = (matchedRow.verses && matchedRow.verses.length > 0 ? matchedRow.verses : [{ linesDevanagari: [matchedRow.titleDevanagari || ''] }]).map((st) => {
            const { devLines, bottomCit } = formatSsrEpicStanza(st.linesDevanagari || []);
            const devHtml = devLines.map((l) => `<div style="margin:0.25rem 0;">${escapeHtml(l)}</div>`).join('');
            const trLines = (st.linesTransliteration || []).filter(Boolean);
            const trHtml = trLines.length > 0 ? `<p style="margin:0.75rem 0 0;font-size:0.95rem;color:#78716c;font-style:italic;font-family:Georgia,serif;">${escapeHtml(trLines.join(' '))}</p>` : '';
            const enLines = (st.linesEnglish || []).filter(Boolean);
            const enHtml = enLines.length > 0 ? `<p style="margin:0.65rem 0 0;font-size:1rem;color:#44403c;font-family:system-ui,sans-serif;line-height:1.65;">${escapeHtml(enLines.join(' '))}</p>` : '';
            return `<div style="font-size:1.35rem;line-height:2.05;color:#1c1917;text-align:center;">${devHtml}${bottomCit}</div>${trHtml}${enHtml}`;
          }).join('');

          const bhavarthHtml = matchedRow.bhavarth
            ? `<section style="margin-top:1.25rem;padding:1.15rem 1.25rem;background:#fafaf9;border-left:4px solid #d97706;border-radius:0.5rem;"><h2 style="font-size:1.05rem;font-weight:700;color:#92400e;margin:0 0 0.4rem 0;">श्लोक भावार्थ</h2><p style="margin:0;color:#292524;line-height:1.75;">${escapeHtml(matchedRow.bhavarth)}</p></section>`
            : '';

          dynamicRootHtml = `
          <article class="sanctuary-ssr-content" style="max-width: 860px; margin: 0 auto; padding: 2.5rem 1.25rem; font-family: 'Noto Serif Devanagari', Georgia, serif; color: #1c1917; line-height: 1.8;">
            <nav aria-label="Breadcrumb" style="margin-bottom: 1.5rem; font-size: 0.875rem;">
              <ol style="display: flex; flex-wrap: wrap; list-style: none; padding: 0; margin: 0; gap: 0.5rem; color: #b45309;">
                <li><a href="${epicRootHref}" style="color: #b45309; text-decoration: none;">महाग्रंथ पारायण</a></li>
                <li style="color: #d97706;">&rsaquo;</li>
                <li><a href="${epicBookUrl}" style="color: #b45309; text-decoration: none;">${epic.name}</a></li>
                ${parentSection ? `<li style="color: #d97706;">&rsaquo;</li><li><a href="${epicBookUrl}/${encodeURIComponent(parentSection.slug)}" style="color: #b45309; text-decoration: none;">${parentSection.name}</a></li>` : ''}
                <li style="color: #d97706;">&rsaquo;</li>
                <li><a href="${chapterCanonicalUrl}" style="color: #b45309; text-decoration: none;">${escapeHtml(chName)}</a></li>
                <li style="color: #d97706;">&rsaquo;</li>
                <li><span style="color: #78716c;">${escapeHtml(shlokaSeo.hook)}</span></li>
              </ol>
            </nav>

            <header style="margin-bottom: 1.75rem; border-bottom: 2px solid #fef3c7; padding-bottom: 1.25rem;">
              <div style="display: flex; gap: 0.5rem; flex-wrap: wrap; margin-bottom: 0.75rem;">
                <span style="display: inline-block; padding: 0.25rem 0.75rem; border-radius: 9999px; font-size: 0.75rem; font-weight: 600; background-color: #fef3c7; color: #92400e;">${epic.name} • ${escapeHtml(shlokaSeo.refLabel)}</span>
                <span style="display: inline-block; padding: 0.25rem 0.75rem; border-radius: 9999px; font-size: 0.75rem; font-weight: 600; background-color: #f0fdf4; color: #166534;">${escapeHtml(chName)}</span>
              </div>
              <h1 class="sanctuary-ssr-title" style="font-size: 1.95rem; font-weight: 700; line-height: 1.35; color: #1c1917; margin: 0 0 0.5rem 0;">${escapeHtml(shlokaSeo.h1Title)}</h1>
              <p style="font-size: 0.95rem; color: #78716c; margin: 0;">${escapeHtml(matchedRow.titleDevanagari || `${epic.name}, ${chName}, श्लोक ${vNum}`)} • प्रणेता: <strong>${epic.author}</strong></p>
            </header>
            ${buildSsrDarshanGalleryHtml(shlokaVariations, shlokaSeo.h1Title, epic.name)}

            <section style="padding: 1.75rem 1.5rem; background: #fffdf9; border: 1px solid #fde68a; border-radius: 1rem;">
              ${shlokaStanzasHtml}
            </section>
            ${bhavarthHtml}

            <nav aria-label="Shloka Navigation" style="margin-top: 1.5rem; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.75rem; padding: 1rem; background: #fffbeb; border: 1px solid #fde68a; border-radius: 0.75rem;">
              ${prevShlokaSlug ? `<a href="${chapterCanonicalUrl}/${encodeURIComponent(prevShlokaSlug)}" style="color: #b45309; font-weight: 600; text-decoration: none;">&larr; पूर्व श्लोक (${escapeHtml(String(prevShlokaRow?.verseNumber || shlokaIdx))})</a>` : '<span></span>'}
              <a href="${chapterCanonicalUrl}" style="color: #78350f; font-weight: 700; text-decoration: underline;">संपूर्ण ${escapeHtml(chName)} पढ़ें</a>
              ${nextShlokaSlug ? `<a href="${chapterCanonicalUrl}/${encodeURIComponent(nextShlokaSlug)}" style="color: #b45309; font-weight: 600; text-decoration: none;">अगला श्लोक (${escapeHtml(String(nextShlokaRow?.verseNumber || shlokaIdx + 2))}) &rarr;</a>` : '<span></span>'}
            </nav>

            ${(() => {
              const peerLinks: Array<{ href: string; label: string; sub: string }> = [];
              const seenPeer = new Set<string>([shlokaSlug]);
              if (chapterVerses.length > 2) {
                for (const st of [-5, -2, 2, 5, 17, 43]) {
                  if (peerLinks.length >= 6) break;
                  const pIdx = ((shlokaIdx + st) % chapterVerses.length + chapterVerses.length) % chapterVerses.length;
                  const row = chapterVerses[pIdx];
                  const rSlug = (row?.slug || row?.id || `${targetChapter}-shlok-${row?.verseNumber || pIdx + 1}`).trim();
                  if (!rSlug || seenPeer.has(rSlug)) continue;
                  seenPeer.add(rSlug);
                  const rLine = (row?.verses?.[0]?.linesDevanagari?.[0] || row?.titleDevanagari || '').replace(/\s+/g, ' ').trim();
                  const rTitle = rLine.length > 48 ? `${rLine.slice(0, 46)}…` : (rLine || `श्लोक ${row?.verseNumber || pIdx + 1}`);
                  peerLinks.push({
                    href: `${chapterCanonicalUrl}/${encodeURIComponent(rSlug)}`,
                    label: `${rTitle}`,
                    sub: `${chName} • श्लोक ${row?.verseNumber || pIdx + 1}`,
                  });
                }
              }
              const chList = allEpicChapters;
              if (chList.length > 1) {
                const cPos = chList.findIndex((c) => c.id === targetChapter);
                const anchorCh = cPos >= 0 ? cPos : 0;
                for (const cOff of [-1, 1, 7]) {
                  const cIdx = ((anchorCh + cOff) % chList.length + chList.length) % chList.length;
                  const chItem = chList[cIdx];
                  if (chItem && chItem.id !== targetChapter) {
                    peerLinks.push({
                      href: `${epicBookUrl}/${encodeURIComponent(chItem.id)}`,
                      label: chItem.chapterName || chItem.id,
                      sub: `${epic.name} • ${chItem.verseCount || ''} श्लोक`,
                    });
                  }
                }
              }
              if (peerLinks.length === 0) return '';
              return `
              <section style="margin-top: 1.5rem; padding: 1.25rem; background: #ffffff; border: 1px solid #fde68a; border-radius: 0.75rem;">
                <h2 style="font-size: 1.1rem; font-weight: 700; color: #78350f; margin: 0 0 0.85rem 0;">🔗 ${epic.name} अंतर्संबंधित श्लोक एवं अध्याय शृंखला</h2>
                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 0.65rem;">
                  ${peerLinks.map((p) => `<a href="${p.href}" style="display:block;padding:0.65rem 0.85rem;background:#fffbeb;border:1px solid #fef3c7;border-radius:0.5rem;color:#1c1917;text-decoration:none;font-size:0.9rem;"><strong style="color:#78350f;display:block;">${escapeHtml(p.label)} &rarr;</strong><span style="font-size:0.76rem;color:#78716c;">${escapeHtml(p.sub)}</span></a>`).join('')}
                </div>
              </section>`;
            })()}
          </article>
          `;
        } else {
          title = `${chSampleTitle !== chName ? `${chSampleTitle} — ` : ''}${chName} (${epic.name}) • प्रणेता: ${epic.author} | वृन्दोपनिषद्`;
          description = `«${chOpeningVerse}» ${epic.name} (${chName}) के सभी ${chVerseCount} प्रामाणिक श्लोक, मूल संस्कृत/अवधी पाठ एवं अर्थ। प्रणेता: ${epic.author}। वृन्दोपनिषद् 2.0`;
          canonicalUrl = chapterCanonicalUrl;

          customKeywords = [
            epic.name,
            chName,
            parentSection?.name || '',
            epic.author,
            `${epic.name} ${chName}`,
            `${formatSlug(qGrantha)} ${formatSlug(targetChapter)} shlokas`,
            `${chName} full text sanskrit hindi english`,
            'sanatan mahagranth parayana',
            'vrindopnisad path',
            'vedic scriptures online',
          ].filter(Boolean).join(', ');

          const chapterVariations = getEpicChapterVariations(
            qGrantha,
            chName,
            parentSection?.name || '',
            4
          );
          if (chapterVariations[0]) {
            customOgImage = toBhavAssetUrl(chapterVariations[0].src, canonicalBaseDomain);
            customOgImageWidth = chapterVariations[0].width || 1254;
            customOgImageHeight = chapterVariations[0].height || 1254;
            customOgImageAlt = `${epic.name} — ${chName} (${chapterVariations[0].label})`;
          }

          entitySchema = {
            '@type': ['Chapter', 'Article'],
            '@id': `${canonicalUrl}#chapter`,
            'name': `${epic.name} - ${chName}`,
            'headline': `${epic.name} — ${chName}`,
            'description': description,
            'image': buildSchemaImageObjects(chapterVariations, canonicalBaseDomain, `${epic.name} — ${chName}`, epic.author),
            'numberOfPages': chVerseCount || undefined,
            'inLanguage': ['sa', 'hi', 'en'],
            'author': {
              '@type': 'Person',
              'name': epic.author,
              ...(epicAuthorSameAs ? { 'sameAs': epicAuthorSameAs } : {}),
            },
            'publisher': {
              '@type': ['ReligiousOrganization', 'Organization'],
              '@id': `${canonicalBaseDomain}/#organization`,
              'name': 'वृन्दोपनिषद् (Vrindopnishad)',
              'url': `${canonicalBaseDomain}/`,
            },
            'mainEntityOfPage': {
              '@type': 'WebPage',
              '@id': canonicalUrl,
            },
            'isPartOf': {
              '@type': 'Book',
              '@id': `${epicBookUrl}#book`,
              'name': epic.name,
              'author': {
                '@type': 'Person',
                'name': epic.author,
                ...(epicAuthorSameAs ? { 'sameAs': epicAuthorSameAs } : {}),
              },
            },
          };

          const breadcrumbItems: Array<Record<string, unknown>> = [
            {
              '@type': 'ListItem',
              'position': 1,
              'name': 'महाग्रंथ पारायण',
              'item': epicRootHref,
            },
            {
              '@type': 'ListItem',
              'position': 2,
              'name': epic.name,
              'item': epicBookUrl,
            },
          ];
          if (parentSection) {
            breadcrumbItems.push({
              '@type': 'ListItem',
              'position': 3,
              'name': parentSection.name,
              'item': `${epicBookUrl}/${encodeURIComponent(parentSection.slug)}`,
            });
          }
          breadcrumbItems.push({
            '@type': 'ListItem',
            'position': breadcrumbItems.length + 1,
            'name': chName,
            'item': canonicalUrl,
          });

          extraSchemas.push({
            '@type': 'BreadcrumbList',
            '@id': `${canonicalUrl}#breadcrumb`,
            'itemListElement': breadcrumbItems,
          });

          const completeVersesHtml = chapterVerses.length > 0
            ? `
          <style>.vr-ch{margin-top:1.5rem;display:flex;flex-direction:column;gap:.85rem}.vr-ch h2{font-size:1.25rem;font-weight:700;color:#78350f;margin:0}.vr-ch .vs{padding:1rem 1.15rem;background:#fffdf9;border:1px solid #fde68a;border-radius:.85rem}.vr-ch .vt{font-size:.78rem;font-weight:700;color:#92400e;margin-bottom:.3rem}.vr-ch .sv{font-size:1.15rem;line-height:1.9;color:#1c1917}.vr-ch .vl{margin:.12rem 0}.vr-ch .tr{margin:.4rem 0 0;font-size:.88rem;color:#78716c;font-style:italic;font-family:Georgia,serif}.vr-ch .en{margin:.35rem 0 0;font-size:.92rem;color:#44403c;font-family:system-ui,sans-serif;line-height:1.55}</style>
          <section id="chapter-complete-shlokas" class="vr-ch" aria-label="Complete Chapter Verses">
            <h2>संपूर्ण मूल श्लोक पाठ (${chVerseCount} श्लोक)</h2>
            ${chapterVerses.map((row, rIdx) => {
              const vNum = row.verseNumber || rIdx + 1;
              const stanzaBlocks = (row.verses && row.verses.length > 0 ? row.verses : [{ linesDevanagari: [row.titleDevanagari || ''] }]).map((st) => {
                const citTags: string[] = [];
                const cleanedLines = (st.linesDevanagari || [])
                  .filter(Boolean)
                  .map((rawLine) => String(rawLine).replace(/\s+/g, ' ').trim())
                  .filter((line) => line && !/^(?:\d+\s*chapter|श्रीमद्भागवतपुराणम्\/.*|\(\s*[^)]{2,30}\s*\)|ॐ\s*नमश्चण्डिकायै|ध्यान)$/iu.test(line))
                  .map((line) => {
                    const m = line.match(/\s*(?:॥|।।)\s*([\d०-९]+(?:\.[\d०-९]+)*(?:\s*[खगघक]?))\s*(?:॥|।।)\s*$/u);
                    if (m) {
                      citTags.push(m[1].trim());
                      const head = line.slice(0, m.index).trim();
                      if (!head) return '';
                      return /[।॥|]$/.test(head) ? head : `${head} ।`;
                    }
                    return line;
                  })
                  .filter(Boolean);
                const devLines = cleanedLines.map((l) => `<div class="vl">${escapeHtml(l)}</div>`).join('');
                const bottomCit =
                  citTags.length === 1
                    ? `<div style="margin-top:.3rem;text-align:center;font-size:.8rem;font-weight:600;color:#92400e;">।।${escapeHtml(citTags[0])}।।</div>`
                    : citTags.length > 1
                      ? `<div style="margin-top:.3rem;text-align:center;font-size:.8rem;font-weight:600;color:#92400e;">।।${escapeHtml(citTags[0])} – ${escapeHtml(citTags[citTags.length - 1])}।।</div>`
                      : '';
                const trLines = (st.linesTransliteration || []).filter(Boolean);
                const trHtml = trLines.length > 0 ? `<p class="tr">${escapeHtml(trLines.join(' '))}</p>` : '';
                const enLines = (st.linesEnglish || []).filter(Boolean);
                const enHtml = enLines.length > 0 ? `<p class="en">${escapeHtml(enLines.join(' '))}</p>` : '';
                return `<div class="sv">${devLines}${bottomCit}</div>${trHtml}${enHtml}`;
              }).join('');
              const shlokaLinkSlug = (row.slug || row.id || `${targetChapter}-shlok-${vNum}`).trim();
              return `<article id="${escapeHtml(row.id || `shloka-${vNum}`)}" class="vs"><div class="vt"><a href="${chapterCanonicalUrl}/${encodeURIComponent(shlokaLinkSlug)}" style="color:#92400e;text-decoration:none;">${escapeHtml(row.titleDevanagari || `${chName}, श्लोक ${vNum}`)}</a></div>${stanzaBlocks}</article>`;
            }).join('')}
          </section>`
            : `
          <section class="verse-body" style="font-size: 1.35rem; line-height: 2.1; color: #292524; background: linear-gradient(180deg, #fffbeb 0%, #fef9c3 100%); padding: 2rem; border-radius: 1rem; border: 1px solid #fde68a; white-space: pre-line; text-align: center;">
            ${escapeHtml(chOpeningVerse)}
          </section>`;

          dynamicRootHtml = `
        <article class="sanctuary-ssr-content" style="max-width: 860px; margin: 0 auto; padding: 2.5rem 1.25rem; font-family: 'Noto Serif Devanagari', Georgia, serif; color: #1c1917; line-height: 1.8;">
          <nav aria-label="Breadcrumb" style="margin-bottom: 1.5rem; font-size: 0.875rem;">
            <ol style="display: flex; flex-wrap: wrap; list-style: none; padding: 0; margin: 0; gap: 0.5rem; color: #b45309;">
              <li><a href="${epicRootHref}" style="color: #b45309; text-decoration: none;">महाग्रंथ पारायण</a></li>
              <li style="color: #d97706;">&rsaquo;</li>
              <li><a href="${epicBookUrl}" style="color: #b45309; text-decoration: none;">${epic.name}</a></li>
              ${parentSection ? `<li style="color: #d97706;">&rsaquo;</li><li><a href="${epicBookUrl}/${encodeURIComponent(parentSection.slug)}" style="color: #b45309; text-decoration: none;">${parentSection.name}</a></li>` : ''}
              <li style="color: #d97706;">&rsaquo;</li>
              <li><span style="color: #78716c;">${escapeHtml(chName)}</span></li>
            </ol>
          </nav>

          <header style="margin-bottom: 1.75rem; border-bottom: 2px solid #fef3c7; padding-bottom: 1.25rem;">
            <div style="display: flex; gap: 0.5rem; flex-wrap: wrap; margin-bottom: 0.75rem;">
              <span style="display: inline-block; padding: 0.25rem 0.75rem; border-radius: 9999px; font-size: 0.75rem; font-weight: 600; background-color: #fef3c7; color: #92400e;">सनातन महाग्रंथ</span>
              <span style="display: inline-block; padding: 0.25rem 0.75rem; border-radius: 9999px; font-size: 0.75rem; font-weight: 600; background-color: #f0fdf4; color: #166534;">${epic.name}</span>
            </div>
            <h1 class="sanctuary-ssr-title" style="font-size: 2rem; font-weight: 700; line-height: 1.3; color: #1c1917; margin: 0 0 0.5rem 0;">${escapeHtml(chSampleTitle)}</h1>
            <p style="font-size: 1rem; color: #78716c; margin: 0;">${chSampleTitle !== chName ? `<strong>${escapeHtml(chName)}</strong> • ` : ''}महाग्रंथ: <strong style="color: #b45309;">${epic.name}</strong> • प्रणेता: <strong>${epic.author}</strong> • कुल श्लोक: <strong>${chVerseCount}</strong></p>
          </header>

          ${buildSsrDarshanGalleryHtml(chapterVariations, `${epic.name} — ${chName}`, epic.author)}

          ${completeVersesHtml}

          <section style="margin-top: 2rem;">
            <h2 style="font-size: 1.25rem; font-weight: 600; color: #78350f; margin: 0 0 0.75rem 0;">महाग्रंथ एवं अध्याय विवरण</h2>
            <table style="width: 100%; border-collapse: collapse; font-size: 0.95rem; border: 1px solid #e7e5e4;">
              <tr style="background-color: #f5f5f4;"><td style="padding: 0.75rem; border: 1px solid #e7e5e4; font-weight: 600;">अध्याय नाम (Chapter)</td><td style="padding: 0.75rem; border: 1px solid #e7e5e4;">${escapeHtml(chName)}</td></tr>
              <tr><td style="padding: 0.75rem; border: 1px solid #e7e5e4; font-weight: 600;">महाग्रंथ (Epic)</td><td style="padding: 0.75rem; border: 1px solid #e7e5e4;"><a href="${epicBookUrl}" style="color: #b45309; text-decoration: underline;">${epic.name}</a></td></tr>
              <tr style="background-color: #f5f5f4;"><td style="padding: 0.75rem; border: 1px solid #e7e5e4; font-weight: 600;">प्रणेता (Sage/Author)</td><td style="padding: 0.75rem; border: 1px solid #e7e5e4;">${epic.author}</td></tr>
              <tr><td style="padding: 0.75rem; border: 1px solid #e7e5e4; font-weight: 600;">कुल श्लोक संख्या</td><td style="padding: 0.75rem; border: 1px solid #e7e5e4;">${chVerseCount} श्लोक</td></tr>
            </table>
          </section>

          ${(prevCh || nextCh || parentSection) ? `
          <nav aria-label="Chapter Navigation" style="margin-top: 1.5rem; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.75rem; padding: 1rem; background: #fffbeb; border: 1px solid #fde68a; border-radius: 0.75rem;">
            ${prevCh ? `<a href="${canonicalBaseDomain}/grantha/${encodeURIComponent(qGrantha)}/${encodeURIComponent(prevCh.id)}" style="color: #b45309; font-weight: 600; text-decoration: none;"><div>&larr; ${escapeHtml(prevCh.sampleTitle || prevCh.chapterName)}</div><div style="font-size: 0.78rem; color: #78716c; font-weight: 400;">${escapeHtml(prevCh.chapterName)}</div></a>` : '<span></span>'}
            ${parentSection ? `<a href="${canonicalBaseDomain}/grantha/${encodeURIComponent(qGrantha)}/${encodeURIComponent(parentSection.slug)}" style="color: #78350f; font-weight: 700; text-decoration: underline;">${parentSection.name} सूचकांक</a>` : ''}
            ${nextCh ? `<a href="${canonicalBaseDomain}/grantha/${encodeURIComponent(qGrantha)}/${encodeURIComponent(nextCh.id)}" style="color: #b45309; font-weight: 600; text-decoration: none; text-align: right;"><div>${escapeHtml(nextCh.sampleTitle || nextCh.chapterName)} &rarr;</div><div style="font-size: 0.78rem; color: #78716c; font-weight: 400;">${escapeHtml(nextCh.chapterName)}</div></a>` : '<span></span>'}
          </nav>` : ''}
          ${siblingChapters.length > 0 ? `
          <section style="margin-top: 1.5rem; padding: 1.25rem; background: #fff; border: 1px solid #e7e5e4; border-radius: 0.75rem;">
            <h2 style="font-size: 1.1rem; font-weight: 600; color: #78350f; margin: 0 0 0.75rem 0;">${epic.name} — समीपवर्ती ${parentSection ? `${parentSection.name} ` : ''}अध्याय</h2>
            <ul style="list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 0.5rem;">
              ${siblingChapters.map((sc) => {
            const scSample = sc.sampleTitle || sc.chapterName;
            return `<li><a href="${canonicalBaseDomain}/grantha/${encodeURIComponent(qGrantha)}/${encodeURIComponent(sc.id)}" style="display: block; padding: 0.5rem 0.75rem; background: #fafaf9; border: 1px solid #e7e5e4; border-radius: 0.45rem; color: #78350f; text-decoration: none; font-size: 0.9rem;"><strong style="color: #1c1917; display: block;">${escapeHtml(scSample)}</strong><span style="font-size: 0.78rem; color: #78716c;">${escapeHtml(sc.chapterName)}</span></a></li>`;
          }).join('')}
            </ul>
          </section>` : ''}
          <section style="margin-top: 2rem; padding: 1.5rem; background-color: #fafaf9; border-radius: 0.75rem; border: 1px solid #e7e5e4;">
            <h2 style="font-size: 1.25rem; font-weight: 600; color: #44403c; margin: 0 0 1rem 0;">महाग्रंथ पारायण नेविगेशन</h2>
            <ul style="list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 0.75rem;">
              <li><a href="${epicBookUrl}" style="color: #b45309; text-decoration: none; display: block; padding: 0.5rem 0.75rem; background: #fff; border: 1px solid #e7e5e4; border-radius: 0.5rem;">📜 ${epic.name} के समस्त अध्याय &rarr;</a></li>
              <li><a href="${epicRootHref}" style="color: #b45309; text-decoration: none; display: block; padding: 0.5rem 0.75rem; background: #fff; border: 1px solid #e7e5e4; border-radius: 0.5rem;">🏛️ ५ अमर सनातन महाकाव्य &rarr;</a></li>
              <li><a href="${canonicalBaseDomain}/padavali" style="color: #b45309; text-decoration: none; display: block; padding: 0.5rem 0.75rem; background: #fff; border: 1px solid #e7e5e4; border-radius: 0.5rem;">🌸 ११,९५९+ रसिक वाणी पद (Bhav) &rarr;</a></li>
              <li><a href="${canonicalBaseDomain}/" style="color: #b45309; text-decoration: none; display: block; padding: 0.5rem 0.75rem; background: #fff; border: 1px solid #e7e5e4; border-radius: 0.5rem;">📿 वृन्दावन दैनिक स्मरण व पंचांग &rarr;</a></li>
            </ul>
          </section>

          <footer style="margin-top: 2.5rem; padding-top: 1.25rem; border-top: 1px solid #e7e5e4; font-size: 0.875rem; color: #a8a29e; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem;">
            <span>वृन्दोपनिषद् 2.0 • Digital Sanctuary for Sanatan Mahagranth Parayana</span>
            <a href="${canonicalUrl}" style="color: #b45309; text-decoration: underline;">अखंड स्वाध्याय व पारायण</a>
          </footer>
        </article>
      `;
        }
      }
    } else {
      const epicChapters = await loadEpicChapterList(qGrantha, undefined, request.url, context.env);
      const totalEpicVerses = epicChapters.reduce((s, c) => s + (c.verseCount || 0), 0);
      const epicRootHref = isBhavHost ? `${canonicalBaseDomain}/granthas` : `${canonicalBaseDomain}/`;
      const epicVariations = getEpicChapterVariations(qGrantha, epic.name, epic.author, 4);
      if (epicVariations[0]) {
        customOgImage = toBhavAssetUrl(epicVariations[0].src, canonicalBaseDomain);
        customOgImageWidth = epicVariations[0].width || 1254;
        customOgImageHeight = epicVariations[0].height || 1254;
        customOgImageAlt = `${epic.name} (${epic.author}) — सनातन महाग्रंथ दर्शन`;
      }
      title = `${epic.name} (${epic.author}) • संपूर्ण ${epicChapters.length} अध्याय व मूल पारायण | वृन्दोपनिषद् 2.0 (Vrindopnishad)`;
      description = `${epic.desc}। कुल ${epicChapters.length} अध्याय व ${totalEpicVerses.toLocaleString('en-US')} श्लोक। प्रणेता: ${epic.author}। वृन्दोपनिषद् 2.0`;
      canonicalUrl = `${canonicalBaseDomain}/grantha/${encodeURIComponent(qGrantha)}`;

      entitySchema = {
        '@type': 'Book',
        '@id': `${canonicalUrl}#book`,
        'name': epic.name,
        'author': { '@type': 'Person', 'name': epic.author },
        'description': epic.desc,
        'image': buildSchemaImageObjects(epicVariations, canonicalBaseDomain, epic.name, epic.author),
      };
      extraSchemas.push({
        '@type': 'BreadcrumbList',
        '@id': `${canonicalUrl}#breadcrumb`,
        'itemListElement': [
          { '@type': 'ListItem', 'position': 1, 'name': 'महाग्रंथ पारायण', 'item': epicRootHref },
          { '@type': 'ListItem', 'position': 2, 'name': epic.name, 'item': canonicalUrl },
        ],
      });
      dynamicRootHtml = `
        <article class="sanctuary-ssr-content" style="max-width: 960px; margin: 0 auto; padding: 2.5rem 1.25rem; font-family: 'Noto Serif Devanagari', Georgia, serif; color: #1c1917; line-height: 1.8;">
          <nav aria-label="Breadcrumb" style="margin-bottom: 1.5rem; font-size: 0.875rem;">
            <a href="${epicRootHref}" style="color: #b45309; text-decoration: none;">महाग्रंथ पारायण</a> &rsaquo;
            <span style="color: #78716c;">${epic.name}</span>
          </nav>
          <header style="margin-bottom: 2rem; border-bottom: 2px solid #fef3c7; padding-bottom: 1.5rem;">
            <h1 class="sanctuary-ssr-title" style="font-size: 2.25rem; font-weight: 700; color: #1c1917; margin: 0 0 0.5rem 0;">${epic.name}</h1>
            <p style="font-size: 1rem; color: #78716c; margin: 0;">${epic.desc} • कुल ${epicChapters.length} अध्याय • ${totalEpicVerses.toLocaleString('en-US')} श्लोक • प्रणेता: <strong>${epic.author}</strong></p>
          </header>
          ${buildSsrDarshanGalleryHtml(epicVariations, epic.name, epic.author)}
          ${epicSections.length > 0 ? `
          <section style="margin-bottom: 2rem;">
            <h2 style="font-size: 1.3rem; font-weight: 700; color: #78350f; margin: 0 0 1rem 0;">प्रमुख स्कन्ध / काण्ड सूचकांक</h2>
            <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 0.75rem;">
              ${epicSections.map((sec) => {
        const cnt = epicChapters.filter((c) => c.id.startsWith(`${sec.slug}-`)).length;
        return `<a href="${canonicalBaseDomain}/grantha/${encodeURIComponent(qGrantha)}/${encodeURIComponent(sec.slug)}" style="display: block; padding: 0.85rem 1rem; background: #fffbeb; border: 1px solid #fde68a; border-radius: 0.65rem; color: #78350f; text-decoration: none;">
                  <div style="font-weight: 700; font-size: 1rem;">${sec.name}</div>
                  <div style="font-size: 0.85rem; color: #78716c;">${sec.subtitle} (${cnt} ${sec.unitPlural})</div>
                </a>`;
      }).join('')}
            </div>
          </section>` : ''}
          <section>
            <h2 style="font-size: 1.3rem; font-weight: 700; color: #78350f; margin: 0 0 1rem 0;">समस्त ${epicChapters.length} अध्याय व सर्ग पारायण सूची</h2>
            <ul style="list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 0.6rem;">
              ${epicChapters.map((c) => {
        const cSample = c.sampleTitle || c.chapterName;
        return `
                <li>
                  <a href="${canonicalBaseDomain}/grantha/${encodeURIComponent(qGrantha)}/${encodeURIComponent(c.id)}" style="display: block; padding: 0.65rem 0.85rem; background: #fafaf9; border: 1px solid #e7e5e4; border-radius: 0.5rem; color: #78350f; text-decoration: none; font-size: 0.92rem;">
                    <strong style="color: #1c1917; display: block;">${cSample}</strong>
                    <span style="color: #78716c; font-size: 0.8rem;">${c.chapterName} • ${c.verseCount} श्लोक</span>
                  </a>
                </li>
              `;
      }).join('')}
            </ul>
          </section>
        </article>
      `;
    }
  } else if (qGrantha && (getGranthasMap().has(qGrantha) || getGranthasMap().has(decodeURIComponent(qGrantha).trim()))) {
    const g = getGranthasMap().get(qGrantha) || getGranthasMap().get(decodeURIComponent(qGrantha).trim())!;
    title = `${g.name} (${g.author || 'रसिक संत'}) | संपूर्ण मूल पाठ, पद संग्रह व व्याख्या • वृन्दोपनिषद्`;
    const granthaId = g.id || qGrantha;
    const granthaMetaCount = await loadGranthaCrawlMeta(granthaId, request.url, context.env);
    const PAGE_SIZE = 100;
    const totalGranthaPadas = granthaMetaCount.total;
    const totalGranthaPages = Math.max(1, Math.ceil(totalGranthaPadas / PAGE_SIZE));
    if (isPaginatedGrantha && granthaPageNum > totalGranthaPages) {
      return notFoundResponse('ग्रंथ पृष्ठ उपलब्ध नहीं है (Page Not Found)');
    }
    const currentGranthaPage = isPaginatedGrantha ? granthaPageNum : 1;
    const pagedGranthaPadas = totalGranthaPadas > 0
      ? await loadGranthaCrawlPage(granthaId, currentGranthaPage, request.url, context.env)
      : [];
    const firstPageSampleList = currentGranthaPage === 1 || totalGranthaPadas === 0
      ? pagedGranthaPadas
      : await loadGranthaCrawlPage(granthaId, 1, request.url, context.env);
    const granthaBaseUrl = `${bhavCanonicalDomain}/grantha/${encodeURIComponent(granthaId)}`;
    if (currentGranthaPage > 1) {
      prevLinkUrl = currentGranthaPage === 2 ? granthaBaseUrl : `${granthaBaseUrl}/page/${currentGranthaPage - 1}`;
    }
    if (currentGranthaPage < totalGranthaPages) {
      nextLinkUrl = `${granthaBaseUrl}/page/${currentGranthaPage + 1}`;
    }
    if (!isPaginatedGrantha && getPrerenderedGranthaIds().has(granthaId)) {
      hasPrerenderedStaticRoot = true;
    }

    const firstGranthaSample = firstPageSampleList[0] ? cleanPadAnchorTitle(firstPageSampleList[0][1]) : '';
    const granthaPortraitRel = g.author ? getSaintPortrait({ name: g.author }) : '/assets/temples/radha-vallabh.webp';
    const granthaVariations = resolveDarshanVariations(
      {
        granthaId,
        category: g.category || 'रसिक वाणी',
        author: g.author,
        subtitle: g.name,
        textSnippet: g.description || firstGranthaSample,
        verseSeed: `grantha:${granthaId}`,
      },
      4
    );
    customOgImage = toBhavAssetUrl(granthaVariations[0]?.src || granthaPortraitRel, bhavCanonicalDomain);
    customOgImageWidth = granthaVariations[0]?.width || 1254;
    customOgImageHeight = granthaVariations[0]?.height || 1254;
    customOgImageAlt = `${g.name}${g.author ? ` (${g.author})` : ''} — श्री वृन्दावन पावन ग्रंथ दर्शन चित्र`;
    title = `${g.name}${currentGranthaPage > 1 ? ` (पृष्ठ ${currentGranthaPage})` : ''}${g.author ? ` — ${g.author}` : ''} | ${totalGranthaPadas} पद मूल पाठ व भावार्थ • वृन्दोपनिषद्`;
    description = `पावन वाणी ग्रंथ ${g.name} का संपूर्ण मूल पाठ व ${totalGranthaPadas} पद संग्रह${firstGranthaSample ? ` (प्रथम पद: «${firstGranthaSample}»)` : ''}। रचयिता: ${g.author || 'रसिक संत'}। सरल हिंदी भावार्थ सहित।`;
    canonicalUrl = currentGranthaPage > 1 ? `${granthaBaseUrl}/page/${currentGranthaPage}` : granthaBaseUrl;

    entitySchema = {
      '@type': 'Book',
      '@id': `${canonicalUrl}#book`,
      'name': g.name,
      'image': buildSchemaImageObjects(granthaVariations, bhavCanonicalDomain, g.name, g.author),
      ...(g.author ? { 'author': { '@type': 'Person', 'name': g.author } } : {}),
      'description': g.description || description,
      ...(granthaId === 'hit-chaurasi' ? {
        'audio': [
          {
            '@type': 'AudioObject',
            'name': 'श्री हित चौरासी मंगलाचरण एवं परिचय (Intro)',
            'contentUrl': `${canonicalBaseDomain}/audio/hit-chaurasi/SHCJ0.mp3`,
            'encodingFormat': 'audio/mpeg',
            'inLanguage': 'hi',
          },
          {
            '@type': 'AudioObject',
            'name': 'श्री हित चौरासी फलश्रुति एवं समापन (Outro)',
            'contentUrl': `${canonicalBaseDomain}/audio/hit-chaurasi/SHCJ85.mp3`,
            'encodingFormat': 'audio/mpeg',
            'inLanguage': 'hi',
          },
        ],
      } : {}),
    };

    const granthaPaginationHtml = totalGranthaPages > 1 ? `
      <nav aria-label="Pagination" style="margin-top: 1.5rem; display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center;">
        ${prevLinkUrl ? `<a href="${prevLinkUrl}" style="padding: 0.4rem 0.85rem; background: #fef3c7; color: #92400e; border-radius: 0.5rem; text-decoration: none; font-weight: 600;">&larr; पिछला पृष्ठ</a>` : ''}
        <span style="font-size: 0.9rem; color: #78716c;">पृष्ठ ${currentGranthaPage} / ${totalGranthaPages} (कुल ${totalGranthaPadas} पद)</span>
        ${nextLinkUrl ? `<a href="${nextLinkUrl}" style="padding: 0.4rem 0.85rem; background: #fef3c7; color: #92400e; border-radius: 0.5rem; text-decoration: none; font-weight: 600;">अगला पृष्ठ &rarr;</a>` : ''}
      </nav>
    ` : '';

    dynamicRootHtml = `
      <article class="sanctuary-ssr-content" style="max-width: 820px; margin: 0 auto; padding: 2.5rem 1.25rem; font-family: 'Noto Serif Devanagari', serif;">
        <nav style="margin-bottom: 1.5rem; font-size: 0.875rem; color: #b45309;">
          <a href="/" style="color: #b45309; text-decoration: none;">वृन्दोपनिषद् 2.0</a> &rsaquo; <a href="/rasik-vani-granthas-list" style="color: #b45309; text-decoration: none;">पावन ग्रंथ संग्रह</a> &rsaquo; <span>${g.name}</span>
        </nav>
        <header style="margin-bottom: 2rem; display: flex; align-items: center; gap: 1rem;">
          <img src="${granthaPortraitRel}" alt="${g.name}${g.author ? ` — ${g.author}` : ''} पावन ग्रंथ चित्र" width="60" height="60" style="width: 60px; height: 60px; border-radius: 0.75rem; object-fit: cover; object-position: top; flex-shrink: 0; border: 1px solid #fde68a;" />
          <div>
            <span style="display: inline-block; padding: 0.25rem 0.75rem; border-radius: 9999px; font-size: 0.75rem; font-weight: 600; background-color: #fef3c7; color: #92400e; margin-bottom: 0.5rem;">पावन वाणी ग्रंथ</span>
            <h1 style="font-size: 2rem; font-weight: 700; line-height: 1.3; color: #1c1917; margin: 0 0 0.35rem 0;">${g.name}</h1>
            <p style="font-size: 0.95rem; color: #78716c; margin: 0;">रचयिता: ${g.author || 'रसिक संत'} • कुल ${totalGranthaPadas} पद • नित्य स्वाध्याय व अनुशीलन</p>
          </div>
        </header>
        <p style="font-size: 1.1rem; line-height: 1.8; color: #44403c; margin-bottom: 1.25rem;">${description}</p>
        ${buildSsrDarshanGalleryHtml(granthaVariations, g.name, g.author)}

        <!-- Grantha Pada Directory (Spidering Discovery Mesh) -->
        ${pagedGranthaPadas.length > 0 ? `
        <section style="margin-top: 2rem; background: #ffffff; padding: 1.25rem; border: 1px solid #fde68a; border-radius: 0.75rem; box-shadow: 0 2px 8px rgba(217, 119, 6, 0.05);">
          <h2 style="font-size: 1.25rem; font-weight: 600; color: #78350f; margin: 0 0 1rem 0;">📖 ${g.name} के समस्त पावन पद (कुल ${totalGranthaPadas} पद)</h2>
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 0.75rem;">
            ${pagedGranthaPadas.map(([pSlug, pTitle]) => `
              <a href="/pad/${encodeURIComponent(pSlug)}" style="display: block; padding: 0.75rem 1rem; background: #fffbeb; border: 1px solid #fef3c7; border-radius: 0.5rem; color: #1c1917; text-decoration: none; font-size: 0.95rem; font-weight: 500;">
                <strong style="color: #78350f; display: block;">${cleanPadAnchorTitle(pTitle)} &rarr;</strong>
                <span style="font-size: 0.78rem; color: #78716c;">${g.name} • मूल पाठ व भावार्थ</span>
              </a>
            `).join('')}
          </div>
          ${granthaPaginationHtml}
        </section>
        ` : ''}

        <!-- FAQ Rich Snippets -->
        <section style="margin-top: 2rem; background-color: #fffbeb; border: 1px solid #fef3c7; border-radius: 0.75rem; padding: 1.25rem;">
          <h2 style="font-size: 1.25rem; font-weight: 600; color: #92400e; margin: 0 0 1rem 0;">अक्सर पूछे जाने वाले प्रश्न (FAQ)</h2>
          <details open style="margin-bottom: 0.75rem; padding: 0.75rem; background-color: #ffffff; border-radius: 0.5rem; border: 1px solid #fef3c7;">
            <summary style="font-weight: 600; color: #78350f; cursor: pointer;">${g.name} के रचयिता कौन हैं?</summary>
            <p style="margin: 0.5rem 0 0 0; color: #44403c; font-size: 0.95rem;">${g.name} के रचयिता <strong>${g.author || 'रसिक संत'}</strong> जी हैं।</p>
          </details>
          <details open style="padding: 0.75rem; background-color: #ffffff; border-radius: 0.5rem; border: 1px solid #fef3c7;">
            <summary style="font-weight: 600; color: #78350f; cursor: pointer;">${g.name} में कुल कितने पद हैं?</summary>
            <p style="margin: 0.5rem 0 0 0; color: #44403c; font-size: 0.95rem;">इस पावन ग्रंथ में कुल <strong>${totalGranthaPadas || 'अनेक'}</strong> पद संकलित हैं।</p>
          </details>
        </section>

        <!-- Cross-Linking Navigation -->
        <section style="margin-top: 2rem; padding: 1.25rem; background-color: #fafaf9; border-radius: 0.75rem; border: 1px solid #e7e5e4;">
          <h2 style="font-size: 1.25rem; font-weight: 600; color: #44403c; margin: 0 0 1rem 0;">संबंधित पावन ग्रंथ एवं स्वाध्याय</h2>
          <ul style="list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 0.75rem;">
            <li><a href="/rasik-vani-granthas-list" style="color: #b45309; text-decoration: none; display: block; padding: 0.5rem 0.75rem; background: #fff; border: 1px solid #e7e5e4; border-radius: 0.5rem;">📖 प्रमुख रसिक वाणी ग्रंथ &rarr;</a></li>
            <li><a href="/rasik-saints-of-vrindavan" style="color: #b45309; text-decoration: none; display: block; padding: 0.5rem 0.75rem; background: #fff; border: 1px solid #e7e5e4; border-radius: 0.5rem;">🌸 १३१ रसिक संत परंपरा &rarr;</a></li>
            <li><a href="/padavali" style="color: #b45309; text-decoration: none; display: block; padding: 0.5rem 0.75rem; background: #fff; border: 1px solid #e7e5e4; border-radius: 0.5rem;">📜 ४४,०००+ समस्त पावन पद &rarr;</a></li>
            <li><a href="/" style="color: #b45309; text-decoration: none; display: block; padding: 0.5rem 0.75rem; background: #fff; border: 1px solid #e7e5e4; border-radius: 0.5rem;">📿 नित्य सेवा व अष्टयाम स्मरण &rarr;</a></li>
          </ul>
        </section>

        <!-- Footer Colophon -->
        <footer style="margin-top: 2.5rem; padding-top: 1.25rem; border-top: 1px solid #e7e5e4; font-size: 0.875rem; color: #a8a29e; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem;">
          <span>वृन्दोपनिषद् 2.0 • Digital Sanctuary for Sacred Grantha</span>
          <a href="${canonicalUrl}" style="color: #b45309; text-decoration: underline;">ग्रंथ मूल पाठ</a>
        </footer>
      </article>
    `;
  } else if (qGrantha) {
    const formatted = formatSlug(qGrantha);
    const granthaMetaCount = await loadGranthaCrawlMeta(qGrantha, request.url, context.env);
    const granthaPadas: [string, string][] = granthaMetaCount.total > 0
      ? await loadGranthaCrawlPage(qGrantha, 1, request.url, context.env)
      : [];
    if (granthaPadas.length === 0) {
      const lowerGrantha = safeDecodeURIComponent(qGrantha).trim().toLowerCase();
      const baseGrantha = lowerGrantha.replace(/-\d+$/, '');
      const directPadHit = await resolveAnyPadBySlug(lowerGrantha, request.url, context.env);
      if (directPadHit) {
        return buildCachedRedirect(
          `${canonicalBaseDomain}/pad/${encodeURIComponent(directPadHit.slug)}`,
          301
        );
      }
      const targetGrantha =
        GRANTHA_ALIASES[lowerGrantha] ||
        GRANTHA_ALIASES[baseGrantha] ||
        (getGranthasMap().has(baseGrantha) ? baseGrantha : null);
      if (targetGrantha) {
        return buildCachedRedirect(
          `${canonicalBaseDomain}/grantha/${encodeURIComponent(targetGrantha)}`,
          301
        );
      }
      return notFoundResponse('यह पावन ग्रंथ उपलब्ध नहीं है (Grantha Not Found)');
    }
    title = `${formatted} • संपूर्ण ग्रंथ संग्रह | वृन्दोपनिषद् 2.0 (Vrindopnishad)`;
    description = `${formatted} के समस्त पावन पदों व श्लोकों का संग्रह। वृन्दोपनिषद् 2.0`;
    canonicalUrl = `${canonicalBaseDomain}/grantha/${encodeURIComponent(qGrantha)}`;
    if (granthaPadas.length > 0) {
      dynamicRootHtml = `
      <article class="sanctuary-ssr-content" style="max-width: 820px; margin: 0 auto; padding: 2.5rem 1.25rem; font-family: 'Noto Serif Devanagari', serif;">
        <nav style="margin-bottom: 1.5rem; font-size: 0.875rem; color: #b45309;">
          <a href="/" style="color: #b45309; text-decoration: none;">वृन्दोपनिषद् 2.0</a> &rsaquo; <span>${formatted}</span>
        </nav>
        <header style="margin-bottom: 2rem;">
          <h1 style="font-size: 2rem; font-weight: 700; color: #1c1917;">${formatted}</h1>
          <p style="font-size: 0.95rem; color: #78716c;">${description}</p>
        </header>
        <section style="margin-top: 2rem; background: #ffffff; padding: 1.25rem; border: 1px solid #fde68a; border-radius: 0.75rem;">
          <h2 style="font-size: 1.25rem; font-weight: 600; color: #78350f; margin: 0 0 1rem 0;">📖 ${formatted} के पद (${granthaPadas.length} पद)</h2>
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 0.75rem;">
            ${granthaPadas.map(([pSlug, pTitle]) => `
              <a href="/pad/${encodeURIComponent(pSlug)}" style="display: block; padding: 0.75rem 1rem; background: #fffbeb; border: 1px solid #fef3c7; border-radius: 0.5rem; color: #1c1917; text-decoration: none; font-size: 0.95rem; font-weight: 500;">
                ${pTitle} &rarr;
              </a>
            `).join('')}
          </div>
        </section>
      </article>
      `;
    }
  } else if (pathname === '/rasik-saints-of-vrindavan') {
    title = 'श्री धाम वृन्दावन के प्रमुख रसिक संत मंडल एवं वाणी परंपरा | वृन्दोपनिषद् 2.0 (Vrindopnishad)';
    description = 'श्री स्वामी हरिदास, श्री हित हरिवंश महाप्रभु, श्री व्यास जी, रसखान, मीराबाई सहित १३१ प्रामाणिक रसिक संतों का पावन जीवन चरित्र, संप्रदाय एवं अमृत वाणी संग्रह।';
    canonicalUrl = `${canonicalBaseDomain}/rasik-saints-of-vrindavan`;
    entitySchema = {
      '@type': 'ItemList',
      '@id': `${canonicalUrl}#itemlist`,
      'name': 'श्री धाम वृन्दावन के प्रमुख रसिक संत',
      'description': description,
      'itemListElement': saintsList.slice(0, 20).map((s, idx) => ({
        '@type': 'ListItem',
        'position': idx + 1,
        'name': s.name,
        'url': `${canonicalBaseDomain}/sant/${s.slug || s.id}`,
      })),
    };
    dynamicRootHtml = `
      <article class="sanctuary-ssr-content" style="max-width: 860px; margin: 0 auto; padding: 2.5rem 1.25rem; font-family: 'Noto Serif Devanagari', serif; line-height: 1.8;">
        <header style="margin-bottom: 2rem; border-bottom: 2px solid #fef3c7; padding-bottom: 1.5rem;">
          <span style="display: inline-block; padding: 0.25rem 0.75rem; border-radius: 9999px; font-size: 0.75rem; font-weight: 600; background-color: #fef3c7; color: #92400e; margin-bottom: 0.75rem;">रसिक संत परंपरा</span>
          <h1 style="font-size: 2.25rem; font-weight: 700; color: #1c1917; margin: 0 0 0.5rem 0;">श्री धाम वृन्दावन के प्रमुख रसिक संत मंडल</h1>
          <p style="font-size: 1.05rem; color: #78716c; margin: 0;">१३१ प्रामाणिक रसिक संतों की जीवन गाथा, निकुंज उपासना एवं पावन वाणी संग्रह</p>
        </header>
        <section style="margin-bottom: 2rem;">
          <p style="font-size: 1.1rem; line-height: 1.9; color: #44403c;">
            श्री धाम वृन्दावन की पावन भूमि अनादि काल से रसिक संतों की साधना स्थली रही है। स्वामी हरिदास जी, श्री हित हरिवंश महाप्रभु, श्री व्यास जी, भक्त नागरीदास, रसखान, सूरदास एवं मीराबाई जैसे परम भगवदीयों ने प्रिया-प्रियतम के अनन्य निकुंज रस का जो गान किया है, वही वृन्दोपनिषद् की आत्मा है।
          </p>
        </section>
        <section style="display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 1rem;">
          ${saintsList.slice(0, 15).map(s => `
            <div style="padding: 1.25rem; background: #fff; border: 1px solid #fde68a; border-radius: 0.75rem; box-shadow: 0 2px 8px rgba(217, 119, 6, 0.05);">
              <h3 style="margin: 0 0 0.5rem 0; font-size: 1.15rem; color: #78350f;"><a href="/sant/${s.slug || s.id}" style="color: #b45309; text-decoration: none;">${s.name}</a></h3>
              <p style="margin: 0; font-size: 0.9rem; color: #78716c;">${s.tradition ? `संप्रदाय: ${s.tradition}` : 'रसिक वाणी संत'}</p>
            </div>
          `).join('')}
        </section>
      </article>
    `;
  } else if (pathname === '/vrindavan-ashtayama-seva-darshan-timings') {
    title = 'श्री धाम वृन्दावन अष्टयाम सेवा व दर्शन समय-सारिणी (Ashtayama Seva Timings) | वृन्दोपनिषद् 2.0 (Vrindopnishad)';
    description = 'श्री धाम वृन्दावन के समस्त आठों प्रहर (मंगला, श्रृंगार, ग्वाल, राजभोग, उत्थापन, भोग, संध्या, शयन) की नित्य अष्टयाम सेवा, मंदिर दर्शन समय व लीला चिंतन।';
    canonicalUrl = `${canonicalBaseDomain}/vrindavan-ashtayama-seva-darshan-timings`;
    dynamicRootHtml = `
      <article class="sanctuary-ssr-content" style="max-width: 860px; margin: 0 auto; padding: 2.5rem 1.25rem; font-family: 'Noto Serif Devanagari', serif; line-height: 1.8;">
        <header style="margin-bottom: 2rem; border-bottom: 2px solid #fef3c7; padding-bottom: 1.5rem;">
          <span style="display: inline-block; padding: 0.25rem 0.75rem; border-radius: 9999px; font-size: 0.75rem; font-weight: 600; background-color: #fef3c7; color: #92400e; margin-bottom: 0.75rem;">नित्य अष्टयाम सेवा चक्र</span>
          <h1 style="font-size: 2.25rem; font-weight: 700; color: #1c1917; margin: 0 0 0.5rem 0;">श्री धाम वृन्दावन अष्टयाम सेवा व दर्शन समय-सारिणी</h1>
          <p style="font-size: 1.05rem; color: #78716c; margin: 0;">आठों प्रहर की दिव्य निकुंज लीला, राग-सेवा एवं बांके बिहारी व राधावल्लभ लाल दर्शन समय</p>
        </header>
        <section style="margin-bottom: 2rem;">
          <table style="width: 100%; border-collapse: collapse; font-size: 0.95rem; border: 1px solid #e7e5e4;">
            <tr style="background: #fef3c7; color: #92400e;"><th style="padding: 0.75rem; border: 1px solid #e7e5e4;">प्रहर (Phase)</th><th style="padding: 0.75rem; border: 1px solid #e7e5e4;">समय (Timings)</th><th style="padding: 0.75rem; border: 1px solid #e7e5e4;">सेवा व भाव</th></tr>
            <tr><td style="padding: 0.75rem; border: 1px solid #e7e5e4; font-weight: 600;">मंगला (Mangala)</td><td style="padding: 0.75rem; border: 1px solid #e7e5e4;">०३:३० - ०६:०० AM</td><td style="padding: 0.75rem; border: 1px solid #e7e5e4;">जागरण, मंगला आरती व मधुर राग गान</td></tr>
            <tr style="background: #fafaf9;"><td style="padding: 0.75rem; border: 1px solid #e7e5e4; font-weight: 600;">श्रृंगार (Shringar)</td><td style="padding: 0.75rem; border: 1px solid #e7e5e4;">०६:०० - ०८:३० AM</td><td style="padding: 0.75rem; border: 1px solid #e7e5e4;">दंतधावन, स्नान व दिव्य आभूषण श्रृंगार</td></tr>
            <tr><td style="padding: 0.75rem; border: 1px solid #e7e5e4; font-weight: 600;">ग्वाल (Gwal)</td><td style="padding: 0.75rem; border: 1px solid #e7e5e4;">०८:३० - १०:३० AM</td><td style="padding: 0.75rem; border: 1px solid #e7e5e4;">गौचारण लीला व सखा भाव विनोद</td></tr>
            <tr style="background: #fafaf9;"><td style="padding: 0.75rem; border: 1px solid #e7e5e4; font-weight: 600;">राजभोग (Rajbhog)</td><td style="padding: 0.75rem; border: 1px solid #e7e5e4;">१०:३० AM - ०३:३० PM</td><td style="padding: 0.75rem; border: 1px solid #e7e5e4;">छप्पन भोग अर्पण, राजभोग आरती व निकुंज विश्राम</td></tr>
            <tr><td style="padding: 0.75rem; border: 1px solid #e7e5e4; font-weight: 600;">उत्थापन (Utthapan)</td><td style="padding: 0.75rem; border: 1px solid #e7e5e4;">०३:३० - ०५:०० PM</td><td style="padding: 0.75rem; border: 1px solid #e7e5e4;">विश्रामोपरांत जागरण व शीतल भोग</td></tr>
            <tr style="background: #fafaf9;"><td style="padding: 0.75rem; border: 1px solid #e7e5e4; font-weight: 600;">भोग (Bhog)</td><td style="padding: 0.75rem; border: 1px solid #e7e5e4;">०५:०० - ०७:०० PM</td><td style="padding: 0.75rem; border: 1px solid #e7e5e4;">सायंकालीन मिष्ठान्न व फल भोग</td></tr>
            <tr><td style="padding: 0.75rem; border: 1px solid #e7e5e4; font-weight: 600;">संध्या आरती (Sandhya)</td><td style="padding: 0.75rem; border: 1px solid #e7e5e4;">०७:०० - ०८:३० PM</td><td style="padding: 0.75rem; border: 1px solid #e7e5e4;">दीपदान, संध्या आरती व युगल वंदना</td></tr>
            <tr style="background: #fafaf9;"><td style="padding: 0.75rem; border: 1px solid #e7e5e4; font-weight: 600;">शयन (Shayan)</td><td style="padding: 0.75rem; border: 1px solid #e7e5e4;">०८:३० - ११:०० PM</td><td style="padding: 0.75rem; border: 1px solid #e7e5e4;">शयन आरती, पान बीड़ा सेवा व रास विलास</td></tr>
          </table>
        </section>
      </article>
    `;
  } else if (pathname === '/rasik-vani-granthas-list') {
    title = 'श्री वृन्दावन रसिक वाणी ग्रंथ सूची (Hit Chaurasi, Kelimal, Radha Sudha Nidhi) | वृन्दोपनिषद् 2.0 (Vrindopnishad)';
    description = 'श्री हित चौरासी, श्री केलिमाल, श्री राधा सुधा निधि, सूरसागर, बयालीस लीला सहित समस्त २४ प्रामाणिक रसिक वाणी ग्रंथों की सम्पूर्ण सूची एवं ११,९५९ पदों का मूल पाठ।';
    canonicalUrl = `${canonicalBaseDomain}/rasik-vani-granthas-list`;
    entitySchema = {
      '@type': 'ItemList',
      '@id': `${canonicalUrl}#itemlist`,
      'name': 'श्री वृन्दावन रसिक वाणी ग्रंथ',
      'description': description,
      'itemListElement': granthasList.filter(g => !EPICS_META[g.id]).map((g, idx) => ({
        '@type': 'ListItem',
        'position': idx + 1,
        'name': g.name,
        'url': `${canonicalBaseDomain}/grantha/${g.id}`,
      })),
    };
    dynamicRootHtml = `
      <article class="sanctuary-ssr-content" style="max-width: 860px; margin: 0 auto; padding: 2.5rem 1.25rem; font-family: 'Noto Serif Devanagari', serif; line-height: 1.8;">
        <header style="margin-bottom: 2rem; border-bottom: 2px solid #fef3c7; padding-bottom: 1.5rem;">
          <span style="display: inline-block; padding: 0.25rem 0.75rem; border-radius: 9999px; font-size: 0.75rem; font-weight: 600; background-color: #fef3c7; color: #92400e; margin-bottom: 0.75rem;">पावन साहित्य भंडार</span>
          <h1 style="font-size: 2.25rem; font-weight: 700; color: #1c1917; margin: 0 0 0.5rem 0;">श्री वृन्दावन रसिक वाणी प्रामाणिक ग्रंथ सूची</h1>
          <p style="font-size: 1.05rem; color: #78716c; margin: 0;">२४ मूल प्रामाणिक वाणी ग्रंथ, ११,९५९ निकुंज रस पद एवं शास्त्रीय भावार्थ</p>
        </header>
        <section style="display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 1rem;">
          ${granthasList.filter(g => !EPICS_META[g.id]).map(g => `
            <div style="padding: 1.25rem; background: #fff; border: 1px solid #fde68a; border-radius: 0.75rem; box-shadow: 0 2px 8px rgba(217, 119, 6, 0.05);">
              <h3 style="margin: 0 0 0.5rem 0; font-size: 1.15rem; color: #78350f;"><a href="/grantha/${g.id}" style="color: #b45309; text-decoration: none;">${g.name}</a></h3>
              <p style="margin: 0; font-size: 0.9rem; color: #78716c;">रचयिता: ${g.author || 'रसिक संत'}</p>
            </div>
          `).join('')}
        </section>
      </article>
    `;
  } else if (pathname === '/online-tulsi-mala-naam-jap') {
    title = 'ऑनलाइन तुलसी माला जप एवं नित्य नाम साधना (Online Tulsi Mala & Japa Counter) | वृन्दोपनिषद् 2.0 (Vrindopnishad)';
    description = '१०८ मनकों की पावन तुलसी माला द्वारा श्री राधा नाम, महामंत्र जप, दैनिक जप चक्र एवं अखंड साधना संकल्प काउंटर।';
    canonicalUrl = `${canonicalBaseDomain}/online-tulsi-mala-naam-jap`;
    dynamicRootHtml = `
      <article class="sanctuary-ssr-content" style="max-width: 860px; margin: 0 auto; padding: 2.5rem 1.25rem; font-family: 'Noto Serif Devanagari', serif; line-height: 1.8;">
        <header style="margin-bottom: 2rem; border-bottom: 2px solid #fef3c7; padding-bottom: 1.5rem;">
          <span style="display: inline-block; padding: 0.25rem 0.75rem; border-radius: 9999px; font-size: 0.75rem; font-weight: 600; background-color: #fef3c7; color: #92400e; margin-bottom: 0.75rem;">डिजिटल नाम साधन</span>
          <h1 style="font-size: 2.25rem; font-weight: 700; color: #1c1917; margin: 0 0 0.5rem 0;">ऑनलाइन तुलसी माला जप एवं नित्य नाम साधना</h1>
          <p style="font-size: 1.05rem; color: #78716c; margin: 0;">१०८ मनकों का पावन चक्र, स्पर्श जप, ध्वनि तरंग एवं दैनिक साधना संकल्प</p>
        </header>
        <section style="margin-bottom: 2rem; background: #fffbeb; padding: 1.5rem; border-radius: 0.75rem; border: 1px solid #fde68a;">
          <h2 style="font-size: 1.3rem; color: #78350f; margin: 0 0 0.75rem 0;">नाम जप का माहात्म्य</h2>
          <p style="font-size: 1.05rem; line-height: 1.8; color: #44403c; margin: 0;">
            कलयुग केवल नाम अधारा, सुमिरि सुमिरि नर उतरहिं पारा। श्री धाम वृन्दावन के रसिकों ने श्री राधा नाम को समस्त वेदों और उपनिषदों का सार तत्व माना है। वृन्दोपनिषद् 2.0 का डिजिटल माला काउंटर आपको १०८ मनकों की अखंड जप साधना में लीन रहने की पावन सुविधा प्रदान करता है।
          </p>
        </section>
      </article>
    `;
  } else if (pathname === '/rituals') {
    title = 'आरती, चालीसा एवं नित्य स्तोत्र संग्रह (३१+ पाठ व पूजा विधि) | वृन्दोपनिषद् 2.0';
    description = 'श्री राधा चालीसा, कुंजबिहारी आरती, हनुमान चालीसा, शिव तांडव स्तोत्र, यमुनाष्टकम् सहित सम्पूर्ण सनातन नित्य उपासना संग्रह।';
    canonicalUrl = `${canonicalBaseDomain}/rituals`;
    customOgImage = `${canonicalBaseDomain}/assets/darshan/radharaman-panch-aarti.webp`;
    customOgImageAlt = 'नित्य उपासना — श्री वृन्दावन मंदिर आरती एवं दिव्य दर्शन';
    hasPrerenderedStaticRoot = true;
  } else if (pathname.startsWith('/ritual/')) {
    const slug = decodeURIComponent(pathname.slice('/ritual/'.length)).trim();
    const loadedRitual = await loadRitualEntry(slug, request.url, context.env);
    const r = loadedRitual?.item;
    if (!r) {
      const rRedir = SECTION_REDIRECTS.rituals?.[slug] || SECTION_REDIRECTS.rituals?.[slug.toLowerCase()];
      if (rRedir) {
        const dest = rRedir.startsWith('/') ? `${canonicalBaseDomain}${rRedir}` : `${canonicalBaseDomain}/ritual/${encodeURIComponent(rRedir)}`;
        return buildCachedRedirect(dest, 301);
      }
      return notFoundResponse('यह आरती/चालीसा उपलब्ध नहीं है (Ritual Not Found)');
    }
    hasPrerenderedStaticRoot = true;
    const rMeta = loadedRitual?.meta || {};
    const pujaVidhi = rMeta.pujaVidhi;
    const durationMin = r.durationMinutes || rMeta.durationMinutes;
    const ritualVariations = getRitualArtworkVariations(r, 4);
    const ritualArtRel = ritualVariations[0]?.src || '/assets/darshan/radharaman-panch-aarti.webp';
    customOgImage = toBhavAssetUrl(ritualArtRel, canonicalBaseDomain);
    customOgImageWidth = ritualVariations[0]?.width || 1254;
    customOgImageHeight = ritualVariations[0]?.height || 1254;
    customOgImageAlt = `${r.titleDevanagari}${r.deityDevanagari ? ` (${r.deityDevanagari})` : ''} — नित्य उपासना एवं दिव्य दर्शन चित्र`;
    title = `${r.titleDevanagari} — मूल पाठ, पूजा विधि व भावार्थ | वृन्दोपनिषद्`;
    description = `${r.titleDevanagari} का प्रामाणिक मूल पाठ, पूजा विधि एवं सरल हिंदी भावार्थ (${r.deityDevanagari || 'नित्य उपासना'})।`;
    canonicalUrl = `${canonicalBaseDomain}/ritual/${encodeURIComponent(r.slug)}`;
    entitySchema = {
      '@type': 'Article',
      '@id': `${canonicalUrl}#ritual`,
      'headline': r.titleDevanagari,
      'name': r.titleDevanagari,
      'description': pujaVidhi?.benefits || description,
      'inLanguage': ['hi', 'sa'],
      'genre': r.category || 'Nitya Upasana',
      'image': buildSchemaImageObjects(ritualVariations, canonicalBaseDomain, r.titleDevanagari, r.deityDevanagari),
      'publisher': {
        '@type': 'ReligiousOrganization',
        'name': 'वृन्दोपनिषद् 2.0',
        'url': `${canonicalBaseDomain}/`,
      },
      'url': canonicalUrl,
    };
    if (pujaVidhi && Array.isArray(pujaVidhi.steps) && pujaVidhi.steps.length > 0) {
      extraSchemas.push({
        '@type': 'HowTo',
        '@id': `${canonicalUrl}#howto`,
        'name': `${r.titleDevanagari} — पूजा एवं पाठ विधि`,
        'description': pujaVidhi.benefits || description,
        ...(durationMin ? { 'totalTime': `PT${durationMin}M` } : {}),
        ...(Array.isArray(pujaVidhi.requiredItems) && pujaVidhi.requiredItems.length > 0 ? {
          'supply': pujaVidhi.requiredItems.map((item) => ({
            '@type': 'HowToSupply',
            'name': item,
          })),
        } : {}),
        'step': pujaVidhi.steps.map((stepText, idx) => ({
          '@type': 'HowToStep',
          'position': idx + 1,
          'text': stepText,
        })),
      });
    }
    extraSchemas.push({
      '@type': 'BreadcrumbList',
      '@id': `${canonicalUrl}#breadcrumb`,
      'itemListElement': [
        { '@type': 'ListItem', 'position': 1, 'name': 'वृन्दोपनिषद् 2.0', 'item': `${canonicalBaseDomain}/` },
        { '@type': 'ListItem', 'position': 2, 'name': 'नित्य उपासना', 'item': `${canonicalBaseDomain}/rituals` },
        { '@type': 'ListItem', 'position': 3, 'name': r.titleDevanagari, 'item': canonicalUrl },
      ],
    });
  } else if (pathname === '/places') {
    title = 'श्री वृन्दावन, बरसाना व पावन तीर्थ धाम दर्शन (३५+ लीला स्थल) | वृन्दोपनिषद् 2.0';
    description = 'श्री निधिवन राज, सेवा कुंज, भाण्डीरवन-वंशीवट, सुदामा कुटी, राधावल्लभ मंदिर, गोवर्धन, राधा कुण्ड, बरसाना सहित पावन तीर्थ दर्शन, आरती समय व इतिहास।';
    canonicalUrl = `${canonicalBaseDomain}/places`;
    customOgImage = `${canonicalBaseDomain}/assets/temples/barsana-radharani.webp`;
    customOgImageAlt = 'श्री वृन्दावन, बरसाना एवं भारत के पावन तीर्थ धाम दर्शन — वृन्दोपनिषद्';
    hasPrerenderedStaticRoot = true;
  } else if (pathname.startsWith('/place/')) {
    const slug = decodeURIComponent(pathname.slice('/place/'.length)).trim();
    const loadedPlace = await loadPlaceEntry(slug, request.url, context.env);
    const pl = loadedPlace?.item;
    if (!pl) return notFoundResponse('यह पावन धाम पृष्ठ उपलब्ध नहीं है (Place Not Found)');
    hasPrerenderedStaticRoot = true;
    const pMeta = loadedPlace?.meta || {};
    const timings = pMeta.darshanTimings;
    const coords = pMeta.coordinates as { lat?: number; lng?: number; latitude?: number; longitude?: number } | undefined;
    const coordLat = coords?.lat ?? coords?.latitude;
    const coordLng = coords?.lng ?? coords?.longitude;
    const dhamVariations = getDhamArtworkVariations(pl, 4);
    const dhamArtRel = dhamVariations[0]?.src || '/assets/darshan/barsana-nikunj-lata.webp';
    customOgImage = toBhavAssetUrl(dhamArtRel, canonicalBaseDomain);
    customOgImageWidth = dhamVariations[0]?.width || 1254;
    customOgImageHeight = dhamVariations[0]?.height || 1254;
    customOgImageAlt = `${pl.nameDevanagari} (${pl.regionNameHindi || 'तीर्थ धाम'}) — दिव्य मंदिर एवं तीर्थ दर्शन चित्र`;
    const openingHours: Record<string, unknown>[] = [];
    const allDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    if (timings?.morning?.open && timings?.morning?.close) {
      openingHours.push({
        '@type': 'OpeningHoursSpecification',
        'dayOfWeek': allDays,
        'opens': timings.morning.open,
        'closes': timings.morning.close,
      });
    }
    if (timings?.evening?.open && timings?.evening?.close) {
      openingHours.push({
        '@type': 'OpeningHoursSpecification',
        'dayOfWeek': allDays,
        'opens': timings.evening.open,
        'closes': timings.evening.close,
      });
    }
    title = `${pl.nameDevanagari} (${pl.regionNameHindi || 'ब्रज धाम'}) — दर्शन समय, इतिहास व महात्म्य | वृन्दोपनिषद्`;
    description = `${pl.briefSignificance || pl.nameDevanagari}। ${pl.nameDevanagari} दर्शन समय, आरती एवं पावन इतिहास।`;
    canonicalUrl = `${canonicalBaseDomain}/place/${encodeURIComponent(pl.slug)}`;
    entitySchema = {
      '@type': ['Place', 'TouristAttraction', 'HinduTemple'],
      '@id': `${canonicalUrl}#place`,
      'name': pl.nameDevanagari,
      'description': pl.briefSignificance || description,
      'image': buildSchemaImageObjects(dhamVariations, canonicalBaseDomain, pl.nameDevanagari, pl.regionNameHindi),
      'address': {
        '@type': 'PostalAddress',
        'addressRegion': pl.regionNameHindi || 'Vrindavan',
        'addressCountry': 'IN',
      },
      ...(coordLat && coordLng ? {
        'geo': {
          '@type': 'GeoCoordinates',
          'latitude': coordLat,
          'longitude': coordLng,
        },
      } : {}),
      ...(openingHours.length > 0 ? { 'openingHoursSpecification': openingHours } : {}),
      'url': canonicalUrl,
    };
    extraSchemas.push({
      '@type': 'BreadcrumbList',
      '@id': `${canonicalUrl}#breadcrumb`,
      'itemListElement': [
        { '@type': 'ListItem', 'position': 1, 'name': 'वृन्दोपनिषद् 2.0', 'item': `${canonicalBaseDomain}/` },
        { '@type': 'ListItem', 'position': 2, 'name': 'श्री धाम तीर्थ दर्शन', 'item': `${canonicalBaseDomain}/places` },
        { '@type': 'ListItem', 'position': 3, 'name': pl.nameDevanagari, 'item': canonicalUrl },
      ],
    });
  } else if (pathname === '/stories') {
    title = 'पौराणिक एवं ब्रज लीला कथाएं (२२+ दिव्य भक्ति आख्यान) | वृन्दोपनिषद् 2.0';
    description = 'श्री महारास लीला, शबरी भक्ति, गोवर्धन धारण, नरसी मेहता हुंडी, करमाबाई खिचड़ी, गजेन्द्र मोक्ष सहित प्रेरणादायक भक्ति कथाएं।';
    canonicalUrl = `${canonicalBaseDomain}/stories`;
    customOgImage = `${canonicalBaseDomain}/assets/darshan/barsana-nikunj-lata.webp`;
    customOgImageAlt = 'पौराणिक एवं ब्रज लीला कथा संकुल — वृन्दोपनिषद् 2.0';
    hasPrerenderedStaticRoot = true;
  } else if (pathname.startsWith('/story/')) {
    const slug = decodeURIComponent(pathname.slice('/story/'.length)).trim();
    const normSlug = slug.replace(/\/+$/, '').toLowerCase();
    if (REMOVED_STORY_SLUGS.has(normSlug)) {
      return new Response(
        `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><meta name="robots" content="noindex, nofollow"><title>410 Gone • Content Removed | Vrindopnishad</title></head><body style="margin:0;min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:2rem 1.25rem;background:#FAF8F5;color:#1c1917;font-family:-apple-system,BlinkMacSystemFont,system-ui,sans-serif;text-align:center;"><main style="max-width:480px;width:100%;background:#FFFFFF;border:1px solid rgba(28,20,13,0.08);border-radius:24px;padding:2rem 1.5rem;box-shadow:0 8px 28px rgba(24,24,27,0.06);"><h1 style="font-size:1.35rem;line-height:1.4;margin:0 0 0.75rem 0;">410 — Content Permanently Removed</h1><p style="font-size:0.95rem;color:#57534e;margin:0 0 1.25rem 0;">This article has been permanently removed from Vrindopnishad.</p><a href="https://bhav.vrindopnishad.in/stories" style="display:inline-block;padding:0.65rem 1.25rem;border-radius:9999px;background:#1C140D;color:#FEF08A;text-decoration:none;font-size:0.95rem;font-weight:600;">Return to Stories</a></main></body></html>`,
        {
          status: 410,
          headers: {
            'Content-Type': 'text/html; charset=UTF-8',
            'X-Robots-Tag': 'noindex, nofollow',
            'Cache-Control': 'public, max-age=86400',
          },
        }
      );
    }
    const st = await loadStoryEntry(slug, request.url, context.env);
    if (!st) {
      const sRedir = SECTION_REDIRECTS.stories?.[slug] || SECTION_REDIRECTS.stories?.[slug.toLowerCase()];
      if (sRedir) {
        const dest = sRedir.startsWith('/') ? `${canonicalBaseDomain}${sRedir}` : `${canonicalBaseDomain}/story/${encodeURIComponent(sRedir)}`;
        return buildCachedRedirect(dest, 301);
      }
      return notFoundResponse('यह दिव्य कथा उपलब्ध नहीं है (Story Not Found)');
    }
    hasPrerenderedStaticRoot = true;
    const storyVariations = getKathaArtworkVariations(st, 4);
    const storyArtRel = storyVariations[0]?.src || '/assets/darshan/barsana-nikunj-lata.webp';
    customOgImage = toBhavAssetUrl(storyArtRel, canonicalBaseDomain);
    customOgImageWidth = storyVariations[0]?.width || 1254;
    customOgImageHeight = storyVariations[0]?.height || 1254;
    customOgImageAlt = `${st.titleDevanagari} — पावन पौराणिक एवं ब्रज लीला कथा चित्र`;
    title = `${st.titleDevanagari} — संपूर्ण दिव्य कथा व भक्ति मर्म | वृन्दोपनिषद्`;
    description = `${st.summary || st.titleDevanagari}। पावन पौराणिक आख्यान एवं ब्रज लीला प्रसंग।`;
    canonicalUrl = `${canonicalBaseDomain}/story/${encodeURIComponent(st.slug)}`;
    entitySchema = {
      '@type': 'Article',
      '@id': `${canonicalUrl}#story`,
      'headline': st.titleDevanagari,
      'name': st.titleDevanagari,
      'description': st.summary || description,
      'inLanguage': 'hi',
      'genre': 'Sacred Puranic Leela',
      'image': buildSchemaImageObjects(storyVariations, canonicalBaseDomain, st.titleDevanagari),
      'publisher': {
        '@type': 'ReligiousOrganization',
        'name': 'वृन्दोपनिषद् 2.0',
        'url': `${canonicalBaseDomain}/`,
      },
      'url': canonicalUrl,
    };
    extraSchemas.push({
      '@type': 'BreadcrumbList',
      '@id': `${canonicalUrl}#breadcrumb`,
      'itemListElement': [
        { '@type': 'ListItem', 'position': 1, 'name': 'वृन्दोपनिषद् 2.0', 'item': `${canonicalBaseDomain}/` },
        { '@type': 'ListItem', 'position': 2, 'name': 'कथा संकुल', 'item': `${canonicalBaseDomain}/stories` },
        { '@type': 'ListItem', 'position': 3, 'name': st.titleDevanagari, 'item': canonicalUrl },
      ],
    });
  } else if (pathname === '/biographies') {
    title = 'संत एवं ऋषि जीवन चरित्र दर्शन (२५+ आचार्य व रसिक संत) | वृन्दोपनिषद् 2.0';
    description = 'श्री चैतन्य महाप्रभु, वल्लभाचार्य, निम्बार्काचार्य, स्वामी हरिदास, हित हरिवंश, सूरदास, तुलसीदास, मीराबाई, एकनाथ, तुकाराम के पावन जीवन चरित।';
    canonicalUrl = `${canonicalBaseDomain}/biographies`;
    customOgImage = `${canonicalBaseDomain}/assets/saints/hit-harivansh.webp`;
    customOgImageAlt = 'पूज्य रसिक संत, महर्षि एवं आचार्य जीवन चरित्र दर्शन — वृन्दोपनिषद्';
    hasPrerenderedStaticRoot = true;
  } else if (pathname.startsWith('/bio/')) {
    const slug = decodeURIComponent(pathname.slice('/bio/'.length)).trim();
    const b = await loadBioEntry(slug, request.url, context.env);
    if (!b) {
      const bioRedir = SECTION_REDIRECTS.biographies?.[slug] || SECTION_REDIRECTS.biographies?.[slug.toLowerCase()];
      if (bioRedir) {
        const dest = bioRedir.startsWith('/') ? `${canonicalBaseDomain}${bioRedir}` : `${canonicalBaseDomain}/bio/${encodeURIComponent(bioRedir)}`;
        return buildCachedRedirect(dest, 301);
      }
      const stripBioKey = (val: string) =>
        val
          .toLowerCase()
          .replace(/^(?:shri|sri|swami|sant|goswami|maharshi|jagadguru|bhakta?)-+/g, '')
          .replace(/-(?:ji|maharaj|mahaprabhu|swami|das)$/g, '')
          .replace(/[^a-z0-9]/g, '');
      const reqKey = stripBioKey(slug);
      const bioKeys = reqKey ? await loadBioKeys(request.url, context.env) : [];
      const matchedBio = reqKey
        ? bioKeys.find((item) => {
          const cKey = stripBioKey(item.slug || item.id || '');
          return cKey === reqKey || (cKey.length >= 5 && reqKey.length >= 5 && (cKey.includes(reqKey) || reqKey.includes(cKey)));
        })
        : undefined;
      if (matchedBio?.slug) {
        return buildCachedRedirect(`${canonicalBaseDomain}/bio/${encodeURIComponent(matchedBio.slug)}`, 301);
      }
      const matchedSaint = resolveEdgeSaint(slug);
      if (matchedSaint?.slug) {
        return buildCachedRedirect(`${canonicalBaseDomain}/sant/${encodeURIComponent(matchedSaint.slug)}`, 301);
      }
      return notFoundResponse('यह संत चरित्र उपलब्ध नहीं है (Biography Not Found)');
    }
    hasPrerenderedStaticRoot = true;
    const bioSameAs = getSaintSameAs(b.name || b.nameDevanagari);
    const bioPortraitRel = getSaintPortrait({ id: b.id, slug: b.slug, name: b.nameDevanagari || b.name, tradition: b.tradition });
    const bioVariations = getSaintArtworkVariations({ id: b.id, slug: b.slug, name: b.nameDevanagari || b.name, tradition: b.tradition }, 4);
    const bioImagesSchema = buildSchemaImageObjects(bioVariations, canonicalBaseDomain, b.nameDevanagari, b.tradition);
    customOgImage = toBhavAssetUrl(bioPortraitRel, canonicalBaseDomain);
    customOgImageWidth = bioVariations[0]?.width || 1200;
    customOgImageHeight = bioVariations[0]?.height || 1200;
    customOgImageAlt = `${b.nameDevanagari} — ${b.tradition || 'सनातन संत परंपरा'} जीवन चरित्र चित्र`;
    title = `${b.nameDevanagari}${b.titleHonorific ? ` (${b.titleHonorific})` : ''} — जीवन चरित्र, ${b.tradition || 'भक्ति परंपरा'} व अमृत शिक्षाएं | वृन्दोपनिषद्`;
    description = `${b.nameDevanagari} का प्रामाणिक जीवन चरित, गुरु परंपरा (${b.tradition || 'सनातन संत मंडल'}) एवं दिव्य आध्यात्मिक उपदेश।`;
    canonicalUrl = `${canonicalBaseDomain}/bio/${encodeURIComponent(b.slug)}`;
    entitySchema = {
      '@type': 'ProfilePage',
      '@id': `${canonicalUrl}#profile`,
      'image': bioImagesSchema,
      'mainEntity': {
        '@type': 'Person',
        'name': b.nameDevanagari,
        'image': bioImagesSchema,
        ...(b.titleHonorific ? { 'honorificPrefix': b.titleHonorific } : {}),
        ...(b.tradition ? { 'knowsAbout': b.tradition } : {}),
        ...(bioSameAs ? { 'sameAs': bioSameAs } : {}),
      },
      'url': canonicalUrl,
    };
    extraSchemas.push({
      '@type': 'BreadcrumbList',
      '@id': `${canonicalUrl}#breadcrumb`,
      'itemListElement': [
        { '@type': 'ListItem', 'position': 1, 'name': 'वृन्दोपनिषद् 2.0', 'item': `${canonicalBaseDomain}/` },
        { '@type': 'ListItem', 'position': 2, 'name': 'चरित्र दर्शन', 'item': `${canonicalBaseDomain}/biographies` },
        { '@type': 'ListItem', 'position': 3, 'name': b.nameDevanagari, 'item': canonicalUrl },
      ],
    });
  } else if (pathname === '/ragas') {
    hasPrerenderedStaticRoot = true;
    const ragasMeta = await loadRagasMeta(request.url, context.env);
    const ragaEntries = ragasMeta.entries;
    title = `शास्त्रीय राग कोष (${ragaEntries.length} राग) • ब्रज रस पदावली | वृन्दोपनिषद् 2.0`;
    description = `श्री वृन्दावन रसिक वाणी में निबद्ध ${ragaEntries.length} शास्त्रीय एवं ब्रज लोक रागों (विभास, कल्याण, केदार, बिलावल, सारंग, मलार) के समस्त पावन पदों का संग्रह।`;
    canonicalUrl = `${bhavCanonicalDomain}/ragas`;
    entitySchema = {
      '@type': 'CollectionPage',
      '@id': `${canonicalUrl}#collection`,
      'name': title,
      'description': description,
      'url': canonicalUrl,
    };
    dynamicRootHtml = `
      <article class="sanctuary-ssr-content" style="max-width: 860px; margin: 0 auto; padding: 2.5rem 1.25rem; font-family: 'Noto Serif Devanagari', serif;">
        <h1 style="font-size: 2rem; font-weight: 700; color: #1c1917; margin-bottom: 0.75rem;">🎶 शास्त्रीय राग एवं ब्रज संगीत कोष (${ragaEntries.length} राग)</h1>
        <p style="font-size: 1.05rem; color: #44403c; margin-bottom: 1.5rem;">${description}</p>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 0.75rem;">
          ${ragaEntries.map(([rSlug, rName, rCount]) => `
            <a href="/raga/${encodeURIComponent(rSlug)}" style="display: block; padding: 0.75rem 1rem; background: #fffbeb; border: 1px solid #fde68a; border-radius: 0.5rem; color: #78350f; text-decoration: none; font-weight: 600;">
              राग ${rName} (${rCount} पद) &rarr;
            </a>
          `).join('')}
        </div>
      </article>
    `;
  } else if (pathname.startsWith('/raga/')) {
    const rSlug = decodeURIComponent(pathname.slice('/raga/'.length)).trim();
    const [rInfo, ragasMeta] = await Promise.all([
      loadRagaDetail(rSlug, request.url, context.env),
      loadRagasMeta(request.url, context.env),
    ]);
    if (!rInfo) {
      const normReq = rSlug.replace(/[·•,\-–—/|\s]+/g, '');
      const matched = ragasMeta.entries.find(
        ([, rName]) => rName === rSlug || rName.replace(/[·•,\-–—/|\s]+/g, '') === normReq
      );
      if (matched) {
        return buildCachedRedirect(
          `${canonicalBaseDomain}/raga/${encodeURIComponent(matched[0])}`,
          301
        );
      }
      return notFoundResponse('यह राग पृष्ठ उपलब्ध नहीं है (Raga Not Found)');
    }
    const isTopRaga = ragasMeta.entries
      .slice()
      .sort((a, b) => b[2] - a[2])
      .slice(0, 40)
      .some(([s]) => s === rSlug);
    if (isTopRaga) {
      hasPrerenderedStaticRoot = true;
    }
    title = `राग ${rInfo.name} के पावन पद (${rInfo.padas.length} पद) • ब्रज रसिक संगीत | वृन्दोपनिषद् 2.0`;
    description = `शास्त्रीय राग ${rInfo.name} में निबद्ध ${rInfo.padas.length} प्रामाणिक ब्रज रसिक पदों का मूल पाठ, रचयिता एवं भावार्थ संग्रह।`;
    canonicalUrl = `${bhavCanonicalDomain}/raga/${encodeURIComponent(rSlug)}`;
    const ragaVariations = getRagaArtworkVariations({ slug: rSlug, name: rInfo.name }, 4);
    if (ragaVariations[0]) {
      customOgImage = toBhavAssetUrl(ragaVariations[0].src, bhavCanonicalDomain);
      customOgImageWidth = ragaVariations[0].width || 1254;
      customOgImageHeight = ragaVariations[0].height || 1254;
      customOgImageAlt = `राग ${rInfo.name} — ${ragaVariations[0].label} | ब्रज रसिक संगीत`;
    }
    entitySchema = {
      '@type': 'CollectionPage',
      '@id': `${canonicalUrl}#collection`,
      'name': `राग ${rInfo.name} पद संग्रह`,
      'description': description,
      'image': buildSchemaImageObjects(ragaVariations, bhavCanonicalDomain, `राग ${rInfo.name}`, 'शास्त्रीय ब्रज संगीत'),
      'url': canonicalUrl,
    };
    extraSchemas.push({
      '@type': 'MusicComposition',
      '@id': `${canonicalUrl}#composition`,
      'name': `राग ${rInfo.name}`,
      'musicalKey': `राग ${rInfo.name}`,
      'inLanguage': 'hi',
    });
    extraSchemas.push({
      '@type': 'BreadcrumbList',
      '@id': `${canonicalUrl}#breadcrumb`,
      'itemListElement': [
        { '@type': 'ListItem', 'position': 1, 'name': 'वृन्दोपनिषद् 2.0', 'item': `${canonicalBaseDomain}/` },
        { '@type': 'ListItem', 'position': 2, 'name': 'राग कोष', 'item': `${canonicalBaseDomain}/ragas` },
        { '@type': 'ListItem', 'position': 3, 'name': `राग ${rInfo.name}`, 'item': canonicalUrl },
      ],
    });
    const ragaPadasSlice = rInfo.padas.slice(0, 120);
    const ragaTuples = await Promise.all(
      ragaPadasSlice.map((pSlug) => lookupPadaTupleDirect(pSlug, request.url, context.env))
    );
    dynamicRootHtml = `
      <article class="sanctuary-ssr-content" style="max-width: 860px; margin: 0 auto; padding: 2.5rem 1.25rem; font-family: 'Noto Serif Devanagari', serif;">
        <nav style="margin-bottom: 1.5rem; font-size: 0.875rem; color: #b45309;">
          <a href="/" style="color: #b45309; text-decoration: none;">वृन्दोपनिषद् 2.0</a> &rsaquo; <a href="/ragas" style="color: #b45309; text-decoration: none;">राग कोष</a> &rsaquo; <span>राग ${rInfo.name}</span>
        </nav>
        <h1 style="font-size: 2rem; font-weight: 700; color: #1c1917; margin-bottom: 0.75rem;">🎶 राग ${rInfo.name} — पावन पद संग्रह (${rInfo.padas.length} पद)</h1>
        <p style="font-size: 1.05rem; color: #44403c; margin-bottom: 1.25rem;">${description}</p>
        ${buildSsrDarshanGalleryHtml(ragaVariations, `राग ${rInfo.name}`, 'ब्रज रसिक संगीत')}
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 0.75rem;">
          ${ragaPadasSlice.map((pSlug, idx) => {
      const sn = ragaTuples[idx];
      const pTitle = sn ? cleanPadAnchorTitle(sn[0]) : formatSlug(pSlug);
      const pAuth = sn?.[1] || 'रसिक संत';
      return `<a href="/pad/${encodeURIComponent(pSlug)}" style="display: block; padding: 0.75rem 1rem; background: #fffbeb; border: 1px solid #fef3c7; border-radius: 0.5rem; color: #1c1917; text-decoration: none; font-size: 0.95rem;"><strong style="color: #78350f; display: block;">${pTitle} &rarr;</strong><span style="font-size: 0.78rem; color: #78716c;">${pAuth} • राग ${rInfo.name}</span></a>`;
    }).join('')}
        </div>
      </article>
    `;
  } else if (pathname === '/themes') {
    hasPrerenderedStaticRoot = true;
    const themes = Object.values(await loadThemesMeta(request.url, context.env));
    title = 'ब्रज उत्सव एवं लीला प्रसंग संग्रह (Themes & Festivals) | वृन्दोपनिषद् 2.0';
    description = 'होली-फाग, श्री राधाष्टमी, झूलन महोत्सव, शरद पूर्णिमा महारास, अष्टयाम सेवा एवं एकादशी व्रत के पावन पदों का विषयवार संग्रह।';
    canonicalUrl = `${bhavCanonicalDomain}/themes`;
    entitySchema = {
      '@type': 'CollectionPage',
      '@id': `${canonicalUrl}#collection`,
      'name': title,
      'description': description,
      'url': canonicalUrl,
    };
    dynamicRootHtml = `
      <article class="sanctuary-ssr-content" style="max-width: 860px; margin: 0 auto; padding: 2.5rem 1.25rem; font-family: 'Noto Serif Devanagari', serif;">
        <h1 style="font-size: 2rem; font-weight: 700; color: #1c1917; margin-bottom: 0.75rem;">🌸 ब्रज उत्सव एवं दिव्य लीला प्रसंग</h1>
        <p style="font-size: 1.05rem; color: #44403c; margin-bottom: 1.5rem;">${description}</p>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 1rem;">
          ${themes.map((t) => `
            <a href="/theme/${encodeURIComponent(t.slug)}" style="display: block; padding: 1.25rem; background: #fffbeb; border: 1px solid #fde68a; border-radius: 0.75rem; color: #1c1917; text-decoration: none;">
              <h2 style="font-size: 1.2rem; font-weight: 700; color: #78350f; margin: 0 0 0.5rem 0;">${t.nameDevanagari} (${t.count} पद)</h2>
              <p style="font-size: 0.9rem; color: #44403c; margin: 0;">${t.description}</p>
            </a>
          `).join('')}
        </div>
      </article>
    `;
  } else if (pathname.startsWith('/theme/')) {
    const tSlug = decodeURIComponent(pathname.slice('/theme/'.length)).trim();
    const tInfo = await loadThemeItem(tSlug, request.url, context.env);
    if (!tInfo) return notFoundResponse('यह उत्सव/विषय पृष्ठ उपलब्ध नहीं है (Theme Not Found)');
    hasPrerenderedStaticRoot = true;
    title = `${tInfo.nameDevanagari} (${tInfo.padas.length} पावन पद) • ${tInfo.nameEnglish} | वृन्दोपनिषद् 2.0`;
    description = tInfo.description;
    canonicalUrl = `${bhavCanonicalDomain}/theme/${encodeURIComponent(tInfo.slug)}`;
    const themeVariations = getThemeArtworkVariations(tInfo, 4);
    if (themeVariations[0]) {
      customOgImage = toBhavAssetUrl(themeVariations[0].src, bhavCanonicalDomain);
      customOgImageWidth = themeVariations[0].width || 1254;
      customOgImageHeight = themeVariations[0].height || 1254;
      customOgImageAlt = `${tInfo.nameDevanagari} — ${themeVariations[0].label}`;
    }
    entitySchema = {
      '@type': 'CollectionPage',
      '@id': `${canonicalUrl}#collection`,
      'name': tInfo.nameDevanagari,
      'description': tInfo.description,
      'image': buildSchemaImageObjects(themeVariations, bhavCanonicalDomain, tInfo.nameDevanagari, tInfo.nameEnglish),
      'url': canonicalUrl,
    };
    extraSchemas.push({
      '@type': 'BreadcrumbList',
      '@id': `${canonicalUrl}#breadcrumb`,
      'itemListElement': [
        { '@type': 'ListItem', 'position': 1, 'name': 'वृन्दोपनिषद् 2.0', 'item': `${canonicalBaseDomain}/` },
        { '@type': 'ListItem', 'position': 2, 'name': 'उत्सव एवं प्रसंग', 'item': `${canonicalBaseDomain}/themes` },
        { '@type': 'ListItem', 'position': 3, 'name': tInfo.nameDevanagari, 'item': canonicalUrl },
      ],
    });
    const themePadasSlice = tInfo.padas.slice(0, 120);
    const themeTuples = await Promise.all(
      themePadasSlice.map((pSlug) => lookupPadaTupleDirect(pSlug, request.url, context.env))
    );
    dynamicRootHtml = `
      <article class="sanctuary-ssr-content" style="max-width: 860px; margin: 0 auto; padding: 2.5rem 1.25rem; font-family: 'Noto Serif Devanagari', serif;">
        <nav style="margin-bottom: 1.5rem; font-size: 0.875rem; color: #b45309;">
          <a href="/" style="color: #b45309; text-decoration: none;">वृन्दोपनिषद् 2.0</a> &rsaquo; <a href="/themes" style="color: #b45309; text-decoration: none;">उत्सव प्रसंग</a> &rsaquo; <span>${tInfo.nameDevanagari}</span>
        </nav>
        <h1 style="font-size: 2rem; font-weight: 700; color: #1c1917; margin-bottom: 0.75rem;">${tInfo.nameDevanagari} (${tInfo.padas.length} पद)</h1>
        <p style="font-size: 1.05rem; color: #44403c; margin-bottom: 1.25rem;">${tInfo.description}</p>
        ${buildSsrDarshanGalleryHtml(themeVariations, tInfo.nameDevanagari, tInfo.nameEnglish)}
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 0.75rem;">
          ${themePadasSlice.map((pSlug, idx) => {
      const sn = themeTuples[idx];
      const pTitle = sn ? cleanPadAnchorTitle(sn[0]) : formatSlug(pSlug);
      const pAuth = sn?.[1] || 'रसिक संत';
      return `<a href="/pad/${encodeURIComponent(pSlug)}" style="display: block; padding: 0.75rem 1rem; background: #fffbeb; border: 1px solid #fef3c7; border-radius: 0.5rem; color: #1c1917; text-decoration: none; font-size: 0.95rem;"><strong style="color: #78350f; display: block;">${pTitle} &rarr;</strong><span style="font-size: 0.78rem; color: #78716c;">${pAuth} • ${tInfo.nameDevanagari}</span></a>`;
    }).join('')}
        </div>
      </article>
    `;
  } else if (pathname === '/knowledge-base' || pathname === '/guides') {
    hasPrerenderedStaticRoot = true;
    title = `सनातन ज्ञानकोश एवं रसिक विकी (${KNOWLEDGE_CATALOG.length} मार्गदर्शिकाएँ) • Vrindopnishad Knowledge Base`;
    description = 'वृन्दावन भक्ति दर्शन, अचिन्त्य भेदाभेद, नित्य विहार, रसिक सन्त इतिहास, परिक्रमा मार्ग, उत्सव एवं आध्यात्मिक शब्दावली का सम्पूर्ण अध्ययन केन्द्र।';
    canonicalUrl = `${bhavCanonicalDomain}/knowledge-base`;
    entitySchema = {
      '@type': 'CollectionPage',
      '@id': `${canonicalUrl}#collection`,
      'name': 'वृन्दोपनिषद् सनातन ज्ञानकोश (Knowledge Base)',
      'description': description,
      'url': canonicalUrl,
    };
    extraSchemas.push({
      '@type': 'BreadcrumbList',
      '@id': `${canonicalUrl}#breadcrumb`,
      'itemListElement': [
        { '@type': 'ListItem', 'position': 1, 'name': 'वृन्दोपनिषद् 2.0', 'item': `${canonicalBaseDomain}/` },
        { '@type': 'ListItem', 'position': 2, 'name': 'ज्ञानकोश विकी', 'item': canonicalUrl },
      ],
    });
  } else if (pathname === '/pustakalaya' || pathname === '/books' || pathname === '/library') {
    hasPrerenderedStaticRoot = true;
    title = 'श्री वृन्दोपनिषद् ग्रंथ पुस्तकालय (Sacred PDF Pustakalaya) • गीताप्रेस, भक्तमाल व गीता';
    description = 'श्री रामचरितमानस, साधक संजीवनी, श्री भक्तमाल (४ खण्ड), शुक सुधा, सुन्दरकाण्ड, श्रीरामरक्षास्तोत्रम् एवं श्रीविष्णु सहस्रनाम प्रामाणिक PDF पठन व डाउनलोड हेतु।';
    canonicalUrl = `${bhavCanonicalDomain}/pustakalaya`;
    entitySchema = {
      '@type': 'CollectionPage',
      '@id': `${canonicalUrl}#collection`,
      'name': 'श्री वृन्दोपनिषद् पवित्र ग्रंथ पुस्तकालय',
      'description': description,
      'url': canonicalUrl,
    };
    extraSchemas.push({
      '@type': 'BreadcrumbList',
      '@id': `${canonicalUrl}#breadcrumb`,
      'itemListElement': [
        { '@type': 'ListItem', 'position': 1, 'name': 'वृन्दोपनिषद् 2.0', 'item': `${canonicalBaseDomain}/` },
        { '@type': 'ListItem', 'position': 2, 'name': 'पवित्र ग्रंथ पुस्तकालय', 'item': canonicalUrl },
      ],
    });
  } else if (pathname === '/festivals') {
    hasPrerenderedStaticRoot = true;
    title = `श्री वृन्दावन एवं ब्रज महोत्सव धरोहर (${FESTIVALS_LIST.length} प्रमुख उत्सव) | वृन्दोपनिषद् 2.0`;
    description = 'झूलन यात्रा, श्री राधाष्टमी, शरद पूर्णिमा महारास, ब्रज होरी, श्री कृष्ण जन्माष्टमी एवं गोपाष्टमी का इतिहास, राग व दर्शन विधि।';
    canonicalUrl = `${bhavCanonicalDomain}/festivals`;
    entitySchema = {
      '@type': 'CollectionPage',
      '@id': `${canonicalUrl}#collection`,
      'name': 'श्री वृन्दावन एवं ब्रज महोत्सव धरोहर',
      'description': description,
      'url': canonicalUrl,
    };
    extraSchemas.push({
      '@type': 'BreadcrumbList',
      '@id': `${canonicalUrl}#breadcrumb`,
      'itemListElement': [
        { '@type': 'ListItem', 'position': 1, 'name': 'वृन्दोपनिषद् 2.0', 'item': `${canonicalBaseDomain}/` },
        { '@type': 'ListItem', 'position': 2, 'name': 'ब्रज महोत्सव', 'item': canonicalUrl },
      ],
    });
  } else if (pathname.startsWith('/festivals/')) {
    const fSlug = decodeURIComponent(pathname.slice('/festivals/'.length)).trim();
    const f = FESTIVALS_BY_SLUG[fSlug];
    if (!f) return notFoundResponse('यह ब्रज महोत्सव पृष्ठ उपलब्ध नहीं है (Festival Not Found)');
    hasPrerenderedStaticRoot = true;
    title = `${f.hindiName} • इतिहास, दर्शन व राग | वृन्दोपनिषद् 2.0`;
    description = f.descriptionHi;
    canonicalUrl = `${bhavCanonicalDomain}/festivals/${encodeURIComponent(f.slug)}`;
    const festVariations = resolveDarshanVariations(
      {
        subtitle: `${f.hindiName} ${f.name}`,
        raga: f.recommendedRaga,
        textSnippet: `${f.descriptionHi} ${f.seasonTag}`,
        verseSeed: `festival:${f.slug}`,
      },
      4
    );
    const festMergedVariations: DarshanVisualChoice[] = f.plateImage
      ? [
          {
            id: `festival-${f.slug}`,
            src: f.plateImage,
            label: f.hindiName,
            mandir: `${f.seasonTag} • ब्रज महोत्सव`,
            focusY: 0.35,
          },
          ...festVariations.filter((v) => v.src !== f.plateImage),
        ].slice(0, 4)
      : festVariations;
    customOgImage = f.plateImage
      ? (f.plateImage.startsWith('http') ? f.plateImage : `${bhavCanonicalDomain}${f.plateImage}`)
      : (festMergedVariations[0] ? toBhavAssetUrl(festMergedVariations[0].src, bhavCanonicalDomain) : null);
    customOgImageWidth = festMergedVariations[0]?.width || 1254;
    customOgImageHeight = festMergedVariations[0]?.height || 1254;
    customOgImageAlt = `${f.hindiName} (${f.seasonTag}) — ब्रज महोत्सव दिव्य दर्शन`;
    entitySchema = {
      '@type': 'Article',
      '@id': `${canonicalUrl}#article`,
      'headline': f.hindiName,
      'description': f.descriptionHi,
      'inLanguage': ['hi', 'en'],
      'author': {
        '@type': 'Organization',
        'name': 'वृन्दोपनिषद् 2.0',
        'url': `${canonicalBaseDomain}/`,
      },
      'publisher': {
        '@type': 'ReligiousOrganization',
        'name': 'वृन्दोपनिषद् 2.0',
        'url': `${canonicalBaseDomain}/`,
      },
      'datePublished': '2026-01-15T00:00:00+05:30',
      'dateModified': '2026-11-27T00:00:00+05:30',
      'image': buildSchemaImageObjects(festMergedVariations, bhavCanonicalDomain, f.hindiName, f.seasonTag),
      'mainEntityOfPage': { '@type': 'WebPage', '@id': canonicalUrl },
      'url': canonicalUrl,
    };
    extraSchemas.push({
      '@type': 'BreadcrumbList',
      '@id': `${canonicalUrl}#breadcrumb`,
      'itemListElement': [
        { '@type': 'ListItem', 'position': 1, 'name': 'वृन्दोपनिषद् 2.0', 'item': `${canonicalBaseDomain}/` },
        { '@type': 'ListItem', 'position': 2, 'name': 'ब्रज महोत्सव', 'item': `${canonicalBaseDomain}/festivals` },
        { '@type': 'ListItem', 'position': 3, 'name': f.hindiName, 'item': canonicalUrl },
      ],
    });
    if (f.faqs && f.faqs.length > 0) {
      extraSchemas.push({
        '@type': 'FAQPage',
        '@id': `${canonicalUrl}#faq`,
        'mainEntity': f.faqs.map((item) => ({
          '@type': 'Question',
          'name': item.questionHi,
          'acceptedAnswer': {
            '@type': 'Answer',
            'text': item.answerHi,
          },
        })),
      });
    }
  } else if (
    pathname === '/sangeet' ||
    pathname.startsWith('/sangeet/') ||
    pathname === '/albums' ||
    pathname.startsWith('/albums/')
  ) {
    const subSlug = pathname.replace(/^\/(?:sangeet|albums)\/?/, '').split('/').filter(Boolean)[0] || '';
    const targetUrl = subSlug
      ? `${bhavCanonicalDomain}/music/${encodeURIComponent(subSlug)}`
      : `${bhavCanonicalDomain}/music`;
    return buildCachedRedirect(targetUrl, 301);
  } else if (pathname === '/music' || pathname.startsWith('/music/')) {
    const rawMusicSlug = pathname.slice('/music'.length).replace(/^\/+/, '').split('/').filter(Boolean)[0] || '';
    const mSlug = safeDecodeURIComponent(rawMusicSlug).trim();
    if (mSlug) {
      const album = PUBLISHED_ALBUMS.find((a) => a.slug === mSlug || a.id === mSlug);
      if (!album) {
        return notFoundResponse('यह संगीत एल्बम उपलब्ध नहीं है (Music Album Not Found)');
      }
      const albumTracks = PUBLISHED_ALBUM_TRACKS.filter((t) => album.trackIds.includes(t.id));
      hasPrerenderedStaticRoot = false;
      const escapeHtml = (v: string) =>
        String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      dynamicRootHtml = `
        <article class="sanctuary-ssr-content" style="max-width: 860px; margin: 0 auto; padding: 2.5rem 1.25rem; font-family: 'Noto Serif Devanagari', serif;">
          <h1 style="font-size: 2rem; font-weight: 700; color: #1c1917; margin-bottom: 0.5rem;">${escapeHtml(album.titleDevanagari)} (${albumTracks.length} भजन व संपूर्ण बोल)</h1>
          <p style="font-size: 1rem; color: #44403c; margin-bottom: 1.5rem;">${escapeHtml(album.subtitle)} — ${escapeHtml(album.description)}</p>
          ${albumTracks.map((t, idx) => `
            <section id="${escapeHtml(t.id)}" style="margin-bottom: 1.5rem; padding: 1.25rem; background: #fffdf9; border: 1px solid #f3ece0; border-radius: 0.75rem;">
              <h2 style="font-size: 1.2rem; font-weight: 700; color: #78350f; margin: 0 0 0.25rem 0;">${idx + 1}. ${escapeHtml(t.titleDevanagari || t.title)}</h2>
              <p style="font-size: 0.85rem; color: #78716c; margin: 0 0 0.75rem 0;">${escapeHtml(t.artist)}${t.raga ? ` · राग: ${escapeHtml(t.raga)}` : ''}</p>
              <div style="font-size: 1rem; line-height: 1.9; color: #1c1917;">
                ${(t.lyricsDevanagari || []).map((ln) => `<p style="margin: 0.2rem 0;">${escapeHtml(ln)}</p>`).join('')}
              </div>
            </section>
          `).join('')}
        </article>`;
      title = `${album.titleDevanagari} (${albumTracks.length} स्टूडियो भजन) • ${album.title} | वृन्दोपनिषद् 2.0`;
      description = `${album.subtitle} — ${album.description}`.slice(0, 160);
      canonicalUrl = `${bhavCanonicalDomain}/music/${encodeURIComponent(album.slug)}`;
      customOgImage = `${bhavCanonicalDomain}${album.coverArtUrl}`;
      customOgImageWidth = 640;
      customOgImageHeight = 640;
      customOgImageAlt = `${album.titleDevanagari} — ${album.title}`;
      entitySchema = {
        '@type': 'MusicAlbum',
        '@id': `${canonicalUrl}#album`,
        'name': `${album.titleDevanagari} (${album.title})`,
        'description': album.description,
        'albumProductionType': 'https://schema.org/StudioAlbum',
        'numTracks': albumTracks.length,
        'image': customOgImage,
        'byArtist': {
          '@type': 'MusicGroup',
          'name': 'Vrindopnishad Naad Studio',
          'url': `${bhavCanonicalDomain}/music`,
        },
        'url': canonicalUrl,
        'track': albumTracks.map((t, idx) => {
          const mp3Url = t.audioVariants?.standard?.mp3 || '';
          const rec: Record<string, unknown> = {
            '@type': 'MusicRecording',
            'position': idx + 1,
            'name': t.titleDevanagari || t.title,
            'alternateName': t.title,
            'inLanguage': t.lyricsDevanagari && t.lyricsDevanagari.length > 0 ? ['hi', 'sa'] : ['sa'],
            'duration': `PT${Math.max(1, Math.round(t.durationSec))}S`,
            'url': `${canonicalUrl}#${encodeURIComponent(t.id)}`,
          };
          if (mp3Url) {
            rec.audio = {
              '@type': 'AudioObject',
              'contentUrl': mp3Url.startsWith('http') ? mp3Url : `${bhavCanonicalDomain}${mp3Url}`,
              'encodingFormat': 'audio/mpeg',
              'duration': `PT${Math.max(1, Math.round(t.durationSec))}S`,
            };
          }
          return rec;
        }),
      };
      extraSchemas.push({
        '@type': 'BreadcrumbList',
        '@id': `${canonicalUrl}#breadcrumb`,
        'itemListElement': [
          { '@type': 'ListItem', 'position': 1, 'name': 'वृन्दोपनिषद् 2.0', 'item': `${canonicalBaseDomain}/` },
          { '@type': 'ListItem', 'position': 2, 'name': 'संगीत एवं एल्बम', 'item': `${bhavCanonicalDomain}/music` },
          { '@type': 'ListItem', 'position': 3, 'name': album.titleDevanagari, 'item': canonicalUrl },
        ],
      });
    } else {
      hasPrerenderedStaticRoot = true;
      title = `वृन्दोपनिषद् संगीत व एल्बम (${PUBLISHED_ALBUMS.length} एल्बम · ${PUBLISHED_ALBUM_TRACKS.length} स्टूडियो भजन) | वृन्दोपनिषद् 2.0`;
      description = 'स्वर-लय-तान स्टूडियो, संस्कृत महासंगम, भारतीय लोक रस एवं ब्रज रसिक पदावली एल्बम — संपूर्ण बोल, राग व सीधे पद पाठ सहित।';
      canonicalUrl = `${bhavCanonicalDomain}/music`;
      customOgImage = `${bhavCanonicalDomain}/assets/albums/hero-sangeet-banner.webp`;
      customOgImageWidth = 1280;
      customOgImageHeight = 720;
      customOgImageAlt = 'वृन्दोपनिषद् नाद स्टूडियो संगीत एवं एल्बम संग्रह';
      entitySchema = {
        '@type': 'CollectionPage',
        '@id': `${canonicalUrl}#collection`,
        'name': 'वृन्दोपनिषद् नाद स्टूडियो संगीत एवं एल्बम',
        'description': description,
        'url': canonicalUrl,
        'hasPart': PUBLISHED_ALBUMS.map((album) => ({
          '@type': 'MusicAlbum',
          'name': `${album.titleDevanagari} (${album.title})`,
          'numTracks': album.trackIds.length,
          'image': `${bhavCanonicalDomain}${album.coverArtUrl}`,
          'url': `${bhavCanonicalDomain}/music/${encodeURIComponent(album.slug)}`,
        })),
      };
      extraSchemas.push({
        '@type': 'BreadcrumbList',
        '@id': `${canonicalUrl}#breadcrumb`,
        'itemListElement': [
          { '@type': 'ListItem', 'position': 1, 'name': 'वृन्दोपनिषद् 2.0', 'item': `${canonicalBaseDomain}/` },
          { '@type': 'ListItem', 'position': 2, 'name': 'संगीत एवं एल्बम', 'item': canonicalUrl },
        ],
      });
    }
  } else if (pathname === '/glossary') {
    title = `ब्रज रस शब्दकोश (${brajGlossaryList.length} पारिभाषिक शब्द) • Braj Glossary | वृन्दोपनिषद् 2.0`;
    description = 'नित्य निकुंज, केलि विलास, सहज जोरी, अनन्य धर्म, सखी भाव, रस उपासना सहित ब्रज भक्ति साहित्य के प्रामाणिक पारिभाषिक शब्दों का अर्थ व संदर्भ।';
    canonicalUrl = `${bhavCanonicalDomain}/glossary`;
    entitySchema = {
      '@type': 'DefinedTermSet',
      '@id': `${canonicalUrl}#termset`,
      'name': 'ब्रज रस एवं निकुंज उपासना शब्दकोश',
      'description': description,
      'url': canonicalUrl,
      'hasDefinedTerm': brajGlossaryList.map((g) => ({
        '@type': 'DefinedTerm',
        'name': g.term,
        'description': g.meaningDevanagari,
        'url': `${canonicalBaseDomain}/glossary/${encodeURIComponent(g.id)}`,
      })),
    };
    dynamicRootHtml = `
      <article class="sanctuary-ssr-content" style="max-width: 860px; margin: 0 auto; padding: 2.5rem 1.25rem; font-family: 'Noto Serif Devanagari', serif;">
        <h1 style="font-size: 2rem; font-weight: 700; color: #1c1917; margin-bottom: 0.75rem;">📖 ब्रज रस शब्दकोश (${brajGlossaryList.length} पारिभाषिक पद)</h1>
        <p style="font-size: 1.05rem; color: #44403c; margin-bottom: 1.5rem;">${description}</p>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 1rem;">
          ${brajGlossaryList.map((g) => `
            <a href="/glossary/${encodeURIComponent(g.id)}" style="display: block; padding: 1.25rem; background: #fffbeb; border: 1px solid #fde68a; border-radius: 0.75rem; color: #1c1917; text-decoration: none;">
              <h2 style="font-size: 1.15rem; font-weight: 700; color: #78350f; margin: 0 0 0.35rem 0;">${g.term}</h2>
              <p style="font-size: 0.85rem; color: #b45309; margin: 0 0 0.5rem 0;">${g.transliteration}</p>
              <p style="font-size: 0.9rem; color: #44403c; margin: 0;">${g.meaningDevanagari}</p>
            </a>
          `).join('')}
        </div>
      </article>
    `;
  } else if (pathname.startsWith('/glossary/')) {
    const termSlug = decodeURIComponent(pathname.slice('/glossary/'.length)).trim();
    const g = getGlossaryMap().get(termSlug);
    if (!g) return notFoundResponse('यह शब्दकोश प्रविष्टि उपलब्ध नहीं है (Glossary Term Not Found)');
    title = `${g.term} (${g.transliteration}) — अर्थ एवं ब्रज रस संदर्भ | वृन्दोपनिषद् 2.0`;
    description = `${g.meaningDevanagari}${g.context ? ` संदर्भ: ${g.context}` : ''}`;
    canonicalUrl = `${bhavCanonicalDomain}/glossary/${encodeURIComponent(g.id)}`;
    const termVariations = resolveDarshanVariations(
      {
        granthaId: g.id,
        category: g.transliteration || 'ब्रज रस सिद्धांत',
        subtitle: g.term,
        textSnippet: `${g.meaningDevanagari} ${g.context || ''}`,
        verseSeed: g.id,
      },
      4
    );
    const termDarshan = termVariations[0];
    const termImgRel = termDarshan?.src || '/assets/darshan/barsana-nikunj-lata.webp';
    customOgImage = toBhavAssetUrl(termImgRel, bhavCanonicalDomain);
    customOgImageWidth = termDarshan?.width || 1254;
    customOgImageHeight = termDarshan?.height || 1254;
    customOgImageAlt = `${g.term} (${g.transliteration}) — ${termDarshan?.label || 'ब्रज रस शब्दकोश दर्शन'} | वृन्दोपनिषद्`;
    entitySchema = {
      '@type': 'DefinedTerm',
      '@id': `${canonicalUrl}#term`,
      'name': g.term,
      'alternateName': g.transliteration,
      'description': g.meaningDevanagari,
      'image': buildSchemaImageObjects(termVariations, bhavCanonicalDomain, g.term, g.transliteration),
      'inDefinedTermSet': {
        '@type': 'DefinedTermSet',
        'name': 'ब्रज रस एवं निकुंज उपासना शब्दकोश',
        'url': `${canonicalBaseDomain}/glossary`,
      },
      'url': canonicalUrl,
    };
    extraSchemas.push({
      '@type': 'BreadcrumbList',
      '@id': `${canonicalUrl}#breadcrumb`,
      'itemListElement': [
        { '@type': 'ListItem', 'position': 1, 'name': 'वृन्दोपनिषद् 2.0', 'item': `${canonicalBaseDomain}/` },
        { '@type': 'ListItem', 'position': 2, 'name': 'ब्रज शब्दकोश', 'item': `${canonicalBaseDomain}/glossary` },
        { '@type': 'ListItem', 'position': 3, 'name': g.term, 'item': canonicalUrl },
      ],
    });
    dynamicRootHtml = `
      <article class="sanctuary-ssr-content" style="max-width: 780px; margin: 0 auto; padding: 2.5rem 1.25rem; font-family: 'Noto Serif Devanagari', serif;">
        <nav style="margin-bottom: 1.5rem; font-size: 0.875rem; color: #b45309;">
          <a href="/" style="color: #b45309; text-decoration: none;">वृन्दोपनिषद् 2.0</a> &rsaquo; <a href="/glossary" style="color: #b45309; text-decoration: none;">ब्रज शब्दकोश</a> &rsaquo; <span>${g.term}</span>
        </nav>
        <h1 style="font-size: 2rem; font-weight: 700; color: #1c1917; margin-bottom: 0.5rem;">${g.term}</h1>
        <p style="font-size: 1rem; color: #b45309; margin-bottom: 1.25rem;">${g.transliteration}</p>
        ${buildSsrDarshanGalleryHtml(termVariations, g.term, g.transliteration)}
        <p style="font-size: 1.15rem; line-height: 1.8; color: #1c1917; margin-bottom: 1rem;">${g.meaningDevanagari}</p>
        ${g.context ? `<blockquote style="padding: 1rem; background: #fffbeb; border-left: 4px solid #d97706; border-radius: 0.5rem; color: #78350f;">${g.context}</blockquote>` : ''}
      </article>
    `;
  } else if (TOPICAL_GUIDES_META[pathname.replace(/^\/+/, '')]) {
    hasPrerenderedStaticRoot = true;
    const guideSlug = pathname.replace(/^\/+/, '');
    const gMeta = TOPICAL_GUIDES_META[guideSlug];
    title = gMeta.title;
    description = gMeta.description;
    canonicalUrl = `${bhavCanonicalDomain}/${guideSlug}`;
    const isAdminGuide = ['privacy', 'terms', 'contact'].includes(guideSlug);
    const guideVariations = !isAdminGuide
      ? resolveDarshanVariations(
          {
            granthaId: guideSlug,
            category: gMeta.title,
            textSnippet: gMeta.description,
            verseSeed: guideSlug,
          },
          4
        )
      : [];
    const guideDarshan = guideVariations[0] || null;
    const guideImgRel = guideDarshan?.src || '/assets/temples/banke-bihari-v2.webp';
    customOgImage = toBhavAssetUrl(guideImgRel, bhavCanonicalDomain);
    customOgImageWidth = guideDarshan?.width || 1200;
    customOgImageHeight = guideDarshan?.height || 1200;
    customOgImageAlt = isAdminGuide
      ? `${gMeta.title} — वृन्दोपनिषद् 2.0`
      : `${gMeta.title} — ${guideDarshan?.label || 'श्री वृन्दावन दर्शन चित्र'} | वृन्दोपनिषद् 2.0`;
    entitySchema = {
      '@type': 'Article',
      '@id': `${canonicalUrl}#article`,
      'headline': gMeta.title,
      'description': gMeta.description,
      'inLanguage': ['hi', 'en'],
      'author': {
        '@type': 'Organization',
        'name': 'वृन्दोपनिषद् 2.0',
        'url': `${canonicalBaseDomain}/`,
      },
      'publisher': {
        '@type': 'ReligiousOrganization',
        'name': 'वृन्दोपनिषद् 2.0',
        'url': `${canonicalBaseDomain}/`,
      },
      'datePublished': '2026-01-15T00:00:00+05:30',
      'dateModified': '2026-11-27T00:00:00+05:30',
      'image': guideVariations.length
        ? buildSchemaImageObjects(guideVariations, bhavCanonicalDomain, gMeta.title)
        : {
            '@type': 'ImageObject',
            'url': customOgImage,
            'caption': customOgImageAlt,
          },
      'mainEntityOfPage': {
        '@type': 'WebPage',
        '@id': canonicalUrl,
      },
      'url': canonicalUrl,
    };
    if (gMeta.faqs && gMeta.faqs.length > 0) {
      extraSchemas.push({
        '@type': 'FAQPage',
        '@id': `${canonicalUrl}#faq`,
        'mainEntity': gMeta.faqs.map((item) => ({
          '@type': 'Question',
          'name': item.q,
          'acceptedAnswer': {
            '@type': 'Answer',
            'text': item.a,
          },
        })),
      });
    }
  } else {
    switch (activeTab) {
      case 'granthas': {
        const isPathRoot = isPathDomain && pathname === '/' && !qTab;
        title = isPathRoot
          ? 'सनातन महाग्रंथ पारायण पीठ • संपूर्ण वाल्मीकि रामायण, भागवत, रामचरितमानस, भगवद्गीता | वृन्दोपनिषद्'
          : 'Sanatan Mahagranth Parayana • संपूर्ण वाल्मीकि रामायण (७ काण्ड), भागवत, गीता | वृन्दोपनिषद् 2.0';
        description = `सनातन महाग्रंथ पारायण पीठ (${isBhavHost ? 'bhav.vrindopnishad.in' : 'path.vrindopnishad.in'})। महर्षि वाल्मीकि रामायण (६४८ सर्ग), श्रीमद्भागवत महापुराण (३३५ अध्याय), श्री रामचरितमानस (७ काण्ड), श्रीमद्भगवद्गीता एवं श्री दुर्गा सप्तशती के ३९,२३८ प्रामाणिक श्लोकों का संपूर्ण मूल पाठ व अर्थ।`;
        canonicalUrl = isPathRoot ? 'https://path.vrindopnishad.in/' : `${canonicalBaseDomain}/granthas`;
        hasPrerenderedStaticRoot = false;
        customKeywords = 'Valmiki Ramayana, Shrimad Bhagavatam, Ramcharitmanas, Bhagavad Gita, Durga Saptashati, Sanatan Mahagranth Parayana, Sanskrit Shlokas Hindi Meaning';
        entitySchema = {
          '@type': 'CollectionPage',
          '@id': `${canonicalUrl}#collection`,
          'name': 'सनातन महाग्रंथ पारायण पीठ • ५ अमर महाकाव्य एवं ३९,२३८ प्रामाणिक श्लोक',
          'url': canonicalUrl,
          'description': description,
          'inLanguage': ['sa', 'hi', 'en'],
          'isPartOf': { '@id': `${canonicalBaseDomain}/#website` },
          'relatedLink': [
            isBhavHost ? 'https://path.vrindopnishad.in/' : 'https://bhav.vrindopnishad.in/',
            `${canonicalBaseDomain}/llms.txt`,
            `${canonicalBaseDomain}/.well-known/mcp/server-card.json`,
          ],
          'mainEntity': {
            '@type': 'ItemList',
            'itemListElement': [
              ...Object.entries(EPICS_META).map(([id, meta], idx) => ({
                '@type': 'ListItem',
                'position': idx + 1,
                'name': meta.name,
                'url': `${canonicalBaseDomain}/grantha/${id}`,
              })),
              ...granthasList.filter((g) => !EPICS_META[g.id]).map((g, idx) => ({
                '@type': 'ListItem',
                'position': Object.keys(EPICS_META).length + idx + 1,
                'name': g.name,
                'url': `${canonicalBaseDomain}/grantha/${g.id}`,
              })),
            ],
          },
        };
        dynamicRootHtml = `
          <article class="sanctuary-ssr-content" style="max-width: 860px; margin: 0 auto; padding: 2.5rem 1.25rem; font-family: 'Laila', 'Noto Serif Devanagari', serif; line-height: 1.8;">
            <header style="margin-bottom: 2rem; border-bottom: 2px solid #fef3c7; padding-bottom: 1.5rem;">
              <span style="display: inline-block; padding: 0.25rem 0.75rem; border-radius: 9999px; font-size: 0.75rem; font-weight: 600; background-color: #fef3c7; color: #92400e; margin-bottom: 0.75rem;">सनातन महाग्रंथ पारायण पीठ • ३९,२३८ श्लोक व १,०२१ अध्याय</span>
              <h1 style="font-size: 2.25rem; font-weight: 700; color: #1c1917; margin: 0 0 0.5rem 0;">५ अमर सनातन महाकाव्य एवं २४ रसिक वाणी ग्रंथ</h1>
              <p style="font-size: 1.05rem; color: #57534e; margin: 0;">श्रीमद् वाल्मीकि रामायण (७ काण्ड), श्रीमद्भागवत महापुराण (१२ स्कन्ध), श्री रामचरितमानस, श्रीमद्भगवद्गीता, श्री दुर्गा सप्तशती एवं २४ प्रामाणिक रसिक ग्रंथ • मूल पाठ व अनुक्रमणिका</p>
              <nav aria-label="Vrindopnisad Navigation" style="display: flex; flex-wrap: wrap; gap: 0.75rem; margin-top: 1rem; font-size: 0.85rem;">
                <a href="${canonicalBaseDomain}/padavali" style="color: #78350f; background: #fef3c7; padding: 0.3rem 0.75rem; border-radius: 9999px; text-decoration: none; font-weight: 600;">ब्रज रसिक वाणी व पदावली</a>
                <a href="${canonicalBaseDomain}/sitemap.xml" style="color: #57534e; padding: 0.3rem 0.65rem; border: 1px solid #e7e5e4; border-radius: 9999px; text-decoration: none;">Sitemap Index</a>
                <a href="${canonicalBaseDomain}/llms.txt" style="color: #57534e; padding: 0.3rem 0.65rem; border: 1px solid #e7e5e4; border-radius: 9999px; text-decoration: none;">AI Context (llms.txt)</a>
                <a href="${canonicalBaseDomain}/.well-known/mcp/server-card.json" style="color: #57534e; padding: 0.3rem 0.65rem; border: 1px solid #e7e5e4; border-radius: 9999px; text-decoration: none;">MCP Server</a>
              </nav>
            </header>
            <section style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 1.25rem;">
              ${Object.entries(EPICS_META).map(([id, meta]) => `
                <div style="padding: 1.5rem; background: #fff; border: 1px solid #fde68a; border-radius: 0.75rem; box-shadow: 0 4px 12px rgba(217, 119, 6, 0.05);">
                  <h2 style="font-size: 1.35rem; font-weight: 700; color: #78350f; margin: 0 0 0.5rem 0;"><a href="/grantha/${id}" style="color: #b45309; text-decoration: none;">${meta.name}</a></h2>
                  <p style="font-size: 0.95rem; color: #78716c; margin: 0 0 0.75rem 0;">प्रणेता: <strong>${meta.author}</strong></p>
                  <p style="font-size: 0.9rem; line-height: 1.6; color: #44403c; margin: 0 0 1rem 0;">${meta.desc}</p>
                  <a href="/grantha/${id}" style="display: inline-block; padding: 0.4rem 0.85rem; background: #fef3c7; color: #92400e; border-radius: 9999px; font-size: 0.85rem; font-weight: 600; text-decoration: none;">संपूर्ण अध्याय एवं पारायण &rarr;</a>
                </div>
              `).join('')}
            </section>
            <section style="margin-top: 2rem; padding: 1.5rem; background: #fffbeb; border: 1px solid #fde68a; border-radius: 0.75rem;">
              <h2 style="font-size: 1.25rem; font-weight: 700; color: #78350f; margin: 0 0 1rem 0;">२४ प्रामाणिक रसिक वाणी व पद्यावली ग्रंथ</h2>
              <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 0.55rem;">
                ${granthasList.filter((g) => !EPICS_META[g.id]).map((g) => `<a href="/grantha/${encodeURIComponent(g.id)}" style="display: block; padding: 0.55rem 0.8rem; background: #fff; border: 1px solid #fde68a; border-radius: 0.5rem; color: #78350f; text-decoration: none; font-size: 0.92rem; font-weight: 600;">${escapeHtml(g.name)}</a>`).join('')}
              </div>
            </section>
            <section style="margin-top: 2rem; padding: 1.5rem; background: #fafaf9; border: 1px solid #e7e5e4; border-radius: 0.75rem;">
              <h2 style="font-size: 1.25rem; font-weight: 700; color: #78350f; margin: 0 0 1rem 0;">प्रमुख स्कन्ध, काण्ड व अध्याय सूचकांक</h2>
              <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 0.5rem;">
                ${(EPIC_SECTIONS['valmiki-ramayana'] || []).map((sec) => `<a href="/grantha/valmiki-ramayana/${sec.slug}" style="display: block; padding: 0.45rem 0.75rem; background: #fff; border: 1px solid #e7e5e4; border-radius: 0.45rem; color: #78350f; text-decoration: none; font-size: 0.9rem;">वाल्मीकि रामायण — ${sec.name}</a>`).join('')}
                ${(EPIC_SECTIONS['shrimad-bhagavatam'] || []).map((sec) => `<a href="/grantha/shrimad-bhagavatam/${sec.slug}" style="display: block; padding: 0.45rem 0.75rem; background: #fff; border: 1px solid #e7e5e4; border-radius: 0.45rem; color: #78350f; text-decoration: none; font-size: 0.9rem;">श्रीमद्भागवत — ${sec.name}</a>`).join('')}
                <a href="/grantha/ramcharitmanas/bal-kand" style="display: block; padding: 0.45rem 0.75rem; background: #fff; border: 1px solid #e7e5e4; border-radius: 0.45rem; color: #78350f; text-decoration: none; font-size: 0.9rem;">रामचरितमानस — बालकाण्ड</a>
                <a href="/grantha/ramcharitmanas/sundar-kand" style="display: block; padding: 0.45rem 0.75rem; background: #fff; border: 1px solid #e7e5e4; border-radius: 0.45rem; color: #78350f; text-decoration: none; font-size: 0.9rem;">रामचरितमानस — सुन्दरकाण्ड</a>
                <a href="/grantha/bhagavad-gita/adhyay-1" style="display: block; padding: 0.45rem 0.75rem; background: #fff; border: 1px solid #e7e5e4; border-radius: 0.45rem; color: #78350f; text-decoration: none; font-size: 0.9rem;">भगवद्गीता — अध्याय १ (अर्जुनविषादयोग)</a>
                <a href="/grantha/bhagavad-gita/adhyay-12" style="display: block; padding: 0.45rem 0.75rem; background: #fff; border: 1px solid #e7e5e4; border-radius: 0.45rem; color: #78350f; text-decoration: none; font-size: 0.9rem;">भगवद्गीता — अध्याय १२ (भक्तियोग)</a>
                <a href="/grantha/bhagavad-gita/adhyay-18" style="display: block; padding: 0.45rem 0.75rem; background: #fff; border: 1px solid #e7e5e4; border-radius: 0.45rem; color: #78350f; text-decoration: none; font-size: 0.9rem;">भगवद्गीता — अध्याय १८ (मोक्षसंन्यासयोग)</a>
                <a href="/grantha/durga-saptashati/adhyay-1" style="display: block; padding: 0.45rem 0.75rem; background: #fff; border: 1px solid #e7e5e4; border-radius: 0.45rem; color: #78350f; text-decoration: none; font-size: 0.9rem;">दुर्गा सप्तशती — प्रथम अध्याय</a>
              </div>
              <p style="margin: 1.25rem 0 0 0; font-size: 0.9rem; color: #57534e;">ब्रज रसिक वाणी, १४,०७७ पद व १२८ संत चरित्र हेतु: <a href="https://bhav.vrindopnishad.in/" style="color: #b45309; font-weight: 600;">bhav.vrindopnishad.in</a> • सनातन महाग्रंथ पारायण: <a href="https://path.vrindopnishad.in/" style="color: #b45309; font-weight: 600;">path.vrindopnishad.in</a></p>
            </section>
          </article>
        `;
        break;
      }
      case 'padavali':
        title = 'Braj Ras Padavali Repository • १४,०७७ पावन रसिक वाणी पद व २४ संकलन | वृन्दोपनिषद् 2.0';
        description = 'श्री हित चौरासी, केलिमाल, राधा सुधा निधि, सूरसागर, मीरा पदावली, बयालीस लीला सहित २४ प्रामाणिक ब्रज रसिक वाणी ग्रंथ व १२८ रसिक संतों के १४,०७७ पदों का अखंड संग्रह।';
        canonicalUrl = `${canonicalBaseDomain}/padavali`;
        break;
      case 'feed':
        title = 'Darshan Feed • नित्य वृन्दावन धाम दर्शन | वृन्दोपनिषद् 2.0 (Vrindopnishad)';
        description = 'श्री वृन्दावन धाम के प्रमुख मंदिरों के प्रत्यक्ष दर्शन, उत्सव, आरती व नित्य विलास।';
        canonicalUrl = `${canonicalBaseDomain}/feed`;
        break;
      case 'milestones':
        title = 'Devotion Milestones • अखंड निष्ठा व साधना सोपान | वृन्दोपनिषद् 2.0 (Vrindopnishad)';
        description = 'अखंड साधना स्ट्रीक, अंतरंग ध्यान सिद्धि एवं श्रीजी कृपा के पावन सोपान।';
        canonicalUrl = `${canonicalBaseDomain}/milestones`;
        break;
      default:
        title = 'वृन्दोपनिषद् 2.0 • Sacred Vrindavan Braj Ras Sanctuary, Sant Padavali & Daily Seva';
        description = 'श्री धाम वृन्दावन रसिक वाणी (हित चौरासी, केलिमाल, राधा सुधा निधि), २४ रसिक ग्रंथों के १४,०७७ ब्रज पद, १२८ संत चरित्र, नित्य पंचांग एवं अष्टयाम सेवा का प्रामाणिक डिजिटल आश्रम।';
        canonicalUrl = `${canonicalBaseDomain}/`;
        break;
    }
  }

  const response = await baseAssetPromise;
  consumedBaseAsset = true;
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('text/html')) {
    return response;
  }

  // Generate dynamic Schema.org JSON-LD
  const schemaGraph: Record<string, unknown>[] = [
    {
      '@type': 'WebSite',
      '@id': `${canonicalBaseDomain}/#website`,
      'name': isPathDomain ? 'वृन्दोपनिषद् पारायण पीठ (path.vrindopnishad.in)' : 'वृन्दोपनिषद् 2.0 (Vrindopnishad)',
      'url': `${canonicalBaseDomain}/`,
      'description': isPathDomain
        ? 'Digital sanctuary for Sanatan Mahagranth Parayana: Valmiki Ramayana (7 Kandas), Shrimad Bhagavatam (12 Skandhas), Ramcharitmanas, Bhagavad Gita & Durga Saptashati.'
        : 'Digital sanctuary for Vrindavan Braj Rasik Vani (14,492 padas across 24 collections), 128 Saints, Sanskrit Stotras & Live Ashtayama Seva.',
      'inLanguage': ['hi', 'sa', 'en'],
      'potentialAction': {
        '@type': 'SearchAction',
        'target': isPathDomain ? 'https://path.vrindopnishad.in/?tab=granthas&q={search_term_string}' : `${canonicalBaseDomain}/?tab=padavali&q={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    },
    {
      '@type': ['ReligiousOrganization', 'Organization'],
      '@id': `${canonicalBaseDomain}/#organization`,
      'name': 'वृन्दोपनिषद् 2.0 (Vrindopnishad)',
      'url': `${canonicalBaseDomain}/`,
      'email': 'connect@vrindopnishad.in',
      'logo': `${canonicalBaseDomain}/official-logo.svg`,
      'sameAs': [isBhavHost ? 'https://path.vrindopnishad.in/' : 'https://bhav.vrindopnishad.in/'],
    },
  ];

  if (entitySchema) {
    schemaGraph.push(entitySchema);
  }
  for (const extra of extraSchemas) {
    schemaGraph.push(extra);
  }

  const jsonLdString = JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': schemaGraph,
  });

  // Edge HTML rewriting (only run Panchang DOM selectors on Home/Smaran routes where markers exist)
  let rewriter = new HTMLRewriter()
    .on('title', new ElementTextModifier(title))
    .on('meta[name="title"]', new ElementAttributeModifier('content', title))
    .on('meta[name="description"]', new ElementAttributeModifier('content', description))
    .on('meta[property="og:title"]', new ElementAttributeModifier('content', title))
    .on('meta[property="og:description"]', new ElementAttributeModifier('content', description))
    .on('meta[property="og:url"]', new ElementAttributeModifier('content', canonicalUrl))
    .on('meta[name="twitter:url"]', new ElementAttributeModifier('content', canonicalUrl))
    .on('meta[name="twitter:title"]', new ElementAttributeModifier('content', title))
    .on('meta[name="twitter:description"]', new ElementAttributeModifier('content', description))
    .on('link[rel="canonical"]', new ElementAttributeModifier('href', canonicalUrl))
    .on(
      'link[rel="alternate"][type="application/rss+xml"]',
      new ElementAttributeModifier(
        'href',
        isPathDomain ? 'https://path.vrindopnishad.in/feed-path.xml' : 'https://bhav.vrindopnishad.in/feed.xml'
      )
    )
    .on('script#vrindopnisad-schema', new ElementTextModifier(jsonLdString));

  if (pathname === '/' || pathname === '/smaran') {
    const livePanchang = computePanchangForDate(new Date());
    rewriter = rewriter
      .on(
        '[data-ssr-date-label]',
        new ElementTextModifier(`${livePanchang.weekdayDevanagari || livePanchang.weekdayShort} • ${livePanchang.gregorianLabel}`)
      )
      .on('[data-ssr-today-date]', new ElementTextModifier(livePanchang.gregorianLabel))
      .on(
        '[data-ssr-tithi-label]',
        new ElementTextModifier(
          `${livePanchang.masaDevanagari} ${livePanchang.pakshaDevanagari} ${livePanchang.tithiNameDevanagari} • ${livePanchang.nakshatraDevanagari} नक्षत्र`
        )
      )
      .on(
        '[data-ssr-occasion-label]',
        new ElementTextModifier(livePanchang.specialOccasionDevanagari || '')
      )
      .on(
        '[data-ssr-marquee-id="panchang"]',
        new ElementTextModifier(
          `${livePanchang.masaDevanagari} ${livePanchang.pakshaDevanagari} ${livePanchang.tithiNameDevanagari} • ${livePanchang.nakshatraDevanagari} नक्षत्र${livePanchang.specialOccasionDevanagari ? ` • ${livePanchang.specialOccasionDevanagari}` : ''}`
        )
      );
  }

  if (customKeywords) {
    rewriter = rewriter.on('meta[name="keywords"]', new ElementAttributeModifier('content', customKeywords));
  }
  if (customOgImage) {
    rewriter = rewriter
      .on('meta[property="og:image"]', new ElementAttributeModifier('content', customOgImage))
      .on('meta[name="twitter:image"]', new ElementAttributeModifier('content', customOgImage));
  }
  const effectiveOgAlt = customOgImageAlt || `${title} — वृन्दोपनिषद् 2.0 दिव्य दर्शन चित्र`;
  rewriter = rewriter
    .on('meta[property="og:image:width"]', new ElementAttributeModifier('content', String(customOgImageWidth)))
    .on('meta[property="og:image:height"]', new ElementAttributeModifier('content', String(customOgImageHeight)))
    .on('meta[property="og:image:alt"]', new ElementAttributeModifier('content', effectiveOgAlt))
    .on('meta[name="twitter:image:alt"]', new ElementAttributeModifier('content', effectiveOgAlt));

  // Inject dynamic SSR markup once: into #seo-prerender when #root is already statically pre-rendered, or into #root otherwise
  if (dynamicRootHtml) {
    if (hasPrerenderedStaticRoot) {
      rewriter = rewriter.on('#seo-prerender', new ElementHtmlModifier(dynamicRootHtml));
    } else {
      rewriter = rewriter.on('#root', new ElementHtmlModifier(dynamicRootHtml));
    }
  }

  if (prevLinkUrl || nextLinkUrl) {
    const linkTags = [
      prevLinkUrl ? `<link rel="prev" href="${prevLinkUrl}" />` : '',
      nextLinkUrl ? `<link rel="next" href="${nextLinkUrl}" />` : '',
    ].filter(Boolean).join('');
    rewriter = rewriter.on('head', {
      element(el: CFElement) {
        el.append(linkTags, { html: true });
      },
    });
  }

  if (isStaging) {
    rewriter = rewriter.on('meta[name="robots"]', new ElementAttributeModifier('content', 'noindex, nofollow'));
  }

  const resHeaders = new Headers(response.headers);
  resHeaders.set('Content-Type', 'text/html; charset=UTF-8');
  if (!isStaging) {
    resHeaders.append('Link', `</llms.txt>; rel="alternate"; type="text/plain"; title="LLMs Context"`);
    resHeaders.append('Link', `</openapi.json>; rel="service-desc"; type="application/openapi+json"`);
    resHeaders.append('Link', `</.well-known/mcp/server-card.json>; rel="mcp-server"; type="application/json"`);
    resHeaders.set('Vary', 'Accept');
  }
  if (isStaging) {
    resHeaders.set('X-Robots-Tag', 'noindex, nofollow');
  } else if (pathname === '/') {
    // Homepage POP cache key already includes IST date (_d) and deploy _ecv, safe for 15m CDN + 60s browser freshness
    resHeaders.set('Cache-Control', 'public, max-age=60, s-maxage=900, stale-while-revalidate=3600');
    resHeaders.set('CDN-Cache-Control', 'public, max-age=900, stale-while-revalidate=3600');
    resHeaders.set('Cloudflare-CDN-Cache-Control', 'public, max-age=900, stale-while-revalidate=3600');
  } else {
    // Immutable/versioned SSR pages are keyed in caches.default by _ecv=${EDGE_CACHE_VERSION}; cache 7d at Cloudflare CDN
    resHeaders.set('Cache-Control', 'public, max-age=300, s-maxage=604800, stale-while-revalidate=604800');
    resHeaders.set('CDN-Cache-Control', 'public, max-age=604800, stale-while-revalidate=604800');
    resHeaders.set('Cloudflare-CDN-Cache-Control', 'public, max-age=604800, stale-while-revalidate=604800');
  }

  return rewriter.transform(
    new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: resHeaders,
    })
  );
  } finally {
    if (!consumedBaseAsset) {
      const cleanup = baseAssetPromise.then((r) => r.body?.cancel?.()).catch(() => {});
      if (typeof context.waitUntil === 'function') context.waitUntil(cleanup);
    }
  }
};
