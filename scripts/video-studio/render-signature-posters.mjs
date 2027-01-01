#!/usr/bin/env node
/**
 * Vrindopnishad Signature Poster Engine — 6 Bespoke, Art-Directed High-CTR Archetypes.
 * Zero cookie-cutter box templates, zero sharp shadow edges, pure museum-meets-YouTube editorial craft.
 *
 * Archetypes:
 *  A. gulal-festival   — Full-bleed warm Holi color burst, floating saffron/rose haze, massive asymmetric Devanagari
 *  B. imperial-cinema  — Centered widescreen theatrical poster, feathered obsidian vignette, metallic-gold masthead
 *  C. editorial-cream  — Warm parchment magazine split (#FAF4E8), deep espresso serif, vermilion seal, full-height bleed art
 *  D. midnight-vinyl   — Deep indigo/amber sleeve with feathered vinyl disc peeking out + crisp sunlit-gold headline
 *  E. arch-portal      — Mughal/Rajasthani scalloped arch cutout on warm terracotta linen field (Meera Bai signature)
 *  F. dual-tone-hero   — Full-bleed dramatic art, giant dual-tone cream + gold stacked headline, zero boxed clutter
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
const OUT_DIR = path.join(ROOT, 'scratch/production-videos/posters/signature-styles');
fs.mkdirSync(OUT_DIR, { recursive: true });

const SHOWCASE = [
  {
    id: 'A-gulal-festival-115',
    archetype: 'gulal-festival',
    tag: 'होली विशेष २०२७',
    titleLine1: 'मेरे नैनन में',
    titleLine2: 'डार्यो गुलाल',
    sub: 'श्री चन्द्रसखी जी · ब्रज होली रसिया',
    pill: '१२६ BPM · राग काफी-खमाज',
    plate: 'public/assets/albums/album-braj-holi-sur-ras.webp',
  },
  {
    id: 'B-imperial-cinema-123',
    archetype: 'imperial-cinema',
    tag: 'अष्टछाप हवेली संगीत',
    titleLine1: 'आज बने सखि',
    titleLine2: 'नंदकुमार',
    sub: 'श्री परमानन्ददास जी · परमानन्द सागर',
    pill: '१२० BPM · राग कान्हरौ-बिलावल',
    plate: 'public/assets/darshan/radharaman-mayur-mukut.webp',
  },
  {
    id: 'C-editorial-cream-147',
    archetype: 'editorial-cream',
    tag: 'व्यास वाणी · उत्तरार्द्ध',
    titleLine1: 'प्यारे वृन्दावन',
    titleLine2: 'के रूख',
    sub: 'जिनितर राधा-मोहन विहरत, देखत भाजत भूख',
    poet: 'श्री हरिराम व्यास जी',
    pill: '११८ BPM · राग यमन',
    seal: 'रास',
    plate: 'public/assets/albums/album-original-rasik-sudha.webp',
  },
  {
    id: 'D-midnight-vinyl-138',
    archetype: 'midnight-vinyl',
    tag: 'सूर सागर · विनय पद',
    titleLine1: 'नाथ मोहिं अब की',
    titleLine2: 'बेर उबारो',
    sub: 'महाकवि सूरदास जी · राग भैरवी',
    pill: '११६ BPM · रात्रि-संध्या भजन',
    plate: 'public/assets/albums/album-sur-bhakti-sudha.webp',
  },
  {
    id: 'E-arch-portal-141',
    archetype: 'arch-portal',
    tag: 'मीरा पदावली',
    titleLine1: 'बंसीवारा आज्यो',
    titleLine2: 'म्हारे देस',
    sub: 'श्री मीराबाई · राजस्थानी-ब्रज भक्ति',
    pill: '१२२ BPM · राग माँड-खमाज',
    plate: 'public/assets/albums/album-meera-raskhan-bhakti-dhara.webp',
  },
  {
    id: 'F-dual-tone-hero-145',
    archetype: 'dual-tone-hero',
    tag: 'रसखान रत्नावली · सवैया २८',
    titleLine1: 'माखन चाखन हारो',
    titleLine2: 'है राखनहारो',
    sub: 'श्री रसखान जी · शरणागति महाभजन',
    pill: '१२० BPM · राग भूपाली-यमन',
    plate: 'public/assets/museum/real-kusum-sarovar.webp',
  },
];

const MIME = { '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png' };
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

const FONT_HEAD = `<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Laila:wght@500;600;700&family=Rozha+One&family=Yatra+One&family=Tiro+Devanagari+Hindi:ital@0;1&display=swap" rel="stylesheet">`;

function renderArchetype(s, port) {
  const img = `http://127.0.0.1:${port}/${s.plate}`;

  if (s.archetype === 'gulal-festival') {
    // Full-bleed luminous Holi color-burst poster with floating translucent gulal clouds & bold diagonal rhythm
    return `<!DOCTYPE html><html lang="hi"><head><meta charset="utf-8">${FONT_HEAD}<style>
      *{box-sizing:border-box;margin:0;padding:0}
      body{width:1280px;height:720px;overflow:hidden;background:#3B0B18;font-family:'Laila',serif}
      .c{position:relative;width:1280px;height:720px;overflow:hidden}
      .bg{position:absolute;inset:-2%;width:104%;height:104%;object-fit:cover;object-position:65% 48%;filter:saturate(1.28) contrast(1.06) brightness(0.95)}
      .haze1{position:absolute;inset:0;background:radial-gradient(ellipse 64% 78% at 18% 82%,rgba(225,29,72,0.84) 0%,rgba(190,18,60,0.48) 38%,transparent 74%)}
      .haze2{position:absolute;inset:0;background:radial-gradient(ellipse 52% 60% at 6% 18%,rgba(245,158,11,0.72) 0%,rgba(234,88,12,0.34) 42%,transparent 72%)}
      .haze3{position:absolute;inset:0;background:radial-gradient(ellipse 46% 52% at 96% 14%,rgba(251,113,133,0.45) 0%,transparent 65%)}
      .scrim{position:absolute;inset:0;background:linear-gradient(100deg,rgba(46,7,18,0.88) 0%,rgba(68,12,28,0.58) 42%,rgba(46,7,18,0.12) 72%,rgba(46,7,18,0.0) 100%)}
      .petals{position:absolute;inset:0;background:
        radial-gradient(circle 14px at 56% 18%,rgba(254,240,138,0.55) 0%,transparent 100%),
        radial-gradient(circle 22px at 66% 74%,rgba(251,113,133,0.42) 0%,transparent 100%),
        radial-gradient(circle 10px at 48% 58%,rgba(253,224,71,0.6) 0%,transparent 100%),
        radial-gradient(circle 34px at 79% 22%,rgba(254,215,170,0.22) 0%,transparent 100%)}
      .top{position:absolute;top:44px;left:58px;display:flex;align-items:center;gap:14px}
      .holi-chip{background:#FEF08A;color:#4C0519;font-size:21px;font-weight:700;padding:8px 24px;border-radius:999px;letter-spacing:.02em}
      .brand{color:rgba(255,247,237,0.92);font-size:19px;font-weight:600;text-shadow:0 3px 18px rgba(0,0,0,0.45)}
      .main{position:absolute;left:58px;bottom:62px;max-width:760px;transform:rotate(-2deg);transform-origin:left bottom}
      .t1{font-family:'Yatra One','Rozha One',serif;font-size:102px;line-height:0.98;color:#FEF08A;text-shadow:0 10px 44px rgba(38,4,14,0.68),0 2px 0 rgba(136,19,55,0.45)}
      .t2{font-family:'Yatra One','Rozha One',serif;font-size:112px;line-height:1.02;color:#FFFFFF;text-shadow:0 12px 48px rgba(38,4,14,0.75),0 2px 0 rgba(136,19,55,0.45);margin-left:18px}
      .foot{margin-top:26px;display:flex;align-items:center;gap:18px;transform:rotate(2deg)}
      .sub{color:#FFF7ED;font-size:26px;font-weight:700;text-shadow:0 4px 24px rgba(30,5,12,0.72)}
      .pill{background:rgba(30,5,12,0.58);border:1.5px solid rgba(254,240,138,0.55);color:#FEF08A;padding:7px 20px;border-radius:999px;font-size:18px;font-weight:700}
    </style></head><body><div class="c">
      <img class="bg" src="${img}"/><div class="haze1"></div><div class="haze2"></div><div class="haze3"></div><div class="scrim"></div><div class="petals"></div>
      <div class="top"><span class="holi-chip">${s.tag}</span><span class="brand">वृन्दोपनिषद् वाणी</span></div>
      <div class="main">
        <div class="t1">${s.titleLine1}</div>
        <div class="t2">${s.titleLine2}</div>
        <div class="foot"><span class="sub">${s.sub}</span><span class="pill">${s.pill}</span></div>
      </div>
    </div></body></html>`;
  }

  if (s.archetype === 'imperial-cinema') {
    // Centered grand theatrical movie-poster composition — gold metallic serif + temple arch symmetry
    return `<!DOCTYPE html><html lang="hi"><head><meta charset="utf-8">${FONT_HEAD}<style>
      *{box-sizing:border-box;margin:0;padding:0}
      body{width:1280px;height:720px;overflow:hidden;background:#0C0805;font-family:'Tiro Devanagari Hindi',serif}
      .c{position:relative;width:1280px;height:720px;overflow:hidden}
      .bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center 28%;filter:saturate(1.08) contrast(1.08) brightness(0.84)}
      .vig{position:absolute;inset:0;background:radial-gradient(ellipse 68% 66% at 50% 34%,rgba(12,8,5,0.0) 0%,rgba(12,8,5,0.34) 55%,rgba(10,6,3,0.92) 100%)}
      .bot{position:absolute;inset:0;background:linear-gradient(0deg,rgba(10,6,3,0.96) 0%,rgba(10,6,3,0.78) 28%,rgba(10,6,3,0.28) 54%,rgba(10,6,3,0.12) 100%)}
      .hair{position:absolute;inset:22px;border:1px solid rgba(251,191,36,0.34);pointer-events:none}
      .hair2{position:absolute;inset:30px;border:1px solid rgba(251,191,36,0.16);pointer-events:none}
      .top{position:absolute;top:46px;left:0;right:0;text-align:center;color:#FDE68A;font-size:19px;letter-spacing:0.22em;font-family:'Laila',serif;font-weight:600;text-shadow:0 4px 24px rgba(0,0,0,0.85)}
      .center{position:absolute;left:80px;right:80px;bottom:48px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:12px}
      .eyebrow{color:rgba(254,243,199,0.86);font-size:21px;letter-spacing:0.16em;font-family:'Laila',serif}
      .t{font-family:'Rozha One',serif;font-size:96px;line-height:1.0;
        background:linear-gradient(180deg,#FFFBEB 0%,#FDE68A 42%,#D97706 100%);
        -webkit-background-clip:text;-webkit-text-fill-color:transparent;
        filter:drop-shadow(0 10px 30px rgba(0,0,0,0.88))}
      .rule{display:flex;align-items:center;gap:18px;width:480px;margin:6px 0}
      .rule span{flex:1;height:1px;background:linear-gradient(90deg,transparent,rgba(251,191,36,0.75),transparent)}
      .diamond{width:8px;height:8px;transform:rotate(45deg);background:#FDE047;flex:none!important}
      .credits{color:#F5E6C8;font-size:23px;font-family:'Laila',serif;font-weight:600;letter-spacing:0.04em}
      .meta{color:rgba(253,230,138,0.85);font-size:17px;letter-spacing:0.12em;font-family:'Laila',serif;margin-top:2px}
    </style></head><body><div class="c">
      <img class="bg" src="${img}"/><div class="vig"></div><div class="bot"></div><div class="hair"></div><div class="hair2"></div>
      <div class="top">वृन्दोपनिषद् वाणी प्रस्तुत · ${s.tag}</div>
      <div class="center">
        <div class="t">${s.titleLine1} ${s.titleLine2}</div>
        <div class="rule"><span></span><span class="diamond"></span><span></span></div>
        <div class="credits">${s.sub}</div>
        <div class="meta">${s.pill} · STUDIO MASTER</div>
      </div>
    </div></body></html>`;
  }

  if (s.archetype === 'editorial-cream') {
    // High-art Warm Porcelain / Parchment editorial magazine split (stands out DRAMATICALLY on dark YouTube feeds!)
    return `<!DOCTYPE html><html lang="hi"><head><meta charset="utf-8">${FONT_HEAD}<style>
      *{box-sizing:border-box;margin:0;padding:0}
      body{width:1280px;height:720px;overflow:hidden;background:#FAF3E3;font-family:'Laila',serif;color:#1F150E}
      .c{position:relative;width:1280px;height:720px;overflow:hidden;display:flex}
      .left{width:630px;height:720px;padding:52px 46px 52px 62px;display:flex;flex-direction:column;justify-content:space-between;background:#FAF3E3;position:relative;z-index:2}
      .right{position:absolute;right:0;top:0;width:710px;height:720px;z-index:1}
      .right img{width:100%;height:100%;object-fit:cover;object-position:center 40%}
      .blend{position:absolute;left:0;top:0;bottom:0;width:170px;background:linear-gradient(90deg,#FAF3E3 0%,rgba(250,243,227,0.82) 32%,rgba(250,243,227,0.0) 100%)}
      .kicker{display:flex;align-items:center;gap:14px;border-bottom:1.5px solid rgba(31,21,14,0.16);padding-bottom:16px}
      .ktag{font-size:18px;font-weight:700;color:#9A3412;letter-spacing:0.06em}
      .kdot{width:5px;height:5px;border-radius:999px;background:#9A3412}
      .kbrand{font-size:17px;color:#574536;font-weight:600}
      .hero{display:flex;flex-direction:column;gap:16px}
      .num{font-size:18px;color:#9A3412;font-weight:700;letter-spacing:0.18em}
      .t{font-family:'Rozha One',serif;font-size:88px;line-height:1.05;color:#1C120B}
      .t em{font-style:normal;color:#B45309}
      .quote{font-family:'Tiro Devanagari Hindi',serif;font-size:25px;line-height:1.42;color:#4B392B;border-left:4px solid #C2410C;padding-left:18px;margin-top:6px}
      .bot{display:flex;align-items:center;justify-content:space-between;border-top:1.5px solid rgba(31,21,14,0.16);padding-top:18px}
      .poet{font-size:22px;font-weight:700;color:#1F150E}
      .pill{font-size:16px;font-weight:700;color:#7C2D12;margin-top:2px}
      .seal{width:76px;height:76px;border-radius:999px;background:#B91C1C;color:#FEF3C7;display:flex;align-items:center;justify-content:center;font-family:'Rozha One',serif;font-size:30px;transform:rotate(-8deg);border:2px solid rgba(254,243,199,0.55)}
    </style></head><body><div class="c">
      <div class="right"><img src="${img}"/><div class="blend"></div></div>
      <div class="left">
        <div class="kicker"><span class="ktag">${s.tag}</span><span class="kdot"></span><span class="kbrand">वृन्दोपनिषद् संग्रह</span></div>
        <div class="hero">
          <div class="num">संस्करण · ०१</div>
          <div class="t">${s.titleLine1}<br/><em>${s.titleLine2}</em></div>
          <div class="quote">${s.sub}</div>
        </div>
        <div class="bot">
          <div><div class="poet">${s.poet}</div><div class="pill">${s.pill}</div></div>
          <div class="seal">${s.seal}</div>
        </div>
      </div>
    </div></body></html>`;
  }

  if (s.archetype === 'midnight-vinyl') {
    // Tactile deep-indigo/amber record-sleeve poster with feathered vinyl disc peeking out
    return `<!DOCTYPE html><html lang="hi"><head><meta charset="utf-8">${FONT_HEAD}<style>
      *{box-sizing:border-box;margin:0;padding:0}
      body{width:1280px;height:720px;overflow:hidden;background:#0D1520;font-family:'Laila',serif}
      .c{position:relative;width:1280px;height:720px;overflow:hidden;background:radial-gradient(ellipse 80% 90% at 72% 50%,#1E2F42 0%,#101A28 54%,#090E16 100%)}
      .glow{position:absolute;right:120px;top:60px;width:620px;height:620px;border-radius:999px;background:radial-gradient(circle,rgba(245,158,11,0.28) 0%,rgba(217,119,6,0.08) 48%,transparent 72%)}
      /* Vinyl disc peeking right behind matte sleeve */
      .disc{position:absolute;right:68px;top:92px;width:536px;height:536px;border-radius:999px;
        background:
          radial-gradient(circle,#D97706 0%,#92400E 17%,transparent 17.5%),
          radial-gradient(circle,#090E16 0%,#090E16 4%,transparent 4.5%),
          repeating-radial-gradient(circle,#141B24 0px,#141B24 3px,#1C2530 4px,#111822 6px);
        box-shadow:0 36px 96px rgba(0,0,0,0.72)}
      .disc::after{content:'';position:absolute;inset:0;border-radius:999px;background:conic-gradient(from 40deg,transparent 0deg,rgba(254,240,138,0.12) 28deg,transparent 58deg,transparent 180deg,rgba(254,240,138,0.1) 212deg,transparent 240deg)}
      .sleeve{position:absolute;right:238px;top:96px;width:528px;height:528px;border-radius:22px;overflow:hidden;box-shadow:0 36px 100px rgba(0,0,0,0.78);border:1px solid rgba(254,240,138,0.22)}
      .sleeve img{width:100%;height:100%;object-fit:cover}
      .left{position:absolute;left:58px;top:58px;bottom:58px;width:440px;display:flex;flex-direction:column;justify-content:space-between;z-index:4}
      .tag{display:inline-flex;align-items:center;gap:10px;color:#FDE68A;font-size:19px;font-weight:700;letter-spacing:0.06em}
      .bar{width:34px;height:3px;background:#F59E0B;border-radius:999px}
      .t{font-family:'Rozha One',serif;font-size:74px;line-height:1.08;color:#FFFDF7;text-shadow:0 8px 34px rgba(0,0,0,0.58)}
      .t span{color:#FBBF24;display:block}
      .meta{display:flex;flex-direction:column;gap:12px}
      .sub{color:rgba(241,245,249,0.88);font-size:23px;font-weight:600}
      .pill{align-self:flex-start;background:rgba(254,240,138,0.14);border:1px solid rgba(254,240,138,0.44);color:#FEF08A;padding:7px 20px;border-radius:999px;font-size:17px;font-weight:700}
      .brand{color:rgba(226,232,240,0.68);font-size:16px;letter-spacing:0.1em}
    </style></head><body><div class="c">
      <div class="glow"></div>
      <div class="disc"></div>
      <div class="sleeve"><img src="${img}"/></div>
      <div class="left">
        <div>
          <div class="tag"><span class="bar"></span>${s.tag}</div>
          <div style="margin-top:26px" class="t">${s.titleLine1}<span>${s.titleLine2}</span></div>
        </div>
        <div class="meta">
          <div class="sub">${s.sub}</div>
          <span class="pill">${s.pill}</span>
          <div class="brand">VRINDOPNISHAD VAANI · VINYL EDITION</div>
        </div>
      </div>
    </div></body></html>`;
  }

  if (s.archetype === 'arch-portal') {
    // Rajasthani sandstone arch portal framing sacred artwork on warm terracotta-ochre linen canvas
    return `<!DOCTYPE html><html lang="hi"><head><meta charset="utf-8">${FONT_HEAD}<style>
      *{box-sizing:border-box;margin:0;padding:0}
      body{width:1280px;height:720px;overflow:hidden;background:#6F2217;font-family:'Laila',serif}
      .c{position:relative;width:1280px;height:720px;overflow:hidden;background:radial-gradient(ellipse 85% 95% at 24% 38%,#9A3412 0%,#6F2217 52%,#3E120C 100%)}
      .arch-wrap{position:absolute;right:78px;bottom:0;width:540px;height:664px;border-radius:270px 270px 0 0;padding:16px 16px 0 16px;background:linear-gradient(180deg,#FDE68A 0%,#D97706 48%,#92400E 100%);box-shadow:0 28px 96px rgba(24,6,3,0.62)}
      .arch-inner{width:100%;height:100%;border-radius:254px 254px 0 0;overflow:hidden;background:#2A0C08}
      .arch-inner img{width:100%;height:100%;object-fit:cover;object-position:center 46%}
      .ornament{position:absolute;inset:24px;border:1px solid rgba(254,240,138,0.22);border-radius:16px;pointer-events:none}
      .left{position:absolute;left:70px;top:68px;bottom:68px;width:540px;display:flex;flex-direction:column;justify-content:space-between}
      .eyebrow{display:inline-flex;align-items:center;gap:12px;color:#FEF08A;font-size:21px;font-weight:700;letter-spacing:0.08em}
      .lotus{width:12px;height:12px;transform:rotate(45deg);border:2px solid #FEF08A}
      .t{font-family:'Rozha One',serif;font-size:88px;line-height:1.06;color:#FFFDF5;text-shadow:0 8px 34px rgba(32,7,3,0.52)}
      .t .hl{color:#FDE047;display:block}
      .rule{width:110px;height:4px;border-radius:999px;background:#FDE047;margin:22px 0 18px}
      .sub{color:#FFEDD5;font-size:26px;font-weight:600}
      .pill{display:inline-block;margin-top:20px;background:#FEF08A;color:#450A0A;font-size:19px;font-weight:700;padding:8px 22px;border-radius:999px}
      .brand{color:rgba(254,243,199,0.78);font-size:18px;letter-spacing:0.08em}
    </style></head><body><div class="c">
      <div class="ornament"></div>
      <div class="arch-wrap"><div class="arch-inner"><img src="${img}"/></div></div>
      <div class="left">
        <div class="eyebrow"><span class="lotus"></span>${s.tag}</div>
        <div>
          <div class="t">${s.titleLine1}<span class="hl">${s.titleLine2}</span></div>
          <div class="rule"></div>
          <div class="sub">${s.sub}</div>
          <span class="pill">${s.pill}</span>
        </div>
        <div class="brand">वृन्दोपनिषद् वाणी · Vrindopnishad Vaani</div>
      </div>
    </div></body></html>`;
  }

  // F: dual-tone-hero — massive clean edge-to-edge art with giant dual-tone cream + sunlit gold typography
  return `<!DOCTYPE html><html lang="hi"><head><meta charset="utf-8">${FONT_HEAD}<style>
    *{box-sizing:border-box;margin:0;padding:0}
    body{width:1280px;height:720px;overflow:hidden;background:#12100C;font-family:'Laila',serif}
    .c{position:relative;width:1280px;height:720px;overflow:hidden}
    .bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center 40%;filter:contrast(1.06) saturate(1.1) brightness(0.92)}
    .grad{position:absolute;inset:0;background:linear-gradient(180deg,rgba(16,12,8,0.42) 0%,rgba(16,12,8,0.12) 34%,rgba(16,12,8,0.68) 68%,rgba(12,9,6,0.94) 100%)}
    .top{position:absolute;top:44px;left:60px;right:60px;display:flex;justify-content:space-between;align-items:center}
    .t-pill{background:rgba(16,12,8,0.58);border:1.5px solid rgba(254,240,138,0.52);color:#FEF08A;padding:8px 22px;border-radius:999px;font-size:19px;font-weight:700}
    .brand{color:#FFFBEB;font-size:20px;font-weight:600;text-shadow:0 3px 16px rgba(0,0,0,0.72)}
    .hero{position:absolute;left:60px;right:60px;bottom:52px}
    .line1{font-family:'Rozha One',serif;font-size:108px;line-height:0.98;color:#FFFFFF;text-shadow:0 12px 44px rgba(0,0,0,0.76)}
    .line2{font-family:'Rozha One',serif;font-size:116px;line-height:1.02;color:#FEF08A;text-shadow:0 12px 44px rgba(0,0,0,0.78)}
    .row{display:flex;align-items:center;justify-content:space-between;margin-top:18px;border-top:1px solid rgba(254,240,138,0.34);padding-top:16px}
    .sub{color:#FFF7ED;font-size:26px;font-weight:600}
    .meta{background:#FEF08A;color:#1C140D;font-size:19px;font-weight:700;padding:7px 22px;border-radius:999px}
  </style></head><body><div class="c">
    <img class="bg" src="${img}"/><div class="grad"></div>
    <div class="top"><span class="t-pill">${s.tag}</span><span class="brand">वृन्दोपनिषद् वाणी</span></div>
    <div class="hero">
      <div class="line1">${s.titleLine1}</div>
      <div class="line2">${s.titleLine2}</div>
      <div class="row"><span class="sub">${s.sub}</span><span class="meta">${s.pill}</span></div>
    </div>
  </div></body></html>`;
}

async function main() {
  const { server, port } = await startServer();
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const outs = [];
  try {
    for (const s of SHOWCASE) {
      await page.setContent(renderArchetype(s, port), { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      const fp = path.join(OUT_DIR, `${s.id}.jpg`);
      await page.screenshot({ path: fp, type: 'jpeg', quality: 93 });
      outs.push(fp);
      console.log(`SIGNATURE -> ${s.id}.jpg`);
    }
  } finally {
    await browser.close();
    server.close();
  }
  const sheet = path.join(OUT_DIR, 'qa-6-signature-archetypes.jpg');
  const inputs = outs.flatMap((f) => ['-i', f]);
  execFileSync('ffmpeg', [
    '-v', 'error', '-y', ...inputs,
    '-filter_complex', '[0:v]scale=426:240[a];[1:v]scale=426:240[b];[2:v]scale=426:240[c];[3:v]scale=426:240[d];[4:v]scale=426:240[e];[5:v]scale=426:240[f];[a][b][c]hstack=inputs=3[top];[d][e][f]hstack=inputs=3[bot];[top][bot]vstack=inputs=2[out]',
    '-map', '[out]', '-q:v', '2', sheet,
  ]);
  console.log('SHEET_READY ->', sheet);
}

main().catch((err) => { console.error(err); process.exit(1); });
