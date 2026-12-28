/**
 * Vrindopnisad 2.0 - Universal Full-Catalog Google Indexing Queue Engine
 *
 * Reads directly from the live canonical sitemaps (so zero 301/404/stale URLs
 * are ever wasted against Google's 200 URL/day project quota) and prioritizes
 * highest-authority unsubmitted URLs first.
 *
 * Usage:
 *   node scripts/batch-google-index-all.mjs [limit=200] [--include-path] [--host=bhav|path|all]
 *
 * State Tracking:
 * - Persists submitted URLs to `.google-indexing-state.json` (auto-gitignored)
 * - Skips already-submitted URLs to maximize fresh crawl coverage
 * - Gracefully pauses upon reaching Google's daily quota limit (HTTP 429)
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const STATE_FILE = path.resolve(projectRoot, '.google-indexing-state.json');
const KEY_FILE = path.resolve(projectRoot, 'google-service-account.json');
const PUBLIC_DIR = path.resolve(projectRoot, 'public');

function extractLocsFromFile(relPath) {
  const fullPath = path.resolve(projectRoot, relPath);
  if (!fs.existsSync(fullPath)) return [];
  const xml = fs.readFileSync(fullPath, 'utf-8');
  return Array.from(xml.matchAll(/<loc>(https:\/\/[^<]+)<\/loc>/g)).map((m) =>
    m[1].replace(/&amp;/g, '&').trim()
  );
}

async function fetchLiveSitemapLocs(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) return [];
    const xml = await res.text();
    return Array.from(xml.matchAll(/<loc>(https:\/\/[^<]+)<\/loc>/g)).map((m) =>
      m[1].replace(/&amp;/g, '&').trim()
    );
  } catch {
    return [];
  }
}

function listMatchingSitemaps(prefixRegex) {
  if (!fs.existsSync(PUBLIC_DIR)) return [];
  return fs
    .readdirSync(PUBLIC_DIR)
    .filter((f) => prefixRegex.test(f))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .map((f) => `public/${f}`);
}

/**
 * Helper to generate a Google OAuth2 JWT token from service account JSON
 */
function createSignedJwt(serviceAccount) {
  const iat = Math.floor(Date.now() / 1000);
  const exp = iat + 3600;

  const header = { alg: 'RS256', typ: 'JWT' };
  const claimSet = {
    iss: serviceAccount.client_email,
    scope: 'https://www.googleapis.com/auth/indexing',
    aud: 'https://oauth2.googleapis.com/token',
    exp,
    iat,
  };

  const base64UrlEncode = (str) =>
    Buffer.from(str)
      .toString('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');

  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedClaim = base64UrlEncode(JSON.stringify(claimSet));
  const signInput = `${encodedHeader}.${encodedClaim}`;

  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signInput);
  const signature = signer
    .sign(serviceAccount.private_key, 'base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  return `${signInput}.${signature}`;
}

async function getGoogleAccessToken(serviceAccount) {
  const jwt = createSignedJwt(serviceAccount);
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`Google OAuth2 Error (${res.status}): ${errorText}`);
  }

  const data = await res.json();
  return data.access_token;
}

async function publishUrl(accessToken, url, type = 'URL_UPDATED') {
  const endpoint = 'https://indexing.googleapis.com/v3/urlNotifications:publish';
  return fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ url, type }),
  });
}

/**
 * Compile priority-ordered canonical URL list strictly from sitemaps.
 * Default hostMode is 'bhav' so quota goes to bhav.vrindopnishad.in first.
 */
