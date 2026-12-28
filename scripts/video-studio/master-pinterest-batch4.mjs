#!/usr/bin/env node
/**
 * Master Batch 4 visually audited, watermark-free Pinterest feed originals
 * into silky, pixel-free 1920x1080 WebP cinema plates (`pin-b4-*.webp`).
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '../..');
const RAW_DIR = path.join(ROOT, 'scratch/production-videos/assets/pinterest-raw-b4');
const OUT_DIR = path.join(ROOT, 'scratch/production-videos/assets/pinterest-plates');
fs.mkdirSync(OUT_DIR, { recursive: true });

export const BATCH4_PINS = [
  { key: 'pinB4BrajHoliGulal', file: 'b4-01-braj-holi-gulal.jpg', outName: 'pin-b4-braj-holi-gulal.webp', mode: 'wide-left-veil', gradHex: '2A0E12', gradAlpha: 0.88, textTone: 'light', textColor: '#FFF5E8', watermarkColor: '#FFF4E0' },
  { key: 'pinB4ChaitanyaSunsetBoat', file: 'b4-05-chaitanya-sunset-boat.png', outName: 'pin-b4-chaitanya-sunset-boat.webp', gradHex: '241108', gradAlpha: 0.90, bgBright: -0.05, featherRatio: 0.28, textTone: 'light', textColor: '#FFF5E4', watermarkColor: '#FFF4E0' },
  { key: 'pinB4PremanandLotusPond', file: 'b4-07-premanand-lotus-pond.png', outName: 'pin-b4-premanand-lotus-pond.webp', gradHex: '1D130B', gradAlpha: 0.91, bgBright: -0.05, featherRatio: 0.30, textTone: 'light', textColor: '#FFF5E6', watermarkColor: '#FFF4E0' },
  { key: 'pinB4RamSquirrelMoonriver', file: 'b4-09-ram-squirrel-moonriver.jpg', outName: 'pin-b4-ram-squirrel-moonriver.webp', mode: 'wide-left-veil', gradHex: '1A1109', gradAlpha: 0.84, textTone: 'light', textColor: '#FFF6E6', watermarkColor: '#FFF4E0' },
  { key: 'pinB4KrishnaFluteTwilightRiver', file: 'b4-10-krishna-flute-twilight-river.jpg', outName: 'pin-b4-krishna-flute-twilight-river.webp', mode: 'wide-right-veil', gradHex: '1E0F24', gradAlpha: 0.80, textTone: 'light', textColor: '#FFF4EC', watermarkColor: '#FFF4E0' },
  { key: 'pinB4BalKrishnaEmeraldLotus', file: 'b4-12-bal-krishna-emerald-lotus.jpg', outName: 'pin-b4-bal-krishna-emerald-lotus.webp', cropYFrac: 0.50, gradHex: '061B1A', gradAlpha: 0.91, bgBright: -0.05, featherRatio: 0.38, textTone: 'light', textColor: '#ECFDF5', watermarkColor: '#FFF4E0' },
  { key: 'pinB4KrishnaRadhaCrimsonSari', file: 'b4-15-krishna-radha-crimson-sari.jpg', outName: 'pin-b4-krishna-radha-crimson-sari.webp', gradHex: 'F6E3D4', gradAlpha: 0.89, bgBright: 0.05, featherRatio: 0.28, textTone: 'dark', textColor: '#3B1118', watermarkColor: '#241914' },
  { key: 'pinB4YugalFloralJhulaForest', file: 'b4-16-yugal-floral-jhula-forest.jpg', outName: 'pin-b4-yugal-floral-jhula-forest.webp', gradHex: '0B1C16', gradAlpha: 0.89, bgBright: -0.04, featherRatio: 0.26, textTone: 'light', textColor: '#F2FDF7', watermarkColor: '#FFF4E0' },
  { key: 'pinB4YugalHandsGoldBlossoms', file: 'b4-17-yugal-hands-gold-blossoms.jpg', outName: 'pin-b4-yugal-hands-gold-blossoms.webp', cropYFrac: 0.22, gradHex: 'F2E2CE', gradAlpha: 0.88, bgBright: 0.05, featherRatio: 0.38, textTone: 'dark', textColor: '#2E1612', watermarkColor: '#241914' },
  { key: 'pinB4YugalInkArchFlute', file: 'b4-18-yugal-ink-arch-flute.jpg', outName: 'pin-b4-yugal-ink-arch-flute.webp', cropYFrac: 0.35, gradHex: '14161A', gradAlpha: 0.90, bgBright: -0.05, featherRatio: 0.34, textTone: 'light', textColor: '#F8F4EC', watermarkColor: '#FFF4E0' },
  { key: 'pinB4PichwaiPinkLotusFlute', file: 'b4-19-pichwai-pink-lotus-flute.jpg', outName: 'pin-b4-pichwai-pink-lotus-flute.webp', cropYFrac: 0.25, gradHex: 'F5E4E8', gradAlpha: 0.89, bgBright: 0.05, featherRatio: 0.38, textTone: 'dark', textColor: '#3B1224', watermarkColor: '#241914' },
  { key: 'pinB4YashodaBalCourtyard', file: 'b4-20-yashoda-bal-courtyard.jpg', outName: 'pin-b4-yashoda-bal-courtyard.webp', cropYFrac: 0.35, gradHex: 'F5E9D6', gradAlpha: 0.89, bgBright: 0.05, featherRatio: 0.38, textTone: 'dark', textColor: '#351A0C', watermarkColor: '#241914' },
  { key: 'pinB4DevoteeShivlingBeam', file: 'b4-21-devotee-shivling-beam.jpg', outName: 'pin-b4-devotee-shivling-beam.webp', mode: 'wide-left-veil', gradHex: '0E1318', gradAlpha: 0.86, textTone: 'light', textColor: '#F4F6FA', watermarkColor: '#FFF4E0' },
  { key: 'pinB4KrishnaWhiteLotusGlow', file: 'b4-22-krishna-white-lotus-glow.jpg', outName: 'pin-b4-krishna-white-lotus-glow.webp', cropYFrac: 0.30, gradHex: '08111E', gradAlpha: 0.91, bgBright: -0.05, featherRatio: 0.38, textTone: 'light', textColor: '#FFF6E0', watermarkColor: '#FFF4E0' },
  { key: 'pinB4RadhaSandstoneGardenArch', file: 'b4-23-radha-sandstone-garden-arch.jpg', outName: 'pin-b4-radha-sandstone-garden-arch.webp', cropYFrac: 0.22, gradHex: '1D130E', gradAlpha: 0.91, bgBright: -0.05, featherRatio: 0.38, textTone: 'light', textColor: '#FFF5E6', watermarkColor: '#FFF4E0' },
  { key: 'pinB4KrishnaFluteCowsCourtyard', file: 'b4-24-krishna-flute-cows-courtyard.jpg', outName: 'pin-b4-krishna-flute-cows-courtyard.webp', cropYFrac: 0.30, gradHex: '1E130D', gradAlpha: 0.90, bgBright: -0.04, featherRatio: 0.28, textTone: 'light', textColor: '#FFF5E6', watermarkColor: '#FFF4E0' },
  { key: 'pinB4VishnuSudarshanHalo', file: 'b4-25-vishnu-sudarshan-halo.webp', outName: 'pin-b4-vishnu-sudarshan-halo.webp', cropYFrac: 0.28, gradHex: '0A0C20', gradAlpha: 0.91, bgBright: -0.05, featherRatio: 0.30, textTone: 'light', textColor: '#F5F3FF', watermarkColor: '#FFF4E0' },
  { key: 'pinB4NarasimhaHanumanSteps', file: 'b4-26-narasimha-hanuman-steps.jpg', outName: 'pin-b4-narasimha-hanuman-steps.webp', cropYFrac: 0.35, gradHex: '1E1109', gradAlpha: 0.90, bgBright: -0.05, featherRatio: 0.36, textTone: 'light', textColor: '#FFF4E0', watermarkColor: '#FFF4E0' },
  { key: 'pinB4VrindavanShrineHanuman', file: 'b4-28-vrindavan-shrine-hanuman.jpg', outName: 'pin-b4-vrindavan-shrine-hanuman.webp', cropYFrac: 0.32, gradHex: '0C1910', gradAlpha: 0.90, bgBright: -0.05, featherRatio: 0.28, textTone: 'light', textColor: '#F2FDF4', watermarkColor: '#FFF4E0' },
  { key: 'pinB4KrishnaPalaceBalconyRiver', file: 'b4-29-krishna-palace-balcony-river.jpg', outName: 'pin-b4-krishna-palace-balcony-river.webp', gradHex: '1D1614', gradAlpha: 0.88, bgBright: -0.04, featherRatio: 0.26, textTone: 'light', textColor: '#FFF6E8', watermarkColor: '#FFF4E0' },
  { key: 'pinB4VishnuGarudaDawnSky', file: 'b4-33-vishnu-garuda-dawn-sky.jpg', outName: 'pin-b4-vishnu-garuda-dawn-sky.webp', cropYFrac: 0.28, gradHex: '1C120B', gradAlpha: 0.90, bgBright: -0.04, featherRatio: 0.32, textTone: 'light', textColor: '#FFF5E4', watermarkColor: '#FFF4E0' },
  { key: 'pinB4KrishnaKadambaParrot', file: 'b4-34-krishna-kadamba-parrot.jpg', outName: 'pin-b4-krishna-kadamba-parrot.webp', cropYFrac: 0.35, gradHex: '07160F', gradAlpha: 0.91, bgBright: -0.05, featherRatio: 0.38, textTone: 'light', textColor: '#ECFDF5', watermarkColor: '#FFF4E0' },
  { key: 'pinB4BalKrishnaSurabhiCow', file: 'b4-35-bal-krishna-surabhi-cow.jpg', outName: 'pin-b4-bal-krishna-surabhi-cow.webp', cropYFrac: 0.45, gradHex: '1A1610', gradAlpha: 0.90, bgBright: -0.04, featherRatio: 0.32, textTone: 'light', textColor: '#FFF6E8', watermarkColor: '#FFF4E0' },
  { key: 'pinB4OilKrishnaFriendsMeadow', file: 'b4-39-oil-krishna-friends-meadow.jpg', outName: 'pin-b4-oil-krishna-friends-meadow.webp', cropYFrac: 0.55, gradHex: '151A10', gradAlpha: 0.89, bgBright: -0.04, featherRatio: 0.26, textTone: 'light', textColor: '#F8F9F0', watermarkColor: '#FFF4E0' },
  { key: 'pinB4KrishnaNuzzlingCalf', file: 'b4-40-krishna-nuzzling-calf.jpg', outName: 'pin-b4-krishna-nuzzling-calf.webp', cropYFrac: 0.35, gradHex: '1A1216', gradAlpha: 0.90, bgBright: -0.04, featherRatio: 0.38, textTone: 'light', textColor: '#FFF4F6', watermarkColor: '#FFF4E0' },
  { key: 'pinB4ShivaGaneshaMoonNight', file: 'b4-41-shiva-ganesha-moon-night.jpg', outName: 'pin-b4-shiva-ganesha-moon-night.webp', cropYFrac: 0.22, gradHex: '0A1424', gradAlpha: 0.90, bgBright: -0.04, featherRatio: 0.38, textTone: 'light', textColor: '#F2F6FF', watermarkColor: '#FFF4E0' },
  { key: 'pinB4BalaramaKrishnaGoldGlow', file: 'b4-43-balarama-krishna-gold-glow.jpg', outName: 'pin-b4-balarama-krishna-gold-glow.webp', gradHex: '24150A', gradAlpha: 0.88, bgBright: -0.04, featherRatio: 0.26, textTone: 'light', textColor: '#FFF5E0', watermarkColor: '#FFF4E0' },
  { key: 'pinB4BalKrishnaDancingMonkeys', file: 'b4-45-bal-krishna-dancing-monkeys.jpg', outName: 'pin-b4-bal-krishna-dancing-monkeys.webp', gradHex: 'EDE0CA', gradAlpha: 0.88, bgBright: 0.05, featherRatio: 0.26, textTone: 'dark', textColor: '#2E1A10', watermarkColor: '#241914' },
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
  const [gr, gg, gb] = hexToRgb(spec.gradHex);
  const gA = spec.gradAlpha ?? 0.90;

  let filter;
  if (spec.mode === 'wide-left-veil' || spec.mode === 'wide-right-veil') {
    const isRightVeil = spec.mode === 'wide-right-veil';
    const veilExpr = isRightVeil
      ? `255*${gA}*(0.5-0.5*cos(PI*min(max((X-560)/1360,0),1)))`
      : `255*${gA}*(0.5+0.5*cos(PI*min(max(X/1320,0),1)))`;
    filter = [
      `[0:v]hqdn3d=1.4:1.4:2.2:2.2,scale=1920:1080:force_original_aspect_ratio=increase:flags=lanczos+accurate_rnd+full_chroma_int,crop=1920:1080:(iw-1920)/2:(ih-1080)/3,format=rgba[base]`,
      `color=c=0x${spec.gradHex}:s=1920x1080:d=1,format=rgba,geq=r='${gr}':g='${gg}':b='${gb}':a='${veilExpr}'[veil]`,
      `[base][veil]overlay=0:0:format=auto,noise=alls=2:allf=t,format=rgb24[out]`,
    ].join(';');
  } else {
    const effAspect = rawW / rawH;
    let fgH = 1080;
    let fgW = Math.round(fgH * effAspect);
    const isNarrowPortrait = fgW < 840;
    if (isNarrowPortrait) fgW = 840;
    if (fgW > 1320) fgW = 1320;
    const xOffset = 1920 - fgW;
    const featherRatio = isNarrowPortrait ? Math.max(0.38, spec.featherRatio || 0.28) : (spec.featherRatio || 0.28);
    const featherW = Math.max(160, Math.min(440, Math.round(fgW * featherRatio)));
    const unsharp = rawH > 1180 ? ',unsharp=3:3:0.22:3:3:0.0' : '';
    const cropYFrac = spec.cropYFrac ?? 0.24;

    filter = [
      `[0:v]split=2[srcBg][srcFg]`,
      `[srcBg]scale=480:270:force_original_aspect_ratio=increase:flags=lanczos,crop=480:270,gblur=sigma=38:steps=3,scale=1920:1080:flags=bicubic,eq=saturation=1.08:brightness=${spec.bgBright ?? -0.05}:contrast=0.94,format=rgba[bgBlur]`,
      `color=c=0x${spec.gradHex}:s=1920x1080:d=1,format=rgba,geq=r='${gr}':g='${gg}':b='${gb}':a='255*${gA}*(0.5+0.5*cos(PI*min(max(X/1380,0),1)))'[gradVeil]`,
      `[bgBlur][gradVeil]overlay=0:0:format=auto[backdrop]`,
      `[srcFg]hqdn3d=1.6:1.6:2.5:2.5,scale=${fgW}:${fgH}:force_original_aspect_ratio=increase:flags=lanczos+accurate_rnd+full_chroma_int,crop=${fgW}:${fgH}:(iw-ow)/2:(ih-oh)*${cropYFrac}${unsharp},format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='255*(0.5-0.5*cos(PI*min(max(X/${featherW},0),1)))'[fgFeathered]`,
      `[backdrop][fgFeathered]overlay=${xOffset}:0:format=auto,noise=alls=2:allf=t,format=rgb24[out]`,
    ].join(';');
  }

  const tmpPng = path.join(OUT_DIR, spec.outName.replace(/\.webp$/, '.tmp.png'));
  const outWebp = path.join(OUT_DIR, spec.outName);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', inFile, '-filter_complex', filter, '-map', '[out]', '-frames:v', '1', tmpPng], { stdio: 'pipe' });
  execFileSync('cwebp', ['-quiet', '-q', '92', '-m', '5', tmpPng, '-o', outWebp], { stdio: 'pipe' });
  fs.unlinkSync(tmpPng);
  const kb = Math.round(fs.statSync(outWebp).size / 1024);
  console.log(`  MASTERED ${spec.outName} (${rawW}x${rawH} -> 1920x1080, ${kb} KB)`);
}

if (process.argv[1] === __filename) {
  let done = 0;
  for (const spec of BATCH4_PINS) {
    masterOne(spec);
    done++;
  }
  console.log(`\nDONE: mastered ${done} Batch-4 museum-grade plates -> ${OUT_DIR}`);
}
