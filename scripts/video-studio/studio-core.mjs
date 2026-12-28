#!/usr/bin/env node
/**
 * Vrindopnishad Vaani Studio — Single-Source-of-Truth Living Creative Engine
 *
 * Shared by BOTH CLI batch producers (`render-youtube-posters.mjs`, `batch-produce-all.mjs`)
 * AND the interactive native Studio app (`studio-server.mjs`).
 *
 * Any future style, color-grading, typography, or atmosphere improvement updated here
 * automatically upgrades both batch CLI scripts and the visual Studio software in lockstep.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const REPO_ROOT = path.resolve(__dirname, '../..');

export const POSTER_STYLES = [
  { id: 'mehfil-shama', name: 'Mehfil Shama Noir', hindi: 'महफ़िल शमा', tone: 'dark', desc: 'Midnight candlelit amber-crimson glow for Ghazals, Shayari & serene bhajans' },
  { id: 'nikunj-shringar', name: 'Nikunj Shringar', hindi: 'निकुंज शृंगार', tone: 'dark', desc: 'Velvet rosewood & molten gold for Radha-Krishna Nikunj & Mahasangam' },
  { id: 'malhar-megh', name: 'Malhar Megh Monsoon', hindi: 'मल्हार मेघ', tone: 'dark', desc: 'Deep monsoon teal-indigo with subtle silver-gold rain shimmer' },
  { id: 'braj-pothi', name: 'Braj Pothi Daylight', hindi: 'ब्रज पोथी', tone: 'light', desc: 'Sunlit saffron/rose-peach parchment with festive floral toran & crimson headline' },
  { id: 'sadhak-lotus', name: 'Sadhak Royal Lotus', hindi: 'साधक कमल', tone: 'dark', desc: 'Royal midnight sapphire with symmetrical golden lotus filigree brackets' },
  { id: 'kripa-mantra', name: 'Kripa Mantra Glow', hindi: 'कृपा मन्त्र', tone: 'dark', desc: 'Twilight navy with sacred mantra texture, star sparkles & calligraphic swash' },
  { id: 'talhati-dark', name: 'Talhati Heritage Dark', hindi: 'तलहटी मंदिर', tone: 'dark', desc: 'Warm dusk temple sepia with top sacred invocation & bold marigold gold' },
];

export const VIDEO_MOODS = [
  { id: 'mehfil_shama', name: 'Mehfil Shama', atmosphere: 'diya-bokeh', tone: 'dark' },
  { id: 'nikunj_bihag', name: 'Nikunj Bihag', atmosphere: 'diya-bokeh', tone: 'dark' },
  { id: 'malhar_monsoon', name: 'Malhar Monsoon Rain', atmosphere: 'monsoon-rain', tone: 'dark' },
  { id: 'gokul_swarna', name: 'Gokul Swarna Pollen', atmosphere: 'golden-pollen', tone: 'light' },
  { id: 'kedar_viraha', name: 'Kedar Viraha Dusk', atmosphere: 'diya-bokeh', tone: 'dark' },
  { id: 'moonlit', name: 'Moonlit Yamuna', atmosphere: 'none', tone: 'dark' },
  { id: 'prabhat', name: 'Prabhat Dawn', atmosphere: 'none', tone: 'light' },
  { id: 'barsana_sandhya', name: 'Barsana Sandhya', atmosphere: 'none', tone: 'dark' },
  { id: 'nikunj_yugal', name: 'Nikunj Yugal', atmosphere: 'none', tone: 'dark' },
];

export const DEVANAGARI_FONTS = [
  { id: 'Noto Serif Devanagari', label: 'Noto Serif Devanagari (Crisp Display)' },
  { id: 'Laila', label: 'Laila (Warm Editorial)' },
  { id: 'Yatra One', label: 'Yatra One (Temple Brush)' },
  { id: 'Rozha One', label: 'Rozha One (Bold Headline)' },
];

export const SACRED_INVOCATIONS = [
  { label: 'श्री राधावल्लभ', text: '॥ श्री राधावल्लभ लाल की जय ॥', mantra: 'राधे' },
  { label: 'श्री गिरिराज धरण', text: '॥ श्री गिरिराज धरण की जय ॥', mantra: 'कृष्ण' },
  { label: 'ॐ नमः शिवाय', text: '॥ ॐ नमः शिवाय ॥', mantra: 'शिव' },
  { label: 'श्री सीताराम', text: '॥ श्री सीतारामचन्द्राभ्यां नमः ॥', mantra: 'राम' },
  { label: 'जय जगन्नाथ', text: '॥ जय जगन्नाथ महाप्रभु ॥', mantra: 'जगन्नाथ' },
];

export function escHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function stripEmoji(s) {
  return String(s || '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function hexToRgb(hex) {
  const clean = String(hex || '#160A0E').replace(/^#/, '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r, g, b) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`.toUpperCase();
}

export function probeImageDims(absPath) {
  const out = execFileSync(
    'ffprobe',
    ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', absPath],
    { encoding: 'utf8' }
  ).trim();
  const [w, h] = out.split(',').map(Number);
  return { w: w || 1920, h: h || 1080 };
}

export function probeAudioDuration(absPath) {
  const out = execFileSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', absPath],
    { encoding: 'utf8' }
  ).trim();
  return Math.max(5, Math.round(parseFloat(out) * 100) / 100);
}

/**
 * Automatic Intelligent Image Analysis (runs in ~100ms via ffmpeg raw RGB24 sampling):
 * Extracts exact dimensions, edge/ambient colors, 5 harmonized palette swatches, luminance,
 * recommended gradient fill hex, text tone, poster style, and cinema atmosphere mood.
 */
export function analyzeImagePalette(absPath) {
  const { w, h } = probeImageDims(absPath);
  const aspect = w / Math.max(1, h);

  // Sample 48x27 RGB grid using ffmpeg (zero external libraries!)
  const sw = 48;
  const sh = 27;
  const raw = execFileSync(
    'ffmpeg',
    ['-v', 'error', '-i', absPath, '-vf', `scale=${sw}:${sh}:flags=area,format=rgb24`, '-f', 'rawvideo', '-frames:v', '1', '-'],
    { maxBuffer: 1024 * 1024 }
  );

  let sumR = 0, sumG = 0, sumB = 0, cnt = 0;
  let edgeR = 0, edgeG = 0, edgeB = 0, edgeCnt = 0;
  let warmScore = 0, coolScore = 0, roseScore = 0;

  // Quantized color buckets for 5 distinct swatches
  const buckets = new Map();
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      const idx = (y * sw + x) * 3;
      const r = raw[idx] ?? 20;
      const g = raw[idx + 1] ?? 16;
      const b = raw[idx + 2] ?? 14;
      sumR += r; sumG += g; sumB += b; cnt++;

      // Sample left + outer edges more strongly because that is where the seamless gradient blends
      if (x < 10 || x >= sw - 6 || y < 4 || y >= sh - 4) {
        edgeR += r; edgeG += g; edgeB += b; edgeCnt++;
      }

      if (r > b + 20) warmScore++;
      if (b > r + 14 || (g > r + 10 && b >= r)) coolScore++;
      if (r > g + 22 && b > g + 6) roseScore++;

      const qr = (r >> 5) << 5;
      const qg = (g >> 5) << 5;
      const qb = (b >> 5) << 5;
      const key = `${qr},${qg},${qb}`;
      const cur = buckets.get(key) || { r: 0, g: 0, b: 0, n: 0 };
      cur.r += r; cur.g += g; cur.b += b; cur.n++;
      buckets.set(key, cur);
    }
  }

  const avgR = sumR / Math.max(1, cnt);
  const avgG = sumG / Math.max(1, cnt);
  const avgB = sumB / Math.max(1, cnt);
  const eR = edgeR / Math.max(1, edgeCnt);
  const eG = edgeG / Math.max(1, edgeCnt);
  const eB = edgeB / Math.max(1, edgeCnt);

  const avgLum = (0.299 * avgR + 0.587 * avgG + 0.114 * avgB) / 255;
  const edgeLum = (0.299 * eR + 0.587 * eG + 0.114 * eB) / 255;
  const isBrightDaylight = avgLum > 0.58 && edgeLum > 0.52;

  // Build harmonized atmospheric fill hex:
  // - Daylight paintings -> silky sunlit cream/rose tint pulled from the painting's hue
  // - Dark/twilight paintings -> deep velvet shadow pulled from the painting's dominant edge hue
  let gradR, gradG, gradB;
  if (isBrightDaylight) {
    gradR = Math.round(eR * 0.38 + 250 * 0.62);
    gradG = Math.round(eG * 0.38 + 238 * 0.62);
    gradB = Math.round(eB * 0.38 + 216 * 0.62);
  } else {
    // Rich deep ambient tone (luminance capped ~10-16% so white/gold typography glows!)
    const factor = Math.min(0.42, 34 / Math.max(24, (eR + eG + eB) / 3));
    gradR = Math.max(8, Math.min(46, Math.round(eR * factor + avgR * 0.08)));
    gradG = Math.max(7, Math.min(40, Math.round(eG * factor + avgG * 0.08)));
    gradB = Math.max(10, Math.min(54, Math.round(eB * factor + avgB * 0.08)));
  }
  const autoGradHex = rgbToHex(gradR, gradG, gradB);

  // Build 5 distinct swatches (1 auto-veil + 4 distinct quantized clusters)
  const sortedBuckets = [...buckets.values()]
    .sort((a, b) => b.n - a.n)
    .map((bk) => ({ r: bk.r / bk.n, g: bk.g / bk.n, b: bk.b / bk.n }));
  const swatches = [autoGradHex];
  for (const bk of sortedBuckets) {
    if (swatches.length >= 5) break;
    const hex = rgbToHex(bk.r, bk.g, bk.b);
    const tooClose = swatches.some((ex) => {
      const [er, eg, eb] = hexToRgb(ex);
      return Math.hypot(er - bk.r, eg - bk.g, eb - bk.b) < 42;
    });
    if (!tooClose) swatches.push(hex);
  }
  // Ensure at least 5 useful editorial swatches
  const fallbackSwatches = isBrightDaylight
    ? ['#FBF0D9', '#FBE3EA', '#EFE6D2', '#260E14', '#09152E']
    : ['#180A0C', '#081C24', '#1C0913', '#0A132C', '#FBF0D9'];
  for (const fb of fallbackSwatches) {
    if (swatches.length >= 5) break;
    if (!swatches.includes(fb)) swatches.push(fb);
  }

  // Recommend style & video mood automatically
  let recommendedStyle = 'mehfil-shama';
  let recommendedMood = 'mehfil_shama';
  if (isBrightDaylight) {
    recommendedStyle = 'braj-pothi';
    recommendedMood = 'gokul_swarna';
  } else if (coolScore > warmScore * 1.15) {
    recommendedStyle = 'malhar-megh';
    recommendedMood = 'malhar_monsoon';
  } else if (roseScore > cnt * 0.18) {
    recommendedStyle = 'nikunj-shringar';
    recommendedMood = 'nikunj_bihag';
  }

  return {
    width: w,
    height: h,
    aspect: Number(aspect.toFixed(3)),
    isWide: aspect >= 1.38,
    avgLum: Number(avgLum.toFixed(3)),
    textTone: isBrightDaylight ? 'dark' : 'light',
    autoGradHex,
    swatches,
    recommendedStyle,
    recommendedMood,
    textColor: isBrightDaylight ? '#2B140C' : '#FFF6E8',
    watermarkColor: isBrightDaylight ? '#241914' : '#FFF4E0',
  };
}

