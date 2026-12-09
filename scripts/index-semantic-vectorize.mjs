/**
 * Vrindopnisad 2.0 — Cross-Lingual Semantic Vector Indexer (Cloudflare Workers AI bge-m3 -> Vectorize)
 *
 * Indexes curated guides/sections, all 781 epic chapters, all 11,832 Rasik padas,
 * all Gita / Ramcharitmanas / Durga Saptashati shlokas, and grouped multi-verse passages of
 * Valmiki Ramayana & Shrimad Bhagavatam into Cloudflare Vectorize (`vrindopnisad-semantic`).
 *
 * Usage:
 *   CLOUDFLARE_API_TOKEN=... node scripts/index-semantic-vectorize.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const ACCOUNT_ID = process.env.CF_ACCOUNT_ID || '755b9a1ccd831885774adfd2898ab5bc';
const CF_TOKEN = process.env.CLOUDFLARE_API_TOKEN || '';
const INDEX_NAME = 'vrindopnisad-semantic';
const EMBED_MODEL = '@cf/baai/bge-m3';
const EMBED_BATCH = 64;
const UPSERT_BATCH = 500;
const CACHE_FILE = path.join(projectRoot, '.vectorize-cache/embedded-ids.json');

if (!CF_TOKEN) {
  console.error('Missing CLOUDFLARE_API_TOKEN');
  process.exit(1);
}

function readJson(relPath) {
  return JSON.parse(fs.readFileSync(path.join(projectRoot, relPath), 'utf8'));
}

function clamp(str, max) {
  const s = String(str || '').replace(/\s+/g, ' ').trim();
  return s.length <= max ? s : s.slice(0, max - 1) + '…';
}

function buildSemanticCorpus() {
  const items = [];
  const meta = readJson('public/data/search/meta.json');
  const heavyEpics = new Set(['valmiki-ramayana', 'shrimad-bhagavatam']);
  const passageBuffer = new Map();

  for (let c = 0; c < meta.docChunks; c++) {
    const chunk = readJson(`public/data/search/docs-${String(c).padStart(2, '0')}.json`);
    for (let i = 0; i < chunk.length; i++) {
      const [type, idOrSlug, title, sub, collection, route, excerpt] = chunk[i];
      if (type === 'e' && heavyEpics.has(collection)) {
        // Group consecutive shlokas within each chapter into 5-verse semantic passages
        const chKey = `${collection}:${(route.match(/chapter=([^&]+)/) || [])[1] || sub}`;
        if (!passageBuffer.has(chKey)) passageBuffer.set(chKey, []);
        passageBuffer.get(chKey).push({ idOrSlug, title, sub, collection, route, excerpt });
        continue;
      }

      const vecId = `${type}:${idOrSlug}`.slice(0, 62);
      const embedText = clamp(`${title} | ${sub} | ${excerpt}`, 460);
      items.push({
        id: vecId,
        text: embedText,
        metadata: {
          t: type,
          s: String(idOrSlug).slice(0, 120),
          ti: clamp(title, 110),
          su: clamp(sub, 64),
          c: String(collection).slice(0, 48),
          u: String(route).slice(0, 140),
          ex: clamp(excerpt, 180),
        },
      });
    }
  }

  for (const [chKey, verses] of passageBuffer.entries()) {
    for (let i = 0; i < verses.length; i += 5) {
      const group = verses.slice(i, i + 5);
      const head = group[0];
      const combined = group.map((v) => v.excerpt).filter(Boolean).join(' ');
      const vecId = `ep:${head.idOrSlug}`.slice(0, 62);
      items.push({
        id: vecId,
        text: clamp(`${head.title} | ${head.sub} | ${combined}`, 520),
        metadata: {
          t: 'e',
          s: String(head.idOrSlug).slice(0, 120),
          ti: clamp(head.title, 110),
          su: clamp(head.sub, 64),
          c: String(head.collection).slice(0, 48),
          u: String(head.route).slice(0, 140),
          ex: clamp(combined, 180),
        },
      });
    }
  }

  // Ensure deterministic unique IDs
  const uniqueMap = new Map();
  for (const it of items) {
    if (!uniqueMap.has(it.id)) uniqueMap.set(it.id, it);
  }
  return Array.from(uniqueMap.values());
}

async function embedBatch(texts) {
  const url = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/ai/run/${EMBED_MODEL}`;
  for (let attempt = 1; attempt <= 4; attempt++) {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${CF_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text: texts }),
    });
    if (res.ok) {
      const json = await res.json();
      return {
        vectors: json?.result?.data || [],
        neurons: json?.result?.meta?.neurons || 0,
      };
    }
    const err = await res.text().catch(() => '');
    if (attempt === 4) throw new Error(`Embed HTTP ${res.status}: ${err}`);
    await new Promise((r) => setTimeout(r, attempt * 1500));
  }
  return { vectors: [], neurons: 0 };
}

async function upsertVectors(records) {
  const ndjson = records.map((r) => JSON.stringify(r)).join('\n');
  const url = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/vectorize/v2/indexes/${INDEX_NAME}/upsert`;
  for (let attempt = 1; attempt <= 4; attempt++) {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${CF_TOKEN}`,
        'Content-Type': 'application/x-ndjson',
      },
      body: ndjson,
    });
    if (res.ok) return await res.json();
    const err = await res.text().catch(() => '');
    if (attempt === 4) throw new Error(`Vectorize upsert HTTP ${res.status}: ${err}`);
    await new Promise((r) => setTimeout(r, attempt * 1500));
  }
}

async function main() {
  fs.mkdirSync(path.dirname(CACHE_FILE), { recursive: true });
  let doneSet = new Set();
  if (fs.existsSync(CACHE_FILE)) {
    try {
      doneSet = new Set(JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8')));
    } catch {}
  }

  const corpus = buildSemanticCorpus();
  const pending = corpus.filter((it) => !doneSet.has(it.id));
  console.log(`🧠 Vectorize corpus: ${corpus.length} total semantic docs (${doneSet.size} cached, ${pending.length} pending).`);

  let totalNeurons = 0;
  let pendingUpserts = [];
  let processed = 0;

  for (let i = 0; i < pending.length; i += EMBED_BATCH) {
    const slice = pending.slice(i, i + EMBED_BATCH);
    const { vectors, neurons } = await embedBatch(slice.map((s) => s.text));
    totalNeurons += neurons;

    for (let j = 0; j < slice.length; j++) {
      if (!Array.isArray(vectors[j])) continue;
      pendingUpserts.push({
        id: slice[j].id,
        values: vectors[j],
        metadata: slice[j].metadata,
      });
    }

    if (pendingUpserts.length >= UPSERT_BATCH || i + EMBED_BATCH >= pending.length) {
      await upsertVectors(pendingUpserts);
      for (const rec of pendingUpserts) doneSet.add(rec.id);
      fs.writeFileSync(CACHE_FILE, JSON.stringify(Array.from(doneSet)));
      processed += pendingUpserts.length;
      console.log(
        `  ⬆ Upserted ${doneSet.size}/${corpus.length} (+${pendingUpserts.length} batch, total neurons ~${totalNeurons.toFixed(1)})`
      );
      pendingUpserts = [];
    }
  }

  console.log(`✅ Vectorize sync complete: ${doneSet.size} vectors live, ${totalNeurons.toFixed(2)} AI neurons used.`);
}

main().catch((err) => {
  console.error('❌ Vectorize sync failed:', err);
  process.exit(1);
});
