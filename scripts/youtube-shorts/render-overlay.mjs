#!/usr/bin/env node
/**
 * Render a pixel-perfect 1080x1920 transparent PNG overlay for Vrindopnisad Vaani Shorts.
 * Supports 7 cloned visual layouts:
 *   - maroon | emerald | navy  (Variations 1-3: Sacred framed top-hook + bottom brand dock)
 *   - obsidian                 (Variations 4/6/10: Matte black letterbox + bold crisp headline above frame)
 *   - cinematic                (Variation 9: Zero clutter + tiny punchy centered hook)
 *   - story-bw                 (Variations 5/7: Minimal lower-third devotional lyric/title over dark vignette)
 *   - gold-heritage            (Variation 8: Centered glowing heritage title over warm golden montage)
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    if (k.startsWith('--')) {
      const key = k.slice(2);
      const val = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : 'true';
      args[key] = val;
    }
  }
  return args;
}

const FRAMED_THEMES = {
  maroon:  { bg: '#4A1814', bgDeep: '#2D0D0B', accent: '#F4C95D', bar: '#C99B3B', hairline: 'rgba(244,201,93,0.55)', text: '#FFFDF7', muted: 'rgba(255,248,232,0.78)' },
  emerald: { bg: '#0E4435', bgDeep: '#07271E', accent: '#F4C95D', bar: '#C99B3B', hairline: 'rgba(244,201,93,0.55)', text: '#FFFDF7', muted: 'rgba(255,248,232,0.78)' },
  navy:    { bg: '#122036', bgDeep: '#0A1220', accent: '#F4C95D', bar: '#C99B3B', hairline: 'rgba(244,201,93,0.55)', text: '#FFFDF7', muted: 'rgba(255,248,232,0.78)' },
};

function escHtml(s) {
  return String(s || '')
    .replace(/\\n/g, '\n')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const args = parseArgs(process.argv);
const outPath = path.resolve(args.out || 'overlay.png');
const splitDir = args['split-dir'] ? path.resolve(args['split-dir']) : null;
const themeName = (args.theme || 'maroon').toLowerCase();
const hookTop = args['hook-top'] || 'श्री राधा कृपा कटाक्ष';
const hookSub = args['hook-sub'] || '';
const badge = args.badge || 'दिव्य वाणी · वृन्दोपनिषद्';
const handle = args.handle || '@Vrindopnishad';
const logoPath = args.logo || '/Users/sakhi/Logos/WHITE-LOGO.png';

let logoDataUri = '';
if (fs.existsSync(logoPath)) {
  logoDataUri = `data:image/png;base64,${fs.readFileSync(logoPath).toString('base64')}`;
}

if (splitDir) {
  fs.mkdirSync(splitDir, { recursive: true });
  const isBw = themeName === 'story-bw';
  const titleColor = isBw ? '#FFFDF7' : '#FFF8E1';
  const glow = isBw
    ? '0 4px 22px rgba(0,0,0,0.88)'
    : '0 0 32px rgba(244,186,65,0.68), 0 6px 24px rgba(0,0,0,0.80)';
  const subColor = '#F4C95D';
  const head = `<meta charset="utf-8" />
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Laila:wght@500;600;700&family=Rozha+One&display=swap" rel="stylesheet">
    <style>*{box-sizing:border-box;margin:0;padding:0;}html,body{width:1080px;height:1920px;background:transparent;overflow:hidden;-webkit-font-smoothing:antialiased;}</style>`;
  const layers = [
    {
      file: 'layer_title.png',
      body: `<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:0 72px;padding-bottom:110px;text-align:center;font-family:'Rozha One','Laila',serif;font-size:80px;line-height:1.18;color:${titleColor};text-shadow:${glow};white-space:pre-line;">${escHtml(hookTop)}</div>`,
    },
    {
      file: 'layer_sub.png',
      body: `<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:0 84px;padding-top:118px;text-align:center;font-family:'Laila',sans-serif;font-size:34px;font-weight:600;line-height:1.3;color:${subColor};letter-spacing:0;text-shadow:0 3px 16px rgba(0,0,0,0.88);white-space:pre-line;">${escHtml(hookSub)}</div>`,
    },
    {
      file: 'layer_line.png',
      body: `<div style="position:absolute;left:280px;right:280px;top:966px;height:3px;border-radius:99px;background:linear-gradient(to right,transparent,#F4C95D 25%,#FFF4C2 50%,#F4C95D 75%,transparent);box-shadow:0 0 14px rgba(244,201,93,0.55);"></div>`,
    },
    {
      file: 'layer_wm.png',
      body: `<div style="position:absolute;top:178px;left:0;right:0;display:flex;align-items:center;justify-content:center;gap:12px;opacity:0.86;font-family:'Laila',sans-serif;">${logoDataUri ? `<img src="${logoDataUri}" style="width:36px;height:36px;object-fit:contain;filter:drop-shadow(0 2px 8px rgba(0,0,0,0.75));" />` : ''}<span style="font-size:24px;font-weight:600;color:#FFF8E1;letter-spacing:0;text-shadow:0 2px 12px rgba(0,0,0,0.88);">वृन्दोपनिषद् वाणी · ${escHtml(handle)}</span></div>`,
    },
    {
      file: 'layer_vignette.png',
      body: `<div style="position:absolute;inset:0;background:radial-gradient(circle at 50% 50%,transparent 42%,rgba(28,14,4,0.52) 100%),linear-gradient(to bottom,rgba(20,10,4,0.42) 0%,transparent 22%,transparent 74%,rgba(20,10,4,0.68) 100%);"></div>`,
    },
  ];
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
    for (const l of layers) {
      await page.setContent(`<!doctype html><html lang="hi"><head>${head}</head><body>${l.body}</body></html>`, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: path.join(splitDir, l.file), omitBackground: true });
    }
    console.log(`[render-overlay] SPLIT OK (${themeName}) -> ${splitDir}`);
  } finally {
    await browser.close();
  }
  process.exit(0);
}

const commonHead = `
<meta charset="utf-8" />
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Laila:wght@500;600;700&family=Rozha+One&display=swap" rel="stylesheet">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1080px; height: 1920px; background: transparent; overflow: hidden;
    font-family: 'Laila', 'Noto Sans Devanagari', sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .canvas { position: relative; width: 1080px; height: 1920px; background: transparent; }
</style>`;

let html = '';

if (themeName === 'obsidian') {
  // Variation 10 (Video-82586 clone): pure matte black top/bottom letterbox + bold hook right above frame
  html = `<!doctype html><html lang="hi"><head>${commonHead}<style>
    .top-band {
      position: absolute; top: 0; left: 0; right: 0; height: 660px;
      background: linear-gradient(to bottom, #060909 0%, #080C0C 88%, rgba(8,12,12,0) 100%);
      display: flex; flex-direction: column; align-items: center; justify-content: flex-end;
      padding: 60px 64px 56px; text-align: center;
    }
    .hook-main {
      font-size: 50px; font-weight: 700; line-height: 1.28; color: #FFFFFF;
      letter-spacing: 0.02em; text-transform: uppercase;
      text-shadow: 0 3px 16px rgba(0,0,0,0.65); white-space: pre-line;
    }
    .hook-sub { font-size: 32px; font-weight: 500; color: #F4C95D; margin-top: 12px; white-space: pre-line; }
    .bot-band {
      position: absolute; bottom: 0; left: 0; right: 0; height: 660px;
      background: linear-gradient(to top, #060909 0%, #080C0C 88%, rgba(8,12,12,0) 100%);
      display: flex; flex-direction: column; align-items: center; justify-content: flex-end;
      padding-bottom: 92px; gap: 14px;
    }
    .brand-row { display: flex; align-items: center; gap: 16px; opacity: 0.92; }
    .logo { width: 54px; height: 54px; object-fit: contain; }
    .brand-txt { font-size: 30px; font-weight: 600; color: #FFFDF7; }
    .handle { font-size: 22px; color: rgba(255,255,255,0.62); letter-spacing: 0.04em; }
  </style></head><body><div class="canvas">
    <div class="top-band">
      <div class="hook-main">${escHtml(hookTop)}</div>
      ${hookSub ? `<div class="hook-sub">${escHtml(hookSub)}</div>` : ''}
    </div>
    <div class="bot-band">
      <div class="brand-row">
        ${logoDataUri ? `<img class="logo" src="${logoDataUri}" alt="" />` : ''}
        <span class="brand-txt">वृन्दोपनिषद् वाणी</span>
      </div>
      <div class="handle">${escHtml(handle)}</div>
    </div>
  </div></body></html>`;
} else if (themeName === 'cinematic') {
  // Variation 9 (Video-75985 clone): minimal atmospheric vignette + single floating center line
  html = `<!doctype html><html lang="hi"><head>${commonHead}<style>
    .vignette {
      position: absolute; inset: 0;
      background: radial-gradient(circle at 50% 45%, transparent 35%, rgba(0,0,0,0.58) 100%);
    }
    .center-hook {
      position: absolute; left: 80px; right: 80px; top: 53%;
      transform: translateY(-50%); text-align: center;
      font-size: 46px; font-weight: 700; color: #FFFDF7; letter-spacing: 0.02em;
      text-shadow: 0 4px 24px rgba(0,0,0,0.85), 0 0 8px rgba(0,0,0,0.6);
      white-space: pre-line;
    }
    .wm {
      position: absolute; bottom: 84px; left: 0; right: 0;
      display: flex; align-items: center; justify-content: center; gap: 12px; opacity: 0.72;
    }
    .wm img { width: 38px; height: 38px; object-fit: contain; }
    .wm span { font-size: 24px; color: #FFFDF7; font-weight: 600; }
  </style></head><body><div class="canvas">
    <div class="vignette"></div>
    <div class="center-hook">${escHtml(hookTop)}</div>
    <div class="wm">${logoDataUri ? `<img src="${logoDataUri}" alt="" />` : ''}<span>वृन्दोपनिषद् वाणी</span></div>
  </div></body></html>`;
} else if (themeName === 'story-bw') {
  // Variations 5 & 7 (Video-52680 & Video-14885 clone): moody B&W/archival minimal lower-third
  html = `<!doctype html><html lang="hi"><head>${commonHead}<style>
    .bot-veil {
      position: absolute; bottom: 0; left: 0; right: 0; height: 760px;
      background: linear-gradient(to top, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.55) 45%, transparent 100%);
    }
    .top-wm {
      position: absolute; top: 76px; left: 64px;
      display: flex; align-items: center; gap: 12px; opacity: 0.75;
    }
    .top-wm img { width: 42px; height: 42px; object-fit: contain; }
    .top-wm span { font-size: 24px; color: #FFFDF7; font-weight: 600; letter-spacing: 0.04em; }
    .lower {
      position: absolute; bottom: 260px; left: 78px; right: 78px; text-align: left;
    }
    .line1 {
      font-size: 52px; font-weight: 600; color: #FFFDF7; line-height: 1.32;
      text-shadow: 0 3px 18px rgba(0,0,0,0.85); white-space: pre-line;
    }
    .line2 {
      font-size: 32px; font-weight: 500; color: rgba(244,201,93,0.92);
      margin-top: 10px; white-space: pre-line;
    }
    .handle { position: absolute; bottom: 96px; left: 78px; font-size: 23px; color: rgba(255,255,255,0.58); }
  </style></head><body><div class="canvas">
    <div class="bot-veil"></div>
    <div class="top-wm">${logoDataUri ? `<img src="${logoDataUri}" alt="" />` : ''}<span>वृन्दोपनिषद् वाणी</span></div>
    <div class="lower">
      <div class="line1">${escHtml(hookTop)}</div>
      ${hookSub ? `<div class="line2">${escHtml(hookSub)}</div>` : ''}
    </div>
    <div class="handle">${escHtml(handle)}</div>
  </div></body></html>`;
} else if (themeName === 'gold-heritage') {
  // Variation 8 (Video-63515 clone): warm golden edge vignette + glowing centered heritage title
  html = `<!doctype html><html lang="hi"><head>${commonHead}<style>
    .vignette {
      position: absolute; inset: 0;
      background:
        radial-gradient(circle at 50% 50%, transparent 42%, rgba(36, 18, 4, 0.58) 100%),
        linear-gradient(to bottom, rgba(28,14,4,0.45) 0%, transparent 22%, transparent 74%, rgba(28,14,4,0.68) 100%);
    }
    .title-wrap {
      position: absolute; inset: 0; display: flex; flex-direction: column;
      align-items: center; justify-content: center; padding: 0 72px; text-align: center;
    }
    .main-title {
      font-family: 'Rozha One', 'Laila', serif;
      font-size: 84px; line-height: 1.18; color: #FFF8E1;
      text-shadow: 0 0 28px rgba(244, 186, 65, 0.65), 0 6px 24px rgba(0, 0, 0, 0.78);
      white-space: pre-line;
    }
    .sub-title {
      font-size: 32px; font-weight: 600; color: #F4C95D; margin-top: 14px;
      letter-spacing: 0.06em; text-shadow: 0 3px 16px rgba(0,0,0,0.85);
      white-space: pre-line;
    }
    .bot-wm {
      position: absolute; bottom: 88px; left: 0; right: 0;
      display: flex; align-items: center; justify-content: center; gap: 14px; opacity: 0.88;
    }
    .bot-wm img { width: 44px; height: 44px; object-fit: contain; filter: drop-shadow(0 2px 8px rgba(0,0,0,0.7)); }
    .bot-wm span { font-size: 26px; color: #FFF8E1; font-weight: 600; text-shadow: 0 2px 10px rgba(0,0,0,0.8); }
  </style></head><body><div class="canvas">
    <div class="vignette"></div>
    <div class="title-wrap">
      <div class="main-title">${escHtml(hookTop)}</div>
      ${hookSub ? `<div class="sub-title">${escHtml(hookSub)}</div>` : ''}
    </div>
    <div class="bot-wm">${logoDataUri ? `<img src="${logoDataUri}" alt="" />` : ''}<span>वृन्दोपनिषद् वाणी · ${escHtml(handle)}</span></div>
  </div></body></html>`;
} else {
  // Variations 1-3 (maroon / emerald / navy)
  const t = FRAMED_THEMES[themeName] || FRAMED_THEMES.maroon;
  html = `<!doctype html><html lang="hi"><head>${commonHead}<style>
    .top-band {
      position: absolute; top: 0; left: 0; right: 0; height: 705px;
      background: linear-gradient(to bottom, ${t.bgDeep} 0%, ${t.bg} 78%, ${t.bg} 86%, rgba(0,0,0,0) 100%);
      display: flex; flex-direction: column; align-items: center; justify-content: flex-end;
      padding: 80px 64px 128px; text-align: center;
    }
    .badge {
      display: inline-flex; align-items: center; font-size: 23px; font-weight: 600;
      letter-spacing: 0.04em; color: ${t.muted}; margin-bottom: 24px;
      padding: 8px 24px; border-radius: 999px; border: 1px solid ${t.hairline};
      background: rgba(0,0,0,0.22);
    }
    .hook-top { font-size: 62px; font-weight: 700; line-height: 1.24; color: ${t.accent}; text-shadow: 0 4px 18px rgba(0,0,0,0.45); margin-bottom: 10px; }
    .hook-sub { font-size: 46px; font-weight: 600; line-height: 1.32; color: ${t.text}; white-space: pre-line; text-shadow: 0 4px 16px rgba(0,0,0,0.42); }
    .rule-top { position: absolute; top: 656px; left: 0; right: 0; height: 3px; background: linear-gradient(to right, transparent 4%, ${t.accent} 50%, transparent 96%); opacity: 0.72; }
    .rule-bot { position: absolute; bottom: 656px; left: 0; right: 0; height: 3px; background: linear-gradient(to right, transparent 4%, ${t.accent} 50%, transparent 96%); opacity: 0.72; }
    .bot-band {
      position: absolute; bottom: 0; left: 0; right: 0; height: 705px;
      background: linear-gradient(to top, ${t.bgDeep} 0%, ${t.bg} 78%, ${t.bg} 86%, rgba(0,0,0,0) 100%);
      display: flex; flex-direction: column; align-items: center; justify-content: flex-start;
      padding: 158px 60px 64px; text-align: center;
    }
    .brand-row { display: flex; align-items: center; justify-content: center; gap: 22px; margin-bottom: 14px; }
    .logo { width: 78px; height: 78px; object-fit: contain; filter: drop-shadow(0 3px 10px rgba(0,0,0,0.45)); }
    .brand-name { font-size: 46px; font-weight: 700; color: ${t.text}; line-height: 1.15; text-shadow: 0 3px 12px rgba(0,0,0,0.42); }
    .brand-sub { font-size: 28px; font-weight: 500; color: ${t.accent}; letter-spacing: 0.03em; margin-top: 2px; }
    .cta { font-size: 24px; font-weight: 500; color: ${t.muted}; margin-top: 6px; }
    .bottom-strip { position: absolute; bottom: 0; left: 0; right: 0; height: 14px; background: ${t.bar}; }
  </style></head><body><div class="canvas">
    <div class="top-band">
      <div class="badge">${escHtml(badge)}</div>
      <div class="hook-top">${escHtml(hookTop)}</div>
      <div class="hook-sub">${escHtml(hookSub || 'वृन्दोपनिषद् वाणी की ओर से\nदिव्य भजन व संकीर्तन')}</div>
    </div>
    <div class="rule-top"></div>
    <div class="rule-bot"></div>
    <div class="bot-band">
      <div class="brand-row">
        ${logoDataUri ? `<img class="logo" src="${logoDataUri}" alt="" />` : ''}
        <div style="text-align:left">
          <div class="brand-name">वृन्दोपनिषद् वाणी</div>
          <div class="brand-sub">${escHtml(handle)} · ॥ जय श्री राधावल्लभ लाल की जय ॥</div>
        </div>
      </div>
      <div class="cta">पूर्ण भजन व स्तोत्र सुनने के लिए चैनल से जुड़ें</div>
    </div>
    <div class="bottom-strip"></div>
  </div></body></html>`;
}

const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await page.setContent(html, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: outPath, omitBackground: true });
  console.log(`[render-overlay] OK (${themeName}) -> ${outPath}`);
} finally {
  await browser.close();
}
