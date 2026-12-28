#!/usr/bin/env node
/**
 * Vrindopnishad Zero-Token Resumable Batch Video Producer
 *
 * Automatically generates mood-matched, full-bleed 1920x1080 (letterboxPx: 0)
 * recipes, synced .srt subtitles, and H.264 VideoToolbox MP4s for every track
 * in src/data/publishedMusicAlbums.ts using verified native 16:9 HD artwork.
 *
 * Usage:
 *   node scripts/video-studio/batch-produce-all.mjs --recipes-only
 *   node scripts/video-studio/batch-produce-all.mjs --limit 5
 *   node scripts/video-studio/batch-produce-all.mjs --only bansi-jamuna-pe,gehe-radha
 *   node scripts/video-studio/batch-produce-all.mjs --force
 *   node scripts/video-studio/batch-produce-all.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '../..');
const RECIPES_DIR = path.join(__dirname, 'recipes');
const TIMINGS_DIR = path.join(__dirname, 'timings');
const OUT_DIR = path.join(ROOT, 'scratch/production-videos');
const RENDER_SCRIPT = path.join(__dirname, 'render-video.mjs');
const ALIGN_SCRIPT = path.join(__dirname, 'align-lyrics.mjs');

fs.mkdirSync(RECIPES_DIR, { recursive: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

// Clean slate: every track renders with silent logo intro, pure original audio (zero extra bells),
// verified right/left negative-space caption placement, and mood-familiar artwork.
const DONE_SLUGS = new Map([]);

// Verified native 16:9 HD artwork pools (ZERO fake edge-fades, ZERO backlit silhouettes)
const ART = {
  // Moonlit Yamuna / Night / Meera Midnight
  yamunaLake: {
    src: 'scratch/production-videos/assets/yamuna-sacred-lake-diya.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#EFE8D8',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 15%',
  },
  yamunaGhat: {
    src: 'scratch/production-videos/assets/yamuna-riverside-ghat-peacock.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#EFE8D8',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 15%',
  },
  yamunaDiya: {
    src: 'scratch/production-videos/assets/yamuna-floating-leaf-diya.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#EFE8D8',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 25%',
  },
  // Barsana & Shri Radha Rani
  barsanaSunrise: {
    src: 'scratch/production-videos/assets/barsana-shriji-mahal-sunrise.webp',
    textSide: 'left',
    textTone: 'dark',
    textColor: '#2E1118',
    watermarkColor: '#241914',
    objectPosition: '50% 20%',
  },
  radhaLotus: {
    src: 'scratch/production-videos/assets/radiant-radha-lotus.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#F5EFE2',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 15%',
  },
  barsanaDance: {
    src: 'scratch/production-videos/assets/barsana-kishori-courtyard-dance.webp',
    textSide: 'left',
    textTone: 'dark',
    textColor: '#2A161E',
    watermarkColor: '#241914',
    objectPosition: '50% 15%',
  },
  yugalJasmine: {
    src: 'scratch/production-videos/assets/yugal-jasmine-braid-hd.webp',
    textSide: 'left',
    textTone: 'dark',
    textColor: '#2A1B16',
    watermarkColor: '#241914',
    objectPosition: '50% 15%',
    maxWidthPx: 540,
  },
  // Prabhat / Bal-Krishna / Vatsalya / Govardhan (open negative-space compositions only — zero center face close-ups)
  bansivatPrabhat: {
    src: 'public/media/darshan/bansivat-prabhat-murali-naad-krishna.webp',
    textSide: 'right',
    textTone: 'dark',
    textColor: '#33171C',
    watermarkColor: '#241914',
    objectPosition: '50% 15%',
  },
  divyaJyoti: {
    src: 'public/media/darshan/divya-jyoti-kiran-kautuk-prabhat-krishna.webp',
    textSide: 'left',
    textTone: 'dark',
    textColor: '#141838',
    watermarkColor: '#241914',
    objectPosition: '68% 20%',
  },
  pavanLahar: {
    src: 'public/media/darshan/pavan-lahar-mayur-pankh-sparsh-krishna.webp',
    textSide: 'left',
    textTone: 'dark',
    textColor: '#1A1B32',
    watermarkColor: '#241914',
    objectPosition: '50% 20%',
  },
  giridhar: {
    src: 'public/media/darshan/giridhar-govardhan-brajwasi-raksha-darshan.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#EFE8D8',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 15%',
    maxWidthPx: 560,
  },
  hanumanLeap: {
    src: 'public/media/darshan/hanuman-sundarkand-ocean-leap-dawn-darshan.webp',
    textSide: 'left',
    textTone: 'dark',
    textColor: '#2B160D',
    watermarkColor: '#241914',
    objectPosition: '50% 20%',
  },
  // Hand-curated, pixel-free, gradient-blended 1920x1080 plates mastered from the user's Pinterest feed
  pinPeacockOcean: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-peacock-ocean.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#F3FAFF',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 25%',
  },
  pinLotusBoatYugal: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-lotus-boat-yugal.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF7EC',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 25%',
  },
  pinRaasMoonlight: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-raas-moonlight.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#F7EFE0',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 20%',
  },
  pinRadhaTwirlFestive: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-radha-twirl-festive.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF5EB',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 25%',
  },
  pinKrishnaTwilightGlow: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-krishna-twilight-glow.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF3E2',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 15%',
  },
  pinShivaMoonWatercolor: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-shiva-moon-watercolor.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#F4F2EA',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 15%',
  },
  pinYashodaCalfCourtyard: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-yashoda-calf-courtyard.webp',
    textSide: 'left',
    textTone: 'dark',
    textColor: '#29170F',
    watermarkColor: '#241914',
    objectPosition: '50% 15%',
  },
  pinYashodaVishwaroopa: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-yashoda-vishwaroopa.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF4E2',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 15%',
  },
  pinYugalMonsoonEmbrace: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-yugal-monsoon-embrace.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF6E6',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 15%',
  },
  pinShivaStarryNandi: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-shiva-starry-nandi.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#F2F5FA',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 20%',
  },
  pinYugalMoonBoat: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-yugal-moon-boat.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#F5EFE2',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 25%',
  },
  pinRadhaKrishnaGouache: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-radha-krishna-gouache.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF5E8',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 15%',
  },
  pinKanhaFluteCows4k: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-kanha-flute-cows-4k.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF7E8',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 15%',
  },
  pinKrishnaDawnHalo: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-krishna-dawn-halo.webp',
    textSide: 'left',
    textTone: 'dark',
    textColor: '#2A192A',
    watermarkColor: '#241914',
    objectPosition: '50% 15%',
  },
  // Verified 4K-6K HDR UHD natural/temple/aarti masters (supersampled 1920x1080 WebP)
  jagannathEve4k: {
    src: 'scratch/production-videos/assets/uhd/4k-jagannath-puri-evening.webp',
    textSide: 'left',
    textTone: 'dark',
    textColor: '#221814',
    watermarkColor: '#241914',
    objectPosition: '50% 35%',
  },
  jagannathNight4k: {
    src: 'scratch/production-videos/assets/uhd/4k-jagannath-puri-night.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#F5EFE2',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 25%',
  },
  ramaHanuman4k: {
    src: 'scratch/production-videos/assets/uhd/4k-rama-hanuman-forest.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#F6F0E4',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 15%',
    maxWidthPx: 520,
  },
  clayDiyas6k: {
    src: 'scratch/production-videos/assets/uhd/4k-clay-diyas-dark.webp',
    textSide: 'right',
    textTone: 'light',
    textColor: '#F7EFE0',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 35%',
  },
  gangaAarti5k: {
    src: 'scratch/production-videos/assets/uhd/4k-ganga-aarti-brass.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#F7EFE0',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 25%',
  },
  ghatAarti5k: {
    src: 'scratch/production-videos/assets/uhd/4k-ghat-aarti-incense.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#F5EEE0',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 25%',
  },
  riverGhat5k: {
    src: 'scratch/production-videos/assets/uhd/4k-river-ghat-bluehour.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#F2EEE4',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 30%',
  },
  peacock4k: {
    src: 'scratch/production-videos/assets/uhd/4k-monsoon-peacock.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#F2F0E6',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 25%',
  },
  pinkLotus6k: {
    src: 'scratch/production-videos/assets/uhd/4k-pink-lotus-sunrise.webp',
    textSide: 'left',
    textTone: 'dark',
    textColor: '#2A1822',
    watermarkColor: '#241914',
    objectPosition: '50% 40%',
  },
  premMandir4k: {
    src: 'scratch/production-videos/assets/uhd/4k-prem-mandir-twilight.webp',
    textSide: 'right',
    textTone: 'light',
    textColor: '#FFF4E0',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 25%',
  },
  // Batch 2 Pinterest Museum-Grade Plates (19 fresh originals + 2 unused 4K Downloads gems)
  pinB2MonsoonGovardhan: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b2-monsoon-govardhan.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#ECF9FF',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 25%',
  },
  pinB2NikunjMoonGaze: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b2-nikunj-moon-gaze.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF6E6',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 15%',
  },
  pinB2LotusHandsTwilight: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b2-lotus-hands-twilight.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF4EC',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 30%',
  },
  pinB2EyesLockedDevotion: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b2-eyes-locked-devotion.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF5EB',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 15%',
  },
  pinB2MoonlitSilkEmbrace: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b2-moonlit-silk-embrace.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF5E6',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 15%',
  },
  pinB2NikunjSevaMoon: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b2-nikunj-seva-moon.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF6E8',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 20%',
  },
  pinB2ShyamGoldenHaloDance: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b2-shyam-golden-halo.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF4DF',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 15%',
  },
  pinB2TealFluteCrimson: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b2-teal-flute-crimson.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF6E8',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 15%',
  },
  pinB2SaffronTurbanSoulful: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b2-saffron-turban-soulful.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF5E4',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 15%',
  },
  pinB2RoseMoonFlute: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b2-rose-moon-flute.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF4EC',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 15%',
  },
  pinB2MistyLotusLakeFlute: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b2-misty-lotus-lake-flute.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#F2F8FF',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 20%',
  },
  pinB2CourtyardFluteSunlight: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b2-courtyard-flute-sunlight.webp',
    textSide: 'left',
    textTone: 'dark',
    textColor: '#2B160D',
    watermarkColor: '#241914',
    objectPosition: '50% 20%',
  },
  pinB2RadhaCharanKamal4k: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b2-radha-charan-kamal-4k.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF4EB',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 25%',
  },
  pinB2CharanSevaHands: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b2-charan-seva-hands.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF5E6',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 25%',
  },
  pinB2CalfCharanYamuna: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b2-calf-charan-yamuna.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF6E8',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 25%',
  },
  pinB2BalKrishnaMeadow: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b2-bal-krishna-meadow.webp',
    textSide: 'left',
    textTone: 'dark',
    textColor: '#25180E',
    watermarkColor: '#241914',
    objectPosition: '50% 35%',
  },
  pinB2YoungKrishnaCalves: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b2-young-krishna-calves.webp',
    textSide: 'left',
    textTone: 'dark',
    textColor: '#2B160C',
    watermarkColor: '#241914',
    objectPosition: '50% 15%',
  },
  pinB2VrindavanGhatsGold: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b2-vrindavan-ghats-gold.webp',
    textSide: 'right',
    textTone: 'dark',
    textColor: '#2D160B',
    watermarkColor: '#241914',
    objectPosition: '50% 35%',
  },
  pinB2ShrinathjiPichwai: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b2-shrinathji-pichwai.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF4DC',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 20%',
  },
  dlKadambaMoonFlute: {
    src: 'scratch/production-videos/assets/pinterest-plates/dl-kadamba-moon-flute.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#F2F7FF',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 25%',
  },
  dlMonsoonBalKrishnaBoat: {
    src: 'scratch/production-videos/assets/pinterest-plates/dl-monsoon-bal-krishna-boat.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#EFF8FF',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 20%',
  },
  // Batch 3 Pinterest Museum-Grade Plates (23 freshly audited watermark-free originals!)
  pinB3SunsetBlossomYugal: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b3-sunset-blossom-yugal.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF5EB',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 20%',
  },
  pinB3TempleArchDevotion: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b3-temple-arch-devotion.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF6E4',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 15%',
  },
  pinB3RadhaPinkMatkiGlow: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b3-radha-pink-matki-glow.webp',
    textSide: 'left',
    textTone: 'dark',
    textColor: '#3D1024',
    watermarkColor: '#241914',
    objectPosition: '50% 15%',
  },
  pinB3MoonlitYamunaSakhis: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b3-moonlit-yamuna-sakhis-boat.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#F2F7FF',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 25%',
  },
  pinB3MoonBoatNikunjEmbrace: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b3-moon-boat-nikunj-embrace.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF5E8',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 25%',
  },
  pinB3EmeraldYamunaLeap: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b3-emerald-yamuna-leap.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#ECFDF5',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 25%',
  },
  pinB3MakhanChorVermilion: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b3-makhan-chor-vermilion.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF5E4',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 20%',
  },
  pinB3EmeraldLotusPond: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b3-emerald-lotus-pond.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#F0FDF9',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 20%',
  },
  pinB3MahadevSnowEye4k: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b3-mahadev-snow-eye-4k.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#F4F7FB',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 15%',
  },
  pinB3BalHanumanPrayer: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b3-bal-hanuman-prayer.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF5E2',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 20%',
  },
  pinB3SunlitYashodaKrishna: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b3-sunlit-yashoda-bal-krishna.webp',
    textSide: 'left',
    textTone: 'dark',
    textColor: '#2E160B',
    watermarkColor: '#241914',
    objectPosition: '50% 20%',
  },
  pinB3PastelTanpuraBoat: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b3-pastel-tanpura-boat.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#F5F6FA',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 25%',
  },
  pinB3NandiDevotionLight: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b3-nandi-devotion-light.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF4E2',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 15%',
  },
  pinB3ShivaInkGoldDhyana: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b3-shiva-ink-gold-dhyana.webp',
    textSide: 'left',
    textTone: 'dark',
    textColor: '#231710',
    watermarkColor: '#241914',
    objectPosition: '50% 15%',
  },
  pinB3ShriRamKodandaOchre: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b3-shri-ram-kodanda-ochre.webp',
    textSide: 'left',
    textTone: 'dark',
    textColor: '#32140A',
    watermarkColor: '#241914',
    objectPosition: '50% 15%',
  },
  pinB3RamHanumanDivineGrace: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b3-ram-hanuman-divine-grace.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF5E0',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 15%',
  },
  pinB3KadambaBlossomsKrishna: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b3-kadamba-blossoms-krishna.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#F2F8FF',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 20%',
  },
  pinB3WhiteSteedForest4k: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b3-white-steed-forest-4k.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#F6F4EA',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 20%',
  },
  pinB3SudarshanGoldOil4k: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b3-sudarshan-gold-oil-4k.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF6DE',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 15%',
  },
  pinB3GopisYamunaDarshan3k: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b3-gopis-yamuna-darshan-3k.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#F5F7F2',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 25%',
  },
  pinB3CosmicSudarshan5k: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b3-cosmic-sudarshan-5k.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#F3F2FF',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 20%',
  },
  pinB3MoonlitVrindavanVoyage: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b3-moonlit-vrindavan-voyage.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#F4F7FC',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 20%',
  },
  pinB3JagannathMoonlitShore: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b3-jagannath-moonlit-shore.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#F3F7FF',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 25%',
  },
  // Batch 4 Pinterest Museum-Grade Plates (28 fresh watermark-free originals -> 86 total!)
  pinB4BrajHoliGulal: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b4-braj-holi-gulal.webp',
    textSide: 'right',
    textTone: 'light',
    textColor: '#FFF5E8',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 20%',
  },
  pinB4ChaitanyaSunsetBoat: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b4-chaitanya-sunset-boat.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF5E4',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 20%',
  },
  pinB4PremanandLotusPond: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b4-premanand-lotus-pond.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF5E6',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 15%',
  },
  pinB4RamSquirrelMoonriver: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b4-ram-squirrel-moonriver.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF6E6',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 20%',
  },
  pinB4KrishnaFluteTwilightRiver: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b4-krishna-flute-twilight-river.webp',
    textSide: 'right',
    textTone: 'light',
    textColor: '#FFF4EC',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 25%',
  },
  pinB4BalKrishnaEmeraldLotus: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b4-bal-krishna-emerald-lotus.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#ECFDF5',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 25%',
  },
  pinB4KrishnaRadhaCrimsonSari: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b4-krishna-radha-crimson-sari.webp',
    textSide: 'left',
    textTone: 'dark',
    textColor: '#3B1118',
    watermarkColor: '#241914',
    objectPosition: '50% 20%',
  },
  pinB4YugalFloralJhulaForest: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b4-yugal-floral-jhula-forest.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#F2FDF7',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 20%',
  },
  pinB4YugalHandsGoldBlossoms: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b4-yugal-hands-gold-blossoms.webp',
    textSide: 'left',
    textTone: 'dark',
    textColor: '#2E1612',
    watermarkColor: '#241914',
    objectPosition: '50% 20%',
  },
  pinB4YugalInkArchFlute: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b4-yugal-ink-arch-flute.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#F8F4EC',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 25%',
  },
  pinB4PichwaiPinkLotusFlute: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b4-pichwai-pink-lotus-flute.webp',
    textSide: 'left',
    textTone: 'dark',
    textColor: '#3B1224',
    watermarkColor: '#241914',
    objectPosition: '50% 25%',
  },
  pinB4YashodaBalCourtyard: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b4-yashoda-bal-courtyard.webp',
    textSide: 'left',
    textTone: 'dark',
    textColor: '#351A0C',
    watermarkColor: '#241914',
    objectPosition: '50% 20%',
  },
  pinB4DevoteeShivlingBeam: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b4-devotee-shivling-beam.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#F4F6FA',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 20%',
  },
  pinB4KrishnaWhiteLotusGlow: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b4-krishna-white-lotus-glow.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF6E0',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 20%',
  },
  pinB4RadhaSandstoneGardenArch: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b4-radha-sandstone-garden-arch.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF5E6',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 15%',
  },
  pinB4KrishnaFluteCowsCourtyard: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b4-krishna-flute-cows-courtyard.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF5E6',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 25%',
  },
  pinB4VishnuSudarshanHalo: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b4-vishnu-sudarshan-halo.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#F5F3FF',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 20%',
  },
  pinB4NarasimhaHanumanSteps: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b4-narasimha-hanuman-steps.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF4E0',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 20%',
  },
  pinB4VrindavanShrineHanuman: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b4-vrindavan-shrine-hanuman.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#F2FDF4',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 20%',
  },
  pinB4KrishnaPalaceBalconyRiver: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b4-krishna-palace-balcony-river.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF6E8',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 25%',
  },
  pinB4VishnuGarudaDawnSky: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b4-vishnu-garuda-dawn-sky.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF5E4',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 20%',
  },
  pinB4KrishnaKadambaParrot: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b4-krishna-kadamba-parrot.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#ECFDF5',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 25%',
  },
  pinB4BalKrishnaSurabhiCow: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b4-bal-krishna-surabhi-cow.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF6E8',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 25%',
  },
  pinB4OilKrishnaFriendsMeadow: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b4-oil-krishna-friends-meadow.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#F8F9F0',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 25%',
  },
  pinB4KrishnaNuzzlingCalf: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b4-krishna-nuzzling-calf.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF4F6',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 20%',
  },
  pinB4ShivaGaneshaMoonNight: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b4-shiva-ganesha-moon-night.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#F2F6FF',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 15%',
  },
  pinB4BalaramaKrishnaGoldGlow: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b4-balarama-krishna-gold-glow.webp',
    textSide: 'left',
    textTone: 'light',
    textColor: '#FFF5E0',
    watermarkColor: '#FFF4E0',
    objectPosition: '50% 20%',
  },
  pinB4BalKrishnaDancingMonkeys: {
    src: 'scratch/production-videos/assets/pinterest-plates/pin-b4-bal-krishna-dancing-monkeys.webp',
    textSide: 'left',
    textTone: 'dark',
    textColor: '#2E1A10',
    watermarkColor: '#241914',
    objectPosition: '50% 20%',
  },
};

// Expert creative-director curation: authentic Pinterest-feed gradient plates + 4K temple/nature masters
// Every single track matches its exact deity, rasa, time-of-day, and verified open-side caption zone.
const TRACK_CURATION = {
  // Epic / Cosmic / Shiv / Jagannath / Ram
  'shiv-tandav-meter-devanagari-studio': { mood: 'moonlit', pool: [ART.pinShivaStarryNandi, ART.pinShivaMoonWatercolor, ART.ghatAarti5k, ART.clayDiyas6k] },
  'shiv-tandav-damaru': { mood: 'moonlit', pool: [ART.pinShivaStarryNandi, ART.pinShivaMoonWatercolor, ART.gangaAarti5k, ART.clayDiyas6k] },
  'talhati-shiv-stuti-bhairav': { mood: 'moonlit', pool: [ART.pinShivaMoonWatercolor, ART.pinShivaStarryNandi, ART.gangaAarti5k, ART.riverGhat5k] },
  'bhishma-stuti-bhairav': { mood: 'moonlit', pool: [ART.pinYashodaVishwaroopa, ART.giridhar, ART.pinKrishnaTwilightGlow, ART.riverGhat5k] },
  'gita-awakening': { mood: 'prabhat', pool: [ART.pinYashodaVishwaroopa, ART.giridhar, ART.pinPeacockOcean, ART.premMandir4k] },
  'ahe-neela-saila-pahadi': { mood: 'moonlit', pool: [ART.jagannathNight4k, ART.jagannathEve4k, ART.pinYugalMoonBoat, ART.gangaAarti5k] },
  'navdha-bhakti-sopaan-ramcharitmanas': { mood: 'barsana_sandhya', pool: [ART.ramaHanuman4k, ART.hanumanLeap, ART.gangaAarti5k, ART.riverGhat5k] },
  'sune-ri-maine-nirbal-ke-bal-ram': { mood: 'barsana_sandhya', pool: [ART.ramaHanuman4k, ART.hanumanLeap, ART.gangaAarti5k, ART.clayDiyas6k] },

  // Shri Radha Rani / Barsana / Prem Mandir / Kishori Ju
  'radha-kripa-kataksh': { mood: 'barsana_sandhya', pool: [ART.barsanaSunrise, ART.radhaLotus, ART.premMandir4k, ART.pinkLotus6k] },
  'gehe-radha': { mood: 'barsana_sandhya', pool: [ART.barsanaSunrise, ART.premMandir4k, ART.radhaLotus, ART.barsanaDance] },
  'kishori-mohi-apni-kar-lijai': { mood: 'barsana_sandhya', pool: [ART.radhaLotus, ART.pinRadhaKrishnaGouache, ART.premMandir4k, ART.pinkLotus6k] },
  'pragatyo-sab-braj-ko-singar': { mood: 'barsana_sandhya', pool: [ART.pinRadhaTwirlFestive, ART.barsanaDance, ART.barsanaSunrise, ART.radhaLotus] },
  'hamare-mai-shyama-ju-kau-raj': { mood: 'nikunj_yugal', pool: [ART.pinRadhaKrishnaGouache, ART.pinLotusBoatYugal, ART.premMandir4k, ART.radhaLotus] },
  'hariram-vyas-charanaravind-samaj': { mood: 'nikunj_yugal', pool: [ART.pinLotusBoatYugal, ART.pinkLotus6k, ART.pinRadhaKrishnaGouache, ART.premMandir4k] },

  // Adult Yugal Sarkar / Nitya Nikunj / Kelimal / Chaurasi / Raas / Sandhya / Hori
  'haridas-sahaj-jori-samaj-clean': { mood: 'nikunj_yugal', pool: [ART.pinRadhaKrishnaGouache, ART.pinYugalMonsoonEmbrace, ART.pinLotusBoatYugal, ART.premMandir4k] },
  'talhati-kelimal-1-kanhara': { mood: 'nikunj_yugal', pool: [ART.pinRadhaKrishnaGouache, ART.pinLotusBoatYugal, ART.pinYugalMonsoonEmbrace, ART.premMandir4k] },
  'talhati-chaurasi-41-sarang': { mood: 'nikunj_yugal', pool: [ART.pinRadhaKrishnaGouache, ART.pinYugalMonsoonEmbrace, ART.pinLotusBoatYugal, ART.premMandir4k] },
  'talhati-yugal-geet-kedar': { mood: 'prabhat', pool: [ART.bansivatPrabhat, ART.pinKanhaFluteCows4k, ART.pinPeacockOcean, ART.pinLotusBoatYugal] },
  'talhati-sandhya-stuti-yaman': { mood: 'barsana_sandhya', pool: [ART.gangaAarti5k, ART.premMandir4k, ART.ghatAarti5k, ART.clayDiyas6k] },
  'nav-nikunj-mandir-mein-pyari': { mood: 'nikunj_yugal', pool: [ART.pinRadhaKrishnaGouache, ART.pinLotusBoatYugal, ART.pinYugalMonsoonEmbrace, ART.premMandir4k] },
  'radhavallabh-merau-pyarau-vyas-vani': { mood: 'nikunj_yugal', pool: [ART.pinLotusBoatYugal, ART.pinRadhaKrishnaGouache, ART.premMandir4k, ART.pinkLotus6k] },
  'aaju-gopal-raas-ras-khelat': { mood: 'moonlit', pool: [ART.pinRaasMoonlight, ART.pinYugalMoonBoat, ART.pinPeacockOcean, ART.premMandir4k] },
  'meera-banshi-chori-duet': { mood: 'nikunj_yugal', pool: [ART.pinYugalMonsoonEmbrace, ART.pinRadhaKrishnaGouache, ART.pinLotusBoatYugal, ART.pinkLotus6k] },
  'meera-raskhan-baso-nainan-clean': { mood: 'nikunj_yugal', pool: [ART.pinKrishnaTwilightGlow, ART.pinRadhaKrishnaGouache, ART.pinYugalMoonBoat, ART.premMandir4k] },
  'meera-surdas-banke-bihari-reverb': { mood: 'barsana_sandhya', pool: [ART.premMandir4k, ART.pinKrishnaTwilightGlow, ART.gangaAarti5k, ART.clayDiyas6k] },
  'braj-ki-hori': { mood: 'barsana_sandhya', pool: [ART.pinRadhaTwirlFestive, ART.barsanaDance, ART.pinLotusBoatYugal, ART.peacock4k] },
  'fagun-ke-din-char-meera-holi': { mood: 'barsana_sandhya', pool: [ART.pinRadhaTwirlFestive, ART.barsanaDance, ART.pinYugalMonsoonEmbrace, ART.premMandir4k] },
  'rang-ranchi': { mood: 'barsana_sandhya', pool: [ART.pinRadhaTwirlFestive, ART.pinPeacockOcean, ART.pinLotusBoatYugal, ART.premMandir4k] },
  'van-mor': { mood: 'moonlit', pool: [ART.pinPeacockOcean, ART.peacock4k, ART.pavanLahar, ART.yamunaGhat] },
  'kesar-ki-boondan': { mood: 'prabhat', pool: [ART.pinKrishnaDawnHalo, ART.pinkLotus6k, ART.pinPeacockOcean, ART.barsanaDance] },

  // Moonlit Yamuna / Viraha / Sur-Vinay / Ghat Aarti / Diya
  'bansi-jamuna-pe': { mood: 'moonlit', pool: [ART.pinYugalMoonBoat, ART.yamunaLake, ART.yamunaGhat, ART.yamunaDiya] },
  'meera-shyam-diwani-lofi-clean': { mood: 'moonlit', pool: [ART.pinKrishnaTwilightGlow, ART.pinYugalMoonBoat, ART.clayDiyas6k, ART.riverGhat5k] },
  'meera-piya-bin-soono-folk-clean': { mood: 'moonlit', pool: [ART.pinKrishnaTwilightGlow, ART.pinYugalMoonBoat, ART.riverGhat5k, ART.clayDiyas6k] },
  'meera-barsai-badariya-lofi-clean': { mood: 'moonlit', pool: [ART.pinYugalMonsoonEmbrace, ART.pinPeacockOcean, ART.peacock4k, ART.riverGhat5k] },
  'meera-tulsidas-bhakti-dhara-clean': { mood: 'barsana_sandhya', pool: [ART.pinKrishnaTwilightGlow, ART.ghatAarti5k, ART.gangaAarti5k, ART.clayDiyas6k] },
  'samdarshi': { mood: 'moonlit', pool: [ART.pinKrishnaTwilightGlow, ART.riverGhat5k, ART.gangaAarti5k, ART.clayDiyas6k] },
  'karni-kar-lai': { mood: 'moonlit', pool: [ART.pinKrishnaTwilightGlow, ART.clayDiyas6k, ART.ghatAarti5k, ART.riverGhat5k] },
  'hari-gun-ga-lay': { mood: 'moonlit', pool: [ART.riverGhat5k, ART.gangaAarti5k, ART.pinKrishnaTwilightGlow, ART.clayDiyas6k] },
  'harigun-ga-lai': { mood: 'prabhat', pool: [ART.pinKrishnaDawnHalo, ART.gangaAarti5k, ART.bansivatPrabhat, ART.pinkLotus6k] },
  'mero-man-anat-kahan-sukh-pave': { mood: 'moonlit', pool: [ART.pinYugalMoonBoat, ART.pinKrishnaTwilightGlow, ART.riverGhat5k, ART.clayDiyas6k] },
  'mo-sam-kaun-kutil-khal-kami': { mood: 'moonlit', pool: [ART.pinKrishnaTwilightGlow, ART.ghatAarti5k, ART.clayDiyas6k, ART.riverGhat5k] },
  'giridhar-jab-apnau-kar-jane': { mood: 'moonlit', pool: [ART.giridhar, ART.pinYashodaVishwaroopa, ART.premMandir4k, ART.riverGhat5k] },

  // Prabhat / Bal-Krishna / Vatsalya / Damodar / Gau-Charan
  'jago-bansiwale': { mood: 'prabhat', pool: [ART.pinKrishnaDawnHalo, ART.bansivatPrabhat, ART.divyaJyoti, ART.pinkLotus6k] },
  'mohan-jaag-ho-bali-jaai-bhairav': { mood: 'prabhat', pool: [ART.pinKrishnaDawnHalo, ART.pinkLotus6k, ART.divyaJyoti, ART.bansivatPrabhat] },
  'maiya-mori-kamri': { mood: 'prabhat', pool: [ART.pinYashodaCalfCourtyard, ART.pinKanhaFluteCows4k, ART.pinYashodaVishwaroopa, ART.divyaJyoti] },
  'raskhan-surdas-braj-vatsalya': { mood: 'prabhat', pool: [ART.pinKanhaFluteCows4k, ART.pinYashodaCalfCourtyard, ART.pinYashodaVishwaroopa, ART.pavanLahar] },
  'jashoda-tere-bhagya-ki-kahi-na-jaai': { mood: 'prabhat', pool: [ART.pinYashodaVishwaroopa, ART.pinYashodaCalfCourtyard, ART.pinKanhaFluteCows4k, ART.pinkLotus6k] },
  'din-dulah-mero-kunwar-kanhaiya': { mood: 'prabhat', pool: [ART.pinKanhaFluteCows4k, ART.pinKrishnaDawnHalo, ART.pinYashodaCalfCourtyard, ART.premMandir4k] },
  'manush-hau-to': { mood: 'prabhat', pool: [ART.pinPeacockOcean, ART.pinKanhaFluteCows4k, ART.peacock4k, ART.bansivatPrabhat] },
  'vrindavan-kyon-na-bhaye-ham-mor': { mood: 'prabhat', pool: [ART.pinPeacockOcean, ART.peacock4k, ART.pavanLahar, ART.pinLotusBoatYugal] },
  'kunti-stuti-part-1': { mood: 'prabhat', pool: [ART.pinYashodaVishwaroopa, ART.pinKrishnaDawnHalo, ART.pinYashodaCalfCourtyard, ART.pinkLotus6k] },
  'kunti-stuti-part-2': { mood: 'prabhat', pool: [ART.pinYashodaCalfCourtyard, ART.pinYashodaVishwaroopa, ART.pinKanhaFluteCows4k, ART.divyaJyoti] },
  'govinda-damodara-part-1': { mood: 'prabhat', pool: [ART.pinYashodaCalfCourtyard, ART.pinYashodaVishwaroopa, ART.pinKanhaFluteCows4k, ART.divyaJyoti] },
  'govinda-damodara-part-2': { mood: 'prabhat', pool: [ART.pinYashodaVishwaroopa, ART.pinKanhaFluteCows4k, ART.pinYashodaCalfCourtyard, ART.pinkLotus6k] },
  'govinda-damodara-part-5': { mood: 'barsana_sandhya', pool: [ART.premMandir4k, ART.pinKrishnaTwilightGlow, ART.gangaAarti5k, ART.clayDiyas6k] },

  // Album #11: Ashtachhap & Nikunj Ras Dhara (Tracks 56..63 — Poetic-Silk Cinema + 21 Brand-New Mastered Plates!)
  'yah-tan-naval-kunwar-par-varon': { mood: 'nikunj_bihag', cinemaStyle: 'poetic-silk', pool: [ART.pinB2NikunjMoonGaze, ART.pinB2MoonlitSilkEmbrace, ART.pinB2ShrinathjiPichwai, ART.dlKadambaMoonFlute] },
  'yeh-dhan-dharm-hi-te-payo': { mood: 'gokul_swarna', cinemaStyle: 'poetic-silk', pool: [ART.pinB2CourtyardFluteSunlight, ART.pinB2YoungKrishnaCalves, ART.pinB2CalfCharanYamuna, ART.pinB2BalKrishnaMeadow] },
  'nain-bhari-dekhyau-nandkumar': { mood: 'kedar_viraha', cinemaStyle: 'poetic-silk', pool: [ART.pinB2TealFluteCrimson, ART.pinB2SaffronTurbanSoulful, ART.pinB2MistyLotusLakeFlute, ART.pinB2ShyamGoldenHaloDance] },
  'nand-bhawan-ko-bhusan-mai': { mood: 'gokul_swarna', cinemaStyle: 'poetic-silk', pool: [ART.pinB2BalKrishnaMeadow, ART.pinB2CalfCharanYamuna, ART.pinB2YoungKrishnaCalves, ART.pinB2VrindavanGhatsGold] },
  'kamal-mukh-dekhat-kon-aghaay': { mood: 'nikunj_bihag', cinemaStyle: 'poetic-silk', pool: [ART.pinB2SaffronTurbanSoulful, ART.pinB2LotusHandsTwilight, ART.pinB2MistyLotusLakeFlute, ART.pinB2TealFluteCrimson] },
  'bihari-tere-naina-roop-bhare': { mood: 'nikunj_bihag', cinemaStyle: 'poetic-silk', pool: [ART.pinB2EyesLockedDevotion, ART.pinB2NikunjMoonGaze, ART.pinB2MoonlitSilkEmbrace, ART.pinB2LotusHandsTwilight] },
  'shyama-ju-ke-charnan-ki-balihari': { mood: 'malhar_monsoon', cinemaStyle: 'poetic-silk', pool: [ART.pinB2RadhaCharanKamal4k, ART.pinB2CharanSevaHands, ART.pinB2NikunjSevaMoon, ART.pinB2LotusHandsTwilight] },
  'bhijat-kab-dekhon-in-naina': { mood: 'malhar_monsoon', cinemaStyle: 'poetic-silk', pool: [ART.pinB2MonsoonGovardhan, ART.pinB2MoonlitSilkEmbrace, ART.dlMonsoonBalKrishnaBoat, ART.pinB2RoseMoonFlute] },

  // Album #12: Prem-Mehfil — Classic Ghazals, Shayari & Mahasangam (Tracks 64..71 — Batch 3 + Batch 2 Museum Plates!)
  'zihaal-e-miskeen-khusrau-ghazal': { mood: 'mehfil_shama', cinemaStyle: 'poetic-silk', pool: [ART.pinB3TempleArchDevotion, ART.pinB3MoonBoatNikunjEmbrace, ART.pinB3SunsetBlossomYugal, ART.pinB2RoseMoonFlute] },
  'dil-e-nadaan-tujhe-hua-kya-hai-ghalib': { mood: 'mehfil_shama', cinemaStyle: 'poetic-silk', pool: [ART.pinB3MoonlitVrindavanVoyage, ART.pinB3WhiteSteedForest4k, ART.pinB2SaffronTurbanSoulful, ART.clayDiyas6k] },
  'joi-joi-pyaro-prem-vatika-mashup': { mood: 'nikunj_bihag', cinemaStyle: 'poetic-silk', pool: [ART.pinB2NikunjMoonGaze, ART.pinB3MoonBoatNikunjEmbrace, ART.pinB2EyesLockedDevotion, ART.pinB2RadhaCharanKamal4k] },
  'na-kisi-ki-aankh-ka-noor-muztar': { mood: 'malhar_monsoon', cinemaStyle: 'poetic-silk', pool: [ART.pinB3GopisYamunaDarshan3k, ART.pinB3EmeraldLotusPond, ART.pinB2MistyLotusLakeFlute, ART.pinB3MoonlitVrindavanVoyage] },
  'ati-sudho-saneh-kabir-ghananand-mashup': { mood: 'nikunj_bihag', cinemaStyle: 'poetic-silk', pool: [ART.pinB3SunsetBlossomYugal, ART.pinB3PastelTanpuraBoat, ART.pinB2LotusHandsTwilight, ART.pinB3MoonlitYamunaSakhis] },
  'hasti-apni-habab-ki-si-hai-mir': { mood: 'mehfil_shama', cinemaStyle: 'poetic-silk', pool: [ART.pinB3EmeraldLotusPond, ART.pinB3PastelTanpuraBoat, ART.pinB2RoseMoonFlute, ART.pinB3MoonlitYamunaSakhis] },
  'piya-bin-suno-hamaro-pranaam-meera-mashup': { mood: 'kedar_viraha', cinemaStyle: 'poetic-silk', pool: [ART.pinB2ShrinathjiPichwai, ART.pinB3TempleArchDevotion, ART.pinB2SaffronTurbanSoulful, ART.pinB3GopisYamunaDarshan3k] },
  'lagta-nahi-hai-dil-mira-zafar': { mood: 'mehfil_shama', cinemaStyle: 'poetic-silk', pool: [ART.pinB3WhiteSteedForest4k, ART.pinB3MoonlitVrindavanVoyage, ART.pinB2LotusHandsTwilight, ART.clayDiyas6k] },

  // Album #13: Samaj-Gayan & Shloka Mahavrund (Tracks 72..79 — De-duplicated with Batch 4!)
  'shriban-dham-ratat-radha-samaj-chorus': { mood: 'nikunj_bihag', cinemaStyle: 'poetic-silk', pool: [ART.pinB4YugalFloralJhulaForest, ART.pinB3MoonlitVrindavanVoyage, ART.pinB2VrindavanGhatsGold, ART.pinB4KrishnaPalaceBalconyRiver] },
  'hare-krishna-kirtan-ke-yuth-samaj-chorus': { mood: 'gokul_swarna', cinemaStyle: 'poetic-silk', pool: [ART.pinB4ChaitanyaSunsetBoat, ART.pinB3KadambaBlossomsKrishna, ART.pinB4OilKrishnaFriendsMeadow, ART.pinB2BalKrishnaMeadow] },
  'maiya-mori-main-nahi-makhan-samaj-chorus': { mood: 'gokul_swarna', cinemaStyle: 'poetic-silk', pool: [ART.pinB4BalKrishnaDancingMonkeys, ART.pinB3MakhanChorVermilion, ART.pinB4YashodaBalCourtyard, ART.pinB2YoungKrishnaCalves] },
  'payo-ji-maine-ram-ratan-samaj-chorus': { mood: 'barsana_sandhya', cinemaStyle: 'poetic-silk', pool: [ART.pinB4RamSquirrelMoonriver, ART.pinB3RamHanumanDivineGrace, ART.pinB3ShriRamKodandaOchre, ART.pinB4NarasimhaHanumanSteps] },
  'shri-krishnashtakam-bhaje-vrajaika-samaj-chorus': { mood: 'kedar_viraha', cinemaStyle: 'poetic-silk', pool: [ART.pinB4VishnuSudarshanHalo, ART.pinB3CosmicSudarshan5k, ART.pinB4KrishnaWhiteLotusGlow, ART.pinB3SudarshanGoldOil4k] },
  'charan-kamal-main-brajvasin-samaj-chorus': { mood: 'gokul_swarna', cinemaStyle: 'poetic-silk', pool: [ART.pinB4BalKrishnaSurabhiCow, ART.pinB2RadhaCharanKamal4k, ART.pinB2CharanSevaHands, ART.pinB4KrishnaNuzzlingCalf] },
  'man-mein-basi-lalan-ek-vinay-savaiya-chorus': { mood: 'nikunj_bihag', cinemaStyle: 'poetic-silk', pool: [ART.pinB4YugalInkArchFlute, ART.pinB3MoonBoatNikunjEmbrace, ART.pinB2NikunjMoonGaze, ART.pinB2SaffronTurbanSoulful] },
  'jab-dant-na-the-barsane-ladili-savaiya-chorus': { mood: 'barsana_sandhya', cinemaStyle: 'poetic-silk', pool: [ART.pinB4RadhaSandstoneGardenArch, ART.pinB3RadhaPinkMatkiGlow, ART.barsanaSunrise, ART.pinB4PichwaiPinkLotusFlute] },

  // Album #14: Radha-Yugal Naam Mahasankirtan (Tracks 80..87 — High-Energy Ecstatic Kirtan!)
  'hamarein-mayi-radha-naam-ki-tek-mahakirtan': { mood: 'barsana_sandhya', cinemaStyle: 'poetic-silk', pool: [ART.pinB4KrishnaRadhaCrimsonSari, ART.pinB3TempleArchDevotion, ART.pinB3RadhaPinkMatkiGlow, ART.pinB4RadhaSandstoneGardenArch] },
  'shri-radhe-radhe-gaungi-mahakirtan': { mood: 'nikunj_bihag', cinemaStyle: 'poetic-silk', pool: [ART.pinB4YugalHandsGoldBlossoms, ART.pinB3SunsetBlossomYugal, ART.pinB2EyesLockedDevotion, ART.pinB4PichwaiPinkLotusFlute] },
  'yugal-naam-mahasankirtan-128bpm': { mood: 'nikunj_bihag', cinemaStyle: 'poetic-silk', pool: [ART.pinB4KrishnaFluteCowsCourtyard, ART.pinB3MoonlitYamunaSakhis, ART.pinRaasMoonlight, ART.pinB2ShyamGoldenHaloDance] },
  'mohan-radhe-radhe-bain-bolen-kirtan': { mood: 'kedar_viraha', cinemaStyle: 'poetic-silk', pool: [ART.pinB4KrishnaFluteTwilightRiver, ART.pinB3KadambaBlossomsKrishna, ART.pinB2TealFluteCrimson, ART.pinB4KrishnaKadambaParrot] },
  'antim-shwas-bhajan-aatur-karo-kirtan': { mood: 'mehfil_shama', cinemaStyle: 'poetic-silk', pool: [ART.pinB4DevoteeShivlingBeam, ART.gangaAarti5k, ART.ghatAarti5k, ART.clayDiyas6k] },
  'hare-krishna-radha-raman-hari-bol-mahakirtan': { mood: 'gokul_swarna', cinemaStyle: 'poetic-silk', pool: [ART.pinB4VishnuGarudaDawnSky, ART.pinB3SudarshanGoldOil4k, ART.pinB4BalaramaKrishnaGoldGlow, ART.pinB2BalKrishnaMeadow] },
  'shri-radhe-teri-kripa-drishti-bhaktamali-kirtan': { mood: 'kedar_viraha', cinemaStyle: 'poetic-silk', pool: [ART.pinB4PremanandLotusPond, ART.radhaLotus, ART.pinB2RadhaCharanKamal4k, ART.pinB4RadhaSandstoneGardenArch] },
  'shri-radha-naam-rato-din-rain-roop-madhuri-kirtan': { mood: 'nikunj_bihag', cinemaStyle: 'poetic-silk', pool: [ART.pinB4PichwaiPinkLotusFlute, ART.pinB3PastelTanpuraBoat, ART.pinB3MoonBoatNikunjEmbrace, ART.pinB4YugalHandsGoldBlossoms] },

  // Album #15: Rasik Yugal Mahavrund (Tracks 88..92 — 5 Divine Rasik Chorus Masterpieces!)
  'tero-mukh-neeko-ki-mero-chandrasakhi-chorus': { mood: 'nikunj_bihag', cinemaStyle: 'poetic-silk', pool: [ART.pinB4KrishnaKadambaParrot, ART.pinB2EyesLockedDevotion, ART.pinB2NikunjMoonGaze, ART.pinB2MoonlitSilkEmbrace] },
  'vrindavan-ke-rookh-mohi-brajbasin-chorus': { mood: 'gokul_swarna', cinemaStyle: 'poetic-silk', pool: [ART.pinB4VrindavanShrineHanuman, ART.pinB3EmeraldYamunaLeap, ART.pinB4OilKrishnaFriendsMeadow, ART.pinB3WhiteSteedForest4k] },
  'aarti-kije-yugalkisor-basibo-chorus': { mood: 'mehfil_shama', cinemaStyle: 'poetic-silk', pool: [ART.pinB4KrishnaWhiteLotusGlow, ART.gangaAarti5k, ART.pinB2ShrinathjiPichwai, ART.pinB4NarasimhaHanumanSteps] },
  'braj-ki-raj-rangilo-kanh-chandrasakhi-chorus': { mood: 'gokul_swarna', cinemaStyle: 'poetic-silk', pool: [ART.pinB4BalKrishnaEmeraldLotus, ART.pinB3EmeraldLotusPond, ART.pinB4KrishnaNuzzlingCalf, ART.pinB2BalKrishnaMeadow] },
  'braj-chaurasi-kos-doha-garland-chorus': { mood: 'barsana_sandhya', cinemaStyle: 'poetic-silk', pool: [ART.pinB4KrishnaPalaceBalconyRiver, ART.pinB3MoonlitVrindavanVoyage, ART.pinB4OilKrishnaFriendsMeadow, ART.pinB2VrindavanGhatsGold] },

  // Album #16: Braj Rasiya Mahadhamal (Tracks 93..100 — 100% UNIQUE leads!)
  'dekhau-braj-ke-log-naval-rasiya-dhamal': { mood: 'barsana_sandhya', cinemaStyle: 'poetic-silk', pool: [ART.pinB4BrajHoliGulal, ART.pinRadhaTwirlFestive, ART.barsanaDance, ART.pinB3SunsetBlossomYugal] },
  'fagun-maas-suhayo-barsana-rasiya': { mood: 'barsana_sandhya', cinemaStyle: 'poetic-silk', pool: [ART.pinB3RadhaPinkMatkiGlow, ART.pinB4RadhaSandstoneGardenArch, ART.barsanaSunrise, ART.pinB4BrajHoliGulal] },
  'ho-rasiya-main-to-saran-tihari-dhamal': { mood: 'nikunj_bihag', cinemaStyle: 'poetic-silk', pool: [ART.pinB4KrishnaNuzzlingCalf, ART.pinB2EyesLockedDevotion, ART.pinB3SunsetBlossomYugal, ART.pinB2NikunjMoonGaze] },
  'aaj-biraj-mein-hori-huranga-dhamal': { mood: 'barsana_sandhya', cinemaStyle: 'poetic-silk', pool: [ART.pinB4OilKrishnaFriendsMeadow, ART.barsanaDance, ART.pinB4BrajHoliGulal, ART.pinRadhaTwirlFestive] },
  'shri-giriraj-bas-main-paoon-dhamal': { mood: 'gokul_swarna', cinemaStyle: 'poetic-silk', pool: [ART.pinB4BalaramaKrishnaGoldGlow, ART.giridhar, ART.pinB2MonsoonGovardhan, ART.pinB4KrishnaFluteCowsCourtyard] },
  'hum-braj-mandal-ke-rasiya-dhamal': { mood: 'gokul_swarna', cinemaStyle: 'poetic-silk', pool: [ART.pinB4YashodaBalCourtyard, ART.pinB3KadambaBlossomsKrishna, ART.pinB4KrishnaFluteCowsCourtyard, ART.pinB2BalKrishnaMeadow] },
  'bandho-prem-ki-dor-rasiya-dhamal': { mood: 'nikunj_bihag', cinemaStyle: 'poetic-silk', pool: [ART.pinB3MoonBoatNikunjEmbrace, ART.pinB4YugalFloralJhulaForest, ART.pinB2MoonlitSilkEmbrace, ART.pinB2NikunjMoonGaze] },
  'brajmandal-des-dikhao-rasiya-dhamal': { mood: 'barsana_sandhya', cinemaStyle: 'poetic-silk', pool: [ART.pinB3MoonlitVrindavanVoyage, ART.pinB4KrishnaPalaceBalconyRiver, ART.barsanaSunrise, ART.pinB2VrindavanGhatsGold] },

  // Album #17: Rasik Sant Mahamilan (Tracks 101..108 — 100% UNIQUE leads!)
  'tere-nain-radhe-hi-ko-rasik-duet': { mood: 'nikunj_bihag', cinemaStyle: 'poetic-silk', pool: [ART.pinB2EyesLockedDevotion, ART.pinB4KrishnaRadhaCrimsonSari, ART.pinB2NikunjMoonGaze, ART.pinB3SunsetBlossomYugal] },
  'mohi-brajbasin-chasma-nitya-vihar-qawwali': { mood: 'mehfil_shama', cinemaStyle: 'poetic-silk', pool: [ART.pinB3TempleArchDevotion, ART.pinB4ChaitanyaSunsetBoat, ART.pinB4PremanandLotusPond, ART.gangaAarti5k] },
  'ya-sanwre-jai-radhe-dadra': { mood: 'barsana_sandhya', cinemaStyle: 'poetic-silk', pool: [ART.pinB2ShyamGoldenHaloDance, ART.pinB4YugalHandsGoldBlossoms, ART.pinB3RadhaPinkMatkiGlow, ART.pinRadhaTwirlFestive] },
  'bhajan-mahal-joi-joi-classical-duet': { mood: 'kedar_viraha', cinemaStyle: 'poetic-silk', pool: [ART.pinB3PastelTanpuraBoat, ART.pinB4YugalInkArchFlute, ART.pinB2NikunjSevaMoon, ART.pinB3MoonBoatNikunjEmbrace] },
  'deen-dukh-harani-kavitta-bhavai': { mood: 'barsana_sandhya', cinemaStyle: 'poetic-silk', pool: [ART.pinB4NarasimhaHanumanSteps, ART.radhaLotus, ART.pinB2RadhaCharanKamal4k, ART.pinB4RadhaSandstoneGardenArch] },
  'nandanandan-bansi-bajai-teentaal': { mood: 'moonlit', cinemaStyle: 'poetic-silk', pool: [ART.dlKadambaMoonFlute, ART.pinB4KrishnaFluteTwilightRiver, ART.pinB2TealFluteCrimson, ART.pinB2RoseMoonFlute] },
  'vrindavan-renu-twin-female-duet': { mood: 'gokul_swarna', cinemaStyle: 'poetic-silk', pool: [ART.pinB2CalfCharanYamuna, ART.pinB4BalKrishnaSurabhiCow, ART.pinB3EmeraldLotusPond, ART.pinB2VrindavanGhatsGold] },
  'ashta-rasik-mahamilan-grand-finale': { mood: 'mehfil_shama', cinemaStyle: 'poetic-silk', pool: [ART.pinB4ShivaGaneshaMoonNight, ART.pinB4PremanandLotusPond, ART.pinB4ChaitanyaSunsetBoat, ART.pinB3MoonlitVrindavanVoyage] },

  // Album #18: Divya Ashtakam Mahasankalan (Tracks 109..114 — 100% UNIQUE leads!)
  'shri-yugalashtakam-jiva-goswami-8v': { mood: 'nikunj_bihag', cinemaStyle: 'poetic-silk', pool: [ART.pinB3SunsetBlossomYugal, ART.pinB4YugalFloralJhulaForest, ART.pinB3MoonBoatNikunjEmbrace, ART.pinB2NikunjMoonGaze] },
  'shri-yamunashtakam-vallabhacharya-8v': { mood: 'moonlit', cinemaStyle: 'poetic-silk', pool: [ART.pinB3MoonlitYamunaSakhis, ART.pinB4KrishnaWhiteLotusGlow, ART.yamunaGhat, ART.pinB4KrishnaFluteTwilightRiver] },
  'shri-govindashtakam-adi-shankaracharya-8v': { mood: 'gokul_swarna', cinemaStyle: 'poetic-silk', pool: [ART.pinB3SudarshanGoldOil4k, ART.pinB4VishnuSudarshanHalo, ART.pinB3CosmicSudarshan5k, ART.pinB4VishnuGarudaDawnSky] },
  'nimbarka-bilvamangal-mahavani-stotramala': { mood: 'prabhat', cinemaStyle: 'poetic-silk', pool: [ART.pinB2VrindavanGhatsGold, ART.pinB4VishnuGarudaDawnSky, ART.pinKrishnaDawnHalo, ART.pinB4BalaramaKrishnaGoldGlow] },
  'brahmanda-purana-radha-ashtaka-stotram': { mood: 'barsana_sandhya', cinemaStyle: 'poetic-silk', pool: [ART.pinB3GopisYamunaDarshan3k, ART.pinB4PichwaiPinkLotusFlute, ART.radhaLotus, ART.pinkLotus6k] },
  'vanshi-ali-sanatkumar-radha-chalisa-stuti': { mood: 'nikunj_bihag', cinemaStyle: 'poetic-silk', pool: [ART.pinB2NikunjSevaMoon, ART.pinB4PremanandLotusPond, ART.pinB3TempleArchDevotion, ART.pinB2RadhaCharanKamal4k] },
};

function classifyMoodAndArt(track) {
  if (TRACK_CURATION[track.slug]) {
    return TRACK_CURATION[track.slug];
  }
  const hay = `${track.slug} ${track.title} ${track.titleDevanagari || ''} ${track.raga || ''} ${track.deityTheme || ''} ${track.mood || ''}`.toLowerCase();

  if (hay.includes('shiv')) {
    return { mood: 'moonlit', pool: [ART.pinShivaStarryNandi, ART.pinShivaMoonWatercolor, ART.ghatAarti5k, ART.clayDiyas6k] };
  }
  if (hay.includes('yamuna') || hay.includes('midnight') || hay.includes('raas') || hay.includes('meera')) {
    return { mood: 'moonlit', pool: [ART.pinKrishnaTwilightGlow, ART.pinYugalMoonBoat, ART.yamunaLake, ART.riverGhat5k] };
  }
  if (hay.includes('radha') || hay.includes('kishori') || hay.includes('barsana') || hay.includes('sandhya')) {
    return { mood: 'barsana_sandhya', pool: [ART.barsanaSunrise, ART.radhaLotus, ART.premMandir4k, ART.gangaAarti5k] };
  }
  if (hay.includes('yugal') || hay.includes('nikunj') || hay.includes('kelimal') || hay.includes('chaurasi')) {
    return { mood: 'nikunj_yugal', pool: [ART.pinRadhaKrishnaGouache, ART.pinLotusBoatYugal, ART.pinYugalMonsoonEmbrace, ART.premMandir4k] };
  }
  return {
    mood: 'prabhat',
    pool: [ART.pinKrishnaDawnHalo, ART.pinYashodaCalfCourtyard, ART.pinKanhaFluteCows4k, ART.bansivatPrabhat, ART.divyaJyoti],
  };
}

function getAudioDuration(mp3Path) {
  const out = execFileSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', mp3Path],
    { encoding: 'utf8' }
  ).trim();
  return Math.max(10, Math.round(parseFloat(out) * 10) / 10);
}

/**
 * Balanced Devanagari line wrapper (<= maxLen chars/line) that avoids awkward
 * single-word orphan lines and keeps captions strictly inside the open caption column.
 */