/**
 * Master ANY size/aspect image (9:16, 1:1, 4:5, 16:9, etc.) into a silky, pixel-free
 * 1920x1080 WebP cinema & poster plate with seamless color-matched gradient autofill.
 */
export function masterImageToPlate(opts) {
  const {
    inputPath,
    outputPath,
    heroSide = 'right', // 'right' => art on right, text space on left; 'left' => art on left, text space on right
    mode = 'auto',      // 'auto' | 'portrait-blend' | 'wide-veil'
    gradHex = '#160C12',
    gradAlpha = 0.90,
    bgBright = -0.05,
    featherRatio = 0.34,
    focalY = 0.22,
    cropTopPct = 0,
    cropBottomPct = 0,
    cropLeftPct = 0,
    cropRightPct = 0,
  } = opts;

  if (!fs.existsSync(inputPath)) throw new Error(`Missing raw image: ${inputPath}`);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });

  const { w: rawW, h: rawH } = probeImageDims(inputPath);
  const cLeft = Math.max(0, Math.min(0.35, Number(cropLeftPct) || 0));
  const cRight = Math.max(0, Math.min(0.35, Number(cropRightPct) || 0));
  const cTop = Math.max(0, Math.min(0.35, Number(cropTopPct) || 0));
  const cBot = Math.max(0, Math.min(0.35, Number(cropBottomPct) || 0));

  const cropX = Math.round(rawW * cLeft);
  const cropY = Math.round(rawH * cTop);
  const cropW = Math.max(64, Math.round(rawW * (1 - cLeft - cRight)));
  const cropH = Math.max(64, Math.round(rawH * (1 - cTop - cBot)));

  const cleanHex = String(gradHex || '#160C12').replace(/^#/, '').slice(0, 6);
  const [gr, gg, gb] = hexToRgb(cleanHex);
  const gA = Math.max(0.05, Math.min(0.99, Number(gradAlpha) || 0.90));
  const effAspect = cropW / cropH;
  const useWideMode = mode === 'wide-veil' || (mode === 'auto' && effAspect >= 1.42);
  const isHeroLeft = heroSide === 'left';
  const fy = Math.max(0, Math.min(1, Number(focalY) ?? 0.22));

  let filter;
  if (useWideMode) {
    // Wide image: fill 1920x1080 cleanly and apply smooth palette-matched cosine veil on text side
    const veilExpr = isHeroLeft
      ? `255*${gA}*(0.5-0.5*cos(PI*min(max((X-560)/1360,0),1)))`
      : `255*${gA}*(0.5+0.5*cos(PI*min(max(X/1340,0),1)))`;
    filter = [
      `[0:v]crop=${cropW}:${cropH}:${cropX}:${cropY},hqdn3d=1.4:1.4:2.2:2.2,scale=1920:1080:force_original_aspect_ratio=increase:flags=lanczos+accurate_rnd+full_chroma_int,crop=1920:1080:(iw-1920)/2:(ih-1080)*${fy.toFixed(2)},format=rgba[base]`,
      `color=c=0x${cleanHex}:s=1920x1080:d=1,format=rgba,geq=r='${gr}':g='${gg}':b='${gb}':a='${veilExpr}'[veil]`,
      `[base][veil]overlay=0:0:format=auto,noise=alls=2:allf=t,format=rgb24[out]`,
    ].join(';');
  } else {
    // Portrait / Square image: ambient blurred cloud + directional palette gradient + silky feathered hero
    let fgH = 1080;
    let fgW = Math.round(fgH * effAspect);
    const isNarrowPortrait = fgW < 860;
    if (isNarrowPortrait) fgW = 860;
    if (fgW > 1320) fgW = 1320;
    const xOffset = isHeroLeft ? 0 : (1920 - fgW);
    const effFeather = isNarrowPortrait ? Math.max(0.38, Number(featherRatio) || 0.34) : (Number(featherRatio) || 0.28);
    const featherW = Math.max(140, Math.min(480, Math.round(fgW * effFeather)));
    const unsharp = cropH > 1180 ? ',unsharp=3:3:0.22:3:3:0.0' : '';

    const bgVeilExpr = isHeroLeft
      ? `255*${gA}*(0.5-0.5*cos(PI*min(max((X-520)/1400,0),1)))`
      : `255*${gA}*(0.5+0.5*cos(PI*min(max(X/1380,0),1)))`;
    const fgAlphaExpr = isHeroLeft
      ? `255*(0.5+0.5*cos(PI*min(max((X-${fgW - featherW})/${featherW},0),1)))`
      : `255*(0.5-0.5*cos(PI*min(max(X/${featherW},0),1)))`;

    filter = [
      `[0:v]crop=${cropW}:${cropH}:${cropX}:${cropY},split=2[srcBg][srcFg]`,
      `[srcBg]scale=480:270:force_original_aspect_ratio=increase:flags=lanczos,crop=480:270,gblur=sigma=38:steps=3,scale=1920:1080:flags=bicubic,eq=saturation=1.08:brightness=${Number(bgBright ?? -0.05).toFixed(2)}:contrast=0.94,format=rgba[bgBlur]`,
      `color=c=0x${cleanHex}:s=1920x1080:d=1,format=rgba,geq=r='${gr}':g='${gg}':b='${gb}':a='${bgVeilExpr}'[gradVeil]`,
      `[bgBlur][gradVeil]overlay=0:0:format=auto[backdrop]`,
      `[srcFg]hqdn3d=1.6:1.6:2.5:2.5,scale=${fgW}:${fgH}:force_original_aspect_ratio=increase:flags=lanczos+accurate_rnd+full_chroma_int,crop=${fgW}:${fgH}:(iw-ow)/2:(ih-oh)*${fy.toFixed(2)}${unsharp},format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='${fgAlphaExpr}'[fgFeathered]`,
      `[backdrop][fgFeathered]overlay=${xOffset}:0:format=auto,noise=alls=2:allf=t,format=rgb24[out]`,
    ].join(';');
  }

  const tmpPng = outputPath.replace(/\.webp$/i, '') + `.${process.pid}.tmp.png`;
  execFileSync(
    'ffmpeg',
    ['-v', 'error', '-y', '-i', inputPath, '-filter_complex', filter, '-map', '[out]', '-frames:v', '1', tmpPng],
    { stdio: 'pipe' }
  );
  execFileSync('cwebp', ['-quiet', '-q', '92', '-m', '5', tmpPng, '-o', outputPath], { stdio: 'pipe' });
  try { fs.unlinkSync(tmpPng); } catch {}

  const kb = Math.round(fs.statSync(outputPath).size / 1024);
  return { outputPath, rawW, rawH, kb, mode: useWideMode ? 'wide-veil' : 'portrait-blend' };
}

export function chooseStyleAndSacredMeta(video) {
  const slug = String(video.slug || '').toLowerCase();

  let mantra = 'राधे';
  let invocation = '॥ श्री राधावल्लभ लाल की जय ॥';
  if (slug.includes('shiv') || slug.includes('mahadev') || slug.includes('rudra')) {
    mantra = 'शिव';
    invocation = '॥ ॐ नमः शिवाय ॥';
  } else if (slug.includes('navdha-bhakti') || slug.includes('ramcharitmanas') || slug.includes('bal-ram') || slug.includes('hanuman') || slug.includes('ram-ratan')) {
    mantra = 'राम';
    invocation = '॥ श्री सीतारामचन्द्राभ्यां नमः ॥';
  } else if (slug.includes('neela-saila') || slug.includes('jagannath')) {
    mantra = 'जगन्नाथ';
    invocation = '॥ जय जगन्नाथ महाप्रभु ॥';
  } else if (
    slug.includes('gita') || slug.includes('bhishma') || slug.includes('kunti') || slug.includes('damodara') ||
    slug.includes('giridhar') || slug.includes('maiya') || slug.includes('jashoda') || slug.includes('vatsalya') ||
    slug.includes('jago') || slug.includes('mohan-jaag') || slug.includes('kanhaiya') || slug.includes('yeh-dhan-dharm') ||
    slug.includes('nand-bhawan') || slug.includes('kamal-mukh') || slug.includes('nain-bhari')
  ) {
    mantra = 'कृष्ण';
    invocation = '॥ श्री गिरिराज धरण की जय ॥';
  }

  let style = video.style || 'sadhak-lotus';
  if (!video.style) {
    if (slug.includes('ghazal') || slug.includes('shayari') || slug.includes('ghalib') || slug.includes('khusrau') || slug.includes('mir') || slug.includes('zafar') || slug.includes('antim-shwas') || slug.includes('aarti-kije')) {
      style = 'mehfil-shama';
    } else if (slug.includes('bhijat-kab-dekhon') || slug.includes('shyama-ju-ke-charnan') || slug.includes('nain-bhari-dekhyau') || slug.includes('muztar') || slug.includes('krishnashtakam') || slug.includes('mohan-radhe')) {
      style = 'malhar-megh';
    } else if (slug.includes('yah-tan-naval-kunwar') || slug.includes('bihari-tere-naina') || slug.includes('kamal-mukh-dekhat') || slug.includes('joi-joi-pyaro') || slug.includes('piya-bin-suno-hamaro') || slug.includes('ati-sudho-saneh') || slug.includes('tero-mukh') || slug.includes('shri-radhe-radhe') || slug.includes('hamarein-mayi') || slug.includes('yugal-naam') || slug.includes('radha-naam-rato') || slug.includes('tero-kripa') || slug.includes('kripa-drishti') || slug.includes('shriban-dham')) {
      style = 'nikunj-shringar';
    } else if (video.textTone === 'dark' || slug.includes('maiya') || slug.includes('jago') || slug.includes('mohan-jaag') || slug.includes('vatsalya') || slug.includes('jashoda') || slug.includes('kanhaiya') || slug.includes('kesar') || slug.includes('yeh-dhan-dharm') || slug.includes('nand-bhawan') || slug.includes('payo-ji') || slug.includes('charan-kamal') || slug.includes('ladili') || slug.includes('braj-ki-raj') || slug.includes('vrindavan-ke-rookh') || slug.includes('hare-krishna-kirtan')) {
      style = 'braj-pothi';
    } else if (slug.includes('talhati') || slug.includes('kelimal') || slug.includes('chaurasi') || slug.includes('sahaj-jori') || slug.includes('nikunj') || slug.includes('radhavallabh') || slug.includes('shyama') || slug.includes('charanaravind') || slug.includes('hori') || slug.includes('fagun') || slug.includes('rang-ranchi') || slug.includes('pragatyo')) {
      style = 'talhati-dark';
    } else if (slug.includes('shiv') || slug.includes('navdha-bhakti') || slug.includes('bal-ram') || slug.includes('raas') || slug.includes('neela-saila') || slug.includes('banke-bihari') || slug.includes('bansi-jamuna') || slug.includes('vrindavan-kyon') || slug.includes('giridhar')) {
      style = 'kripa-mantra';
    } else {
      style = 'sadhak-lotus';
    }
  }

  return {
    style,
    mantra: video.mantra || mantra,
    invocation: video.invocation || invocation,
  };
}

