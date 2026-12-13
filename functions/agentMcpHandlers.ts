/**
 * Vrindopnisad 2.0 — Edge Agent Discovery, OpenAPI, MCP (Model Context Protocol) & Markdown Negotiation
 *
 * Exposes read-only, machine-readable endpoints on both bhav.vrindopnishad.in and path.vrindopnishad.in:
 * - POST/GET /mcp                               -> MCP 2025-03-26 JSON-RPC 2.0 server (tools + resources)
 * - GET /.well-known/mcp.json                   -> MCP Server discovery metadata
 * - GET /.well-known/mcp/server-card.json       -> MCP Server Card
 * - GET /.well-known/agent-card.json            -> A2A Agent Card
 * - GET /.well-known/agent.json                 -> Agent Card alias
 * - GET /.well-known/ai-plugin.json             -> OpenAI/Plugin manifest
 * - GET /.well-known/api-catalog                -> RFC 9727 linkset+json catalog
 * - GET /openapi.json, /api/openapi.json        -> OpenAPI 3.1.0 schema
 * - Accept: text/markdown                       -> Clean Markdown negotiation for AI web fetchers
 */

import { type EdgeEnv, executeHybridSearch } from './apiHandlers';

export type PadaSnippetTuple = [string, string, string, string, string?, string?, string?, string?];

export interface AgentEdgeContextData {
  pathname: string;
  origin: string;
  isPathDomain: boolean;
  requestUrl: string;
  env: EdgeEnv;
  epicsMeta: Record<string, { name: string; author: string; desc: string }>;
  granthasList: Array<{ id: string; slug?: string; name: string; author: string; description: string; category?: string; totalVerses?: number }>;
  saintsList: Array<{ id: string; slug: string; name: string; nameEng?: string; tradition?: string; biography?: string }>;
  padaSnippets?: Record<string, PadaSnippetTuple>;
  padaAliases?: Record<string, string>;
  chapterSnippets?: Record<string, {
    granthaId: string;
    granthaName: string;
    author: string;
    chapterId: string;
    chapterName: string;
    section?: string;
    verseCount: number;
    openingVerse: string;
  }>;
  recoverMissingPadSlug?: (raw: string) => string | null;
  resolvePadBySlug?: (rawSlug: string) => Promise<{ slug: string; tuple: PadaSnippetTuple } | null>;
  resolveChapterByKey?: (granthaId: string, chapterId: string) => Promise<{
    granthaId: string;
    granthaName: string;
    author: string;
    chapterId: string;
    chapterName: string;
    section?: string;
    verseCount: number;
    openingVerse: string;
  } | null>;
}

const MCP_PROTOCOL_VERSION = '2025-03-26';

const AGENT_CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, MCP-Session-Id, MCP-Protocol-Version, Authorization',
  'Access-Control-Expose-Headers': 'MCP-Session-Id, MCP-Protocol-Version',
  'X-Robots-Tag': 'noindex, follow',
};

const DOMAIN_PORTAL_SUMMARY = {
  bhav: {
    domain: 'https://bhav.vrindopnishad.in',
    role: 'Braj Ras Literature, Rasik Vani, Saints & Sanskrit Stotras',
    collections: 24,
    verses: 14077,
    saints: 128,
  },
  path: {
    domain: 'https://path.vrindopnishad.in',
    role: 'Sanatan Mahagranth Parayana (Valmiki Ramayana, Shrimad Bhagavatam, Ramcharitmanas, Bhagavad Gita, Durga Saptashati)',
    epics: 5,
    chapters: 1021,
    verses: 39238,
  },
  companionYatraPortal: {
    domain: 'https://to.vrindopnishad.in',
    role: 'Separate Mathura Vrindavan Tour & Brij 84 Kos Yatra portal (distinct from path.vrindopnishad.in Epics portal)',
  },
};

