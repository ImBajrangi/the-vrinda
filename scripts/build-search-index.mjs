/**
 * Vrindopnisad 2.0 — Parallel Batched Whole-Corpus Sharded Search Index Builder
 *
 * Indexes ALL 56,000+ corpus documents in parallel across worker_threads:
 *   - Main thread extracts docs, writes docs-00..NN.json in parallel batches
 *   - Worker pool tokenizes & phonetic-indexes docBodies in parallel
 *   - 256 FNV-1a shards merged, ranked (top 600 postings), and written concurrently
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import {
  DOC_TYPE_PRIORITY,
  extractSearchTokens,
  fnv1aHex,
} from '../src/utils/searchPhonetics.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const searchOutDir = path.join(projectRoot, 'public/data/search');
const shardsOutDir = path.join(searchOutDir, 'shards');

const DOC_CHUNK_SIZE = 2048;
const SHARD_BUCKETS = 256;
const MAX_POSTINGS_PER_TOKEN = 600;

function readJson(relPath) {
  const full = path.join(projectRoot, relPath);
  if (!fs.existsSync(full)) return null;
  return JSON.parse(fs.readFileSync(full, 'utf8'));
}

function clampText(str, maxLen) {
  const s = String(str || '').replace(/\s+/g, ' ').trim();
  if (s.length <= maxLen) return s;
  return s.slice(0, maxLen - 1).trimEnd() + '…';
}

function cleanPadTitle(raw) {
  return (
    String(raw || '')
      .split(/\s+[-–—]\s+/)[0]
      .replace(/\s*\([^)]*(?:पद|राग|भाव|अर्थ|संस्कृत)[^)]*\)\s*$/u, '')
      .trim() || String(raw || '').trim()
  );
}

function extractDocs() {
  const docs = [];
  const docBodies = [];

  const pushDoc = (type, idOrSlug, title, sub, collectionOrTag, routeHint, excerpt, searchBody) => {
    const cleanTitle = clampText(title, 110);
    const cleanExcerpt = clampText(excerpt, 190);
    const docId = docs.length;
    docs.push([
      type,
      String(idOrSlug || ''),
      cleanTitle,
      clampText(sub, 64),
      String(collectionOrTag || ''),
      String(routeHint || ''),
      cleanExcerpt,
    ]);
    docBodies.push({
      docId,
      priority: DOC_TYPE_PRIORITY[type] || 60,
      titleText: title || '',
      metaText: `${sub || ''} ${collectionOrTag || ''} ${routeHint || ''}`,
      bodyText: searchBody || excerpt || '',
    });
  };

  // 1. Curated Biographies
  const biosIdx = readJson('public/data/biographies/index.json');
  for (const item of biosIdx?.items || []) {
    const cf = item.chunkFile ? `public/data/biographies/${item.chunkFile.replace(/^.*?\//, '')}` : null;
    const full = cf ? readJson(cf) : null;
    const excerpt =
      full?.coreTeachings?.[0] ||
      full?.lifeEpisodes?.[0]?.summary ||
      `${item.titleHonorific || ''} • ${item.tradition || ''}`;
    const body = [
      item.name,
      item.nameDevanagari,
      item.titleHonorific,
      item.tradition,
      item.period,
      ...(item.tags || []),
      full?.guru,
      full?.birthPlace,
      full?.samadhiLocation,
      ...(full?.scripturalMasterpieces || []),
      ...(full?.coreTeachings || []),
      ...(full?.lifeEpisodes || []).map((ep) => `${ep.title || ''} ${ep.summary || ''}`),
    ]
      .filter(Boolean)
      .join(' ');
    pushDoc('b', item.slug, item.nameDevanagari || item.name, item.tradition || 'रसिक संत चरित्र', 'biography', `/bio/${item.slug}`, excerpt, body);
  }

  // 2. Curated Sacred Places
  const placesIdx = readJson('public/data/places/index.json');
  for (const item of placesIdx?.items || []) {
    const cf = item.chunkFile ? `public/data/places/${item.chunkFile.replace(/^.*?\//, '')}` : null;
    const full = cf ? readJson(cf) : null;
    const excerpt = item.briefSignificance || full?.historyAndGlory || '';
    const body = [
      item.name,
      item.nameDevanagari,
      item.regionNameHindi,
      item.deity,
      full?.deityDevanagari,
      item.briefSignificance,
      full?.historyAndGlory,
      full?.darshanTimings,
      ...(full?.scripturalReferences || []),
      ...(item.tags || []),
    ]
      .filter(Boolean)
      .join(' ');
    pushDoc('l', item.slug, item.nameDevanagari || item.name, item.regionNameHindi || 'श्री ब्रजमंडल धाम', 'place', `/place/${item.slug}`, excerpt, body);
  }

  // 3. Curated Rituals / Stotras / Chalisas
  const ritualsIdx = readJson('public/data/rituals/index.json');
  for (const item of ritualsIdx?.items || []) {
    const cf = item.chunkFile ? `public/data/rituals/${item.chunkFile.replace(/^.*?\//, '')}` : null;
    const full = cf ? readJson(cf) : null;
    const stanzaLines = (full?.stanzas || []).flatMap((s) => [
      ...(s.linesDevanagari || []),
      ...(s.linesTransliteration || []),
      ...(s.linesMeaning || s.linesEnglish || []),
    ]);
    const excerpt = stanzaLines.slice(0, 2).join(' ') || `${item.categoryHindi || ''} • ${item.deityDevanagari || ''}`;
    const body = [
      item.title,
      item.titleDevanagari,
      item.categoryHindi,
      item.deity,
      item.deityDevanagari,
      full?.author,
      full?.pujaVidhi,
      ...(item.tags || []),
      ...stanzaLines,
    ]
      .filter(Boolean)
      .join(' ');
    pushDoc('r', item.slug, item.titleDevanagari || item.title, item.categoryHindi || 'नित्य उपासना', 'ritual', `/ritual/${item.slug}`, excerpt, body);
  }

  // 4. Curated Stories / Kathas
  const storiesIdx = readJson('public/data/stories/index.json');
  for (const item of storiesIdx?.items || []) {
    const cf = item.chunkFile ? `public/data/stories/${item.chunkFile.replace(/^.*?\//, '')}` : null;
    const full = cf ? readJson(cf) : null;
    const chapterText = (full?.chapters || []).map((c) => `${c.title || ''} ${c.content || ''}`).join(' ');
    const excerpt = item.summary || full?.purport || '';
    const body = [
      item.title,
      item.titleDevanagari,
      item.categoryHindi,
      item.summary,
      full?.purport,
      full?.tradition,
      ...(full?.characters || []),
      ...(item.tags || []),
      chapterText,
    ]
      .filter(Boolean)
      .join(' ');
    pushDoc('k', item.slug, item.titleDevanagari || item.title, item.categoryHindi || 'पावन कथा दर्शन', 'story', `/story/${item.slug}`, excerpt, body);
  }

  // 5. Braj Glossary Terms
  const glossary = readJson('src/data/brajGlossary.json') || [];
  for (const g of glossary) {
    const body = `${g.term} ${g.transliteration} ${g.meaningDevanagari} ${g.context}`;
    pushDoc('w', g.id, g.term, g.transliteration || 'ब्रज शब्दावली', 'glossary', `/glossary/${g.id}`, g.meaningDevanagari, body);
  }

  // 6. Topical Knowledge Guides
  const guides = readJson('src/data/topicalGuides.json') || {};
  for (const [slug, val] of Object.entries(guides)) {
    const hi = val?.hi || {};
    const en = val?.en || {};
    const title = hi.title || en.title || slug;
    const plainBody = `${hi.subtitle || ''} ${en.title || ''} ${en.subtitle || ''} ${String(hi.body || '').replace(/<[^>]+>/g, ' ')} ${String(en.body || '').replace(/<[^>]+>/g, ' ')}`;
    pushDoc('d', slug, title, hi.subtitle || en.title || 'वैदिक व रसिक ज्ञान कोष', 'guide', `/${slug}`, hi.summary || en.subtitle || plainBody, plainBody);
  }

  // 7. Canonical Granthas (29) & Saints (131)
  const granthas = readJson('src/data/canonicalGranthas.json') || [];
  const granthaNameById = new Map();
  for (const g of granthas) {
    granthaNameById.set(g.id, g.name);
    const body = `${g.name} ${g.author} ${g.slug} ${g.description}`;
    pushDoc('g', g.id, g.name, g.author, g.category || 'grantha', `/grantha/${g.id}`, g.description, body);
  }

  const saints = readJson('src/data/canonicalSaints.json') || [];
  for (const s of saints) {
    const body = `${s.name} ${s.nameEng} ${s.slug} ${s.tradition} ${s.biography}`;
    pushDoc('s', s.slug || s.id, s.name, s.tradition || 'रसिक परंपरा', 'saint', `/sant/${s.slug || s.id}`, s.biography || s.tradition, body);
  }

  // 8. All Epic Chapters
  const chapters = readJson('src/data/chapterSnippets.json') || {};
  for (const ch of Object.values(chapters)) {
    const body = `${ch.granthaName} ${ch.chapterName} ${ch.section} ${ch.author} ${ch.openingVerse}`;
    pushDoc(
      'c',
      `${ch.granthaId}:${ch.chapterId}`,
      `${ch.granthaName} — ${ch.chapterName}`,
      `${ch.author || ''} • ${ch.verseCount || ''} श्लोक`,
      ch.granthaId,
      `/grantha/${ch.granthaId}?chapter=${encodeURIComponent(ch.chapterId)}`,
      ch.openingVerse || ch.section,
      body
    );
  }

  // 9. All Canonical Rasik Padas
  const padaSnippets = readJson('src/data/padaSnippets.json') || {};
  for (const [slug, tup] of Object.entries(padaSnippets)) {
    if (!Array.isArray(tup)) continue;
    const rawTitle = tup[0] || slug;
    const title = cleanPadTitle(rawTitle);
    const author = tup[1] || 'रसिक संत';
    const colId = tup[2] || 'rasik-vani-sangrah';
    const fullSnippet = tup[3] || '';
    const raga = tup[6] || '';
    const gName = granthaNameById.get(colId) || colId;
    const slugWords = slug.replace(/-[0-9a-f]{4,8}$/i, '').replace(/-/g, ' ');
    const body = `${fullSnippet} ${slugWords} ${gName}`;
    const displayExcerpt = clampText(fullSnippet.replace(/\n+/g, ' '), 185);
    pushDoc('p', slug, title, `${author}${raga ? ` • राग ${raga}` : ''}`, colId, `/pad/${slug}`, displayExcerpt, body);
  }

  // 10. All Individual Epic Shlokas & Chaupais
  const epicIds = ['bhagavad-gita', 'ramcharitmanas', 'durga-saptashati', 'valmiki-ramayana', 'shrimad-bhagavatam'];
  for (const eId of epicIds) {
    const epicIdx = readJson(`public/data/epics/${eId}/index.json`);
    const gName = granthaNameById.get(eId) || eId;
    const arr = [];
    if (epicIdx?.chapters?.length) {
      for (const ch of epicIdx.chapters) {
        const chRows = readJson(`public/data/epics/${eId}/${ch.file}`);
        if (Array.isArray(chRows)) arr.push(...chRows);
      }
    } else {
      const rawArr = readJson(`public/data/granthas/${eId}.json`);
      if (Array.isArray(rawArr)) arr.push(...rawArr);
    }
    for (const p of arr) {
      const devLines = (p.verses || []).flatMap((v) => v.linesDevanagari || []);
      const engLines = (p.verses || []).flatMap((v) => v.linesEnglish || []);
      const trLines = (p.verses || []).flatMap((v) => v.linesTransliteration || []);
      const verseText = devLines.join(' ').replace(/\s+/g, ' ').trim();
      const engText = engLines.join(' ').replace(/\s+/g, ' ').trim();
      const chId = p.chapterId || '';
      const chName = p.chapterName || '';
      const title = p.titleDevanagari || `${gName}, ${chName}`;
      const body = `${title} ${chName} ${p.author || ''} ${verseText} ${trLines.join(' ')} ${engText}`;
      const shlokaSlug = (p.slug || p.id || '').trim();
      const routeHint =
        chId && shlokaSlug
          ? `/grantha/${encodeURIComponent(eId)}/${encodeURIComponent(chId)}/${encodeURIComponent(shlokaSlug)}`
          : chId
            ? `/grantha/${encodeURIComponent(eId)}/${encodeURIComponent(chId)}`
            : `/grantha/${encodeURIComponent(eId)}`;
      pushDoc(
        'e',
        p.slug || p.id,
        title,
        `${gName}${chName ? ` • ${chName}` : ''}`,
        eId,
        routeHint,
        verseText || engText,
        body
      );
    }
  }

  return { docs, docBodies };
}

function processDocBatch(batch) {
  const tokenMap = new Map();
  for (const item of batch) {
    const titleTokens = new Set(extractSearchTokens(`${item.titleText} ${item.metaText}`, { maxTokens: 64 }));
    const bodyTokens = extractSearchTokens(item.bodyText, { maxTokens: 260 });

    const seenInDoc = new Set();
    for (const tok of titleTokens) {
      seenInDoc.add(tok);
      let list = tokenMap.get(tok);
      if (!list) {
        list = [];
        tokenMap.set(tok, list);
      }
      // Pack score (0..255) alongside packed ((docId << 1) | titleFlag) in one integer:
      // Math.imul/float64 integer exact up to 2^53: score * 4294967296 + packed
      const packed = (item.docId << 1) | 1;
      list.push((item.priority + 30) * 4294967296 + packed);
    }
    for (const tok of bodyTokens) {
      if (seenInDoc.has(tok)) continue;
      seenInDoc.add(tok);
      let list = tokenMap.get(tok);
      if (!list) {
        list = [];
        tokenMap.set(tok, list);
      }
      const packed = item.docId << 1;
      list.push(item.priority * 4294967296 + packed);
    }
  }

  // Group into 256 FNV buckets & trim per bucket so IPC payload stays compact
  const shardEntries = Array.from({ length: SHARD_BUCKETS }, () => []);
  for (const [tok, postings] of tokenMap.entries()) {
    if (postings.length > MAX_POSTINGS_PER_TOKEN) {
      // Highest priority first, then lowest docId (note we sort descending on (score * 2^32 - docId) or explicit unpack)
      postings.sort((a, b) => {
        const sa = Math.floor(a / 4294967296);
        const sb = Math.floor(b / 4294967296);
        if (sb !== sa) return sb - sa;
        return (a % 4294967296) - (b % 4294967296);
      });
      postings.length = MAX_POSTINGS_PER_TOKEN;
    }
    const bucketIdx = parseInt(fnv1aHex(tok, SHARD_BUCKETS), 16);
    shardEntries[bucketIdx].push([tok, postings]);
  }
  return shardEntries;
}

if (!isMainThread) {
  const shardEntries = processDocBatch(workerData.batch);
  parentPort.postMessage(shardEntries);
} else {
  async function runParallelBuild() {
    const t0 = Date.now();
    fs.mkdirSync(shardsOutDir, { recursive: true });

    const { docs, docBodies } = extractDocs();
    const cpuCount = Math.min(8, Math.max(2, (os.cpus()?.length || 4) - 1));
    console.log(`🔎 Indexing ${docs.length} whole-corpus documents in parallel (${cpuCount} workers)...`);

    // Write doc chunks in parallel batches
    const numChunks = Math.ceil(docs.length / DOC_CHUNK_SIZE);
    let totalDocBytes = 0;
    await Promise.all(
      Array.from({ length: numChunks }, async (_, c) => {
        const slice = docs.slice(c * DOC_CHUNK_SIZE, (c + 1) * DOC_CHUNK_SIZE);
        const outPath = path.join(searchOutDir, `docs-${String(c).padStart(2, '0')}.json`);
        const raw = JSON.stringify(slice);
        totalDocBytes += raw.length;
        await fs.promises.writeFile(outPath, raw);
      })
    );

    // Clean stale doc chunks if count shrunk
    for (const f of fs.readdirSync(searchOutDir)) {
      const m = f.match(/^docs-(\d+)\.json$/);
      if (m && Number(m[1]) >= numChunks) {
        fs.unlinkSync(path.join(searchOutDir, f));
      }
    }

    // Spawn worker pool to tokenize docBodies in parallel batches
    const batchSize = Math.ceil(docBodies.length / cpuCount);
    const workerBatches = [];
    for (let i = 0; i < docBodies.length; i += batchSize) {
      workerBatches.push(docBodies.slice(i, i + batchSize));
    }

    const partialShards = await Promise.all(
      workerBatches.map(
        (batch) =>
          new Promise((resolve, reject) => {
            const w = new Worker(__filename, { workerData: { batch } });
            w.once('message', resolve);
            w.once('error', reject);
            w.once('exit', (code) => {
              if (code !== 0) reject(new Error(`Worker exited with code ${code}`));
            });
          })
      )
    );

    // Merge & write all 256 FNV shards concurrently
    let uniqueTokens = 0;
    let totalPostings = 0;
    let maxShardBytes = 0;
    let totalShardBytes = 0;

    // Write shards in batches of 32 concurrent async writes
    const SHARD_WRITE_BATCH = 32;
    for (let start = 0; start < SHARD_BUCKETS; start += SHARD_WRITE_BATCH) {
      const end = Math.min(SHARD_BUCKETS, start + SHARD_WRITE_BATCH);
      await Promise.all(
        Array.from({ length: end - start }, async (_, offset) => {
          const i = start + offset;
          const merged = new Map();
          for (const workerRes of partialShards) {
            for (const [tok, list] of workerRes[i]) {
              const existing = merged.get(tok);
              if (existing) {
                for (let k = 0; k < list.length; k++) existing.push(list[k]);
              } else {
                merged.set(tok, list.slice());
              }
            }
          }

          const shardObj = {};
          for (const [tok, postings] of merged.entries()) {
            postings.sort((a, b) => {
              const sa = Math.floor(a / 4294967296);
              const sb = Math.floor(b / 4294967296);
              if (sb !== sa) return sb - sa;
              return (a % 4294967296) - (b % 4294967296);
            });
            const limit = Math.min(postings.length, MAX_POSTINGS_PER_TOKEN);
            const finalPacked = new Array(limit);
            for (let k = 0; k < limit; k++) {
              finalPacked[k] = postings[k] % 4294967296;
            }
            shardObj[tok] = finalPacked;
            uniqueTokens++;
            totalPostings += limit;
          }

          const hex = i.toString(16).padStart(2, '0');
          const raw = JSON.stringify(shardObj);
          totalShardBytes += raw.length;
          if (raw.length > maxShardBytes) maxShardBytes = raw.length;
          await fs.promises.writeFile(path.join(shardsOutDir, `${hex}.json`), raw);
        })
      );
    }

    await fs.promises.writeFile(
      path.join(searchOutDir, 'meta.json'),
      JSON.stringify({
        v: Date.now().toString(36),
        totalDocs: docs.length,
        docChunkSize: DOC_CHUNK_SIZE,
        docChunks: numChunks,
        shardBuckets: SHARD_BUCKETS,
        uniqueTokens,
        totalPostings,
      })
    );

    console.log(
      `✅ Whole-corpus search index built in ${Date.now() - t0}ms: ${docs.length} docs (${numChunks} chunks, ${(totalDocBytes / 1024 / 1024).toFixed(2)} MB raw) | ${uniqueTokens} tokens across ${SHARD_BUCKETS} shards (avg ${(totalShardBytes / SHARD_BUCKETS / 1024).toFixed(1)} KB, max ${(maxShardBytes / 1024).toFixed(1)} KB).`
    );
  }

  runParallelBuild().catch((err) => {
    console.error('Search index build failed:', err);
    process.exit(1);
  });
}