function goldLotusDividerSvg(width = 500, flipped = false) {
  const gid = flipped ? 'lfGBot' : 'lfGTop';
  return `<svg width="${width}" height="36" viewBox="0 0 500 36" style="display:block;${flipped ? 'transform:scaleY(-1);' : ''}filter:drop-shadow(0 2px 7px rgba(0,0,0,0.88));" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#F5D061" stop-opacity="0"/>
        <stop offset="24%" stop-color="#FFD86B" stop-opacity="0.96"/>
        <stop offset="50%" stop-color="#FFF7D6" stop-opacity="1"/>
        <stop offset="76%" stop-color="#FFD86B" stop-opacity="0.96"/>
        <stop offset="100%" stop-color="#F5D061" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <line x1="12" y1="23" x2="204" y2="23" stroke="url(#${gid})" stroke-width="2.4"/>
    <line x1="296" y1="23" x2="488" y2="23" stroke="url(#${gid})" stroke-width="2.4"/>
    <polygon points="190,23 197,17 204,23 197,29" fill="#FFEC9E"/>
    <polygon points="296,23 303,17 310,23 303,29" fill="#FFEC9E"/>
    <g transform="translate(250,23)" fill="rgba(255,230,153,0.22)" stroke="#FFEC9E" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M0,-19 C7,-11 7,-3 0,2 C-7,-3 -7,-11 0,-19 Z"/>
      <path d="M-3,-2 C-13,-15 -21,-10 -16,1 C-12,3 -6,2 -3,-2 Z"/>
      <path d="M3,-2 C13,-15 21,-10 16,1 C12,3 6,2 3,-2 Z"/>
      <path d="M-9,1 C-21,-8 -29,-2 -24,4 C-19,6 -12,4 -9,1 Z"/>
      <path d="M9,1 C21,-8 29,-2 24,4 C19,6 12,4 9,1 Z"/>
      <circle cx="0" cy="-22" r="2.2" fill="#FFF9E0" stroke="none"/>
    </g>
  </svg>`;
}

function starSparkle(top, left, size = 24) {
  return `<svg style="position:absolute;top:${top}px;left:${left}px;width:${size}px;height:${size}px;pointer-events:none;z-index:20;filter:drop-shadow(0 0 8px #FDE047);" viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
    <path d="M16 0 C17 11 21 15 32 16 C21 17 17 21 16 32 C15 21 11 17 0 16 C11 15 15 11 16 0 Z" fill="#FFFBEB"/>
  </svg>`;
}

/**
 * Shared 7-Style Pixel-Exact 1280x720 YouTube Poster Renderer
 * Supports both batch CLI defaults AND full Studio visual customization overrides.
 */
