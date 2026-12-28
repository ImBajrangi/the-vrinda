#!/usr/bin/env node
/**
 * Master Batch 2 high-res Pinterest feed artworks (18 hand-picked watermark-free originals)
 * into silky, pixel-free 1920x1080 WebP cinema plates (`pin-b2-*.webp`).
 *
 * Uses the proven ambient color-cloud + palette-matched directional gradient + cosine
 * smoothstep right-hero feather + anti-banding grain + cwebp q92 pipeline.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '../..');
const RAW_DIR = path.join(ROOT, 'scratch/production-videos/assets/pinterest-raw-b2');
const OUT_DIR = path.join(ROOT, 'scratch/production-videos/assets/pinterest-plates');
fs.mkdirSync(OUT_DIR, { recursive: true });

export const BATCH2_PINS = [
  // Native wide / full-bleed paintings (gentle left-side palette feather so caption column reads effortlessly!)
  { key: 'pinB2MonsoonGovardhan', file: 'b2_01.jpg', outName: 'pin-b2-monsoon-govardhan.webp', mode: 'wide-left-veil', gradHex: '081C24', gradAlpha: 0.84, textTone: 'light', textColor: '#ECF9FF', watermarkColor: '#FFF4E0' },
  { key: 'pinB2NikunjMoonGaze', file: 'b2_04.png', outName: 'pin-b2-nikunj-moon-gaze.webp', gradHex: '141214', gradAlpha: 0.90, bgBright: -0.05, featherRatio: 0.24, textTone: 'light', textColor: '#FFF6E6', watermarkColor: '#FFF4E0' },
  { key: 'pinB2LotusHandsTwilight', file: 'b2_05.jpg', outName: 'pin-b2-lotus-hands-twilight.webp', mode: 'wide-left-veil', gradHex: '280B14', gradAlpha: 0.82, textTone: 'light', textColor: '#FFF4EC', watermarkColor: '#FFF4E0' },
  { key: 'pinB2EyesLockedDevotion', file: 'b2_06.jpg', outName: 'pin-b2-eyes-locked-devotion.webp', cropBottomPct: 0.03, gradHex: '260E14', gradAlpha: 0.92, bgBright: -0.05, featherRatio: 0.22, textTone: 'light', textColor: '#FFF5EB', watermarkColor: '#FFF4E0' },
  { key: 'pinB2MoonlitSilkEmbrace', file: 'b2_07.png', outName: 'pin-b2-moonlit-silk-embrace.webp', gradHex: '180C10', gradAlpha: 0.92, bgBright: -0.05, featherRatio: 0.22, textTone: 'light', textColor: '#FFF5E6', watermarkColor: '#FFF4E0' },
  { key: 'pinB2NikunjSevaMoon', file: 'b2_10.jpg', outName: 'pin-b2-nikunj-seva-moon.webp', gradHex: '151A26', gradAlpha: 0.90, bgBright: -0.05, featherRatio: 0.24, textTone: 'light', textColor: '#FFF6E8', watermarkColor: '#FFF4E0' },
  { key: 'pinB2ShyamGoldenHaloDance', file: 'b2_12.jpg', outName: 'pin-b2-shyam-golden-halo.webp', cropBottomPct: 0.06, gradHex: '181210', gradAlpha: 0.92, bgBright: -0.05, featherRatio: 0.20, textTone: 'light', textColor: '#FFF4DF', watermarkColor: '#FFF4E0' },
  { key: 'pinB2TealFluteCrimson', file: 'b2_13.png', outName: 'pin-b2-teal-flute-crimson.webp', gradHex: '092E32', gradAlpha: 0.88, bgBright: -0.04, featherRatio: 0.28, textTone: 'light', textColor: '#FFF6E8', watermarkColor: '#FFF4E0' },
  { key: 'pinB2SaffronTurbanSoulful', file: 'b2_16.jpg', outName: 'pin-b2-saffron-turban-soulful.webp', gradHex: '0E0A08', gradAlpha: 0.94, bgBright: -0.06, featherRatio: 0.22, textTone: 'light', textColor: '#FFF5E4', watermarkColor: '#FFF4E0' },
  { key: 'pinB2RoseMoonFlute', file: 'b2_17.jpg', outName: 'pin-b2-rose-moon-flute.webp', gradHex: '12151C', gradAlpha: 0.90, bgBright: -0.04, featherRatio: 0.26, textTone: 'light', textColor: '#FFF4EC', watermarkColor: '#FFF4E0' },
  { key: 'pinB2MistyLotusLakeFlute', file: 'b2_18.jpg', outName: 'pin-b2-misty-lotus-lake-flute.webp', mode: 'wide-left-veil', gradHex: '101E2E', gradAlpha: 0.80, textTone: 'light', textColor: '#F2F8FF', watermarkColor: '#FFF4E0' },
  { key: 'pinB2CourtyardFluteSunlight', file: 'b2_20.jpg', outName: 'pin-b2-courtyard-flute-sunlight.webp', cropRightPct: 0.05, cropBottomPct: 0.05, gradHex: 'F3E6D3', gradAlpha: 0.86, bgBright: 0.06, featherRatio: 0.26, textTone: 'dark', textColor: '#2B160D', watermarkColor: '#241914' },
  { key: 'pinB2RadhaCharanKamal4k', file: 'b2_22.png', outName: 'pin-b2-radha-charan-kamal-4k.webp', gradHex: '1C1216', gradAlpha: 0.90, bgBright: -0.05, featherRatio: 0.24, textTone: 'light', textColor: '#FFF4EB', watermarkColor: '#FFF4E0' },
  { key: 'pinB2CharanSevaHands', file: 'b2_23.jpg', outName: 'pin-b2-charan-seva-hands.webp', gradHex: '1C1210', gradAlpha: 0.92, bgBright: -0.05, featherRatio: 0.22, textTone: 'light', textColor: '#FFF5E6', watermarkColor: '#FFF4E0' },
  { key: 'pinB2CalfCharanYamuna', file: 'b2_24.jpg', outName: 'pin-b2-calf-charan-yamuna.webp', mode: 'wide-left-veil', gradHex: '1D1612', gradAlpha: 0.84, textTone: 'light', textColor: '#FFF6E8', watermarkColor: '#FFF4E0' },
  { key: 'pinB2BalKrishnaMeadow', file: 'b2_26.jpg', outName: 'pin-b2-bal-krishna-meadow.webp', gradHex: 'EFE8D4', gradAlpha: 0.88, bgBright: 0.05, featherRatio: 0.24, textTone: 'dark', textColor: '#25180E', watermarkColor: '#241914' },
  { key: 'pinB2YoungKrishnaCalves', file: 'b2_30.jpg', outName: 'pin-b2-young-krishna-calves.webp', gradHex: 'F7ECD8', gradAlpha: 0.88, bgBright: 0.06, featherRatio: 0.24, textTone: 'dark', textColor: '#2B160C', watermarkColor: '#241914' },
  { key: 'pinB2VrindavanGhatsGold', file: 'b2_33.jpg', outName: 'pin-b2-vrindavan-ghats-gold.webp', mode: 'wide-right-veil', gradHex: 'F4E5CA', gradAlpha: 0.84, textTone: 'dark', textColor: '#2D160B', watermarkColor: '#241914' },
  { key: 'pinB2ShrinathjiPichwai', file: 'b2_35.jpg', outName: 'pin-b2-shrinathji-pichwai.webp', gradHex: '1B120C', gradAlpha: 0.94, bgBright: -0.06, featherRatio: 0.20, textTone: 'light', textColor: '#FFF4DC', watermarkColor: '#FFF4E0' },
];

function probeDims(file) {
  const out = execFileSync(
    'ffprobe',
    ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', file],
    { encoding: 'utf8' }
  ).trim();
  const [w, h] = out.split(',').map(Number);
  return { w, h };
}

function hexToRgb(hex) {
  const n = parseInt(hex, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function masterOne(spec) {
  const inFile = path.join(RAW_DIR, spec.file);
  if (!fs.existsSync(inFile)) throw new Error(`Missing raw file: ${inFile}`);
  const { w: rawW, h: rawH } = probeDims(inFile);

  const cropX = Math.round(rawW * (spec.cropLeftPct || 0));
  const cropY = Math.round(rawH * (spec.cropTopPct || 0));
  const cropW = Math.round(rawW * (1 - (spec.cropLeftPct || 0) - (spec.cropRightPct || 0)));
  const cropH = Math.round(rawH * (1 - (spec.cropTopPct || 0) - (spec.cropBottomPct || 0)));
  const [gr, gg, gb] = hexToRgb(spec.gradHex);
  const gA = spec.gradAlpha ?? 0.88;

  let filter;
  if (spec.mode === 'wide-left-veil' || spec.mode === 'wide-right-veil') {
    const isRightVeil = spec.mode === 'wide-right-veil';
    const veilExpr = isRightVeil
      ? `255*${gA}*(0.5-0.5*cos(PI*min(max((X-560)/1360,0),1)))`
      : `255*${gA}*(0.5+0.5*cos(PI*min(max(X/1320,0),1)))`;
    filter = [
      `[0:v]crop=${cropW}:${cropH}:${cropX}:${cropY},hqdn3d=1.4:1.4:2.2:2.2,scale=1920:1080:force_original_aspect_ratio=increase:flags=lanczos+accurate_rnd+full_chroma_int,crop=1920:1080:(iw-1920)/2:(ih-1080)/3,format=rgba[base]`,
      `color=c=0x${spec.gradHex}:s=1920x1080:d=1,format=rgba,geq=r='${gr}':g='${gg}':b='${gb}':a='${veilExpr}'[veil]`,
      `[base][veil]overlay=0:0:format=auto,noise=alls=2:allf=t,format=rgb24[out]`,
    ].join(';');
  } else {
    const effAspect = cropW / cropH;
    let fgH = 1080;
    let fgW = Math.round(fgH * effAspect);
    if (fgW > 1320) fgW = 1320;
    const xOffset = 1920 - fgW;
    const featherW = Math.max(115, Math.min(390, Math.round(fgW * (spec.featherRatio || 0.24))));
    const unsharp = cropH > 1180 ? ',unsharp=3:3:0.22:3:3:0.0' : '';

    filter = [
      `[0:v]crop=${cropW}:${cropH}:${cropX}:${cropY},split=2[srcBg][srcFg]`,
      `[srcBg]scale=480:270:force_original_aspect_ratio=increase:flags=lanczos,crop=480:270,gblur=sigma=38:steps=3,scale=1920:1080:flags=bicubic,eq=saturation=1.08:brightness=${spec.bgBright ?? -0.05}:contrast=0.94,format=rgba[bgBlur]`,
      `color=c=0x${spec.gradHex}:s=1920x1080:d=1,format=rgba,geq=r='${gr}':g='${gg}':b='${gb}':a='255*${gA}*(0.5+0.5*cos(PI*min(max(X/1380,0),1)))'[gradVeil]`,
      `[bgBlur][gradVeil]overlay=0:0:format=auto[backdrop]`,
      `[srcFg]hqdn3d=1.6:1.6:2.5:2.5,scale=${fgW}:${fgH}:force_original_aspect_ratio=increase:flags=lanczos+accurate_rnd+full_chroma_int,crop=${fgW}:${fgH}:(iw-ow)/2:0${unsharp},format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='255*(0.5-0.5*cos(PI*min(max(X/${featherW},0),1)))'[fgFeathered]`,
      `[backdrop][fgFeathered]overlay=${xOffset}:0:format=auto,noise=alls=2:allf=t,format=rgb24[out]`,
    ].join(';');
  }

  const tmpPng = path.join(OUT_DIR, spec.outName.replace(/\.webp$/, '.tmp.png'));
  const outWebp = path.join(OUT_DIR, spec.outName);

  execFileSync(
    'ffmpeg',
    ['-v', 'error', '-y', '-i', inFile, '-filter_complex', filter, '-map', '[out]', '-frames:v', '1', tmpPng],
    { stdio: 'pipe' }
  );
  execFileSync('cwebp', ['-quiet', '-q', '92', '-m', '5', tmpPng, '-o', outWebp], { stdio: 'pipe' });
  fs.unlinkSync(tmpPng);

  const kb = Math.round(fs.statSync(outWebp).size / 1024);
  console.log(`MASTERED_B2 ${spec.key.padEnd(28)} ${rawW}x${rawH} -> 1920x1080 (${kb} KB)`);
  return outWebp;
}

const outputs = [];
for (const spec of BATCH2_PINS) {
  outputs.push(masterOne(spec));
}

// Build 4x5 visual QA contact sheet of all 19 newly mastered 1920x1080 plates
const inputs = [];
const filters = [];
outputs.forEach((f, i) => {
  inputs.push('-i', f);
  filters.push(`[${i}:v]scale=480:270:flags=lanczos[v${i}]`);
});
const cols = 4;
const layout = outputs.map((_, i) => `${(i % cols) * 480}_${Math.floor(i / cols) * 270}`).join('|');
filters.push(`${outputs.map((_, i) => `[v${i}]`).join('')}xstack=inputs=${outputs.length}:layout=${layout}:fill=#000000[out]`);
const sheet = path.join(ROOT, 'scratch/production-videos/pinterest-b2-mastered-sheet.jpg');
execFileSync('ffmpeg', ['-v', 'error', '-y', ...inputs, '-filter_complex', filters.join(';'), '-map', '[out]', '-q:v', '3', sheet]);
console.log('B2_MASTERED_QA_SHEET ->', sheet);
