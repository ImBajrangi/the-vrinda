/**
 * Vrindopnisad 2.0 - Comprehensive Granthas Corpus Hygiene & Formatting Repair
 * Cleans all 29 grantha datasets in public/data/granthas/ (after backup):
 * 1. Converts stray ASCII || pipes -> Devanagari ॥ and ।। -> ॥
 * 2. Strips/normalizes footnote brackets ([1], [2], [Description...])
 * 3. Fixes Shrimad Bhagavatam OCR digits (113%, 118%, 1138, Skandh X Adhyay Y, English notes)
 * 4. Converts pure IAST Sanskrit/Awadhi verses in linesDevanagari -> Devanagari while keeping linesTransliteration
 * 5. Moves English prose notes out of linesDevanagari into linesEnglish
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const GRANTHAS_DIR = path.join(projectRoot, 'public', 'data', 'granthas');

const TO_DEVANAGARI_DIGITS = {
  '0': '०', '1': '१', '2': '२', '3': '३', '4': '४',
  '5': '५', '6': '६', '7': '७', '8': '८', '9': '९',
};
const toDevNum = (s) => String(s).replace(/[0-9]/g, (d) => TO_DEVANAGARI_DIGITS[d] || d);

// Clean Unicode IAST -> Devanagari transliterator for Sanskrit/Braj verses wrongly saved in IAST
const IAST_VOWELS = [
  ['ai', 'ऐ', 'ै'],
  ['au', 'औ', 'ौ'],
  ['ā', 'आ', 'ा'],
  ['ī', 'ई', 'ी'],
  ['ū', 'ऊ', 'ू'],
  ['ṝ', 'ॠ', 'ॄ'],
  ['ṛ', 'ऋ', 'ृ'],
  ['ḹ', 'ॡ', 'ॣ'],
  ['ḷ', 'ऌ', 'ॢ'],
  ['e', 'ए', 'े'],
  ['ē', 'ए', 'े'],
  ['o', 'ओ', 'ो'],
  ['ō', 'ओ', 'ो'],
  ['a', 'अ', ''],
  ['i', 'इ', 'ि'],
  ['u', 'उ', 'ु'],
];

const IAST_CONSONANTS = [
  ['kh', 'ख'], ['gh', 'घ'], ['ch', 'छ'], ['jh', 'झ'],
  ['ṭh', 'ठ'], ['ḍh', 'ढ'], ['th', 'थ'], ['dh', 'ध'],
  ['ph', 'फ'], ['bh', 'भ'], ['kṣ', 'क्ष'], ['jñ', 'ज्ञ'],
  ['k', 'क'], ['g', 'ग'], ['ṅ', 'ङ'],
  ['c', 'च'], ['j', 'ज'], ['ñ', 'ञ'],
  ['ṭ', 'ट'], ['ḍ', 'ड'], ['ṇ', 'ण'],
  ['t', 'त'], ['d', 'द'], ['n', 'न'],
  ['p', 'प'], ['b', 'ब'], ['m', 'म'],
  ['y', 'य'], ['r', 'र'], ['l', 'ल'], ['v', 'व'], ['w', 'व'],
  ['ś', 'श'], ['ṣ', 'ष'], ['s', 'स'], ['h', 'ह'],
];

const DEV_LETTER_RE = /[\u0900-\u0963\u0966-\u097F]/;

function isPureIastVerse(raw) {
  const line = String(raw || '').normalize('NFC');
  if (DEV_LETTER_RE.test(line)) return false;
  if (/[āīūṛṝḷṃḥṅñṭḍṇśṣēō]/i.test(line)) return true;
  if (/^\s*[a-zA-Z\s.,'’‘\-।॥\d]+(?:।|॥\d*॥?)\s*$/.test(line) && !/\b(?:the|this|chapter|skandh|these|two|only|found|commented|description|crossing|oh|god|who|helps|people)\b/i.test(line)) {
    return true;
  }
  return false;
}

function isPureEnglishProse(raw) {
  const line = String(raw || '').normalize('NFC');
  if (DEV_LETTER_RE.test(line)) return false;
  if (/[āīūṛṝḷṃḥṅñṭḍṇśṣēō]/i.test(line)) return false;
  if (/^\s*\d+\s+CHAPTER\s*$/i.test(line)) return true;
  return /\b(?:the|these|two|only|found|chapter|skandh|adhyay|description|crossing|situated|commented|edition|school|oh\s+god|please\s+help|who\s+helps|people\s+to\s+cross|though\s+i\s+am)\b/i.test(line) || (/[a-zA-Z]{3,}\s+[a-zA-Z]{2,}/.test(line) && !/[।॥]/.test(line));
}

function iastToDevanagari(input) {
  const s = String(input || '').normalize('NFC').toLowerCase();
  let out = '';
  let i = 0;

  while (i < s.length) {
    // Preserve numbers -> devanagari or punctuation
    const ch = s[i];
    if (/[0-9]/.test(ch)) {
      out += toDevNum(ch);
      i++;
      continue;
    }
    if (ch === 'ṃ' || ch === 'ṁ') {
      out += 'ं';
      i++;
      continue;
    }
    if (ch === 'ḥ') {
      out += 'ः';
      i++;
      continue;
    }
    if (ch === '’' || ch === "'" || ch === '‘') {
      out += 'ऽ';
      i++;
      continue;
    }
    if (s.slice(i, i + 2) === '..') {
      out += '॥';
      i += 2;
      continue;
    }
    if (ch === '.' && (i + 1 === s.length || /\s|\d/.test(s[i + 1]))) {
      out += '।';
      i++;
      continue;
    }

    // Check consonant
    let matchedCons = null;
    for (const [lat, dev] of IAST_CONSONANTS) {
      if (s.startsWith(lat, i)) {
        matchedCons = [lat, dev];
        break;
      }
    }
    if (matchedCons) {
      i += matchedCons[0].length;
      // Check following vowel
      let matchedVowel = null;
      for (const [vLat, , vMatra] of IAST_VOWELS) {
        if (s.startsWith(vLat, i)) {
          matchedVowel = [vLat, vMatra];
          break;
        }
      }
      if (matchedVowel) {
        out += matchedCons[1] + matchedVowel[1];
        i += matchedVowel[0].length;
      } else {
        out += matchedCons[1] + '्';
      }
      continue;
    }

    // Check independent vowel
    let matchedIndVowel = null;
    for (const [vLat, vInd] of IAST_VOWELS) {
      if (s.startsWith(vLat, i)) {
        matchedIndVowel = [vLat, vInd];
        break;
      }
    }
    if (matchedIndVowel) {
      out += matchedIndVowel[1];
      i += matchedIndVowel[0].length;
      continue;
    }

    out += input[i] || ch;
    i++;
  }
  return out.replace(/\|\|/g, '॥').replace(/\s+/g, ' ').trim();
}

function cleanSingleDevanagariLine(line, epicId) {
  let l = String(line || '').replace(/\r\n?/g, ' ').replace(/\s+/g, ' ').trim();
  if (!l) return '';

  // Strip English editorial bracket prefixes in Valmiki Ramayana ([Description of...])
  if (epicId === 'valmiki-ramayana') {
    l = l.replace(/^\[[A-Za-z0-9\s,;:'"’‘\-–—\.()]+\]?\s*/g, '').trim();
  }

  // Strip stray Bhagavatam OCR digits and chapter headings
  if (epicId === 'shrimad-bhagavatam') {
    if (/^(?:Skandh\s+\d+\s+Adhyay\s+\d+|\d+(?:st|nd|rd|th)?\s+chapter)$/i.test(l)) return '';
    l = l
      .replace(/^\d+(?:st|nd|rd|th)\s+Skandh\s+/i, '')
      .replace(/\s*11([0-9]{1,3})%\s*$/g, (_, d) => ` ॥${toDevNum(d.replace(/^1+/, '') || d)}॥`)
      .replace(/\s*([0-9]{1,3})%\s*$/g, (_, d) => ` ॥${toDevNum(d)}॥`)
      .replace(/\s+11(\d{1,2})\s*$/g, (_, d) => ` ॥${toDevNum(d)}॥`)
      .replace(/\|\|\s*11(\d{1,2})\s*\|\|/g, (_, d) => `॥${toDevNum(d)}॥`);
  }

  // Normalize ASCII double pipes & double single-dandas -> ॥
  l = l
    .replace(/\|\|\s*([0-9०-९]+)\s*\|\|/g, ' ॥$1॥')
    .replace(/\|\|/g, '॥')
    .replace(/।।\s*([0-9०-९]*)\s*।।/g, (_, d) => (d ? ` ॥${d}॥` : ' ॥'))
    .replace(/।।/g, '॥');

  // Clean trailing bracket footnote tags ([1], [2], ॥ [4]) cleanly in Ras granthas
  l = l
    .replace(/॥\s*\[([0-9०-९]+)\]\s*$/g, (_, n) => ` ॥${toDevNum(n)}॥`)
    .replace(/\s*\[\d+\]\s*$/g, '')
    .replace(/\s*\[\d+\]\s*/g, ' ');

  // Normalize orphan leading/trailing spacing around dandas
  l = l.replace(/\s+([।॥])/g, ' $1').replace(/\s+/g, ' ').trim();
  return l;
}