const MCP_TOOLS = [
  {
    name: 'search_scriptures',
    description:
      'Search 53,315 authenticated Braj Ras padas (bhav.vrindopnishad.in) and Sanatan Mahagranth shlokas (path.vrindopnishad.in), plus saints and collections. Supports Hindi Devanagari, Roman/IAST, and English.',
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search phrase in Devanagari, IAST, or English (min 2 chars).' },
        scope: {
          type: 'string',
          enum: ['all', 'p', 'e', 'g', 's'],
          description: 'Filter: all, p (Braj Ras padas), e (Epic shlokas), g (collections), s (saints).',
          default: 'all',
        },
        limit: { type: 'integer', minimum: 1, maximum: 25, default: 10 },
      },
      required: ['query'],
    },
  },
  {
    name: 'get_scripture_entry',
    description:
      'Retrieve full metadata and Devanagari text excerpt for a specific Braj Ras pad (by slug) or Sanatan Epic chapter (by grantha + chapter ID).',
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    inputSchema: {
      type: 'object',
      properties: {
        slug: { type: 'string', description: 'Canonical pad slug, e.g. hit-chaurasi-01 or joi-joi-pyaro-kare.' },
        grantha: {
          type: 'string',
          description: 'Epic or grantha ID, e.g. valmiki-ramayana, shrimad-bhagavatam, ramcharitmanas, bhagavad-gita, durga-saptashati.',
        },
        chapter: { type: 'string', description: 'Chapter slug/id when reading an epic chapter, e.g. adhyay-1 or sundar-kand-1.' },
      },
    },
  },
  {
    name: 'list_collections',
    description:
      'List all 29 canonical scripture collections cleanly grouped into bhav.vrindopnishad.in (Braj Ras) and path.vrindopnishad.in (Sanatan Epics).',
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    inputSchema: {
      type: 'object',
      properties: {
        portal: { type: 'string', enum: ['all', 'bhav', 'path'], default: 'all' },
      },
    },
  },
  {
    name: 'list_saints',
    description: 'Search or list canonical Braj Rasik saints, acharyas, and authors with tradition and canonical URLs.',
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Optional filter by saint name or sampradaya.' },
        limit: { type: 'integer', minimum: 1, maximum: 50, default: 20 },
      },
    },
  },
];

const MCP_RESOURCES = [
  {
    uri: 'vrindopnishad://overview',
    name: 'Vrindopnisad Canonical Architecture Overview',
    mimeType: 'application/json',
    description: 'Authoritative separation of bhav.vrindopnishad.in, path.vrindopnishad.in, and to.vrindopnishad.in with corpus statistics.',
  },
  {
    uri: 'vrindopnishad://collections',
    name: 'All 29 Scripture Collections & 5 Monumental Epics',
    mimeType: 'application/json',
    description: 'Structured catalog of 24 Braj Ras collections and 5 Sanatan Mahagranths.',
  },
];

function jsonResponse(data: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      ...AGENT_CORS_HEADERS,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': status === 200 ? 'public, max-age=3600, s-maxage=86400' : 'no-store',
      ...extraHeaders,
    },
  });
}

function resolveCanonicalUrlForRoute(route: string): string {
  if (!route) return 'https://bhav.vrindopnishad.in/';
  if (route.startsWith('http://') || route.startsWith('https://')) return route;
  const clean = route.startsWith('/') ? route : `/${route}`;
  const isPathRoute =
    /^\/grantha\/(?:valmiki-ramayana|shrimad-bhagavatam|ramcharitmanas|bhagavad-gita|durga-saptashati)(?:\/|$)/i.test(clean) ||
    clean === '/granthas';
  return `${isPathRoute ? 'https://path.vrindopnishad.in' : 'https://bhav.vrindopnishad.in'}${clean}`;
}

