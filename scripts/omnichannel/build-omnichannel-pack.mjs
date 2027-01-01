#!/usr/bin/env node
/**
 * Vrindopnishad / Vaani — 2027 Omnichannel Content & Publishing Pack Generator
 *
 * Reads all 18+ published albums & 114+ studio tracks from `src/data/publishedMusicAlbums.ts`
 * plus live Flow Music ledger metadata and outputs:
 *   1. scratch/omnichannel/omnichannel-pack.json           (structured multi-platform copy + schedules)
 *   2. scratch/omnichannel/omnichannel-calendar.csv        (90-day IST peak-window tracker across 6 platforms)
 *   3. scratch/omnichannel/omnichannel-command-center.html (Warm Porcelain matte 1-click Copy-Paste Cockpit)
 *
 * Enforces strict platform, SEO, domain (`.in` only), disclosure (`AI=Yes/No`), and zero-secret rules.
 *
 * Usage:
 *   node scripts/omnichannel/build-omnichannel-pack.mjs
 *   node scripts/omnichannel/build-omnichannel-pack.mjs --festival holi
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '../..');
const OUT_DIR = path.join(ROOT, 'scratch/omnichannel');

const FORBIDDEN_PUBLIC_TOKENS = [
  'flow music',
  'lyria',
  'suno ai',
  'suno.com',
  'cfut_',
  'hf_',
  'indresh',
  'vrindopnishad.com',
];

const FESTIVALS = [
  { id: 'makar-sankranti', name: 'Makar Sankranti / Magha Mela', hindi: 'मकर संक्रान्ति / माघ मेला', window: 'Jan 1–14, 2027', publishBy: 'Now (Live)', keywords: ['yamuna', 'ganga', 'prabhat', 'dawn', 'sankran', 'stotra', 'ashtak'] },
  { id: 'basant-panchami', name: 'Basant Panchami', hindi: 'बसंत पंचमी', window: 'Feb 2027', publishBy: 'Jan 15, 2027', keywords: ['yaman', 'basant', 'peet', 'fagun', 'rag', 'bansi'] },
  { id: 'maha-shivratri', name: 'Maha Shivratri', hindi: 'महाशिवरात्रि', window: 'Mar 2027', publishBy: 'Feb 5, 2027', keywords: ['shiv', 'damaru', 'tandav', 'bhairav', 'mahadev'] },
  { id: 'braj-holi', name: 'Braj Holi & Rangotsav', hindi: 'ब्रज होली एवं रंगोत्सव', window: 'Late Mar 2027', publishBy: 'Feb 22, 2027', keywords: ['holi', 'hori', 'fagun', 'rasiya', 'dhamal', 'rang', 'kesar'] },
  { id: 'ram-navami', name: 'Ram Navami & Hanuman Jayanti', hindi: 'राम नवमी एवं हनुमान जयंती', window: 'Apr 2027', publishBy: 'Mar 15, 2027', keywords: ['ram', 'navdha', 'tulsidas', 'hanuman', 'ayodhya'] },
];

const IST_WINDOWS = {
  ytLongEvening: '06:00 PM IST',
  ytLongMorning: '09:00 AM IST',
  ytBrahmaMuhurta: '04:00 AM IST',
  ytShortAM: '10:00 AM IST',
  ytShortPM: '07:30 PM IST',
  igReel: '06:30 PM IST',
  igCarousel: '09:30 AM IST',
  fbReel: '07:00 PM IST',
  fbCarousel: '08:30 AM IST',
  waDaily: '06:00 AM IST',
};

function cleanText(s) {
  return String(s || '').replace(/\s+/g, ' ').trim();
}

function stripParens(s) {
  return cleanText(s).replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
}

function detectFestival(track) {
  const hay = `${track.slug} ${track.title} ${track.titleDevanagari || ''} ${track.album || ''} ${track.raga || ''} ${(track.tags || []).join(' ')}`.toLowerCase();
  for (const f of FESTIVALS) {
    if (f.keywords.some((kw) => hay.includes(kw))) return f.id;
  }
  return 'evergreen';
}

function detectDeity(track) {
  const s = `${track.slug} ${track.title} ${track.deityTheme || ''}`.toLowerCase();
  if (s.includes('shiv') || s.includes('tandav') || s.includes('damaru')) return { id: 'shiva', hi: 'महादेव शिव', tags: ['Mahadev', 'ShivStotram', 'HarHarMahadev', 'ShivBhajan'] };
  if (s.includes('ram') || s.includes('navdha') || s.includes('sita')) return { id: 'ram', hi: 'श्री राम', tags: ['ShriRam', 'RamBhajan', 'Ramcharitmanas', 'JaiShriRam'] };
  if (s.includes('jagannath') || s.includes('neela-saila')) return { id: 'jagannath', hi: 'श्री जगन्नाथ', tags: ['Jagannath', 'PuriDham', 'JaiJagannath', 'BhaktiGeet'] };
  if (s.includes('holi') || s.includes('hori') || s.includes('fagun') || s.includes('rasiya') || s.includes('dhamal')) return { id: 'holi', hi: 'ब्रज होली रसिया', tags: ['BrajHoli', 'BarsanaHoli', 'Rasiya', 'RadhaKrishna'] };
  if (s.includes('ghazal') || s.includes('shayari') || s.includes('ghalib') || s.includes('khusrau') || s.includes('mir') || s.includes('zafar')) return { id: 'mehfil', hi: 'प्रेम-महफ़िल', tags: ['BhaktiShayari', 'KrishnaGhazal', 'SufiPoetry', 'SoulfulHindi'] };
  if (s.includes('yamuna') || s.includes('kalindi')) return { id: 'yamuna', hi: 'श्री यमुना जी', tags: ['YamunaJi', 'Yamunashtakam', 'Vrindavan', 'SanskritStotram'] };
  if (s.includes('radha') || s.includes('kishori') || s.includes('shyama') || s.includes('nikunj') || s.includes('kelimal')) return { id: 'radha', hi: 'श्री राधा रानी', tags: ['RadhaRani', 'RadheRadhe', 'Vrindavan', 'RadhaKrishna'] };
  return { id: 'krishna', hi: 'श्री कृष्ण', tags: ['KrishnaBhajan', 'Vrindavan', 'RadhaKrishna', 'BhaktiSong'] };
}

function clampLen(s, maxLen) {
  const str = cleanText(s);
  if (str.length <= maxLen) return str;
  const cut = str.slice(0, maxLen - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > maxLen * 0.6 ? cut.slice(0, lastSpace) : cut).trim();
}

function buildTagString(candidates, maxChars = 485) {
  const seen = new Set();
  const out = [];
  let len = 0;
  for (const raw of candidates) {
    const t = cleanText(raw);
    const key = t.toLowerCase();
    if (!t || seen.has(key)) continue;
    const add = (out.length ? 2 : 0) + t.length;
    if (len + add > maxChars) continue;
    seen.add(key);
    out.push(t);
    len += add;
  }
  return out.join(', ');
}

function firstLines(track, count = 2) {
  const lines = Array.isArray(track.lyricsDevanagari)
    ? track.lyricsDevanagari.map((l) => cleanText(l)).filter(Boolean)
    : [];
  return lines.slice(0, count);
}

function isMorningTrack(track) {
  const s = `${track.slug} ${track.title} ${track.raga || ''} ${track.mood || ''}`.toLowerCase();
  return /prabhat|jago|jaag|bhairav|stuti|stotra|ashtak|gita|kunti|bhishma|damodar|smaran/.test(s);
}

function formatDateOffset(baseIso, days) {
  const [y0, m0, d0] = baseIso.split('-').map(Number);
  const d = new Date(Date.UTC(y0, m0 - 1, d0 + days));
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function buildTrackPack(track, album, idx) {
  const deity = detectDeity(track);
  const festival = detectFestival(track);
  const morning = isMorningTrack(track);
  const hiTitle = stripParens(track.titleDevanagari || track.title);
  const enTitle = stripParens(String(track.title || '').split('—')[0].split('•')[0]);
  const hookLines = firstLines(track, 2);
  const allLines = (track.lyricsDevanagari || []).map((l) => cleanText(l)).filter(Boolean);
  const artist = cleanText(track.artist || 'वृन्दोपनिषद् संकलित');
  const raga = cleanText(track.raga || 'यमन');
  const canonicalUrl = `https://bhav.vrindopnishad.in/music/${track.albumSlug}`;
  const aiSynthetic = track.containsAiVocals === true ? 'Yes' : 'No';
  const scheduleDate = formatDateOffset('2027-01-02', idx);

  // 1. YouTube Long-Form
  const ytTitle = clampLen(`${hiTitle} | ${enTitle} — ${deity.hi} | वृन्दोपनिषद्`, 96);
  const ytTags = buildTagString([
    hiTitle,
    enTitle,
    `${enTitle} with lyrics`,
    artist,
    `${deity.hi} भजन`,
    ...deity.tags,
    `Raag ${raga}`,
    track.language || 'Hindi',
    'Vrindopnishad',
    'Vaani',
    morning ? 'Morning Bhajan' : 'Evening Bhajan',
    'Bhakti Song With Lyrics',
    'Peaceful Devotional Music',
    'Vrindavan Bhajan',
  ]);
  const ytHashtags = [...deity.tags.slice(0, 4).map((t) => `#${t}`), '#Vrindopnishad', '#Vaani', morning ? '#MorningBhajan' : '#EveningBhajan', '#WithLyrics'];
  const ytDescription = [
    `${hiTitle} (${enTitle}) — ${artist} | राग ${raga}`,
    `${deity.hi} के पावन भाव में निबद्ध शुद्ध देवनागरी बोल सहित प्रस्तुति।`,
    '',
    '॥ संपूर्ण बोल / Canonical Lyrics ॥',
    ...allLines,
    '',
    `🎧 सुनें और पढ़ें (Ad-Free): ${canonicalUrl}`,
    `🌿 संपूर्ण संग्रह: https://vrindopnishad.in`,
    `कमेंट में लिखिए 'जय श्री राधे' 🙏`,
    aiSynthetic === 'Yes'
      ? 'Disclosure: Contains AI-assisted devotional studio vocals arranged by वृन्दोपनिषद् वाणी on canonical human sacred text.'
      : 'Disclosure: Authentic devotional studio recording.',
    '',
    ytHashtags.join(' '),
  ].join('\n');

  // 2. YouTube Short (Serialized Part 1)
  const ytShortTitle = clampLen(`${hiTitle} (Part 1) | ${deity.hi} #Shorts`, 74);
  const ytShortHashtags = ['#Shorts', ...deity.tags.slice(0, 3).map((t) => `#${t}`), '#Vrindopnishad'];
  const ytShortCaption = `${hookLines[0] || hiTitle}\n${hookLines[1] || ''}\n\nपूरा भजन नीचे Related Video में सुनें 🙏\n${ytShortHashtags.join(' ')}`.trim();

  // 3. YouTube Community Carousel
  const ytCommunity = [
    `🌸 ${hiTitle} — ${artist}`,
    hookLines.length ? `“${hookLines[0]}”` : '',
    '',
    `पूरा संग्रह एवं शुद्ध देवनागरी पाठ पढ़ें: ${canonicalUrl}`,
    `आज का भाव आपको कैसा लगा? कमेंट में 'राधे राधे' लिखें 🙏`,
  ].filter((x, i, a) => !(x === '' && a[i - 1] === '')).join('\n');

  // 4. Instagram Reel (clean native 9:16, zero YT watermark!)
  const igHashtags = [...deity.tags.slice(0, 4).map((t) => `#${t}`), '#Vrindopnishad', '#VaaniMusic', '#BhaktiReels'];
  const igReelCaption = clampLen([
    `${hookLines[0] || hiTitle} ✨`,
    '',
    `${hiTitle} — ${artist} (${raga})`,
    allLines.length > 1 ? allLines.slice(0, 3).join('\n') : '',
    '',
    `कमेंट में लिखिए 'राधे' — पूरा भजन और शुद्ध पाठ लिंक Bio में उपलब्ध है 🪷`,
    `Save करें · अपने प्रियजनों के साथ Share करें 🙏`,
    '',
    igHashtags.join(' '),
  ].filter((x) => x !== undefined).join('\n'), 2100);

  // 5. Instagram 4:5 Carousel (5-Slide Save Engine)
  const igCarouselSlides = [
    { slide: 1, role: 'Hook Cover (Real Darshan)', text: `${hiTitle}` },
    { slide: 2, role: 'Verse 1 (Laila Bold)', text: hookLines[0] || hiTitle },
    { slide: 3, role: 'Verse 2 (Laila Bold)', text: hookLines[1] || allLines[2] || hiTitle },
    { slide: 4, role: 'Lineage & Raag', text: `${artist} · राग ${raga} · ${track.taal || ''}`.trim() },
    { slide: 5, role: 'Save & Share Crest', text: `Save & Share · bhav.vrindopnishad.in` },
  ];

  // 6. Facebook Reel + Native Post (link goes in FIRST COMMENT for max reach!)
  const fbHashtags = [...deity.tags.slice(0, 3).map((t) => `#${t}`), '#Vrindopnishad'];
  const fbPost = [
    `जय श्री राधे 🙏`,
    `${hiTitle} — ${artist}`,
    '',
    ...hookLines,
    '',
    `यदि यह पावन वाणी मन को छू जाए तो परिवार व मित्रों के साथ अवश्य Share करें।`,
    `(पूरा भजन एवं देवनागरी पाठ लिंक पहले कमेंट में दिया गया है 👇)`,
    '',
    fbHashtags.join(' '),
  ].join('\n');
  const fbFirstComment = `पूरा भजन सुनें और शुद्ध पाठ पढ़ें: ${canonicalUrl}`;

  // 7. WhatsApp Channel (daily calm 6:00 AM IST drop)
  const waMessage = [
    `🙏 *${hiTitle}*`,
    hookLines[0] ? `_${hookLines[0]}_` : '',
    `— ${artist}`,
    `सुनें व पढ़ें: ${canonicalUrl}`,
  ].filter(Boolean).join('\n');

  return {
    num: idx + 1,
    id: track.id,
    slug: track.slug,
    albumSlug: track.albumSlug,
    albumTitle: album?.titleDevanagari || track.album,
    titleDevanagari: hiTitle,
    titleEnglish: enTitle,
    artist,
    raga,
    bpm: track.tempoBpm || null,
    durationSec: track.durationSec || 0,
    deity: deity.id,
    deityLabel: deity.hi,
    festival,
    aiSynthetic,
    canonicalUrl,
    schedule: {
      date: scheduleDate,
      ytLongTime: morning ? IST_WINDOWS.ytBrahmaMuhurta : IST_WINDOWS.ytLongEvening,
      ytShortTime: morning ? IST_WINDOWS.ytShortAM : IST_WINDOWS.ytShortPM,
      igReelTime: IST_WINDOWS.igReel,
      igCarouselTime: IST_WINDOWS.igCarousel,
      fbReelTime: IST_WINDOWS.fbReel,
      waTime: IST_WINDOWS.waDaily,
    },
    youtubeLong: { title: ytTitle, description: ytDescription, tags: ytTags, hashtags: ytHashtags },
    youtubeShort: { title: ytShortTitle, caption: ytShortCaption, hashtags: ytShortHashtags, relatedLink: canonicalUrl },
    youtubeCommunity: { text: ytCommunity },
    instagramReel: { caption: igReelCaption, hashtags: igHashtags, commentTrigger: 'राधे' },
    instagramCarousel: { slides: igCarouselSlides, caption: `${hiTitle} — ${artist}\nSwipe करें व Save करें 🌸\n${igHashtags.slice(0, 5).join(' ')}` },
    facebook: { postText: fbPost, firstComment: fbFirstComment, hashtags: fbHashtags },
    whatsapp: { message: waMessage },
  };
}

function validatePack(pack) {
  const errors = [];
  for (const item of pack.items) {
    const publicBlob = JSON.stringify({
      yt: item.youtubeLong,
      ys: item.youtubeShort,
      yc: item.youtubeCommunity,
      ig: item.instagramReel,
      igc: item.instagramCarousel,
      fb: item.facebook,
      wa: item.whatsapp,
    }).toLowerCase();

    for (const tok of FORBIDDEN_PUBLIC_TOKENS) {
      if (publicBlob.includes(tok)) {
        errors.push(`Forbidden token "${tok}" in ${item.slug}`);
      }
    }
    if (item.youtubeLong.title.length > 100) errors.push(`YT title > 100 chars: ${item.slug} (${item.youtubeLong.title.length})`);
    if (item.youtubeLong.tags.length > 500) errors.push(`YT tags > 500 chars: ${item.slug} (${item.youtubeLong.tags.length})`);
    if (item.youtubeShort.title.length > 100) errors.push(`YT Short title > 100 chars: ${item.slug}`);
    if (item.instagramReel.caption.length > 2200) errors.push(`IG Reel caption > 2200 chars: ${item.slug}`);
    if (!['Yes', 'No'].includes(item.aiSynthetic)) errors.push(`Invalid aiSynthetic flag: ${item.slug}`);
    if (item.whatsapp.message.split('\n').length > 5) errors.push(`WhatsApp message > 5 lines: ${item.slug}`);
  }
  return errors;
}

function toCsvCell(v) {
  const s = String(v ?? '').replace(/"/g, '""');
  return `"${s}"`;
}

function generateCsv(pack) {
  const headers = ['Num', 'ScheduleDate', 'Slug', 'Album', 'TitleDevanagari', 'Deity', 'Festival', 'AI', 'YT_Long_IST', 'YT_Long_Title', 'YT_Short_IST', 'IG_Reel_IST', 'FB_Reel_IST', 'WA_IST', 'URL'];
  const rows = [headers.map(toCsvCell).join(',')];
  for (const x of pack.items) {
    rows.push([
      x.num,
      x.schedule.date,
      x.slug,
      x.albumSlug,
      x.titleDevanagari,
      x.deity,
      x.festival,
      x.aiSynthetic,
      x.schedule.ytLongTime,
      x.youtubeLong.title,
      x.schedule.ytShortTime,
      x.schedule.igReelTime,
      x.schedule.fbReelTime,
      x.schedule.waTime,
      x.canonicalUrl,
    ].map(toCsvCell).join(','));
  }
  return rows.join('\n') + '\n';
}

function generateHtml(pack) {
  const safeJson = JSON.stringify(pack).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="hi">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Vrindopnishad · Vaani Omnichannel Command Center</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link href="https://fonts.googleapis.com/css2?family=Laila:wght@400;600;700&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
<style>
  :root {
    --bg: #FAF6EE;
    --surface: #FFFDF9;
    --surface-soft: #F5EFE2;
    --ink: #1C140D;
    --muted: #6B5B4A;
    --border: rgba(28, 20, 13, 0.12);
    --gold: #FEF08A;
    --gold-ink: #3B2800;
    --accent: #B45309;
    --ok: #0F766E;
    --ease: cubic-bezier(0.22, 1, 0.36, 1);
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    background: var(--bg);
    color: var(--ink);
    font-family: 'Inter', system-ui, -apple-system, sans-serif;
    line-height: 1.5;
  }
  .wrap { max-width: 1240px; margin: 0 auto; padding: 24px 20px 64px; }
  header {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 28px;
    padding: 20px 24px;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
  }
  h1 { margin: 0; font-family: 'Laila', serif; font-size: 26px; font-weight: 700; letter-spacing: 0; }
  .sub { margin: 4px 0 0; font-size: 13px; color: var(--muted); }
  .stats { display: flex; flex-wrap: wrap; gap: 10px; }
  .stat {
    background: var(--surface-soft);
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 8px 14px;
    font-size: 12px;
    font-weight: 600;
  }
  .fest-bar {
    margin-top: 16px;
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
    gap: 12px;
  }
  .fest-card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 22px;
    padding: 14px 16px;
  }
  .fest-card h3 { margin: 0; font-family: 'Laila', serif; font-size: 15px; }
  .fest-meta { font-size: 12px; color: var(--muted); margin-top: 4px; }
  .controls {
    margin-top: 18px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 24px;
    padding: 12px;
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    align-items: center;
    justify-content: space-between;
  }
  .tablist {
    position: relative;
    display: inline-flex;
    flex-wrap: wrap;
    background: var(--surface-soft);
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 4px;
    gap: 2px;
  }
  .tab-pill {
    position: absolute;
    top: 4px;
    left: 0;
    height: calc(100% - 8px);
    background: var(--ink);
    border-radius: 999px;
    transition: transform 300ms var(--ease), width 300ms var(--ease);
    z-index: 1;
    pointer-events: none;
  }
  .tab-btn {
    position: relative;
    z-index: 2;
    border: 0;
    background: transparent;
    color: var(--ink);
    font-weight: 600;
    font-size: 13px;
    padding: 8px 14px;
    border-radius: 999px;
    cursor: pointer;
    transition: color 220ms var(--ease);
  }
  .tab-btn[aria-selected="true"] { color: #FFFDF9; }
  .filters { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  input[type="search"], select {
    background: var(--surface-soft);
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 9px 14px;
    font-size: 13px;
    color: var(--ink);
    outline: none;
  }
  select { padding-right: 28px; }
  .grid { margin-top: 18px; display: grid; gap: 14px; }
  .card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 26px;
    padding: 16px;
  }
  .card-inner {
    background: var(--surface-soft);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 12px 14px;
    margin-top: 10px;
  }
  .card-top { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; gap: 10px; }
  .title-hi { margin: 0; font-family: 'Laila', serif; font-size: 19px; font-weight: 700; letter-spacing: 0; }
  .meta { font-size: 12px; color: var(--muted); margin-top: 2px; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
  .chip {
    background: var(--surface-soft);
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 4px 10px;
    font-size: 11px;
    font-weight: 600;
    color: var(--muted);
  }
  .chip.ai-yes { background: #FEF3C7; color: #78350F; }
  .chip.fest { background: var(--gold); color: var(--gold-ink); }
  .actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  .btn {
    border: 1px solid var(--border);
    background: var(--surface-soft);
    color: var(--ink);
    border-radius: 999px;
    padding: 7px 14px;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    transition: background 180ms var(--ease);
  }
  .btn:active { transform: scale(0.95); }
  .btn-primary { background: var(--ink); color: #FFFDF9; border-color: var(--ink); }
  .btn-done { background: var(--ok); color: #FFFDF9; border-color: var(--ok); }
  pre {
    margin: 0;
    white-space: pre-wrap;
    word-break: break-word;
    font-family: 'Laila', 'Inter', serif;
    font-size: 14px;
    line-height: 1.65;
  }
  .label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); font-weight: 700; margin-bottom: 4px; }
  .toast {
    position: fixed;
    bottom: 24px;
    right: 24px;
    background: var(--ink);
    color: #FFFDF9;
    padding: 10px 18px;
    border-radius: 999px;
    font-size: 13px;
    font-weight: 600;
    opacity: 0;
    transform: translate3d(0, 8px, 0);
    transition: opacity 180ms var(--ease), transform 180ms var(--ease);
    pointer-events: none;
  }
  .toast.show { opacity: 1; transform: translate3d(0, 0, 0); }
  @media (prefers-reduced-motion: reduce) {
    .tab-pill, .btn, .toast { transition: none !important; }
  }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div>
      <h1>वृन्दोपनिषद् · Vaani Omnichannel Command Center</h1>
      <p class="sub">1-Create → 7-Publish · YouTube Long · Shorts · Community · Instagram · Facebook · WhatsApp</p>
    </div>
    <div class="stats" id="stats"></div>
  </header>

  <section class="fest-bar" id="festBar"></section>

  <div class="controls">
    <div class="tablist" role="tablist" id="platformTabs">
      <div class="tab-pill" id="tabPill"></div>
      <button class="tab-btn" role="tab" aria-selected="true" data-platform="youtubeLong">YouTube Long</button>
      <button class="tab-btn" role="tab" aria-selected="false" data-platform="youtubeShort">YT Shorts</button>
      <button class="tab-btn" role="tab" aria-selected="false" data-platform="instagramReel">IG Reels</button>
      <button class="tab-btn" role="tab" aria-selected="false" data-platform="instagramCarousel">IG Carousel</button>
      <button class="tab-btn" role="tab" aria-selected="false" data-platform="facebook">Facebook</button>
      <button class="tab-btn" role="tab" aria-selected="false" data-platform="whatsapp">WhatsApp</button>
    </div>
    <div class="filters">
      <input type="search" id="searchInput" placeholder="Search title, saint, raga..." />
      <select id="festFilter">
        <option value="all">All Seasons</option>
        <option value="braj-holi">Braj Holi</option>
        <option value="maha-shivratri">Maha Shivratri</option>
        <option value="ram-navami">Ram Navami</option>
        <option value="basant-panchami">Basant Panchami</option>
        <option value="makar-sankranti">Makar Sankranti</option>
        <option value="evergreen">Evergreen</option>
      </select>
    </div>
  </div>

  <main class="grid" id="cards"></main>
</div>
<div class="toast" id="toast">Copied!</div>

<script>
const PACK = ${safeJson};
const STORE_KEY = 'vaani_omnichannel_done_v1';
let activePlatform = 'youtubeLong';
let doneMap = {};
try { doneMap = JSON.parse(localStorage.getItem(STORE_KEY) || '{}'); } catch {}

function saveDone() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(doneMap)); } catch {}
}

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(window.__tt);
  window.__tt = setTimeout(() => el.classList.remove('show'), 1400);
}

function copyText(txt, label) {
  navigator.clipboard.writeText(txt).then(() => showToast('Copied ' + label));
}

function movePill() {
  const active = document.querySelector('#platformTabs .tab-btn[aria-selected="true"]');
  const pill = document.getElementById('tabPill');
  if (!active || !pill) return;
  pill.style.width = active.offsetWidth + 'px';
  pill.style.transform = 'translate3d(' + active.offsetLeft + 'px, 0, 0)';
}

function esc(s) {
  return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function renderTop() {
  const totalChecks = PACK.items.length * 6;
  const doneChecks = Object.values(doneMap).filter(Boolean).length;
  document.getElementById('stats').innerHTML = [
    '<span class="stat">Tracks: ' + PACK.items.length + '</span>',
    '<span class="stat">Albums: ' + PACK.albumCount + '</span>',
    '<span class="stat">Flow Ledger: ' + PACK.ledgerTracks + ' generated</span>',
    '<span class="stat">Published Checks: ' + doneChecks + ' / ' + totalChecks + '</span>',
  ].join('');

  document.getElementById('festBar').innerHTML = PACK.festivals.map(f =>
    '<div class="fest-card"><h3>' + esc(f.hindi) + '</h3><div class="fest-meta">' + esc(f.name) + ' · Publish by <strong>' + esc(f.publishBy) + '</strong></div></div>'
  ).join('');
}

function getPlatformContent(item) {
  if (activePlatform === 'youtubeLong') {
    return {
      time: item.schedule.ytLongTime,
      primaryLabel: 'Copy Title (' + item.youtubeLong.title.length + '/100)',
      primaryText: item.youtubeLong.title,
      secondaryLabel: 'Copy Description',
      secondaryText: item.youtubeLong.description,
      extraLabel: 'Copy Tags (' + item.youtubeLong.tags.length + '/500)',
      extraText: item.youtubeLong.tags,
      previewTitle: item.youtubeLong.title,
      previewBody: item.youtubeLong.description,
    };
  }
  if (activePlatform === 'youtubeShort') {
    return {
      time: item.schedule.ytShortTime,
      primaryLabel: 'Copy Short Title',
      primaryText: item.youtubeShort.title,
      secondaryLabel: 'Copy Caption',
      secondaryText: item.youtubeShort.caption,
      previewTitle: item.youtubeShort.title,
      previewBody: item.youtubeShort.caption + '\\n\\nRelated Video -> ' + item.youtubeShort.relatedLink,
    };
  }
  if (activePlatform === 'instagramReel') {
    return {
      time: item.schedule.igReelTime,
      primaryLabel: 'Copy IG Reel Caption',
      primaryText: item.instagramReel.caption,
      previewTitle: 'IG Reel · ' + item.instagramReel.caption.length + '/2200 chars',
      previewBody: item.instagramReel.caption,
    };
  }
  if (activePlatform === 'instagramCarousel') {
    const slideTxt = item.instagramCarousel.slides.map(s => 'Slide ' + s.slide + ' (' + s.role + '): ' + s.text).join('\\n');
    return {
      time: item.schedule.igCarouselTime,
      primaryLabel: 'Copy Slides Spec',
      primaryText: slideTxt,
      secondaryLabel: 'Copy Caption',
      secondaryText: item.instagramCarousel.caption,
      previewTitle: '5-Slide 4:5 Carousel',
      previewBody: slideTxt + '\\n\\n' + item.instagramCarousel.caption,
    };
  }
  if (activePlatform === 'facebook') {
    return {
      time: item.schedule.fbReelTime,
      primaryLabel: 'Copy FB Post',
      primaryText: item.facebook.postText,
      secondaryLabel: 'Copy 1st Comment Link',
      secondaryText: item.facebook.firstComment,
      previewTitle: 'Facebook Native Post (Link in 1st Comment)',
      previewBody: item.facebook.postText + '\\n\\n--- First Comment ---\\n' + item.facebook.firstComment,
    };
  }
  return {
    time: item.schedule.waTime,
    primaryLabel: 'Copy WhatsApp Drop',
    primaryText: item.whatsapp.message,
    previewTitle: 'WhatsApp Channel Daily Brahma Muhurta Drop',
    previewBody: item.whatsapp.message,
  };
}

function renderCards() {
  const q = document.getElementById('searchInput').value.trim().toLowerCase();
  const ff = document.getElementById('festFilter').value;
  const filtered = PACK.items.filter(it => {
    if (ff !== 'all' && it.festival !== ff) return false;
    if (!q) return true;
    return (it.titleDevanagari + ' ' + it.titleEnglish + ' ' + it.artist + ' ' + it.raga + ' ' + it.albumTitle).toLowerCase().includes(q);
  });
  const el = document.getElementById('cards');
  el.innerHTML = filtered.slice(0, 60).map(it => {
    const c = getPlatformContent(it);
    const key = it.id + ':' + activePlatform;
    const isDone = !!doneMap[key];
    return '<article class="card">' +
      '<div class="card-top">' +
        '<div>' +
          '<h2 class="title-hi">#' + it.num + ' · ' + esc(it.titleDevanagari) + '</h2>' +
          '<div class="meta">' + esc(it.artist) + ' · राग ' + esc(it.raga) + (it.bpm ? ' · ' + it.bpm + ' BPM' : '') + ' · ' + esc(it.schedule.date) + ' · ' + esc(c.time) + '</div>' +
          '<div class="chips">' +
            '<span class="chip">' + esc(it.albumSlug) + '</span>' +
            '<span class="chip ai-yes">AI=' + esc(it.aiSynthetic) + '</span>' +
            (it.festival !== 'evergreen' ? '<span class="chip fest">' + esc(it.festival) + '</span>' : '') +
          '</div>' +
        '</div>' +
        '<div class="actions">' +
          '<button class="btn btn-primary" data-copy="' + encodeURIComponent(c.primaryText) + '" data-label="' + esc(c.primaryLabel) + '">' + esc(c.primaryLabel) + '</button>' +
          (c.secondaryText ? '<button class="btn" data-copy="' + encodeURIComponent(c.secondaryText) + '" data-label="' + esc(c.secondaryLabel) + '">' + esc(c.secondaryLabel) + '</button>' : '') +
          (c.extraText ? '<button class="btn" data-copy="' + encodeURIComponent(c.extraText) + '" data-label="' + esc(c.extraLabel) + '">' + esc(c.extraLabel) + '</button>' : '') +
          '<button class="btn ' + (isDone ? 'btn-done' : '') + '" data-toggle="' + esc(key) + '">' + (isDone ? 'Published ✓' : 'Mark Done') + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="card-inner"><div class="label">' + esc(c.previewTitle) + '</div><pre>' + esc(c.previewBody) + '</pre></div>' +
    '</article>';
  }).join('') + (filtered.length > 60 ? '<div class="meta" style="text-align:center">Showing first 60 of ' + filtered.length + ' matches — refine search to filter.</div>' : '');

  el.querySelectorAll('[data-copy]').forEach(btn => {
    btn.addEventListener('click', () => copyText(decodeURIComponent(btn.dataset.copy), btn.dataset.label));
  });
  el.querySelectorAll('[data-toggle]').forEach(btn => {
    btn.addEventListener('click', () => {
      const k = btn.dataset.toggle;
      doneMap[k] = !doneMap[k];
      saveDone();
      renderTop();
      renderCards();
    });
  });
}

document.querySelectorAll('#platformTabs .tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#platformTabs .tab-btn').forEach(b => b.setAttribute('aria-selected', 'false'));
    btn.setAttribute('aria-selected', 'true');
    activePlatform = btn.dataset.platform;
    movePill();
    renderCards();
  });
});
document.getElementById('searchInput').addEventListener('input', renderCards);
document.getElementById('festFilter').addEventListener('change', renderCards);
window.addEventListener('resize', movePill);

renderTop();
renderCards();
requestAnimationFrame(movePill);
</script>
</body>
</html>
`;
}

async function main() {
  const args = process.argv.slice(2);
  const festIdx = args.indexOf('--festival');
  const onlyFest = festIdx >= 0 ? args[festIdx + 1] : null;

  const { PUBLISHED_ALBUMS, PUBLISHED_ALBUM_TRACKS } = await import(path.join(ROOT, 'src/data/publishedMusicAlbums.ts'));
  const albumBySlug = new Map(PUBLISHED_ALBUMS.map((a) => [a.slug, a]));

  let ledgerTracks = 0;
  let creditsLeft = null;
  const ledgerPath = path.join(ROOT, 'scripts/making-music/flow-music-ledger.json');
  if (fs.existsSync(ledgerPath)) {
    const led = JSON.parse(fs.readFileSync(ledgerPath, 'utf8'));
    ledgerTracks = led.totalGeneratedTracks || (led.tracks || []).length;
    creditsLeft = led.creditsLastObserved ?? null;
  }

  let items = PUBLISHED_ALBUM_TRACKS.map((t, idx) => buildTrackPack(t, albumBySlug.get(t.albumSlug), idx));
  if (onlyFest) items = items.filter((it) => it.festival === onlyFest);

  const pack = {
    generatedAt: new Date().toISOString(),
    brand: 'Vaani · वृन्दोपनिषद्',
    channelId: 'UCSIwFMnCtIpZQC7u-gwOj5A',
    albumCount: PUBLISHED_ALBUMS.length,
    trackCount: items.length,
    ledgerTracks,
    creditsLeft,
    festivals: FESTIVALS,
    istWindows: IST_WINDOWS,
    items,
  };

  const errors = validatePack(pack);
  if (errors.length) {
    console.error('OMNICHANNEL PACK LINT FAILED:');
    errors.slice(0, 20).forEach((e) => console.error('  -', e));
    process.exit(1);
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const jsonPath = path.join(OUT_DIR, 'omnichannel-pack.json');
  const csvPath = path.join(OUT_DIR, 'omnichannel-calendar.csv');
  const htmlPath = path.join(OUT_DIR, 'omnichannel-command-center.html');

  fs.writeFileSync(jsonPath, JSON.stringify(pack, null, 2));
  fs.writeFileSync(csvPath, generateCsv(pack));
  fs.writeFileSync(htmlPath, generateHtml(pack));

  const festCounts = {};
  for (const it of items) festCounts[it.festival] = (festCounts[it.festival] || 0) + 1;
  console.log('OMNICHANNEL_PACK_OK:', JSON.stringify({
    albums: pack.albumCount,
    tracks: pack.trackCount,
    lintErrors: 0,
    festCounts,
    jsonPath,
    csvPath,
    htmlPath,
  }, null, 2));
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
