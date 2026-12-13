/**
 * Vrindopnisad 2.0 — Lazy Concurrent Backchain Link Builder
 * Computes 12 intra-grantha, same-saint, same-raga & same-theme crawl links
 * using tiny ~15 KB paginated shards instead of an isolate-wide 14k-entry index.
 */

import type { EdgeEnv } from './apiHandlers';
import {
  loadGranthaCrawlMeta,
  loadGranthaCrawlPage,
  loadRagaDetail,
  loadSaintAuthorPage,
  loadSaintsDir,
  loadThemeItem,
  lookupPadaTupleDirect,
  type ThemeTag,
} from './edgeDataLoaders';

export interface BackchainItem {
  slug: string;
  title: string;
  reason: string;
}

function hashSlug32(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export async function buildPadBackchainLinksAsync(opts: {
  currentSlug: string;
  granthaId: string;
  granthaLabel: string;
  padAuthor: string;
  ragName: string;
  ragaSlug: string;
  padThemes: ThemeTag[];
  requestUrl: string;
  env: EdgeEnv;
}): Promise<BackchainItem[]> {
  const { currentSlug, granthaId, granthaLabel, padAuthor, ragName, ragaSlug, padThemes, requestUrl, env } = opts;
  const h = hashSlug32(currentSlug);

  const [granthaMeta, saintsDir, ragaDetail, themeItem] = await Promise.all([
    granthaId ? loadGranthaCrawlMeta(granthaId, requestUrl, env) : Promise.resolve({ total: 0, pages: 1 }),
    padAuthor ? loadSaintsDir(requestUrl, env) : Promise.resolve([]),
    ragaSlug ? loadRagaDetail(ragaSlug, requestUrl, env) : Promise.resolve(null),
    padThemes[0]?.slug ? loadThemeItem(padThemes[0].slug, requestUrl, env) : Promise.resolve(null),
  ]);

  const targetGranthaPage = granthaMeta.pages > 1 ? (h % granthaMeta.pages) + 1 : 1;
  const saintEntry = padAuthor ? saintsDir.find(([a]) => a === padAuthor) : undefined;

  const [gPage, sPage] = await Promise.all([
    granthaId && granthaMeta.total > 1 ? loadGranthaCrawlPage(granthaId, targetGranthaPage, requestUrl, env) : Promise.resolve([]),
    saintEntry && saintEntry[3] > 1 ? loadSaintAuthorPage(saintEntry[2], 1, requestUrl, env) : Promise.resolve([]),
  ]);

  const seen = new Set<string>([currentSlug]);
  const results: BackchainItem[] = [];
  const pushDirect = (slug: string, title: string, reason: string) => {
    if (!slug || seen.has(slug)) return;
    seen.add(slug);
    results.push({ slug, title, reason });
  };

  if (gPage.length > 1) {
    const pos = gPage.findIndex(([s]) => s === currentSlug);
    const anchor = pos >= 0 ? pos : h % gPage.length;
    const strides = [-2, -1, 1, 2, 7, 29, 97];
    for (const st of strides) {
      if (results.length >= 6) break;
      const idx = ((anchor + st) % gPage.length + gPage.length) % gPage.length;
      const [s, t] = gPage[idx];
      pushDirect(s, t, `${granthaLabel} • क्रमबद्ध शृंखला`);
    }
  }

  if (sPage.length > 1) {
    for (let i = 0; i < Math.min(sPage.length, 4) && results.length < 9; i++) {
      const idx = (h + i * 7 + 1) % sPage.length;
      const [s, t] = sPage[idx];
      pushDirect(s, t, `${padAuthor} • वाणी शृंखला`);
    }
  }

  const pendingLookups: Array<{ slug: string; reason: string }> = [];
  const ragaPadas = ragaDetail?.padas;
  if (ragaPadas && ragaPadas.length > 1) {
    for (let i = 0; i < Math.min(ragaPadas.length, 4) && results.length + pendingLookups.length < 11; i++) {
      const rSlug = ragaPadas[(h + i * 5 + 3) % ragaPadas.length];
      if (rSlug && !seen.has(rSlug)) {
        seen.add(rSlug);
        pendingLookups.push({ slug: rSlug, reason: `राग ${ragName} • रागानुबंध` });
      }
    }
  }

  const tPadas = themeItem?.padas;
  if (tPadas && tPadas.length > 1 && results.length + pendingLookups.length < 12) {
    const tSlug = tPadas[(h + 11) % tPadas.length];
    if (tSlug && !seen.has(tSlug)) {
      seen.add(tSlug);
      pendingLookups.push({ slug: tSlug, reason: `${padThemes[0].nameDevanagari} • विषय शृंखला` });
    }
  }

  if (pendingLookups.length > 0) {
    const tuples = await Promise.all(
      pendingLookups.map((item) => lookupPadaTupleDirect(item.slug, requestUrl, env))
    );
    pendingLookups.forEach((item, idx) => {
      const tup = tuples[idx];
      if (tup?.[0]) {
        results.push({ slug: item.slug, title: tup[0], reason: item.reason });
      }
    });
  }

  return results;
}