function searchInMemoryFallback(query: string, scope: string, limit: number, ctx: AgentEdgeContextData) {
  const qLower = query.toLowerCase().trim();
  const hits: Array<{ type: string; id: string; title: string; subtitle: string; url: string; excerpt: string }> = [];

  if (scope === 'all' || scope === 'g') {
    for (const g of ctx.granthasList) {
      if (`${g.id} ${g.name} ${g.author} ${g.description}`.toLowerCase().includes(qLower)) {
        const isEpic = Boolean(ctx.epicsMeta[g.id]);
        const domain = isEpic ? 'https://path.vrindopnishad.in' : 'https://bhav.vrindopnishad.in';
        hits.push({
          type: 'grantha',
          id: g.id,
          title: g.name,
          subtitle: g.author,
          url: `${domain}/grantha/${g.id}`,
          excerpt: (g.description || '').slice(0, 200),
        });
        if (hits.length >= limit) return hits;
      }
    }
  }

  if (scope === 'all' || scope === 's') {
    for (const s of ctx.saintsList) {
      if (`${s.slug} ${s.name} ${s.nameEng || ''} ${s.tradition || ''}`.toLowerCase().includes(qLower)) {
        hits.push({
          type: 'saint',
          id: s.slug || s.id,
          title: s.name,
          subtitle: s.tradition || 'रसिक परंपरा',
          url: `https://bhav.vrindopnishad.in/sant/${encodeURIComponent(s.slug || s.id)}`,
          excerpt: (s.biography || '').slice(0, 200),
        });
        if (hits.length >= limit) return hits;
      }
    }
  }

  if ((scope === 'all' || scope === 'p') && ctx.padaSnippets) {
    for (const [slug, tup] of Object.entries(ctx.padaSnippets)) {
      if (`${slug} ${tup[0]} ${tup[1]} ${tup[3]}`.toLowerCase().includes(qLower)) {
        hits.push({
          type: 'pada',
          id: slug,
          title: tup[0],
          subtitle: tup[1] || 'रसिक संत',
          url: `https://bhav.vrindopnishad.in/pad/${encodeURIComponent(slug)}`,
          excerpt: (tup[3] || '').slice(0, 200),
        });
        if (hits.length >= limit) return hits;
      }
    }
  }

  if ((scope === 'all' || scope === 'e') && ctx.chapterSnippets) {
    for (const ch of Object.values(ctx.chapterSnippets)) {
      if (`${ch.granthaId} ${ch.granthaName} ${ch.chapterName} ${ch.openingVerse}`.toLowerCase().includes(qLower)) {
        hits.push({
          type: 'epic_chapter',
          id: `${ch.granthaId}/${ch.chapterId}`,
          title: `${ch.granthaName} • ${ch.chapterName}`,
          subtitle: ch.author,
          url: `https://path.vrindopnishad.in/grantha/${ch.granthaId}/${encodeURIComponent(ch.chapterId)}`,
          excerpt: (ch.openingVerse || '').slice(0, 200),
        });
        if (hits.length >= limit) return hits;
      }
    }
  }

  return hits;
}

