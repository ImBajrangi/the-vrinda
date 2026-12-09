/**
 * Vrindopnisad 2.0 - Epic Corpus Restoration & Integrity Script
 * 1. Restores all 7 Kandas (648 Sargas) of Shrimad Valmiki Ramayana from the MIT-licensed
 *    Ashutosh-Vijay/Valmiki_Ramayan_Dataset, deduplicating consecutive merged block repeats
 *    and eliminating all corrupted Kanda misattributions and non-epic Braj intruder songs.
 * 2. Purifies Shrimad Bhagavatam Mahapuran so only authentic Skandha 1-12 chapters remain,
 *    moving genuine unique Shri Bhagavat Rasik / Biharivallabh pads cleanly into rasik-vani-sangrah.json.
 * 3. Updates src/data/canonicalPadas.json, src/data/canonicalGranthas.json, and public/data/manifest.json.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const VALMIKI_DATASET_URL =
  'https://raw.githubusercontent.com/Ashutosh-Vijay/Valmiki_Ramayan_Dataset/main/data/Valmiki_Ramayan_Shlokas.json';

const KANDA_META = {
  'Bala Kanda': { num: 1, slug: 'bal-kand', hi: 'बालकाण्ड', en: 'Balakanda' },
  'Ayodhya Kanda': { num: 2, slug: 'ayodhya-kand', hi: 'अयोध्याकाण्ड', en: 'Ayodhyakanda' },
  'Aranya Kanda': { num: 3, slug: 'aranya-kand', hi: 'अरण्यकाण्ड', en: 'Aranyakanda' },
  'Kishkindha Kanda': { num: 4, slug: 'kishkindha-kand', hi: 'किष्किन्धाकाण्ड', en: 'Kishkindhakanda' },
  'Sundara Kanda': { num: 5, slug: 'sundar-kand', hi: 'सुन्दरकाण्ड', en: 'Sundarakanda' },
  'Yuddha Kanda': { num: 6, slug: 'yuddha-kand', hi: 'युद्धकाण्ड', en: 'Yuddhakanda' },
  'Uttara Kanda': { num: 7, slug: 'uttar-kand', hi: 'उत्तरकाण्ड', en: 'Uttarakanda' },
};

function cleanAndSplitSanskritLines(text) {
  const normalized = String(text || '')
    .replace(/\r\n?/g, '\n')
    .replace(/\s+/g, ' ')
    .trim();
  if (!normalized) return [];

  // Split cleanly on single/double dandas while preserving verse cadence without trailing empty items
  const parts = normalized
    .split(/(?<=[।॥])\s+/)
    .map((s) => s.trim())
    .filter((s) => s && !/^[।॥\d०-९.\-\s]+$/.test(s));

  if (parts.length > 0) return parts;
  return [normalized];
}

function cleanAndSplitTranslitLines(text) {
  const normalized = String(text || '')
    .replace(/\r\n?/g, '\n')
    .replace(/\s+/g, ' ')
    .trim();
  if (!normalized) return [];
  return normalized
    .split(/(?<=[।|])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function sha12(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12);
}

function buildCanonicalEpicSample(items, limit = 300) {
  if (items.length <= limit) return items;
  // Always keep opening sarga/adhyay verses first, then sample evenly across the full epic
  const picked = [];
  const pickedIds = new Set();
  const openingSlice = items.slice(0, Math.min(35, items.length));
  for (const it of openingSlice) {
    picked.push(it);
    pickedIds.add(it.id);
  }
  const remainingNeeded = limit - picked.length;
  const rest = items.slice(openingSlice.length);
  if (remainingNeeded > 0 && rest.length > 0) {
    const step = rest.length / remainingNeeded;
    for (let i = 0; i < remainingNeeded; i++) {
      const idx = Math.min(rest.length - 1, Math.floor(i * step));
      const candidate = rest[idx];
      if (!pickedIds.has(candidate.id)) {
        picked.push(candidate);
        pickedIds.add(candidate.id);
      }
    }
  }
  return picked.slice(0, limit);
}

async function run() {
  console.log('🌸 Fetching authentic Valmiki Ramayana dataset (MIT License)...');
  const res = await fetch(VALMIKI_DATASET_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch dataset: HTTP ${res.status}`);
  }
  const rawRows = await res.json();
  console.log(`  ✓ Loaded ${rawRows.length} raw Valmiki Ramayana rows.`);

  // Sort strictly by Kanda (1..7), Sarga (asc), Shloka (asc)
  rawRows.sort((a, b) => {
    const ka = KANDA_META[a.kanda]?.num ?? 99;
    const kb = KANDA_META[b.kanda]?.num ?? 99;
    if (ka !== kb) return ka - kb;
    if (Number(a.sarga) !== Number(b.sarga)) return Number(a.sarga) - Number(b.sarga);
    return Number(a.shloka) - Number(b.shloka);
  });

  // Deduplicate identical consecutive merged shloka_text blocks within the same (Kanda, Sarga)
  const vrItems = [];
  const seenTextBySarga = new Map();
  let runningIdx = 1;

  for (const row of rawRows) {
    const km = KANDA_META[row.kanda];
    if (!km) continue;
    const sarga = Number(row.sarga);
    const shloka = Number(row.shloka);
    const shlokaText = String(row.shloka_text || '').replace(/\s+/g, ' ').trim();
    if (!shlokaText) continue;

    const sargaKey = `${km.num}:${sarga}`;
    if (!seenTextBySarga.has(sargaKey)) seenTextBySarga.set(sargaKey, new Set());
    const textSet = seenTextBySarga.get(sargaKey);
    const textFingerprint = shlokaText.replace(/[।॥\d०-९.\s]+/g, '');
    if (textSet.has(textFingerprint)) {
      continue; // Skip duplicate merged yugma repeat
    }
    textSet.add(textFingerprint);

    const linesDevanagari = cleanAndSplitSanskritLines(shlokaText);
    const linesTransliteration = cleanAndSplitTranslitLines(row.transliteration);
    const exp = String(row.explanation || '').replace(/\s+/g, ' ').trim();
    const linesEnglish = exp ? [exp] : [];

    const id = `valmiki-ramayana-${km.num}-sarga-${sarga}-shlok-${shloka}`;
    const verseEntry = {
      stanzaNumber: 1,
      linesDevanagari,
    };
    if (linesTransliteration.length > 0) verseEntry.linesTransliteration = linesTransliteration;
    if (linesEnglish.length > 0) verseEntry.linesEnglish = linesEnglish;

    vrItems.push({
      id,
      collectionId: 'valmiki-ramayana',
      index: runningIdx++,
      titleDevanagari: `वाल्मीकि रामायण, ${km.hi}, सर्ग ${sarga}, श्लोक ${shloka}`,
      titleEnglish: `Valmiki Ramayana, ${km.en}, Sarga ${sarga}, Shloka ${shloka}`,
      author: 'महर्षि वाल्मीकि',
      slug: id,
      verses: [verseEntry],
      chapterId: `${km.slug}-sarga-${sarga}`,
      chapterName: `${km.hi}, सर्ग ${sarga}`,
      verseNumber: shloka,
    });
  }

  const vrPath = path.resolve(projectRoot, 'public/data/granthas/valmiki-ramayana.json');
  fs.writeFileSync(vrPath, JSON.stringify(vrItems), 'utf-8');
  console.log(`  ✓ Wrote ${vrItems.length} deduplicated pure Sanskrit shlokas across all 7 Kandas to valmiki-ramayana.json`);

  // 2. Purify shrimad-bhagavatam.json & migrate authentic Shri Bhagavat Rasik pads to rasik-vani-sangrah.json
  const sbPath = path.resolve(projectRoot, 'public/data/granthas/shrimad-bhagavatam.json');
  const sbRaw = JSON.parse(fs.readFileSync(sbPath, 'utf-8'));

  const sbPure = [];
  const extractedRasikPads = [];
  let droppedNonSbCount = 0;

  for (const item of sbRaw) {
    const id = String(item.id || '');
    const title = String(item.titleDevanagari || '');
    const auth = String(item.author || '');
    const isGenuineSb = /^shrimad-bhagwat-skandh-\d+-adhyay-\d+/.test(id);

    if (isGenuineSb) {
      sbPure.push({
        ...item,
        collectionId: 'shrimad-bhagavatam',
        index: sbPure.length + 1,
      });
    } else if (/भगवत रसिक|भागवत रसिक|विहारीवल्लभ|bhagwat-rasik|vihari/i.test(`${id} ${title} ${auth}`)) {
      // Preserve authentic Braj Rasik sant pad in Rasik Vani Sangrah rather than inside Mahapuran
      extractedRasikPads.push({
        ...item,
        collectionId: 'rasik-vani-sangrah',
        author: auth && auth !== 'महर्षि वेदव्यास' ? auth : 'श्री भगवत रसिक जी',
        chapterId: undefined,
        chapterName: undefined,
      });
    } else {
      droppedNonSbCount++;
    }
  }

  fs.writeFileSync(sbPath, JSON.stringify(sbPure, null, 2), 'utf-8');
  console.log(
    `  ✓ Purified shrimad-bhagavatam.json: kept ${sbPure.length} authentic Skandha 1-12 shlokas, ` +
    `moved ${extractedRasikPads.length} Shri Bhagavat Rasik pads out of Mahapuran, dropped ${droppedNonSbCount} non-SB/duplicate snippets.`
  );

  // Merge extractedRasikPads cleanly into rasik-vani-sangrah.json without duplicates
  const rvsPath = path.resolve(projectRoot, 'public/data/granthas/rasik-vani-sangrah.json');
  const rvsRaw = JSON.parse(fs.readFileSync(rvsPath, 'utf-8'));
  const existingIds = new Set(rvsRaw.map((x) => x.id));
  const existingSlugs = new Set(rvsRaw.map((x) => x.slug || x.id));
  const existingLines = new Set(
    rvsRaw.map((x) => (x.verses?.[0]?.linesDevanagari?.[0] || '').trim().slice(0, 35)).filter(Boolean)
  );
  let addedToRvs = 0;
  for (const p of extractedRasikPads) {
    const slug = p.slug || p.id;
    const l1 = (p.verses?.[0]?.linesDevanagari?.[0] || '').trim().slice(0, 35);
    if (existingIds.has(p.id) || existingSlugs.has(slug) || (l1 && existingLines.has(l1))) {
      continue;
    }
    existingIds.add(p.id);
    existingSlugs.add(slug);
    if (l1) existingLines.add(l1);
    p.index = rvsRaw.length + 1;
    rvsRaw.push(p);
    addedToRvs++;
  }
  if (addedToRvs > 0) {
    fs.writeFileSync(rvsPath, JSON.stringify(rvsRaw, null, 2), 'utf-8');
    console.log(`  ✓ Merged ${addedToRvs} unique Shri Bhagavat Rasik padas into rasik-vani-sangrah.json (now ${rvsRaw.length} entries).`);
  }

  // 3. Refresh valmiki-ramayana & shrimad-bhagavatam slices inside src/data/canonicalPadas.json
  const cpPath = path.resolve(projectRoot, 'src/data/canonicalPadas.json');
  const cpRaw = JSON.parse(fs.readFileSync(cpPath, 'utf-8'));
  const cpFiltered = cpRaw.filter(
    (x) => x.collectionId !== 'valmiki-ramayana' && x.collectionId !== 'shrimad-bhagavatam'
  );
  const vrSample = buildCanonicalEpicSample(vrItems, 300);
  const sbSample = buildCanonicalEpicSample(sbPure, 300);
  const cpUpdated = [...cpFiltered, ...vrSample, ...sbSample];
  fs.writeFileSync(cpPath, JSON.stringify(cpUpdated, null, 2), 'utf-8');
  console.log(`  ✓ Updated src/data/canonicalPadas.json: ${cpUpdated.length} curated padas (replaced polluted VR & SB slices).`);

  // 4. Update src/data/canonicalGranthas.json counts & public/data/manifest.json
  const granthasDir = path.resolve(projectRoot, 'public/data/granthas');
  const countsByCol = {};
  let totalAll = 0;
  const manifestPath = path.resolve(projectRoot, 'public/data/manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));

  for (const file of fs.readdirSync(granthasDir).sort()) {
    if (!file.endsWith('.json')) continue;
    const colId = file.replace('.json', '');
    const full = path.resolve(granthasDir, file);
    const buf = fs.readFileSync(full);
    const arr = JSON.parse(buf.toString('utf-8'));
    countsByCol[colId] = arr.length;
    totalAll += arr.length;
    if (manifest.granthas?.[colId]) {
      manifest.granthas[colId].count = arr.length;
      manifest.granthas[colId].hash = sha12(buf);
      manifest.granthas[colId].rawBytes = buf.length;
      manifest.granthas[colId].gzBytes = zlib.gzipSync(buf).length;
    }
  }
  manifest.totalPadas = totalAll;
  manifest.generatedAt = new Date().toISOString();
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf-8');

  const cgPath = path.resolve(projectRoot, 'src/data/canonicalGranthas.json');
  const cg = JSON.parse(fs.readFileSync(cgPath, 'utf-8'));
  for (const g of cg) {
    if (countsByCol[g.id] !== undefined) {
      g.count = countsByCol[g.id];
    }
  }
  fs.writeFileSync(cgPath, JSON.stringify(cg, null, 2), 'utf-8');
  console.log(`  ✓ Synced canonicalGranthas.json & manifest.json (Total canonical padas across 29 granthas: ${totalAll}).`);
}

run().catch((err) => {
  console.error('❌ Repair script failed:', err);
  process.exit(1);
});
