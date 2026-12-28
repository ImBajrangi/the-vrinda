#!/usr/bin/env node
/**
 * Render 12 Ready-to-Use Upcoming Music Concept Posters (`u01..u12.jpg`)
 * showcasing the brand-new Batch-3 museum artworks across Vrindopnishad's clean,
 * zero-clutter, zero-clipping poster styles (Ram, Shiva, Jagannath, Bal Krishna, Radha, Gita).
 */

import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '../..');
const OUT_DIR = path.join(ROOT, 'scratch/production-videos/posters/upcoming');
fs.mkdirSync(OUT_DIR, { recursive: true });

const CONCEPTS = [
  { id: 'u01-ram-hanuman-grace', style: 'mehfil-shama', heroImage: 'scratch/production-videos/assets/pinterest-plates/pin-b3-ram-hanuman-divine-grace.webp', line1: 'श्री राम दरबार', line2: 'हनुमान स्तुति', sub: 'श्री रामचरितमानस • राग यमन' },
  { id: 'u02-mahadev-rudrashtakam', style: 'malhar-megh', heroImage: 'scratch/production-videos/assets/pinterest-plates/pin-b3-mahadev-snow-eye-4k.webp', line1: 'नमामीशमीशान', line2: 'रुद्राष्टकम्', sub: 'गोस्वामी तुलसीदास • राग भैरव' },
  { id: 'u03-makhan-chor-leela', style: 'nikunj-shringar', heroImage: 'scratch/production-videos/assets/pinterest-plates/pin-b3-makhan-chor-vermilion.webp', line1: 'माखन चोर', line2: 'नन्द किशोर', sub: 'अष्टछाप वात्सल्य • राग बिलावल' },
  { id: 'u04-sudarshan-gita-saar', style: 'mehfil-shama', heroImage: 'scratch/production-videos/assets/pinterest-plates/pin-b3-sudarshan-gold-oil-4k.webp', line1: 'यदा यदा हि धर्मस्य', line2: 'श्री कृष्ण वाणी', sub: 'श्रीमद्भगवद्गीता • दिव्य नाद' },
  { id: 'u05-shri-ram-kodanda', style: 'braj-pothi', heroImage: 'scratch/production-videos/assets/pinterest-plates/pin-b3-shri-ram-kodanda-ochre.webp', line1: 'रघुपति राघव', line2: 'श्री राम भजन', sub: 'अयोध्या पावन पद • राग पहाड़ी', inv: '॥ श्री सीतारामचन्द्राभ्यां नमः ॥' },
  { id: 'u06-bal-hanuman-chalisa', style: 'mehfil-shama', heroImage: 'scratch/production-videos/assets/pinterest-plates/pin-b3-bal-hanuman-prayer.webp', line1: 'जय हनुमान', line2: 'ज्ञान गुन सागर', sub: 'श्री हनुमान चालीसा • राग यमन' },
  { id: 'u07-sunlit-yashoda-gokul', style: 'braj-pothi', heroImage: 'scratch/production-videos/assets/pinterest-plates/pin-b3-sunlit-yashoda-bal-krishna.webp', line1: 'मैया यशोदा', line2: 'दुलारे कन्हाई', sub: 'गोकुल वात्सल्य रस • राग सारंग', inv: '॥ श्री गिरिराज धरण की जय ॥' },
  { id: 'u08-jagannath-puri-raat', style: 'malhar-megh', heroImage: 'scratch/production-videos/assets/pinterest-plates/pin-b3-jagannath-moonlit-shore.webp', line1: 'जय जगन्नाथ', line2: 'नीलाचल नाथ', sub: 'जगन्नाथ पुरी भजन • राग पहाड़ी' },
  { id: 'u09-radha-barsana-matki', style: 'braj-pothi', heroImage: 'scratch/production-videos/assets/pinterest-plates/pin-b3-radha-pink-matki-glow.webp', line1: 'बरसाने वाली', line2: 'श्री राधा रानी', sub: 'ब्रज रस धारा • राग कल्याण', inv: '॥ श्री राधावल्लभ लाल की जय ॥', rose: true },
  { id: 'u10-moon-boat-nikunj', style: 'nikunj-shringar', heroImage: 'scratch/production-videos/assets/pinterest-plates/pin-b3-moon-boat-nikunj-embrace.webp', line1: 'यमुना विहार', line2: 'निकुंज रास', sub: 'श्री वृन्दावन रसिक वाणी' },
  { id: 'u11-cosmic-vishwaroopa', style: 'malhar-megh', heroImage: 'scratch/production-videos/assets/pinterest-plates/pin-b3-cosmic-sudarshan-5k.webp', line1: 'विश्वरूप दर्शन', line2: 'श्री हरि स्तोत्र', sub: 'श्रीमद्भागवत महापुराण' },
  { id: 'u12-shiva-dhyana-kailash', style: 'braj-pothi', heroImage: 'scratch/production-videos/assets/pinterest-plates/pin-b3-shiva-ink-gold-dhyana.webp', line1: 'ॐ नमः शिवाय', line2: 'कैलाश ध्यान', sub: 'महादेव प्रातः स्तुति • राग भैरव', inv: '॥ ॐ नमः शिवाय ॥' },
];

