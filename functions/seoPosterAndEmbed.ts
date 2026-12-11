import type { DarshanVisualChoice } from '../src/config/darshanVisualRules';

export interface PosterAndEmbedContext {
  padaSnippets: Record<string, [string, string, string, string, string?, string?, string?, string?]>;
  padaAliases: Record<string, string>;
  celebratedSlugs: string[];
  granthasMap: Map<string, { id?: string; name?: string; category?: string }>;
  resolveDarshanPlate: (opts: {
    granthaId?: string;
    author?: string;
    raga?: string;
    subtitle?: string;
    textSnippet?: string;
    verseSeed?: string;
  }) => DarshanVisualChoice;
  formatSlug: (slug: string) => string;
  baseDomain: string;
}

export interface ResolvedPosterMeta {
  slug: string;
  title: string;
  romanTitle: string;
  author: string;
  granthaId: string;
  granthaLabel: string;
  ragName: string;
  verseLines: string[];
  darshanUrl: string;
  darshanLabel: string;
  canonicalUrl: string;
  posterUrl: string;
}

function escapeXml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getDailySlug(ctx: PosterAndEmbedContext): string {
  const pool = ctx.celebratedSlugs.length > 0
    ? ctx.celebratedSlugs
    : Object.keys(ctx.padaSnippets).slice(0, 84);
  if (pool.length === 0) return 'radheju-merau-janam-sudharau';
  const dayIndex = Math.floor(Date.now() / 86400000);
  return pool[dayIndex % pool.length] || pool[0];
}

