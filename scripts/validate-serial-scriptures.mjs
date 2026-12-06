#!/usr/bin/env node
/**
 * Vrindopnisad — Canonical Scriptural Serialization & Completeness Validator
 * Verifies strict 1..N sequential integrity, slug hygiene, and absence of
 * truncated/misplaced fragments across serialized Padavalis & Stotras.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const granthasDir = path.resolve(projectRoot, 'public/data/granthas');

const DEV_MAP = { '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9' };
function devToInt(s) {
  return parseInt(String(s).replace(/[०-९]/g, (c) => DEV_MAP[c] ?? c), 10);
}

function loadGrantha(id) {
  return JSON.parse(fs.readFileSync(path.join(granthasDir, `${id}.json`), 'utf-8'));
}

export function validateSerialScriptures() {
  const failures = [];
  const legacyPath = path.resolve(projectRoot, 'src/data/legacySlugRedirects.json');
  const legacyRedirects = fs.existsSync(legacyPath) ? JSON.parse(fs.readFileSync(legacyPath, 'utf-8')) : {};

  // 1. Validate hit-chaurasi.json (84 Hit Chaurasi + 24 Sphut Vani + 270 RSN + 22 Anubandh)
  const hc = loadGrantha('hit-chaurasi');
  const hcMain = hc.filter((x) => x.chapterName === 'श्री हित चौरासी');
  const hcSphut = hc.filter((x) => x.chapterName === 'श्री हित स्फुट वाणी');
  const hcRsn = hc.filter((x) => String(x.chapterName || '').includes('राधा सुधा निधि'));

  if (hcMain.length !== 84) failures.push(`Hit Chaurasi expected 84 padas, found ${hcMain.length}`);
  if (hcSphut.length !== 24) failures.push(`Hit Sphut Vani expected 24 padas, found ${hcSphut.length}`);
  if (hcRsn.length !== 270) failures.push(`Radha Sudha Nidhi expected 270 shlokas, found ${hcRsn.length}`);

  hcSphut.forEach((p, idx) => {
    const joined = (p.verses || []).flatMap((v) => v.linesDevanagari || []).join(' ');
    if (joined.includes('प्रगट कृपाला')) failures.push(`Hit Sphut Vani contains misplaced non-Harivansh verse at #${idx + 1}`);
    if (p.id !== `shri-hit-sphut-vani-${idx + 1}`) failures.push(`Hit Sphut Vani sequence mismatch at index ${idx}: got ${p.id}`);
  });
  if (!hcSphut[2]?.verses?.flatMap((v) => v.linesDevanagari || []).join(' ').includes('ना जानों छिन')) {
    failures.push('Hit Sphut Vani #3 (ना जानों छिन-अंत) is missing');
  }

  for (let i = 0; i < hcRsn.length; i++) {
    if (hcRsn[i].slug !== `radha-sudha-nidhi-shloka-${i + 1}`) {
      failures.push(`Radha Sudha Nidhi sequence mismatch at ${i + 1}: ${hcRsn[i].slug}`);
      break;
    }
    if (!hcRsn[i].hindiMeaning && !hcRsn[i].purport) {
      failures.push(`Radha Sudha Nidhi shloka ${i + 1} missing meaning/purport`);
      break;
    }
  }

  // 2. Validate kelimal.json (110 Kelimal + 18 Ashtadash Siddhant)
  const km = loadGrantha('kelimal');
  const kmMain = km.filter((x) => String(x.chapterName || '').includes('केलिमाल'));
  const kmAsh = km.filter((x) => String(x.chapterName || '').includes('सिद्धांत'));
  if (kmMain.length !== 110) failures.push(`Kelimal expected 110 padas, found ${kmMain.length}`);
  if (kmAsh.length !== 18) failures.push(`Ashtadash Siddhant expected 18 padas, found ${kmAsh.length}`);

  // 3. Validate bayalees-leela.json (All 48 canonical RKK sections, full verses & zero chopped Savaiya marks)
  const bl = loadGrantha('bayalees-leela');
  const blChapters = new Set(bl.map((x) => x.chapterName));
  if (blChapters.size < 48) failures.push(`Bayalis Leela expected all 48 serialized sections, found ${blChapters.size}`);
  if (!blChapters.has('३. मन शिक्षा लीला') || !blChapters.has('१४. शृंगार शत लीला (प्रथम शृंखला)') || !blChapters.has('४४. दान लीला') || !blChapters.has('पद्यावली')) {
    failures.push('Bayalis Leela missing core canonical sections');
  }
  const favyo = bl.find((x) => JSON.stringify(x).includes('कैसौ फव्यौ'));
  const favyoLines = favyo?.verses?.flatMap((v) => v.linesDevanagari || []) || [];
  if (!favyo || favyoLines.length < 4 || !favyoLines.join(' ').includes('।।6।।')) {
    failures.push('Bayalis Leela Savaiya "कैसौ फव्यौ है नीलांबर सुंदर" is incomplete or malformed');
  }

  // 4. Validate raskhan-padavali.json -> Prem Vatika 1..53
  const rp = loadGrantha('raskhan-padavali');
  const pv = rp.filter((x) => x.chapterName === 'प्रेम वाटिका');
  if (pv.length !== 53) failures.push(`Prem Vatika expected 53 serialized Dohas, found ${pv.length}`);
  pv.forEach((d, idx) => {
    const n = idx + 1;
    const lines = d.verses?.flatMap((v) => v.linesDevanagari || []).join(' ') || '';
    const endMatch = lines.match(/[।॥]+\s*([0-9०-९]+)\s*[।॥]+\s*$/);
    if (!endMatch || devToInt(endMatch[1]) !== n) {
      failures.push(`Prem Vatika Doha #${n} missing or mismatched trailing verse marker: ${lines.slice(-30)}`);
    }
  });
  const pvAllText = pv.map((d) => (d.verses?.[0]?.linesDevanagari || []).join(' ')).join('\n');
  if (!pvAllText.includes('श्रुति पुरान आगम') || !pvAllText.includes('राधा माधव सखिन संग')) {
    failures.push('Prem Vatika missing canonical Doha #10 or #53');
  }

  // 5. Validate Gopi Geet 1..19 in shrimad-bhagavatam.json
  const sbg = loadGrantha('shrimad-bhagavatam');
  const gg = sbg.filter((x) => String(x.chapterName || '').includes('दशम') && String(x.chapterName || '').includes('अध्याय 31'));
  if (gg.length !== 19) failures.push(`Gopi Geet (Bhagavatam 10.31) expected 19 shlokas, found ${gg.length}`);

  // 5b. Validate Shri Radha Kripa Kataksha Stotram 1..19 in stotras.json + ritual JSON
  const stotras = loadGrantha('stotras');
  const rkkPad = stotras.find((x) => x.id === 'shri-radha-kripa-kataksha-stotram');
  if (!rkkPad || (rkkPad.verses || []).length !== 19) {
    failures.push(`Radha Kripa Kataksha Stotram (stotras.json) expected 19 shlokas, found ${rkkPad?.verses?.length ?? 0}`);
  } else {
    rkkPad.verses.forEach((v, idx) => {
      if (v.stanzaNumber !== idx + 1 || !(v.linesTransliteration || []).length) {
        failures.push(`Radha Kripa Kataksha Stotram (stotras.json) stanza #${idx + 1} missing sequence or transliteration`);
      }
    });
  }
  const rkkRitualPath = path.resolve(projectRoot, 'public/data/rituals/ritual-shri-radha-kripa-kataksha-stotram.json');
  const rkkRitual = fs.existsSync(rkkRitualPath) ? JSON.parse(fs.readFileSync(rkkRitualPath, 'utf-8')) : null;
  if (!rkkRitual || (rkkRitual.stanzas || []).length !== 19 || rkkRitual.totalVerses !== 19) {
    failures.push(`ritual-shri-radha-kripa-kataksha-stotram.json expected 19 stanzas, found ${rkkRitual?.stanzas?.length ?? 0}`);
  }

  // 6. Universal Slug Hygiene & Legacy Redirect Collision Check across validated granthas
  for (const gid of ['hit-chaurasi', 'kelimal', 'bayalees-leela', 'raskhan-padavali']) {
    const items = loadGrantha(gid);
    const localSlugs = new Set();
    for (const item of items) {
      if (!item.slug || !/^[a-z0-9\-_]+$/.test(item.slug)) {
        failures.push(`Invalid non-ASCII/dirty slug in ${gid}: "${item.slug}"`);
      }
      if (localSlugs.has(item.slug)) {
        failures.push(`Duplicate slug inside ${gid}: "${item.slug}"`);
      }
      localSlugs.add(item.slug);
      if (Object.prototype.hasOwnProperty.call(legacyRedirects, item.slug)) {
        failures.push(`Active canonical slug "${item.slug}" in ${gid} collides with legacySlugRedirects key`);
      }
      const hasLines = (item.verses || []).some((v) => (v.linesDevanagari || []).length > 0);
      if (!hasLines) failures.push(`Empty verses in ${gid}: ${item.slug}`);
      if (item.rag && /[।॥,\.\?\!]/.test(item.rag)) {
        failures.push(`Invalid poetic line captured as Raga in ${gid}: "${item.rag}"`);
      }
    }
  }

  // 7. Validate Ramcharitmanas (7 Kandas chronological, 0 Kannada chars, <= 24 lines per card)
  const rcm = loadGrantha('ramcharitmanas');
  const rcmKands = new Set(rcm.map((x) => x.chapterId));
  if (rcmKands.size !== 7) {
    failures.push(`Ramcharitmanas expected all 7 Kandas, found ${rcmKands.size}`);
  }
  const rcmOversized = rcm.filter((x) => (x.verses || []).flatMap((v) => v.linesDevanagari || []).length > 24);
  if (rcmOversized.length > 0) {
    failures.push(`Ramcharitmanas has ${rcmOversized.length} lumped cards exceeding 24 lines (e.g. ${rcmOversized[0].id})`);
  }
  if (rcm.some((x) => /[\u0C80-\u0CFF]/.test(JSON.stringify(x)))) {
    failures.push('Ramcharitmanas contains Kannada-script corruption');
  }

  if (failures.length > 0) {
    throw new Error(`Serial Scripture Validation Failed:\n  - ${failures.join('\n  - ')}`);
  }

  return {
    hitChaurasi: hcMain.length,
    sphutVani: hcSphut.length,
    radhaSudhaNidhi: hcRsn.length,
    kelimal: kmMain.length,
    ashtadashSiddhant: kmAsh.length,
    bayaleesLeelaSections: blChapters.size,
    bayaleesLeelaVerses: bl.length,
    premVatika: pv.length,
    gopiGeet: gg.length,
    ramcharitmanasCards: rcm.length,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const summary = validateSerialScriptures();
  console.log('✅ Canonical Serial Scripture Integrity Verified:', JSON.stringify(summary));
}