export function buildPosterHtml(video, portOrBase) {
  const { style, mantra, invocation } = chooseStyleAndSacredMeta(video);
  const baseUrl = typeof portOrBase === 'number' ? `http://127.0.0.1:${portOrBase}` : String(portOrBase || '');
  const isRight = video.textSide === 'right';
  const imgName = String(video.heroImage || '').toLowerCase();
  const imgUrl = /^https?:\/\//i.test(String(video.heroImage || ''))
    ? video.heroImage
    : `${baseUrl}/${String(video.heroImage || '').replace(/^\/+/, '')}`;
  const logoUrl = `${baseUrl}/scratch/production-videos/assets/vrindopnishad-white-logo.png`;

  const line1 = String(video.thumbnailLine1 ?? video.line1 ?? '').trim();
  const line2 = String(video.thumbnailLine2 ?? video.line2 ?? video.thumbnailHeadline ?? '').trim();
  const sub = String(video.thumbnailSubline ?? video.sub ?? '').trim();
  const badge = stripEmoji(video.thumbnailBadge ?? video.badge ?? '');
  const brandText = String(video.brandText ?? 'वृन्दोपनिषद्').trim();
  const showBrand = video.showBrand !== false;
  const showInvocation = video.showInvocation !== false;
  const brandPos = video.brandPos || 'auto'; // 'auto' | 'top-right' | 'top-left'

  // Optional native Studio overrides (undefined => exact proven defaults!)
  const ov = video.overrides || {};
  const align = ov.textAlign || 'center';
  const alignItems = align === 'left' ? 'flex-start' : align === 'right' ? 'flex-end' : 'center';
  const offsetX = Number(ov.offsetX || 0);
  const offsetY = Number(ov.offsetY || 0);
  const veilScale = ov.veilOpacity !== undefined ? Number(ov.veilOpacity) : 1.0;
  const fontL1Css = ov.fontL1 ? `'${ov.fontL1}','Noto Serif Devanagari',serif` : null;
  const fontL2Css = ov.fontL2 ? `'${ov.fontL2}','Noto Serif Devanagari',serif` : null;
  const fontSubCss = ov.fontSub ? `'${ov.fontSub}','Laila',serif` : null;
  const brandSideCss = brandPos === 'top-left' ? 'left:28px;right:auto;' : brandPos === 'top-right' ? 'right:28px;left:auto;' : (isRight ? 'left:28px;right:auto;' : 'right:28px;left:auto;');
  const stackTransform = `translate(${offsetX}px, calc(-50% + ${offsetY}px))`;

  const fontLinks = `
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Laila:wght@600;700&family=Noto+Serif+Devanagari:wght@700;800;900&family=Rozha+One&family=Yatra+One&display=swap" rel="stylesheet" />
  `;

  // Helper to build custom gradient for L2 if user customized colors
  const customL2Grad = ov.l2GradStart && ov.l2GradEnd
    ? `linear-gradient(180deg, ${ov.l2GradStart} 0%, ${ov.l2GradMid || ov.l2GradStart} 48%, ${ov.l2GradEnd} 100%)`
    : null;
  const bgTintRgb = ov.bgTintHex ? hexToRgb(ov.bgTintHex).join(',') : null;

  // STYLE 1: SADHAK ROYAL LOTUS
  if (style === 'sadhak-lotus') {
    const dir = isRight ? '270deg' : '90deg';
    const l1Size = Number(ov.sizeL1 || (line1.length > 15 ? 78 : 90));
    const l2Size = Number(ov.sizeL2 || (line2.length > 15 ? 108 : line2.length > 11 ? 124 : 144));
    const subSize = Number(ov.sizeSub || 33);
    const rgb1 = bgTintRgb || '10,18,54';
    const rgb2 = bgTintRgb || '15,27,78';
    return `<!doctype html><html lang="hi"><head><meta charset="UTF-8"/>${fontLinks}<style>
      *{box-sizing:border-box;margin:0;padding:0;}
      html,body{width:1280px;height:720px;overflow:hidden;background:#091128;-webkit-font-smoothing:antialiased;}
      .c{position:relative;width:1280px;height:720px;overflow:hidden;}
      .bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 15%;filter:saturate(1.24) contrast(1.08) brightness(1.06);}
      .veil{position:absolute;inset:0;opacity:${veilScale.toFixed(2)};background:linear-gradient(${dir}, rgba(${rgb1},0.92) 0%, rgba(${rgb2},0.78) 44%, rgba(${rgb2},0.16) 66%, rgba(${rgb1},0) 80%);}
      .glow{position:absolute;inset:0;background:radial-gradient(ellipse 46% 54% at ${isRight?'72%':'28%'} 48%, rgba(255,204,77,0.24) 0%, rgba(0,0,0,0) 70%),radial-gradient(ellipse 38% 46% at ${isRight?'82%':'18%'} 22%, rgba(56,112,245,0.20) 0%, rgba(0,0,0,0) 72%);pointer-events:none;}
      .brand{position:absolute;top:24px;${brandSideCss}display:${showBrand?'flex':'none'};align-items:center;gap:10px;z-index:15;opacity:0.96;}
      .brand img{width:38px;height:38px;object-fit:contain;filter:drop-shadow(0 2px 8px rgba(0,0,0,0.88));}
      .brand span{font-family:'Laila',serif;font-size:22px;font-weight:700;letter-spacing:0.04em;color:#FFFFFF;text-shadow:0 2px 8px rgba(0,0,0,0.9);}
      .stack{position:absolute;top:50%;transform:${stackTransform};${isRight?'right:40px;':'left:40px;'}width:695px;display:flex;flex-direction:column;align-items:${alignItems};text-align:${align};z-index:12;}
      .title-wrap{margin:14px 0 12px 0;display:flex;flex-direction:column;align-items:${alignItems};gap:6px;}
      .l1{font-family:${fontL1Css || "'Yatra One','Noto Serif Devanagari',serif"};font-size:${l1Size}px;line-height:1.14;color:${ov.l1Color || '#FFFFFF'};text-shadow:0 5px 18px rgba(0,0,0,0.92),0 2px 4px rgba(0,0,0,0.95);}
      .l2{font-family:${fontL2Css || "'Yatra One','Noto Serif Devanagari',serif"};font-size:${l2Size}px;line-height:${ov.lineHeightL2 || 1.24};background:${customL2Grad || 'linear-gradient(180deg,#FFFDF0 0%,#FFE066 44%,#F59E0B 100%)'};-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 6px 10px rgba(0,0,0,0.96)) drop-shadow(0 0 28px rgba(251,191,36,0.50));padding:36px 28px 26px 28px;margin:-28px -28px -12px -28px;}
      .danda-sub{margin-top:16px;font-family:${fontSubCss || "'Laila','Noto Serif Devanagari',serif"};font-size:${subSize}px;font-weight:700;color:${ov.subColor || '#FFF9EB'};letter-spacing:0.03em;text-shadow:0 3px 12px rgba(0,0,0,0.95);}
    </style></head><body><div class="c">
      <img class="bg" src="${imgUrl}"/><div class="veil"></div><div class="glow"></div>
      <div class="brand"><img src="${logoUrl}"/><span>${escHtml(brandText)}</span></div>
      <div class="stack">
        ${goldLotusDividerSvg(520, false)}
        <div class="title-wrap">${line1 ? `<div class="l1">${escHtml(line1)}</div>` : ''}<div class="l2">${escHtml(line2)}</div></div>
        ${goldLotusDividerSvg(520, true)}
        ${sub ? `<div class="danda-sub">॥ ${escHtml(sub)} ॥</div>` : ''}
      </div>
    </div></body></html>`;
  }

  // STYLE 2: KRIPA MANTRA GLOW
  if (style === 'kripa-mantra') {
    const dir = isRight ? '270deg' : '90deg';
    const l1Size = Number(ov.sizeL1 || (line1.length > 15 ? 58 : 68));
    const l2Size = Number(ov.sizeL2 || (line2.length > 14 ? 98 : line2.length > 10 ? 112 : 126));
    const subSize = Number(ov.sizeSub || 25);
    const rgb1 = bgTintRgb || '6,13,26';
    const rgb2 = bgTintRgb || '8,16,32';
    const mantraGrid = Array.from({ length: 24 }, (_, idx) => {
      const r = Math.floor(idx / 4);
      const col = idx % 4;
      return `<span style="position:absolute;left:${col * 200 + (r % 2 ? 70 : -10)}px;top:${r * 125 + 18}px;font-family:'Rozha One',serif;font-size:62px;color:#E2E8F0;opacity:0.055;pointer-events:none;white-space:nowrap;">${escHtml(mantra)}</span>`;
    }).join('');
    return `<!doctype html><html lang="hi"><head><meta charset="UTF-8"/>${fontLinks}<style>
      *{box-sizing:border-box;margin:0;padding:0;}
      html,body{width:1280px;height:720px;overflow:hidden;background:#07101E;-webkit-font-smoothing:antialiased;}
      .c{position:relative;width:1280px;height:720px;overflow:hidden;}
      .bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 15%;filter:saturate(1.22) contrast(1.08) brightness(1.04);}
      .veil{position:absolute;inset:0;opacity:${veilScale.toFixed(2)};background:linear-gradient(${dir}, rgba(${rgb1},0.92) 0%, rgba(${rgb2},0.76) 44%, rgba(${rgb2},0.14) 68%, rgba(${rgb1},0) 84%);}
      .mantras{position:absolute;inset:0;width:760px;${isRight?'left:auto;right:0;':'left:0;'}overflow:hidden;z-index:4;}
      .warm-corner{position:absolute;bottom:-80px;${isRight?'right:-80px;':'left:-80px;'}width:480px;height:380px;border-radius:50%;background:radial-gradient(circle,rgba(234,138,32,0.34) 0%,rgba(234,138,32,0) 72%);pointer-events:none;z-index:5;}
      .crest{position:absolute;top:22px;${brandSideCss}width:68px;height:68px;border-radius:50%;border:1.5px solid rgba(255,255,255,0.48);background:rgba(6,12,24,0.62);display:${showBrand?'flex':'none'};align-items:center;justify-content:center;z-index:15;box-shadow:0 4px 16px rgba(0,0,0,0.65);}
      .crest img{width:44px;height:44px;object-fit:contain;filter:drop-shadow(0 2px 6px rgba(0,0,0,0.8));}
      .stack{position:absolute;top:51%;transform:${stackTransform};${isRight?'right:52px;':'left:52px;'}width:670px;display:flex;flex-direction:column;align-items:${alignItems};text-align:${align};z-index:12;}
      .presents{font-family:'Laila',serif;font-size:28px;font-weight:700;letter-spacing:0.04em;color:#FFF6DE;text-shadow:0 2px 10px rgba(0,0,0,0.95);margin-bottom:2px;display:${showBrand?'block':'none'};}
      .presents-sub{font-family:'Laila',serif;font-size:16px;font-weight:600;letter-spacing:0.08em;color:#E8C97E;margin-bottom:16px;display:${showBrand?'block':'none'};}
      .l1{font-family:${fontL1Css || "'Yatra One','Noto Serif Devanagari',serif"};font-size:${l1Size}px;line-height:1.24;background:${ov.l1Color ? `linear-gradient(180deg,${ov.l1Color},${ov.l1Color})` : 'linear-gradient(180deg,#FFFDF2 0%,#FFE184 65%,#F0A922 100%)'};-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 4px 10px rgba(0,0,0,0.95)) drop-shadow(0 0 18px rgba(251,191,36,0.45));padding:36px 26px 20px 26px;margin:-28px -26px -12px -26px;}
      .l2{font-family:${fontL2Css || "'Yatra One','Noto Serif Devanagari',serif"};font-size:${l2Size}px;line-height:${ov.lineHeightL2 || 1.24};background:${customL2Grad || 'linear-gradient(180deg,#FFFFFF 0%,#FFE694 42%,#F59E0B 88%,#FFDF7A 100%)'};-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 7px 12px rgba(0,0,0,0.96)) drop-shadow(0 0 32px rgba(245,158,11,0.55));padding:36px 28px 26px 28px;margin:-28px -28px -12px -28px;}
      .swash{width:460px;height:28px;margin-top:2px;filter:drop-shadow(0 0 12px rgba(251,191,36,0.7));}
      .sub{margin-top:10px;font-family:${fontSubCss || "'Laila',serif"};font-size:${subSize}px;font-weight:600;color:${ov.subColor || '#F8E7BE'};letter-spacing:0.04em;text-shadow:0 2px 12px rgba(0,0,0,0.95);}
    </style></head><body><div class="c">
      <img class="bg" src="${imgUrl}"/><div class="veil"></div><div class="mantras">${mantraGrid}</div><div class="warm-corner"></div>
      <div class="crest"><img src="${logoUrl}"/></div>
      ${starSparkle(242, isRight ? 1140 : 120, 28)}${starSparkle(436, isRight ? 690 : 540, 22)}${starSparkle(468, isRight ? 1050 : 210, 18)}
      <div class="stack">
        <div class="presents">${escHtml(brandText)}</div><div class="presents-sub">प्रस्तुति</div>
        ${line1 ? `<div class="l1">${escHtml(line1)}</div>` : ''}<div class="l2">${escHtml(line2)}</div>
        <svg class="swash" viewBox="0 0 460 28" xmlns="http://www.w3.org/2000/svg"><path d="M24,18 C110,4 220,26 360,12 C405,7 438,14 446,8" fill="none" stroke="#FFE48F" stroke-width="3.2" stroke-linecap="round"/><circle cx="24" cy="18" r="4.5" fill="#FFFBEB"/></svg>
        ${sub ? `<div class="sub">${escHtml(sub)}</div>` : ''}
      </div>
    </div></body></html>`;
  }

  // STYLE 3: TALHATI HERITAGE DARK
  if (style === 'talhati-dark') {
    const dir = isRight ? '270deg' : '90deg';
    const l1Size = Number(ov.sizeL1 || (line1.length > 15 ? 60 : 70));
    const l2Size = Number(ov.sizeL2 || (line2.length > 14 ? 98 : line2.length > 10 ? 116 : 134));
    const subSize = Number(ov.sizeSub || 28);
    const rgb1 = bgTintRgb || '22,14,12';
    const rgb2 = bgTintRgb || '28,17,14';
    return `<!doctype html><html lang="hi"><head><meta charset="UTF-8"/>${fontLinks}<style>
      *{box-sizing:border-box;margin:0;padding:0;}
      html,body{width:1280px;height:720px;overflow:hidden;background:#16100E;-webkit-font-smoothing:antialiased;}
      .c{position:relative;width:1280px;height:720px;overflow:hidden;}
      .bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 15%;filter:saturate(1.22) contrast(1.08) brightness(1.04);}
      .veil{position:absolute;inset:0;opacity:${veilScale.toFixed(2)};background:linear-gradient(${dir}, rgba(${rgb1},0.92) 0%, rgba(${rgb2},0.78) 44%, rgba(${rgb2},0.16) 66%, rgba(${rgb1},0) 82%);}
      .top-inv{position:absolute;top:24px;left:50%;transform:translateX(-50%);z-index:15;display:${showInvocation?'block':'none'};font-family:'Laila','Noto Serif Devanagari',serif;font-size:22px;font-weight:700;color:#F6E3B4;letter-spacing:0.05em;text-shadow:0 2px 12px rgba(0,0,0,0.95);white-space:nowrap;}
      .seal{position:absolute;top:22px;${brandSideCss}width:64px;height:64px;border-radius:50%;background:rgba(16,10,8,0.68);display:${showBrand?'flex':'none'};align-items:center;justify-content:center;z-index:15;box-shadow:0 4px 16px rgba(0,0,0,0.72);border:1.5px solid rgba(255,230,153,0.68);}
      .seal img{width:42px;height:42px;object-fit:contain;filter:drop-shadow(0 2px 6px rgba(0,0,0,0.8));}
      .stack{position:absolute;top:53%;transform:${stackTransform};${isRight?'right:46px;':'left:46px;'}width:675px;display:flex;flex-direction:column;align-items:${alignItems};text-align:${align};z-index:12;}
      .eyebrow{font-family:'Laila',serif;font-size:28px;font-weight:700;color:#FBBF24;text-shadow:0 2px 10px rgba(0,0,0,0.95);margin-bottom:8px;letter-spacing:0.02em;display:${badge?'block':'none'};}
      .l1{font-family:${fontL1Css || "'Rozha One','Noto Serif Devanagari',serif"};font-size:${l1Size}px;line-height:1.14;color:${ov.l1Color || '#FFFDF8'};text-shadow:0 5px 14px rgba(0,0,0,0.95);}
      .l2{font-family:${fontL2Css || "'Rozha One','Noto Serif Devanagari',serif"};font-size:${l2Size}px;line-height:${ov.lineHeightL2 || 1.08};color:${ov.l2GradMid || '#FFCA1A'};text-shadow:0 6px 0 #3B1805, 0 12px 26px rgba(0,0,0,0.95), 0 0 28px rgba(255,202,26,0.34);margin:4px 0 12px 0;}
      .author{font-family:${fontSubCss || "'Laila','Noto Serif Devanagari',serif"};font-size:${subSize}px;font-weight:700;color:${ov.subColor || '#F5E6CC'};text-shadow:0 2px 10px rgba(0,0,0,0.95);margin-bottom:16px;}
      .credit{font-family:'Laila',serif;font-size:21px;font-weight:600;color:#D6C4A8;letter-spacing:0.04em;text-shadow:0 2px 8px rgba(0,0,0,0.95);display:${showBrand?'block':'none'};}
      .credit strong{display:block;font-size:26px;color:#FFF4D6;margin-top:2px;}
    </style></head><body><div class="c">
      <img class="bg" src="${imgUrl}"/><div class="veil"></div>
      <div class="top-inv">${escHtml(invocation)}</div>
      <div class="seal"><img src="${logoUrl}"/></div>
      <div class="stack">
        <div class="eyebrow">${escHtml(badge)}</div>
        ${line1 ? `<div class="l1">${escHtml(line1)}</div>` : ''}<div class="l2">${escHtml(line2)}</div>
        ${sub ? `<div class="author">॥ ${escHtml(sub)} ॥</div>` : ''}
        <div class="credit">प्रस्तुति<strong>${escHtml(brandText)}</strong></div>
      </div>
    </div></body></html>`;
  }

  // STYLE 5: MALHAR MEGH MONSOON
  if (style === 'malhar-megh') {
    const dir = isRight ? '270deg' : '90deg';
    const l1Size = Number(ov.sizeL1 || (line1.length > 15 ? 64 : 76));
    const l2Size = Number(ov.sizeL2 || (line2.length > 16 ? 82 : line2.length > 11 ? 98 : 118));
    const subSize = Number(ov.sizeSub || 30);
    const rgb1 = bgTintRgb || '5,22,34';
    const rgb2 = bgTintRgb || '8,34,50';
    const rainLines = Array.from({ length: 24 }, (_, i) => {
      const x = (i * 53 + 20) % 820;
      const y = (i * 97 + 16) % 620;
      const len = 46 + (i % 4) * 22;
      return `<line x1="${x}" y1="${y}" x2="${x - len * 0.24}" y2="${y + len}" stroke="${i % 4 === 0 ? '#FDE68A' : '#BAE6FD'}" stroke-width="1.5" stroke-linecap="round" opacity="${(0.09 + (i % 3) * 0.05).toFixed(2)}"/>`;
    }).join('');
    return `<!doctype html><html lang="hi"><head><meta charset="UTF-8"/>${fontLinks}<style>
      *{box-sizing:border-box;margin:0;padding:0;}
      html,body{width:1280px;height:720px;overflow:hidden;background:#051520;-webkit-font-smoothing:antialiased;}
      .c{position:relative;width:1280px;height:720px;overflow:hidden;}
      .bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 15%;filter:saturate(1.24) contrast(1.08) brightness(1.05);}
      .veil{position:absolute;inset:0;opacity:${veilScale.toFixed(2)};background:linear-gradient(${dir}, rgba(${rgb1},0.93) 0%, rgba(${rgb2},0.80) 44%, rgba(${rgb2},0.16) 67%, rgba(${rgb1},0) 82%);}
      .rain-svg{position:absolute;inset:0;width:820px;height:720px;${isRight?'left:auto;right:0;':'left:0;'}pointer-events:none;z-index:5;}
      .glow{position:absolute;inset:0;background:radial-gradient(ellipse 48% 54% at ${isRight?'72%':'28%'} 48%, rgba(251,191,36,0.20) 0%, rgba(56,189,248,0.08) 54%, rgba(0,0,0,0) 76%);pointer-events:none;z-index:4;}
      .brand{position:absolute;top:24px;${brandSideCss}display:${showBrand?'flex':'none'};align-items:center;gap:10px;z-index:15;}
      .brand img{width:40px;height:40px;object-fit:contain;filter:drop-shadow(0 2px 8px rgba(0,0,0,0.9));}
      .brand span{font-family:'Laila',serif;font-size:22px;font-weight:700;letter-spacing:0.04em;color:#FFFFFF;text-shadow:0 2px 8px rgba(0,0,0,0.92);}
      .stack{position:absolute;top:51%;transform:${stackTransform};${isRight?'right:40px;':'left:40px;'}width:695px;display:flex;flex-direction:column;align-items:${alignItems};text-align:${align};z-index:12;}
      .l1{font-family:${fontL1Css || "'Laila','Noto Serif Devanagari',serif"};font-weight:700;font-size:${l1Size}px;line-height:1.22;color:${ov.l1Color || '#FFFFFF'};text-shadow:0 5px 18px rgba(0,0,0,0.95);}
      .l2{font-family:${fontL2Css || "'Noto Serif Devanagari','Laila',serif"};font-weight:900;font-size:${l2Size}px;line-height:${ov.lineHeightL2 || 1.24};background:${customL2Grad || 'linear-gradient(180deg,#FFFDF2 0%,#FFE066 48%,#F59E0B 100%)'};-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 6px 12px rgba(0,0,0,0.96)) drop-shadow(0 0 26px rgba(251,191,36,0.45));padding:36px 28px 26px 28px;margin:-28px -28px -12px -28px;}
      .sub{margin-top:16px;font-family:${fontSubCss || "'Laila',serif"};font-size:${subSize}px;font-weight:700;color:${ov.subColor || '#E0F2FE'};text-shadow:0 3px 12px rgba(0,0,0,0.95);}
    </style></head><body><div class="c">
      <img class="bg" src="${imgUrl}"/><div class="veil"></div><div class="glow"></div>
      <svg class="rain-svg" viewBox="0 0 820 720" xmlns="http://www.w3.org/2000/svg">${rainLines}</svg>
      <div class="brand"><img src="${logoUrl}"/><span>${escHtml(brandText)}</span></div>
      <div class="stack">
        ${line1 ? `<div class="l1">${escHtml(line1)}</div>` : ''}<div class="l2">${escHtml(line2)}</div>
        ${sub ? `<div class="sub">॥ ${escHtml(sub)} ॥</div>` : ''}
      </div>
    </div></body></html>`;
  }

  // STYLE 6: NIKUNJ SHRINGAR
  if (style === 'nikunj-shringar') {
    const dir = isRight ? '270deg' : '90deg';
    const l1Size = Number(ov.sizeL1 || (line1.length > 15 ? 64 : 76));
    const l2Size = Number(ov.sizeL2 || (line2.length > 15 ? 86 : line2.length > 11 ? 102 : 122));
    const subSize = Number(ov.sizeSub || 30);
    const rgb1 = bgTintRgb || '30,9,19';
    const rgb2 = bgTintRgb || '48,15,30';
    return `<!doctype html><html lang="hi"><head><meta charset="UTF-8"/>${fontLinks}<style>
      *{box-sizing:border-box;margin:0;padding:0;}
      html,body{width:1280px;height:720px;overflow:hidden;background:#1C0913;-webkit-font-smoothing:antialiased;}
      .c{position:relative;width:1280px;height:720px;overflow:hidden;}
      .bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 15%;filter:saturate(1.24) contrast(1.07) brightness(1.05);}
      .veil{position:absolute;inset:0;opacity:${veilScale.toFixed(2)};background:linear-gradient(${dir}, rgba(${rgb1},0.94) 0%, rgba(${rgb2},0.80) 45%, rgba(${rgb2},0.16) 67%, rgba(${rgb1},0) 82%);}
      .glow{position:absolute;inset:0;background:radial-gradient(ellipse 48% 56% at ${isRight?'72%':'28%'} 50%, rgba(251,191,100,0.22) 0%, rgba(244,114,182,0.08) 54%, rgba(0,0,0,0) 76%);pointer-events:none;z-index:4;}
      .brand{position:absolute;top:24px;${brandSideCss}display:${showBrand?'flex':'none'};align-items:center;gap:10px;z-index:15;}
      .brand img{width:40px;height:40px;object-fit:contain;filter:drop-shadow(0 2px 8px rgba(0,0,0,0.9));}
      .brand span{font-family:'Laila',serif;font-size:22px;font-weight:700;letter-spacing:0.04em;color:#FFF8EB;text-shadow:0 2px 8px rgba(0,0,0,0.92);}
      .stack{position:absolute;top:51%;transform:${stackTransform};${isRight?'right:40px;':'left:40px;'}width:690px;display:flex;flex-direction:column;align-items:${alignItems};text-align:${align};z-index:12;}
      .l1{font-family:${fontL1Css || "'Laila','Noto Serif Devanagari',serif"};font-weight:700;font-size:${l1Size}px;line-height:1.22;color:${ov.l1Color || '#FFFDF7'};text-shadow:0 5px 18px rgba(0,0,0,0.95);}
      .l2{font-family:${fontL2Css || "'Noto Serif Devanagari','Laila',serif"};font-weight:900;font-size:${l2Size}px;line-height:${ov.lineHeightL2 || 1.24};background:${customL2Grad || 'linear-gradient(180deg,#FFFFFF 0%,#FFE694 46%,#F59E0B 100%)'};-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 6px 12px rgba(0,0,0,0.96)) drop-shadow(0 0 28px rgba(245,158,11,0.48));padding:36px 28px 26px 28px;margin:-28px -28px -12px -28px;}
      .sub{margin-top:16px;font-family:${fontSubCss || "'Laila',serif"};font-size:${subSize}px;font-weight:700;color:${ov.subColor || '#FCE7F3'};text-shadow:0 3px 12px rgba(0,0,0,0.95);}
    </style></head><body><div class="c">
      <img class="bg" src="${imgUrl}"/><div class="veil"></div><div class="glow"></div>
      <div class="brand"><img src="${logoUrl}"/><span>${escHtml(brandText)}</span></div>
      <div class="stack">
        ${line1 ? `<div class="l1">${escHtml(line1)}</div>` : ''}<div class="l2">${escHtml(line2)}</div>
        ${sub ? `<div class="sub">॥ ${escHtml(sub)} ॥</div>` : ''}
      </div>
    </div></body></html>`;
  }

  // STYLE 7: MEHFIL SHAMA NOIR
  if (style === 'mehfil-shama') {
    const dir = isRight ? '270deg' : '90deg';
    const l1Size = Number(ov.sizeL1 || (line1.length > 15 ? 60 : 72));
    const l2Size = Number(ov.sizeL2 || (line2.length > 16 ? 78 : line2.length > 12 ? 96 : 116));
    const subSize = Number(ov.sizeSub || 29);
    const rgb1 = bgTintRgb || '14,6,10';
    const rgb2 = bgTintRgb || '24,10,16';
    return `<!doctype html><html lang="hi"><head><meta charset="UTF-8"/>${fontLinks}<style>
      *{box-sizing:border-box;margin:0;padding:0;}
      html,body{width:1280px;height:720px;overflow:hidden;background:#0F070B;-webkit-font-smoothing:antialiased;}
      .c{position:relative;width:1280px;height:720px;overflow:hidden;}
      .bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 15%;filter:saturate(1.16) contrast(1.10) brightness(0.98);}
      .veil{position:absolute;inset:0;opacity:${veilScale.toFixed(2)};background:linear-gradient(${dir}, rgba(${rgb1},0.95) 0%, rgba(${rgb2},0.84) 46%, rgba(${rgb2},0.18) 68%, rgba(${rgb1},0) 84%);}
      .shama{position:absolute;inset:0;background:radial-gradient(ellipse 46% 58% at ${isRight?'72%':'28%'} 52%, rgba(245,158,11,0.24) 0%, rgba(190,24,93,0.08) 52%, rgba(0,0,0,0) 76%);pointer-events:none;z-index:4;}
      .brand{position:absolute;top:24px;${brandSideCss}display:${showBrand?'flex':'none'};align-items:center;gap:10px;z-index:15;}
      .brand img{width:40px;height:40px;object-fit:contain;filter:drop-shadow(0 2px 8px rgba(0,0,0,0.9));}
      .brand span{font-family:'Laila',serif;font-size:22px;font-weight:700;letter-spacing:0.04em;color:#FFF5E1;text-shadow:0 2px 8px rgba(0,0,0,0.92);}
      .stack{position:absolute;top:51%;transform:${stackTransform};${isRight?'right:42px;':'left:42px;'}width:690px;display:flex;flex-direction:column;align-items:${alignItems};text-align:${align};z-index:12;}
      .l1{font-family:${fontL1Css || "'Laila','Noto Serif Devanagari',serif"};font-weight:700;font-size:${l1Size}px;line-height:1.22;color:${ov.l1Color || '#FFFDF8'};text-shadow:0 5px 18px rgba(0,0,0,0.96);}
      .l2{font-family:${fontL2Css || "'Noto Serif Devanagari','Laila',serif"};font-weight:900;font-size:${l2Size}px;line-height:${ov.lineHeightL2 || 1.24};background:${customL2Grad || 'linear-gradient(180deg,#FFFDF2 0%,#FDE08A 48%,#EA8C1E 100%)'};-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 6px 12px rgba(0,0,0,0.96)) drop-shadow(0 0 28px rgba(245,158,11,0.48));padding:36px 28px 26px 28px;margin:-28px -28px -12px -28px;}
      .sub{margin-top:16px;font-family:${fontSubCss || "'Laila',serif"};font-size:${subSize}px;font-weight:700;color:${ov.subColor || '#FCE7F3'};text-shadow:0 3px 12px rgba(0,0,0,0.96);}
    </style></head><body><div class="c">
      <img class="bg" src="${imgUrl}"/><div class="veil"></div><div class="shama"></div>
      <div class="brand"><img src="${logoUrl}"/><span>${escHtml(brandText)}</span></div>
      <div class="stack">
        ${line1 ? `<div class="l1">${escHtml(line1)}</div>` : ''}<div class="l2">${escHtml(line2)}</div>
        ${sub ? `<div class="sub">॥ ${escHtml(sub)} ॥</div>` : ''}
      </div>
    </div></body></html>`;
  }

  // STYLE 4: BRAJ POTHI DAYLIGHT
  const dir = isRight ? '270deg' : '90deg';
  const heroWord = line1 || line2;
  const secondPhrase = line1 ? line2 : '';
  const heroSize = Number(ov.sizeL1 || (heroWord.length > 13 ? 88 : heroWord.length > 9 ? 106 : 128));
  const subPhraseSize = Number(ov.sizeL2 || (secondPhrase.length > 15 ? 64 : 76));
  const subSize = Number(ov.sizeSub || 28);

  const isDawnHalo = imgName.includes('dawn-halo') || imgName.includes('radiant-radha') || imgName.includes('pink-matki');
  const bgBase = ov.bgTintHex || (isDawnHalo ? '#FBE3DA' : '#FBF0D9');
  const tintRgb = ov.bgTintHex ? hexToRgb(ov.bgTintHex).join(',') : (isDawnHalo ? '251,218,205' : '252,231,192');
  const veilCss = `linear-gradient(${dir}, rgba(${tintRgb},0.97) 0%, rgba(${tintRgb},0.88) 43%, rgba(${tintRgb},0.16) 65%, rgba(${tintRgb},0) 80%)`;
  const glowCss = isDawnHalo
    ? `radial-gradient(ellipse 48% 58% at ${isRight?'72%':'28%'} 48%, rgba(255,250,245,0.75) 0%, rgba(244,114,182,0.12) 68%, rgba(190,24,93,0.08) 100%)`
    : `radial-gradient(ellipse 48% 58% at ${isRight?'72%':'28%'} 48%, rgba(255,252,240,0.78) 0%, rgba(245,158,11,0.14) 68%, rgba(217,119,6,0.10) 100%)`;
  const heroGrad = customL2Grad || (isDawnHalo
    ? 'linear-gradient(180deg, #9D174D 0%, #BE123C 52%, #881337 100%)'
    : 'linear-gradient(180deg, #D9480F 0%, #B91C1C 62%, #7F1D1D 100%)');
  const subColor = ov.l1Color || (isDawnHalo ? '#2E1065' : '#3B110B');
  const accentColor = ov.subColor || (isDawnHalo ? '#9D174D' : '#9A3412');

  const toranColors = isDawnHalo
    ? ['#BE185D', '#EA580C', '#6D28D9', '#D97706', '#9D174D', '#B45309']
    : ['#D97706', '#9D174D', '#0F766E', '#B45309', '#6D28D9', '#C2410C'];
  const toran = Array.from({ length: 18 }, (_, i) => `<path d="M${i * 74 + 8},0 Q${i * 74 + 26},30 ${i * 74 + 44},0 Z" fill="${toranColors[i % 6]}" opacity="0.90"/>`).join('');

  return `<!doctype html><html lang="hi"><head><meta charset="UTF-8"/>${fontLinks}<style>
    *{box-sizing:border-box;margin:0;padding:0;}
    html,body{width:1280px;height:720px;overflow:hidden;background:${bgBase};-webkit-font-smoothing:antialiased;}
    .c{position:relative;width:1280px;height:720px;overflow:hidden;}
    .bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 15%;filter:saturate(1.22) contrast(1.06);}
    .veil{position:absolute;inset:0;opacity:${veilScale.toFixed(2)};background:${veilCss};}
    .aura{position:absolute;inset:0;background:${glowCss};pointer-events:none;z-index:3;}
    .toran{position:absolute;top:0;left:0;width:1280px;height:32px;z-index:16;pointer-events:none;}
    .top-inv{position:absolute;top:26px;left:50%;transform:translateX(-50%);z-index:16;display:${showInvocation?'block':'none'};font-family:'Laila','Noto Serif Devanagari',serif;font-size:24px;font-weight:700;color:${subColor};letter-spacing:0.04em;text-shadow:0 1px 8px rgba(255,250,242,0.96);white-space:nowrap;}
    .seal{position:absolute;top:28px;${brandSideCss}width:66px;height:66px;border-radius:50%;background:radial-gradient(circle,#C2410C 0%,#881337 100%);display:${showBrand?'flex':'none'};align-items:center;justify-content:center;z-index:16;box-shadow:0 4px 16px rgba(100,24,18,0.40);border:2px solid #FFFDF5;}
    .seal img{width:42px;height:42px;object-fit:contain;filter:drop-shadow(0 2px 5px rgba(0,0,0,0.35));}
    .stack{position:absolute;top:54%;transform:${stackTransform};${isRight?'right:38px;':'left:38px;'}width:695px;display:flex;flex-direction:column;align-items:${alignItems};text-align:${align};z-index:12;}
    .hero-calligraphy{font-family:${fontL2Css || "'Noto Serif Devanagari','Laila',serif"};font-weight:900;font-size:${heroSize}px;line-height:${ov.lineHeightL2 || 1.24};background:${heroGrad};-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 3px 0 rgba(255,253,245,0.95)) drop-shadow(0 8px 16px rgba(124,25,18,0.24));padding:36px 28px 26px 28px;margin:-28px -28px -12px -28px;}
    .second-royal{font-family:${fontL1Css || "'Laila','Noto Serif Devanagari',serif"};font-weight:700;font-size:${subPhraseSize}px;line-height:1.22;color:${subColor};text-shadow:0 2px 0 rgba(255,252,245,0.95), 0 6px 14px rgba(60,15,15,0.16);margin-bottom:16px;}
    .credit-box{font-family:${fontSubCss || "'Laila','Noto Serif Devanagari',serif"};font-size:${subSize}px;font-weight:700;color:${accentColor};line-height:1.3;text-shadow:0 1px 8px rgba(255,252,245,0.96);}
    .brand-sub{margin-top:4px;font-family:'Laila',serif;font-size:23px;font-weight:700;color:${subColor};letter-spacing:0.03em;opacity:0.92;text-shadow:0 1px 8px rgba(255,252,245,0.96);display:${showBrand?'block':'none'};}
  </style></head><body><div class="c">
    <img class="bg" src="${imgUrl}"/><div class="veil"></div><div class="aura"></div>
    <svg class="toran" viewBox="0 0 1280 32" xmlns="http://www.w3.org/2000/svg">${toran}</svg>
    <div class="top-inv">${escHtml(invocation)}</div>
    <div class="seal"><img src="${logoUrl}"/></div>
    <div class="stack">
      <div class="hero-calligraphy">${escHtml(heroWord)}</div>
      ${secondPhrase ? `<div class="second-royal">${escHtml(secondPhrase)}</div>` : ''}
      ${sub ? `<div class="credit-box">॥ ${escHtml(sub)} ॥</div>` : ''}
      <div class="brand-sub">${escHtml(brandText)} प्रस्तुति</div>
    </div>
  </div></body></html>`;
}

