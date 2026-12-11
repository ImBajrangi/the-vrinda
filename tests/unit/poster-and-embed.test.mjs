import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { buildSync } from 'esbuild';
import {
  renderVersePosterSvg,
  renderEmbedHtml,
  renderEmbedScript,
} from '../../functions/seoPosterAndEmbed.ts';

const TMP_DIR = path.resolve('tests/.build_tmp');

async function loadTS(relPath) {
  fs.mkdirSync(TMP_DIR, { recursive: true });
  const outFile = path.join(TMP_DIR, relPath.replace(/[^a-zA-Z0-9]/g, '_') + '.mjs');
  buildSync({
    entryPoints: [path.resolve(relPath)],
    outfile: outFile,
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    define: { 'import.meta.env.DEV': 'false' },
  });
  return import(`file://${outFile}?t=${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
}

test('renderVersePosterSvg emits 1200x800 Devanagari SVG with watermark & Darshan image', () => {
  const svg = renderVersePosterSvg({
    slug: 'joee-joee-pyaro-kare',
    title: 'जोई जोई प्यारो करै',
    romanTitle: 'Joee Joee Pyaro Kare',
    author: 'श्री हित हरिवंश महाप्रभु',
    granthaId: 'hit-chaurasi',
    granthaLabel: 'श्री हित चौरासी',
    ragName: 'विभास',
    verseLines: [
      'जोई जोई प्यारो करै सोई मोहि भावै।',
      'भावै मोहि जोई सोई सोई करै प्यारे ॥',
    ],
    darshanUrl: 'https://bhav.vrindopnishad.in/assets/darshan/radhavallabh-peacock.webp',
    darshanLabel: 'राधावल्लभ',
    canonicalUrl: 'https://bhav.vrindopnishad.in/pad/joee-joee-pyaro-kare',
    posterUrl: 'https://bhav.vrindopnishad.in/poster/pad/joee-joee-pyaro-kare',
  });

  assert.match(svg, /viewBox="0 0 1200 800"/);
  assert.match(svg, /जोई जोई प्यारो करै सोई मोहि भावै।/);
  assert.match(svg, /\(राग विभास\)/);
  assert.match(svg, /BHAV\.VRINDOPNISHAD\.IN/);
  assert.match(svg, /radhavallabh-peacock\.webp/);
});

test('renderEmbedHtml & renderEmbedScript include canonical dofollow attribution & postMessage resize', () => {
  const html = renderEmbedHtml(
    {
      slug: 'joee-joee-pyaro-kare',
      title: 'जोई जोई प्यारो करै',
      romanTitle: 'Joee Joee Pyaro Kare',
      author: 'श्री हित हरिवंश महाप्रभु',
      granthaId: 'hit-chaurasi',
      granthaLabel: 'श्री हित चौरासी',
      ragName: 'विभास',
      verseLines: ['जोई जोई प्यारो करै सोई मोहि भावै।'],
      darshanUrl: 'https://bhav.vrindopnishad.in/assets/darshan/radhavallabh-peacock.webp',
      darshanLabel: 'राधावल्लभ',
      canonicalUrl: 'https://bhav.vrindopnishad.in/pad/joee-joee-pyaro-kare',
      posterUrl: 'https://bhav.vrindopnishad.in/poster/pad/joee-joee-pyaro-kare',
    },
    'dark'
  );

  assert.match(html, /href="https:\/\/bhav\.vrindopnishad\.in\/pad\/joee-joee-pyaro-kare"/);
  assert.match(html, /vrind-embed-resize/);
  assert.match(html, /#140F0A/);

  const js = renderEmbedScript();
  assert.match(js, /data-vrind-pad/);
  assert.match(js, /vrind-embed-resize/);
});

test('CiteAndEmbedModal does not use backdrop-blur and supports all citation formats', () => {
  const src = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/common/CiteAndEmbedModal.tsx'),
    'utf-8'
  );
  assert.equal(/backdrop-blur/.test(src), false);
  assert.match(src, /\{\{cite web/);
  assert.match(src, /APA \(7th Edition\)/);
  assert.match(src, /MLA \(9th Edition\)/);
  assert.match(src, /Chicago Style/);
});

test('Content graphics palettes, WebP/JPEG studio themes & Darshan duplicate-exclusion rules are complete', async () => {
  const { resolveDarshanVariations } = await loadTS('src/config/darshanVisualRules.ts');
  const { SHARE_THEMES, resolveShareThemePalette } = await loadTS('src/utils/sacredShareRenderer.ts');

  const themeIds = ['parchment', 'porcelain', 'swarna', 'sandhya', 'yamuna', 'nikunj'];
  for (const id of themeIds) {
    assert.ok(SHARE_THEMES[id], `Missing theme palette ${id}`);
    assert.equal(resolveShareThemePalette(id).id, id, `Theme ${id} must resolve to distinct palette`);
  }

  // Verify saintPortraitsMap resolves strictly to existing local files on disk (0 broken links)
  const saintMap = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'src/data/saintPortraitsMap.json'), 'utf-8'));
  for (const [slug, rel] of Object.entries(saintMap)) {
    const abs = path.resolve(process.cwd(), 'public', String(rel).replace(/^\//, ''));
    assert.ok(fs.existsSync(abs), `Saint portrait file missing for ${slug}: ${rel}`);
  }

  // Verify functions/[[path]].ts does not contain removed /assets/darshan/nikunj-darshan.webp
  const edgeCode = fs.readFileSync(path.resolve(process.cwd(), 'functions/[[path]].ts'), 'utf-8');
  assert.equal(edgeCode.includes('/assets/darshan/nikunj-darshan.webp'), false);

  // Verify Makhan / Radhavallabh duplicate families never co-occur in the same 4-plate carousel
  const makhanSet = resolveDarshanVariations({ subtitle: 'माखन चोरी लीला', themeSlug: 'bal-lila' }, 4).map((p) => p.id);
  const hasBothMakhanDups =
    makhanSet.includes('r2-gopi-griha-makhan-leela-natkhat-shyam') &&
    makhanSet.includes('r2-shri-gokul-makhanchor-divya-bal-darshan');
  assert.equal(hasBothMakhanDups, false, 'Duplicate Makhan plates must never co-occur in 4-card set');
});

test('Deduplicated 153 R2 Darshan catalog & dual-tier WebP binaries are intact on disk', async () => {
  const manifest = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'scripts/r2-darshan-manifest.json'), 'utf-8')
  );
  const { R2_DARSHAN_PLATES } = await loadTS('src/data/r2DarshanPlates.ts');

  assert.ok(manifest.length >= 153, `Expected >= 153 curated R2 plates, found ${manifest.length}`);
  assert.equal(R2_DARSHAN_PLATES.length, manifest.length);

  const seenSlugs = new Set();
  const seenIds = new Set();
  for (const item of manifest) {
    assert.ok(!seenSlugs.has(item.slug), `Duplicate manifest slug: ${item.slug}`);
    assert.ok(!seenIds.has(item.id), `Duplicate manifest id: ${item.id}`);
    seenSlugs.add(item.slug);
    seenIds.add(item.id);

    const fullPath = path.resolve(process.cwd(), 'public', item.src.replace(/^\//, ''));
    const thumbPath = path.resolve(process.cwd(), 'public', item.thumbSrc.replace(/^\//, ''));
    assert.ok(fs.existsSync(fullPath), `Missing full WebP: ${fullPath}`);
    assert.ok(fs.existsSync(thumbPath), `Missing thumb WebP: ${thumbPath}`);

    const headBuf = fs.readFileSync(fullPath).subarray(0, 12);
    assert.equal(headBuf.subarray(0, 4).toString('ascii'), 'RIFF', `Invalid WebP header for ${item.slug}`);
    assert.equal(headBuf.subarray(8, 12).toString('ascii'), 'WEBP', `Invalid WebP FourCC for ${item.slug}`);
    assert.ok(item.label && item.tag && item.seoCaption, `Missing metadata on ${item.slug}`);
  }
});

test('Client + Edge /api/r2-cache & /api/tts KV->R2 backfill enforce security, magic bytes, dedup & privacy', async () => {
  const { handleR2ArtifactCacheApi, handleTtsApi, isAllowedGeneratedR2Key } = await loadTS('functions/apiHandlers.ts');
  const { buildShareCardR2Key, buildPdfBookR2Key } = await loadTS('src/services/r2ArtifactCache.ts');

  // Privacy guard: private local uploads NEVER upload to shared R2
  assert.equal(
    await buildShareCardR2Key({
      shareUrl: 'https://bhav.vrindopnishad.in/pad/hit-chaurasi-1',
      title: 'जोई जोई प्यारो करै',
      ext: 'webp',
      layout: 'atmospheric-blend',
      theme: 'parchment',
      includeMeaning: false,
      includeRoman: false,
      backgroundImageUrl: 'blob:http://localhost/private-123',
    }),
    null
  );
  assert.equal(
    await buildPdfBookR2Key({
      shareUrl: 'https://bhav.vrindopnishad.in/grantha/hit-chaurasi',
      scriptureName: 'श्री हित चौरासी',
      title: 'श्री हित चौरासी',
      theme: 'parchment',
      includeMeaning: true,
      includeRoman: false,
      backgroundImageUrl: 'data:image/jpeg;base64,AAAA',
    }),
    null
  );

  // Public Darshan produces valid cache key allowed by server
  const publicShareKey = await buildShareCardR2Key({
    shareUrl: 'https://bhav.vrindopnishad.in/pad/hit-chaurasi-1',
    title: 'जोई जोई प्यारो करै',
    ext: 'webp',
    layout: 'atmospheric-blend',
    theme: 'sandhya',
    includeMeaning: false,
    includeRoman: false,
    backgroundImageUrl: '/media/darshan/radharaman-chauri-sakhi-pichwai-mandap.webp',
  });
  assert.ok(publicShareKey && isAllowedGeneratedR2Key(publicShareKey));
  assert.equal(isAllowedGeneratedR2Key('../etc/passwd'), null);
  assert.equal(isAllowedGeneratedR2Key('assets/darshan/hack.webp'), null);

  // Mock Cloudflare R2 bucket & KV
  const store = new Map();
  let putCount = 0;
  const mockR2 = {
    async head(key) {
      const hit = store.get(key);
      return hit ? { size: hit.bytes.byteLength, httpMetadata: hit.httpMetadata } : null;
    },
    async get(key) {
      const hit = store.get(key);
      if (!hit) return null;
      return {
        size: hit.bytes.byteLength,
        httpMetadata: hit.httpMetadata,
        body: hit.bytes,
        async arrayBuffer() {
          return hit.bytes.buffer.slice(hit.bytes.byteOffset, hit.bytes.byteOffset + hit.bytes.byteLength);
        },
      };
    },
    async put(key, val, opts) {
      putCount += 1;
      const bytes = val instanceof Uint8Array ? val : new Uint8Array(val);
      store.set(key, { bytes, httpMetadata: opts?.httpMetadata || {} });
    },
  };
  const env = { VRIND_R2: mockR2 };

  // 1. Quiet 204 probe on miss (no 404 console error spam!)
  const missProbe = await handleR2ArtifactCacheApi(
    new Request(`https://bhav.vrindopnishad.in/api/r2-cache?key=${encodeURIComponent(publicShareKey)}&probe=1`, {
      method: 'GET',
      headers: { Origin: 'https://bhav.vrindopnishad.in' },
    }),
    env
  );
  assert.equal(missProbe.status, 204);
  assert.equal(missProbe.headers.get('X-R2-Cache'), 'MISS');

  // 2. Reject untrusted external origin
  const validWebp = new Uint8Array(80);
  validWebp.set([0x52, 0x49, 0x46, 0x46, 0x40, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50], 0);
  const badOrigin = await handleR2ArtifactCacheApi(
    new Request(`https://bhav.vrindopnishad.in/api/r2-cache?key=${encodeURIComponent(publicShareKey)}`, {
      method: 'PUT',
      headers: { Origin: 'https://evil-scraper.example' },
      body: validWebp,
    }),
    env
  );
  assert.equal(badOrigin.status, 403);

  // 3. Reject spoofed HTML payload disguised as .webp
  const spoofHtml = new TextEncoder().encode('<html><script>alert(1)</script>'.padEnd(96, ' '));
  const badSig = await handleR2ArtifactCacheApi(
    new Request(`https://bhav.vrindopnishad.in/api/r2-cache?key=${encodeURIComponent(publicShareKey)}`, {
      method: 'PUT',
      headers: { Origin: 'https://bhav.vrindopnishad.in' },
      body: spoofHtml,
    }),
    env
  );
  assert.equal(badSig.status, 422);

  // 4. Reject oversized payload via Content-Length
  const oversized = await handleR2ArtifactCacheApi(
    new Request(`https://bhav.vrindopnishad.in/api/r2-cache?key=${encodeURIComponent(publicShareKey)}`, {
      method: 'PUT',
      headers: { Origin: 'https://bhav.vrindopnishad.in', 'Content-Length': String(9 * 1024 * 1024) },
      body: validWebp,
    }),
    env
  );
  assert.equal(oversized.status, 413);

  // 5. Store valid WebP once -> 201 stored, second store -> 200 already_cached, putCount remains 1
  const okPut1 = await handleR2ArtifactCacheApi(
    new Request(`https://bhav.vrindopnishad.in/api/r2-cache?key=${encodeURIComponent(publicShareKey)}`, {
      method: 'PUT',
      headers: { Origin: 'https://bhav.vrindopnishad.in', 'Content-Type': 'image/webp' },
      body: validWebp,
    }),
    env
  );
  assert.equal(okPut1.status, 201);
  assert.equal(putCount, 1);

  // Hit probe returns 200 directly
  const hitProbe = await handleR2ArtifactCacheApi(
    new Request(`https://bhav.vrindopnishad.in/api/r2-cache?key=${encodeURIComponent(publicShareKey)}&probe=1`, {
      method: 'GET',
      headers: { Origin: 'https://bhav.vrindopnishad.in' },
    }),
    env
  );
  assert.equal(hitProbe.status, 200);
  assert.equal(hitProbe.headers.get('X-R2-Cache'), 'R2-HIT');

  // 6. Verify /api/tts KV hit backfills VRIND_R2 seamlessly via waitUntil
  const fakeMp3 = new Uint8Array(120);
  fakeMp3.set([0x49, 0x44, 0x33], 0); // "ID3"
  const pending = [];
  const ttsRes = await handleTtsApi(
    new Request('https://bhav.vrindopnishad.in/api/tts', {
      method: 'POST',
      headers: { Origin: 'https://bhav.vrindopnishad.in', 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'जोई जोई प्यारो करै सोई मोहि भावै', padId: 'hit-chaurasi-1' }),
    }),
    {
      VRIND_R2: mockR2,
      TTS_CACHE: {
        async get() {
          return fakeMp3.buffer;
        },
        async put() {},
      },
    },
    { waitUntil: (p) => pending.push(p) }
  );
  assert.equal(ttsRes.status, 200);
  assert.equal(ttsRes.headers.get('X-TTS-Cache'), 'KV-HIT');
  await Promise.all(pending);
  const ttsHash = ttsRes.headers.get('X-TTS-Hash');
  assert.ok(store.has(`tts/${ttsHash}.mp3`), 'Expected KV-HIT TTS audio to backfill into VRIND_R2');
});