function wrapDevanagari(text, maxLen = 25) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const words = clean.split(' ');
  // Prefer natural comma split if both halves fit cleanly
  const commaIdx = clean.indexOf(',');
  if (commaIdx > 6 && commaIdx < clean.length - 6) {
    const a = clean.slice(0, commaIdx + 1).trim();
    const b = clean.slice(commaIdx + 1).trim();
    if (a.length <= maxLen + 3 && b.length <= maxLen + 3) {
      return `${a}\n${b}`;
    }
  }
  // Balanced 2-line split when total length fits comfortably on 2 lines (eliminates orphan words)
  if (clean.length <= maxLen * 2 + 2 && words.length >= 2) {
    let bestSplit = 1;
    let bestScore = Infinity;
    for (let i = 1; i < words.length; i++) {
      const l1 = words.slice(0, i).join(' ');
      const l2 = words.slice(i).join(' ');
      // Penalize orphan 1-word line unless only 2 words exist
      const orphanPenalty = words.length > 2 && (i === 1 || i === words.length - 1) ? 14 : 0;
      const overflowPenalty = Math.max(0, l1.length - maxLen) * 5 + Math.max(0, l2.length - maxLen) * 5;
      const score = Math.abs(l1.length - l2.length) + orphanPenalty + overflowPenalty;
      if (score < bestScore) {
        bestScore = score;
        bestSplit = i;
      }
    }
    return `${words.slice(0, bestSplit).join(' ')}\n${words.slice(bestSplit).join(' ')}`;
  }
  // 3-line balanced fallback for very long Sanskrit shloka lines
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (!cur) cur = w;
    else if (cur.length + 1 + w.length <= maxLen) cur += ' ' + w;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 3).join('\n');
}