// ============================================================================
// SRT Parsing & Serialization (lossless bidirectional)
// ============================================================================
export function formatSrtTimestamp(sec) {
  const totalMs = Math.max(0, Math.round(Number(sec || 0) * 1000));
  const h = Math.floor(totalMs / 3600000);
  const m = Math.floor((totalMs % 3600000) / 60000);
  const s = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

export function parseSrtTimestamp(str) {
  const m = String(str || '').trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/);
  if (!m) return 0;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4].padEnd(3, '0').slice(0, 3)) / 1000;
}

export function parseSrt(srtText) {
  const blocks = String(srtText || '').replace(/\r\n/g, '\n').trim().split(/\n\s*\n/);
  const cues = [];
  for (const b of blocks) {
    const lines = b.split('\n').map((s) => s.trim()).filter(Boolean);
    const tsIdx = lines.findIndex((l) => l.includes('-->'));
    if (tsIdx < 0) continue;
    const [a, c] = lines[tsIdx].split('-->').map((s) => s.trim());
    const text = lines.slice(tsIdx + 1).join('\n').trim();
    if (!text) continue;
    cues.push({
      id: `cue-${String(cues.length + 1).padStart(2, '0')}`,
      startSec: Number(parseSrtTimestamp(a).toFixed(2)),
      endSec: Number(parseSrtTimestamp(c).toFixed(2)),
      devanagari: text,
    });
  }
  return cues;
}