function run() {
  const files = fs.readdirSync(GRANTHAS_DIR).filter((f) => f.endsWith('.json') && f !== 'manifest.json');
  let totalFilesChanged = 0;
  let totalLinesModified = 0;
  let totalIastConverted = 0;

  for (const file of files) {
    const epicId = file.replace(/\.json$/, '');
    const fullPath = path.join(GRANTHAS_DIR, file);
    const arr = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
    if (!Array.isArray(arr)) continue;

    let fileChanged = false;

    for (const row of arr) {
      if (!Array.isArray(row.verses)) continue;
      for (const verse of row.verses) {
        if (!Array.isArray(verse.linesDevanagari)) continue;
        const devPrefixes = new Set(
          verse.linesDevanagari
            .filter((raw) => DEV_LETTER_RE.test(String(raw || '')))
            .map((raw) => String(raw).replace(/[^ऀ-ॣ०-ॿ]/g, '').slice(0, 8))
            .filter((k) => k.length >= 4)
        );
        const nextDev = [];
        const seenDevSet = new Set();
        const movedEnglish = [];
        const preservedTranslit = Array.isArray(verse.linesTransliteration)
          ? [...verse.linesTransliteration]
          : [];

        for (const rawLine of verse.linesDevanagari) {
          const orig = String(rawLine || '').trim();
          if (!orig) continue;

          // Mixed Hindi + English tail ("...गवाह है। It is situated in...")
          const mixedEngMatch = orig.match(/^([\u0900-\u097F\s।॥,\-–—'"‘’“”()०-९]+)\s+((?:It|The|This|There|He|She|In|On|At)\s+[A-Za-z].+)$/);
          if (mixedEngMatch) {
            const devPart = cleanSingleDevanagariLine(mixedEngMatch[1], epicId);
            if (devPart && !seenDevSet.has(devPart)) {
              seenDevSet.add(devPart);
              nextDev.push(devPart);
            }
            movedEnglish.push(mixedEngMatch[2].trim());
            fileChanged = true;
            totalLinesModified++;
            continue;
          }

          if (isPureEnglishProse(orig)) {
            if (!/^(?:Skandh\s+\d+|\d+(?:st|nd|rd|th)?\s+chapter)$/i.test(orig)) {
              movedEnglish.push(orig);
            }
            fileChanged = true;
            totalLinesModified++;
            continue;
          }

          if (isPureIastVerse(orig)) {
            if (!preservedTranslit.includes(orig)) {
              preservedTranslit.push(orig);
            }
            const dev = cleanSingleDevanagariLine(iastToDevanagari(orig), epicId);
            const devKey = dev.replace(/[^ऀ-ॣ०-ॿ]/g, '').slice(0, 8);
            const alreadyHasDevanagariCopy = devKey.length >= 4 && devPrefixes.has(devKey);
            if (dev && !alreadyHasDevanagariCopy && !seenDevSet.has(dev)) {
              seenDevSet.add(dev);
              if (devKey.length >= 4) devPrefixes.add(devKey);
              nextDev.push(dev);
              totalIastConverted++;
            }
            totalLinesModified++;
            fileChanged = true;
            continue;
          }

          const cleaned = cleanSingleDevanagariLine(orig, epicId);
          if (cleaned !== orig) {
            fileChanged = true;
            totalLinesModified++;
          }
          if (cleaned && !seenDevSet.has(cleaned)) {
            seenDevSet.add(cleaned);
            nextDev.push(cleaned);
          }
        }

        if (nextDev.length > 0 || row.verses.length > 1) {
          verse.linesDevanagari = nextDev;
        }
        if (movedEnglish.length > 0 && (!Array.isArray(verse.linesEnglish) || verse.linesEnglish.length === 0)) {
          verse.linesEnglish = movedEnglish;
        }
        if (preservedTranslit.length > 0 && (!Array.isArray(verse.linesTransliteration) || verse.linesTransliteration.length === 0)) {
          verse.linesTransliteration = preservedTranslit;
        }
      }
      if (row.verses.length > 1) {
        const nonEmpty = row.verses.filter((v) => Array.isArray(v.linesDevanagari) && v.linesDevanagari.length > 0);
        if (nonEmpty.length > 0 && nonEmpty.length !== row.verses.length) {
          row.verses = nonEmpty;
          fileChanged = true;
        }
      }
    }

    if (fileChanged) {
      fs.writeFileSync(
        fullPath,
        arr.length > 400 ? JSON.stringify(arr) : JSON.stringify(arr, null, 2),
        'utf8'
      );
      totalFilesChanged++;
      console.log(`  ✓ Cleaned ${file}`);
    }
  }

  console.log(`\n✨ Grantha Hygiene Complete: ${totalFilesChanged}/${files.length} files updated, ${totalLinesModified} lines cleaned (${totalIastConverted} IAST -> Devanagari).`);
}

run();
