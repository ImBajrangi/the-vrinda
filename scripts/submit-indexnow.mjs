/**
/**
 * Vrindopnisad 2.0 - IndexNow Instant Submission Script
 * Submits high-priority canonical URLs to IndexNow (Bing, Yandex, Seznam, Naver, Copilot, Perplexity)
 * for immediate indexing without crawl budget delays.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const INDEXNOW_KEY = 'e3d4891bca7f4a0889c2510b14798e94';
const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow';

async function submitIndexNowBatch(host, urlList) {
  if (!urlList.length) return;
  console.log(`📡 Submitting ${urlList.length} URLs to IndexNow for host: ${host}...`);

  const payload = {
    host,
    key: INDEXNOW_KEY,
    keyLocation: `https://${host}/${INDEXNOW_KEY}.txt`,
    urlList,
  };

  try {
    const res = await fetch(INDEXNOW_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
      },
      body: JSON.stringify(payload),
    });

    if (res.status === 200 || res.status === 202) {
      console.log(`  ✓ Successfully submitted ${urlList.length} URLs to IndexNow (Status: ${res.status} OK/Accepted)`);
    } else {
      console.warn(`  ⚠ IndexNow responded with HTTP ${res.status}: ${await res.text()}`);
    }
  } catch (err) {
    console.warn(`  ⚠ IndexNow submission failed (offline or network error): ${err.message}`);
  }
}

export async function runIndexNowSubmission() {
  console.log('⚡ Initializing IndexNow Protocol Batch...');

  // 1. Gather URLs from sitemap-main.xml, sitemap-granthas.xml, and sitemap-saints.xml for bhav
  const extractUrls = (filePath) => {
    if (!fs.existsSync(filePath)) return [];
    const xml = fs.readFileSync(filePath, 'utf-8');
    const urls = [];
    const regex = /<loc>(https:\/\/[^<]+)<\/loc>/g;
    let match;
    while ((match = regex.exec(xml)) !== null) {
      urls.push(match[1].replace(/&amp;/g, '&'));
    }
    return urls;
  };

  const safeUrls = (rel) => {
    const p = path.resolve(projectRoot, rel);
    return fs.existsSync(p) ? extractUrls(p) : [];
  };

  const fetchLiveUrls = async (url) => {
    try {
      const res = await fetch(url);
      if (!res.ok) return [];
      const xml = await res.text();
      const out = [];
      const regex = /<loc>(https:\/\/[^<]+)<\/loc>/g;
      let m;
      while ((m = regex.exec(xml)) !== null) {
        out.push(m[1].replace(/&amp;/g, '&'));
      }
      return out;
    } catch {
      return [];
    }
  };

  const liveBooksUrls = await fetchLiveUrls('https://bhav.vrindopnishad.in/sitemap-books.xml');
  const bhavUrls = [
    ...liveBooksUrls,
    ...safeUrls('public/sitemap-books.xml'),
    ...safeUrls('public/sitemap-main.xml'),
    ...safeUrls('public/sitemap-granthas.xml'),
    ...safeUrls('public/sitemap-saints.xml'),
    ...safeUrls('public/sitemap-ragas.xml'),
    ...safeUrls('public/sitemap-themes.xml'),
    ...safeUrls('public/sitemap-padas-1.xml'),
    ...safeUrls('public/sitemap-padas-2.xml'),
    ...safeUrls('public/sitemap-padas-3.xml'),
  ];

  // 2. Gather URLs for path domain (epics, chapters, sections, and all 35,955 dedicated shloka pages)
  const pathUrls = [
    ...safeUrls('public/sitemap-path-main.xml'),
    ...safeUrls('public/sitemap-path-granthas.xml'),
  ];
  for (let i = 1; i <= 10; i++) {
    pathUrls.push(...safeUrls(`public/sitemap-path-shlokas-${i}.xml`));
  }

  const MAX_BATCH = 10000;
  const submitInChunks = async (host, urls) => {
    const unique = Array.from(new Set(urls));
    for (let i = 0; i < unique.length; i += MAX_BATCH) {
      await submitIndexNowBatch(host, unique.slice(i, i + MAX_BATCH));
    }
  };

  await submitInChunks('bhav.vrindopnishad.in', bhavUrls);
  await submitInChunks('path.vrindopnishad.in', pathUrls);

  console.log('✨ IndexNow submission routine complete!');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  runIndexNowSubmission();
}