async function compilePriorityCatalog(hostMode = 'bhav') {
  const ordered = [];

  if (hostMode === 'bhav' || hostMode === 'all') {
    const liveBooks = await fetchLiveSitemapLocs('https://bhav.vrindopnishad.in/sitemap-books.xml');
    const localBooks = extractLocsFromFile('public/sitemap-books.xml');
    const mainUrls = extractLocsFromFile('public/sitemap-main.xml');
    const granthaUrls = extractLocsFromFile('public/sitemap-granthas.xml');
    const saintUrls = extractLocsFromFile('public/sitemap-saints.xml');
    const themeUrls = extractLocsFromFile('public/sitemap-themes.xml');
    const ragaUrls = extractLocsFromFile('public/sitemap-ragas.xml');
    const padaFiles = listMatchingSitemaps(/^sitemap-padas-\d+\.xml$/);
    const shlokaFiles = listMatchingSitemaps(/^sitemap-shlokas-\d+\.xml$/);

    const getDepth = (u) => new URL(u).pathname.split('/').filter(Boolean).length;
    const mainCore = [];
    const mainGlossary = [];
    const mainMusicFestival = [];
    const mainSections = [];
    for (const u of mainUrls) {
      const p = new URL(u).pathname;
      if (p.startsWith('/glossary/')) mainGlossary.push(u);
      else if (p.startsWith('/music') || p.startsWith('/festivals')) mainMusicFestival.push(u);
      else if (
        p.startsWith('/ritual/') ||
        p.startsWith('/place/') ||
        p.startsWith('/bio/') ||
        p.startsWith('/story/')
      ) {
        mainSections.push(u);
      } else {
        mainCore.push(u);
      }
    }

    const granthaRoots = granthaUrls.filter((u) => getDepth(u) <= 2);
    const granthaChapters = granthaUrls.filter((u) => getDepth(u) > 2);

    // Tier 1: Root, Core Pillars, Guides, Music & Festivals, Live Books/PDFs
    ordered.push(...mainCore);
    ordered.push(...mainMusicFestival);
    ordered.push(...liveBooks, ...localBooks);
    // Tier 2: All Grantha root collections & Canonical Saints
    ordered.push(...granthaRoots);
    ordered.push(...saintUrls);
    // Tier 3: Themes, Glossary terms, Ragas
    ordered.push(...themeUrls);
    ordered.push(...mainGlossary);
    ordered.push(...ragaUrls);
    // Tier 4: Sacred Sections (Rituals, Places, Biographies, Stories)
    ordered.push(...mainSections);
    // Tier 5: Grantha/Epic Chapters
    ordered.push(...granthaChapters);
    // Tier 6: All Rasik Padas (14k+)
    for (const f of padaFiles) ordered.push(...extractLocsFromFile(f));
    // Tier 7: All Shlokas (39k+)
    for (const f of shlokaFiles) ordered.push(...extractLocsFromFile(f));
  }

  if (hostMode === 'path' || hostMode === 'all') {
    const pathMain = extractLocsFromFile('public/sitemap-path-main.xml');
    const pathGranthas = extractLocsFromFile('public/sitemap-path-granthas.xml');
    const pathShlokaFiles = listMatchingSitemaps(/^sitemap-path-shlokas-\d+\.xml$/);
    ordered.push(...pathMain);
    ordered.push(...pathGranthas);
    for (const f of pathShlokaFiles) ordered.push(...extractLocsFromFile(f));
  }

  // Deduplicate while preserving strict priority order
  return Array.from(new Set(ordered));
}

function loadState() {
  if (fs.existsSync(STATE_FILE)) {
    try {
      const data = JSON.parse(fs.readFileSync(STATE_FILE, 'utf-8'));
      return {
        submittedUrls: new Set(data.submittedUrls || []),
        history: data.history || [],
      };
    } catch (e) {}
  }
  return { submittedUrls: new Set(), history: [] };
}

function saveState(state) {
  const payload = {
    totalSubmitted: state.submittedUrls.size,
    lastUpdated: new Date().toISOString(),
    submittedUrls: Array.from(state.submittedUrls),
    history: state.history.slice(-30),
  };
  fs.writeFileSync(STATE_FILE, JSON.stringify(payload, null, 2), 'utf-8');
}