async function runToolCall(name: string, args: Record<string, any>, ctx: AgentEdgeContextData) {
  if (name === 'search_scriptures') {
    const query = String(args?.query || '').trim();
    const scope = String(args?.scope || 'all').toLowerCase();
    const limit = Math.min(Math.max(Number(args?.limit) || 10, 1), 25);
    if (query.length < 2) {
      return { isError: true, content: [{ type: 'text', text: 'Query must be at least 2 characters.' }] };
    }
    const hybrid = await executeHybridSearch(query, scope, limit, ctx.requestUrl, ctx.env);
    let normalized: Array<{
      type: string;
      id: string;
      title: string;
      subtitle: string;
      collection: string;
      url: string;
      excerpt: string;
      matchedBy: string;
    }> = hybrid.results.map((r) => ({
      type: r.type,
      id: r.id,
      title: r.title,
      subtitle: r.sub,
      collection: r.collection,
      url: resolveCanonicalUrlForRoute(r.route),
      excerpt: r.excerpt,
      matchedBy: r.matchedBy,
    }));
    if (normalized.length === 0) {
      normalized = searchInMemoryFallback(query, scope, limit, ctx).map((h) => ({
        type: h.type,
        id: h.id,
        title: h.title,
        subtitle: h.subtitle,
        collection: '',
        url: h.url,
        excerpt: h.excerpt,
        matchedBy: 'in-memory',
      }));
    }
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({ query, total: normalized.length, mode: hybrid.mode, results: normalized }, null, 2),
        },
      ],
    };
  }

  if (name === 'get_scripture_entry') {
    const rawSlug = String(args?.slug || '').trim();
    if (rawSlug) {
      let resolved = rawSlug;
      let snip: PadaSnippetTuple | undefined;
      if (ctx.resolvePadBySlug) {
        const hit = await ctx.resolvePadBySlug(rawSlug);
        if (hit) {
          resolved = hit.slug;
          snip = hit.tuple;
        }
      } else if (ctx.padaSnippets) {
        const clean = rawSlug.replace(/\.+$/, '');
        resolved = ctx.padaAliases?.[clean] || ctx.padaAliases?.[clean.toLowerCase()] || ctx.recoverMissingPadSlug?.(clean) || clean;
        snip = ctx.padaSnippets[resolved] || ctx.padaSnippets[clean];
      }
      if (!snip) {
        return { isError: true, content: [{ type: 'text', text: `Pad slug '${rawSlug}' not found.` }] };
      }
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                slug: resolved,
                canonicalUrl: `https://bhav.vrindopnishad.in/pad/${encodeURIComponent(resolved)}`,
                title: snip[0],
                author: snip[1] || 'रसिक संत',
                collectionId: snip[2],
                raga: snip[6] || null,
                linesDevanagari: (snip[3] || '').split(/\n+/).map((l) => l.trim()).filter(Boolean),
                previousSlug: snip[4] || null,
                nextSlug: snip[5] || null,
              },
              null,
              2
            ),
          },
        ],
      };
    }

    const grantha = String(args?.grantha || '').trim().toLowerCase();
    const chapter = String(args?.chapter || '').trim();
    if (grantha && chapter) {
      const ch = ctx.resolveChapterByKey
        ? await ctx.resolveChapterByKey(grantha, chapter)
        : Object.values(ctx.chapterSnippets || {}).find(
            (c) => c.granthaId === grantha && (c.chapterId === chapter || c.chapterId.endsWith(`-${chapter}`))
          );
      if (ch) {
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  ...ch,
                  canonicalUrl: `https://path.vrindopnishad.in/grantha/${ch.granthaId}/${encodeURIComponent(ch.chapterId)}`,
                },
                null,
                2
              ),
            },
          ],
        };
      }
    }
    if (grantha) {
      const epic = ctx.epicsMeta[grantha];
      const gr = ctx.granthasList.find((g) => g.id === grantha || g.slug === grantha);
      if (epic || gr) {
        const domain = epic ? 'https://path.vrindopnishad.in' : 'https://bhav.vrindopnishad.in';
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  id: grantha,
                  name: epic?.name || gr?.name,
                  author: epic?.author || gr?.author,
                  description: epic?.desc || gr?.description,
                  canonicalUrl: `${domain}/grantha/${grantha}`,
                },
                null,
                2
              ),
            },
          ],
        };
      }
    }
    return { isError: true, content: [{ type: 'text', text: 'Provide slug, or grantha (+ optional chapter).' }] };
  }

  if (name === 'list_collections') {
    const portal = String(args?.portal || 'all').toLowerCase();
    const epics = Object.entries(ctx.epicsMeta).map(([id, m]) => ({
      id,
      portal: 'path.vrindopnishad.in',
      name: m.name,
      author: m.author,
      description: m.desc,
      url: `https://path.vrindopnishad.in/grantha/${id}`,
    }));
    const bhav = ctx.granthasList
      .filter((g) => !ctx.epicsMeta[g.id])
      .map((g) => ({
        id: g.id,
        portal: 'bhav.vrindopnishad.in',
        name: g.name,
        author: g.author,
        description: g.description,
        url: `https://bhav.vrindopnishad.in/grantha/${g.id}`,
      }));

    const payload =
      portal === 'path'
        ? { portalSummary: DOMAIN_PORTAL_SUMMARY, collections: epics }
        : portal === 'bhav'
        ? { portalSummary: DOMAIN_PORTAL_SUMMARY, collections: bhav }
        : { portalSummary: DOMAIN_PORTAL_SUMMARY, pathEpics: epics, bhavCollections: bhav };

    return { content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }] };
  }

  if (name === 'list_saints') {
    const q = String(args?.query || '').trim().toLowerCase();
    const limit = Math.min(Math.max(Number(args?.limit) || 20, 1), 50);
    const filtered = ctx.saintsList
      .filter((s) => !q || `${s.name} ${s.nameEng || ''} ${s.tradition || ''}`.toLowerCase().includes(q))
      .slice(0, limit)
      .map((s) => ({
        slug: s.slug || s.id,
        name: s.name,
        nameEng: s.nameEng || '',
        tradition: s.tradition || '',
        url: `https://bhav.vrindopnishad.in/sant/${encodeURIComponent(s.slug || s.id)}`,
      }));
    return { content: [{ type: 'text', text: JSON.stringify({ total: filtered.length, saints: filtered }, null, 2) }] };
  }

  return { isError: true, content: [{ type: 'text', text: `Unknown tool: ${name}` }] };
}

