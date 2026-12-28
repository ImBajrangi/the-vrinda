import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  INDIC_SCRIPTS,
  transliterateToIndicScript,
  transliterateLinesToIndicScript,
  formatNumeralsForScript,
  clearIndicScriptCache,
} from '../../src/utils/indicScript.ts';

const ACHYUTA_VERSE_1 = [
  'अच्युतं केशवं रामनारायणं कृष्णदामोदरं वासुदेवं हरिम् ।',
  'श्रीधरं माधवं गोपिकावल्लभं जानकीनायकं रामचन्द्रं भजे ॥ १ ॥',
];

const BRAJ_VERSE = 'राधे श्याम सुखधाम ब्रज भूमि ॐ नमः शिवाय श्रीः कृष्णोऽहम्';

test('INDIC_SCRIPTS exposes 11 complete pan-India scripts with metadata & fonts', () => {
  const ids = INDIC_SCRIPTS.map((s) => s.id);
  assert.deepEqual(ids, ['dev', 'tel', 'tam', 'kan', 'mal', 'ben', 'guj', 'ori', 'guru', 'asm', 'iast']);
  for (const meta of INDIC_SCRIPTS) {
    assert.ok(meta.nativeName.length > 0);
    assert.ok(meta.fontFamily.length > 0);
    assert.ok(meta.sample.length > 0);
    assert.ok(meta.langTag.length > 0);
  }
});

test('Zero leaked Devanagari letters when converting canonical Sanskrit stotra into all 10 non-dev scripts', () => {
  const devLetterRe = /[\u0900-\u0963\u0966-\u097F]/; // allow । (\u0964) and ॥ (\u0965)
  for (const meta of INDIC_SCRIPTS) {
    if (meta.id === 'dev') continue;
    const converted = transliterateLinesToIndicScript(ACHYUTA_VERSE_1, meta.id);
    assert.equal(converted.length, 2, `${meta.id} line count preserved`);
    for (const line of converted) {
      assert.ok(
        !devLetterRe.test(line),
        `Leaked Devanagari in ${meta.id}: ${line}`
      );
      assert.ok(line.trim().length > 10, `Empty output for ${meta.id}`);
    }
  }
});

test('Exact South Indian script fidelity: Telugu, Kannada, Tamil (+ ¹²³⁴ toggle), Malayalam chillu', () => {
  // Telugu
  const tel = transliterateToIndicScript('अच्युतं केशवं श्रीकृष्णः', 'tel');
  assert.equal(tel, 'అచ్యుతం కేశవం శ్రీకృష్ణః');

  // Kannada
  const kan = transliterateToIndicScript('अच्युतं केशवं श्रीकृष्णः', 'kan');
  assert.equal(kan, 'ಅಚ್ಯುತಂ ಕೇಶವಂ ಶ್ರೀಕೃಷ್ಣಃ');

  // Tamil with superscripts (Stotra Nidhi / Madras print standard)
  const tamSup = transliterateToIndicScript('राधा कृष्ण खग घण्टा क्षमा', 'tam', { tamilSuperscripts: true });
  assert.ok(tamSup.includes('ராதா⁴'), `Expected ராதா⁴ in ${tamSup}`);
  assert.ok(tamSup.includes('க்ஷமா'), `Expected க்ஷமா in ${tamSup}`);
  assert.ok(tamSup.includes('க²க³'), `Expected க²க³ in ${tamSup}`);

  // Tamil plain (no superscripts)
  const tamPlain = transliterateToIndicScript('राधा कृष्ण खग', 'tam', { tamilSuperscripts: false });
  assert.ok(!/[²³⁴]/.test(tamPlain), `Plain Tamil should not contain superscripts: ${tamPlain}`);
  assert.ok(tamPlain.includes('ராதா'), `Expected ராதா in ${tamPlain}`);

  // Malayalam chillu endings (भगवन् -> ഭഗവൻ)
  const mal = transliterateToIndicScript('भगवन् श्रीकृष्ण', 'mal');
  assert.ok(mal.includes('ഭഗവൻ'), `Expected Malayalam chillu ൻ in ${mal}`);
  assert.ok(mal.includes('ശ്രീകൃഷ്ണ'), `Expected ശ്രീകൃഷ്ണ in ${mal}`);
});

