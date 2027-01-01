#!/usr/bin/env node
/**
 * Complete Album 19 (Braj Holi Sur Ras, #115-#121) Cinema Hero Compositor
 * + already-completed Album 20 showcase masters (#122, #126, #128).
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
const ART = '/Users/sakhi/.gemini/antigravity/brain/b9929e35-e8ca-4cf7-9a47-b8bee6eff166';
const OUT = path.join(ROOT, 'scratch/production-videos/posters/cinema-heroes');
fs.mkdirSync(OUT, { recursive: true });

const baseHtml = ({ bg, side, kicker, l1, l2, sub, meta, color1 = '#FFFDF8', g1 = '#FEF9C3', g2 = '#FDE047', g3 = '#F59E0B', kickColor = '#FDE68A', lineColor = '#FDE047', s1 = 94, s2 = 102, topOffset = 160, bottomWater = false }) => {
  if (bottomWater) {
    return `<!DOCTYPE html><html lang="hi"><head><meta charset="utf-8">
      <link href="https://fonts.googleapis.com/css2?family=Rozha+One&family=Laila:wght@500;600;700&display=swap" rel="stylesheet">
      <style>
        *{box-sizing:border-box;margin:0;padding:0}
        body{width:1280px;height:720px;overflow:hidden;background:#0d090a;font-family:'Laila',serif}
        .c{position:relative;width:1280px;height:720px}
        .bg{width:1280px;height:720px;object-fit:cover;display:block}
        .soft{position:absolute;left:0;right:0;bottom:0;height:260px;background:linear-gradient(180deg,transparent 0%,rgba(12,6,10,0.52) 52%,rgba(8,4,6,0.88) 100%)}
        .w{position:absolute;left:0;right:0;bottom:34px;text-align:center}
        .t{font-family:'Rozha One',serif;font-size:${s1}px;line-height:1.0;background:linear-gradient(180deg,${g1} 0%,${g2} 56%,${g3} 100%);-webkit-background-clip:text;-webkit-text-fill-color:transparent;filter:drop-shadow(0 10px 28px rgba(0,0,0,0.92))}
        .div{display:inline-flex;align-items:center;gap:16px;width:440px;margin:8px auto 10px}
        .div span{flex:1;height:1px;background:linear-gradient(90deg,transparent,rgba(253,224,71,0.72),transparent)}
        .dia{width:7px;height:7px;transform:rotate(45deg);background:${lineColor};flex:none!important}
        .sub{color:#FFF7ED;font-size:25px;font-weight:600;text-shadow:0 4px 18px rgba(0,0,0,0.92)}
        .meta{color:rgba(254,240,138,0.88);font-size:17px;letter-spacing:0.12em;margin-top:4px}
      </style></head><body><div class="c">
        <img class="bg" src="${bg}"/><div class="soft"></div>
        <div class="w"><div class="t">${l1} ${l2}</div><div class="div"><span></span><span class="dia"></span><span></span></div><div class="sub">${sub}</div><div class="meta">${meta} · वृन्दोपनिषद् वाणी</div></div>
      </div></body></html>`;
  }
  const isRight = side === 'right';
  const align = isRight ? 'right' : 'left';
  const pos = isRight ? 'right:64px;' : 'left:64px;';
  const lineGrad = isRight ? `linear-gradient(270deg,${lineColor},transparent)` : `linear-gradient(90deg,${lineColor},transparent)`;
  return `<!DOCTYPE html><html lang="hi"><head><meta charset="utf-8">
    <link href="https://fonts.googleapis.com/css2?family=Rozha+One&family=Laila:wght@500;600;700&display=swap" rel="stylesheet">
    <style>
      *{box-sizing:border-box;margin:0;padding:0}
      body{width:1280px;height:720px;overflow:hidden;background:#160B0F;font-family:'Laila',serif}
      .c{position:relative;width:1280px;height:720px}
      .bg{width:1280px;height:720px;object-fit:cover;display:block}
      .k{position:absolute;top:${topOffset - 46}px;${pos}text-align:${align};color:${kickColor};font-size:21px;font-weight:700;letter-spacing:0.12em;text-shadow:0 4px 18px rgba(0,0,0,0.76)}
      .t{position:absolute;top:${topOffset}px;${pos}text-align:${align};font-family:'Rozha One',serif;line-height:0.99}
      .l1{font-size:${s1}px;color:${color1};text-shadow:0 12px 42px rgba(0,0,0,0.82)}
      .l2{font-size:${s2}px;background:linear-gradient(180deg,${g1} 0%,${g2} 54%,${g3} 100%);-webkit-background-clip:text;-webkit-text-fill-color:transparent;filter:drop-shadow(0 12px 30px rgba(0,0,0,0.9))}
      .ln{position:absolute;top:${topOffset + s1 + s2 + 24}px;${pos}width:180px;height:2px;background:${lineGrad}}
      .s{position:absolute;top:${topOffset + s1 + s2 + 44}px;${pos}text-align:${align};color:#FFF1E6;font-size:25px;font-weight:600;text-shadow:0 4px 20px rgba(0,0,0,0.82)}
      .m{position:absolute;top:${topOffset + s1 + s2 + 90}px;${pos}text-align:${align};color:rgba(254,240,138,0.88);font-size:19px;font-weight:600;letter-spacing:0.08em}
      .b{position:absolute;bottom:38px;${pos}color:rgba(255,243,230,0.66);font-size:17px;letter-spacing:0.14em}
    </style></head><body><div class="c">
      <img class="bg" src="${bg}"/>
      <div class="k">${kicker}</div>
      <div class="t"><div class="l1">${l1}</div><div class="l2">${l2}</div></div>
      <div class="ln"></div>
      <div class="s">${sub}</div>
      <div class="m">${meta}</div>
      <div class="b">वृन्दोपनिषद् वाणी</div>
    </div></body></html>`;
};

const ALBUM_19 = [
  { out: '115-mere-nainan-men-daryo-hai-gulal.jpg', bg: `${ART}/braj_holi_mere_nainan_hero_1798808586892.jpg`, side: 'right', kicker: 'श्री चन्द्रसखी जी · होली रसिया', l1: 'मेरे नैनन में', l2: 'डार्यो गुलाल', sub: 'ब्रज होली सुर रस · २०२७', meta: '१२६ BPM · राग काफी-खमाज', kickColor: '#FBCFE8', g3: '#EC4899', s1: 92, s2: 96, topOffset: 174 },
  { out: '116-teri-hori-khelan-men-tona.jpg', bg: `${ART}/braj_holi_hero_1798808586236.jpg`, side: 'left', kicker: 'श्री चन्द्रसखी जी · श्याम सलोना', l1: 'तेरी होरी खेलन', l2: 'में टोना', sub: 'ब्रज होली सुर रस · २०२७', meta: '१२६ BPM · राग खमाज', kickColor: '#FED7AA', s1: 86, s2: 102, topOffset: 178 },
  { out: '117-chirjiyau-hori-ke-rasiya.jpg', bg: `${ART}/chirjiyau_hori_yugal_sarkar_hero_v2_1798808621657.jpg`, bottomWater: true, l1: 'चिरजियौ होरी', l2: 'के रसिया', sub: 'भारतेन्दु हरिश्चन्द्र · बरसाना होली रसिया', meta: '१२२ BPM · राग हमीर', s1: 88 },
  { out: '118-bani-aayo-re-rasiya-hori-ko.jpg', bg: `${ART}/bani_aayo_re_rasiya_hori_ko_hero_1798808586556.jpg`, side: 'right', kicker: 'पुरुषोत्तम जी · पारंपरिक रसिया', l1: 'बनि आयौ रे', l2: 'रसिया होरी कौ', sub: 'ब्रज होली सुर रस · २०२७', meta: '१२६ BPM · राग देश', s1: 90, s2: 92, topOffset: 178 },
  { out: '119-rasiya-aayo-dvar-khol-gori.jpg', bg: `${ART}/barsana_holi_hero_1798800776816.jpg`, side: 'right', kicker: 'ब्रज होली रसिया · २०२७', l1: 'रसिया आयो', l2: 'द्वार खोल गोरी', sub: 'हीरा सखी जी · बरसाना लीला', meta: '१२४ BPM · राग खमाज', s1: 98, s2: 92, topOffset: 174 },
  { out: '120-phagun-mein-rasiya-gharvari.jpg', bg: `${ART}/phagun_vrindavan_hero_1798808588840.jpg`, side: 'left', kicker: 'पारंपरिक ब्रज रसिया · फाल्गुन', l1: 'फागुन में', l2: 'रसिया घरवारी', sub: 'ब्रज होली सुर रस · २०२७', meta: '१२८ BPM · राग बिलावल', kickColor: '#FDE68A', s1: 96, s2: 88, topOffset: 174 },
  { out: '121-rasiya-hori-men-mere-lag-jayegi.jpg', bg: `${ART}/rasiya_hori_hero_1798808615557.jpg`, side: 'left', kicker: 'पारंपरिक ब्रज रसिया · दृग-बाण', l1: 'रसिया होरी में', l2: 'लग जायेगी', sub: 'ब्रज होली सुर रस · २०२७', meta: '१२८ BPM · राग खमाज', kickColor: '#FECDD3', g3: '#F97316', s1: 88, s2: 98, topOffset: 176 },
];

for (const it of ALBUM_19) {
  if (!fs.existsSync(it.bg)) throw new Error(`Missing bg: ${it.bg}`);
}

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const u = decodeURIComponent((req.url || '/').split('?')[0]);
      if (!fs.existsSync(u)) { res.writeHead(404); res.end('404'); return; }
      res.writeHead(200, { 'Content-Type': 'image/jpeg' });
      fs.createReadStream(u).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

async function main() {
  const { server, port } = await startServer();
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const outs = [];
  try {
    for (const it of ALBUM_19) {
      await page.setContent(baseHtml({ ...it, bg: `http://127.0.0.1:${port}${it.bg}` }), { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      const fp = path.join(OUT, it.out);
      await page.screenshot({ path: fp, type: 'jpeg', quality: 93 });
      outs.push(fp);
      console.log(`ALBUM19_CINEMA -> ${it.out}`);
    }
  } finally {
    await browser.close();
    server.close();
  }
  // 3x2 sheet for the 6 newly generated (#115, #116, #117, #118, #120, #121)
  const fresh = [outs[0], outs[1], outs[2], outs[3], outs[5], outs[6]];
  const sheet = path.join(OUT, 'qa-album-19-new-6.jpg');
  const inputs = fresh.flatMap((f) => ['-i', f]);
  execFileSync('ffmpeg', [
    '-v', 'error', '-y', ...inputs,
    '-filter_complex', '[0:v]scale=426:240[a];[1:v]scale=426:240[b];[2:v]scale=426:240[c];[3:v]scale=426:240[d];[4:v]scale=426:240[e];[5:v]scale=426:240[f];[a][b][c]hstack=inputs=3[top];[d][e][f]hstack=inputs=3[bot];[top][bot]vstack=inputs=2[out]',
    '-map', '[out]', '-q:v', '2', sheet,
  ]);
  console.log('ALBUM19_SHEET_READY ->', sheet);
}

main().catch((err) => { console.error(err); process.exit(1); });
