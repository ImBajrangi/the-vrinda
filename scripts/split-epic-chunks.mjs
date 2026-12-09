/**
 * Vrindopnisad 2.0 - Epic Scripture Chunking Engine
 * Segregates monumental Sanatan epics (Valmiki Ramayana, Bhagavatam, Ramcharitmanas, Gita, Durga Saptashati)
 * into lightweight, on-demand chapter/sarga chunks (~15 KB to 35 KB) to eliminate delivery lag
 * and bandwidth overhead on low-end and high-end mobile devices.
 *
 * All sarga and chapter URLs are generated using clean, SEO-optimized Hinglish slugs (no %E0%A4 encoding).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildEpicShlokaSlug, normalizeEpicChapterSlug } from './epic-slugs.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const epicsConfig = [
  { id: 'valmiki-ramayana', name: 'श्रीमद् वाल्मीकि रामायण', author: 'महर्षि वाल्मीकि', description: 'आदिकवि महर्षि वाल्मीकि प्रणीत प्रभु श्री राम के दिव्य चरित्र का अमर महाकाव्य' },
  { id: 'shrimad-bhagavatam', name: 'श्रीमद् भागवत महापुराण', author: 'महर्षि वेदव्यास', description: 'परमहंस संहिता, श्रीकृष्ण लीलामृत एवं अमलरस की सर्वोच्च भागवती ज्ञानधारा' },
  { id: 'ramcharitmanas', name: 'श्री रामचरितमानस', author: 'गोस्वामी तुलसीदास', description: 'कलयुग तारक प्रभु श्री राम के पावन चरित्र का अवधी महाकाव्य' },
  { id: 'bhagavad-gita', name: 'श्रीमद्भगवद्गीता', author: 'महर्षि वेदव्यास', description: 'कुरुक्षेत्र के समरांगण में योगेश्वर श्रीकृष्ण द्वारा अर्जुन को दिया गया आत्मज्ञान' },
  { id: 'durga-saptashati', name: 'श्री दुर्गा सप्तशती', author: 'महर्षि मार्कण्डेय', description: 'मार्कण्डेय पुराणान्तर्गत आदिशक्ति माँ भगवती के प्राकट्य व महात्म्य की पवित्र सप्तशती' }
];

function extractEpicSampleLine(padas) {
  const lines = [];
  for (const p of (padas || []).slice(0, 2)) {
    for (const v of (p?.verses || []).slice(0, 2)) {
      for (const l of (v?.linesDevanagari || [])) {
        const clean = String(l || '').replace(/\s+/g, ' ').trim();
        if (clean) lines.push(clean);
      }
    }
  }
  const BOILERPLATE_RE = /^(?:॥\s*(?:श्लोक|दोहा|चौपाई|सोरठा|छन्द)\s*॥|.*(?:उवाच|ऊचुः)\s*[।:]?\s*)$/u;
  const chosen = lines.find((l) => !BOILERPLATE_RE.test(l) && l.length >= 12) || lines[0] || '';
  const trimmed = chosen
    .replace(/[॥।]+\s*[०-९\d]*\s*[॥।]*$/u, '')
    .replace(/^[.\s।॥•\-–—]+/u, '')
    .replace(/[•]+/g, '')
    .trim();
  if (trimmed.length <= 62) return trimmed;
  const cut = trimmed.slice(0, 62);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 24 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}

const EPIC_STRAY_LINE_RE =
  /^(?:ॐ\s*नमश्चण्डिकायै|ध्यान|\(\s*[^)]{2,30}\s*\)|\d+(?:st|nd|rd|th)?\s*(?:chapter|skandh)|श्रीमद्भागवतपुराणम्\/.*|[।॥|]+|\*+|-+|मासपारायण|.*विश्राम|\([^)]*समाप्त\))$/iu;
const EPIC_METER_ONLY_RE = /^॥\s*(?:दोहा|चौपाई|सोरठा|छन्द|छंद|श्लोक|सवैया|कवित्त)\s*॥$/u;
const HINDI_TRANSLATION_LEAK_RE =
  /(?:[!?]\s*$|\b(?:अत्यंत|प्रत्येक|बहुत ही|तुम्हारे|मेरा|उसका|तुमने|क्योंकि|इसलिये|जैसे भगवान्)\b|(?:सुंदर|रहे हैं|रही है|करते हैं|गए थे|उत्तर देने|चाहिये।?\s*वे किसका|श्रीशुकदेवजी उनका उत्तर देने)\s*$)/u;

function repairCorruptedVerseLine(line) {
  let out = String(line || '').replace(/\s+/g, ' ').trim();
  // Repair OCR-corrupted dandas: "113%" / "112%" -> clean double-danda "॥" without inventing false digits
  out = out.replace(/\s+11\d{1,2}%\s*$/u, ' ॥');
  out = out.replace(/\s+\d{1,2}%\s*$/u, ' ॥');
  out = out.replace(/\s+11(\d{1,2})(?:11|1)?\s*$/u, ' ॥$1॥');
  // Normalize double-single-danda "।।" -> proper Devanagari Double Danda "॥" (prevents font-rendering "11711" artifact)
  out = out.replace(/।।/g, '॥');
  // Close half-opened trailing verse citations like "॥1" / "॥36" / "॥40"
  out = out.replace(/(?:\s*)॥\s*([\d०-९]{1,3}(?:\s*[खगघक])?)\s*$/u, ' ॥$1॥');
  return out.replace(/\s+/g, ' ').trim();
}

function sanitizeEpicPadInPlace(epicId, pad, prevVnum = 0) {
  if (!pad || !Array.isArray(pad.verses)) return prevVnum;
  const rawVnumBeforeClean = typeof pad.verseNumber === 'number' ? pad.verseNumber : 0;

  for (const v of pad.verses) {
    if (Array.isArray(v.linesDevanagari)) {
      const merged = [];
      for (let i = 0; i < v.linesDevanagari.length; i++) {
        let line = repairCorruptedVerseLine(v.linesDevanagari[i]);
        if (!line || EPIC_STRAY_LINE_RE.test(line)) continue;
        if (line.endsWith('-') && i + 1 < v.linesDevanagari.length) {
          const nextLine = repairCorruptedVerseLine(v.linesDevanagari[i + 1]);
          if (nextLine && !EPIC_STRAY_LINE_RE.test(nextLine)) {
            line = repairCorruptedVerseLine(`${line.slice(0, -1)}${nextLine}`);
            i++;
          }
        }
        merged.push(line);
      }

      if (epicId === 'durga-saptashati' || epicId === 'shrimad-bhagavatam') {
        while (merged.length > 1) {
          const tail = merged[merged.length - 1];
          const prev = merged[merged.length - 2];
          if (/॥\s*[\d०-९]+\s*॥\s*$/u.test(prev) && HINDI_TRANSLATION_LEAK_RE.test(tail)) {
            merged.pop();
            continue;
          }
          break;
        }
      }

      while (merged.length > 0 && EPIC_METER_ONLY_RE.test(merged[merged.length - 1])) {
        merged.pop();
      }

      if (merged.length === 0 && (pad.chapterName || pad.titleDevanagari)) {
        merged.push(`॥ ${pad.chapterName || pad.titleDevanagari} ॥`);
      }

      v.linesDevanagari = merged;
    }

    if (epicId === 'shrimad-bhagavatam' && rawVnumBeforeClean > 115) {
      // Strip OCR bars ("11") and trailing bar OCR ("1"/"11") from original raw verseNumber first
      const rawStr = String(rawVnumBeforeClean);
      const stripped = rawStr.replace(/^11/, '').replace(/(?:11|1)$/, '');
      let fixedNum = parseInt(stripped, 10);
      if (!(fixedNum > 0 && fixedNum <= 115)) {
        fixedNum = 0;
        const allLines = v.linesDevanagari || [];
        for (let li = allLines.length - 1; li >= 0; li--) {
          const m = allLines[li].match(/॥\s*([\d०-९]{1,3})\s*॥/u);
          if (m) {
            const ascii = m[1].replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966));
            const n = parseInt(ascii, 10);
            if (n > 0 && n <= 115) {
              fixedNum = n;
              break;
            }
          }
        }
      }
      if (!(fixedNum > 0 && fixedNum <= 115)) fixedNum = prevVnum + 1;
      pad.verseNumber = fixedNum;
      if (pad.titleDevanagari) {
        pad.titleDevanagari = pad.titleDevanagari.replace(/श्लोक\s*[\d०-९,]+/u, `श्लोक ${fixedNum}`);
      }
      if (pad.titleEnglish) {
        pad.titleEnglish = pad.titleEnglish.replace(/Shloka\s*\d+/i, `Shloka ${fixedNum}`);
      }
    }

    if (Array.isArray(v.linesTransliteration)) {
      v.linesTransliteration = v.linesTransliteration
        .map((l) => String(l || '').replace(/\s+/g, ' ').trim())
        .filter((l) => l && !/^\d+(?:\.\d+)*\s*(?:\|\||॥|।)?$/.test(l));
    }

    if (Array.isArray(v.linesEnglish)) {
      v.linesEnglish = v.linesEnglish
        .map((l) =>
          String(l || '')
            .replace(/\s*इत्यार्षे[\s\S]*$/u, '')
            .replace(/\s*Thus ends (?:the )?(?:\w+ )?(?:sarga|chapter|book|kanda|kāṇḍa|descent)[\s\S]*$/i, '')
            .replace(/^\[\s*PAUSE\s+\d+[^\]]*\]$/i, '')
            .replace(/\s+/g, ' ')
            .trim()
        )
        .filter(Boolean);
    }
  }
}

export function splitEpicChunks() {
  console.log('🌸 Partitioning Monumental Sanatan Epics into On-Demand Chunks...');

  const sourceDataDir = path.resolve(projectRoot, 'public/data/granthas');
  const targetEpicsBaseDir = path.resolve(projectRoot, 'public/data/epics');
  fs.mkdirSync(targetEpicsBaseDir, { recursive: true });

  const manifestEpics = [];

  for (const epic of epicsConfig) {
    const sourceFile = path.resolve(sourceDataDir, `${epic.id}.json`);
    if (!fs.existsSync(sourceFile)) {
      console.warn(`⚠️ Warning: Source file ${sourceFile} not found. Skipping ${epic.id}.`);
      continue;
    }

    const epicData = JSON.parse(fs.readFileSync(sourceFile, 'utf-8'));
    const targetEpicDir = path.resolve(targetEpicsBaseDir, epic.id);
    fs.mkdirSync(targetEpicDir, { recursive: true });

    // Clean existing chunk files first so old Devanagari-encoded chunks don't linger
    try {
      const existingFiles = fs.readdirSync(targetEpicDir);
      for (const f of existingFiles) {
        if (f.startsWith('ch-') && f.endsWith('.json')) {
          fs.unlinkSync(path.resolve(targetEpicDir, f));
        }
      }
    } catch (e) {
      console.warn(`  ⚠ Note cleaning old chunks for ${epic.id}:`, e.message);
    }

    // Filter out mismatched non-epic verses if any (e.g. scraped brajrasik articles with keyword 'भागवत')
    const validData = epicData.filter((pad) => {
      if (epic.id === 'shrimad-bhagavatam') {
        const auth = pad.author || '';
        const title = pad.titleDevanagari || '';
        if (auth.includes('भगवत रसिक') || auth.includes('विहारीवल्लभ') || title.includes('भगवत रसिक')) {
          return false;
        }
      }
      return true;
    });

    // Group padas by chapterId (or chapterName)
    const chapterMap = new Map();
    validData.forEach((pad, idx) => {
      let rawChId = pad.chapterId || `chapter-${idx + 1}`;
      const chName = pad.chapterName || `अध्याय ${idx + 1}`;
      const chId = normalizeEpicChapterSlug(epic.id, rawChId);
      pad.chapterId = chId;

      if (!chapterMap.has(chId)) {
        chapterMap.set(chId, {
          id: chId,
          name: chName,
          padas: []
        });
      }
      chapterMap.get(chId).padas.push(pad);
    });

    const chaptersIndex = [];
    let fileCounter = 0;

    for (const [chId, chObj] of chapterMap.entries()) {
      fileCounter++;
      // Clean safe ASCII filename using index and sanitized slug
      const safeId = chId
        .replace(/[^a-zA-Z0-9_\-]/g, '_')
        .replace(/_+/g, '_')
        .substring(0, 45);
      const fileName = `ch-${String(fileCounter).padStart(3, '0')}-${safeId}.json`;
      const filePath = path.resolve(targetEpicDir, fileName);

      const usedChapterSlugs = new Set();
      let lastVnum = 0;
      chObj.padas.forEach((pad, pIdx) => {
        sanitizeEpicPadInPlace(epic.id, pad, lastVnum);
        if (typeof pad.verseNumber === 'number' && pad.verseNumber > 0) {
          lastVnum = pad.verseNumber;
        }
        let candidateSlug = buildEpicShlokaSlug(epic.id, pad, pIdx);
        if (usedChapterSlugs.has(candidateSlug)) {
          candidateSlug = `${candidateSlug}-v${pIdx + 1}`;
        }
        usedChapterSlugs.add(candidateSlug);
        pad.slug = candidateSlug;
      });
      chObj.padas.sort((a, b) => (a.verseNumber || 0) - (b.verseNumber || 0));
      fs.writeFileSync(filePath, JSON.stringify(chObj.padas), 'utf-8');

      // Extract section (Kanda or Skandha) from chapter name if present.
      // Note: Only Ramayana (Kanda, Sarga) and Bhagavatam (Skandha, Adhyaya) have nested multi-chapter sections.
      // Bhagavad Gita (18 Adhyayas), Ramcharitmanas (7 Kandas), and Durga Saptashati (14 Adhyayas) are flat lists.
      let sectionName = 'मूल पाठ';
      if (epic.id === 'valmiki-ramayana' || epic.id === 'shrimad-bhagavatam') {
        const nameParts = chObj.name.split(/[,:]/);
        sectionName = nameParts.length > 1 ? nameParts[0].trim() : 'मूल पाठ';
      }

      chaptersIndex.push({
        id: chObj.id,
        name: chObj.name,
        openingLine: extractEpicSampleLine(chObj.padas),
        section: sectionName,
        verseCount: chObj.padas.length,
        file: fileName,
        firstPadId: chObj.padas[0]?.id,
        firstPadSlug: chObj.padas[0]?.slug
      });
    }

    // Write index.json for this epic
    const epicIndexData = {
      id: epic.id,
      name: epic.name,
      author: epic.author,
      description: epic.description,
      totalVerses: validData.length,
      totalChapters: chaptersIndex.length,
      chapters: chaptersIndex
    };

    fs.writeFileSync(
      path.resolve(targetEpicDir, 'index.json'),
      JSON.stringify(epicIndexData),
      'utf-8'
    );

    console.log(`  ✓ ${epic.name} (${epic.id}): Split into ${chaptersIndex.length} on-demand chapter chunks (${validData.length} total verses)`);

    manifestEpics.push({
      id: epic.id,
      name: epic.name,
      author: epic.author,
      description: epic.description,
      totalVerses: validData.length,
      totalChapters: chaptersIndex.length,
      indexPath: `/data/epics/${epic.id}/index.json`
    });
  }

  // Write master epics manifest.json
  fs.writeFileSync(
    path.resolve(targetEpicsBaseDir, 'manifest.json'),
    JSON.stringify({
      generatedAt: new Date().toISOString(),
      epicsCount: manifestEpics.length,
      epics: manifestEpics
    }, null, 2),
    'utf-8'
  );

  console.log('✨ All Sanatan Mahagranth chunks generated successfully!\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  splitEpicChunks();
}