function buildOpenApiSpec(origin: string) {
  return {
    openapi: '3.1.0',
    info: {
      title: 'Vrindopnisad Sacred Scripture & Search API',
      version: '2.0.0',
      description:
        'Public read-only API and MCP access to Vrindopnisad: 14,077 Braj Ras Padas across 24 collections (bhav.vrindopnishad.in) and 39,238 Sanskrit/Awadhi Epic Shlokas across 5 Monumental Epics (path.vrindopnishad.in). Note: to.vrindopnishad.in is a separate travel/parikrama portal.',
    },
    servers: [
      { url: origin, description: 'Current sanctuary portal' },
      { url: 'https://bhav.vrindopnishad.in', description: 'Braj Ras Literature & Saints Sanctuary' },
      { url: 'https://path.vrindopnishad.in', description: 'Sanatan Mahagranth Parayana (Epics) Portal' },
    ],
    paths: {
      '/api/search': {
        get: {
          operationId: 'searchScriptures',
          summary: 'Hybrid semantic and full-text scripture search',
          parameters: [
            { name: 'q', in: 'query', required: true, schema: { type: 'string', minLength: 2 } },
            { name: 'type', in: 'query', required: false, schema: { type: 'string', enum: ['all', 'p', 'e', 'g', 's'], default: 'all' } },
            { name: 'limit', in: 'query', required: false, schema: { type: 'integer', minimum: 1, maximum: 60, default: 28 } },
          ],
          responses: { '200': { description: 'Ranked matching padas, epic shlokas, collections, and saints' } },
        },
      },
      '/api/pad': {
        get: {
          operationId: 'getPadBySlug',
          summary: 'Fetch canonical Devanagari verse lines and prev/next navigation for a Braj Ras Pad',
          parameters: [{ name: 'slug', in: 'query', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Canonical pad JSON' }, '404': { description: 'Pad slug not found' } },
        },
      },
      '/mcp': {
        post: {
          operationId: 'mcpJsonRpc',
          summary: 'Model Context Protocol (MCP 2025-03-26) JSON-RPC 2.0 endpoint',
          responses: { '200': { description: 'JSON-RPC 2.0 response' } },
        },
      },
    },
  };
}

/**
 * Handle `/mcp`, `/.well-known/*`, `/openapi.json`, and `/api/openapi.json` cleanly on Edge.
 * Returns `null` if the request is not an agent/MCP route.
 */
export async function handleAgentMcpRequest(request: Request, ctx: AgentEdgeContextData): Promise<Response | null> {
  const { pathname, origin, isPathDomain } = ctx;

  if (pathname === '/mcp') {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: AGENT_CORS_HEADERS });
    }
    if (request.method === 'DELETE') {
      return jsonResponse({ ok: true, closed: true }, 200);
    }
    if (request.method === 'GET' || request.method === 'HEAD') {
      const payload = {
        name: 'vrindopnisad-sacred-corpus',
        version: '2.0.0',
        protocolVersion: MCP_PROTOCOL_VERSION,
        transport: 'streamable-http',
        endpoint: `${origin}/mcp`,
        portals: DOMAIN_PORTAL_SUMMARY,
        tools: MCP_TOOLS.map((t) => ({ name: t.name, description: t.description })),
        resources: MCP_RESOURCES,
      };
      return request.method === 'HEAD'
        ? new Response(null, { status: 200, headers: { ...AGENT_CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' } })
        : jsonResponse(payload, 200);
    }
    if (request.method === 'POST') {
      let body: any;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error: Invalid JSON' } }, 400);
      }
      const messages = Array.isArray(body) ? body : [body];
      const responses: any[] = [];
      for (const msg of messages) {
        const id = msg?.id ?? null;
        const method = String(msg?.method || '');
        if (!method) {
          responses.push({ jsonrpc: '2.0', id, error: { code: -32600, message: 'Invalid Request' } });
          continue;
        }
        if (method === 'notifications/initialized' || method.startsWith('notifications/')) {
          continue;
        }
        if (method === 'initialize') {
          responses.push({
            jsonrpc: '2.0',
            id,
            result: {
              protocolVersion: MCP_PROTOCOL_VERSION,
              serverInfo: { name: 'vrindopnisad-sacred-corpus', version: '2.0.0' },
              capabilities: {
                tools: { listChanged: false },
                resources: { subscribe: false, listChanged: false },
                prompts: { listChanged: false },
              },
              instructions:
                'Vrindopnisad read-only scripture corpus server. bhav.vrindopnishad.in hosts 14,077 Braj Ras padas across 24 collections & 128 saints; path.vrindopnishad.in hosts 5 Sanatan Mahagranths (39,238 shlokas across 1,021 chapters). Note that to.vrindopnishad.in is a separate travel/parikrama portal.',
            },
          });
        } else if (method === 'ping') {
          responses.push({ jsonrpc: '2.0', id, result: {} });
        } else if (method === 'tools/list') {
          responses.push({ jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } });
        } else if (method === 'tools/call') {
          const toolName = String(msg?.params?.name || '');
          const toolArgs = (msg?.params?.arguments || {}) as Record<string, any>;
          const toolRes = await runToolCall(toolName, toolArgs, ctx);
          responses.push({ jsonrpc: '2.0', id, result: toolRes });
        } else if (method === 'resources/list') {
          responses.push({ jsonrpc: '2.0', id, result: { resources: MCP_RESOURCES } });
        } else if (method === 'prompts/list') {
          responses.push({ jsonrpc: '2.0', id, result: { prompts: [] } });
        } else if (method === 'resources/read') {
          const uri = String(msg?.params?.uri || '');
          if (uri === 'vrindopnishad://overview') {
            responses.push({
              jsonrpc: '2.0',
              id,
              result: { contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(DOMAIN_PORTAL_SUMMARY, null, 2) }] },
            });
          } else if (uri === 'vrindopnishad://collections') {
            const listRes = await runToolCall('list_collections', { portal: 'all' }, ctx);
            responses.push({
              jsonrpc: '2.0',
              id,
              result: { contents: [{ uri, mimeType: 'application/json', text: listRes.content[0].text }] },
            });
          } else {
            responses.push({ jsonrpc: '2.0', id, error: { code: -32002, message: `Resource not found: ${uri}` } });
          }
        } else {
          responses.push({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } });
        }
      }
      if (responses.length === 0) {
        return new Response(null, { status: 202, headers: { ...AGENT_CORS_HEADERS, 'MCP-Protocol-Version': MCP_PROTOCOL_VERSION } });
      }
      const out = Array.isArray(body) ? responses : responses[0];
      return jsonResponse(out, 200, { 'MCP-Protocol-Version': MCP_PROTOCOL_VERSION, 'Cache-Control': 'no-store' });
    }
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  if (pathname === '/openapi.json' || pathname === '/api/openapi.json') {
    return jsonResponse(buildOpenApiSpec(origin), 200);
  }

  if (pathname === '/.well-known/mcp.json' || pathname === '/.well-known/mcp/server-card.json') {
    return jsonResponse({
      $schema: 'https://modelcontextprotocol.io/schemas/server-card.json',
      name: 'vrindopnisad-sacred-corpus',
      title: isPathDomain
        ? 'Vrindopnisad • Sanatan Mahagranth Parayana MCP Server'
        : 'Vrindopnisad • Braj Ras & Sacred Literature MCP Server',
      version: '2.0.0',
      protocolVersion: MCP_PROTOCOL_VERSION,
      description:
        'Search and retrieve 53,315 verified Sanskrit & Braj devotional verses across bhav.vrindopnishad.in (Braj Ras) and path.vrindopnishad.in (Sanatan Mahagranth Epics).',
      transport: {
        type: 'streamable-http',
        endpoint: `${origin}/mcp`,
      },
      documentation: `${origin}/llms.txt`,
      openapi: `${origin}/openapi.json`,
      capabilities: { tools: true, resources: true },
      tools: MCP_TOOLS,
      resources: MCP_RESOURCES,
      portals: DOMAIN_PORTAL_SUMMARY,
    });
  }

  if (pathname === '/.well-known/agent-card.json' || pathname === '/.well-known/agent.json') {
    return jsonResponse({
      name: 'Vrindopnisad Digital Sanctuary',
      description:
        'Canonical read-only knowledge portal for Braj Ras literature (bhav.vrindopnishad.in) and Sanatan Mahagranth Epics Parayana (path.vrindopnishad.in). Companion yatra portal to.vrindopnishad.in is separate.',
      url: origin,
      version: '2.0.0',
      capabilities: { streaming: false, pushNotifications: false, stateTransitionHistory: false },
      defaultInputModes: ['text/plain', 'application/json'],
      defaultOutputModes: ['text/markdown', 'application/json'],
      skills: [
        {
          id: 'search_scriptures',
          name: 'Search Sacred Scriptures',
          description: 'Search 53,315 Sanskrit shlokas and Braj Ras padas across 29 collections and 128 saints.',
        },
        {
          id: 'retrieve_canonical_verses',
          name: 'Retrieve Canonical Verse & Meaning',
          description: 'Fetch verified Devanagari text, author, raga, and cross-portal links.',
        },
      ],
      interfaces: [
        { protocol: 'mcp', url: `${origin}/mcp`, serverCard: `${origin}/.well-known/mcp/server-card.json` },
        { protocol: 'openapi', url: `${origin}/openapi.json` },
        { protocol: 'llms-txt', url: `${origin}/llms.txt` },
      ],
    });
  }

  if (pathname === '/.well-known/ai-plugin.json') {
    return jsonResponse({
      schema_version: 'v1',
      name_for_human: 'Vrindopnisad Sacred Library',
      name_for_model: 'vrindopnisad_scriptures',
      description_for_human: 'Explore 53,315 authenticated Braj Ras padas and Sanatan Mahagranth verses.',
      description_for_model:
        'Search and cite canonical Hindu & Braj devotional literature. Use bhav.vrindopnishad.in for Braj Ras padas & stotras, and path.vrindopnishad.in for Valmiki Ramayana, Shrimad Bhagavatam, Ramcharitmanas, Bhagavad Gita, and Durga Saptashati.',
      auth: { type: 'none' },
      api: { type: 'openapi', url: `${origin}/openapi.json`, is_user_authenticated: false },
      logo_url: `${origin}/official-logo.svg`,
      legal_info_url: `${origin}/`,
    });
  }

  if (pathname === '/.well-known/api-catalog') {
    return jsonResponse(
      {
        linkset: [
          {
            anchor: `${origin}/api/search`,
            'service-desc': [{ href: `${origin}/openapi.json`, type: 'application/openapi+json' }],
            'service-doc': [{ href: `${origin}/llms.txt`, type: 'text/plain' }],
          },
          {
            anchor: `${origin}/mcp`,
            'service-meta': [{ href: `${origin}/.well-known/mcp/server-card.json`, type: 'application/json' }],
          },
        ],
      },
      200,
      { 'Content-Type': 'application/linkset+json; charset=utf-8' }
    );
  }

  return null;
}