async function runQueue(batchLimit = 200, hostMode = 'bhav') {
  console.log('🚀 Vrindopnisad 2.0 - Full-Catalog Google Indexing Queue Engine');
  console.log('================================================================');

  if (!fs.existsSync(KEY_FILE)) {
    console.error('❌ Error: google-service-account.json not found in root.');
    process.exit(1);
  }

  const serviceAccount = JSON.parse(fs.readFileSync(KEY_FILE, 'utf-8'));
  console.log(`🔑 Authenticating Service Account (project key loaded, host=${hostMode})`);
  const accessToken = await getGoogleAccessToken(serviceAccount);
  console.log('  ✓ OAuth2 Token received.');

  const allUrls = await compilePriorityCatalog(hostMode);
  console.log(`\n📚 Total Priority Catalog (${hostMode}): ${allUrls.length.toLocaleString()} unique sitemap URLs.`);

  const state = loadState();
  console.log(`📊 State: ${state.submittedUrls.size.toLocaleString()} URLs previously submitted to Google.`);

  const pendingUrls = allUrls.filter((u) => !state.submittedUrls.has(u));
  console.log(`⏳ Remaining Pending URLs: ${pendingUrls.length.toLocaleString()}`);

  if (pendingUrls.length === 0) {
    console.log('✨ All sitemap URLs in scope have already been submitted to Google Indexing API!');
    return;
  }

  const batch = pendingUrls.slice(0, batchLimit);
  console.log(`\n📡 Dispatching priority batch of ${batch.length} URLs to Googlebot...`);

  let successCount = 0;
  let quotaHit = false;
  let firstError = null;

  for (let i = 0; i < batch.length; i++) {
    const url = batch[i];
    try {
      const res = await publishUrl(accessToken, url);
      if (res.ok) {
        state.submittedUrls.add(url);
        successCount++;
        if (i < 10 || (i + 1) % 25 === 0 || i === batch.length - 1) {
          console.log(`  [${i + 1}/${batch.length}] ✓ 200 OK: ${url}`);
        }
      } else if (res.status === 429) {
        console.warn(`\n🛑 Google Project Daily Quota Limit Reached (HTTP 429) at item ${i + 1}/${batch.length}.`);
        console.warn('   Google limits free projects to 200 URLs/day.');
        quotaHit = true;
        break;
      } else {
        const err = (await res.text()).slice(0, 140);
        if (!firstError) firstError = `${res.status}: ${err}`;
        console.warn(`  [${i + 1}/${batch.length}] ⚠ [${res.status}] ${url}: ${err}`);
      }
    } catch (err) {
      if (!firstError) firstError = err.message;
      console.warn(`  ⚠ Error dispatching ${url}:`, err.message);
    }

    // Gentle pacing to avoid burst rate-limiting
    await new Promise((r) => setTimeout(r, 120));
  }

  state.history.push({
    timestamp: new Date().toISOString(),
    hostMode,
    batchSize: batch.length,
    successCount,
    quotaHit,
  });

  saveState(state);

  const coveredInScope = allUrls.filter((u) => state.submittedUrls.has(u)).length;
  console.log('\n================================================================');
  console.log(`✨ Batch Finished: ${successCount} new URLs successfully queued for Googlebot.`);
  if (firstError) console.log(`ℹ First non-200 response: ${firstError}`);
  console.log(`📈 Scope Coverage (${hostMode}): ${coveredInScope.toLocaleString()} / ${allUrls.length.toLocaleString()} URLs (${((coveredInScope / allUrls.length) * 100).toFixed(2)}%)`);
  console.log(`📊 Total State Saved: ${state.submittedUrls.size.toLocaleString()} URLs.`);

  if (quotaHit) {
    console.log('\n💡 Quota Notice: Today\'s Google quota has been maximized. Re-run tomorrow for the next priority batch.');
  }
}

const rawArgs = process.argv.slice(2);
const argLimit = rawArgs.find((a) => /^\d+$/.test(a)) ? parseInt(rawArgs.find((a) => /^\d+$/.test(a)), 10) : 200;
const hostArg = rawArgs.find((a) => a.startsWith('--host='))?.split('=')[1];
const hostMode = rawArgs.includes('--include-path') ? 'all' : hostArg || 'bhav';

runQueue(argLimit, hostMode);