test('East, West, North & IAST script fidelity: Bengali, Assamese (ৰ/ৱ), Gujarati, Odia, Gurmukhi, IAST', () => {
  const ben = transliterateToIndicScript('राधे कृष्ण ॐ नमः', 'ben');
  assert.ok(ben.includes('রাধে'), `Bengali Radhe: ${ben}`);
  assert.ok(ben.includes('ওঁ'), `Bengali Om: ${ben}`);

  const asm = transliterateToIndicScript('राधे वृन्दावन', 'asm');
  assert.ok(asm.includes('ৰাধে'), `Assamese ৰ in Radhe: ${asm}`);
  assert.ok(asm.includes('ৱ'), `Assamese ৱ in Vrindavan: ${asm}`);

  const guj = transliterateToIndicScript('अच्युतं केशवं ॐ', 'guj');
  assert.ok(guj.includes('અચ્યુતં') && guj.includes('ૐ'), `Gujarati: ${guj}`);

  const ori = transliterateToIndicScript('अच्युतं श्रीकृष्णः', 'ori');
  assert.ok(ori.includes('ଅଚ୍ୟୁତଂ') && ori.includes('ଶ୍ରୀକୃଷ୍ଣଃ'), `Odia: ${ori}`);

  const guru = transliterateToIndicScript('राधे कृष्ण', 'guru');
  assert.ok(guru.includes('ਰਾਧੇ'), `Gurmukhi Radhe: ${guru}`);

  const iast = transliterateToIndicScript(BRAJ_VERSE, 'iast');
  assert.ok(iast.includes('rādhē'), `IAST rādhē: ${iast}`);
  assert.ok(iast.includes('oṁ namaḥ śivāya'), `IAST mantra: ${iast}`);
  assert.ok(iast.includes('śrīḥ'), `IAST visarga: ${iast}`);
  assert.ok(iast.includes("kṛṣṇō'ham"), `IAST avagraha: ${iast}`);
});

test('Numerals, non-Devanagari passthrough, and real ritual corpus integrity', () => {
  assert.equal(formatNumeralsForScript(108, 'dev'), '१०८');
  assert.equal(formatNumeralsForScript(108, 'tel'), '౧౦౮');
  assert.equal(formatNumeralsForScript(108, 'tam'), '௧௦௮');
  assert.equal(formatNumeralsForScript(108, 'kan'), '೧೦೮');
  assert.equal(formatNumeralsForScript(108, 'mal'), '൧൦൮');
  assert.equal(formatNumeralsForScript(108, 'ben'), '১০৮');
  assert.equal(formatNumeralsForScript(108, 'guj'), '૧૦૮');
  assert.equal(formatNumeralsForScript(108, 'ori'), '୧୦୮');
  assert.equal(formatNumeralsForScript(108, 'guru'), '੧੦੮');
  assert.equal(formatNumeralsForScript(108, 'iast'), '108');

  // Non-Devanagari English text untouched
  assert.equal(transliterateToIndicScript('Vrindopnishad 2.0', 'tel'), 'Vrindopnishad 2.0');

  // Real JSON stotra file converts cleanly across scripts
  const achyuta = JSON.parse(
    fs.readFileSync('public/data/rituals/ritual-achyutashtakam.json', 'utf8')
  );
  assert.ok(achyuta.stanzas.length >= 8);
  const allLines = achyuta.stanzas.flatMap((s) => s.textDevanagari);
  const devLetterRe = /[\u0900-\u0963\u0966-\u097F]/;
  for (const sc of ['tel', 'tam', 'kan', 'mal', 'ben', 'guj', 'ori', 'guru', 'asm', 'iast']) {
    const out = transliterateLinesToIndicScript(allLines, sc);
    assert.equal(out.length, allLines.length);
    for (const ln of out) {
      assert.ok(!devLetterRe.test(ln), `Leak in ${sc}: ${ln}`);
    }
  }
});

test('LRU cache and conversion speed stay fast for budget phones (< 50ms for 500 lines)', () => {
  clearIndicScriptCache();
  const sample = Array.from({ length: 500 }, () => ACHYUTA_VERSE_1[0]);
  const t0 = performance.now();
  const first = transliterateLinesToIndicScript(sample, 'tel');
  const second = transliterateLinesToIndicScript(sample, 'tel');
  const elapsed = performance.now() - t0;
  assert.equal(first[0], second[0]);
  assert.ok(elapsed < 50, `Expected fast conversion, got ${elapsed.toFixed(2)}ms`);
});
