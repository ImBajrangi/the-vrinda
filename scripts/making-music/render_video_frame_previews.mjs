#!/usr/bin/env node
/**
 * Making Music — Pre-Render Video Frame Mockups (Review Pack Before Full MP4 Rendering).
 * Renders 6 exact composite WebP key-frames matching our approved v3 cinema-editorial standard
 * so the user can approve/refine typography, lyric placement, contrast, safe zones, and animation pairing.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = '/Users/sakhi/code/vrindopnisad';
const POSTERMAKING = '/Users/sakhi/code/PosterMaking';
const SVG_ROOT = '/Users/sakhi/Downloads/naam_sab_kuch/svgs';
const BG_DIR = path.join(ROOT, 'scratch/making-music/assets/backgrounds');
const PREV_DIR = path.join(ROOT, 'scratch/making-music/frame-previews');
const FONTS_DIR = '/Users/sakhi/code/vrindopnisad-release-pack/.fonts';
const LOGO_PATH = path.join(POSTERMAKING, 'assets/vrindopnishad-white-logo.png');

const require = createRequire(import.meta.url);
const playwright = require(path.join(ROOT, 'node_modules/playwright'));

function loadFontCss() {
  const localCss = path.join(FONTS_DIR, 'fonts_local.css');
  if (!fs.existsSync(localCss)) return '';
  return fs.readFileSync(localCss, 'utf8').replace(/url\((['"]?)(?!data:)([^)'"]+)\1\)/g, (m, q, rel) => {
    const abs = path.resolve(FONTS_DIR, rel.split('?')[0].split('#')[0]);
    if (!fs.existsSync(abs)) return m;
    const ext = path.extname(abs).slice(1).toLowerCase();
    return `url(data:${ext === 'woff2' ? 'font/woff2' : 'font/ttf'};base64,${fs.readFileSync(abs).toString('base64')})`;
  });
}
function dataUrl(fp) {
  const ext = path.extname(fp).toLowerCase();
  const mime = ext === '.webp' ? 'image/webp' : ext === '.png' ? 'image/png' : 'image/jpeg';
  return `data:${mime};base64,${fs.readFileSync(fp).toString('base64')}`;
}
function goldSvg(rel, id) {
  let raw = fs.readFileSync(path.join(SVG_ROOT, rel), 'utf8')
    .replace(/<\?xml[\s\S]*?\?>/i, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<metadata[\s\S]*?<\/metadata>/gi, '');
  const defs = `<defs><linearGradient id="${id}" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#FFF5D4"/><stop offset="48%" stop-color="#F0C25B"/><stop offset="100%" stop-color="#B9781A"/></linearGradient></defs>`;
  raw = raw.replace(/(<svg[^>]*>)/i, `$1${defs}`).replace(/fill\s*=\s*"#000000"|fill\s*=\s*"#000"|fill\s*=\s*"black"/gi, `fill="url(#${id})"`);
  return raw.replace(/<svg\s+([^>]*?)width="[^"]*"\s*height="[^"]*"/i, '<svg $1').replace(/<svg\s+/i, '<svg style="width:100%;height:auto;display:block;overflow:visible;" ');
}

const commonCss = (w, h, fontCss) => `
${fontCss}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:${w}px;height:${h}px;overflow:hidden;background:#080604;font-family:'Laila',sans-serif}
.c{position:relative;width:100%;height:100%;overflow:hidden}
.bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;filter:brightness(0.96) contrast(1.04) saturate(1.07)}
.corner{position:absolute;width:${w > h ? 38 : 34}px;height:${w > h ? 38 : 34}px;border-color:rgba(246,210,130,0.34);border-style:solid;z-index:8;pointer-events:none}
.tl{top:24px;left:24px;border-width:1.5px 0 0 1.5px}.tr{top:24px;right:24px;border-width:1.5px 1.5px 0 0}.bl{bottom:24px;left:24px;border-width:0 0 1.5px 1.5px}.br{bottom:24px;right:24px;border-width:0 1.5px 1.5px 0}
.brand{position:absolute;z-index:10;display:flex;align-items:center;gap:9px;opacity:.88}
.brand img{height:24px;width:auto;filter:drop-shadow(0 2px 6px rgba(0,0,0,.75))}
.brand span{font-size:14px;font-weight:600;letter-spacing:.2em;color:rgba(255,246,228,.92);text-shadow:0 2px 10px rgba(0,0,0,.85)}
.timeline{position:absolute;left:56px;right:56px;bottom:34px;z-index:10;display:flex;align-items:center;gap:14px}
.time{font-size:14px;font-weight:600;color:rgba(255,245,224,.78);font-variant-numeric:tabular-nums;text-shadow:0 1px 6px rgba(0,0,0,.85)}
.bar-wrap{flex:1;display:flex;align-items:center;gap:5px;height:14px}
.bar-played{height:3px;border-radius:9999px;background:#F3C662}
.bar-handle{width:3px;height:12px;border-radius:9999px;background:#FFF4CF}
.bar-rem{flex:1;height:3px;border-radius:9999px;background:rgba(255,245,224,.28)}
.label-chip{position:absolute;top:24px;right:34px;z-index:12;font:600 13px sans-serif;letter-spacing:.08em;color:rgba(255,245,224,.72);background:rgba(12,8,6,.56);padding:4px 10px;border-radius:9999px;border:1px solid rgba(246,210,130,.24)}
`;

const FRAMES = [
  {
    name: 'frame_01_intro_16x9', w: 1920, h: 1080,
    html: (fc, logo) => `<!doctype html><html><head><meta charset="utf-8"/><style>${commonCss(1920, 1080, fc)}
.scrim{position:absolute;inset:0;background:radial-gradient(ellipse 68% 68% at 50% 50%, rgba(10,6,18,.28) 0%, rgba(6,4,10,.76) 100%)}
.center{position:absolute;inset:0;z-index:9;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px}
.svgw{width:460px;filter:drop-shadow(0 12px 32px rgba(0,0,0,.9))}
.hl{width:120px;height:1px;background:linear-gradient(90deg,transparent,#F0C25B,transparent)}
.sub{font-size:28px;font-weight:600;color:#FFF4DC;text-shadow:0 4px 18px rgba(0,0,0,.9)}
</style></head><body><div class="c">
<img class="bg" src="${dataUrl(path.join(PREV_DIR, 'anim_01_intro_16x9.webp'))}" style="filter:brightness(1.05) contrast(1.08)"/>
<div class="scrim"></div><div class="corner tl"></div><div class="corner tr"></div><div class="corner bl"></div><div class="corner br"></div>
<div class="label-chip">INTRO · 00:00–00:05</div>
<div class="center"><div class="svgw">${goldSvg('shri_radha/shri_radha_1.svg', 'i1')}</div><div class="hl"></div><div class="sub">श्री राधा कृपा कटाक्ष स्तोत्रम्</div></div>
<div class="brand" style="left:50%;bottom:40px;transform:translateX(-50%)"><img src="${logo}"/><span>VRINDOPNISHAD</span></div>
</div></body></html>`
  },
  {
    name: 'frame_02_verse_lyric_left_16x9', w: 1920, h: 1080,
    html: (fc, logo) => `<!doctype html><html><head><meta charset="utf-8"/><style>${commonCss(1920, 1080, fc)}
.scrim{position:absolute;inset:0;background:linear-gradient(90deg, rgba(16,8,10,.88) 0%, rgba(16,8,10,.64) 38%, rgba(16,8,10,.08) 60%, transparent 100%)}
.lyric-col{position:absolute;left:96px;top:50%;transform:translateY(-50%);width:44%;z-index:9}
.prev{font-size:24px;font-weight:500;color:rgba(255,244,220,.42);margin-bottom:20px;line-height:1.55}
.active{font-size:44px;font-weight:700;color:#FFF8E7;line-height:1.45;text-shadow:0 4px 20px rgba(0,0,0,.86)}
.active .hlw{color:#F5C860}
.next{font-size:26px;font-weight:500;color:rgba(255,244,220,.48);margin-top:22px;line-height:1.55}
.meta{font-size:19px;font-weight:600;color:rgba(243,198,98,.86);margin-top:28px;letter-spacing:.03em}
.dash{width:46px;height:3px;border-radius:9999px;background:#F3C662;margin-bottom:18px}
</style></head><body><div class="c">
<img class="bg" src="${dataUrl(path.join(BG_DIR, 'bg-radiant-lotus-goddess.webp'))}" style="object-position:72% 24%"/>
<div class="scrim"></div><div class="corner tl"></div><div class="corner tr"></div><div class="corner bl"></div><div class="corner br"></div>
<div class="brand" style="left:58px;top:42px"><img src="${logo}"/><span>VRINDOPNISHAD</span></div>
<div class="label-chip">OPTION A · 3-LINE TELEPROMPTER (NO BOX)</div>
<div class="lyric-col">
  <div class="dash"></div>
  <div class="prev">मुनीन्द्रवृन्दवन्दिते त्रिलोकशोकहारिणि</div>
  <div class="active">व्रजेन्द्रभानुनन्दिनि <span class="hlw">व्रजेन्द्रसूनुसङ्गते</span><br/>कदा करिष्यसीह मां <span class="hlw">कृपाकटाक्षभाजनम्</span></div>
  <div class="next">अशोकवृक्षवल्लरी वितानमण्डपस्थिते</div>
  <div class="meta">श्री राधा कृपा कटाक्ष स्तोत्रम् · राग किरवानी</div>
</div>
<div class="timeline"><span class="time">0:44</span><div class="bar-wrap"><div class="bar-played" style="width:28%"></div><div class="bar-handle"></div><div class="bar-rem"></div></div><span class="time">2:38</span></div>
</div></body></html>`
  },
  {
    name: 'frame_03_verse_borderless_16x9', w: 1920, h: 1080,
    html: (fc, logo) => `<!doctype html><html><head><meta charset="utf-8"/><style>${commonCss(1920, 1080, fc)}
.scrim{position:absolute;left:0;right:0;bottom:0;height:36%;background:linear-gradient(180deg,transparent 0%,rgba(8,14,10,.62) 60%,rgba(6,10,8,.86) 100%)}
.ly{position:absolute;left:50%;bottom:84px;transform:translateX(-50%);width:82%;z-index:9;text-align:center}
.line{font-size:48px;font-weight:700;color:#FFF9EA;line-height:1.35;-webkit-text-stroke:1.4px rgba(48,26,12,.72);paint-order:stroke fill;text-shadow:0 4px 18px rgba(24,14,6,.92)}
.line .gold{color:#F6CA62}
.sub{font-size:21px;font-weight:600;color:rgba(255,245,224,.88);margin-top:8px;text-shadow:0 2px 10px rgba(0,0,0,.9)}
</style></head><body><div class="c">
<img class="bg" src="${dataUrl(path.join(BG_DIR, 'bg4k-shri-ram.webp'))}" style="object-position:center 20%"/>
<div class="scrim"></div><div class="corner tl"></div><div class="corner tr"></div><div class="corner bl"></div><div class="corner br"></div>
<div class="brand" style="left:54px;top:40px"><img src="${logo}"/><span>VRINDOPNISHAD</span></div>
<div class="label-chip">OPTION B · BORDERLESS BOTTOM SUBTITLE</div>
<div class="ly"><div class="line">तपस्स्वाध्यायनिरतं तपस्वी <span class="gold">वाग्विदां वरम्</span></div><div class="sub">वाल्मीकि रामायण · बालकाण्ड १.१</div></div>
<div class="timeline"><span class="time">0:52</span><div class="bar-wrap"><div class="bar-played" style="width:42%"></div><div class="bar-handle"></div><div class="bar-rem"></div></div><span class="time">1:45</span></div>
</div></body></html>`
  },
  {
    name: 'frame_04_instrumental_raag_16x9', w: 1920, h: 1080,
    html: (fc, logo) => `<!doctype html><html><head><meta charset="utf-8"/><style>${commonCss(1920, 1080, fc)}
.scrim{position:absolute;inset:0;background:linear-gradient(90deg, rgba(10,6,4,.48) 0%, rgba(10,6,4,.16) 36%, transparent 60%)}
.lk{position:absolute;left:96px;top:50%;transform:translateY(-50%);width:34%;z-index:9;display:flex;flex-direction:column;align-items:center;text-align:center}
.svgw{width:100%;filter:drop-shadow(0 10px 26px rgba(0,0,0,.85))}
.hl{width:96px;height:1px;margin:18px 0 14px;background:linear-gradient(90deg,transparent,rgba(244,200,108,.75),transparent)}
.sub{font-size:26px;font-weight:600;color:#FFF5E0;text-shadow:0 3px 16px rgba(0,0,0,.9)}
.sub2{font-size:19px;font-weight:500;color:rgba(244,200,108,.9);margin-top:8px;letter-spacing:.04em}
</style></head><body><div class="c">
<img class="bg" src="${dataUrl(path.join(BG_DIR, 'bg4k-lord-shiva-1.webp'))}" style="object-position:center 30%"/>
<div class="scrim"></div><div class="corner tl"></div><div class="corner tr"></div><div class="corner bl"></div><div class="corner br"></div>
<div class="brand" style="left:58px;top:42px"><img src="${logo}"/><span>VRINDOPNISHAD</span></div>
<div class="label-chip">60/60 INSTRUMENTAL RAAG SUITE</div>
<div class="lk"><div class="svgw">${goldSvg('shri_shiv/shri_shiv_1.svg', 'i4')}</div><div class="hl"></div><div class="sub">संध्या घण्टानाद · महादेव</div><div class="sub2">राग यमन · शुद्ध वाद्य ध्यान</div></div>
<div class="timeline"><span class="time">1:18</span><div class="bar-wrap"><div class="bar-played" style="width:52%"></div><div class="bar-handle"></div><div class="bar-rem"></div></div><span class="time">2:32</span></div>
</div></body></html>`
  },
  {
    name: 'frame_05_bal_leela_animated_16x9', w: 1920, h: 1080,
    html: (fc, logo) => `<!doctype html><html><head><meta charset="utf-8"/><style>${commonCss(1920, 1080, fc)}
.scrim{position:absolute;left:0;right:0;bottom:0;height:34%;background:linear-gradient(180deg,transparent 0%,rgba(10,18,34,.58) 58%,rgba(8,14,28,.82) 100%)}
.ly{position:absolute;left:50%;bottom:84px;transform:translateX(-50%);width:82%;z-index:9;text-align:center}
.line{font-size:48px;font-weight:700;color:#FFFDF4;-webkit-text-stroke:1.4px rgba(18,32,68,.75);paint-order:stroke fill;text-shadow:0 4px 18px rgba(8,16,38,.88)}
.line .gold{color:#FFE07D}
.sub{font-size:21px;font-weight:600;color:rgba(235,244,255,.92);margin-top:8px;text-shadow:0 2px 10px rgba(8,16,38,.9)}
</style></head><body><div class="c">
<img class="bg" src="${dataUrl(path.join(PREV_DIR, 'anim_07_clouds_16x9.webp'))}" style="object-position:center 30%"/>
<div class="scrim"></div><div class="corner tl"></div><div class="corner tr"></div><div class="corner bl"></div><div class="corner br"></div>
<div class="brand" style="left:54px;top:40px"><img src="${logo}"/><span>VRINDOPNISHAD</span></div>
<div class="label-chip">CLOUD ANIMATION + LYRICS (BAL LEELA)</div>
<div class="ly"><div class="line">अँखियां हरि दर्शन की प्यासी · <span class="gold">कमल नयन को</span></div><div class="sub">महाकवि सूरदास जी</div></div>
<div class="timeline"><span class="time">0:38</span><div class="bar-wrap"><div class="bar-played" style="width:19%"></div><div class="bar-handle"></div><div class="bar-rem"></div></div><span class="time">3:17</span></div>
</div></body></html>`
  },
  {
    name: 'frame_06_shorts_vertical_9x16', w: 1080, h: 1920,
    html: (fc, logo) => `<!doctype html><html><head><meta charset="utf-8"/><style>${commonCss(1080, 1920, fc)}
.scrim{position:absolute;left:0;right:0;bottom:0;height:44%;background:linear-gradient(180deg,transparent 0%,rgba(6,8,20,.64) 55%,rgba(4,6,14,.9) 100%)}
.ly{position:absolute;left:64px;right:64px;bottom:340px;z-index:9;text-align:center}
.line{font-size:54px;font-weight:700;line-height:1.38;color:#FFF9EC;-webkit-text-stroke:1.6px rgba(24,14,44,.78);paint-order:stroke fill;text-shadow:0 6px 22px rgba(0,0,0,.92)}
.line .gold{color:#F6CA62}
.sub{font-size:24px;font-weight:600;color:rgba(244,200,108,.92);margin-top:14px;text-shadow:0 2px 10px rgba(0,0,0,.92)}
.safe-note{position:absolute;left:32px;right:32px;bottom:210px;height:1px;border-top:1px dashed rgba(255,255,255,.35);z-index:11}
.safe-txt{position:absolute;right:36px;bottom:184px;font:600 13px sans-serif;color:rgba(255,255,255,.55);z-index:11}
</style></head><body><div class="c">
<img class="bg" src="${dataUrl(path.join(BG_DIR, 'bg-moonlit-krishna-lake.webp'))}" style="object-position:90% 24%"/>
<div class="scrim"></div><div class="corner tl"></div><div class="corner tr"></div><div class="corner bl"></div><div class="corner br"></div>
<div class="brand" style="left:50%;top:54px;transform:translateX(-50%)"><img src="${logo}"/><span>VRINDOPNISHAD</span></div>
<div class="label-chip" style="top:106px;right:auto;left:50%;transform:translateX(-50%)">9:16 SHORTS · SAFE-ZONE PREVIEW</div>
<div class="ly"><div class="line">माई री <span class="gold">सहज जोरी</span><br/>प्रगट भई</div><div class="sub">स्वामी श्री हरिदास जी · श्री केलिमाल</div></div>
<div class="safe-note"></div><div class="safe-txt">YouTube Shorts UI safe line</div>
</div></body></html>`
  },
];

async function main() {
  const fontCss = loadFontCss();
  const logo = dataUrl(LOGO_PATH);
  const browser = await playwright.chromium.launch({ args: ['--no-sandbox'] });
  try {
    for (const fr of FRAMES) {
      const ctx = await browser.newContext({ viewport: { width: fr.w, height: fr.h }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await page.setContent(fr.html(fontCss, logo), { waitUntil: 'load' });
      await page.evaluate(() => document.fonts && document.fonts.ready);
      const tmp = path.join(PREV_DIR, `${fr.name}.png`);
      const out = path.join(PREV_DIR, `${fr.name}.webp`);
      await page.screenshot({ path: tmp, type: 'png' });
      execFileSync('cwebp', ['-quiet', '-q', '86', tmp, '-o', out]);
      fs.unlinkSync(tmp);
      await ctx.close();
      console.log(`[FRAME] ${fr.name}.webp (${fr.w}x${fr.h}, ${(fs.statSync(out).size / 1024).toFixed(1)} KB)`);
    }
  } finally {
    await browser.close();
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
