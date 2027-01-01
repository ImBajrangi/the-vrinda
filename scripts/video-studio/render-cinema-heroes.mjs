#!/usr/bin/env node
/**
 * Cinema-Grade 16:9 Devotional Poster Compositor — ZERO dark curtains, ZERO boxed clutter!
 * Pairs bespoke Nano Banana 16:9 widescreen hero scenes with art-directed Devanagari typography
 * placed naturally inside each scene's planned negative space.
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
const ART_DIR = '/Users/sakhi/.gemini/antigravity/brain/b9929e35-e8ca-4cf7-9a47-b8bee6eff166';
const OUT_DIR = path.join(ROOT, 'scratch/production-videos/posters/cinema-heroes');
fs.mkdirSync(OUT_DIR, { recursive: true });

const ITEMS = [
  {
    out: '119-rasiya-aayo-dvar-khol-gori.jpg',
    bg: `${ART_DIR}/barsana_holi_hero_1798800776816.jpg`,
    html: (url) => `<!DOCTYPE html><html lang="hi"><head><meta charset="utf-8">
      <link href="https://fonts.googleapis.com/css2?family=Rozha+One&family=Laila:wght@500;600;700&display=swap" rel="stylesheet">
      <style>
        *{box-sizing:border-box;margin:0;padding:0}
        body{width:1280px;height:720px;overflow:hidden;background:#241216;font-family:'Laila',serif}
        .c{position:relative;width:1280px;height:720px}
        .bg{width:1280px;height:720px;object-fit:cover;display:block}
        .kicker{position:absolute;top:124px;right:68px;text-align:right;color:#FDE68A;font-size:21px;font-weight:700;letter-spacing:0.12em;text-shadow:0 4px 18px rgba(18,6,10,0.72)}
        .title{position:absolute;top:174px;right:64px;text-align:right;font-family:'Rozha One',serif;line-height:0.98}
        .l1{font-size:108px;color:#FFFDF8;text-shadow:0 12px 44px rgba(24,6,12,0.72)}
        .l2{font-size:94px;background:linear-gradient(180deg,#FEF9C3 0%,#FDE047 52%,#F59E0B 100%);-webkit-background-clip:text;-webkit-text-fill-color:transparent;filter:drop-shadow(0 10px 28px rgba(24,6,12,0.82))}
        .line{position:absolute;top:408px;right:68px;width:180px;height:2px;background:linear-gradient(270deg,#FDE047,rgba(253,224,71,0))}
        .sub{position:absolute;top:428px;right:68px;text-align:right;color:#FFF1E6;font-size:27px;font-weight:600;text-shadow:0 4px 20px rgba(20,6,10,0.78)}
        .meta{position:absolute;top:476px;right:68px;text-align:right;color:rgba(254,240,138,0.86);font-size:19px;font-weight:600;letter-spacing:0.08em}
        .brand{position:absolute;bottom:42px;right:68px;color:rgba(255,243,230,0.68);font-size:17px;letter-spacing:0.14em}
      </style></head><body><div class="c">
        <img class="bg" src="${url}"/>
        <div class="kicker">ब्रज होली रसिया · २०२७</div>
        <div class="title"><div class="l1">रसिया आयो</div><div class="l2">द्वार खोल गोरी</div></div>
        <div class="line"></div>
        <div class="sub">हीरा सखी जी · बरसाना लीला</div>
        <div class="meta">१२४ BPM · राग खमाज</div>
        <div class="brand">वृन्दोपनिषद् वाणी</div>
      </div></body></html>`,
  },
  {
    out: '122-saanchi-preeti-bhayi-ik-thaur.jpg',
    bg: `${ART_DIR}/vrindavan_yugal_sarkar_hero_1798800783911.jpg`,
    html: (url) => `<!DOCTYPE html><html lang="hi"><head><meta charset="utf-8">
      <link href="https://fonts.googleapis.com/css2?family=Rozha+One&family=Laila:wght@500;600;700&display=swap" rel="stylesheet">
      <style>
        *{box-sizing:border-box;margin:0;padding:0}
        body{width:1280px;height:720px;overflow:hidden;background:#081216;font-family:'Laila',serif}
        .c{position:relative;width:1280px;height:720px}
        .bg{width:1280px;height:720px;object-fit:cover;display:block}
        .soft-water{position:absolute;left:0;right:0;bottom:0;height:250px;background:linear-gradient(180deg,transparent 0%,rgba(6,14,18,0.48) 52%,rgba(4,10,14,0.82) 100%)}
        .wrap{position:absolute;left:0;right:0;bottom:34px;text-align:center}
        .t{font-family:'Rozha One',serif;font-size:94px;line-height:1.0;
          background:linear-gradient(180deg,#FFFDF5 0%,#FEF08A 58%,#D97706 100%);
          -webkit-background-clip:text;-webkit-text-fill-color:transparent;
          filter:drop-shadow(0 8px 26px rgba(0,0,0,0.92))}
        .div{display:inline-flex;align-items:center;gap:16px;width:440px;margin:8px auto 10px}
        .div span{flex:1;height:1px;background:linear-gradient(90deg,transparent,rgba(253,224,71,0.7),transparent)}
        .dia{width:7px;height:7px;transform:rotate(45deg);background:#FDE047;flex:none!important}
        .sub{color:#F0F9FF;font-size:24px;font-weight:600;letter-spacing:0.04em;text-shadow:0 4px 18px rgba(0,0,0,0.92)}
        .meta{color:rgba(254,240,138,0.84);font-size:17px;letter-spacing:0.14em;margin-top:4px}
      </style></head><body><div class="c">
        <img class="bg" src="${url}"/>
        <div class="soft-water"></div>
        <div class="wrap">
          <div class="t">साँची प्रीति भई इक ठौर</div>
          <div class="div"><span></span><span class="dia"></span><span></span></div>
          <div class="sub">श्री परमानन्ददास जी · परमानन्द सागर</div>
          <div class="meta">१२० BPM · राग यमन कल्याण · वृन्दोपनिषद् वाणी</div>
        </div>
      </div></body></html>`,
  },
  {
    out: '126-manmohan-jaaki-drishti-parat.jpg',
    bg: `${ART_DIR}/vrindavan_manmohan_hero_1798800780218.jpg`,
    html: (url) => `<!DOCTYPE html><html lang="hi"><head><meta charset="utf-8">
      <link href="https://fonts.googleapis.com/css2?family=Rozha+One&family=Laila:wght@500;600;700&display=swap" rel="stylesheet">
      <style>
        *{box-sizing:border-box;margin:0;padding:0}
        body{width:1280px;height:720px;overflow:hidden;background:#08101C;font-family:'Laila',serif}
        .c{position:relative;width:1280px;height:720px}
        .bg{width:1280px;height:720px;object-fit:cover;display:block}
        .kicker{position:absolute;top:140px;left:72px;color:rgba(186,230,253,0.9);font-size:21px;font-weight:700;letter-spacing:0.14em}
        .title{position:absolute;top:190px;left:68px;font-family:'Rozha One',serif;line-height:0.99}
        .l1{font-size:94px;color:#F8FAFC;text-shadow:0 10px 40px rgba(2,6,18,0.86)}
        .l2{font-size:108px;background:linear-gradient(180deg,#FEF9C3 0%,#FDE047 52%,#D97706 100%);-webkit-background-clip:text;-webkit-text-fill-color:transparent;filter:drop-shadow(0 12px 30px rgba(2,6,18,0.92))}
        .line{position:absolute;top:434px;left:72px;width:180px;height:2px;background:linear-gradient(90deg,#FDE047,transparent)}
        .sub{position:absolute;top:454px;left:72px;color:#E2E8F0;font-size:26px;font-weight:600;text-shadow:0 4px 18px rgba(0,0,0,0.85)}
        .meta{position:absolute;top:502px;left:72px;color:rgba(254,240,138,0.86);font-size:19px;font-weight:600;letter-spacing:0.08em}
        .brand{position:absolute;bottom:42px;left:72px;color:rgba(226,232,240,0.6);font-size:17px;letter-spacing:0.14em}
      </style></head><body><div class="c">
        <img class="bg" src="${url}"/>
        <div class="kicker">श्री नारायण स्वामी जी · ब्रज विहार</div>
        <div class="title"><div class="l1">मनमोहन जाकी</div><div class="l2">दृष्टि परत</div></div>
        <div class="line"></div>
        <div class="sub">युगल छद्म लीला · मूल रसिक वाणी</div>
        <div class="meta">११६ BPM · राग केदार</div>
        <div class="brand">वृन्दोपनिषद् वाणी</div>
      </div></body></html>`,
  },
  {
    out: '128-kaho-piya-kin-tohin-rasik-banayo.jpg',
    bg: `${ART_DIR}/kaho_piya_kin_rasik_banayo_hero_1798800784666.jpg`,
    html: (url) => `<!DOCTYPE html><html lang="hi"><head><meta charset="utf-8">
      <link href="https://fonts.googleapis.com/css2?family=Rozha+One&family=Laila:wght@500;600;700&display=swap" rel="stylesheet">
      <style>
        *{box-sizing:border-box;margin:0;padding:0}
        body{width:1280px;height:720px;overflow:hidden;background:#1A0A0C;font-family:'Laila',serif}
        .c{position:relative;width:1280px;height:720px}
        .bg{width:1280px;height:720px;object-fit:cover;display:block}
        .kicker{position:absolute;top:140px;left:72px;color:#FECDD3;font-size:21px;font-weight:700;letter-spacing:0.12em}
        .title{position:absolute;top:190px;left:68px;font-family:'Rozha One',serif;line-height:0.99}
        .l1{font-size:94px;color:#FFFDF8;text-shadow:0 10px 40px rgba(24,4,8,0.85)}
        .l2{font-size:108px;background:linear-gradient(180deg,#FFFBEB 0%,#FDE047 52%,#EA580C 100%);-webkit-background-clip:text;-webkit-text-fill-color:transparent;filter:drop-shadow(0 12px 30px rgba(24,4,8,0.92))}
        .line{position:absolute;top:434px;left:72px;width:180px;height:2px;background:linear-gradient(90deg,#FDE047,transparent)}
        .sub{position:absolute;top:454px;left:72px;color:#FFE4E6;font-size:26px;font-weight:600;text-shadow:0 4px 18px rgba(20,4,8,0.82)}
        .meta{position:absolute;top:502px;left:72px;color:rgba(254,240,138,0.86);font-size:19px;font-weight:600;letter-spacing:0.08em}
        .brand{position:absolute;bottom:42px;left:72px;color:rgba(255,228,230,0.62);font-size:17px;letter-spacing:0.14em}
      </style></head><body><div class="c">
        <img class="bg" src="${url}"/>
        <div class="kicker">प्रेम रस मदिरा · विरह माधुरी</div>
        <div class="title"><div class="l1">कहो पिय किन</div><div class="l2">रसिक बनायो</div></div>
        <div class="line"></div>
        <div class="sub">जगद्गुरु श्री कृपालु जी महाराज</div>
        <div class="meta">१२२ BPM · राग खमाज</div>
        <div class="brand">वृन्दोपनिषद् वाणी</div>
      </div></body></html>`,
  },
];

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
    for (const it of ITEMS) {
      await page.setContent(it.html(`http://127.0.0.1:${port}${it.bg}`), { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      const fp = path.join(OUT_DIR, it.out);
      await page.screenshot({ path: fp, type: 'jpeg', quality: 93 });
      outs.push(fp);
      console.log(`CINEMA_HERO -> ${it.out}`);
    }
  } finally {
    await browser.close();
    server.close();
  }
  const sheet = path.join(OUT_DIR, 'qa-4-cinema-upgrades.jpg');
  const inputs = outs.flatMap((f) => ['-i', f]);
  execFileSync('ffmpeg', [
    '-v', 'error', '-y', ...inputs,
    '-filter_complex', '[0:v]scale=640:360[a];[1:v]scale=640:360[b];[2:v]scale=640:360[c];[3:v]scale=640:360[d];[a][b]hstack=inputs=2[top];[c][d]hstack=inputs=2[bot];[top][bot]vstack=inputs=2[out]',
    '-map', '[out]', '-q:v', '2', sheet,
  ]);
  console.log('QA_SHEET ->', sheet);
}

main().catch((err) => { console.error(err); process.exit(1); });