const MIME = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg' };
function esc(s) { return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

function buildHtml(c, port) {
  const imgUrl = `http://127.0.0.1:${port}/${c.heroImage}`;
  const logoUrl = `http://127.0.0.1:${port}/scratch/production-videos/assets/vrindopnishad-white-logo.png`;
  const fontLinks = `<link rel="preconnect" href="https://fonts.googleapis.com"/><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin/><link href="https://fonts.googleapis.com/css2?family=Laila:wght@600;700&family=Noto+Serif+Devanagari:wght@700;800;900&display=swap" rel="stylesheet"/>`;

  if (c.style === 'braj-pothi') {
    const bgBase = c.rose ? '#FBE3EA' : '#FBF0D9';
    const veil = c.rose
      ? 'linear-gradient(90deg, rgba(251,222,232,0.97) 0%, rgba(253,234,240,0.88) 43%, rgba(253,234,240,0.16) 65%, rgba(253,234,240,0) 80%)'
      : 'linear-gradient(90deg, rgba(252,232,196,0.97) 0%, rgba(254,242,218,0.88) 43%, rgba(254,242,218,0.16) 65%, rgba(254,242,218,0) 80%)';
    const heroGrad = c.rose
      ? 'linear-gradient(180deg, #9D174D 0%, #BE123C 55%, #881337 100%)'
      : 'linear-gradient(180deg, #D9480F 0%, #B91C1C 62%, #7F1D1D 100%)';
    const subCol = c.rose ? '#3B0764' : '#3B110B';
    const accCol = c.rose ? '#9D174D' : '#9A3412';
    const toranCols = c.rose ? ['#BE185D', '#EA580C', '#6D28D9', '#D97706'] : ['#D97706', '#9D174D', '#0F766E', '#C2410C'];
    const toran = Array.from({ length: 18 }, (_, i) => `<path d="M${i*74+8},0 Q${i*74+26},30 ${i*74+44},0 Z" fill="${toranCols[i%4]}" opacity="0.90"/>`).join('');
    return `<!doctype html><html lang="hi"><head><meta charset="UTF-8"/>${fontLinks}<style>
      *{box-sizing:border-box;margin:0;padding:0;}html,body{width:1280px;height:720px;overflow:hidden;background:${bgBase};-webkit-font-smoothing:antialiased;}
      .c{position:relative;width:1280px;height:720px;overflow:hidden;}.bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 15%;filter:saturate(1.20) contrast(1.06);}
      .veil{position:absolute;inset:0;background:${veil};}.toran{position:absolute;top:0;left:0;width:1280px;height:32px;z-index:16;}
      .top-inv{position:absolute;top:26px;left:50%;transform:translateX(-50%);z-index:16;font-family:'Laila',serif;font-size:24px;font-weight:700;color:${subCol};text-shadow:0 1px 8px rgba(255,250,242,0.96);white-space:nowrap;}
      .seal{position:absolute;top:28px;right:26px;width:64px;height:64px;border-radius:50%;background:radial-gradient(circle,#C2410C 0%,#881337 100%);display:flex;align-items:center;justify-content:center;z-index:16;border:2px solid #FFFDF5;box-shadow:0 4px 14px rgba(100,24,18,0.38);}
      .seal img{width:40px;height:40px;object-fit:contain;}
      .stack{position:absolute;top:54%;transform:translateY(-50%);left:38px;width:690px;display:flex;flex-direction:column;align-items:center;text-align:center;z-index:12;}
      .h1{font-family:'Noto Serif Devanagari','Laila',serif;font-weight:900;font-size:${c.line1.length>12?92:108}px;line-height:1.24;background:${heroGrad};-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 3px 0 rgba(255,253,245,0.95)) drop-shadow(0 8px 16px rgba(124,25,18,0.22));padding:36px 28px 26px 28px;margin:-28px -28px -12px -28px;}
      .h2{font-family:'Laila',serif;font-weight:700;font-size:74px;line-height:1.22;color:${subCol};text-shadow:0 2px 0 rgba(255,252,245,0.95);margin-bottom:16px;}
      .sub{font-family:'Laila',serif;font-size:28px;font-weight:700;color:${accCol};text-shadow:0 1px 8px rgba(255,252,245,0.96);}
      .br{margin-top:4px;font-family:'Laila',serif;font-size:23px;font-weight:700;color:${subCol};opacity:0.92;}
    </style></head><body><div class="c"><img class="bg" src="${imgUrl}"/><div class="veil"></div><svg class="toran" viewBox="0 0 1280 32">${toran}</svg><div class="top-inv">${esc(c.inv)}</div><div class="seal"><img src="${logoUrl}"/></div><div class="stack"><div class="h1">${esc(c.line1)}</div><div class="h2">${esc(c.line2)}</div><div class="sub">॥ ${esc(c.sub)} ॥</div><div class="br">वृन्दोपनिषद् प्रस्तुति</div></div></div></body></html>`;
  }

  const theme = c.style === 'malhar-megh'
    ? { bg: '#051520', veil: 'linear-gradient(90deg, rgba(5,22,34,0.93) 0%, rgba(8,34,50,0.80) 44%, rgba(8,34,50,0.16) 67%, rgba(5,22,34,0) 82%)', glow: 'radial-gradient(ellipse 48% 54% at 28% 48%, rgba(251,191,36,0.20) 0%, rgba(56,189,248,0.08) 54%, rgba(0,0,0,0) 76%)', l2Grad: 'linear-gradient(180deg,#FFFDF2 0%,#FFE066 48%,#F59E0B 100%)', subCol: '#E0F2FE' }
    : c.style === 'nikunj-shringar'
      ? { bg: '#1C0913', veil: 'linear-gradient(90deg, rgba(30,9,19,0.94) 0%, rgba(48,15,30,0.80) 45%, rgba(48,15,30,0.16) 67%, rgba(30,9,19,0) 82%)', glow: 'radial-gradient(ellipse 48% 56% at 28% 50%, rgba(251,191,100,0.22) 0%, rgba(244,114,182,0.08) 54%, rgba(0,0,0,0) 76%)', l2Grad: 'linear-gradient(180deg,#FFFFFF 0%,#FFE694 46%,#F59E0B 100%)', subCol: '#FCE7F3' }
      : { bg: '#0F070B', veil: 'linear-gradient(90deg, rgba(14,6,10,0.95) 0%, rgba(24,10,16,0.84) 46%, rgba(24,10,16,0.18) 68%, rgba(14,6,10,0) 84%)', glow: 'radial-gradient(ellipse 46% 58% at 28% 52%, rgba(245,158,11,0.24) 0%, rgba(190,24,93,0.08) 52%, rgba(0,0,0,0) 76%)', l2Grad: 'linear-gradient(180deg,#FFFDF2 0%,#FDE08A 48%,#EA8C1E 100%)', subCol: '#FCE7F3' };

  return `<!doctype html><html lang="hi"><head><meta charset="UTF-8"/>${fontLinks}<style>
    *{box-sizing:border-box;margin:0;padding:0;}html,body{width:1280px;height:720px;overflow:hidden;background:${theme.bg};-webkit-font-smoothing:antialiased;}
    .c{position:relative;width:1280px;height:720px;overflow:hidden;}.bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 15%;filter:saturate(1.22) contrast(1.08) brightness(1.04);}
    .veil{position:absolute;inset:0;background:${theme.veil};}.glow{position:absolute;inset:0;background:${theme.glow};pointer-events:none;}
    .brand{position:absolute;top:24px;right:28px;display:flex;align-items:center;gap:10px;z-index:15;}
    .brand img{width:40px;height:40px;object-fit:contain;filter:drop-shadow(0 2px 8px rgba(0,0,0,0.9));}
    .brand span{font-family:'Laila',serif;font-size:22px;font-weight:700;letter-spacing:0.04em;color:#FFF8EB;text-shadow:0 2px 8px rgba(0,0,0,0.92);}
    .stack{position:absolute;top:51%;transform:translateY(-50%);left:40px;width:690px;display:flex;flex-direction:column;align-items:center;text-align:center;z-index:12;}
    .l1{font-family:'Laila','Noto Serif Devanagari',serif;font-weight:700;font-size:${c.line1.length>14?64:74}px;line-height:1.22;color:#FFFDF8;text-shadow:0 5px 18px rgba(0,0,0,0.95);}
    .l2{font-family:'Noto Serif Devanagari','Laila',serif;font-weight:900;font-size:${c.line2.length>14?92:114}px;line-height:1.24;background:${theme.l2Grad};-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 6px 12px rgba(0,0,0,0.96)) drop-shadow(0 0 28px rgba(245,158,11,0.48));padding:36px 28px 26px 28px;margin:-28px -28px -12px -28px;}
    .sub{margin-top:16px;font-family:'Laila',serif;font-size:29px;font-weight:700;color:${theme.subCol};text-shadow:0 3px 12px rgba(0,0,0,0.95);}
  </style></head><body><div class="c"><img class="bg" src="${imgUrl}"/><div class="veil"></div><div class="glow"></div><div class="brand"><img src="${logoUrl}"/><span>वृन्दोपनिषद्</span></div><div class="stack"><div class="l1">${esc(c.line1)}</div><div class="l2">${esc(c.line2)}</div><div class="sub">॥ ${esc(c.sub)} ॥</div></div></div></body></html>`;
}

const server = http.createServer((req, res) => {
  const u = decodeURIComponent((req.url || '/').split('?')[0]);
  const fp = path.join(ROOT, u);
  if (!fs.existsSync(fp)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream' });
  fs.createReadStream(fp).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const outs = [];
try {
  for (const c of CONCEPTS) {
    await page.setContent(buildHtml(c, port), { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    const outJpg = path.join(OUT_DIR, `${c.id}.jpg`);
    await page.screenshot({ path: outJpg, type: 'jpeg', quality: 92 });
    console.log(`UPCOMING_POSTER [${c.style.padEnd(15)}] ${c.id}.jpg`);
    outs.push(outJpg);
  }
} finally {
  await browser.close();
  server.close();
}

const inputs = [];
const filters = [];
outs.forEach((f, i) => {
  inputs.push('-i', f);
  filters.push(`[${i}:v]scale=640:360[v${i}]`);
});
const layout = outs.map((_, i) => `${(i % 4) * 640}_${Math.floor(i / 4) * 360}`).join('|');
filters.push(`${outs.map((_, i) => `[v${i}]`).join('')}xstack=inputs=${outs.length}:layout=${layout}[out]`);
const sheet = '/Users/sakhi/.gemini/antigravity/brain/693a7566-03f4-4b77-aae0-8b5093b8b9fe/upcoming-posters-qa.jpg';
execFileSync('ffmpeg', ['-v', 'error', '-y', ...inputs, '-filter_complex', filters.join(';'), '-map', '[out]', '-q:v', '3', sheet]);
console.log('UPCOMING_SHEET ->', sheet);