export function serializeSrt(cues) {
  return (cues || [])
    .filter((c) => String(c.devanagari || '').trim())
    .map((c, idx) => `${idx + 1}\n${formatSrtTimestamp(c.startSec)} --> ${formatSrtTimestamp(c.endSec)}\n${String(c.devanagari).trim()}\n`)
    .join('\n');
}

/**
 * Balanced Devanagari line wrapper (<= maxLen chars/line) — avoids awkward orphan single words.
 */
export function wrapDevanagari(text, maxLen = 23) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const words = clean.split(' ');
  const commaIdx = clean.indexOf(',');
  if (commaIdx > 6 && commaIdx < clean.length - 6) {
    const a = clean.slice(0, commaIdx + 1).trim();
    const b = clean.slice(commaIdx + 1).trim();
    if (a.length <= maxLen + 3 && b.length <= maxLen + 3) return `${a}\n${b}`;
  }
  if (clean.length <= maxLen * 2 + 2 && words.length >= 2) {
    let best = 1, bestScore = Infinity;
    for (let i = 1; i < words.length; i++) {
      const l1 = words.slice(0, i).join(' ');
      const l2 = words.slice(i).join(' ');
      const orphan = words.length > 2 && (i === 1 || i === words.length - 1) ? 14 : 0;
      const over = Math.max(0, l1.length - maxLen) * 5 + Math.max(0, l2.length - maxLen) * 5;
      const sc = Math.abs(l1.length - l2.length) + orphan + over;
      if (sc < bestScore) { bestScore = sc; best = i; }
    }
    return `${words.slice(0, best).join(' ')}\n${words.slice(best).join(' ')}`;
  }
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (!cur) cur = w;
    else if (cur.length + 1 + w.length <= maxLen) cur += ' ' + w;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 3).join('\n');
}

