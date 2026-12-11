import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTSModule } from '../test-framework.mjs';

function installBrowserStorageMocks() {
  const store = new Map();
  const listeners = new Map();

  const localStorageMock = {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, val) {
      store.set(String(key), String(val));
    },
    removeItem(key) {
      store.delete(String(key));
    },
    clear() {
      store.clear();
    },
  };

  const dispatchedEvents = [];
  const windowMock = {
    localStorage: localStorageMock,
    location: {
      origin: 'https://path.vrindopnishad.in',
      pathname: '/padavali',
      search: '',
      href: 'https://path.vrindopnishad.in/padavali',
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    dispatchEvent(evt) {
      dispatchedEvents.push(evt?.type || 'unknown');
      const set = listeners.get(evt?.type);
      if (set) {
        for (const fn of set) fn(evt);
      }
      return true;
    },
  };

  globalThis.window = windowMock;
  globalThis.localStorage = localStorageMock;
  globalThis.CustomEvent = class CustomEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.detail = init.detail;
    }
  };

  return { store, windowMock, dispatchedEvents };
}

test('searchPhonetics normalizes IAST, Devanagari numerals/nasals, Hinglish variants, and ranks sensibly', async () => {
  const {
    normalizeSearchText,
    matchesBilingualSearch,
    scoreCandidateTextMatch,
    expandQueryPhoneticVariants,
  } = await loadTSModule('src/utils/searchPhonetics.ts');

  assert.equal(normalizeSearchText('॥ Śrī Rādhā — Kṛṣṇa (१२) ।'), 'shri radha krishna 12');
  assert.equal(normalizeSearchText('वृन्दावन धाम'), normalizeSearchText('वृंदावन धाम'));

  // Cross-script & phonetic Hinglish tolerance
  assert.equal(matchesBilingualSearch('vrindavan', 'श्री वृन्दावन धाम महिम'), true);
  assert.equal(matchesBilingualSearch('brindavan', 'श्री वृन्दावन धाम महिम'), true);
  assert.equal(matchesBilingualSearch('bihari', 'बाँके विहारी जू'), true);
  assert.equal(matchesBilingualSearch('gyan', 'श्री ज्ञान सागर'), true);
  assert.equal(matchesBilingualSearch('chaur', 'Hit Chaurasi Mahaprabhu'), true);
  assert.equal(matchesBilingualSearch('radha 12', 'श्री राधा चरण (१२)'), true);
  assert.equal(matchesBilingualSearch('completelyunrelatedxyz', 'हित चौरासी'), false);

  const variants = expandQueryPhoneticVariants('brindavan');
  assert.ok(variants.some((v) => v.includes('vrindavan') || v.includes('vrindaban')));

  // Ranking order: exact title > prefix > contains > body-only
  const exactTitle = scoreCandidateTextMatch('hit chaurasi', 'Hit Chaurasi', 'Hita Harivansh', '');
  const prefixTitle = scoreCandidateTextMatch('hit chaurasi', 'Hit Chaurasi Pada 1', 'Hita Harivansh', '');
  const bodyOnly = scoreCandidateTextMatch('hit chaurasi', 'Mangalacharan', 'Verse 1', 'Text of hit chaurasi compilation');
  assert.ok(exactTitle.boost > prefixTitle.boost, `Expected exact (${exactTitle.boost}) > prefix (${prefixTitle.boost})`);
  assert.ok(prefixTitle.boost > bodyOnly.boost, `Expected prefix (${prefixTitle.boost}) > bodyOnly (${bodyOnly.boost})`);
});

