/**
 * Vrindopnisad 2.0 - Edge Data Sharder
 * Partitions heavy static datasets (~12.6 MB total) into tiny FNV-1a hashed
 * and pre-paginated JSON shards under public/data/edge/ so Cloudflare Pages Functions
 * stay well below the $0 Free Tier 10 ms CPU ceiling and ~128 MB heap cap.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

function fnv1aHex(input, buckets) {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return ((h >>> 0) % buckets).toString(16).padStart(2, '0');
}

function safeDecodeDeep(value, maxDepth = 3) {
  if (!value) return '';
  let current = value;
  for (let i = 0; i < maxDepth; i++) {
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

function stripSaintHonorifics(value) {
  if (!value) return '';
  return value
    .trim()
    .toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, ' ')
    .replace(/\s+(?:की\s+(?:वाणी|बानी|वानी)|ग्रंथावली|पदावली)$/g, '')
    .replace(/^(?:(?:ललिता\s*अवतार|विशाखा\s*अवतार|रसिक\s*अनन्य|भक्त\s*शिरोमणि|श्री\s*जी|श्री|संत|गोस्वामी|स्वामी|महाकवि|श्रीमहाकवी|भक्त|महाप्रभु|परम\s*पूज्य|जगद्गुरु|जगदगुरु|जगद्गुरू|जगदगुरू|जगदुगुरु|आचार्य|चाचा|डंडी\s*स्वामी|दंडी\s*स्वामी)\s+)+/g, '')
    .replace(/^(?:(?:shri|sri|sant|goswami|swami|mahakavi|bhakt|mahaprabhu|acharya|jagadguru)[-\s]+)+/g, '')
    .replace(/(?:\s+(?:जी|जू|जु|महाराज|महराज|महाप्रभु|देवाचार्य|गोस्वामी|स्वामी|बाबा))+$/g, '')
    .replace(/(?:[-\s]+(?:ji|mahaprabhu|maharaj))+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function compactSaintKey(value) {
  return stripSaintHonorifics(safeDecodeDeep(value))
    .replace(/ठ्ठ/g, 'ट्ठ')
    .replace(/बानी$/g, 'वाणी')
    .replace(/[ंँ]/g, '')
    .replace(/श|ष/g, 'स')
    .replace(/[\s\-_.]+/g, '')
    .trim();
}

function normPadKey(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/^[-_]+/, '')
    .replace(/\.+$/, '')
    .replace(/-[0-9a-f]{4,8}$/i, '')
    .replace(/(?:his-holiness|murali-?av[ai]?tar|lalita-?av[ai]?tar|vishakya-?av[ai]?tar|pad-?written-?by|kirtan-?written-?by|quote-?by|from)-/g, '')
    .replace(/shri-?/g, 'sri')
    .replace(/sri-?/g, 'sri')
    .replace(/hita-?/g, 'hit')
    .replace(/hariv[ai]?nsh/g, 'hrbns')
    .replace(/ch[ae]tur(?:asi)?|chaurasi/g, 'chrs')
    .replace(/bayal(?:is|ees)|byal(?:is|ees)/g, 'byl')
    .replace(/l(?:ee|i)la/g, 'll')
    .replace(/dhruv[ai]?das/g, 'dhrvds')
    .replace(/anand[ai]?ghan/g, 'nndgn')
    .replace(/par[ai]?man[an]+d[a]?/g, 'prmnnd')
    .replace(/kripalu-?ji(?:-?maharaj[a]?)?/g, 'krplj')
    .replace(/vrish[ai]?bhanu?/g, 'brsbhn')
    .replace(/v|w/g, 'b')
    .replace(/ph/g, 'f')
    .replace(/sh/g, 's')
    .replace(/ae|ai|ay|ey|ei/g, 'e')
    .replace(/au|ou|ao/g, 'o')
    .replace(/[aeiouyw,-]+/g, '')
    .replace(/(.)\1+/g, '$1');
}

function extractChapterSampleTitle(openingVerse, fallbackName) {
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

const EPIC_SECTION_ORDER = {
  'shrimad-bhagavatam': [
    'skandh-1', 'skandh-2', 'skandh-3', 'skandh-4', 'skandh-5', 'skandh-6',
    'skandh-7', 'skandh-8', 'skandh-9', 'skandh-10', 'skandh-11', 'skandh-12',
  ],
  'valmiki-ramayana': [
    'bal-kand', 'ayodhya-kand', 'aranya-kand', 'kishkindha-kand',
    'sundar-kand', 'yuddha-kand', 'uttar-kand',
  ],
};

function readJson(relPath, fallback = {}) {
  const full = path.resolve(projectRoot, relPath);
  if (!fs.existsSync(full)) return fallback;
  return JSON.parse(fs.readFileSync(full, 'utf-8'));
}

function writeJson(absPath, data) {
  fs.mkdirSync(path.dirname(absPath), { recursive: true });
  fs.writeFileSync(absPath, JSON.stringify(data), 'utf-8');
}

export function generateEdgeShards() {
  const t0 = Date.now();
  const outRoot = path.resolve(projectRoot, 'public/data/edge');
  fs.rmSync(outRoot, { recursive: true, force: true });
  fs.mkdirSync(outRoot, { recursive: true });

  let filesWritten = 0;
  const emit = (relPath, data) => {
    writeJson(path.join(outRoot, relPath), data);
    filesWritten++;
  };

  // 1. Shard padaSnippetsEdge.json across 256 buckets (~160-190 KB raw / ~25 KB Brotli each)
  const padaSnippets = readJson('src/data/padaSnippetsEdge.json', {});
  const padaBuckets = Array.from({ length: 256 }, () => ({}));
  const granthaCrawl = {};
  const saintCrawl = {};
  const celebrated = [];
  const prefBuckets = Array.from({ length: 32 }, () => []);
  const skBuckets = new Map();

  for (const [slug, tuple] of Object.entries(padaSnippets)) {
    const bHex = fnv1aHex(slug.toLowerCase(), 256);
    padaBuckets[parseInt(bHex, 16)][slug] = tuple;

    const title = tuple[0] || '';
    const author = tuple[1] || '';
    const granthaId = tuple[2] || '';

    if ((granthaId === 'hit-chaurasi' || granthaId === 'kelimal') && celebrated.length < 100) {
      celebrated.push(slug);
    }
    if (granthaId) {
      if (!granthaCrawl[granthaId]) granthaCrawl[granthaId] = [];
      granthaCrawl[granthaId].push([slug, title]);
    }
    if (author) {
      if (!saintCrawl[author]) saintCrawl[author] = [];
      saintCrawl[author].push([slug, title]);
    }

    if (slug.length >= 2) {
      const pHex = fnv1aHex(slug.slice(0, 2).toLowerCase(), 32);
      prefBuckets[parseInt(pHex, 16)].push(slug);
    }

    const sk = normPadKey(slug);
    if (sk.length >= 20) {
      const lead = /^[a-z0-9]$/.test(sk[0]) ? sk[0] : '_';
      let arr = skBuckets.get(lead);
      if (!arr) {
        arr = [];
        skBuckets.set(lead, arr);
      }
      arr.push([slug, sk]);
    }
  }

  // Build compact pad->themes map, ragaName->slug map, and precomputed backchain/prevNext metadata
  const padaAliases = readJson('src/data/padaAliases.json', {});
  const legacyRedirects = readJson('src/data/legacySlugRedirects.json', {});
  const ragaIndex = readJson('src/data/ragaIndex.json', {});
  const ragaNameToSlug = new Map();
  for (const [rSlug, info] of Object.entries(ragaIndex)) {
    if (info?.name) ragaNameToSlug.set(info.name.trim().toLowerCase(), rSlug);
  }

  const themeHubs = readJson('src/data/themeHubs.json', {});
  const padThemeMap = new Map();
  for (const theme of Object.values(themeHubs)) {
    if (!theme?.slug || !Array.isArray(theme.padas)) continue;
    for (const pSlug of theme.padas) {
      let arr = padThemeMap.get(pSlug);
      if (!arr) {
        arr = [];
        padThemeMap.set(pSlug, arr);
      }
      if (arr.length < 4) {
        arr.push({
          slug: theme.slug,
          nameDevanagari: theme.nameDevanagari,
          nameEnglish: theme.nameEnglish,
        });
      }
    }
  }

  const granthaPosMap = new Map();
  for (const [gId, list] of Object.entries(granthaCrawl)) {
    const m = new Map();
    list.forEach(([s], idx) => m.set(s, idx));
    granthaPosMap.set(gId, m);
  }

  const hashSlug32 = (s) => {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  };

  const padaMetaBuckets = Array.from({ length: 256 }, () => ({}));
  for (const [slug, tuple] of Object.entries(padaSnippets)) {
    const bIdx = parseInt(fnv1aHex(slug.toLowerCase(), 256), 16);
    const author = tuple[1] || '';
    const granthaId = tuple[2] || '';
    const prevSlug = tuple[4] || '';
    const nextSlug = tuple[5] || '';
    const ragName = tuple[6] || '';
    const prevEff = (prevSlug && padaAliases[prevSlug]) || prevSlug;
    const nextEff = (nextSlug && padaAliases[nextSlug]) || nextSlug;
    const pt = prevEff && padaSnippets[prevEff] ? padaSnippets[prevEff][0] : undefined;
    const nt = nextEff && padaSnippets[nextEff] ? padaSnippets[nextEff][0] : undefined;
    const rs = ragName ? ragaNameToSlug.get(ragName.trim().toLowerCase()) || undefined : undefined;
    const th = padThemeMap.get(slug);

    const seen = new Set([slug]);
    const bc = [];
    const pushBc = (candSlug, candTitle, code) => {
      const eff = padaAliases[candSlug] || candSlug;
      if (!eff || seen.has(eff) || !padaSnippets[eff]) return;
      seen.add(eff);
      bc.push([eff, candTitle || padaSnippets[eff][0] || '', code]);
    };

    const gList = granthaCrawl[granthaId] || [];
    if (gList.length > 1) {
      const pos = granthaPosMap.get(granthaId)?.get(slug);
      const anchor = pos !== undefined ? pos : hashSlug32(slug) % gList.length;
      for (const st of [-2, -1, 1, 2, 7, 29, 97, 313]) {
        if (bc.length >= 6) break;
        const idx = ((anchor + st) % gList.length + gList.length) % gList.length;
        pushBc(gList[idx][0], gList[idx][1], 'g');
      }
    }

    const sList = saintCrawl[author] || [];
    if (sList.length > 1) {
      const h = hashSlug32(slug);
      for (let i = 0; i < Math.min(sList.length, 4) && bc.length < 9; i++) {
        const idx = (h + i * 7 + 1) % sList.length;
        pushBc(sList[idx][0], sList[idx][1], 's');
      }
    }

    const ragaPadas = rs ? ragaIndex[rs]?.padas : undefined;
    if (ragaPadas && ragaPadas.length > 1) {
      const h = hashSlug32(slug);
      for (let i = 0; i < Math.min(ragaPadas.length, 4) && bc.length < 11; i++) {
        pushBc(ragaPadas[(h + i * 5 + 3) % ragaPadas.length], '', 'r');
      }
    }

    if (th && th.length > 0 && bc.length < 12) {
      const tPadas = themeHubs[th[0].slug]?.padas;
      if (tPadas && tPadas.length > 1) {
        const h = hashSlug32(slug);
        pushBc(tPadas[(h + 11) % tPadas.length], '', 't');
      }
    }

    const metaRec = {};
    if (pt) metaRec.pt = pt;
    if (nt) metaRec.nt = nt;
    if (rs) metaRec.rs = rs;
    if (th && th.length > 0) metaRec.th = th;
    if (bc.length > 0) metaRec.bc = bc;
    if (prevEff && prevEff !== prevSlug) metaRec.pe = prevEff;
    if (nextEff && nextEff !== nextSlug) metaRec.ne = nextEff;
    padaMetaBuckets[bIdx][slug] = metaRec;
  }

  for (let i = 0; i < 256; i++) {
    emit(`padas/${i.toString(16).padStart(2, '0')}.json`, {
      t: padaBuckets[i],
      m: padaMetaBuckets[i],
    });
  }
  for (let i = 0; i < 32; i++) {
    emit(`recovery/pref-${i.toString(16).padStart(2, '0')}.json`, prefBuckets[i]);
  }
  for (const [lead, arr] of skBuckets.entries()) {
    emit(`recovery/sk-${lead}.json`, arr);
  }

  const PAGE_SIZE = 100;
  for (const [gId, list] of Object.entries(granthaCrawl)) {
    const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    emit(`crawl/grantha/${gId}/meta.json`, { total: list.length, pages });
    for (let p = 1; p <= pages; p++) {
      emit(`crawl/grantha/${gId}/p${p}.json`, list.slice((p - 1) * PAGE_SIZE, p * PAGE_SIZE));
    }
  }

  // Paginate saintCrawl by author hash + emit compact directory (~8 KB)
  const saintsDir = [];
  for (const [author, list] of Object.entries(saintCrawl)) {
    const ck = compactSaintKey(author) || author.toLowerCase();
    const aKey = `${fnv1aHex(author, 256)}${fnv1aHex(author + ':', 256)}${fnv1aHex(':' + author, 256)}`;
    const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    saintsDir.push([author, ck, aKey, list.length, pages]);
    for (let p = 1; p <= pages; p++) {
      emit(`crawl/saint/${aKey}/p${p}.json`, list.slice((p - 1) * PAGE_SIZE, p * PAGE_SIZE));
    }
  }
  emit('crawl/saints-dir.json', saintsDir);

  // Small celebrated list imported at compile-time (~3 KB)
  writeJson(path.resolve(projectRoot, 'src/data/celebratedPadas.json'), celebrated);

  // 2. Shard padaAliases.json + legacySlugRedirects.json (32 combined buckets)
  const aliasBuckets = Array.from({ length: 32 }, () => ({ a: {}, l: {} }));
  for (const [k, v] of Object.entries(padaAliases)) {
    const hex = fnv1aHex(k.toLowerCase(), 32);
    aliasBuckets[parseInt(hex, 16)].a[k] = v;
  }
  for (const [k, v] of Object.entries(legacyRedirects)) {
    const hex = fnv1aHex(k.toLowerCase(), 32);
    aliasBuckets[parseInt(hex, 16)].l[k] = v;
  }
  for (let i = 0; i < 32; i++) {
    emit(`aliases/${i.toString(16).padStart(2, '0')}.json`, aliasBuckets[i]);
  }

  // 3. Split chapterSnippets.json into slim sorted list (~80 KB max) + 8 shards per epic (~45 KB max)
  const chapterSnippets = readJson('src/data/chapterSnippets.json', {});
  const epicChapters = {};
  for (const [k, raw] of Object.entries(chapterSnippets)) {
    const ch = raw || {};
    const gId = ch.granthaId || k.split(':')[0];
    const chId = ch.chapterId || k.slice(gId.length + 1);
    if (!gId) continue;
    if (!epicChapters[gId]) epicChapters[gId] = { shards: Array.from({ length: 8 }, () => ({})), list: [] };
    const sHex = fnv1aHex(chId.toLowerCase(), 8);
    epicChapters[gId].shards[parseInt(sHex, 16)][chId] = ch;
    epicChapters[gId].list.push({
      id: chId,
      chapterName: ch.chapterName || chId,
      verseCount: ch.verseCount || 0,
      sampleTitle: extractChapterSampleTitle(ch.openingVerse || '', ch.chapterName || chId),
    });
  }
  for (const [gId, payload] of Object.entries(epicChapters)) {
    const secOrder = EPIC_SECTION_ORDER[gId] || [];
    const secRank = new Map(secOrder.map((s, idx) => [s, idx]));
    payload.list.sort((a, b) => {
      const aSec = secOrder.find((s) => a.id.startsWith(`${s}-`)) || '';
      const bSec = secOrder.find((s) => b.id.startsWith(`${s}-`)) || '';
      const ra = secRank.has(aSec) ? secRank.get(aSec) : 999;
      const rb = secRank.has(bSec) ? secRank.get(bSec) : 999;
      if (ra !== rb) return ra - rb;
      const na = parseInt(a.id.match(/(\d+)$/)?.[1] || '0', 10);
      const nb = parseInt(b.id.match(/(\d+)$/)?.[1] || '0', 10);
      return na - nb;
    });
    emit(`chapters/${gId}/list.json`, payload.list);
    for (let i = 0; i < 8; i++) {
      emit(`chapters/${gId}/${i.toString(16).padStart(2, '0')}.json`, payload.shards[i]);
    }
  }

  // 4. Split ragaIndex.json into meta.json (~6 KB) + 16 padas shards
  const ragaMeta = [];
  const ragaShards = Array.from({ length: 16 }, () => ({}));
  for (const [rSlug, info] of Object.entries(ragaIndex)) {
    const padas = Array.isArray(info?.padas) ? info.padas : [];
    const name = info?.name || rSlug;
    ragaMeta.push([rSlug, name, padas.length]);
    const hex = fnv1aHex(rSlug.toLowerCase(), 16);
    ragaShards[parseInt(hex, 16)][rSlug] = { name, padas };
  }
  emit('ragas/meta.json', ragaMeta);
  for (let i = 0; i < 16; i++) {
    emit(`ragas/${i.toString(16).padStart(2, '0')}.json`, ragaShards[i]);
  }

  // 5. Split themeHubs.json into meta.json + per-theme files + 32 pad-to-themes map shards
  const themeMetaList = [];
  for (const theme of Object.values(themeHubs)) {
    if (!theme?.slug) continue;
    const padas = Array.isArray(theme.padas) ? theme.padas : [];
    themeMetaList.push({
      slug: theme.slug,
      nameDevanagari: theme.nameDevanagari,
      nameEnglish: theme.nameEnglish,
      description: theme.description,
      count: padas.length,
    });
    emit(`themes/items/${theme.slug}.json`, {
      slug: theme.slug,
      nameDevanagari: theme.nameDevanagari,
      nameEnglish: theme.nameEnglish,
      description: theme.description,
      padas,
    });
  }
  emit('themes/meta.json', themeMetaList);
  const padThemeBuckets = Array.from({ length: 32 }, () => ({}));
  for (const [pSlug, arr] of padThemeMap.entries()) {
    const hex = fnv1aHex(pSlug.toLowerCase(), 32);
    padThemeBuckets[parseInt(hex, 16)][pSlug] = arr;
  }
  for (let i = 0; i < 32; i++) {
    emit(`themes/pad-map/${i.toString(16).padStart(2, '0')}.json`, padThemeBuckets[i]);
  }

  // 6. Shard rituals/places/stories/biographies + metadata
  const ritualsIdx = readJson('public/data/rituals/index.json', { items: [] });
  const ritualMeta = readJson('src/data/ritualMeta.json', {});
  const ritualBuckets = Array.from({ length: 16 }, () => ({}));
  for (const item of ritualsIdx.items || []) {
    if (!item?.slug) continue;
    const hex = fnv1aHex(item.slug, 16);
    ritualBuckets[parseInt(hex, 16)][item.slug] = {
      item,
      meta: ritualMeta[item.slug] || null,
    };
  }
  for (let i = 0; i < 16; i++) {
    emit(`rituals/${i.toString(16).padStart(2, '0')}.json`, ritualBuckets[i]);
  }

  const placesIdx = readJson('public/data/places/index.json', { items: [] });
  const placeMeta = readJson('src/data/placeMeta.json', {});
  const placeBuckets = Array.from({ length: 8 }, () => ({}));
  for (const item of placesIdx.items || []) {
    if (!item?.slug) continue;
    const hex = fnv1aHex(item.slug, 8);
    placeBuckets[parseInt(hex, 16)][item.slug] = {
      item,
      meta: placeMeta[item.slug] || null,
    };
  }
  for (let i = 0; i < 8; i++) {
    emit(`places/${i.toString(16).padStart(2, '0')}.json`, placeBuckets[i]);
  }

  const storiesIdx = readJson('public/data/stories/index.json', { items: [] });
  const storyBuckets = Array.from({ length: 16 }, () => ({}));
  for (const item of storiesIdx.items || []) {
    if (!item?.slug) continue;
    const hex = fnv1aHex(item.slug, 16);
    storyBuckets[parseInt(hex, 16)][item.slug] = item;
  }
  for (let i = 0; i < 16; i++) {
    emit(`stories/${i.toString(16).padStart(2, '0')}.json`, storyBuckets[i]);
  }

  const biosIdx = readJson('public/data/biographies/index.json', { items: [] });
  const bioBuckets = Array.from({ length: 8 }, () => ({}));
  const bioKeys = [];
  for (const item of biosIdx.items || []) {
    if (!item?.slug) continue;
    const hex = fnv1aHex(item.slug, 8);
    bioBuckets[parseInt(hex, 16)][item.slug] = item;
    bioKeys.push({ slug: item.slug, id: item.id || item.slug });
  }
  for (let i = 0; i < 8; i++) {
    emit(`bios/${i.toString(16).padStart(2, '0')}.json`, bioBuckets[i]);
  }
  emit('bios/keys.json', bioKeys);

  // Sync to dist/data/edge if dist exists
  const distEdge = path.resolve(projectRoot, 'dist/data/edge');
  if (fs.existsSync(path.resolve(projectRoot, 'dist/data'))) {
    fs.rmSync(distEdge, { recursive: true, force: true });
    fs.cpSync(outRoot, distEdge, { recursive: true });
  }

  console.log(`✨ Generated ${filesWritten} Edge shards under public/data/edge/ in ${Date.now() - t0} ms`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  generateEdgeShards();
}