/**
 * Zero-Headache Auto-Compose: takes raw title/lyrics/poet/raga/imageAnalysis and outputs
 * a complete, balanced 2-line poster headline, sacred invocation, style, mood & YouTube SEO!
 */
export function autoComposeFromInput({ title = '', artist = '', raga = '', lyrics = '', imageAnalysis = null }) {
  const rawTitle = String(title || '').split(/[•|·—–]/)[0].trim() || String(lyrics || '').split(/\n/)[0]?.trim() || 'श्री राधा कृष्ण पद';
  const words = rawTitle.replace(/[।॥,.]+$/g, '').trim().split(/\s+/).filter(Boolean);

  let line1 = '';
  let line2 = rawTitle;
  if (words.length >= 4) {
    const mid = Math.ceil(words.length / 2);
    line1 = words.slice(0, mid).join(' ');
    line2 = words.slice(mid).join(' ');
  } else if (words.length === 3) {
    line1 = words.slice(0, 2).join(' ');
    line2 = words[2];
  } else if (words.length === 2) {
    line1 = words[0];
    line2 = words[1];
  }

  const hay = `${rawTitle} ${artist} ${raga} ${lyrics}`.toLowerCase();
  let invocation = '॥ श्री राधावल्लभ लाल की जय ॥';
  let mantra = 'राधे';
  let deity = 'krishna';
  if (/शिव|महादेव|शंकर|ताण्डव|रुद्र|shiva|mahadev/.test(hay)) {
    invocation = '॥ ॐ नमः शिवाय ॥'; mantra = 'शिव'; deity = 'shiva';
  } else if (/राम|हनुमान|रघुपति|मानस|ram|hanuman/.test(hay)) {
    invocation = '॥ श्री सीतारामचन्द्राभ्यां नमः ॥'; mantra = 'राम'; deity = 'ram';
  } else if (/जगन्नाथ|नील|jagannath/.test(hay)) {
    invocation = '॥ जय जगन्नाथ महाप्रभु ॥'; mantra = 'जगन्नाथ'; deity = 'jagannath';
  } else if (/ग़ज़ल|शायरी|ग़ालिब|ख़ुसरो|मीर|ज़फ़र|दिल|ghazal|shayari|ghalib/.test(hay)) {
    invocation = '॥ श्री राधावल्लभ लाल की जय ॥'; mantra = 'प्रेम'; deity = 'mehfil';
  } else if (/गोकुल|यशोदा|मैया|माखन|नन्द|गोविन्द|गीता|बाल|yashoda|gokul/.test(hay)) {
    invocation = '॥ श्री गिरिराज धरण की जय ॥'; mantra = 'कृष्ण'; deity = 'vatsalya';
  }

  const ragaLabel = raga ? (raga.startsWith('राग') ? raga : `राग ${raga}`) : '';
  const sub = [artist.trim(), ragaLabel].filter(Boolean).join(' • ') || 'वृन्दोपनिषद् पावन प्रस्तुति';

  let style = imageAnalysis?.recommendedStyle || 'mehfil-shama';
  let mood = imageAnalysis?.recommendedMood || 'mehfil_shama';
  if (deity === 'mehfil') { style = 'mehfil-shama'; mood = 'mehfil_shama'; }
  else if (/वर्षा|सावन|मेघ|मलार|भीजत|barish|monsoon|malhar/.test(hay)) { style = 'malhar-megh'; mood = 'malhar_monsoon'; }
  else if (imageAnalysis?.textTone === 'dark') { style = 'braj-pothi'; mood = 'gokul_swarna'; }
  else if (deity === 'shiva' || deity === 'ram') { style = 'kripa-mantra'; mood = 'moonlit'; }

  const ytTitleRaw = `${rawTitle}${artist ? ` — ${artist.split('(')[0].trim()}` : ''} | Lyrics | वृन्दोपनिषद्`;
  const ytTitle = ytTitleRaw.length > 96 ? `${rawTitle} | Official Lyrical Video | वृन्दोपनिषद्`.slice(0, 96) : ytTitleRaw;
  const hashtags = deity === 'shiva' ? '#Mahadev #ShivBhajan #Vrindopnishad'
    : deity === 'ram' ? '#ShriRam #RamBhajan #Vrindopnishad'
    : deity === 'mehfil' ? '#ClassicGhazal #Shayari #Vrindopnishad'
    : '#RadhaKrishna #Vrindavan #Vrindopnishad';

  const baseTags = [
    rawTitle, `${rawTitle} lyrics`, artist.split('(')[0].trim(), ragaLabel,
    'Vrindopnishad', 'वृन्दोपनिषद्', 'Vrindopnishad Vaani',
    deity === 'shiva' ? 'mahadev bhajan, shiv stotram with lyrics, har har mahadev'
      : deity === 'ram' ? 'shri ram bhajan, ramcharitmanas lyrics, hanuman stuti'
      : deity === 'mehfil' ? 'classic urdu ghazal, hindi shayari with lyrics, peaceful night ghazal, sufi music'
      : 'radha krishna bhajan, vrindavan padavali, krishna bhajan with lyrics, peaceful devotional song',
    'bhav vrindopnishad',
  ].filter(Boolean).join(', ');

  return {
    line1,
    line2,
    sub,
    invocation,
    mantra,
    style,
    mood,
    seo: {
      title: ytTitle,
      hashtags,
      tags: baseTags.slice(0, 445),
      pinnedComment: `🙏 राधे राधे! "${rawTitle}" सुनकर आपके मन में कौन-सी पंक्ति सबसे अधिक स्पर्श कर गई? नीचे कमेंट में अवश्य लिखें। ✨\n\n📖 सम्पूर्ण पद एवं भावार्थ पढ़ें: https://bhav.vrindopnishad.in`,
    },
  };
}

/**
 * Converts a live Studio project state into a 100% compliant `template.html` + `render-video.mjs` recipe!
 */