test('readingProgressService unifies aliases, saves exact bookmark & resume positions, deduplicates history, and merges export/import backups', async () => {
  const { store, windowMock } = installBrowserStorageMocks();
  const rps = await loadTSModule('src/services/readingProgressService.ts');

  // 1. Starter alias deduplication on add/match/remove
  const canonicalSlug = 'joi-joi-pyaro-kare-soi-mohi-bhaave-pada-written-by-shri-hita-harivansh-mahaprabhu';
  assert.equal(rps.resolveCanonicalEntityId('hit-chaurasi-01'), canonicalSlug);

  const padStub = {
    id: 'hit-chaurasi-01',
    slug: canonicalSlug,
    titleDevanagari: 'जोई जोई प्यारो करै सोई मोहि भावै',
    titleEnglish: 'Joi Joi Pyaro Kare',
    author: 'हित हरिवंश महाप्रभु',
    collectionId: 'hit-chaurasi',
    rag: 'बिलावल',
    verses: [{ stanzaNumber: 1, linesDevanagari: ['जोई जोई प्यारो करै'] }],
  };

  const addRes = await rps.upsertBookmarkFromPad(padStub, {
    kind: 'pad',
    surface: 'padavali',
    granthaId: 'hit-chaurasi',
    stanzaIndex: 3,
    scrollY: 420,
    readingMode: 'continuous',
  });
  assert.equal(addRes.isBookmarked, true);
  assert.equal(addRes.bookmarks.length, 1);
  assert.equal(addRes.bookmarks[0].stanzaIndex, 3);
  assert.equal(addRes.bookmarks[0].scrollY, 420);
  assert.equal(addRes.bookmarks[0].readingMode, 'continuous');
  assert.equal(rps.bookmarkMatchesPadId(addRes.bookmarks, ['hit-chaurasi-01']), true);
  assert.equal(rps.bookmarkMatchesPadId(addRes.bookmarks, [canonicalSlug]), true);

  // Removing via alternate alias removes without orphan duplicates
  const toggleOff = await rps.upsertBookmarkFromPad({ ...padStub, id: canonicalSlug });
  assert.equal(toggleOff.isBookmarked, false);
  assert.equal(toggleOff.bookmarks.length, 0);

  // Re-add and verify deduplicated saveBookmarkRecords across aliases
  await rps.saveBookmarkRecords([
    {
      id: 'hit-chaurasi-01',
      padId: 'hit-chaurasi-01',
      slug: canonicalSlug,
      kind: 'pad',
      title: 'पद १',
      surface: 'padavali',
      route: `/pad/${canonicalSlug}`,
      stanzaIndex: 1,
      createdAt: 1000,
      updatedAt: 1000,
    },
    {
      id: canonicalSlug,
      padId: canonicalSlug,
      slug: canonicalSlug,
      kind: 'pad',
      title: 'जोई जोई प्यारो करै',
      surface: 'padavali',
      route: `/pad/${canonicalSlug}`,
      stanzaIndex: 4,
      scrollY: 580,
      createdAt: 2000,
      updatedAt: 2000,
    },
  ]);
  const deduped = rps.getBookmarksSync();
  assert.equal(deduped.length, 1);
  assert.equal(deduped[0].stanzaIndex, 4);
  assert.equal(deduped[0].scrollY, 580);

  // 2. Reading progress & deduplicated 40-item history
  const progress1 = await rps.saveReadingProgress({
    kind: 'epic',
    padId: 'bhagavad-gita-ch1-shlok-12',
    slug: 'bhagavad-gita-ch1-shlok-12',
    title: 'श्लोक १२',
    subtitle: 'अध्याय १',
    granthaId: 'bhagavad-gita',
    chapterId: 'bhagavad-gita-ch1',
    verseNumber: 12,
    stanzaIndex: 2,
    scrollY: 910,
    surface: 'epic',
  });
  assert.equal(progress1.route, '/grantha/bhagavad-gita/bhagavad-gita-ch1/bhagavad-gita-ch1-shlok-12');
  assert.equal(rps.getLastReadingProgressSync()?.stanzaIndex, 2);
  assert.equal(rps.getLastReadingProgressSync()?.scrollY, 910);

  // Saving same pad twice updates recency without duplicating history
  await rps.saveReadingProgress({
    kind: 'pad',
    padId: 'hit-chaurasi-01',
    slug: canonicalSlug,
    title: 'जोई जोई प्यारो करै',
    granthaId: 'hit-chaurasi',
    stanzaIndex: 2,
    scrollY: 300,
    readingMode: 'single',
    surface: 'padavali',
  });
  await rps.saveReadingProgress({
    kind: 'pad',
    padId: canonicalSlug,
    slug: canonicalSlug,
    title: 'जोई जोई प्यारो करै',
    granthaId: 'hit-chaurasi',
    stanzaIndex: 5,
    scrollY: 775,
    readingMode: 'continuous',
    surface: 'padavali',
  });
  const hist = rps.getReadingHistorySync();
  assert.equal(hist.length, 2);
  assert.equal(hist[0].stanzaIndex, 5);
  assert.equal(hist[0].scrollY, 775);

  // 3. One-shot pending position restore
  rps.setPendingPositionRestore({
    targetPadId: 'hit-chaurasi-01',
    slug: canonicalSlug,
    kind: 'pad',
    surface: 'padavali',
    granthaId: 'hit-chaurasi',
    stanzaIndex: 5,
    scrollY: 775,
    readingMode: 'continuous',
  });
  assert.equal(rps.peekPendingPositionRestore('epic'), null);
  assert.equal(rps.peekPendingPositionRestore('padavali')?.targetPadId, canonicalSlug);
  const consumed = rps.consumePendingPositionRestore('padavali');
  assert.equal(consumed?.stanzaIndex, 5);
  assert.equal(consumed?.scrollY, 775);
  assert.equal(rps.consumePendingPositionRestore('padavali'), null);

  // 4. Cross-tab storage listener
  let notifyCount = 0;
  const unsub = rps.subscribeSanctuaryLibrary(() => {
    notifyCount += 1;
  });
  const remoteBookmark = [
    {
      id: 'kelimal-02',
      padId: 'kelimal-02',
      slug: 'kelimal-02',
      kind: 'pad',
      title: 'केलिमाल पद २',
      surface: 'dedicated',
      route: '/pad/kelimal-02',
      createdAt: 5000,
      updatedAt: 5000,
    },
  ];
  store.set(rps.BOOKMARKS_RECORDS_KEY, JSON.stringify(remoteBookmark));
  windowMock.dispatchEvent({ type: 'storage', key: rps.BOOKMARKS_RECORDS_KEY });
  assert.equal(notifyCount >= 1, true);
  assert.equal(rps.getBookmarksSync()[0].id, 'kelimal-02');
  unsub();

  // 5. Export & import backup bundle without duplicates
  const bundle = await rps.exportSanctuaryProgressBundle();
  assert.equal(bundle.version, 3);
  assert.ok(Array.isArray(bundle.bookmarks) && bundle.bookmarks.length === 1);

  const importRes = await rps.importSanctuaryProgressBundle({
    version: 3,
    bookmarks: [
      ...bundle.bookmarks,
      {
        id: 'radha-kripa-kataksha',
        padId: 'radha-kripa-kataksha',
        slug: 'shri-radha-kripa-kataksha-stotram',
        kind: 'pad',
        title: 'श्री राधा कृपा कटाक्ष',
        surface: 'dedicated',
        route: '/pad/shri-radha-kripa-kataksha-stotram',
        stanzaIndex: 7,
        scrollY: 640,
        createdAt: 6000,
        updatedAt: 6000,
      },
    ],
    history: bundle.history,
  });
  assert.equal(importRes.bookmarksCount, 2);
  assert.equal(rps.getBookmarksSync().some((b) => b.id === 'shri-radha-kripa-kataksha-stotram' && b.stanzaIndex === 7), true);
  await assert.rejects(() => rps.importSanctuaryProgressBundle('bad-payload'));
});

