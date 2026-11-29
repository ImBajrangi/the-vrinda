/**
 * Vrindopnisad 2.0 - Full Corpus Supabase Synchronization Script
 * Reads all 29 canonical Grantha/Epic datasets (`public/data/granthas/*.json`) +
 * `src/data/canonicalPadas.json`, deduplicates by id & slug, and upserts all
 * 40,900+ verses, 29 granthas, and 131 saints into Supabase PostgreSQL.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  for (const line of fs.readFileSync(filePath, 'utf-8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const k = trimmed.slice(0, eq).trim();
    const v = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
    if (!process.env[k]) process.env[k] = v;
  }
}
loadEnvFile(path.join(projectRoot, '.env'));
loadEnvFile(path.join(projectRoot, '.env.local'));

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || 'https://zxwecivyeurnyznfvdhw.supabase.co';
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

if (!SERVICE_KEY) {
  console.error('❌ Missing SUPABASE_SERVICE_ROLE_KEY in environment or .env');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});

function resolveCollection(raw, fallbackCol = '') {
  if (fallbackCol && fallbackCol !== 'other') return fallbackCol;
  const author = (raw.author || raw.composer || 'श्री रसिक परंपरा').trim();
  const title = (raw.titleDevanagari || raw.title || 'श्री पद').trim();
  let col = raw.collectionId || raw.granthaId || '';
  if (!col || col === 'rasik-vani' || col === 'other') {
    if (/स्तोत्र|अष्टक|कटाक्ष/i.test(title)) col = 'stotras';
    else if (/हरिवंश|हित चौरासी|चतुरासी/i.test(author + title)) col = 'hit-chaurasi';
    else if (/हरिदास|केलिमाल/i.test(author + title)) col = 'kelimal';
    else if (/ध्रुवदास/i.test(author)) col = 'bayalees-leela';
    else if (/सूरदास/i.test(author)) col = 'sur-sagar';
    else if (/रसखान/i.test(author)) col = 'raskhan-padavali';
    else if (/लाल बलबीर/i.test(author)) col = 'braj-binod';
    else if (/कृपालु/i.test(author)) col = 'bhakti-shatak';
    else if (/व्यास/i.test(author)) col = 'vyas-vani';
    else if (/ललित किशोरी|ललित मोहिनी/i.test(author)) col = 'lalit-kishori-vani';
    else if (/बिहारिन|भगवत रसिक/i.test(author)) col = 'biharin-dev-vani';
    else if (/नारायण स्वामी/i.test(author)) col = 'narayan-swami-vani';
    else if (/दोहे|दोहा/i.test(author + title)) col = 'braj-dohe';
    else if (/सवैया/i.test(author + title)) col = 'braj-savaiya';
    else col = 'rasik-vani-sangrah';
  }
  return col;
}

function collectAllCanonicalRows() {
  const byId = new Map();
  const usedSlugs = new Set();

  const register = (raw, fileColId = '') => {
    const id = String(raw?.id || '').trim();
    if (!id) return;

    const colId = resolveCollection(raw, fileColId);
    const verses = raw.verses || raw.stanzas || [];
    const existing = byId.get(id);
    if (existing) {
      if ((existing.verses?.length || 0) >= (verses?.length || 0)) return;
      usedSlugs.delete(existing.slug);
    }

    let slug = String(raw.slug || id).trim() || id;
    if (usedSlugs.has(slug)) {
      slug = `${slug}-${colId}`;
      let n = 2;
      while (usedSlugs.has(slug)) {
        slug = `${raw.slug || id}-${n++}`;
      }
    }
    usedSlugs.add(slug);

    byId.set(id, {
      id,
      collection_id: colId,
      index: Number(raw.index || raw.verseNumber || 1) || 1,
      title_devanagari: String(raw.titleDevanagari || raw.title || 'श्री पद').trim(),
      title_english: String(raw.titleEnglish || raw.titleEng || '').trim(),
      author: String(raw.author || raw.composer || 'श्री रसिक परंपरा').trim(),
      rag: String(raw.rag || '').trim(),
      slug,
      verses,
    });
  };

  const granthasDir = path.resolve(projectRoot, 'public/data/granthas');
  for (const file of fs.readdirSync(granthasDir).sort()) {
    if (!file.endsWith('.json')) continue;
    const colId = file.replace(/\.json$/, '');
    const arr = JSON.parse(fs.readFileSync(path.join(granthasDir, file), 'utf-8'));
    if (Array.isArray(arr)) {
      for (const item of arr) register(item, colId);
    }
  }

  const canonPath = path.resolve(projectRoot, 'src/data/canonicalPadas.json');
  if (fs.existsSync(canonPath)) {
    const canon = JSON.parse(fs.readFileSync(canonPath, 'utf-8'));
    if (Array.isArray(canon)) {
      for (const item of canon) register(item, '');
    }
  }

  return Array.from(byId.values());
}

async function fetchExistingSlugToIdMap() {
  const map = new Map();
  let from = 0;
  const pageSize = 1000;
  while (true) {
    const { data, error } = await supabase
      .from('padas')
      .select('id, slug')
      .range(from, from + pageSize - 1);
    if (error || !data || data.length === 0) break;
    for (const r of data) {
      if (r.slug && r.id) map.set(r.slug, r.id);
    }
    if (data.length < pageSize) break;
    from += pageSize;
  }
  return map;
}

async function upsertBatchWithRetry(rows) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const { error } = await supabase.from('padas').upsert(rows, { onConflict: 'id' });
    if (!error) return { ok: true, count: rows.length };
    if (error.code === '23505') {
      // Parallel chunk fallback only if an unseen race conflict occurs
      let okCount = 0;
      const results = await Promise.all(
        rows.map((row) => supabase.from('padas').upsert(row, { onConflict: 'slug' }))
      );
      for (const r of results) if (!r.error) okCount += 1;
      return { ok: true, count: okCount };
    }
    if (attempt === 3) return { ok: false, error };
    await new Promise((r) => setTimeout(r, attempt * 1000));
  }
  return { ok: false, error: new Error('Unreachable') };
}

async function syncAll() {
  console.log('🌸 Starting Full-Corpus Supabase Data Synchronization for Vrindopnisad 2.0...');
  console.log(`➜ Target URL: ${SUPABASE_URL}\n`);

  const granthasPath = path.resolve(projectRoot, 'src/data/canonicalGranthas.json');
  const granthas = JSON.parse(fs.readFileSync(granthasPath, 'utf-8'));
  console.log(`1. Uploading ${granthas.length} canonical granthas...`);

  const granthaRows = granthas.map((g) => ({
    id: g.id,
    name: g.name,
    author: g.author,
    count: g.count,
    slug: g.slug || g.id,
    description: g.description,
  }));

  const { error: gErr } = await supabase.from('granthas').upsert(granthaRows, { onConflict: 'id' });
  if (gErr) {
    if (gErr.code === 'PGRST205') {
      console.error('❌ Table "granthas" does not exist yet! Please run scripts/supabase_schema.sql first.');
      process.exit(1);
    }
    console.error('Granthas sync error:', gErr);
  } else {
    console.log(`   ✓ Successfully synced ${granthaRows.length} granthas.`);
  }

  const saintsPath = path.resolve(projectRoot, 'src/data/canonicalSaints.json');
  const saints = JSON.parse(fs.readFileSync(saintsPath, 'utf-8'));
  console.log(`\n2. Uploading ${saints.length} canonical rasik saints...`);

  const saintRows = saints.map((s) => ({
    id: s.id,
    name: s.name,
    name_eng: s.nameEng || s.name,
    slug: s.slug || s.id,
    biography: s.biography,
    article_count: s.articleCount || 0,
    tradition: s.tradition,
  }));

  const { error: sErr } = await supabase.from('saints').upsert(saintRows, { onConflict: 'id' });
  if (sErr) {
    console.error('Saints sync error:', sErr);
  } else {
    console.log(`   ✓ Successfully synced ${saintRows.length} saints.`);
  }

  const existingSlugMap = await fetchExistingSlugToIdMap();
  console.log(`\n   ℹ Reconciled ${existingSlugMap.size} existing Supabase slugs to prevent 23505 conflicts.`);

  const rawRows = collectAllCanonicalRows();
  // Align any row whose slug already exists in DB to its existing primary key id, deduplicating final id collisions
  const finalById = new Map();
  for (const row of rawRows) {
    const existingId = existingSlugMap.get(row.slug);
    const reconciled = existingId ? { ...row, id: existingId } : row;
    if (!finalById.has(reconciled.id)) {
      finalById.set(reconciled.id, reconciled);
    }
  }
  const allRows = Array.from(finalById.values());
  console.log(`3. Uploading ${allRows.length} canonical padas & epic verses in 250-row batches (concurrency 3)...`);

  const BATCH_SIZE = 250;
  const CONCURRENCY = 3;
  const batches = [];
  for (let i = 0; i < allRows.length; i += BATCH_SIZE) {
    batches.push(allRows.slice(i, i + BATCH_SIZE));
  }

  let uploaded = 0;
  let failedBatches = 0;

  for (let b = 0; b < batches.length; b += CONCURRENCY) {
    const group = batches.slice(b, b + CONCURRENCY);
    const results = await Promise.all(group.map((chunk) => upsertBatchWithRetry(chunk)));
    for (const res of results) {
      if (res.ok) uploaded += res.count;
      else {
        failedBatches += 1;
        console.error(`   ⚠ Batch error:`, res.error?.message || res.error);
      }
    }
    if (uploaded % 3000 < BATCH_SIZE * CONCURRENCY || b + CONCURRENCY >= batches.length) {
      console.log(`   ✓ Synced ${uploaded} / ${allRows.length} verses...`);
    }
  }

  console.log(`\n✨ Supabase Full Sync Complete! ${uploaded} / ${allRows.length} verses synced (${failedBatches} failed batches).`);
}

syncAll().catch((err) => {
  console.error('Sync failed:', err);
  process.exit(1);
});
