/**
 * Vrindopnisad 2.0 - Catalog Reconciler
 * Synchronizes public/data/catalog.json with authentic granthas/*.json
 * Ensures 100% exact set match between search catalog, sitemaps, and padaSnippets.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const catalogPath = path.resolve(projectRoot, 'public/data/catalog.json');
if (!fs.existsSync(catalogPath)) {
  console.error('public/data/catalog.json not found');
  process.exit(1);
}

const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf-8'));
const cols = [...(catalog.cols || [])];
const authors = [...(catalog.authors || [])];

const authorMap = new Map();
authors.forEach((a, idx) => authorMap.set(a, idx));
const colMap = new Map();
cols.forEach((c, idx) => colMap.set(c, idx));

const EPIC_IDS = new Set([
  'valmiki-ramayana',
  'shrimad-bhagavatam',
  'ramcharitmanas',
  'bhagavad-gita',
  'durga-saptashati',
]);

// 1. Rebuild all 5 Epic collections directly from purified public/data/granthas/{epic}.json
const canonicalAuthorBySlug = new Map();
const canonicalPath = path.resolve(projectRoot, 'src/data/canonicalPadas.json');
if (fs.existsSync(canonicalPath)) {
  try {
    const cp = JSON.parse(fs.readFileSync(canonicalPath, 'utf-8'));
    for (const p of cp) {
      if (p.author && (p.slug || p.id)) {
        canonicalAuthorBySlug.set(p.slug || p.id, p.author.trim());
      }
    }
  } catch {}
}

// Load legacy slug redirects to resolve any legacy Devanagari slugs into clean Roman canonical URLs
let legacyRedirects = {};
const legacyPath = path.resolve(projectRoot, 'src/data/legacySlugRedirects.json');
if (fs.existsSync(legacyPath)) {
  try {
    legacyRedirects = JSON.parse(fs.readFileSync(legacyPath, 'utf-8'));
  } catch {}
}

const epicItems = [];
const seenSlugs = new Set();
const granthasDir = path.resolve(projectRoot, 'public/data/granthas');

for (const epicId of EPIC_IDS) {
  const fPath = path.join(granthasDir, `${epicId}.json`);
  if (!fs.existsSync(fPath)) continue;
  let colIdx = colMap.get(epicId);
  if (colIdx === undefined) {
    colIdx = cols.length;
    cols.push(epicId);
    colMap.set(epicId, colIdx);
  }
  const items = JSON.parse(fs.readFileSync(fPath, 'utf-8'));
  for (const item of items) {
    let rawSlug = (item.slug || item.id || '').trim();
    if (legacyRedirects[rawSlug]) {
      rawSlug = legacyRedirects[rawSlug];
    }
    const slug = rawSlug.replace(/[^a-zA-Z0-9\-_]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
    if (!slug || seenSlugs.has(slug)) continue;
    seenSlugs.add(slug);
    const author = (canonicalAuthorBySlug.get(slug) || item.author || 'महर्षि वेदव्यास').trim();
    let authIdx = authorMap.get(author);
    if (authIdx === undefined) {
      authIdx = authors.length;
      authors.push(author);
      authorMap.set(author, authIdx);
    }
    const row = [slug, item.titleDevanagari || item.title || slug, colIdx, authIdx];
    if (item.rag) row.push(item.rag);
    epicItems.push(row);
  }
}

// 2. Load all 24 authentic Ras granthas directly from public/data/granthas
const rasFiles = fs.readdirSync(granthasDir).filter(
  (f) => f.endsWith('.json') && !EPIC_IDS.has(f.replace('.json', ''))
);

const newRasItems = [];

for (const f of rasFiles) {
  const colId = f.replace('.json', '');
  let colIdx = colMap.get(colId);
  if (colIdx === undefined) {
    colIdx = cols.length;
    cols.push(colId);
    colMap.set(colId, colIdx);
  }
  const items = JSON.parse(fs.readFileSync(path.join(granthasDir, f), 'utf-8'));
  for (const item of items) {
    let rawSlug = (item.slug || item.id || '').trim();
    if (legacyRedirects[rawSlug]) {
      rawSlug = legacyRedirects[rawSlug];
    }
    const slug = rawSlug.replace(/[^a-zA-Z0-9\-_]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
    if (!slug || seenSlugs.has(slug)) continue;
    seenSlugs.add(slug);
    const author = (item.author || 'रसिक संत').trim();
    let authIdx = authorMap.get(author);
    if (authIdx === undefined) {
      authIdx = authors.length;
      authors.push(author);
      authorMap.set(author, authIdx);
    }
    const row = [slug, item.titleDevanagari || item.title || slug, colIdx, authIdx];
    if (item.rag) row.push(item.rag);
    newRasItems.push(row);
  }
}

// 3. Assemble reconciled catalog
const allItems = [...newRasItems, ...epicItems];
catalog.cols = cols;
catalog.authors = authors;
catalog.items = allItems;

fs.writeFileSync(catalogPath, JSON.stringify(catalog), 'utf-8');

// Also update dist/data/catalog.json if dist exists
const distCatalogPath = path.resolve(projectRoot, 'dist/data/catalog.json');
if (fs.existsSync(path.dirname(distCatalogPath))) {
  fs.writeFileSync(distCatalogPath, JSON.stringify(catalog), 'utf-8');
}

console.log(`🌸 Reconciled catalog.json: ${newRasItems.length} Ras padas + ${epicItems.length} Epics = ${allItems.length} total`);
