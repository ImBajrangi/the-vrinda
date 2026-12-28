#!/usr/bin/env node
/**
 * Master Batch 3 high-res Pinterest feed artworks (23 visually audited, watermark-free originals)
 * into silky, pixel-free 1920x1080 WebP cinema plates (`pin-b3-*.webp`).
 *
 * Uses ambient color-cloud + palette-matched directional gradient + cosine smoothstep
 * right-hero feather + anti-banding film grain + cwebp q92 compression.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '../..');
const RAW_DIR = path.join(ROOT, 'scratch/production-videos/assets/pinterest-raw-b3');
const OUT_DIR = path.join(ROOT, 'scratch/production-videos/assets/pinterest-plates');
fs.mkdirSync(OUT_DIR, { recursive: true });

export const BATCH3_PINS = [
  { key: 'pinB3SunsetBlossomYugal', file: 'b3_01.jpg', outName: 'pin-b3-sunset-blossom-yugal.webp', gradHex: '170B1E', gradAlpha: 0.92, bgBright: -0.05, featherRatio: 0.24, textTone: 'light', textColor: '#FFF5EB', watermarkColor: '#FFF4E0' },
  { key: 'pinB3TempleArchDevotion', file: 'b3_02.jpg', outName: 'pin-b3-temple-arch-devotion.webp', gradHex: '180A05', gradAlpha: 0.92, bgBright: -0.05, featherRatio: 0.24, textTone: 'light', textColor: '#FFF6E4', watermarkColor: '#FFF4E0' },
  { key: 'pinB3RadhaPinkMatkiGlow', file: 'b3_04.jpg', outName: 'pin-b3-radha-pink-matki-glow.webp', gradHex: 'FBE6EA', gradAlpha: 0.88, bgBright: 0.06, featherRatio: 0.24, textTone: 'dark', textColor: '#3D1024', watermarkColor: '#241914' },
  { key: 'pinB3MoonlitYamunaSakhis', file: 'b3_07.jpg', outName: 'pin-b3-moonlit-yamuna-sakhis-boat.webp', gradHex: '09152E', gradAlpha: 0.90, bgBright: -0.05, featherRatio: 0.24, textTone: 'light', textColor: '#F2F7FF', watermarkColor: '#FFF4E0' },
  { key: 'pinB3MoonBoatNikunjEmbrace', file: 'b3_08.jpg', outName: 'pin-b3-moon-boat-nikunj-embrace.webp', cropBottomPct: 0.03, gradHex: '11141E', gradAlpha: 0.90, bgBright: -0.05, featherRatio: 0.24, textTone: 'light', textColor: '#FFF5E8', watermarkColor: '#FFF4E0' },
  { key: 'pinB3EmeraldYamunaLeap', file: 'b3_09.jpg', outName: 'pin-b3-emerald-yamuna-leap.webp', gradHex: '061A18', gradAlpha: 0.90, bgBright: -0.05, featherRatio: 0.24, textTone: 'light', textColor: '#ECFDF5', watermarkColor: '#FFF4E0' },
  { key: 'pinB3MakhanChorVermilion', file: 'b3_12.jpg', outName: 'pin-b3-makhan-chor-vermilion.webp', gradHex: '240C08', gradAlpha: 0.92, bgBright: -0.05, featherRatio: 0.24, textTone: 'light', textColor: '#FFF5E4', watermarkColor: '#FFF4E0' },
  { key: 'pinB3EmeraldLotusPond', file: 'b3_15.jpg', outName: 'pin-b3-emerald-lotus-pond.webp', gradHex: '071E19', gradAlpha: 0.90, bgBright: -0.05, featherRatio: 0.24, textTone: 'light', textColor: '#F0FDF9', watermarkColor: '#FFF4E0' },
  { key: 'pinB3MahadevSnowEye4k', file: 'b3_16.png', outName: 'pin-b3-mahadev-snow-eye-4k.webp', gradHex: '0D111A', gradAlpha: 0.93, bgBright: -0.06, featherRatio: 0.22, textTone: 'light', textColor: '#F4F7FB', watermarkColor: '#FFF4E0' },
  { key: 'pinB3BalHanumanPrayer', file: 'b3_18.jpg', outName: 'pin-b3-bal-hanuman-prayer.webp', gradHex: '1C130C', gradAlpha: 0.92, bgBright: -0.05, featherRatio: 0.22, textTone: 'light', textColor: '#FFF5E2', watermarkColor: '#FFF4E0' },
  { key: 'pinB3SunlitYashodaKrishna', file: 'b3_19.jpg', outName: 'pin-b3-sunlit-yashoda-bal-krishna.webp', cropBottomPct: 0.05, gradHex: 'F1E5CF', gradAlpha: 0.88, bgBright: 0.05, featherRatio: 0.26, textTone: 'dark', textColor: '#2E160B', watermarkColor: '#241914' },
  { key: 'pinB3PastelTanpuraBoat', file: 'b3_20.jpg', outName: 'pin-b3-pastel-tanpura-boat.webp', gradHex: '181F30', gradAlpha: 0.90, bgBright: -0.04, featherRatio: 0.24, textTone: 'light', textColor: '#F5F6FA', watermarkColor: '#FFF4E0' },
  { key: 'pinB3NandiDevotionLight', file: 'b3_21.png', outName: 'pin-b3-nandi-devotion-light.webp', cropBottomPct: 0.05, gradHex: '1A110C', gradAlpha: 0.92, bgBright: -0.05, featherRatio: 0.24, textTone: 'light', textColor: '#FFF4E2', watermarkColor: '#FFF4E0' },
  { key: 'pinB3ShivaInkGoldDhyana', file: 'b3_23.png', outName: 'pin-b3-shiva-ink-gold-dhyana.webp', gradHex: 'EEDEC4', gradAlpha: 0.88, bgBright: 0.05, featherRatio: 0.24, textTone: 'dark', textColor: '#231710', watermarkColor: '#241914' },
  { key: 'pinB3ShriRamKodandaOchre', file: 'b3_24.jpg', outName: 'pin-b3-shri-ram-kodanda-ochre.webp', gradHex: 'EED5B7', gradAlpha: 0.88, bgBright: 0.05, featherRatio: 0.24, textTone: 'dark', textColor: '#32140A', watermarkColor: '#241914' },
  { key: 'pinB3RamHanumanDivineGrace', file: 'b3_25.jpg', outName: 'pin-b3-ram-hanuman-divine-grace.webp', gradHex: '140B06', gradAlpha: 0.93, bgBright: -0.06, featherRatio: 0.24, textTone: 'light', textColor: '#FFF5E0', watermarkColor: '#FFF4E0' },
  { key: 'pinB3KadambaBlossomsKrishna', file: 'b3_27.jpg', outName: 'pin-b3-kadamba-blossoms-krishna.webp', gradHex: '0D1B28', gradAlpha: 0.90, bgBright: -0.04, featherRatio: 0.24, textTone: 'light', textColor: '#F2F8FF', watermarkColor: '#FFF4E0' },
  { key: 'pinB3WhiteSteedForest4k', file: 'b3_30.jpg', outName: 'pin-b3-white-steed-forest-4k.webp', mode: 'wide-left-veil', gradHex: '161B15', gradAlpha: 0.86, textTone: 'light', textColor: '#F6F4EA', watermarkColor: '#FFF4E0' },
  { key: 'pinB3SudarshanGoldOil4k', file: 'b3_37.png', outName: 'pin-b3-sudarshan-gold-oil-4k.webp', cropBottomPct: 0.08, cropRightPct: 0.04, gradHex: '241205', gradAlpha: 0.92, bgBright: -0.05, featherRatio: 0.24, textTone: 'light', textColor: '#FFF6DE', watermarkColor: '#FFF4E0' },
  { key: 'pinB3GopisYamunaDarshan3k', file: 'b3_38.jpg', outName: 'pin-b3-gopis-yamuna-darshan-3k.webp', mode: 'wide-left-veil', cropBottomPct: 0.06, gradHex: '141D1B', gradAlpha: 0.86, textTone: 'light', textColor: '#F5F7F2', watermarkColor: '#FFF4E0' },
  { key: 'pinB3CosmicSudarshan5k', file: 'b3_41.jpg', outName: 'pin-b3-cosmic-sudarshan-5k.webp', gradHex: '090A1C', gradAlpha: 0.92, bgBright: -0.05, featherRatio: 0.24, textTone: 'light', textColor: '#F3F2FF', watermarkColor: '#FFF4E0' },
  { key: 'pinB3MoonlitVrindavanVoyage', file: 'b3_44.jpg', outName: 'pin-b3-moonlit-vrindavan-voyage.webp', gradHex: '101924', gradAlpha: 0.90, bgBright: -0.04, featherRatio: 0.24, textTone: 'light', textColor: '#F4F7FC', watermarkColor: '#FFF4E0' },
  { key: 'pinB3JagannathMoonlitShore', file: 'b3_50.png', outName: 'pin-b3-jagannath-moonlit-shore.webp', gradHex: '08101E', gradAlpha: 0.92, bgBright: -0.05, featherRatio: 0.24, textTone: 'light', textColor: '#F3F7FF', watermarkColor: '#FFF4E0' },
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
  const gA = spec.gradAlpha ?? 0.90;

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
    // Give narrow 9:16 portraits generous hero presence (min 840px wide) + silky wide feather so zero vertical seam shows!
    const isNarrowPortrait = fgW < 840;
    if (isNarrowPortrait) fgW = 840;
    if (fgW > 1320) fgW = 1320;
    const xOffset = 1920 - fgW;
    const featherRatio = isNarrowPortrait ? Math.max(0.38, spec.featherRatio || 0.24) : (spec.featherRatio || 0.24);
    const featherW = Math.max(160, Math.min(440, Math.round(fgW * featherRatio)));
    const unsharp = cropH > 1180 ? ',unsharp=3:3:0.22:3:3:0.0' : '';
    const cropYExpr = isNarrowPortrait ? '(ih-oh)*0.24' : '0';

    filter = [
      `[0:v]crop=${cropW}:${cropH}:${cropX}:${cropY},split=2[srcBg][srcFg]`,
      `[srcBg]scale=480:270:force_original_aspect_ratio=increase:flags=lanczos,crop=480:270,gblur=sigma=38:steps=3,scale=1920:1080:flags=bicubic,eq=saturation=1.08:brightness=${spec.bgBright ?? -0.05}:contrast=0.94,format=rgba[bgBlur]`,
      `color=c=0x${spec.gradHex}:s=1920x1080:d=1,format=rgba,geq=r='${gr}':g='${gg}':b='${gb}':a='255*${gA}*(0.5+0.5*cos(PI*min(max(X/1380,0),1)))'[gradVeil]`,
      `[bgBlur][gradVeil]overlay=0:0:format=auto[backdrop]`,
      `[srcFg]hqdn3d=1.6:1.6:2.5:2.5,scale=${fgW}:${fgH}:force_original_aspect_ratio=increase:flags=lanczos+accurate_rnd+full_chroma_int,crop=${fgW}:${fgH}:(iw-ow)/2:${cropYExpr}${unsharp},format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='255*(0.5-0.5*cos(PI*min(max(X/${featherW},0),1)))'[fgFeathered]`,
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
  console.log(`MASTERED_B3 ${spec.key.padEnd(28)} ${rawW}x${rawH} -> 1920x1080 (${kb} KB)`);
  return outWebp;
}

const outputs = [];
for (const spec of BATCH3_PINS) {
  outputs.push(masterOne(spec));
}

// Build 4x6 visual QA contact sheet of all 23 newly mastered 1920x1080 plates
const inputs = [];
const filters = [];
outputs.forEach((f, i) => {
  inputs.push('-i', f);
  filters.push(`[${i}:v]scale=480:270:flags=lanczos[v${i}]`);
});
const cols = 4;
const layout = outputs.map((_, i) => `${(i % cols) * 480}_${Math.floor(i / cols) * 270}`).join('|');
filters.push(`${outputs.map((_, i) => `[v${i}]`).join('')}xstack=inputs=${outputs.length}:layout=${layout}:fill=#000000[out]`);
const sheet = '/Users/sakhi/.gemini/antigravity/brain/693a7566-03f4-4b77-aae0-8b5093b8b9fe/pinterest-b3-mastered-sheet.jpg';
execFileSync('ffmpeg', ['-v', 'error', '-y', ...inputs, '-filter_complex', filters.join(';'), '-map', '[out]', '-q:v', '3', sheet]);
console.log('B3_MASTERED_QA_SHEET ->', sheet);
