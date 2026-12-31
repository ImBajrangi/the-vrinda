/**
 * Vrindopnisad 2.0 - Parallel Batched Static Site Generation (SSG) Pre-render Script
 * Runs after client and SSR builds to inject pre-rendered HTML, meta tags, and structured data
 * into static HTML files for crawlers and CDNs across worker_threads batches.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

function injectSSRContent(template, html, seoHead, ssrNowIso) {
  let result = template.replace('<div id="root"></div>', `<div id="root">${html}</div>`);

  if (ssrNowIso && !result.includes('name="vrind-ssr-now"')) {
    result = result.replace('</head>', `    <meta name="vrind-ssr-now" content="${ssrNowIso}" />\n  </head>`);
  }

  const startMarker = '<!-- SSR_HEAD_START -->';
  const endMarker = '<!-- SSR_HEAD_END -->';
  const startIndex = result.indexOf(startMarker);
  const endIndex = result.indexOf(endMarker);

  if (startIndex !== -1 && endIndex !== -1 && seoHead) {
    result =
      result.substring(0, startIndex) +
      startMarker +
      '\n    ' +
      seoHead +
      '\n    ' +
      result.substring(endIndex);
  } else if (seoHead) {
    result = result.replace('</head>', `    ${seoHead}\n  </head>`);
  }

  return result;
}

if (!isMainThread) {
  (async () => {
    const { batch, template, serverEntryPath, distPath, ssrNowIso } = workerData;
    process.env.VRIND_SSR_NOW = ssrNowIso;
    const { render } = await import(`file://${serverEntryPath}`);

    let okCount = 0;
    const warnings = [];
    const WRITE_BATCH = 24;

    for (let i = 0; i < batch.length; i += WRITE_BATCH) {
      const slice = batch.slice(i, i + WRITE_BATCH);
      await Promise.all(
        slice.map(async (route) => {
          try {
            const { html, seo } = render(route.url);
            const appHtml = injectSSRContent(template, html, seo?.htmlHead, ssrNowIso);
            const targetFile = path.resolve(distPath, route.file);
            await fs.promises.writeFile(targetFile, appHtml, 'utf-8');
            okCount++;
          } catch (err) {
            warnings.push({ url: route.url, message: err.message });
          }
        })
      );
    }

    parentPort.postMessage({ okCount, warnings });
  })().catch((err) => {
    console.error('Prerender worker fatal error:', err);
    process.exit(1);
  });
} else {
  async function prerender() {
    const t0 = Date.now();
    const distPath = path.resolve(projectRoot, 'dist');
    const templatePath = path.resolve(distPath, 'index.html');
    const serverEntryPath = path.resolve(projectRoot, 'dist-server', 'entry-server.js');

    if (!fs.existsSync(templatePath)) {
      console.error('Error: dist/index.html not found. Please run client build first.');
      process.exit(1);
    }

    if (!fs.existsSync(serverEntryPath)) {
      console.error('Error: dist-server/entry-server.js not found. Please run SSR build first.');
      process.exit(1);
    }

    const ssrNowIso = new Date().toISOString();
    const template = fs.readFileSync(templatePath, 'utf-8');

    // 1. Core Sanctuary Tabs & Authority Pillar Guides
    const routes = [
      { url: '/', file: 'index.html' },
      { url: '/rasik-saints-of-vrindavan', file: 'rasik-saints-of-vrindavan.html' },
      { url: '/vrindavan-ashtayama-seva-darshan-timings', file: 'vrindavan-ashtayama-seva-darshan-timings.html' },
      { url: '/rasik-vani-granthas-list', file: 'rasik-vani-granthas-list.html' },
      { url: '/online-tulsi-mala-naam-jap', file: 'online-tulsi-mala-naam-jap.html' },
      { url: '/padavali', file: 'padavali.html' },
      { url: '/granthas', file: 'granthas.html' },
      { url: '/feed', file: 'feed.html' },
      { url: '/milestones', file: 'milestones.html' },
      { url: '/smaran', file: 'smaran.html' },
      { url: '/rituals', file: 'rituals.html' },
      { url: '/places', file: 'places.html' },
      { url: '/stories', file: 'stories.html' },
      { url: '/biographies', file: 'biographies.html' },
      { url: '/knowledge-base', file: 'knowledge-base.html' },
      { url: '/guides', file: 'guides.html' },
      { url: '/festivals', file: 'festivals.html' },
      { url: '/festivals/jhulan-yatra', file: 'festivals/jhulan-yatra.html' },
      { url: '/festivals/radhashtami', file: 'festivals/radhashtami.html' },
      { url: '/festivals/sharad-purnima', file: 'festivals/sharad-purnima.html' },
      { url: '/festivals/latthmar-holi', file: 'festivals/latthmar-holi.html' },
      { url: '/festivals/krishna-janmashtami', file: 'festivals/krishna-janmashtami.html' },
      { url: '/festivals/gopashtami', file: 'festivals/gopashtami.html' },
      { url: '/glossary', file: 'glossary.html' },
      { url: '/pustakalaya', file: 'pustakalaya.html' },
      { url: '/ragas', file: 'ragas.html' },
      { url: '/themes', file: 'themes.html' },
      { url: '/music', file: 'music.html' },
      { url: '/music/vocal-perfection-studio', file: 'music/vocal-perfection-studio.html' },
      { url: '/music/sanskrit-mashups', file: 'music/sanskrit-mashups.html' },
      { url: '/music/braj-lok-sangeet', file: 'music/braj-lok-sangeet.html' },
      { url: '/music/rasik-padavali-sangeet', file: 'music/rasik-padavali-sangeet.html' },
      { url: '/music/meera-devanagari-studio', file: 'music/meera-devanagari-studio.html' },
      { url: '/music/meera-folk-lofi-reverb', file: 'music/meera-folk-lofi-reverb.html' },
    ];

    // 2. All 29 Scripture Collections (5 Epics + 24 Rasik Granthas)
    const granthasPath = path.resolve(projectRoot, 'src/data/canonicalGranthas.json');
    if (fs.existsSync(granthasPath)) {
      const granthasData = JSON.parse(fs.readFileSync(granthasPath, 'utf-8'));
      for (const g of granthasData) {
        const routeUrl = `/grantha/${encodeURIComponent(g.id)}`;
        const routeFile = `grantha-${g.id}.html`;
        if (!routes.some((r) => r.file === routeFile)) {
          routes.push({ url: routeUrl, file: routeFile });
        }
        routes.push({ url: routeUrl, file: `grantha/${g.id}.html` });
      }
    }

    // 3. All 131 Canonical Saints Profiles
    const saintsPath = path.resolve(projectRoot, 'src/data/canonicalSaints.json');
    if (fs.existsSync(saintsPath)) {
      const saintsData = JSON.parse(fs.readFileSync(saintsPath, 'utf-8'));
      for (const s of saintsData) {
        const slug = s.slug || s.id;
        if (!slug) continue;
        routes.push({ url: `/sant/${encodeURIComponent(slug)}`, file: `sant/${slug}.html` });
      }
    }

    // 3b. All Braj Theme Hubs + Top 40 Classical Raga Hubs
    const themeHubsPath = path.resolve(projectRoot, 'src/data/themeHubs.json');
    if (fs.existsSync(themeHubsPath)) {
      try {
        const themeHubs = JSON.parse(fs.readFileSync(themeHubsPath, 'utf-8'));
        for (const tSlug of Object.keys(themeHubs)) {
          routes.push({ url: `/theme/${encodeURIComponent(tSlug)}`, file: `theme/${tSlug}.html` });
        }
      } catch {}
    }

    const ragaIndexPath = path.resolve(projectRoot, 'src/data/ragaIndex.json');
    if (fs.existsSync(ragaIndexPath)) {
      try {
        const ragaIndex = JSON.parse(fs.readFileSync(ragaIndexPath, 'utf-8'));
        const topRagas = Object.entries(ragaIndex)
          .sort((a, b) => (b[1]?.padas?.length || 0) - (a[1]?.padas?.length || 0))
          .slice(0, 40);
        for (const [rSlug] of topRagas) {
          routes.push({ url: `/raga/${encodeURIComponent(rSlug)}`, file: `raga/${rSlug}.html` });
        }
      } catch {}
    }

    // 4. Celebrated Pad Samples + Top 100 Hit Chaurasi & Kelimal Pads
    const padSampleFiles = [
      { url: '/pad/radheju-merau-janam-sudharau', file: 'pad-radheju-merau-janam-sudharau.html' },
      { url: '/pad/shri-radha-kripa-kataksha-stotram', file: 'pad-shri-radha-kripa-kataksha-stotram.html' },
      { url: '/pad/bainu-maai-baajai-bansivat-shri-hita-harivansh-mahaprabhu-shri-hit-chaurasi-64', file: 'pad-bainu-mai-baje-bansivat.html' },
      { url: '/pad/main-to-govardhan-ko-jaun-meri-veer-shri-chandrasakhi-ji', file: 'pad-main-to-govardhan-ko-jaun-meri-veer-shri-chandrasakhi-ji.html' },
      { url: '/pad/radhika-ravan-ki-murlika-shravan-suni-shri-chaturbhujdas-ji', file: 'pad-radhika-ravan-ki-murlika-shravan-suni-shri-chaturbhujdas-ji.html' },
      { url: '/pad/radheju-merau-janam-sudharau', file: 'pad/radheju-merau-janam-sudharau.html' },
      { url: '/pad/shri-radha-kripa-kataksha-stotram', file: 'pad/shri-radha-kripa-kataksha-stotram.html' },
      { url: '/pad/bainu-maai-baajai-bansivat-shri-hita-harivansh-mahaprabhu-shri-hit-chaurasi-64', file: 'pad/bainu-maai-baajai-bansivat-shri-hita-harivansh-mahaprabhu-shri-hit-chaurasi-64.html' },
      { url: '/pad/main-to-govardhan-ko-jaun-meri-veer-shri-chandrasakhi-ji', file: 'pad/main-to-govardhan-ko-jaun-meri-veer-shri-chandrasakhi-ji.html' },
      { url: '/pad/radhika-ravan-ki-murlika-shravan-suni-shri-chaturbhujdas-ji', file: 'pad/radhika-ravan-ki-murlika-shravan-suni-shri-chaturbhujdas-ji.html' },
    ];
    routes.push(...padSampleFiles);

    const snippetsPath = path.resolve(projectRoot, 'src/data/padaSnippets.json');
    if (fs.existsSync(snippetsPath)) {
      try {
        const snippets = JSON.parse(fs.readFileSync(snippetsPath, 'utf-8'));
        const celebrated = Object.entries(snippets)
          .filter(([, tuple]) => tuple[2] === 'hit-chaurasi' || tuple[2] === 'kelimal')
          .slice(0, 100);
        for (const [pSlug] of celebrated) {
          const cleanFile = `pad/${pSlug}.html`;
          if (!routes.some((r) => r.file === cleanFile)) {
            routes.push({ url: `/pad/${encodeURIComponent(pSlug)}`, file: cleanFile });
          }
        }
      } catch {}
    }

    // 5. All Sacred Rituals (Aartis, Chalisas, Stotras)
    const ritualsIndexPath = path.resolve(projectRoot, 'public/data/rituals/index.json');
    if (fs.existsSync(ritualsIndexPath)) {
      try {
        const data = JSON.parse(fs.readFileSync(ritualsIndexPath, 'utf-8'));
        for (const item of data.items || []) {
          routes.push({ url: `/ritual/${item.slug}`, file: `ritual/${item.slug}.html` });
        }
      } catch {}
    }

    // 6. All Sacred Places & Dhams
    const placesIndexPath = path.resolve(projectRoot, 'public/data/places/index.json');
    if (fs.existsSync(placesIndexPath)) {
      try {
        const data = JSON.parse(fs.readFileSync(placesIndexPath, 'utf-8'));
        for (const item of data.items || []) {
          routes.push({ url: `/place/${item.slug}`, file: `place/${item.slug}.html` });
        }
      } catch {}
    }

    // 7. All Sacred Stories & Leelas
    const storiesIndexPath = path.resolve(projectRoot, 'public/data/stories/index.json');
    if (fs.existsSync(storiesIndexPath)) {
      try {
        const data = JSON.parse(fs.readFileSync(storiesIndexPath, 'utf-8'));
        for (const item of data.items || []) {
          routes.push({ url: `/story/${item.slug}`, file: `story/${item.slug}.html` });
        }
      } catch {}
    }

    // 8. All Saint Biographies
    const biosIndexPath = path.resolve(projectRoot, 'public/data/biographies/index.json');
    if (fs.existsSync(biosIndexPath)) {
      try {
        const data = JSON.parse(fs.readFileSync(biosIndexPath, 'utf-8'));
        for (const item of data.items || []) {
          routes.push({ url: `/bio/${item.slug}`, file: `bio/${item.slug}.html` });
        }
      } catch {}
    }

    // 9. All 34 High-Authority Topical Pillar Guides
    const guidesMetaPath = path.resolve(projectRoot, 'src/data/topicalGuidesMeta.json');
    if (fs.existsSync(guidesMetaPath)) {
      try {
        const guidesMeta = JSON.parse(fs.readFileSync(guidesMetaPath, 'utf-8'));
        for (const slug of Object.keys(guidesMeta)) {
          if (slug === 'glossary') continue;
          routes.push({ url: `/${slug}`, file: `${slug}.html` });
        }
      } catch {}
    }

    // 10. All Braj Glossary Term Pages
    const glossaryPath = path.resolve(projectRoot, 'src/data/brajGlossary.json');
    if (fs.existsSync(glossaryPath)) {
      try {
        const glossary = JSON.parse(fs.readFileSync(glossaryPath, 'utf-8'));
        for (const term of glossary) {
          if (term.id) {
            routes.push({
              url: `/glossary/${encodeURIComponent(term.id)}`,
              file: `glossary/${term.id}.html`,
            });
          }
        }
      } catch {}
    }

    // Deduplicate target files cleanly so no two workers ever write the same output file
    const uniqueRoutes = [];
    const seenFiles = new Set();
    for (const r of routes) {
      if (!seenFiles.has(r.file)) {
        seenFiles.add(r.file);
        uniqueRoutes.push(r);
      }
    }

    // Pre-create all unique output directories once upfront (zero mkdir races)
    const dirs = new Set(uniqueRoutes.map((r) => path.dirname(path.resolve(distPath, r.file))));
    for (const d of dirs) {
      fs.mkdirSync(d, { recursive: true });
    }

    const totalMemGb = os.totalmem() / (1024 ** 3);
    const memCap = totalMemGb <= 8.5 ? 2 : totalMemGb <= 16.5 ? 4 : 8;
    const envWorkers = Number(process.env.PRERENDER_WORKERS);
    const workerCount = Number.isFinite(envWorkers) && envWorkers >= 1
      ? Math.min(8, Math.floor(envWorkers))
      : Math.min(memCap, Math.max(2, (os.cpus()?.length || 4) - 1));
    const batchSize = Math.ceil(uniqueRoutes.length / workerCount);
    const workerBatches = [];
    for (let i = 0; i < uniqueRoutes.length; i += batchSize) {
      workerBatches.push(uniqueRoutes.slice(i, i + batchSize));
    }

    console.log(
      `🌸 Pre-rendering ${uniqueRoutes.length} Vrindopnisad SSG routes in parallel (${workerBatches.length} workers)...`
    );

    const results = await Promise.all(
      workerBatches.map(
        (batch) =>
          new Promise((resolve, reject) => {
            const w = new Worker(__filename, {
              workerData: { batch, template, serverEntryPath, distPath, ssrNowIso },
            });
            w.once('message', resolve);
            w.once('error', reject);
            w.once('exit', (code) => {
              if (code !== 0) reject(new Error(`Prerender worker exited with code ${code}`));
            });
          })
      )
    );

    let totalOk = 0;
    for (const r of results) {
      totalOk += r.okCount;
      for (const w of r.warnings || []) {
        console.warn(`  ⚠ Warning pre-rendering route ${w.url}:`, w.message);
      }
    }

    console.log(`✨ SSG Pre-render completed in ${((Date.now() - t0) / 1000).toFixed(1)}s (${totalOk} static HTML routes)!`);
  }

  prerender();
}
