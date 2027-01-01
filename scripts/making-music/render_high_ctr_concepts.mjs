#!/usr/bin/env node
/**
 * High-CTR Cinema-Devotional Thumbnail Lab — 4 Bold, Zero-Pill, Mobile-Tested Concepts.
 *
 * Renders:
 *   1. concept_A_harivansh_1hr_monumental.webp (Giant depth numeral "1 HR" + glowing rim + close-up saint)
 *   2. concept_B_braj_holi_festival.webp       (Punchy marigold/rose phag energy + optical petal depth + "40 MIN")
 *   3. concept_C_radha_naam_diptych.webp       (High-contrast velvet-wine / luminous close-up darshan split)
 *   4. concept_D_ashtakam_golden_dawn.webp     (Bright warm temple dawn + giant "06" architectural numeral)
 *   5. mobile_feed_comparison.jpg              (Realistic 320px YouTube mobile feed test — OLD quiet vs NEW bold!)
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = '/Users/sakhi/Code/vrindopnisad';
const BG = path.join(ROOT, 'scratch/making-music/assets/backgrounds');
const PIN_BG = path.join(BG, 'pinterest');
const FLICKR = path.join(ROOT, 'scratch/making-music/assets/flickr-premanand/photos');
const SVG_ROOT = '/Users/sakhi/Downloads/naam_sab_kuch/svgs';
const LAILA = '/Users/sakhi/Downloads/naam_sab_kuch/code/horizontal_circle_loop/assets/Laila-Bold.ttf';
const FONTS_DIR = '/Users/sakhi/code/vrindopnisad-release-pack/.fonts';
const LOGO = '/Users/sakhi/Code/PosterMaking/assets/vrindopnishad-white-logo.png';
const OLD_THUMBS = '/Users/sakhi/Downloads/VAANI_GROWTH_WAVE_1/01_Long_Loop_Flagships/thumbnails';
const OUT = '/Users/sakhi/Downloads/VAANI_GROWTH_WAVE_1/04_High_CTR_Concepts';
fs.mkdirSync(OUT, { recursive: true });

const require = createRequire(import.meta.url);
const playwright = require(path.join(ROOT, 'node_modules/playwright'));

let fontCss = fs.readFileSync(path.join(FONTS_DIR, 'fonts_local.css'), 'utf8')
  .replace(/url\((['"]?)(?!data:)([^)'"]+)\1\)/g, (m, q, rel) => {
    const abs = path.resolve(FONTS_DIR, rel.split('?')[0].split('#')[0]);
    if (!fs.existsSync(abs)) return m;
    return `url(data:font/${path.extname(abs).slice(1)};base64,${fs.readFileSync(abs).toString('base64')})`;
  });
fontCss += `\n@font-face { font-family:'Laila'; src:url(data:font/ttf;base64,${fs.readFileSync(LAILA).toString('base64')}) format('truetype'); font-weight:700; }\n`;

const uri = (p) => `data:image/${path.extname(p).slice(1).toLowerCase() === 'jpg' ? 'jpeg' : path.extname(p).slice(1).toLowerCase()};base64,${fs.readFileSync(p).toString('base64')}`;

function goldSvg(rel, id, c1 = '#FFF8DE', c2 = '#F7C948', c3 = '#C77A12') {
  let raw = fs.readFileSync(path.join(SVG_ROOT, rel), 'utf8')
    .replace(/<\?xml[\s\S]*?\?>/i, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<metadata[\s\S]*?<\/metadata>/gi, '');
  const defs = `<defs><linearGradient id="${id}" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="${c1}"/><stop offset="48%" stop-color="${c2}"/><stop offset="100%" stop-color="${c3}"/></linearGradient></defs>`;
  raw = raw.replace(/(<svg[^>]*>)/i, `$1${defs}`).replace(/fill\s*=\s*"(?:#000000|#000|black)"/gi, `fill="url(#${id})"`);
  raw = raw.replace(/<svg\s+([^>]*?)width="[^"]*"\s*height="[^"]*"/i, '<svg $1');
  raw = raw.replace(/<svg\s+/i, '<svg style="width:100%;height:auto;display:block;overflow:visible;" ');
  return raw;
}

const logoUri = uri(LOGO);

const CONCEPTS = [
  {
    name: 'concept_A_harivansh_1hr_monumental',
    title: '1 Hour Nonstop Shri Harivansh Naam Sankirtan | Peace & Deep Sleep',
    html: `<!doctype html><html><head><meta charset="utf-8"><style>${fontCss}
      *{box-sizing:border-box;margin:0;padding:0}
      body{width:1920px;height:1080px;overflow:hidden;background:#1a0900;position:relative}
      .bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:28% 18%;transform:scale(1.14);transform-origin:28% 18%;filter:contrast(1.12) saturate(1.22) brightness(0.95)}
      .warm{position:absolute;inset:0;background:linear-gradient(95deg,rgba(26,9,0,0.06) 0%,rgba(26,9,0,0.12) 40%,rgba(34,11,0,0.78) 64%,rgba(22,6,0,0.96) 100%)}
      .glow{position:absolute;right:120px;top:-60px;width:980px;height:980px;background:radial-gradient(circle,rgba(255,176,46,0.34) 0%,rgba(224,96,12,0.12) 42%,rgba(0,0,0,0) 72%)}
      .giant{position:absolute;right:52px;top:36px;font-family:'Rozha One',serif;font-size:470px;line-height:0.86;letter-spacing:-0.02em;
        background:linear-gradient(180deg,rgba(255,244,200,0.98) 0%,rgba(247,191,56,0.92) 55%,rgba(199,112,14,0.40) 100%);
        -webkit-background-clip:text;-webkit-text-fill-color:transparent;filter:drop-shadow(0 18px 46px rgba(0,0,0,0.65))}
      .hrlbl{position:absolute;right:78px;top:400px;font-family:-apple-system,BlinkMacSystemFont,sans-serif;font-weight:900;font-size:108px;letter-spacing:0.12em;color:#FFF5D6;text-shadow:0 8px 30px rgba(0,0,0,0.85)}
      .svgwrap{position:absolute;right:70px;bottom:148px;width:820px;filter:drop-shadow(0 16px 40px rgba(0,0,0,0.85))}
      .hook{position:absolute;right:78px;bottom:64px;font-family:'Laila',serif;font-weight:700;font-size:66px;color:#FFE49A;letter-spacing:0;text-shadow:0 4px 12px rgba(0,0,0,0.96),0 14px 40px rgba(0,0,0,0.78)}
      .crest{position:absolute;left:50px;top:44px;width:54px;height:54px;opacity:0.9;filter:drop-shadow(0 6px 18px rgba(0,0,0,0.75))}
      .mala{position:absolute;left:-260px;top:-220px;width:1420px;height:1420px;border-radius:50%;border:2px dashed rgba(255,214,120,0.22);pointer-events:none}
    </style></head><body>
      <img class="bg" src="${uri(path.join(BG,'darshan-hq-07-55537389317.webp'))}"/>
      <div class="mala"></div>
      <div class="warm"></div>
      <div class="glow"></div>
      <div class="giant">1</div>
      <div class="hrlbl">HOUR</div>
      <div class="svgwrap">${goldSvg('shri_harivansh/5_gpt_flute_lotus.svg','gA')}</div>
      <div class="hook">अखण्ड संकीर्तन · गहरी शांति</div>
      <img class="crest" src="${logoUri}"/>
    </body></html>`,
  },
  {
    name: 'concept_B_braj_holi_festival',
    title: 'Nonstop Braj Holi & Rasiya Jukebox (39 Min) | आज बिरज में होरी रे रसिया',
    html: `<!doctype html><html><head><meta charset="utf-8"><style>${fontCss}
      *{box-sizing:border-box;margin:0;padding:0}
      body{width:1920px;height:1080px;overflow:hidden;background:#3a041a;position:relative}
      .bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:62% 18%;transform:scale(1.18);transform-origin:60% 22%;filter:contrast(1.12) saturate(1.28) brightness(0.98)}
      .phagL{position:absolute;inset:0;background:radial-gradient(ellipse 64% 96% at 14% 55%,rgba(128,8,52,0.92) 0%,rgba(92,4,36,0.72) 48%,rgba(0,0,0,0) 76%)}
      .bloom1{position:absolute;left:-120px;top:-120px;width:760px;height:760px;background:radial-gradient(circle,rgba(255,190,46,0.34) 0%,rgba(255,80,140,0.16) 44%,rgba(0,0,0,0) 72%)}
      .bloom2{position:absolute;right:-80px;bottom:-140px;width:680px;height:680px;background:radial-gradient(circle,rgba(255,64,132,0.38) 0%,rgba(0,0,0,0) 68%)}
      .kicker{position:absolute;left:78px;top:74px;font-family:-apple-system,BlinkMacSystemFont,sans-serif;font-weight:900;font-size:150px;line-height:0.9;letter-spacing:-0.02em;color:#FFD84D;text-shadow:0 10px 36px rgba(0,0,0,0.72)}
      .ksub{position:absolute;left:84px;top:224px;font-family:'Laila',serif;font-weight:700;font-size:58px;color:#FFF5E8;letter-spacing:0;text-shadow:0 6px 24px rgba(0,0,0,0.85)}
      .svgwrap{position:absolute;left:64px;bottom:178px;width:850px;filter:drop-shadow(0 16px 42px rgba(0,0,0,0.78))}
      .bot{position:absolute;left:84px;bottom:68px;font-family:'Laila',serif;font-weight:700;font-size:66px;color:#FFE97F;letter-spacing:0;text-shadow:0 4px 14px rgba(0,0,0,0.95),0 16px 42px rgba(0,0,0,0.75)}
      .petal{position:absolute;border-radius:50% 8% 50% 50%;filter:blur(2px);opacity:0.78}
      .crest{position:absolute;right:52px;top:44px;width:54px;height:54px;filter:drop-shadow(0 6px 18px rgba(0,0,0,0.75))}
    </style></head><body>
      <img class="bg" src="${uri(path.join(BG,'bg-radha-vallabh-laal.webp'))}"/>
      <div class="phagL"></div><div class="bloom1"></div><div class="bloom2"></div>
      <div class="petal" style="left:900px;top:160px;width:54px;height:54px;background:rgba(255,105,165,0.65);transform:rotate(25deg);filter:blur(5px)"></div>
      <div class="petal" style="left:1100px;top:760px;width:36px;height:36px;background:rgba(255,205,60,0.7);transform:rotate(140deg);filter:blur(3px)"></div>
      <div class="petal" style="left:760px;top:480px;width:44px;height:44px;background:rgba(255,75,130,0.55);transform:rotate(-35deg);filter:blur(6px)"></div>
      <div class="kicker">39 MIN</div>
      <div class="ksub">निरंतर ब्रज होली धमाल</div>
      <div class="svgwrap">${goldSvg('holi_rasiya/holi_rasiya_1.svg','gB','#FFF9DE','#FFE052','#F28C1B')}</div>
      <div class="bot">आज बिरज में होरी रे</div>
      <img class="crest" src="${logoUri}"/>
    </body></html>`,
  },
  {
    name: 'concept_C_radha_naam_diptych',
    title: 'Akhand Radha Naam Mahakirtan (30 Min) | अखण्ड श्री राधा नाम कीर्तन',
    html: `<!doctype html><html><head><meta charset="utf-8"><style>${fontCss}
      *{box-sizing:border-box;margin:0;padding:0}
      body{width:1920px;height:1080px;overflow:hidden;background:#0e0620;position:relative}
      .left{position:absolute;left:0;top:0;width:52%;height:100%;overflow:hidden}
      .left img{width:100%;height:100%;object-fit:cover;object-position:52% 24%;transform:scale(1.12);filter:contrast(1.08) saturate(1.18)}
      .right{position:absolute;right:0;top:0;width:58%;height:100%;overflow:hidden}
      .right img{width:100%;height:100%;object-fit:cover;object-position:50% 24%;transform:scale(1.16);filter:contrast(1.08) saturate(1.16)}
      .blend{position:absolute;left:42%;top:0;width:16%;height:100%;background:linear-gradient(90deg,rgba(14,6,32,0) 0%,rgba(28,8,44,0.88) 48%,rgba(14,6,32,0) 100%)}
      .fade{position:absolute;inset:0;background:linear-gradient(0deg,rgba(20,5,32,0.96) 0%,rgba(20,5,32,0.68) 32%,rgba(20,5,32,0.08) 62%,rgba(20,5,32,0.38) 100%)}
      .bar{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:2px;height:520px;background:linear-gradient(180deg,rgba(255,222,130,0),rgba(255,222,130,0.8),rgba(255,222,130,0))}
      .center{position:absolute;left:0;right:0;bottom:52px;display:flex;flex-direction:column;align-items:center;gap:6px}
      .svgwrap{width:860px;filter:drop-shadow(0 14px 40px rgba(0,0,0,0.95))}
      .hook{font-family:'Laila',serif;font-weight:700;font-size:64px;color:#FFF4D4;letter-spacing:0;text-shadow:0 4px 14px rgba(0,0,0,0.98),0 14px 40px rgba(0,0,0,0.8)}
      .topC{position:absolute;left:0;right:0;top:40px;text-align:center;font-family:-apple-system,BlinkMacSystemFont,sans-serif;font-weight:900;font-size:58px;letter-spacing:0.20em;color:#FFE48A;text-shadow:0 6px 26px rgba(0,0,0,0.95)}
      .crest{position:absolute;left:50px;top:40px;width:48px;height:48px;filter:drop-shadow(0 6px 18px rgba(0,0,0,0.8))}
    </style></head><body>
      <div class="left"><img src="${uri(path.join(BG,'darshan-hq-10-55613500097.webp'))}"/></div>
      <div class="right"><img src="${uri(path.join(BG,'darshan-hq-25-55560308220.webp'))}"/></div>
      <div class="blend"></div><div class="fade"></div><div class="bar"></div>
      <div class="topC">30 MIN NONSTOP</div>
      <div class="center">
        <div class="svgwrap">${goldSvg('jai_shri_radhe/jai_shri_radhe_1.svg','gC')}</div>
        <div class="hook">अखण्ड राधा नाम · मन की शांति</div>
      </div>
      <img class="crest" src="${logoUri}"/>
    </body></html>`,
  },
  {
    name: 'concept_D_ashtakam_golden_dawn',
    title: '6 Powerful Sanskrit Ashtakams & Stotras (23 Min) | युगलाष्टक · यमुनाष्टक · गोविन्दाष्टक',
    html: `<!doctype html><html><head><meta charset="utf-8"><style>${fontCss}
      *{box-sizing:border-box;margin:0;padding:0}
      body{width:1920px;height:1080px;overflow:hidden;background:#261103;position:relative}
      .bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:72% 24%;transform:scale(1.12);filter:brightness(1.02) contrast(1.10) saturate(1.22)}
      .sc{position:absolute;inset:0;background:linear-gradient(92deg,rgba(255,148,18,0.92) 0%,rgba(196,74,6,0.84) 36%,rgba(80,22,2,0.52) 56%,rgba(0,0,0,0) 76%)}
      .sun{position:absolute;left:220px;top:-160px;width:900px;height:900px;background:radial-gradient(circle,rgba(255,244,175,0.45) 0%,rgba(255,160,30,0.18) 44%,rgba(0,0,0,0) 72%)}
      .num{position:absolute;left:76px;top:36px;font-family:'Rozha One',serif;font-size:380px;line-height:0.86;color:#FFF8DE;text-shadow:0 16px 42px rgba(90,22,0,0.65)}
      .numlbl{position:absolute;left:308px;top:150px;font-family:'Laila',serif;font-weight:700;font-size:84px;line-height:1.05;color:#2E0C00;text-shadow:0 2px 14px rgba(255,236,170,0.45)}
      .svgwrap{position:absolute;left:72px;bottom:170px;width:780px;filter:drop-shadow(0 16px 38px rgba(48,10,0,0.75))}
      .hook{position:absolute;left:84px;bottom:68px;font-family:'Laila',serif;font-weight:700;font-size:60px;color:#FFF7E0;letter-spacing:0;text-shadow:0 4px 12px rgba(48,10,0,0.9),0 14px 36px rgba(48,10,0,0.7)}
      .crest{position:absolute;right:52px;top:44px;width:54px;height:54px;filter:drop-shadow(0 6px 18px rgba(0,0,0,0.7))}
    </style></head><body>
      <img class="bg" src="${uri(path.join(PIN_BG,'pin-sneh-bihari-yellow-floral.webp'))}"/>
      <div class="sc"></div><div class="sun"></div>
      <div class="num">6</div>
      <div class="numlbl">दिव्य<br>स्तोत्र</div>
      <div class="svgwrap">${goldSvg('ashtakam/ashtakam_1.svg','gD','#FFFFFF','#FFF0B8','#FFD043')}</div>
      <div class="hook">23 MIN · प्रातः स्मरण पाठ</div>
      <img class="crest" src="${logoUri}"/>
    </body></html>`,
  },
];

async function run() {
  const browser = await playwright.chromium.launch({ args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();

  const outPaths = {};
  for (const c of CONCEPTS) {
    await page.setContent(c.html, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const tmp = path.join(OUT, `${c.name}.png`);
    await page.screenshot({ path: tmp, type: 'png' });
    const webp = path.join(OUT, `${c.name}.webp`);
    const jpg = path.join(OUT, `${c.name}.jpg`);
    execFileSync('/opt/homebrew/bin/cwebp', ['-quiet', '-q', '89', tmp, '-o', webp]);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', tmp, '-q:v', '2', '-pix_fmt', 'yuvj420p', jpg]);
    fs.unlinkSync(tmp);
    outPaths[c.name] = webp;
    console.log(`✓ ${c.name}.webp`);
  }

  // Render realistic YouTube Mobile Feed Comparison (340px wide cards: Top row = OLD quiet, Bottom row = NEW high-CTR!)
  const oldPairs = [
    [path.join(OLD_THUMBS, '06_radhavallabh_harivansh_1hr.webp'), '1 Hour Nonstop Shri Harivansh'],
    [path.join(OLD_THUMBS, '03_braj_holi_jukebox_39m.webp'), 'Nonstop Braj Holi Jukebox'],
    [path.join(OLD_THUMBS, '02_akhand_radha_naam_30m.webp'), 'Akhand Radha Naam (30 Min)'],
    [path.join(OLD_THUMBS, '05_divya_ashtakam_23m.webp'), '6 Sanskrit Ashtakams (23 Min)'],
  ];
  const newPairs = CONCEPTS.map(c => [outPaths[c.name], c.title]);

  const card = ([src, ttl], badge) => `<div class="card">
    <div class="th"><img src="${uri(src)}"/><span class="dur">${badge}</span></div>
    <div class="meta"><div class="av">V</div><div><div class="t">${ttl}</div><div class="s">Vaani · वृन्दोपनिषद् · 1.4K views</div></div></div>
  </div>`;
  const durs = ['1:01:42', '39:35', '30:03', '22:43'];
  const feedHtml = `<!doctype html><html><head><meta charset="utf-8"><style>${fontCss}
    *{box-sizing:border-box;margin:0;padding:0}
    body{width:1520px;height:780px;background:#0f0f0f;color:#fff;font-family:-apple-system,BlinkMacSystemFont,sans-serif;padding:34px 40px}
    h2{font-size:20px;font-weight:700;letter-spacing:0.08em;color:#aaa;margin-bottom:14px;text-transform:uppercase}
    h2.new{color:#f5c84c;margin-top:28px}
    .row{display:grid;grid-template-columns:repeat(4,1fr);gap:22px}
    .card{display:flex;flex-direction:column;gap:10px}
    .th{position:relative;aspect-ratio:16/9;border-radius:12px;overflow:hidden;background:#222}
    .th img{width:100%;height:100%;object-fit:cover}
    .dur{position:absolute;right:8px;bottom:8px;background:rgba(0,0,0,0.84);padding:2px 6px;border-radius:4px;font-size:12px;font-weight:700}
    .meta{display:flex;gap:10px;align-items:flex-start}
    .av{width:32px;height:32px;border-radius:50%;background:#b9781a;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:14px;flex-shrink:0}
    .t{font-size:14px;font-weight:600;line-height:1.3;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
    .s{font-size:12px;color:#aaa;margin-top:3px}
  </style></head><body>
    <h2>Before · Quiet Desktop-First (Old)</h2>
    <div class="row">${oldPairs.map((p,i)=>card(p,durs[i])).join('')}</div>
    <h2 class="new">After · High-CTR Mobile-Tested Cinema (Zero Pills · Real Darshan)</h2>
    <div class="row">${newPairs.map((p,i)=>card(p,durs[i])).join('')}</div>
  </body></html>`;

  await page.setViewportSize({ width: 1520, height: 780 });
  await page.setContent(feedHtml, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  const ftmp = path.join(OUT, 'mobile_feed_comparison.png');
  await page.screenshot({ path: ftmp, type: 'png' });
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', ftmp, '-q:v', '2', '-pix_fmt', 'yuvj420p', path.join(OUT, 'mobile_feed_comparison.jpg')]);
  fs.unlinkSync(ftmp);
  console.log('✓ mobile_feed_comparison.jpg');

  await ctx.close();
  await browser.close();
}

run().catch(e => { console.error(e); process.exit(1); });