function wrapVerseLines(rawVerse: string, maxCharsPerLine = 34, maxLines = 9): string[] {
  const cleaned = String(rawVerse || '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .trim();
  if (!cleaned) return ['श्री राधा वल्लभ लाल की जय।'];

  const rawLines = cleaned
    .split(/\n|(?<=॥|।)\s+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const wrapped: string[] = [];
  for (const line of rawLines) {
    if (line.length <= maxCharsPerLine) {
      wrapped.push(line);
    } else {
      const words = line.split(' ');
      let current = '';
      for (const word of words) {
        if ((current + ' ' + word).trim().length <= maxCharsPerLine) {
          current = (current + ' ' + word).trim();
        } else {
          if (current) wrapped.push(current);
          current = word;
        }
      }
      if (current) wrapped.push(current);
    }
    if (wrapped.length >= maxLines) break;
  }

  return wrapped.slice(0, maxLines);
}

export function resolvePadPosterMetadata(
  requestedSlug: string,
  ctx: PosterAndEmbedContext
): ResolvedPosterMeta | null {
  const raw = decodeURIComponent(String(requestedSlug || ''))
    .replace(/\.svg$/i, '')
    .replace(/^\/+|\/+$/g, '');

  const candidate = raw === 'daily' || !raw ? getDailySlug(ctx) : raw;
  const aliased = ctx.padaAliases[candidate] || candidate;
  const tuple = ctx.padaSnippets[aliased] || ctx.padaSnippets[candidate];
  if (!tuple) return null;

  const finalSlug = ctx.padaSnippets[aliased] ? aliased : candidate;
  const title = tuple[0] || ctx.formatSlug(finalSlug);
  const author = tuple[1] || 'रसिक संत';
  const granthaId = tuple[2] || '';
  const granthaMeta = granthaId ? ctx.granthasMap.get(granthaId) : undefined;
  const granthaLabel = granthaMeta?.name || 'रसिक वाणी संग्रह';
  const openingVerse = tuple[3] || title;
  const ragName = tuple[6] || '';
  const romanTitle = ctx.formatSlug(finalSlug);

  const plate = ctx.resolveDarshanPlate({
    granthaId,
    author,
    raga: ragName,
    subtitle: title,
    textSnippet: openingVerse,
    verseSeed: finalSlug,
  });

  const rawSrc = plate?.src || '/assets/darshan/radhavallabh-peacock.webp';
  const darshanUrl = rawSrc.startsWith('http')
    ? rawSrc
    : `https://bhav.vrindopnishad.in${rawSrc.startsWith('/') ? '' : '/'}${rawSrc}`;

  const canonicalUrl = `https://bhav.vrindopnishad.in/pad/${encodeURIComponent(finalSlug)}`;
  const posterUrl = `https://bhav.vrindopnishad.in/poster/pad/${encodeURIComponent(finalSlug)}`;
  const verseLines = wrapVerseLines(openingVerse, 34, 9);

  return {
    slug: finalSlug,
    title,
    romanTitle,
    author,
    granthaId,
    granthaLabel,
    ragName,
    verseLines,
    darshanUrl,
    darshanLabel: plate?.label || 'वृन्दावन दर्शन',
    canonicalUrl,
    posterUrl,
  };
}

export function renderVersePosterSvg(meta: ResolvedPosterMeta): string {
  const lineCount = meta.verseLines.length;
  const fontSize = lineCount <= 4 ? 32 : lineCount <= 6 ? 27 : 23;
  const lineHeight = Math.round(fontSize * 1.48);
  const blockHeight = lineCount * lineHeight;
  const startY = Math.max(225, Math.round(415 - blockHeight / 2));

  const verseTspans = meta.verseLines
    .map(
      (line, idx) =>
        `<text x="360" y="${startY + idx * lineHeight}" text-anchor="middle" font-family="'Laila', 'Noto Serif Devanagari', 'Kohinoor Devanagari', serif" font-size="${fontSize}" font-weight="600" fill="#1C140D">${escapeXml(line)}</text>`
    )
    .join('\n    ');

  const ragaBadge = meta.ragName
    ? `<text x="360" y="${startY - 46}" text-anchor="middle" font-family="'Laila', 'Noto Serif Devanagari', serif" font-size="21" font-weight="700" fill="#92400E">(राग ${escapeXml(meta.ragName)})</text>`
    : '';

  const footerAttribution = `— ${meta.author} • ${meta.granthaLabel}`;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1200 800" width="1200" height="800" role="img" aria-labelledby="vrind-poster-title vrind-poster-desc">
  <title id="vrind-poster-title">${escapeXml(meta.title)} — ${escapeXml(meta.author)} | वृन्दोपनिषद्</title>
  <desc id="vrind-poster-desc">${escapeXml(meta.verseLines.join(' '))} — ${escapeXml(meta.granthaLabel)} (${escapeXml(meta.canonicalUrl)})</desc>
  <defs>
    <linearGradient id="parchmentBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFDF9" />
      <stop offset="60%" stop-color="#FAF4E6" />
      <stop offset="100%" stop-color="#F2E2C4" />
    </linearGradient>
    <radialGradient id="sanctumAura" cx="30%" cy="52%" r="45%">
      <stop offset="0%" stop-color="#FFFBF0" stop-opacity="0.95" />
      <stop offset="100%" stop-color="#FAF4E6" stop-opacity="0" />
    </radialGradient>
    <linearGradient id="featherFade" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#F7EFE0" stop-opacity="1" />
      <stop offset="28%" stop-color="#F7EFE0" stop-opacity="0.92" />
      <stop offset="65%" stop-color="#F7EFE0" stop-opacity="0.34" />
      <stop offset="100%" stop-color="#F7EFE0" stop-opacity="0" />
    </linearGradient>
    <linearGradient id="topBottomSoft" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#F7EFE0" stop-opacity="0.62" />
      <stop offset="14%" stop-color="#F7EFE0" stop-opacity="0" />
      <stop offset="86%" stop-color="#F7EFE0" stop-opacity="0" />
      <stop offset="100%" stop-color="#F2E2C4" stop-opacity="0.68" />
    </linearGradient>
    <linearGradient id="goldRule" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#C99A2E" stop-opacity="0.08" />
      <stop offset="50%" stop-color="#C99A2E" stop-opacity="0.82" />
      <stop offset="100%" stop-color="#C99A2E" stop-opacity="0.08" />
    </linearGradient>
    <clipPath id="artClip">
      <rect x="668" y="20" width="512" height="760" rx="20" />
    </clipPath>
  </defs>

  <rect width="1200" height="800" fill="url(#parchmentBg)" />
  <rect width="740" height="800" fill="url(#sanctumAura)" />

  <!-- Right-side Darshan Artwork with multi-edge feather melt -->
  <g clip-path="url(#artClip)">
    <image href="${escapeXml(meta.darshanUrl)}" x="668" y="20" width="512" height="760" preserveAspectRatio="xMidYMin slice" />
    <rect x="668" y="20" width="225" height="760" fill="url(#featherFade)" />
    <rect x="668" y="20" width="512" height="760" fill="url(#topBottomSoft)" />
  </g>

  <!-- Concentric Museum Outer Frame (outer r=22, p=10 -> inner r=12) -->
  <rect x="18" y="18" width="1164" height="764" rx="22" fill="none" stroke="#D4AF37" stroke-opacity="0.45" stroke-width="1.75" />
  <rect x="28" y="28" width="1144" height="744" rx="12" fill="none" stroke="#B45309" stroke-opacity="0.14" stroke-width="1" />

  <!-- Top Brand Pill & Editorial Heading -->
  <rect x="48" y="46" width="212" height="40" rx="20" fill="#1C140D" />
  <text x="154" y="71" text-anchor="middle" font-family="'Laila', 'Noto Serif Devanagari', Georgia, serif" font-size="16" font-weight="700" fill="#FEF08A" letter-spacing="0.4">वृन्दोपनिषद् • VRIND</text>

  <text x="360" y="122" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="21" font-style="italic" font-weight="600" fill="#442D16">${escapeXml(meta.romanTitle.slice(0, 56))}</text>
  <text x="360" y="149" text-anchor="middle" font-family="'Laila', 'Noto Serif Devanagari', Georgia, serif" font-size="15.5" font-weight="500" fill="#785A3A">${escapeXml(meta.author)} • ${escapeXml(meta.granthaLabel)}</text>
  <rect x="140" y="168" width="440" height="1.5" fill="url(#goldRule)" />

  <!-- Main Devanagari Verse Block -->
  <g>
    ${ragaBadge}
    ${verseTspans}
  </g>

  <!-- Bottom Attribution & Watermark -->
  <rect x="140" y="672" width="440" height="1.5" fill="url(#goldRule)" />
  <text x="360" y="706" text-anchor="middle" font-family="'Laila', 'Noto Serif Devanagari', serif" font-size="18.5" font-weight="700" fill="#7C2D12">${escapeXml(footerAttribution.slice(0, 62))}</text>
  <text x="360" y="736" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="13.5" font-weight="700" letter-spacing="1.8" fill="#92400E">BHAV.VRINDOPNISHAD.IN</text>
</svg>`;
}

export function renderEmbedHtml(meta: ResolvedPosterMeta, theme: 'light' | 'dark' = 'light'): string {
  const isDark = theme === 'dark';
  const bg = isDark ? '#140F0A' : '#FFFDF9';
  const cardBg = isDark ? '#1C140D' : '#FAF5EB';
  const border = isDark ? '#3A2C1E' : '#E7D8BE';
  const text = isDark ? '#F5EFE6' : '#1C140D';
  const muted = isDark ? '#C8B8A2' : '#6B5640';
  const accentBg = isDark ? '#FEF08A' : '#1C140D';
  const accentText = isDark ? '#1C140D' : '#FEF08A';

  return `<!DOCTYPE html>
<html lang="hi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeXml(meta.title)} — वृन्दोपनिषद्</title>
  <meta name="robots" content="noindex, follow" />
  <link rel="canonical" href="${escapeXml(meta.canonicalUrl)}" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Noto Serif Devanagari', Georgia, serif;
      background: ${bg};
      color: ${text};
      padding: 12px;
      line-height: 1.65;
    }
    .card {
      background: ${cardBg};
      border: 1px solid ${border};
      border-radius: 18px;
      padding: 18px 20px;
    }
    .top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
      margin-bottom: 12px;
    }
    .badge {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.04em;
      padding: 4px 10px;
      border-radius: 999px;
      background: ${accentBg};
      color: ${accentText};
    }
    .raga {
      font-size: 12px;
      color: ${muted};
      font-weight: 600;
    }
    .verse {
      font-size: 17px;
      font-weight: 600;
      line-height: 1.75;
      margin-bottom: 14px;
      white-space: pre-line;
    }
    .footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
      border-top: 1px solid ${border};
      padding-top: 10px;
      font-size: 12px;
      color: ${muted};
    }
    .cta {
      display: inline-block;
      text-decoration: none;
      font-weight: 700;
      color: ${isDark ? '#FEF08A' : '#92400E'};
    }
    .cta:hover { text-decoration: underline; }
  </style>
