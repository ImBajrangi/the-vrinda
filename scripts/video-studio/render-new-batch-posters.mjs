#!/usr/bin/env node
/**
 * Fast 1280x720 YouTube Poster Renderer for Albums 19–20 (17 live) + Batches 21–37 (16 ready).
 * Zero duplicate background plates, zero sharp shadow edges, pure sacred editorial aesthetics.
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
const OUT_DIR = path.join(ROOT, 'scratch/production-videos/posters/albums-19-22');
fs.mkdirSync(OUT_DIR, { recursive: true });

const POSTERS = [
  // === ALBUM 19: Braj Holi Sur Ras (7 live tracks, #115-#121) ===
  { num: 115, slug: 'mere-nainan-men-daryo-hai-gulal', hi: 'मेरे नैनन में डार्यो है गुलाल', sub: 'श्री चन्द्रसखी जी · ब्रज होली रसिया', badge: '१२६ BPM · राग काफी-खमाज', album: 'ब्रज होली सुर रस', accent: '#F59E0B', plate: 'public/assets/albums/album-braj-holi-sur-ras.webp' },
  { num: 116, slug: 'teri-hori-khelan-men-tona', hi: 'तेरी होरी खेलन में टोना', sub: 'श्री चन्द्रसखी जी · श्याम सलोना होली', badge: '१२६ BPM · राग खमाज', album: 'ब्रज होली सुर रस', accent: '#FB923C', plate: 'public/assets/darshan/barsana-yugal-jhanki.webp' },
  { num: 117, slug: 'chirjiyau-hori-ke-rasiya', hi: 'चिरजियौ होरी के रसिया', sub: 'भारतेन्दु हरिश्चन्द्र · बरसाना रसिया', badge: '१२२ BPM · राग हमीर', album: 'ब्रज होली सुर रस', accent: '#FBBF24', plate: 'public/assets/darshan/barsana-kishori-ju.webp' },
  { num: 118, slug: 'bani-aayo-re-rasiya-hori-ko', hi: 'बनि आयौ रे रसिया होरी कौ', sub: 'पुरुषोत्तम जी · पारंपरिक ब्रज रसिया', badge: '१२६ BPM · राग देश', album: 'ब्रज होली सुर रस', accent: '#F97316', plate: 'public/assets/darshan/barsana-ladili-lal.webp' },
  { num: 119, slug: 'rasiya-aayo-dvar-khol-gori', hi: 'रसिया आयो द्वार खोल गोरी', sub: 'हीरा सखी जी · द्वार-लीला रसिया', badge: '१२४ BPM · राग खमाज', album: 'ब्रज होली सुर रस', accent: '#FBBF24', plate: 'public/assets/darshan/barsana-mahal-mandap.webp' },
  { num: 120, slug: 'phagun-mein-rasiya-gharvari', hi: 'फागुन में रसिया घरवारी', sub: 'पारंपरिक ब्रज रसिया · फाल्गुन उत्सव', badge: '१२८ BPM · राग बिलावल', album: 'ब्रज होली सुर रस', accent: '#FB7185', plate: 'public/assets/darshan/barsana-mandap-sewa.webp' },
  { num: 121, slug: 'rasiya-hori-men-mere-lag-jayegi', hi: 'रसिया होरी में मेरे लग जायेगी', sub: 'पारंपरिक ब्रज रसिया · दृग-बाण लीला', badge: '१२८ BPM · राग खमाज', album: 'ब्रज होली सुर रस', accent: '#F59E0B', plate: 'public/assets/darshan/barsana-radhavallabh-jhanki.webp' },

  // === ALBUM 20: Original Rasik Sudha (10 live tracks, #122-#131) ===
  { num: 122, slug: 'saanchi-preeti-bhayi-ik-thaur', hi: 'साँची प्रीति भई इक ठौर', sub: 'श्री परमानन्ददास जी · परमानन्द सागर', badge: '१२० BPM · राग यमन कल्याण', album: 'मूल रसिक सुधा', accent: '#FCD34D', plate: 'public/assets/albums/album-original-rasik-sudha.webp' },
  { num: 123, slug: 'aaj-bane-sakhi-nandkumar', hi: 'आज बने सखि नंदकुमार', sub: 'श्री परमानन्ददास जी · अष्टछाप हवेली संगीत', badge: '१२० BPM · राग कान्हरौ-बिलावल', album: 'मूल रसिक सुधा', accent: '#FDE047', plate: 'public/assets/darshan/radharaman-mayur-mukut.webp' },
  { num: 124, slug: 'adhar-lagay-ras-pyay-bansuri-bajay', hi: 'अधर लगाय रस प्याय बाँसुरी बजाय', sub: 'श्री रसखान जी · रसखान रत्नावली', badge: '१२४ BPM · राग देश', album: 'मूल रसिक सुधा', accent: '#F59E0B', plate: 'public/assets/darshan/radharaman-swarna-murali.webp' },
  { num: 125, slug: 'suniyai-sabaki-kahiye-na-kachhu', hi: 'सुनियै सबकी कहिये न कछु', sub: 'श्री रसखान जी · अनन्य प्रेम निष्ठा', badge: '११८ BPM · राग भूपाली', album: 'मूल रसिक सुधा', accent: '#FBBF24', plate: 'public/assets/darshan/radharaman-pitambar.webp' },
  { num: 126, slug: 'manmohan-jaaki-drishti-parat', hi: 'मनमोहन जाकी दृष्टि परत', sub: 'श्री नारायण स्वामी जी · ब्रज विहार', badge: '११६ BPM · राग केदार', album: 'मूल रसिक सुधा', accent: '#FDE68A', plate: 'public/assets/darshan/radharaman-neel-kamal.webp' },
  { num: 127, slug: 'jahi-lagan-lagi-ghanshyam-ki', hi: 'जाहि लगन लगे घनश्याम की', sub: 'श्री नारायण स्वामी जी · घनश्याम अनुराग', badge: '११६ BPM · राग सोरठ', album: 'मूल रसिक सुधा', accent: '#F59E0B', plate: 'public/assets/darshan/radharaman-neelamber-throne.webp' },
  { num: 128, slug: 'kaho-piya-kin-tohin-rasik-banayo', hi: 'कहो पिय किन तोहिं रसिक बनायो', sub: 'जगद्गुरु श्री कृपालु जी · प्रेम रस मदिरा', badge: '१२२ BPM · राग खमाज', album: 'मूल रसिक सुधा', accent: '#FCD34D', plate: 'public/assets/darshan/radharaman-kesar-shringar.webp' },
  { num: 129, slug: 'rasikan-ki-gati-rasikan-jaane', hi: 'रसिकन की गति रसिकन जाने', sub: 'जगद्गुरु श्री कृपालु जी · रसिया माधुरी', badge: '१२२ BPM · राग यमन कल्याण', album: 'मूल रसिक सुधा', accent: '#FBBF24', plate: 'public/assets/darshan/radharaman-yugal-mandap.webp' },
  { num: 130, slug: 'pyari-tere-vadan-kamal-ras-atakyau', hi: 'प्यारी तेरे वदन-कमल-रस अटक्यौ', sub: 'श्री हरिराम व्यास जी · व्यास वाणी', badge: '११८ BPM · राग बिहाग', album: 'मूल रसिक सुधा', accent: '#FDE047', plate: 'public/assets/darshan/radharaman-mukharavind.webp' },
  { num: 131, slug: 'subhag-suhaag-ko-chinaun', hi: 'सुभग सुहाग को चिनौं प्यारी', sub: 'श्री हरिराम व्यास जी · चरण-चिन्ह वन्दना', badge: '१२० BPM · राग यमन कल्याण', album: 'मूल रसिक सुधा', accent: '#F59E0B', plate: 'public/assets/darshan/radharaman-nupur-charan.webp' },

  // === UPCOMING ALBUMS 21–22 (16 mastered original tracks, #132-#147) ===
  { num: 132, slug: 'tum-meri-rakho-laaj-hari', hi: 'तुम मेरी राखो लाज हरी', sub: 'महाकवि सूरदास जी · सूर सागर', badge: '११४ BPM · राग भैरवी', album: 'सूर एवं मीरा भक्ति सुधा', accent: '#F59E0B', plate: 'public/assets/krishna/flute-at-sunrise.webp' },
  { num: 133, slug: 'preeti-ki-reeti-ko-paindo', hi: 'प्रीति की रीति को पैंडो', sub: 'महाकवि सूरदास जी · प्रेम-माधुरी', badge: '११८ BPM · राग यमन कल्याण', album: 'सूर एवं मीरा भक्ति सुधा', accent: '#FCD34D', plate: 'public/assets/krishna/golden-sunset.webp' },
  { num: 134, slug: 'haun-in-moran-ki-balihari', hi: 'हौं इन मोरन की बलिहारी', sub: 'महाकवि सूरदास जी · ब्रज विहार', badge: '१२० BPM · राग पहाड़ी', album: 'सूर एवं मीरा भक्ति सुधा', accent: '#FBBF24', plate: 'public/assets/darshan/radhavallabh-peacock.webp' },
  { num: 135, slug: 'khanjan-nain-surang-rasmaate', hi: 'खंजन नैन सुरंग रसमाते', sub: 'महाकवि सूरदास जी · रूप-माधुरी', badge: '११८ BPM · राग बिहाग', album: 'सूर एवं मीरा भक्ति सुधा', accent: '#FDE047', plate: 'public/assets/darshan/radharaman-tribhangi.webp' },
  { num: 136, slug: 'lochan-bhaye-syam-ke-chere', hi: 'लोचन भये स्याम के चेरे', sub: 'महाकवि सूरदास जी · नेत्र-माधुरी', badge: '१२२ BPM · राग देश', album: 'सूर एवं मीरा भक्ति सुधा', accent: '#F59E0B', plate: 'public/assets/darshan/radharaman-ratna-mukut.webp' },
  { num: 137, slug: 'shyam-tan-shyam-man', hi: 'स्याम तन स्याम मन हमारो धन', sub: 'महाकवि सूरदास जी · भ्रमरगीत सार', badge: '११८ BPM · राग यमन-बिहाग', album: 'सूर एवं मीरा भक्ति सुधा', accent: '#FBBF24', plate: 'public/assets/darshan/radharaman-neel-shringar.webp' },
  { num: 138, slug: 'nath-mohin-ab-ki-ber-ubaro', hi: 'नाथ मोहिं अब की बेर उबारो', sub: 'महाकवि सूरदास जी · विनय-पद', badge: '११६ BPM · राग भैरवी', album: 'सूर एवं मीरा भक्ति सुधा', accent: '#FDE68A', plate: 'public/assets/museum/real-aarti-flame.webp' },
  { num: 139, slug: 'man-re-shyam-son-kar-het', hi: 'मन रे श्याम सों कर हेत', sub: 'महाकवि सूरदास जी · नाम-महिमा', badge: '१२० BPM · राग भूपाली-देश', album: 'सूर एवं मीरा भक्ति सुधा', accent: '#F59E0B', plate: 'public/assets/temples/keshi-ghat.webp' },
  { num: 140, slug: 'ram-miln-ro-ghno-umavo', hi: 'राम मिलण रो घणो उमावो', sub: 'श्री मीराबाई · मीरा पदावली', badge: '११६ BPM · राग भैरवी', album: 'मीरा-रसखान भक्ति धारा', accent: '#FCD34D', plate: 'public/assets/temples/aarti-lamp.webp' },
  { num: 141, slug: 'bnsivara-aajyo-mhare-des', hi: 'बंसीवारा आज्यो म्हारे देस', sub: 'श्री मीराबाई · मीरा पदावली', badge: '१२२ BPM · राग माँड-खमाज', album: 'मीरा-रसखान भक्ति धारा', accent: '#FBBF24', plate: 'public/assets/darshan/radharaman-venu.webp' },
  { num: 142, slug: 'ya-braj-mein-kachhu-dekhyau-tona', hi: 'या ब्रज में कछु देख्यौ री टोना', sub: 'श्री मीराबाई · ब्रज अनुराग', badge: '१२४ BPM · राग खमाज', album: 'मीरा-रसखान भक्ति धारा', accent: '#F97316', plate: 'public/assets/temples/banke-bihari-gate.webp' },
  { num: 143, slug: 'kahan-jaye-go-rasiya-bhag', hi: 'कहाँ जाए गो रसिया भाग', sub: 'पारंपरिक ब्रज रसिया · बरसाना होली', badge: '१२८ BPM · राग खमाज-काफी', album: 'मीरा-रसखान भक्ति धारा', accent: '#FB7185', plate: 'public/assets/temples/barsana-radharani.webp' },
  { num: 144, slug: 'phagun-laagyau-sakhi-jab-ten', hi: 'फागुन लाग्यौ सखी जब तें', sub: 'श्री रसखान जी · रसखान रत्नावली', badge: '१२८ BPM · राग काफी-देश', album: 'मीरा-रसखान भक्ति धारा', accent: '#F59E0B', plate: 'public/assets/museum/real-museum-vermilion.webp' },
  { num: 145, slug: 'maakhan-chaakhan-haaro-raakhanhaaro', hi: 'माखन चाखन हारो है राखनहारो', sub: 'श्री रसखान जी · शरणागति सवैया', badge: '१२० BPM · राग भूपाली-यमन', album: 'मीरा-रसखान भक्ति धारा', accent: '#FDE047', plate: 'public/assets/museum/real-kusum-sarovar.webp' },
  { num: 146, slug: 'tanak-dadhi-ai-piva-jaiyo', hi: 'तनक दही ऐ पिवा जइयो', sub: 'श्री चन्द्रसखी जी · बरसाने वारी', badge: '१२६ BPM · राग खमाज-पहाड़ी', album: 'मीरा-रसखान भक्ति धारा', accent: '#FB923C', plate: 'public/assets/temples/radha-vallabh.webp' },
  { num: 147, slug: 'pyare-vrindavan-ke-rukh', hi: 'प्यारे वृन्दावन के रूख', sub: 'श्री हरिराम व्यास जी · व्यास वाणी', badge: '११८ BPM · राग यमन कल्याण', album: 'मीरा-रसखान भक्ति धारा', accent: '#A3E635', plate: 'public/assets/museum/real-museum-bower.webp' },
];

// Guarantee 100% unique artwork plates!
const seen = new Set();
for (const p of POSTERS) {
  if (seen.has(p.plate)) throw new Error(`Duplicate plate detected: ${p.plate}`);
  seen.add(p.plate);
  const abs = path.join(ROOT, p.plate);
  if (!fs.existsSync(abs)) throw new Error(`Missing plate on disk: ${abs}`);
}

const MIME = { '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.ttf': 'font/ttf', '.woff2': 'font/woff2' };
function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const u = decodeURIComponent((req.url || '/').split('?')[0]);
      const fp = path.join(ROOT, u.replace(/^\/+/, ''));
      if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end('404'); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream' });
      fs.createReadStream(fp).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

function buildHtml(p, port) {
  const plateUrl = `http://127.0.0.1:${port}/${p.plate}`;
  return `<!DOCTYPE html>
<html lang="hi">
<head>
<meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Laila:wght@600;700&family=Rozha+One&display=swap" rel="stylesheet">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 1280px; height: 720px; overflow: hidden; background: #140E09; font-family: 'Laila', 'Kohinoor Devanagari', serif; }
  .frame { position: relative; width: 1280px; height: 720px; overflow: hidden; }
  .bg {
    position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: center 35%;
    filter: saturate(1.06) contrast(1.04) brightness(0.92);
  }
  /* Soft feathered multi-stop scrims — ZERO hard edges */
  .scrim-left {
    position: absolute; inset: 0;
    background: linear-gradient(92deg,
      rgba(18,12,8,0.92) 0%,
      rgba(18,12,8,0.82) 32%,
      rgba(18,12,8,0.52) 56%,
      rgba(18,12,8,0.16) 78%,
      rgba(18,12,8,0.02) 100%);
  }
  .scrim-bottom {
    position: absolute; inset: 0;
    background: linear-gradient(0deg,
      rgba(14,9,5,0.88) 0%,
      rgba(14,9,5,0.44) 24%,
      rgba(14,9,5,0.08) 48%,
      rgba(14,9,5,0.0) 70%);
  }
  .scrim-radial {
    position: absolute; inset: 0;
    background: radial-gradient(ellipse 68% 72% at 78% 42%,
      rgba(255,214,120,0.06) 0%,
      rgba(255,214,120,0.0) 58%,
      rgba(14,9,5,0.38) 100%);
  }
  .inner-border {
    position: absolute; inset: 26px; border-radius: 26px;
    border: 1px solid rgba(254,240,138,0.22);
    pointer-events: none;
  }
  .content {
    position: absolute; left: 68px; bottom: 64px; right: 500px;
    display: flex; flex-direction: column; gap: 18px; align-items: flex-start;
  }
  .top-brand {
    position: absolute; top: 52px; left: 68px;
    display: flex; align-items: center; gap: 12px;
    color: rgba(255,248,232,0.88); font-size: 20px; font-weight: 600; letter-spacing: 0.04em;
  }
  .brand-dot {
    width: 10px; height: 10px; border-radius: 999px; background: ${p.accent};
  }
  .album-pill {
    display: inline-flex; align-items: center; gap: 10px;
    padding: 8px 20px; border-radius: 999px;
    background: rgba(255,248,230,0.12);
    border: 1px solid rgba(254,240,138,0.32);
    color: #FEF08A; font-size: 20px; font-weight: 700;
  }
  .title {
    font-family: 'Rozha One', 'Laila', serif;
    font-size: ${p.hi.length > 26 ? 62 : p.hi.length > 20 ? 70 : 78}px;
    line-height: 1.12;
    color: #FFFDF7;
    text-shadow: 0 6px 36px rgba(10,6,3,0.72), 0 2px 10px rgba(10,6,3,0.45);
    letter-spacing: 0.01em;
  }
  .sub {
    font-size: 26px; font-weight: 600; color: rgba(255,243,214,0.92);
    text-shadow: 0 4px 24px rgba(10,6,3,0.68);
  }
  .accent-line {
    width: 96px; height: 4px; border-radius: 999px; background: ${p.accent}; opacity: 0.92;
  }
  .meta-row {
    display: flex; align-items: center; gap: 14px; flex-wrap: wrap;
  }
  .badge {
    padding: 8px 22px; border-radius: 999px;
    background: #FEF08A; color: #1C140D;
    font-size: 19px; font-weight: 700;
  }
  .track-tag {
    padding: 8px 18px; border-radius: 999px;
    background: rgba(20,14,9,0.64); border: 1px solid rgba(255,245,220,0.22);
    color: rgba(255,248,232,0.9); font-size: 18px; font-weight: 600;
  }
  .right-art {
    position: absolute; right: 56px; top: 50%; transform: translateY(-50%);
    width: 396px; height: 396px; border-radius: 36px; padding: 12px;
    background: rgba(255,250,238,0.08);
    border: 1px solid rgba(254,240,138,0.28);
    box-shadow: 0 32px 90px rgba(0,0,0,0.52);
  }
  .right-art img {
    width: 100%; height: 100%; object-fit: cover; border-radius: 24px; display: block;
  }
