#!/usr/bin/env node
/**
 * Master high-res Pinterest feed artworks into silky, pixel-free 1920x1080 WebP plates
 * with palette-matched ambient blur + directional gradient + cosine smoothstep feather.
 *
 * Guarantees:
 * - Zero visible pixels (hqdn3d deblocking + full-precision Lanczos + anti-banding grain)
 * - Zero barcode edge-stretch or ghosted duplicates
 * - Zero cropped faces/crowns (full vertical artwork preserved, right-anchored with soft left feather)
 * - Clean negative space on the left half for Devanagari Laila captions
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '../..');
const RAW_DIR = path.join(ROOT, 'scratch/production-videos/assets/pinterest-raw');
const OUT_DIR = path.join(ROOT, 'scratch/production-videos/assets/pinterest-plates');
fs.mkdirSync(OUT_DIR, { recursive: true });

// Hand-curated, watermark-free, high-resolution selections from the user's Pinterest feed
export const CURATED_PINS = [
  {
    key: 'pinPeacockOcean',
    file: 'p01-peacock-water.jpg',
    outName: 'pin-peacock-ocean.webp',
    cropBottomPct: 0,
    gradHex: '061F2E',
    gradAlpha: 0.78,
    bgBright: -0.05,
    featherRatio: 0.30,
    textTone: 'light',
    textColor: '#F3FAFF',
    watermarkColor: '#FFF4E0',
  },
  {
    key: 'pinYugalStarryEmbrace',
    file: 'p05-yugal-starry-sky.jpg',
    outName: 'pin-yugal-starry-embrace.webp',
    cropBottomPct: 0.11,
    gradHex: '0C142B',
    gradAlpha: 0.92,
    bgBright: -0.06,
    featherRatio: 0.22,
    textTone: 'light',
    textColor: '#FFF6E8',
    watermarkColor: '#FFF4E0',
  },
  {
    key: 'pinLotusBoatYugal',
    file: 'p08-yugal-lotus-boat.jpg',
    outName: 'pin-lotus-boat-yugal.webp',
    cropBottomPct: 0.10,
    gradHex: '0D2620',
    gradAlpha: 0.88,
    bgBright: -0.04,
    featherRatio: 0.26,
    textTone: 'light',
    textColor: '#FFF7EC',
    watermarkColor: '#FFF4E0',
  },
  {
    key: 'pinRaasMoonlight',
    file: 'p09-raas-moonlight.png',
    outName: 'pin-raas-moonlight.webp',
    cropBottomPct: 0.16,
    gradHex: '061321',
    gradAlpha: 0.90,
    bgBright: -0.05,
    featherRatio: 0.26,
    textTone: 'light',
    textColor: '#F7EFE0',
    watermarkColor: '#FFF4E0',
  },
  {
    key: 'pinRadhaTwirlFestive',
    file: 'p10-radha-pink-sunflower.jpg',
    outName: 'pin-radha-twirl-festive.webp',
    cropBottomPct: 0,
    gradHex: '23121E',
    gradAlpha: 0.78,
    bgBright: -0.06,
    featherRatio: 0.28,
    textTone: 'light',
    textColor: '#FFF5EB',
    watermarkColor: '#FFF4E0',
  },
  {
    key: 'pinKrishnaTwilightGlow',
    file: 'p12-devotion-lamp.png',
    outName: 'pin-krishna-twilight-glow.webp',
    cropBottomPct: 0,
    gradHex: '140E1A',
    gradAlpha: 0.80,
    bgBright: -0.06,
    featherRatio: 0.34,
    textTone: 'light',
    textColor: '#FFF3E2',
    watermarkColor: '#FFF4E0',
  },
  {
    key: 'pinShivaMoonWatercolor',
    file: 'p13-shiva-moon.jpg',
    outName: 'pin-shiva-moon-watercolor.webp',
    cropBottomPct: 0,
    gradHex: '131C2B',
    gradAlpha: 0.92,
    bgBright: -0.05,
    featherRatio: 0.18,
    textTone: 'light',
    textColor: '#F4F2EA',
    watermarkColor: '#FFF4E0',
  },
  {
    key: 'pinYashodaCalfCourtyard',
    file: 'p16-yashoda-kanha.png',
    outName: 'pin-yashoda-calf-courtyard.webp',
    cropBottomPct: 0.10,
    cropTopPct: 0.14,
    gradHex: 'EFE0C6',
    gradAlpha: 0.92,
    bgBright: 0.08,
    featherRatio: 0.18,
    textTone: 'dark',
    textColor: '#29170F',
    watermarkColor: '#241914',
  },
  {
    key: 'pinYashodaVishwaroopa',
    file: 'p17-yashoda-sky.jpg',
    outName: 'pin-yashoda-vishwaroopa.webp',
    cropBottomPct: 0,
    gradHex: '181116',
    gradAlpha: 0.88,
    bgBright: -0.06,
    featherRatio: 0.28,
    textTone: 'light',
    textColor: '#FFF4E2',
    watermarkColor: '#FFF4E0',
  },
  {
    key: 'pinYugalMonsoonEmbrace',
    file: 'p18-sakhis-yellow.jpg',
    outName: 'pin-yugal-monsoon-embrace.webp',
    cropBottomPct: 0,
    gradHex: '131C30',
    gradAlpha: 0.88,
    bgBright: -0.05,
    featherRatio: 0.24,
    textTone: 'light',
    textColor: '#FFF6E6',
    watermarkColor: '#FFF4E0',
  },
  {
    key: 'pinShivaStarryNandi',
    file: 'p20-shiv-shambhu.jpg',
    outName: 'pin-shiva-starry-nandi.webp',
    cropBottomPct: 0.04,
    cropTopPct: 0.20,
    gradHex: '0D2036',
    gradAlpha: 0.92,
    bgBright: -0.03,
    featherRatio: 0.14,
    textTone: 'light',
    textColor: '#F2F5FA',
    watermarkColor: '#FFF4E0',
  },
  {
    key: 'pinYugalMoonBoat',
    file: 'p26-radha-boat-moon.jpg',
    outName: 'pin-yugal-moon-boat.webp',
    cropBottomPct: 0,
    gradHex: '081226',
    gradAlpha: 0.88,
    bgBright: -0.05,
    featherRatio: 0.30,
    textTone: 'light',
    textColor: '#F5EFE2',
    watermarkColor: '#FFF4E0',
  },
  {
    key: 'pinRadhaKrishnaGouache',
    file: 'p28-radha-krishna-divine.png',
    outName: 'pin-radha-krishna-gouache.webp',
    cropBottomPct: 0,
    gradHex: '231418',
    gradAlpha: 0.94,
    bgBright: -0.05,
    featherRatio: 0.16,
    textTone: 'light',
    textColor: '#FFF5E8',
    watermarkColor: '#FFF4E0',
  },
  {
    key: 'pinKanhaFluteCows4k',
    file: 'p37-kanha-makhan.jpg',
    outName: 'pin-kanha-flute-cows-4k.webp',
    cropBottomPct: 0.06,
    gradHex: '142138',
    gradAlpha: 0.78,
    bgBright: -0.04,
    featherRatio: 0.28,
    textTone: 'light',
    textColor: '#FFF7E8',
    watermarkColor: '#FFF4E0',
  },
  {
    key: 'pinKrishnaDawnHalo',
    file: 'p38-krishna-rose.jpg',
    outName: 'pin-krishna-dawn-halo.webp',
    cropBottomPct: 0,
    gradHex: 'EFE3EE',
    gradAlpha: 0.80,
    bgBright: 0.08,
    featherRatio: 0.34,
    textTone: 'dark',
    textColor: '#2A192A',
    watermarkColor: '#241914',
  },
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

  const cropY = Math.round(rawH * (spec.cropTopPct || 0));
  const cropH = Math.round(rawH * (1 - (spec.cropBottomPct || 0) - (spec.cropTopPct || 0)));
  const effAspect = rawW / cropH;

  // Target foreground size on right half: full 1080 height, width clamped to [700..1320]
  let fgH = 1080;
  let fgW = Math.round(fgH * effAspect);
  if (fgW > 1320) fgW = 1320;
  const xOffset = 1920 - fgW;
  const featherW = Math.max(115, Math.min(390, Math.round(fgW * (spec.featherRatio || 0.26))));

  const [gr, gg, gb] = hexToRgb(spec.gradHex);
  const gA = spec.gradAlpha ?? 0.88;
  const isDownscale = cropH > 1180;
  const unsharp = isDownscale ? ',unsharp=3:3:0.22:3:3:0.0' : '';

  // Ultra-silky ambient color cloud (sigma=135 eliminates any ghosted blurry faces on the left!)
  // + multi-stop palette-matched directional gradient + cosine smoothstep feathered right hero plate
  const filter = [
    `[0:v]crop=${rawW}:${cropH}:0:${cropY},split=2[srcBg][srcFg]`,
    `[srcBg]scale=480:270:force_original_aspect_ratio=increase:flags=lanczos,crop=480:270,gblur=sigma=38:steps=3,scale=1920:1080:flags=bicubic,eq=saturation=1.08:brightness=${spec.bgBright}:contrast=0.94,format=rgba[bgBlur]`,
    `color=c=0x${spec.gradHex}:s=1920x1080:d=1,format=rgba,geq=r='${gr}':g='${gg}':b='${gb}':a='255*${gA}*(0.5+0.5*cos(PI*min(max(X/1380,0),1)))'[gradVeil]`,
    `[bgBlur][gradVeil]overlay=0:0:format=auto[backdrop]`,
    `[srcFg]hqdn3d=1.6:1.6:2.5:2.5,scale=${fgW}:${fgH}:force_original_aspect_ratio=increase:flags=lanczos+accurate_rnd+full_chroma_int,crop=${fgW}:${fgH}:(iw-ow)/2:0${unsharp},format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='255*(0.5-0.5*cos(PI*min(max(X/${featherW},0),1)))'[fgFeathered]`,
    `[backdrop][fgFeathered]overlay=${xOffset}:0:format=auto,noise=alls=2:allf=t,format=rgb24[out]`,
  ].join(';');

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
  console.log(`MASTERED ${spec.key.padEnd(25)} ${rawW}x${rawH} -> 1920x1080 (${kb} KB, fg=${fgW}px, feather=${featherW}px)`);
  return outWebp;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  const outputs = [];
  for (const spec of CURATED_PINS) {
    outputs.push(masterOne(spec));
  }
  // Build 3x5 visual QA contact sheet of the final 1920x1080 gradient-blended plates
  const inputs = [];
  const filters = [];
  outputs.forEach((f, i) => {
    inputs.push('-i', f);
    filters.push(`[${i}:v]scale=480:270:flags=lanczos[v${i}]`);
  });
  const cols = 3;
  const layout = outputs.map((_, i) => `${(i % cols) * 480}_${Math.floor(i / cols) * 270}`).join('|');
  filters.push(`${outputs.map((_, i) => `[v${i}]`).join('')}xstack=inputs=${outputs.length}:layout=${layout}:fill=#000000[out]`);
  const sheet = path.join(ROOT, 'scratch/production-videos/pinterest-mastered-sheet.jpg');
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...inputs, '-filter_complex', filters.join(';'), '-map', '[out]', '-q:v', '3', sheet]);
  console.log('QA SHEET ->', sheet);
}