</head>
<body>
  <article class="card">
    <div class="top">
      <span class="badge">वृन्दोपनिषद् • आज का पावन पद</span>
      ${meta.ragName ? `<span class="raga">राग ${escapeXml(meta.ragName)}</span>` : ''}
    </div>
    <div class="verse">${escapeXml(meta.verseLines.join('\n'))}</div>
    <div class="footer">
      <span>— ${escapeXml(meta.author)} (${escapeXml(meta.granthaLabel)})</span>
      <a class="cta" href="${escapeXml(meta.canonicalUrl)}" target="_blank" rel="noopener">
        स्रोत: bhav.vrindopnishad.in पर पढ़ें →
      </a>
    </div>
  </article>
  <script>
    (function(){
      function sendHeight(){
        try {
          var h = document.documentElement.scrollHeight;
          window.parent.postMessage({ type: 'vrind-embed-resize', height: h }, '*');
        } catch(e){}
      }
      window.addEventListener('load', sendHeight);
      setTimeout(sendHeight, 120);
    })();
  </script>
</body>
</html>`;
}

export function renderEmbedScript(): string {
  return `(function(){
  var nodes = document.querySelectorAll('[data-vrind-pad]');
  for (var i = 0; i < nodes.length; i++) {
    var el = nodes[i];
    if (el.getAttribute('data-vrind-mounted') === '1') continue;
    el.setAttribute('data-vrind-mounted', '1');
    var pad = (el.getAttribute('data-vrind-pad') || 'daily').replace(/^\\/+|\\/+$/g, '');
    var theme = el.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    var src = pad === 'daily'
      ? 'https://bhav.vrindopnishad.in/embed/daily?theme=' + theme
      : 'https://bhav.vrindopnishad.in/embed/pad/' + encodeURIComponent(pad) + '?theme=' + theme;
    var iframe = document.createElement('iframe');
    iframe.src = src;
    iframe.title = 'Vrindopnishad Sacred Verse Widget';
    iframe.loading = 'lazy';
    iframe.style.width = '100%';
    iframe.style.minHeight = '230px';
    iframe.style.border = '0';
    iframe.style.borderRadius = '18px';
    iframe.style.overflow = 'hidden';
    iframe.setAttribute('scrolling', 'no');
    el.innerHTML = '';
    el.appendChild(iframe);
  }
  if (!window.__vrindEmbedListener) {
    window.__vrindEmbedListener = true;
    window.addEventListener('message', function(ev){
      if (!ev || !ev.data || ev.data.type !== 'vrind-embed-resize') return;
      var frames = document.querySelectorAll('iframe[src*="bhav.vrindopnishad.in/embed/"]');
      for (var j = 0; j < frames.length; j++) {
        if (frames[j].contentWindow === ev.source && ev.data.height > 120) {
          frames[j].style.height = (ev.data.height + 6) + 'px';
        }
      }
    });
  }
})();`;
}

export function handlePosterAndEmbedRequest(
  request: Request,
  ctx: PosterAndEmbedContext
): Response | null {
  const url = new URL(request.url);
  const p = url.pathname.replace(/\/+$/, '') || '/';

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return null;
  }

  if (p === '/embed.js') {
    return new Response(request.method === 'HEAD' ? null : renderEmbedScript(), {
      status: 200,
      headers: {
        'Content-Type': 'application/javascript; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=3600, s-maxage=86400',
      },
    });
  }

  if (p === '/embed/daily' || p.startsWith('/embed/pad/')) {
    const slug = p === '/embed/daily' ? 'daily' : p.slice('/embed/pad/'.length);
    const theme = url.searchParams.get('theme') === 'dark' ? 'dark' : 'light';
    const meta = resolvePadPosterMetadata(slug, ctx);
    if (!meta) {
      return new Response('Pad not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
    return new Response(request.method === 'HEAD' ? null : renderEmbedHtml(meta, theme), {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Security-Policy': 'frame-ancestors *',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=1800, s-maxage=21600',
      },
    });
  }

  if (
    p === '/poster/daily' ||
    p === '/poster/daily.svg' ||
    p.startsWith('/poster/pad/') ||
    p === '/api/verse-poster'
  ) {
    const slug =
      p === '/poster/daily' || p === '/poster/daily.svg'
        ? 'daily'
        : p === '/api/verse-poster'
          ? url.searchParams.get('slug') || 'daily'
          : p.slice('/poster/pad/'.length);

    const meta = resolvePadPosterMetadata(slug, ctx);
    if (!meta) {
      return new Response('Poster not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
    return new Response(request.method === 'HEAD' ? null : renderVersePosterSvg(meta), {
      status: 200,
      headers: {
        'Content-Type': 'image/svg+xml; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=86400, s-maxage=604800',
      },
    });
  }

  return null;
}