function buildCuesAndScenes(track, mp3Abs, mp3DurationSec) {
  const curated = classifyMoodAndArt(track);
  const { mood, pool } = curated;
  const cinemaStyle = curated.cinemaStyle || 'classic';
  const rawLines = Array.isArray(track.lyricsDevanagari)
    ? track.lyricsDevanagari.map((s) => String(s || '').trim()).filter(Boolean)
    : [];

  // Split very long stanza entries on danda (। / ॥) so each caption breathes naturally
  const expanded = [];
  for (const line of rawLines) {
    const parts = line
      .split(/(?<=[।॥])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length > 1) {
      for (const p of parts) expanded.push(p);
    } else {
      expanded.push(line);
    }
  }

  // Pure SILENT logo intro (0.0 -> 3.4s), then FULL original track untouched, then pure SILENT outro (5.2s)
  const introEnd = 3.8;
  const audioStart = 3.4;
  const audioEnd = Number((audioStart + mp3DurationSec).toFixed(2));
  const outroStart = Number(Math.max(introEnd + 10, audioEnd - 0.6).toFixed(2));
  const durationSec = Number((audioEnd + 5.2).toFixed(2));
  const vocalStart = Number((audioStart + 3.2).toFixed(2));
  const vocalEnd = Number(Math.max(vocalStart + 6, audioEnd - 2.0).toFixed(2));
  const totalVocalSpan = Math.max(6, vocalEnd - vocalStart);

  // Load real Whisper vocal-aligned timestamps when available (shifted cleanly by +audioStart!)
  const cues = [];
  const timingFile = path.join(TIMINGS_DIR, `${track.slug}.json`);
  let alignmentSource = 'fallback-even';
  if (fs.existsSync(timingFile)) {
    try {
      const aligned = JSON.parse(fs.readFileSync(timingFile, 'utf8'));
      if (Array.isArray(aligned.cues) && aligned.cues.length > 0) {
        alignmentSource = aligned.engine || 'whisper-aligned';
        for (let i = 0; i < aligned.cues.length; i++) {
          const ac = aligned.cues[i];
          const startSec = Number((audioStart + Number(ac.startSec)).toFixed(2));
          const endSec = Number(Math.min(outroStart - 0.4, audioStart + Number(ac.endSec)).toFixed(2));
          if (endSec <= startSec + 0.5) continue;
          cues.push({
            id: `cue-${String(i + 1).padStart(2, '0')}`,
            startSec,
            endSec,
            devanagari: wrapDevanagari(ac.devanagari, 23),
          });
        }
      }
    } catch {}
  }

  // Fallback only if align-lyrics.mjs has not yet generated timings/<slug>.json
  if (cues.length === 0) {
    const lineCount = Math.max(1, expanded.length);
    const gap = 0.55;
    const slot = Math.max(3.6, (totalVocalSpan - gap * Math.max(0, lineCount - 1)) / lineCount);
    let cursor = vocalStart;
    for (let i = 0; i < expanded.length; i++) {
      const startSec = Number(cursor.toFixed(2));
      const endSec = Number(Math.min(vocalEnd, cursor + slot).toFixed(2));
      if (endSec <= startSec + 0.8) break;
      cues.push({
        id: `cue-${String(i + 1).padStart(2, '0')}`,
        startSec,
        endSec,
        devanagari: wrapDevanagari(expanded[i], 25),
      });
      cursor = endSec + gap;
    }
  }

  const openingArtist = (track.artist || 'वृन्दोपनिषद् संकलित').trim();
  const openingTitle = (track.titleDevanagari || track.title || '').trim();
  const openingRaga = track.raga ? `राग ${track.raga}` : '';
  const metaLine = [openingTitle, openingRaga].filter(Boolean).join(' • ');

  const isDarkMood = ['moonlit', 'malhar_monsoon', 'kedar_viraha', 'nikunj_bihag', 'mehfil_shama'].includes(mood);
  const outroBg =
    mood === 'malhar_monsoon'
      ? '#05121B'
      : mood === 'nikunj_bihag'
        ? '#14080F'
        : mood === 'mehfil_shama'
          ? '#10080C'
          : mood === 'kedar_viraha'
            ? '#0A0918'
            : isDarkMood
              ? '#060812'
              : mood === 'barsana_sandhya'
                ? '#12080B'
                : '#090705';
  const shortArtist = openingArtist.replace(/\s*\([^)]*\)/g, '').trim();
  const ragaWhisper = cinemaStyle === 'poetic-silk' ? [openingRaga, shortArtist].filter(Boolean).join(' • ') : '';

  // Pick 4 to 6 visual scenes across the song duration
  const activeSpan = outroStart - 3.3;
  const sceneCount = Math.min(pool.length, Math.max(3, Math.round(activeSpan / 28)));
  const sceneLen = activeSpan / sceneCount;

  const scenes = [
    {
      id: 'scene-1-official-logo-intro',
      index: 1,
      startSeconds: 0.0,
      endSeconds: introEnd,
      background: { type: 'pure-void-black', color: '#000000' },
      heroLogo: {
        path: 'public/assets/icons/official-logo.svg',
        sizePx: 220,
        position: 'center',
        offsetY: -72,
      },
      introParticles: {
        sweepInSeconds: [0.65, 1.85],
        disperseOutSeconds: [2.75, 3.8],
        colors: ['#FFFBE6', '#E8C97E', '#C59B43'],
      },
      typography: [
        {
          role: 'brandWordmarkLatin',
          text: 'VRINDOPNISHAD',
          font: 'cinematicSerif',
          fontSizePx: 60,
          letterSpacing: '0.24em',
          color: '#E8C97E',
          enterAtSeconds: 0.70,
          exitAtSeconds: 3.65,
        },
        {
          role: 'brandMottoDevanagari',
          text: 'वृन्दावन नित्य निकुंज रस',
          font: 'verseDevanagari',
          fontSizePx: 30,
          color: 'rgba(231, 213, 180, 0.82)',
          enterAtSeconds: 1.15,
          exitAtSeconds: 3.65,
        },
      ],
    },
  ];

  for (let i = 0; i < sceneCount; i++) {
    const art = pool[i % pool.length];
    const sStart = Number((i === 0 ? 3.3 : 3.3 + i * sceneLen - 1.2).toFixed(2));
    const sEnd = Number((i === sceneCount - 1 ? outroStart + 0.6 : 3.3 + (i + 1) * sceneLen).toFixed(2));
    const isLightText = art.textTone === 'light';

    const flareGrad = isLightText
      ? mood === 'moonlit'
        ? 'radial-gradient(ellipse at 26% 52%, rgba(6,13,34,0.58) 0%, rgba(6,13,34,0.28) 52%, rgba(6,13,34,0) 78%)'
        : 'radial-gradient(ellipse at 26% 52%, rgba(34,12,18,0.56) 0%, rgba(34,12,18,0.26) 52%, rgba(34,12,18,0) 78%)'
      : 'radial-gradient(ellipse at 26% 52%, rgba(255,249,240,0.68) 0%, rgba(255,249,240,0.32) 52%, rgba(255,249,240,0) 78%)';

    const glow = isLightText
      ? '0 2px 6px rgba(0,0,0,0.68), 0 4px 26px rgba(0,0,0,0.52)'
      : '0 1px 6px rgba(255,250,242,0.88), 0 3px 22px rgba(255,246,232,0.72)';

    const typography = [];
    const firstCueStart = cues[0]?.startSec ?? 12.0;
    if (i === 0 && firstCueStart >= 6.8) {
      const creditExit = Number(Math.min(10.2, Math.max(6.2, firstCueStart - 0.55)).toFixed(2));
      typography.push(
        {
          role: 'creditLabel',
          text: openingArtist,
          font: 'verseDevanagari',
          fontSizePx: 24,
          fontWeight: 600,
          color: isLightText ? '#E8C97E' : '#6A3A1E',
          textGlow: glow,
          enterAtSeconds: 4.1,
          exitAtSeconds: creditExit,
        },
        {
          role: 'creditName',
          text: metaLine,
          font: 'verseDevanagari',
          fontSizePx: 30,
          fontWeight: 600,
          color: art.textColor,
          textGlow: glow,
          enterAtSeconds: 4.35,
          exitAtSeconds: creditExit,
        }
      );
    }

    const bucketStart = i === 0 ? 3.3 : 3.3 + i * sceneLen;
    const bucketEnd = i === sceneCount - 1 ? outroStart : 3.3 + (i + 1) * sceneLen;
    let lIdx = 1;
    for (const c of cues) {
      const mid = (c.startSec + c.endSec) / 2;
      if (mid >= bucketStart && mid < bucketEnd) {
        const enterAt = Number(Math.max(sStart + 0.15, c.startSec).toFixed(2));
        const exitAt = Number(Math.min(sEnd - 0.15, Math.max(enterAt + 1.0, c.endSec)).toFixed(2));
        if (exitAt > enterAt + 0.4) {
          typography.push({
            role: `lyric-${lIdx++}`,
            text: c.devanagari,
            font: 'verseDevanagari',
            fontSizePx: 46,
            fontWeight: 600,
            color: art.textColor,
            textGlow: glow,
            enterAtSeconds: enterAt,
            exitAtSeconds: exitAt,
          });
        }
      }
    }

    scenes.push({
      id: `scene-${i + 2}-${path.basename(art.src, '.webp')}`,
      index: i + 2,
      startSeconds: sStart,
      endSeconds: sEnd,
      textTone: art.textTone,
      watermarkColor: art.watermarkColor,
      image: {
        path: art.src,
        objectPosition: art.objectPosition,
      },
      cameraMotion: {
        scaleStart: 1.0,
        scaleEnd: cinemaStyle === 'poetic-silk' ? 1.036 : 1.028,
        translateXStartPct: cinemaStyle === 'poetic-silk' ? (i % 2 === 0 ? -0.45 : 0.45) : 0,
        translateXEndPct: cinemaStyle === 'poetic-silk' ? (i % 2 === 0 ? 0.55 : -0.55) : 0,
      },
      textRegion: {
        side: art.textSide,
        leftPx: art.textSide === 'left' ? 104 : undefined,
        rightPx: art.textSide === 'right' ? 104 : undefined,
        maxWidthPx: art.maxWidthPx ?? 640,
        topPx: 440,
        sunlitFlare: flareGrad,
      },
      typography,
    });
  }

  const lastArt = pool[(sceneCount - 1) % pool.length];
  scenes.push({
    id: `scene-${sceneCount + 2}-clean-bhav-outro`,
    index: sceneCount + 2,
    startSeconds: outroStart,
    endSeconds: durationSec,
    watermarkColor: '#E8C97E',
    background: {
      type: 'serene-outro-void',
      color: outroBg,
      softBokehImage: {
        path: lastArt.src,
        opacity: 0.16,
        blurPx: 26,
        brightness: 0.5,
      },
    },
    heroLogo: {
      path: 'public/assets/icons/official-logo.svg',
      sizePx: 150,
      position: 'center',
      offsetY: -110,
    },
    typography: [
      {
        role: 'brandWordmarkDevanagari',
        text: 'वृन्दोपनिषद्',
        font: 'displayDevanagari',
        fontSizePx: 92,
        color: '#FFFDF9',
        enterAtSeconds: Number((outroStart + 1.2).toFixed(2)),
      },
      {
        role: 'domainLine',
        text: 'BHAV.VRINDOPNISHAD.IN',
        font: 'cinematicSerif',
        fontSizePx: 26,
        letterSpacing: '0.24em',
        color: '#E8C97E',
        enterAtSeconds: Number((outroStart + 1.8).toFixed(2)),
      },
    ],
  });

  const recipe = {
    project: `batch-${track.slug}`,
    mood,
    alignmentSource,
    title: `वृन्दोपनिषद् — ${openingTitle}`,
    brand: {
      nameDevanagari: 'वृन्दोपनिषद्',
      nameLatin: 'VRINDOPNISHAD',
      motto: 'वृन्दावन नित्य निकुंज रस',
      url: 'BHAV.VRINDOPNISHAD.IN',
      officialLogoPath: 'public/assets/icons/official-logo.svg',
    },
    specs: {
      width: 1920,
      height: 1080,
      aspectRatio: '16:9',
      anamorphicLetterbox: {
        enabled: false,
        barHeightPx: 0,
        activeWidth: 1920,
        activeHeight: 1080,
        barColor: '#000000',
      },
      fps: 24,
      durationSeconds: durationSec,
      totalFrames: Math.round(durationSec * 24),
      cinemaStyle,
      ragaWhisper,
      watermark: {
        logoPath: 'public/assets/icons/official-logo.svg',
        text: 'वृन्दोपनिषद्',
        position: 'top-left-inside-active-frame',
        borderless: true,
        topPx: 32,
        leftPx: 40,
        inkColorOnLight: '#241914',
        inkColorOnDark: '#FFF4E0',
        opacity: 0.62,
        alwaysVisibleOnScenes: true,
      },
    },
    typography: {
      displayDevanagari: {
        fontFamily: "'Rozha One', 'Noto Serif Devanagari', serif",
        googleFont: 'Rozha+One',
      },
      verseDevanagari: {
        fontFamily: "'Laila', 'Noto Serif Devanagari', serif",
        googleFont: 'Laila:wght@400;500;600;700',
        fontSizeRangePx: [46, 50],
      },
      cinematicSerif: {
        fontFamily: "'Cinzel', 'Playfair Display', Georgia, serif",
        googleFont: 'Cinzel:wght@400;500;600',
      },
    },
    globalEffects: {
      filmGrain: { enabled: false },
      dustParticles: { enabled: false },
      foregroundBlurredFoliage: { enabled: false },
      shiningJugnus: {
        enabled: true,
        mode: isDarkMood ? 'moonlit-jugnus' : 'subtle-screen-glints',
        count: isDarkMood ? 6 : 5,
        blendMode: 'screen',
        coreColor: '#FFF8DC',
        haloColors: [
          'rgba(254, 240, 138, 0.52)',
          'rgba(245, 180, 60, 0.16)',
          'rgba(245, 180, 60, 0)',
        ],
        sizePxRange: [2, 4.5],
        daylightSuppression: !isDarkMood,
        outroSafeZoneExclusion: { xMinPct: 28, xMaxPct: 72, yMinPct: 30, yMaxPct: 72 },
      },
      driftingLeavesAndPetals: {
        enabled: true,
        count: 4,
        types: ['lotus-petal'],
        colors: mood === 'barsana_sandhya' ? ['#F9A8D4', '#FDE2E4'] : ['#FDE68A', '#E2E8F0'],
        opacityRange: [0.16, 0.28],
        noGiantBlobs: true,
        outroSafeZoneExclusion: { xMinPct: 28, xMaxPct: 72, yMinPct: 30, yMaxPct: 72 },
      },
    },
    audio: {
      primaryTrack: {
        path: path.relative(ROOT, mp3Abs).replace(/\\/g, '/'),
        trackStartOffsetSeconds: 0.0,
        timelineStartSeconds: audioStart,
        timelineEndSeconds: audioEnd,
        gain: 0.94,
        fadeInSeconds: 0.35,
        fadeOutSeconds: 1.8,
      },
    },
    cues,
    scenes,
  };

  return recipe;
}