</style>
</head>
<body>
  <div class="frame">
    <img class="bg" src="${plateUrl}" alt="" />
    <div class="scrim-left"></div>
    <div class="scrim-bottom"></div>
    <div class="scrim-radial"></div>
    <div class="inner-border"></div>

    <div class="top-brand">
      <span class="brand-dot"></span>
      <span>वृन्दोपनिषद् वाणी · Vrindopnishad Vaani</span>
    </div>

    <div class="right-art">
      <img src="${plateUrl}" alt="" />
    </div>

    <div class="content">
      <div class="album-pill">${p.album}</div>
      <div class="title">${p.hi}</div>
      <div class="accent-line"></div>
      <div class="sub">${p.sub}</div>
      <div class="meta-row">
        <span class="badge">${p.badge}</span>
        <span class="track-tag">मूल रसिक वाणी · #${p.num}</span>
      </div>
    </div>
  </div>
</body>
</html>`;
}

async function main() {
  const { server, port } = await startServer();
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const outFiles = [];
  try {
    for (const p of POSTERS) {
      await page.setContent(buildHtml(p, port), { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      const out = path.join(OUT_DIR, `${p.num}-${p.slug}.jpg`);
      await page.screenshot({ path: out, type: 'jpeg', quality: 92 });
      outFiles.push(out);
    }
  } finally {
    await browser.close();
    server.close();
  }
  console.log(`RENDERED ${outFiles.length}/33 UNIQUE POSTERS -> ${OUT_DIR}`);

  // Build 4x4 QA sheets (sheet 1: 115-130, sheet 2: 132-147)
  const mkSheet = (files, outName) => {
    const inputs = files.flatMap((f) => ['-i', f]);
    const scales = files.map((_, i) => `[${i}:v]scale=320:180[v${i}]`).join(';');
    const rows = [0, 1, 2, 3].map((r) => `[v${r*4}][v${r*4+1}][v${r*4+2}][v${r*4+3}]hstack=inputs=4[r${r}]`).join(';');
    const stack = `[r0][r1][r2][r3]vstack=inputs=4[out]`;
    execFileSync('ffmpeg', ['-v', 'error', '-y', ...inputs, '-filter_complex', `${scales};${rows};${stack}`, '-map', '[out]', '-q:v', '3', path.join(OUT_DIR, outName)]);
  };
  mkSheet(outFiles.slice(0, 16), 'qa-sheet-albums-19-20.jpg');
  mkSheet(outFiles.slice(17, 33), 'qa-sheet-albums-21-22.jpg');
  console.log('QA_SHEETS_READY');
}

main().catch((err) => { console.error(err); process.exit(1); });