test('Spotlight search scopes cover rituals/places/stories and SacredDatabase.search scans Hinglish past 6,000 bulk epics', async () => {
  const { matchesSearchScope } = await loadTSModule('src/utils/searchPhonetics.ts');
  assert.equal(matchesSearchScope('r', 'rituals'), true);
  assert.equal(matchesSearchScope('p', 'rituals'), false);
  assert.equal(matchesSearchScope('l', 'places'), true);
  assert.equal(matchesSearchScope('k', 'stories'), true);
  assert.equal(matchesSearchScope('e', 'granthas'), true);
  assert.equal(matchesSearchScope('b', 'saints'), true);

  installBrowserStorageMocks();
  const { SacredDatabase } = await loadTSModule('src/services/sacredDatabase.ts');
  // Simulate 7,000 bulk valmiki-ramayana items BEFORE a Rasik stotra at index 7001
  const items = [];
  for (let i = 0; i < 7000; i++) {
    items.push([`valmiki-filler-${i}`, `राम कथा श्लोक ${i}`, 0, 0, '']);
  }
  items.push(['rasik-test-kripakataksha', 'श्री राधा कृपा कटाक्ष स्तोत्रम्', 1, 1, 'बिलावल']);

  SacredDatabase.loadSearchCatalog({
    cols: ['valmiki-ramayana', 'stotras'],
    authors: ['महर्षि वाल्मीकि', 'भगवान श्री शिव'],
    items,
  });

  const hits = SacredDatabase.search('radha kripa', 10);
  assert.equal(
    hits.some((h) => h.id === 'rasik-test-kripakataksha'),
    true,
    'Expected Hinglish query to find Rasik stotra placed past 7,000 bulk epic entries'
  );
});