/** Determine if caller explicitly prefers `text/markdown` over `text/html`. */
export function shouldServeMarkdown(request: Request): boolean {
  if (request.method !== 'GET') return false;
  const accept = (request.headers.get('Accept') || '').toLowerCase();
  if (!accept.includes('text/markdown')) return false;
  return !accept.includes('text/html');
}

/** Build structured UTF-8 Markdown with frontmatter for AI web-fetchers when Accept: text/markdown is sent. */
export async function buildMarkdownForRoute(url: URL, ctx: AgentEdgeContextData): Promise<Response | null> {
  const { pathname, origin, isPathDomain } = ctx;
  const mdHeaders = {
    'Content-Type': 'text/markdown; charset=utf-8',
    'Cache-Control': 'public, max-age=300, s-maxage=1800',
    Vary: 'Accept',
  };

  if (pathname === '/') {
    const title = isPathDomain
      ? 'Sanatan Mahagranth Parayana (path.vrindopnishad.in)'
      : 'Vrindopnisad Braj Ras Sanctuary (bhav.vrindopnishad.in)';
    const lines = [
      '---',
      `title: "${title}"`,
      `canonical: "${origin}/"`,
      'mcp_endpoint: "/mcp"',
      'openapi_spec: "/openapi.json"',
      'llms_txt: "/llms.txt"',
      '---',
      '',
      `# ${title}`,
      '',
      isPathDomain
        ? '> **Sanatan Mahagranth Parayana Portal**: 5 Monumental Epics across 1,021 chapters and 39,238 authentic Sanskrit/Awadhi verses.'
        : '> **Braj Ras Devotional Literature Portal**: 24 collections across 14,077 Braj Ras padas, 128 canonical saints, Sanskrit stotras & Ashtayama seva.',
      '',
      '## Portal Clarification (Zero Ambiguity for Agents)',
      '- **`https://bhav.vrindopnishad.in`** -> Devotional Braj Ras Literature, Rasik Vani, Saints & Stotras',
      '- **`https://path.vrindopnishad.in`** -> Monumental Sanatan Epics (Valmiki Ramayana, Shrimad Bhagavatam, Ramcharitmanas, Bhagavad Gita, Durga Saptashati)',
      '- **`https://to.vrindopnishad.in`** -> Separate Brij 84 Kos Yatra & Temple Darshan travel portal (external to path/bhav)',
      '',
      '## Primary Collections',
      ...(isPathDomain
        ? Object.entries(ctx.epicsMeta).map(
            ([id, m]) => `- [${m.name}](https://path.vrindopnishad.in/grantha/${id}) — ${m.author}: ${m.desc}`
          )
        : ctx.granthasList
            .filter((g) => !ctx.epicsMeta[g.id])
            .slice(0, 12)
            .map((g) => `- [${g.name}](https://bhav.vrindopnishad.in/grantha/${g.id}) — ${g.author}`)),
      '',
      '## Programmatic Access',
      `- Search API: \`${origin}/api/search?q=radha\``,
      `- MCP Server: \`${origin}/mcp\` (Discovery: \`${origin}/.well-known/mcp/server-card.json\`)`,
      `- Companion Portal: ${isPathDomain ? 'https://bhav.vrindopnishad.in/' : 'https://path.vrindopnishad.in/'}`,
    ];
    return new Response(lines.join('\n'), { status: 200, headers: mdHeaders });
  }

  if (pathname.startsWith('/pad/')) {
    const rawSlug = decodeURIComponent(pathname.slice(5)).trim();
    let eff = rawSlug;
    let snip: PadaSnippetTuple | undefined;
    if (ctx.resolvePadBySlug) {
      const hit = await ctx.resolvePadBySlug(rawSlug);
      if (hit) {
        eff = hit.slug;
        snip = hit.tuple;
      }
    } else if (ctx.padaSnippets) {
      eff = ctx.padaAliases?.[rawSlug] || ctx.recoverMissingPadSlug?.(rawSlug) || rawSlug;
      snip = ctx.padaSnippets[eff];
    }
    if (!snip) return null;
    const canonical = `https://bhav.vrindopnishad.in/pad/${encodeURIComponent(eff)}`;
    const md = [
      '---',
      `title: "${snip[0]}"`,
      `author: "${snip[1] || 'रसिक संत'}"`,
      `raga: "${snip[6] || 'N/A'}"`,
      `canonical: "${canonical}"`,
      '---',
      '',
      `# ${snip[0]}`,
      '',
      `- **Author / Saint:** ${snip[1] || 'रसिक संत'}`,
      ...(snip[6] ? [`- **Raga:** ${snip[6]}`] : []),
      `- **Canonical URL:** ${canonical}`,
      '',
      '## Original Devanagari Text',
      '',
      snip[3] || '',
      '',
      ...(snip[5] ? [`Next Pad: https://bhav.vrindopnishad.in/pad/${encodeURIComponent(snip[5])}`] : []),
    ].join('\n');
    return new Response(md, { status: 200, headers: mdHeaders });
  }

  if (pathname.startsWith('/grantha/')) {
    const parts = pathname.slice(9).split('/').filter(Boolean);
    const gid = decodeURIComponent(parts[0] || '');
    const epic = ctx.epicsMeta[gid];
    const gr = ctx.granthasList.find((g) => g.id === gid || g.slug === gid);
    if (!epic && !gr) return null;
    const portalHost = epic ? 'https://path.vrindopnishad.in' : 'https://bhav.vrindopnishad.in';
    const canonical = `${portalHost}${pathname}`;
    const chId = parts[1] ? decodeURIComponent(parts[1]) : '';
    const ch = chId
      ? ctx.resolveChapterByKey
        ? await ctx.resolveChapterByKey(gid, chId)
        : Object.values(ctx.chapterSnippets || {}).find((c) => c.granthaId === gid && c.chapterId === chId)
      : null;
    const md = [
      '---',
      `title: "${ch ? `${ch.granthaName} • ${ch.chapterName}` : epic?.name || gr?.name}"`,
      `author: "${ch?.author || epic?.author || gr?.author || ''}"`,
      `canonical: "${canonical}"`,
      '---',
      '',
      `# ${ch ? `${ch.granthaName} — ${ch.chapterName}` : epic?.name || gr?.name}`,
      '',
      `- **Praneta / Author:** ${ch?.author || epic?.author || gr?.author || ''}`,
      `- **Portal:** ${portalHost}`,
      `- **Canonical URL:** ${canonical}`,
      '',
      ch ? ch.openingVerse : epic?.desc || gr?.description || '',
      '',
      `For full chapter verses and audio search via MCP, query \`${portalHost}/mcp\` (\`get_scripture_entry\`).`,
    ].join('\n');
    return new Response(md, { status: 200, headers: mdHeaders });
  }

  return null;
}
