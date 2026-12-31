import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Dynamic SSR & SEO Dev Middleware
 * Intercepts search bot requests and ?ssr=1/?seo=1 queries during development
 * to render real-time SSR HTML and dynamic JSON-LD Schema on demand.
 */
function attachMusicApiMiddleware(
  middlewares: { use: (fn: (req: any, res: any, next: () => void) => void) => void },
  ssrLoad?: (id: string) => Promise<any>
) {
  middlewares.use(async (req, res, next) => {
    const url = req.url || '/';
    const pathname = url.split('?')[0];
    if (!pathname.startsWith('/api/music') && !pathname.startsWith('/api/admin/music')) {
      return next();
    }
    try {
      if (ssrLoad) {
        const mod = await ssrLoad('/functions/musicApiHandlers.ts');
        if (typeof mod?.handleMusicApi === 'function') {
          const bodyChunks: Buffer[] = [];
          await new Promise<void>((resolve) => {
            if (req.method === 'GET' || req.method === 'HEAD') return resolve();
            req.on('data', (chunk: Buffer) => bodyChunks.push(chunk));
            req.on('end', () => resolve());
            req.on('error', () => resolve());
          });
          const origin = `http://${req.headers.host || 'localhost:5173'}`;
          const webReq = new Request(origin + url, {
            method: req.method,
            headers: req.headers,
            body: bodyChunks.length > 0 ? new Uint8Array(Buffer.concat(bodyChunks)) : undefined,
          });
          const webRes: Response = await mod.handleMusicApi(webReq, {});
          res.statusCode = webRes.status;
          webRes.headers.forEach((v, k) => res.setHeader(k, v));
          const buf = Buffer.from(await webRes.arrayBuffer());
          res.end(buf);
          return;
        }
      }
    } catch {
      // Fallback JSON responses below
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.statusCode = 200;
    if (req.method === 'GET' && pathname === '/api/music/catalog') {
      res.end(JSON.stringify({ tracks: [], playlists: [], mappings: [], version: 'local-dev' }));
      return;
    }
    res.end(JSON.stringify({ ok: true, accepted: true }));
  });
}

function dynamicSsrPlugin(): Plugin {
  return {
    name: 'dynamic-ssr-seo',
    configurePreviewServer(server) {
      attachMusicApiMiddleware(server.middlewares);
    },
    configureServer(server) {
      attachMusicApiMiddleware(server.middlewares, (id) => server.ssrLoadModule(id));
      server.middlewares.use(async (req, res, next) => {
        const url = req.url || '/';
        if (
          req.method !== 'GET' ||
          url.startsWith('/@') ||
          url.startsWith('/src/') ||
          url.startsWith('/node_modules/') ||
          /\.(js|jsx|ts|tsx|css|svg|png|jpg|jpeg|gif|webp|ico|woff|woff2|ttf|json|xml|txt)$/.test(url.split('?')[0])
        ) {
          return next();
        }

        const userAgent = req.headers['user-agent'] || '';
        const isBot = /googlebot|bingbot|yandex|baiduspider|duckduckbot|slurp|twitterbot|facebookexternalhit|facebot|whatsapp|telegrambot|linkedinbot|slackbot|discordbot|bot|crawler|spider/i.test(userAgent);
        const hasSsrParam = url.includes('ssr=1') || url.includes('bot=1') || url.includes('seo=1');

        if (isBot || hasSsrParam) {
          try {
            const rawTemplate = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf-8');
            const template = await server.transformIndexHtml(url, rawTemplate);
            const { render } = await server.ssrLoadModule('/src/entry-server.tsx');
            const { html, seo } = render(url);

            let rendered = template.replace('<div id="root"></div>', `<div id="root">${html}</div>`);
            const startMarker = '<!-- SSR_HEAD_START -->';
            const endMarker = '<!-- SSR_HEAD_END -->';
            const startIndex = rendered.indexOf(startMarker);
            const endIndex = rendered.indexOf(endMarker);

            if (startIndex !== -1 && endIndex !== -1 && seo?.htmlHead) {
              rendered =
                rendered.substring(0, startIndex) +
                startMarker +
                '\n    ' +
                seo.htmlHead +
                '\n    ' +
                rendered.substring(endIndex);
            }

            res.statusCode = 200;
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.setHeader('X-Render-Mode', isBot ? 'vite-dynamic-ssr-bot' : 'vite-dynamic-ssr-preview');
            res.end(rendered);
            return;
          } catch (e) {
            console.error('Vite Dynamic SSR error:', e);
            return next();
          }
        }

        return next();
      });
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig(({ isSsrBuild }) => ({
  plugins: [react(), dynamicSsrPlugin()],
  build: {
    copyPublicDir: !isSsrBuild,
    rollupOptions: isSsrBuild
      ? {}
      : {
          output: {
            manualChunks(id) {
              if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
                return 'vendor-react';
              }
              if (id.includes('node_modules/lucide-react')) {
                return 'vendor-icons';
              }
              if (id.includes('node_modules/@supabase')) {
                return 'vendor-supabase';
              }
              if (id.includes('node_modules/idb-keyval')) {
                return 'vendor-idb';
              }
              if (id.includes('node_modules/bot-avatars')) {
                return 'vendor-bots';
              }
              if (id.includes('src/services/seoService.ts')) {
                return 'service-seo';
              }
              if (id.includes('src/services/panchangService.ts')) {
                return 'service-panchang';
              }
              if (id.includes('src/services/cacheService.ts')) {
                return 'service-cache';
              }
              if (id.includes('src/services/sacredDatabase.ts')) {
                return 'service-database';
              }
              if (
                id.includes('src/components/smaran/AshtayamaTimelineDeck.tsx') ||
                id.includes('src/components/smaran/DateStrip.tsx')
              ) {
                return 'ui-smaran';
              }
              if (id.includes('src/data/legacySlugRedirects.json')) {
                return 'legacy-slugs';
              }
              if (
                id.includes('src/data/canonicalGranthas.json') ||
                id.includes('src/data/canonicalSaints.json') ||
                id.includes('src/data/sadhanaBadges.json') ||
                id.includes('src/data/brajGlossary.json') ||
                id.includes('src/data/ashtayamaPeriods.json') ||
                id.includes('src/data/sacredTopics.json') ||
                id.includes('src/data/rasikAphorisms.json') ||
                id.includes('src/data/feed')
              ) {
                return 'data-canonical';
              }
              if (
                id.includes('src/data/ragaIndex.json') ||
                id.includes('src/data/themeHubs.json')
              ) {
                return 'data-ragas';
              }
            },
          },
        },
  },
  server: {
    port: 5173,
    host: true,
  },
}));
