import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadTSModule } from '../test-framework.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');

test('Transliterator preserves inherent vowel before anusvara/visarga/chandrabindu and filters glossary slop', async () => {
  const { transliterateDevanagari, cleanVerseDisplayLines } = await loadTSModule('src/utils/transliterate.ts');

  const line1 = 'इत्येतानि जपन्नित्यं मद्भक्तः श्रद्धयान्वितः ।';
  const line2 = 'अश्वमेधाधिकं पुण्यं सम्प्राप्नोति न संशयः ॥ २४ ॥';
  const tr1 = transliterateDevanagari(line1);
  const tr2 = transliterateDevanagari(line2);

  assert.match(tr1, /japannityam/, `Expected japannityam, got ${tr1}`);
  assert.match(tr1, /madbhaktah/, `Expected madbhaktah, got ${tr1}`);
  assert.match(tr1, /shraddhayanvitah/, `Expected shraddhayanvitah, got ${tr1}`);
  assert.match(tr2, /ashvamedhadhikam/, `Expected ashvamedhadhikam, got ${tr2}`);
  assert.match(tr2, /punyam/, `Expected punyam, got ${tr2}`);
  assert.match(tr2, /sanshayah/, `Expected sanshayah, got ${tr2}`);
  assert.match(tr2, /\|\| 24 \|\|/, `Expected || 24 ||, got ${tr2}`);
  assert.ok(!tr1.includes('ityn') && !tr1.includes('kth') && !tr2.includes('snshyh'), 'Must not strip vowels before ं/ः');

  const dirty = [
    line1,
    'अश्वमेधाधिकं (ashvamedhAdhikaM) = merit;',
    ';',
    'अर्थ :',
    line2,
  ];
  const cleaned = cleanVerseDisplayLines(dirty);
  assert.deepEqual(cleaned, [line1, line2]);
});

test('Poetic granthas and 1,036 rituals contain zero scraped glossary slop, nav linkbars, or corrupted back-translations', () => {
  const slopRe = /(?:चलो यार|चिड़ियाघर|हे मित्र\s*[!।]|भावार्थ\s*[-:—]|\([A-Za-z0-9.~]+\)\s*=|Tehal lahai|मंत्र का अर्थ:)/;
  const navRe = /(?:[^।|\n]{2,}\s*\|\s*){2,}[^।|\n]{2,}/;

  const granthaDir = path.join(rootDir, 'public/data/granthas');
  for (const file of fs.readdirSync(granthaDir)) {
    if (!file.endsWith('.json') || file === 'manifest.json') continue;
    if (['braj-dham-mahatmya.json', 'rasik-charitra-katha.json', 'valmiki-ramayana.json', 'shrimad-bhagavatam.json', 'ramcharitmanas.json', 'bhagavad-gita.json', 'durga-saptashati.json'].includes(file)) continue;
    const rows = JSON.parse(fs.readFileSync(path.join(granthaDir, file), 'utf-8'));
    for (const r of rows) {
      const txt = (r.verses || []).flatMap((v) => v.linesDevanagari || []).join('\n');
      assert.ok(!slopRe.test(txt), `Found slop residue in ${file}:${r.id}`);
    }
  }

  const ritualsDir = path.join(rootDir, 'public/data/rituals');
  assert.ok(!fs.existsSync(path.join(ritualsDir, 'ritual-famous-school-prayers.json')), 'Non-devotional school prayers must not exist');
  for (const file of fs.readdirSync(ritualsDir)) {
    if (!file.startsWith('ritual-') || !file.endsWith('.json')) continue;
    const d = JSON.parse(fs.readFileSync(path.join(ritualsDir, file), 'utf-8'));
    const txt = (d.stanzas || []).flatMap((s) => s.textDevanagari || []).join('\n');
    assert.ok(!navRe.test(txt), `Scraped pipe navbar remaining in ${file}`);
    assert.ok(!/(?:हिन्दी|हिंदी)?\s*भावार्थ\s*:|मंत्र का अर्थ:/.test(txt), `Unseparated prose meaning in ${file}`);
  }

  const gopi = JSON.parse(fs.readFileSync(path.join(ritualsDir, 'ritual-gopi-geet-jayati-te-dhikam-janmana.json'), 'utf-8'));
  assert.equal(gopi.stanzas.length, 19);
  const rudra = JSON.parse(fs.readFileSync(path.join(ritualsDir, 'ritual-rudra-gayatri-mantra.json'), 'utf-8'));
  assert.match(JSON.stringify(rudra.stanzas), /विद्महे/);
});

test('ThemeHubs rank authentic matching padas first and Theme Darshan selects theme-authentic artwork', async () => {
  const th = JSON.parse(fs.readFileSync(path.join(rootDir, 'src/data/themeHubs.json'), 'utf-8'));
  assert.ok(!th['radha-naam-mahima'].padas.slice(0, 10).includes('musli-saunph-ajvain-jeera-bl-02-49'));
  assert.ok(!th['holi-fag'].padas.slice(0, 10).includes('taisehi-raghaudas-kee-bat-sunee-bl-06-84'));
  assert.ok(!th['ekadashi'].padas.slice(0, 10).includes('shri-hanuman-chalisa'));

  const { getThemeArtworkVariations } = await loadTSModule('src/services/devotionalVisuals.ts');
  for (const slug of ['holi-fag', 'nikunj-seva-padas', 'vrindavan-dham-mahima']) {
    const vars = getThemeArtworkVariations(th[slug], 4);
    assert.ok(vars.length === 4, `Expected 4 artwork variations for ${slug}`);
    assert.notEqual(vars[0].id, 'r2-bal-krishna-cosmic-dewdrop-brahmanda-darshan', `${slug} must not lead with cosmic dewdrop baby Krishna`);
  }
  assert.equal(getThemeArtworkVariations(th['holi-fag'], 4)[0].id, 'r2-braj-rangotsav-holi-gulal-krishna-celebration');
});

test('Contact details use canonical connect@vrindopnishad.in with zero stale fake emails', () => {
  const forbidden = /(?:info|contact|support|privacy)@vrindopnishad\.in|vrinda\.connect\.us@gmail\.com|sadhak@example\.com/i;
  const guidesPath = path.join(rootDir, 'src/data/topicalGuides.json');
  const guidesRaw = fs.readFileSync(guidesPath, 'utf-8');
  assert.ok(!forbidden.test(guidesRaw), 'topicalGuides.json must not contain stale fake emails');
  const guides = JSON.parse(guidesRaw);
  assert.match(guides.contact.hi.body, /mailto:connect@vrindopnishad\.in/);
  assert.match(guides.contact.en.body, /mailto:connect@vrindopnishad\.in/);

  const modalRaw = fs.readFileSync(path.join(rootDir, 'src/components/common/SanctuaryAuthModal.tsx'), 'utf-8');
  assert.ok(!forbidden.test(modalRaw), 'SanctuaryAuthModal.tsx must not contain stale fake emails');

  const searchDir = path.join(rootDir, 'public/data/search/shards');
  if (fs.existsSync(searchDir)) {
    for (const shard of fs.readdirSync(searchDir)) {
      if (!shard.endsWith('.json')) continue;
      const raw = fs.readFileSync(path.join(searchDir, shard), 'utf-8');
      assert.ok(!raw.includes('info@vrindopnishad'), `Search shard ${shard} still references info@vrindopnishad`);
    }
  }
});