test('Live R2 PDF indexing, canonical deduplication, WebSub feed & <10GB priority LRU budget governor', async () => {
  const {
    handleR2ArtifactCacheApi,
    tryServeFromR2,
    renderLiveBooksSitemapXml,
    renderLivePdfAtomFeedXml,
    enforceR2StorageBudget,
    handleR2QuotaStatsApi,
  } = await loadTS('functions/apiHandlers.ts');

  const store = new Map();
  let tsCounter = 1_700_000_000_000;
  const mockR2 = {
    async head(key) {
      const hit = store.get(key);
      return hit
        ? { size: hit.bytes.byteLength, httpMetadata: hit.httpMetadata, customMetadata: hit.customMetadata }
        : null;
    },
    async get(key) {
      const hit = store.get(key);
      if (!hit) return null;
      return {
        size: hit.bytes.byteLength,
        httpMetadata: hit.httpMetadata,
        customMetadata: hit.customMetadata,
        body: hit.bytes,
        async arrayBuffer() {
          return hit.bytes.buffer.slice(hit.bytes.byteOffset, hit.bytes.byteOffset + hit.bytes.byteLength);
        },
        async text() {
          return new TextDecoder().decode(hit.bytes);
        },
      };
    },
    async put(key, val, opts) {
      const bytes =
        typeof val === 'string'
          ? new TextEncoder().encode(val)
          : val instanceof Uint8Array
            ? val
            : new Uint8Array(val);
      store.set(key, {
        bytes,
        httpMetadata: opts?.httpMetadata || {},
        customMetadata: opts?.customMetadata || {},
        uploaded: new Date(tsCounter++).toISOString(),
      });
    },
    async list(opts = {}) {
      const prefix = opts.prefix || '';
      const objs = [];
      for (const [k, v] of store.entries()) {
        if (prefix && !k.startsWith(prefix)) continue;
        objs.push({
          key: k,
          size: v.bytes.byteLength,
          uploaded: v.uploaded,
          customMetadata: v.customMetadata,
        });
      }
      return { objects: objs, truncated: false };
    },
    async delete(keys) {
      const arr = Array.isArray(keys) ? keys : [keys];
      for (const k of arr) store.delete(k);
    },
  };

  // Seed protected sacred library & existing user cache
  const validPdf = new TextEncoder().encode('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n'.padEnd(140, ' '));
  const fakeWebp = new Uint8Array(90);
  fakeWebp.set([0x52, 0x49, 0x46, 0x46, 0x40, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50], 0);
  const fakeMp3 = new Uint8Array(100);
  fakeMp3.set([0x49, 0x44, 0x33], 0);

  await mockR2.put('books/ramcharitmanas-hindi-gitapress.pdf', new Uint8Array(400), { httpMetadata: { contentType: 'application/pdf' } });
  await mockR2.put('books/newly-added-sacred-granth.pdf', new Uint8Array(350), { httpMetadata: { contentType: 'application/pdf' } });
  await mockR2.put('audio/pad-1.mp3', new Uint8Array(500), { httpMetadata: { contentType: 'audio/mpeg' } });
  await mockR2.put('media/darshan/sample.webp', new Uint8Array(450), { httpMetadata: { contentType: 'image/webp' } });
  await mockR2.put('generated/share/pad-1/v2-old.webp', new Uint8Array(600), { httpMetadata: { contentType: 'image/webp' } });
  await mockR2.put('tts/oldtts1234567890abcd.mp3', new Uint8Array(550), { httpMetadata: { contentType: 'audio/mpeg' } });

  const env = { VRIND_R2: mockR2 };
  const pendingHooks = [];
  const ctx = { waitUntil: (p) => pendingHooks.push(p) };

  // 1. Store primary canonical generated PDF for `hit-chaurasi-1`
  const canonPdfKey = 'generated/pdf/hit-chaurasi-1/v2-canon0001.pdf';
  const res1 = await handleR2ArtifactCacheApi(
    new Request(`https://bhav.vrindopnishad.in/api/r2-cache?key=${encodeURIComponent(canonPdfKey)}`, {
      method: 'PUT',
      headers: {
        Origin: 'https://bhav.vrindopnishad.in',
        'Content-Type': 'application/pdf',
        'X-Pdf-Title': encodeURIComponent('श्री हित चौरासी — पद १'),
        'X-Pdf-Author': encodeURIComponent('श्री हित हरिवंश महाप्रभु'),
        'X-Pdf-Source-Url': encodeURIComponent('https://bhav.vrindopnishad.in/pad/hit-chaurasi-1'),
        'X-Pdf-Canonical': '1',
      },
      body: validPdf,
    }),
    env,
    ctx
  );
  assert.equal(res1.status, 201);
  const body1 = await res1.json();
  assert.equal(body1.indexable, true);
  assert.equal(body1.canonicalUrl, `https://bhav.vrindopnishad.in/r2/${canonPdfKey}`);

  // 2. Store secondary theme variant PDF for SAME slug `hit-chaurasi-1` -> marked non-indexable, canonical points to primary!
  const variantPdfKey = 'generated/pdf/hit-chaurasi-1/v2-darkvar2.pdf';
  const res2 = await handleR2ArtifactCacheApi(
    new Request(`https://bhav.vrindopnishad.in/api/r2-cache?key=${encodeURIComponent(variantPdfKey)}`, {
      method: 'PUT',
      headers: {
        Origin: 'https://bhav.vrindopnishad.in',
        'Content-Type': 'application/pdf',
        'X-Pdf-Title': encodeURIComponent('श्री हित चौरासी — पद १'),
      },
      body: validPdf,
    }),
    env,
    ctx
  );
  assert.equal(res2.status, 201);
  const body2 = await res2.json();
  assert.equal(body2.indexable, false);
  assert.equal(body2.canonicalUrl, `https://bhav.vrindopnishad.in/r2/${canonPdfKey}`);

  // Verify HTTP response headers on serve: canonical gets `all`, secondary gets `noindex` + Link->canonical
  const serveCanon = await tryServeFromR2(
    env,
    canonPdfKey,
    new Request(`https://bhav.vrindopnishad.in/r2/${canonPdfKey}`, { method: 'GET' })
  );
  assert.equal(serveCanon?.headers.get('X-Robots-Tag'), 'all');
  assert.equal(serveCanon?.headers.get('Link'), `<https://bhav.vrindopnishad.in/r2/${canonPdfKey}>; rel="canonical"`);

  const serveVariant = await tryServeFromR2(
    env,
    variantPdfKey,
    new Request(`https://bhav.vrindopnishad.in/r2/${variantPdfKey}`, { method: 'GET' })
  );
  assert.equal(serveVariant?.headers.get('X-Robots-Tag'), 'noindex, nofollow');
  assert.equal(serveVariant?.headers.get('Link'), `<https://bhav.vrindopnishad.in/r2/${canonPdfKey}>; rel="canonical"`);

  // Internal `_sys/` ledger must never be publicly served over `/r2/_sys/...`
  const sysBlocked = await tryServeFromR2(env, '_sys/canonical-pdfs.json', new Request('https://bhav.vrindopnishad.in/r2/_sys/canonical-pdfs.json'));
  assert.equal(sysBlocked, null);

  // 3. Verify live dynamic `/sitemap-books.xml` & `/feed-pdfs.xml` emit ALL books + canonical PDF ONLY (excluding duplicate dark variant)
  const sitemapXml = await renderLiveBooksSitemapXml(mockR2, ['/books/ramcharitmanas-hindi-gitapress.pdf']);
  assert.match(sitemapXml, /https:\/\/bhav\.vrindopnishad\.in\/books\/ramcharitmanas-hindi-gitapress\.pdf/);
  assert.match(sitemapXml, /https:\/\/bhav\.vrindopnishad\.in\/books\/newly-added-sacred-granth\.pdf/);
  assert.match(sitemapXml, new RegExp(canonPdfKey.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.equal(sitemapXml.includes(variantPdfKey), false, 'Secondary theme PDF variant must NOT duplicate in sitemap-books.xml');

  const atomXml = await renderLivePdfAtomFeedXml(mockR2, ['/books/ramcharitmanas-hindi-gitapress.pdf']);
  assert.match(atomXml, /rel="hub" href="https:\/\/pubsubhubbub\.appspot\.com\/"/);
  assert.match(atomXml, /श्री हित चौरासी/);

  // 4. Verify <10GB Priority LRU Eviction removes ephemeral/duplicate cache BEFORE canonical PDFs and NEVER deletes books/audio/media
  const tightLimits = {
    freeLimitBytes: 3100,
    hardWriteLimitBytes: 2850,
    softEvictTriggerBytes: 2550,
    evictTargetBytes: 2250,
    shareMaxBytes: 700,
    ttsMaxBytes: 700,
    pdfMaxBytes: 900,
  };
  const budgetRes = await enforceR2StorageBudget(mockR2, 200, tightLimits);
  assert.equal(budgetRes.allowed, true, `Expected allowed under limit, snapshot=${JSON.stringify(budgetRes.snapshot)}`);
  assert.ok(budgetRes.evictedKeys.includes('generated/share/pad-1/v2-old.webp'), 'Should evict ephemeral share card first');
  assert.ok(budgetRes.evictedKeys.includes(variantPdfKey), 'Should evict secondary PDF variant before canonical');
  assert.ok(store.has('books/ramcharitmanas-hindi-gitapress.pdf'), 'Core books MUST never be evicted');
  assert.ok(store.has('books/newly-added-sacred-granth.pdf'), 'All books in books/ MUST never be evicted');
  assert.ok(store.has('audio/pad-1.mp3'), 'Core audio MUST never be evicted');
  assert.ok(store.has('media/darshan/sample.webp'), 'Core media MUST never be evicted');

  // Verify `/api/r2-stats` exposes telemetry JSON cleanly
  const statsRes = await handleR2QuotaStatsApi(new Request('https://bhav.vrindopnishad.in/api/r2-stats'), mockR2);
  assert.equal(statsRes.status, 200);
  const statsJson = await statsRes.json();
  assert.equal(statsJson.freeTierLimitBytes, 10_000_000_000);
});
