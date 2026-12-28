#!/usr/bin/env node
/**
 * Vrindopnishad Authentic Devotional YouTube Thumbnail CLI Renderer (1280x720)
 *
 * Uses the shared living engine (`scripts/video-studio/studio-core.mjs`) so any
 * style or typography upgrade automatically stays 100% in sync between CLI batch
 * renders and the interactive Vrindopnishad Vaani Studio software.
 *
 * Usage:
 *   node scripts/video-studio/render-youtube-posters.mjs --preview
 *   node scripts/video-studio/render-youtube-posters.mjs
 *   node scripts/video-studio/render-youtube-posters.mjs --only slug1,slug2
 */

import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { chooseStyleAndSacredMeta, buildPosterHtml } from './studio-core.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '../..');
const PACK_PATH = path.join(ROOT, 'scratch/production-videos/youtube-seo-pack.json');
const POSTERS_DIR = path.join(ROOT, 'scratch/production-videos/posters');
fs.mkdirSync(POSTERS_DIR, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const u = decodeURIComponent((req.url || '/').split('?')[0]);
      let fp = path.join(ROOT, u);
      if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) fp = path.join(ROOT, 'public', u);
      if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream' });
      fs.createReadStream(fp).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

async function main() {
  const args = process.argv.slice(2);
  const preview = args.includes('--preview');
  const onlyIdx = args.indexOf('--only');
  const onlySet = onlyIdx >= 0 ? new Set(args[onlyIdx + 1].split(',').map((s) => s.trim())) : null;

  if (!fs.existsSync(PACK_PATH)) throw new Error('Run generate-youtube-metadata.mjs first!');
  const pack = JSON.parse(fs.readFileSync(PACK_PATH, 'utf8'));

  const PREVIEW_SLUGS = [
    'meera-piya-bin-soono-folk-clean',
    'shiv-tandav-meter-devanagari-studio',
    'talhati-sandhya-stuti-yaman',
    'maiya-mori-kamri',
  ];

  const targets = preview
    ? PREVIEW_SLUGS.map((s) => pack.videos.find((v) => v.slug === s)).filter(Boolean)
    : onlySet
      ? pack.videos.filter((v) => onlySet.has(v.slug))
      : pack.videos;

  const { server, port } = await startServer();
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });

  const outPaths = [];
  try {
    for (const v of targets) {
      const { style } = chooseStyleAndSacredMeta(v);
      const html = buildPosterHtml(v, port);
      await page.setContent(html, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      const outJpg = path.join(POSTERS_DIR, `${v.num}-${v.slug}.jpg`);
      await page.screenshot({ path: outJpg, type: 'jpeg', quality: 92 });
      const kb = Math.round(fs.statSync(outJpg).size / 1024);
      console.log(`POSTER_V4.2 [${style.padEnd(12)}] ${v.num}-${v.slug}.jpg (${kb} KB)`);
      outPaths.push(outJpg);
    }
  } finally {
    await browser.close();
    server.close();
  }

  if (preview && outPaths.length === 4) {
    const sheet = path.join(ROOT, 'scratch/production-videos/youtube-poster-samples-v4.jpg');
    execFileSync('ffmpeg', [
      '-v', 'error', '-y',
      '-i', outPaths[0], '-i', outPaths[1], '-i', outPaths[2], '-i', outPaths[3],
      '-filter_complex', '[0:v]scale=640:360[a];[1:v]scale=640:360[b];[2:v]scale=640:360[c];[3:v]scale=640:360[d];[a][b]hstack[top];[c][d]hstack[bot];[top][bot]vstack[out]',
      '-map', '[out]', '-q:v', '3', sheet,
    ]);
    console.log('PREVIEW_SHEET_V4 ->', sheet);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