async function main() {
  const args = process.argv.slice(2);
  const recipesOnly = args.includes('--recipes-only');
  const force = args.includes('--force');
  const limitIdx = args.indexOf('--limit');
  const limit = limitIdx >= 0 ? parseInt(args[limitIdx + 1], 10) : Infinity;
  const onlyIdx = args.indexOf('--only');
  const onlySet = onlyIdx >= 0 ? new Set(args[onlyIdx + 1].split(',').map((s) => s.trim())) : null;

  const { PUBLISHED_ALBUM_TRACKS } = await import(path.join(ROOT, 'src/data/publishedMusicAlbums.ts'));

  // Validate all referenced images exist on disk before building anything
  for (const [k, v] of Object.entries(ART)) {
    const abs = path.join(ROOT, v.src);
    if (!fs.existsSync(abs)) {
      throw new Error(`Missing artwork ${k}: ${abs}`);
    }
  }

  const manifest = [];
  let builtRecipes = 0;
  let renderedCount = 0;
  let skippedDone = 0;

  for (let i = 0; i < PUBLISHED_ALBUM_TRACKS.length; i++) {
    const t = PUBLISHED_ALBUM_TRACKS[i];
    const num = String(i + 1).padStart(2, '0');
    if (onlySet && !onlySet.has(t.slug)) continue;

    if (!force && !onlySet && DONE_SLUGS.has(t.slug)) {
      const doneFile = DONE_SLUGS.get(t.slug);
      const donePath = path.join(OUT_DIR, doneFile);
      if (fs.existsSync(donePath) && fs.statSync(donePath).size > 5_000_000) {
        manifest.push({ num, slug: t.slug, status: 'already_verified', mp4: doneFile });
        skippedDone++;
        continue;
      }
    }

    const av = t.audioVariants;
    const relAudio = Array.isArray(av)
      ? av[0]?.standard?.mp3 || av[0]?.mp3 || av[0]?.url
      : av?.standard?.mp3 || av?.high?.mp3 || av?.low?.mp3;
    if (!relAudio) {
      manifest.push({ num, slug: t.slug, status: 'missing_audio_url' });
      continue;
    }
    const mp3Abs = path.join(ROOT, 'public', relAudio.replace(/^\/+/, ''));
    if (!fs.existsSync(mp3Abs)) {
      manifest.push({ num, slug: t.slug, status: 'missing_mp3_file', path: mp3Abs });
      continue;
    }

    const mp3DurationSec = getAudioDuration(mp3Abs);
    const timingPath = path.join(TIMINGS_DIR, `${t.slug}.json`);
    if (!recipesOnly && !fs.existsSync(timingPath)) {
      console.log(`[${num}/${PUBLISHED_ALBUM_TRACKS.length}] Auto-aligning real vocals for ${t.slug} (Apple Metal Whisper)...`);
      spawnSync(process.execPath, [ALIGN_SCRIPT, '--only', t.slug], { cwd: ROOT, stdio: 'inherit' });
    }
    const recipe = buildCuesAndScenes(t, mp3Abs, mp3DurationSec);
    const durationSec = recipe.specs.durationSeconds;
    const recipePath = path.join(RECIPES_DIR, `batch-${num}-${t.slug}.json`);
    const outMp4 = path.join(OUT_DIR, `${num}-${t.slug}.mp4`);
    fs.writeFileSync(recipePath, JSON.stringify(recipe, null, 2));
    builtRecipes++;

    if (recipesOnly) {
      manifest.push({ num, slug: t.slug, mood: recipe.mood, durationSec, cues: recipe.cues.length, recipe: path.basename(recipePath), status: 'recipe_ready' });
      continue;
    }

    // Verify existing MP4 duration via ffprobe so truncated/interrupted/old-duration renders are never skipped
    let isCompleteExisting = false;
    if (!force && fs.existsSync(outMp4) && fs.statSync(outMp4).size > 5_000_000) {
      try {
        const existingDur = getAudioDuration(outMp4);
        if (Math.abs(existingDur - durationSec) <= 0.8) isCompleteExisting = true;
      } catch {}
    }
    if (isCompleteExisting) {
      manifest.push({ num, slug: t.slug, mood: recipe.mood, durationSec, status: 'skipped_existing', mp4: path.basename(outMp4) });
      continue;
    }

    if (renderedCount >= limit) break;

    console.log(`\n[${num}/${PUBLISHED_ALBUM_TRACKS.length}] Rendering ${t.slug} (${recipe.mood}, ${durationSec}s, ${recipe.cues.length} cues)...`);
    const t0 = Date.now();
    const res = spawnSync(process.execPath, [RENDER_SCRIPT, '--recipe', recipePath, '--out', outMp4], {
      cwd: ROOT,
      stdio: 'inherit',
    });
    const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
    if (res.status !== 0) {
      console.error(`FAILED ${t.slug} (exit ${res.status})`);
      manifest.push({ num, slug: t.slug, status: 'failed', exitCode: res.status });
      continue;
    }
    const mb = (fs.statSync(outMp4).size / (1024 * 1024)).toFixed(1);
    console.log(`DONE ${t.slug} -> ${mb} MB in ${elapsed}s`);
    manifest.push({ num, slug: t.slug, mood: recipe.mood, durationSec, mb: Number(mb), elapsedSec: Number(elapsed), status: 'rendered', mp4: path.basename(outMp4) });
    renderedCount++;
  }

  fs.writeFileSync(path.join(OUT_DIR, 'batch-manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(`\n=== SUMMARY: skippedDone=${skippedDone}, recipesBuilt=${builtRecipes}, rendered=${renderedCount} ===`);
}

main().catch((err) => {
  console.error('BATCH ERROR:', err);
  process.exit(1);
});
