#!/usr/bin/env node
/**
 * Vrindopnisad — Complete Shri Ramcharitmanas Restoration Script
 * Rebuilds public/data/granthas/ramcharitmanas.json strictly chronologically from
 * authentic Devanagari Unicode text across all 7 Kandas:
 *  - Zero lumped 600–770 line chaotic slabs
 *  - Zero Kannada/corrupted characters
 *  - Zero skipped Doha/Chaupai sections
 *  - Preserves SEO-critical ramcharitmanas-kand-X-doha-Y slugs & cleanly redirects retired slugs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const KANDAS = [
  {
    num: 1,
    slug: 'bal-kand',
    name: 'बालकाण्ड',
    url: 'https://raw.githubusercontent.com/bhavykhatri/DharmicData/main/Ramcharitmanas/1_%E0%A4%AC%E0%A4%BE%E0%A4%B2_%E0%A4%95%E0%A4%BE%E0%A4%A3%E0%A5%8D%E0%A4%A1_data.json',
  },
  {
    num: 2,
    slug: 'ayodhya-kand',
    name: 'अयोध्याकाण्ड',
    url: 'https://raw.githubusercontent.com/bhavykhatri/DharmicData/main/Ramcharitmanas/2_%E0%A4%85%E0%A4%AF%E0%A5%8B%E0%A4%A7%E0%A5%8D%E0%A4%AF%E0%A4%BE_%E0%A4%95%E0%A4%BE%E0%A4%A3%E0%A5%8D%E0%A4%A1_data.json',
  },
  {
    num: 3,
    slug: 'aranya-kand',
    name: 'अरण्यकाण्ड',
    url: 'https://raw.githubusercontent.com/bhavykhatri/DharmicData/main/Ramcharitmanas/3_%E0%A4%85%E0%A4%B0%E0%A4%A3%E0%A5%8D%E0%A4%AF_%E0%A4%95%E0%A4%BE%E0%A4%A3%E0%A5%8D%E0%A4%A1_data.json',
  },
  {
    num: 4,
    slug: 'kishkindha-kand',
    name: 'किष्किन्धाकाण्ड',
    url: 'https://raw.githubusercontent.com/bhavykhatri/DharmicData/main/Ramcharitmanas/4_%E0%A4%95%E0%A4%BF%E0%A4%B7%E0%A5%8D%E0%A4%95%E0%A4%BF%E0%A4%A8%E0%A5%8D%E0%A4%A7%E0%A4%BE_%E0%A4%95%E0%A4%BE%E0%A4%A3%E0%A5%8D%E0%A4%A1_data.json',
  },
  {
    num: 5,
    slug: 'sundar-kand',
    name: 'सुन्दरकाण्ड',
    url: 'https://raw.githubusercontent.com/bhavykhatri/DharmicData/main/Ramcharitmanas/5_%E0%A4%B8%E0%A5%81%E0%A4%82%E0%A4%A6%E0%A4%B0_%E0%A4%95%E0%A4%BE%E0%A4%A3%E0%A5%8D%E0%A4%A1_data.json',
  },
  {
    num: 6,
    slug: 'lanka-kand',
    name: 'लंकाकाण्ड',
    url: 'https://raw.githubusercontent.com/bhavykhatri/DharmicData/main/Ramcharitmanas/6_%E0%A4%B2%E0%A4%82%E0%A4%95%E0%A4%BE_%E0%A4%95%E0%A4%BE%E0%A4%A3%E0%A5%8D%E0%A4%A1_data.json',
  },
  {
    num: 7,
    slug: 'uttar-kand',
    name: 'उत्तरकाण्ड',
    url: 'https://raw.githubusercontent.com/bhavykhatri/DharmicData/main/Ramcharitmanas/7_%E0%A4%89%E0%A4%A4%E0%A5%8D%E0%A4%A4%E0%A4%B0_%E0%A4%95%E0%A4%BE%E0%A4%A3%E0%A5%8D%E0%A4%A1_data.json',
  },
];

function cleanLine(s) {
  return String(s || '')
    .replace(/\r\n?/g, '\n')
    .replace(/।।/g, '॥')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitBalancedChunks(lines, maxLines = 16) {
  if (lines.length <= maxLines) return [lines];
  const count = Math.ceil(lines.length / maxLines);
  const per = Math.ceil(lines.length / count);
  const chunks = [];
  for (let i = 0; i < lines.length; i += per) {
    chunks.push(lines.slice(i, i + per));
  }
  return chunks;
}

function extractDohaNumbers(lines) {
  const text = lines.join(' ');
  const nums = [];
  const matches = [...text.matchAll(/॥\s*(\d+)\s*(?:\(([कखगघ])\)|([कखगघ]))?\s*॥/g)];
  for (const m of matches) {
    nums.push(parseInt(m[1], 10));
  }
  return nums;
}

function getMeterLabel(type) {
  if (type === 'श्लोक') return 'श्लोक';
  if (type === 'चौपाई') return 'चौपाई';
  if (type === 'छंद') return 'छन्द';
  if (type === 'दोहा/सोरठा') return 'दोहा';
  return 'दोहा';
}

async function run() {
  const rcmPath = path.resolve(projectRoot, 'public/data/granthas/ramcharitmanas.json');
  const existingRcm = fs.existsSync(rcmPath) ? JSON.parse(fs.readFileSync(rcmPath, 'utf-8')) : [];
  const oldSlugs = existingRcm.map((x) => ({ slug: x.slug, chapterId: x.chapterId, verseNumber: x.verseNumber }));

  const rebuilt = [];
  let globalIdx = 1;
  const usedSlugs = new Set();

  for (const kand of KANDAS) {
    console.log(`Downloading Kanda ${kand.num}: ${kand.name}...`);
    const res = await fetch(kand.url);
    if (!res.ok) throw new Error(`HTTP ${res.status} for Kanda ${kand.num}`);
    const entries = await res.json();

    // First pre-scan to attach following primary Doha number to preceding Chaupai/Chhand entries
    const nextDohaAfter = new Array(entries.length).fill(1);
    let runningNextDoha = 1;
    for (let i = entries.length - 1; i >= 0; i--) {
      const e = entries[i];
      if (e.type === 'दोहा/सोरठा') {
        const nums = extractDohaNumbers(String(e.content || '').split('\n').map(cleanLine));
        if (nums.length > 0) runningNextDoha = nums[0];
      }
      nextDohaAfter[i] = runningNextDoha;
    }

    let kandVerseNum = 1;
    let mangalDone = false;
    let chaupaiCounter = 0;
    let chhandCounter = 0;
    let shlokaCounter = 0;

    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      const rawLines = String(entry.content || '')
        .split('\n')
        .map(cleanLine)
        .filter(Boolean);
      if (rawLines.length === 0) continue;

      const meter = getMeterLabel(entry.type);
      const isDoha = entry.type === 'दोहा/सोरठा';
      const dohaNums = isDoha ? extractDohaNumbers(rawLines) : [];
      const refDoha = nextDohaAfter[i];
      const chunks = splitBalancedChunks(rawLines, 16);

      for (let c = 0; c < chunks.length; c++) {
        const chunkLines = chunks[c];
        let slug = '';
        let titleDevanagari = '';

        if (entry.type === 'श्लोक') {
          shlokaCounter++;
          slug = `ramcharitmanas-kand-${kand.num}-mangalacharan-${shlokaCounter}`;
          titleDevanagari = `रामचरितमानस, ${kand.name} — मंगलाचरण श्लोक ${chunks.length > 1 ? `(${c + 1}/${chunks.length})` : shlokaCounter}`;
        } else if (isDoha) {
          if (!mangalDone && dohaNums.length === 0) {
            // Opening Sorthas in Uttarakanda before Doha 1(क)
            slug = `ramcharitmanas-kand-${kand.num}-sortha-${i + 1}`;
            titleDevanagari = `रामचरितमानस, ${kand.name} — प्रारम्भिक दोहा / सोरठा`;
          } else if (dohaNums.length > 0) {
            mangalDone = true;
            const dLabel = dohaNums.length === 1 ? `${dohaNums[0]}` : `${dohaNums[0]}–${dohaNums[dohaNums.length - 1]}`;
            const candidate = `ramcharitmanas-kand-${kand.num}-doha-${dohaNums[0]}`;
            if (!usedSlugs.has(candidate) && c === 0) {
              slug = candidate;
            } else {
              slug = `ramcharitmanas-kand-${kand.num}-doha-${dohaNums[0]}-${kandVerseNum}`;
            }
            titleDevanagari = `रामचरितमानस, ${kand.name} — दोहा ${dLabel}${chunks.length > 1 ? ` (भाग ${c + 1})` : ''}`;
          } else {
            slug = `ramcharitmanas-kand-${kand.num}-doha-v${kandVerseNum}`;
            titleDevanagari = `रामचरितमानस, ${kand.name} — दोहा / सोरठा (${kandVerseNum})`;
          }
        } else if (entry.type === 'छंद') {
          chhandCounter++;
          slug = `ramcharitmanas-kand-${kand.num}-chhand-${chhandCounter}`;
          titleDevanagari = `रामचरितमानस, ${kand.name} — छन्द (दोहा ${refDoha} प्रसंग)${chunks.length > 1 ? ` · भाग ${c + 1}` : ''}`;
        } else {
          chaupaiCounter++;
          slug = `ramcharitmanas-kand-${kand.num}-chaupai-${chaupaiCounter}`;
          titleDevanagari = `रामचरितमानस, ${kand.name} — चौपाई (दोहा ${refDoha} प्रसंग)${chunks.length > 1 ? ` · भाग ${c + 1}` : ''}`;
        }

        while (usedSlugs.has(slug)) {
          slug = `${slug}-v${kandVerseNum}`;
        }
        usedSlugs.add(slug);

        const decoratedLines = [`॥ ${meter} ॥`, ...chunkLines];
        rebuilt.push({
          id: slug,
          collectionId: 'ramcharitmanas',
          index: globalIdx++,
          titleDevanagari,
          author: 'गोस्वामी तुलसीदास',
          slug,
          verses: [
            {
              stanzaNumber: 1,
              linesDevanagari: decoratedLines,
            },
          ],
          chapterId: kand.slug,
          chapterName: kand.name,
          verseNumber: kandVerseNum++,
        });
      }
    }
    console.log(`  ✓ ${kand.name}: ${kandVerseNum - 1} chronological balanced reading cards.`);
  }

  // Sanity verify: 0 Kannada chars, 0 >24 line cards
  const fullJson = JSON.stringify(rebuilt);
  if (/[\u0C80-\u0CFF]/.test(fullJson)) {
    throw new Error('Found Kannada characters after restoration!');
  }
  const oversized = rebuilt.filter((x) => (x.verses?.[0]?.linesDevanagari?.length || 0) > 22);
  if (oversized.length > 0) {
    throw new Error(`Found ${oversized.length} oversized items > 22 lines!`);
  }

  fs.writeFileSync(rcmPath, JSON.stringify(rebuilt, null, 2), 'utf-8');
  console.log(`\n✅ Wrote ${rebuilt.length} balanced items to ramcharitmanas.json (max lines <= 20, 0 Kannada, 100% chronological).`);

  // Update canonicalGranthas.json count
  const granthasPath = path.resolve(projectRoot, 'src/data/canonicalGranthas.json');
  const granthas = JSON.parse(fs.readFileSync(granthasPath, 'utf-8'));
  const gIdx = granthas.findIndex((g) => g.id === 'ramcharitmanas');
  if (gIdx >= 0) {
    granthas[gIdx].count = rebuilt.length;
    fs.writeFileSync(granthasPath, JSON.stringify(granthas, null, 2), 'utf-8');
    console.log(`✅ Updated canonicalGranthas.json ramcharitmanas count -> ${rebuilt.length}`);
  }

  // Update legacySlugRedirects.json for any retired old ramcharitmanas slugs (zero broken old URLs!)
  const redirectsPath = path.resolve(projectRoot, 'src/data/legacySlugRedirects.json');
  const redirects = fs.existsSync(redirectsPath) ? JSON.parse(fs.readFileSync(redirectsPath, 'utf-8')) : {};
  let addedRedirects = 0;
  for (const oldItem of oldSlugs) {
    if (!usedSlugs.has(oldItem.slug) && oldItem.slug) {
      // Find nearest active Doha slug in same Kanda or canonical Kanda route
      const m = oldItem.slug.match(/^ramcharitmanas-kand-(\d+)-doha-(\d+)/);
      let target = `/grantha/ramcharitmanas/${oldItem.chapterId || 'bal-kand'}`;
      if (m) {
        const cand = `ramcharitmanas-kand-${m[1]}-doha-${m[2]}`;
        if (usedSlugs.has(cand)) {
          target = `/grantha/ramcharitmanas/${oldItem.chapterId}/${cand}`;
        }
      }
      if (redirects[oldItem.slug] !== target) {
        redirects[oldItem.slug] = target;
        addedRedirects++;
      }
    } else if (usedSlugs.has(oldItem.slug) && Object.prototype.hasOwnProperty.call(redirects, oldItem.slug)) {
      delete redirects[oldItem.slug];
    }
  }
  fs.writeFileSync(redirectsPath, JSON.stringify(redirects, null, 2), 'utf-8');
  console.log(`✅ Synced legacySlugRedirects.json (${addedRedirects} retired old RCM slugs redirected cleanly).`);
}

run().catch((err) => {
  console.error('❌ Restoration failed:', err);
  process.exit(1);
});