export function buildStudioRecipe(project) {
  const durationAudio = Number(project.audioDurationSec || 120);
  const introEnd = project.includeIntro !== false ? 3.8 : 0.0;
  const audioStart = project.includeIntro !== false ? 3.4 : 0.0;
  const audioEnd = Number((audioStart + durationAudio).toFixed(2));
  const outroLen = project.includeOutro !== false ? 5.2 : 0.8;
  const outroStart = Number(Math.max(introEnd + 4, audioEnd - 0.6).toFixed(2));
  const durationSec = Number((audioEnd + outroLen).toFixed(2));

  const mood = project.mood || 'mehfil_shama';
  const isDarkMood = ['moonlit', 'malhar_monsoon', 'kedar_viraha', 'nikunj_bihag', 'mehfil_shama'].includes(mood);
  const outroBg = mood === 'malhar_monsoon' ? '#05121B'
    : mood === 'nikunj_bihag' ? '#14080F'
    : mood === 'mehfil_shama' ? '#10080C'
    : mood === 'kedar_viraha' ? '#0A0918'
    : '#090705';

  const scenesInput = Array.isArray(project.scenes) && project.scenes.length > 0
    ? project.scenes
    : [{ src: project.heroImage || 'scratch/production-videos/assets/pinterest-plates/pin-b2-nikunj-moon-gaze.webp', textSide: project.textSide || 'left', textTone: project.textTone || 'light' }];

  const rawCues = Array.isArray(project.cues) ? project.cues : [];
  const cues = rawCues
    .filter((c) => String(c.devanagari || '').trim() && Number(c.endSec) > Number(c.startSec))
    .map((c, idx) => ({
      id: `cue-${String(idx + 1).padStart(2, '0')}`,
      startSec: Number(c.startSec),
      endSec: Number(c.endSec),
      devanagari: String(c.devanagari).trim(),
    }))
    .sort((a, b) => a.startSec - b.startSec);

  const scenes = [];
  if (project.includeIntro !== false) {
    scenes.push({
      id: 'scene-1-official-logo-intro',
      index: 1,
      startSeconds: 0.0,
      endSeconds: introEnd,
      background: { type: 'pure-void-black', color: '#000000' },
      heroLogo: { path: 'public/assets/icons/official-logo.svg', sizePx: 220, position: 'center', offsetY: -72 },
      introParticles: { sweepInSeconds: [0.65, 1.85], disperseOutSeconds: [2.75, 3.8], colors: ['#FFFBE6', '#E8C97E', '#C59B43'] },
      typography: [
        { role: 'brandWordmarkLatin', text: 'VRINDOPNISHAD', font: 'cinematicSerif', fontSizePx: 60, letterSpacing: '0.24em', color: '#E8C97E', enterAtSeconds: 0.70, exitAtSeconds: 3.65 },
        { role: 'brandMottoDevanagari', text: 'वृन्दावन नित्य निकुंज रस', font: 'verseDevanagari', fontSizePx: 30, color: 'rgba(231, 213, 180, 0.82)', enterAtSeconds: 1.15, exitAtSeconds: 3.65 },
      ],
    });
  }

  const activeStart = project.includeIntro !== false ? 3.3 : 0.0;
  const activeSpan = Math.max(6, outroStart - activeStart);
  const sceneCount = scenesInput.length;
  const sceneLen = activeSpan / sceneCount;
  const captionStyle = project.captionStyle || {};

  const openingTitle = String(project.titleDevanagari || `${project.line1 || ''} ${project.line2 || ''}`).trim();
  const openingArtist = String(project.artist || project.sub || 'वृन्दोपनिषद् प्रस्तुति').trim();
  const openingRaga = String(project.raga || '').trim();
  const ragaWhisper = [openingRaga ? (openingRaga.startsWith('राग') ? openingRaga : `राग ${openingRaga}`) : '', openingArtist.replace(/\s*\([^)]*\)/g, '').trim()].filter(Boolean).join(' • ');

  for (let i = 0; i < sceneCount; i++) {
    const art = scenesInput[i];
    const sStart = Number((i === 0 ? activeStart : activeStart + i * sceneLen - 1.2).toFixed(2));
    const sEnd = Number((i === sceneCount - 1 ? outroStart + 0.6 : activeStart + (i + 1) * sceneLen).toFixed(2));
    const side = captionStyle.side && captionStyle.side !== 'auto' ? captionStyle.side : (art.textSide || 'left');
    const isLightText = (art.textTone || 'light') === 'light';

    const typography = [];
    const firstCueStart = cues[0]?.startSec ?? (activeStart + 7.5);
    if (i === 0 && project.showOpeningTitleCard !== false && firstCueStart >= activeStart + 3.0) {
      const creditExit = Number(Math.min(activeStart + 6.9, Math.max(activeStart + 2.8, firstCueStart - 0.55)).toFixed(2));
      typography.push(
        { role: 'creditLabel', text: openingArtist, font: 'verseDevanagari', fontSizePx: 28, fontWeight: 600, color: isLightText ? '#E8C97E' : '#6A3A1E', enterAtSeconds: activeStart + 0.8, exitAtSeconds: creditExit },
        { role: 'creditName', text: openingTitle, font: 'verseDevanagari', fontSizePx: 56, fontWeight: 800, color: isLightText ? '#FFF9E8' : '#4A120E', enterAtSeconds: activeStart + 1.0, exitAtSeconds: creditExit }
      );
    }

    const bucketStart = i === 0 ? activeStart : activeStart + i * sceneLen;
    const bucketEnd = i === sceneCount - 1 ? outroStart : activeStart + (i + 1) * sceneLen;
    let lIdx = 1;
    for (const c of cues) {
      const mid = (c.startSec + c.endSec) / 2;
      if (mid >= bucketStart && mid < bucketEnd) {
        const enterAt = Number(Math.max(sStart + 0.1, c.startSec).toFixed(2));
        const exitAt = Number(Math.min(sEnd - 0.1, Math.max(enterAt + 0.8, c.endSec)).toFixed(2));
        if (exitAt > enterAt + 0.3) {
          typography.push({
            role: `lyric-${lIdx++}`,
            text: c.devanagari,
            font: 'verseDevanagari',
            fontSizePx: Number(captionStyle.fontSizePx || 60),
            fontWeight: 700,
            color: isLightText ? '#FFFDF5' : '#2C0A08',
            enterAtSeconds: enterAt,
            exitAtSeconds: exitAt,
          });
        }
      }
    }

    scenes.push({
      id: `scene-${scenes.length + 1}-studio-${i + 1}`,
      index: scenes.length + 1,
      startSeconds: sStart,
      endSeconds: sEnd,
      textTone: isLightText ? 'light' : 'dark',
      watermarkColor: isLightText ? '#FFF4E0' : '#241914',
      image: { path: String(art.src || '').replace(/^\/+/, ''), objectPosition: art.objectPosition || '50% 15%' },
      cameraMotion: {
        scaleStart: 1.0,
        scaleEnd: project.kenBurns === false ? 1.0 : 1.034,
        translateXStartPct: project.kenBurns === false ? 0 : (i % 2 === 0 ? -0.42 : 0.42),
        translateXEndPct: project.kenBurns === false ? 0 : (i % 2 === 0 ? 0.50 : -0.50),
      },
      textRegion: {
        side,
        leftPx: side === 'left' ? Number(captionStyle.insetX ?? 96) : undefined,
        rightPx: side === 'right' ? Number(captionStyle.insetX ?? 96) : undefined,
        maxWidthPx: Number(captionStyle.maxWidthPx ?? 740),
        topPx: 440,
      },
      typography,
    });
  }

  if (project.includeOutro !== false) {
    const lastArt = scenesInput[scenesInput.length - 1];
    scenes.push({
      id: `scene-${scenes.length + 1}-clean-bhav-outro`,
      index: scenes.length + 1,
      startSeconds: outroStart,
      endSeconds: durationSec,
      watermarkColor: '#E8C97E',
      background: {
        type: 'serene-outro-void',
        color: outroBg,
        softBokehImage: { path: String(lastArt.src || '').replace(/^\/+/, ''), opacity: 0.16, blurPx: 26, brightness: 0.5 },
      },
      heroLogo: { path: 'public/assets/icons/official-logo.svg', sizePx: 150, position: 'center', offsetY: -110 },
      typography: [
        { role: 'brandWordmarkDevanagari', text: project.brandText || 'वृन्दोपनिषद्', font: 'displayDevanagari', fontSizePx: 92, color: '#FFFDF9', enterAtSeconds: Number((outroStart + 1.2).toFixed(2)) },
        { role: 'domainLine', text: 'BHAV.VRINDOPNISHAD.IN', font: 'cinematicSerif', fontSizePx: 26, letterSpacing: '0.24em', color: '#E8C97E', enterAtSeconds: Number((outroStart + 1.8).toFixed(2)) },
      ],
    });
  }

  return {
    project: project.slug || 'studio-custom',
    mood,
    title: `वृन्दोपनिषद् — ${openingTitle}`,
    captionStyle: {
      singAlongSweep: captionStyle.singAlongSweep !== false,
      showPrevNext: captionStyle.showPrevNext !== false,
      showAccentBar: captionStyle.showAccentBar !== false,
      showFlourish: captionStyle.showFlourish !== false,
      fontFamily: captionStyle.fontFamily || 'Laila',
      fontSizePx: Number(captionStyle.fontSizePx || 60),
      side: captionStyle.side || 'auto', // 'auto' | 'left' | 'right' | 'center-bottom'
      insetX: Number(captionStyle.insetX ?? 96),
      offsetY: Number(captionStyle.offsetY ?? 0),
      maxWidthPx: Number(captionStyle.maxWidthPx ?? 740),
      scrimOpacity: captionStyle.scrimOpacity !== undefined ? Number(captionStyle.scrimOpacity) : 0.62,
      litColor: captionStyle.litColor || '',
      baseColor: captionStyle.baseColor || '',
      accentColor: captionStyle.accentColor || '',
    },
    specs: {
      width: 1920,
      height: 1080,
      aspectRatio: '16:9',
      fps: 24,
      durationSeconds: durationSec,
      totalFrames: Math.round(durationSec * 24),
      cinemaStyle: 'poetic-silk',
      ragaWhisper: project.showRagaWhisper === false ? '' : ragaWhisper,
      watermark: {
        logoPath: 'public/assets/icons/official-logo.svg',
        text: project.brandText || 'वृन्दोपनिषद्',
        opacity: project.showWatermark === false ? 0 : 0.62,
      },
    },
    globalEffects: {
      shiningJugnus: { enabled: true, count: isDarkMood ? 6 : 5 },
      driftingLeavesAndPetals: { enabled: true, count: 4 },
    },
    audio: project.audioPath
      ? {
          primaryTrack: {
            path: String(project.audioPath).replace(/^\/+/, ''),
            trackStartOffsetSeconds: 0.0,
            timelineStartSeconds: audioStart,
            timelineEndSeconds: audioEnd,
            gain: 0.94,
            fadeInSeconds: 0.35,
            fadeOutSeconds: 1.8,
          },
        }
      : {},
    cues,
    scenes,
  };
}
