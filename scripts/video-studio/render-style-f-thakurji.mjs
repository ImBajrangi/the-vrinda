#!/usr/bin/env node
/**
 * Locked Style-F Full-Bleed Dual-Tone Hero Poster Engine — 37 Unique Real Thakur Ji Darshan Posters!
 * Pure full-bleed edge-to-edge photography, giant stacked white + sunlit-gold Rozha One display type,
 * ZERO boxes/cards/vinyls, ZERO sharp shadows, and varied Thakur Ji framing/composition per track.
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
const OUT_DIR = path.join(ROOT, 'scratch/production-videos/posters/style-f-thakurji');
fs.mkdirSync(OUT_DIR, { recursive: true });

// Color-tint grades tailored to raga & festival (subtle organic feathered glow, never muddy!)
const TINTS = {
  holi:     { base: '#1E0A0E', glow: 'rgba(234,88,12,0.22)', accent: '#FEF08A', gold2: '#FDE047' },
  golden:   { base: '#140E08', glow: 'rgba(245,158,11,0.18)', accent: '#FEF08A', gold2: '#FBBF24' },
  peacock:  { base: '#0A131A', glow: 'rgba(14,116,144,0.20)', accent: '#FEF08A', gold2: '#FDE047' },
  rose:     { base: '#1A0B12', glow: 'rgba(190,24,93,0.18)',  accent: '#FEF08A', gold2: '#FDE68A' },
  emerald:  { base: '#0B160F', glow: 'rgba(21,128,61,0.18)',  accent: '#FEF08A', gold2: '#FDE047' },
  royal:    { base: '#120B1C', glow: 'rgba(109,40,217,0.18)', accent: '#FEF08A', gold2: '#FDE047' },
};

// Varied layouts INSIDE locked Style F so Thakur Ji appears differently across every poster!
const LAYOUTS = ['bottom-left', 'portrait-right', 'bottom-center', 'portrait-left', 'bottom-right'];

const TRACKS = [
  // === ALBUM 19: Braj Holi Sur Ras (7 live, #115–#121) ===
  { num: 115, slug: 'mere-nainan-men-daryo-hai-gulal', l1: 'मेरे नैनन में', l2: 'डार्यो गुलाल', sub: 'श्री चन्द्रसखी जी · ब्रज होली रसिया', tag: 'ब्रज होली सुर रस · २०२७', pill: '१२६ BPM · राग काफी-खमाज', plate: 'barsana-yugal-jhanki.webp', pos: '50% 24%', tint: 'holi', layout: 'portrait-right' },
  { num: 116, slug: 'teri-hori-khelan-men-tona', l1: 'तेरी होरी खेलन', l2: 'में टोना', sub: 'श्री चन्द्रसखी जी · श्याम सलोना', tag: 'ब्रज होली सुर रस · २०२७', pill: '१२६ BPM · राग खमाज', plate: 'barsana-kishori-ju.webp', pos: '50% 22%', tint: 'rose', layout: 'portrait-left' },
  { num: 117, slug: 'chirjiyau-hori-ke-rasiya', l1: 'चिरजियौ होरी', l2: 'के रसिया', sub: 'भारतेन्दु हरिश्चन्द्र · बरसाना रसिया', tag: 'ब्रज होली सुर रस · २०२७', pill: '१२२ BPM · राग हमीर', plate: 'barsana-ladili-lal.webp', pos: '50% 24%', tint: 'holi', layout: 'bottom-left' },
  { num: 118, slug: 'bani-aayo-re-rasiya-hori-ko', l1: 'बनि आयौ रे', l2: 'रसिया होरी कौ', sub: 'पुरुषोत्तम जी · पारंपरिक रसिया', tag: 'ब्रज होली सुर रस · २०२७', pill: '१२६ BPM · राग देश', plate: 'barsana-mahal-mandap.webp', pos: '50% 26%', tint: 'golden', layout: 'bottom-center' },
  { num: 119, slug: 'rasiya-aayo-dvar-khol-gori', l1: 'रसिया आयो', l2: 'द्वार खोल गोरी', sub: 'हीरा सखी जी · द्वार-लीला', tag: 'ब्रज होली सुर रस · २०२७', pill: '१२४ BPM · राग खमाज', plate: 'barsana-mandap-sewa.webp', pos: '50% 26%', tint: 'rose', layout: 'bottom-right' },
  { num: 120, slug: 'phagun-mein-rasiya-gharvari', l1: 'फागुन में', l2: 'रसिया घरवारी', sub: 'पारंपरिक ब्रज रसिया · फाल्गुन', tag: 'ब्रज होली सुर रस · २०२७', pill: '१२८ BPM · राग बिलावल', plate: 'barsana-nikunj-lata.webp', pos: '50% 25%', tint: 'holi', layout: 'portrait-right' },
  { num: 121, slug: 'rasiya-hori-men-mere-lag-jayegi', l1: 'रसिया होरी में', l2: 'लग जायेगी', sub: 'पारंपरिक ब्रज रसिया · दृग-बाण', tag: 'ब्रज होली सुर रस · २०२७', pill: '१२८ BPM · राग खमाज', plate: 'barsana-radhavallabh-jhanki.webp', pos: '50% 24%', tint: 'golden', layout: 'portrait-left' },

  // === ALBUM 20: Original Rasik Sudha (10 live, #122–#131) ===
  { num: 122, slug: 'saanchi-preeti-bhayi-ik-thaur', l1: 'साँची प्रीति भई', l2: 'इक ठौर', sub: 'श्री परमानन्ददास जी · परमानन्द सागर', tag: 'मूल रसिक सुधा', pill: '१२० BPM · राग यमन कल्याण', plate: 'barsana-yugal-lal.webp', pos: '50% 22%', tint: 'golden', layout: 'bottom-center' },
  { num: 123, slug: 'aaj-bane-sakhi-nandkumar', l1: 'आज बने सखि', l2: 'नंदकुमार', sub: 'श्री परमानन्ददास जी · अष्टछाप', tag: 'मूल रसिक सुधा', pill: '१२० BPM · राग कान्हरौ-बिलावल', plate: 'radharaman-mayur-mukut.webp', pos: '50% 24%', tint: 'peacock', layout: 'bottom-left' },
  { num: 124, slug: 'adhar-lagay-ras-pyay-bansuri-bajay', l1: 'अधर लगाय रस', l2: 'बाँसुरी बजाय', sub: 'श्री रसखान जी · रसखान रत्नावली', tag: 'मूल रसिक सुधा', pill: '१२४ BPM · राग देश', plate: 'radharaman-swarna-murali.webp', pos: '50% 28%', tint: 'golden', layout: 'portrait-right' },
  { num: 125, slug: 'suniyai-sabaki-kahiye-na-kachhu', l1: 'सुनियै सबकी', l2: 'कहिये न कछु', sub: 'श्री रसखान जी · प्रेम निष्ठा', tag: 'मूल रसिक सुधा', pill: '११८ BPM · राग भूपाली', plate: 'radharaman-pitambar.webp', pos: '50% 26%', tint: 'golden', layout: 'portrait-left' },
  { num: 126, slug: 'manmohan-jaaki-drishti-parat', l1: 'मनमोहन जाकी', l2: 'दृष्टि परत', sub: 'श्री नारायण स्वामी जी · ब्रज विहार', tag: 'मूल रसिक सुधा', pill: '११६ BPM · राग केदार', plate: 'radharaman-neel-kamal.webp', pos: '50% 62%', tint: 'peacock', layout: 'bottom-right' },
  { num: 127, slug: 'jahi-lagan-lagi-ghanshyam-ki', l1: 'जाहि लगन लगे', l2: 'घनश्याम की', sub: 'श्री नारायण स्वामी जी · अनन्य अनुराग', tag: 'मूल रसिक सुधा', pill: '११६ BPM · राग सोरठ', plate: 'radharaman-neelamber-throne.webp', pos: '50% 74%', tint: 'royal', layout: 'bottom-center' },
  { num: 128, slug: 'kaho-piya-kin-tohin-rasik-banayo', l1: 'कहो पिय किन', l2: 'रसिक बनायो', sub: 'श्री कृपालु जी महाराज · प्रेम रस मदिरा', tag: 'मूल रसिक सुधा', pill: '१२२ BPM · राग खमाज', plate: 'radharaman-kesar-shringar.webp', pos: '50% 25%', tint: 'golden', layout: 'bottom-left' },
  { num: 129, slug: 'rasikan-ki-gati-rasikan-jaane', l1: 'रसिकन की गति', l2: 'रसिकन जाने', sub: 'श्री कृपालु जी महाराज · रसिया माधुरी', tag: 'मूल रसिक सुधा', pill: '१२२ BPM · राग यमन कल्याण', plate: 'radharaman-yugal-mandap.webp', pos: '50% 72%', tint: 'royal', layout: 'portrait-right' },
  { num: 130, slug: 'pyari-tere-vadan-kamal-ras-atakyau', l1: 'प्यारी तेरे वदन', l2: 'कमल रस अटक्यौ', sub: 'श्री हरिराम व्यास जी · व्यास वाणी', tag: 'मूल रसिक सुधा', pill: '११८ BPM · राग बिहाग', plate: 'radharaman-mukharavind.webp', pos: '50% 28%', tint: 'rose', layout: 'portrait-left' },
  { num: 131, slug: 'subhag-suhaag-ko-chinaun', l1: 'सुभग सुहाग को', l2: 'चिनौं प्यारी', sub: 'श्री हरिराम व्यास जी · चरण वन्दना', tag: 'मूल रसिक सुधा', pill: '१२० BPM · राग यमन कल्याण', plate: 'radharaman-nupur-charan.webp', pos: '50% 42%', tint: 'golden', layout: 'bottom-left' },

  // === UPCOMING ALBUMS 21–22 (20 mastered tracks, #132–#151 — ALL unique real Thakur Ji darshan!) ===
  { num: 132, slug: 'tum-meri-rakho-laaj-hari', l1: 'तुम मेरी राखो', l2: 'लाज हरी', sub: 'महाकवि सूरदास जी · सूर सागर', tag: 'सूर भक्ति सुधा', pill: '११४ BPM · राग भैरवी', plate: 'radharaman-aarti-jyoti.webp', pos: '50% 24%', tint: 'golden', layout: 'bottom-center' },
  { num: 133, slug: 'preeti-ki-reeti-ko-paindo', l1: 'प्रीति की रीति', l2: 'को पैंडो', sub: 'महाकवि सूरदास जी · प्रेम-माधुरी', tag: 'सूर भक्ति सुधा', pill: '११८ BPM · राग यमन कल्याण', plate: 'radharaman-gulabi-pag.webp', pos: '50% 24%', tint: 'rose', layout: 'portrait-right' },
  { num: 134, slug: 'haun-in-moran-ki-balihari', l1: 'हौं इन मोरन', l2: 'की बलिहारी', sub: 'महाकवि सूरदास जी · ब्रज विहार', tag: 'सूर भक्ति सुधा', pill: '१२० BPM · राग पहाड़ी', plate: 'radhavallabh-peacock.webp', pos: '50% 26%', tint: 'peacock', layout: 'portrait-left' },
  { num: 135, slug: 'khanjan-nain-surang-rasmaate', l1: 'खंजन नैन', l2: 'सुरंग रसमाते', sub: 'महाकवि सूरदास जी · रूप-माधुरी', tag: 'सूर भक्ति सुधा', pill: '११८ BPM · राग बिहाग', plate: 'radharaman-tribhangi.webp', pos: '50% 24%', tint: 'peacock', layout: 'bottom-right' },
  { num: 136, slug: 'lochan-bhaye-syam-ke-chere', l1: 'लोचन भये स्याम', l2: 'के चेरे', sub: 'महाकवि सूरदास जी · नेत्र-माधुरी', tag: 'सूर भक्ति सुधा', pill: '१२२ BPM · राग देश', plate: 'radharaman-ratna-mukut.webp', pos: '50% 22%', tint: 'royal', layout: 'bottom-left' },
  { num: 137, slug: 'shyam-tan-shyam-man', l1: 'स्याम तन स्याम', l2: 'हमारो धन', sub: 'महाकवि सूरदास जी · भ्रमरगीत सार', tag: 'सूर भक्ति सुधा', pill: '११८ BPM · राग यमन-बिहाग', plate: 'radharaman-neel-shringar.webp', pos: '50% 24%', tint: 'peacock', layout: 'portrait-right' },
  { num: 138, slug: 'nath-mohin-ab-ki-ber-ubaro', l1: 'नाथ मोहिं अब की', l2: 'बेर उबारो', sub: 'महाकवि सूरदास जी · विनय-पद', tag: 'सूर भक्ति सुधा', pill: '११६ BPM · राग भैरवी', plate: 'radharaman-jamuni-shringar.webp', pos: '50% 24%', tint: 'royal', layout: 'bottom-center' },
  { num: 139, slug: 'man-re-shyam-son-kar-het', l1: 'मन रे श्याम सों', l2: 'कर हेत', sub: 'महाकवि सूरदास जी · नाम-महिमा', tag: 'सूर भक्ति सुधा', pill: '१२० BPM · राग भूपाली-देश', plate: 'radharaman-shriji.webp', pos: '50% 24%', tint: 'golden', layout: 'portrait-left' },
  { num: 140, slug: 'hari-tero-bhajan-kiyo-na-jaay', l1: 'हरि तेरौ भजन', l2: 'कियौ न जाइ', sub: 'महाकवि सूरदास जी · विनय-सार', tag: 'सूर भक्ति सुधा', pill: '११८ BPM · राग भैरवी-देश', plate: 'radharaman-panch-aarti.webp', pos: '50% 26%', tint: 'golden', layout: 'bottom-left' },
  { num: 141, slug: 'banha-dulavati-aavti-radha', l1: 'बाँह डुलावति', l2: 'आवति राधा', sub: 'श्री परमानन्ददास जी · परमानन्द सागर', tag: 'अष्टछाप सुधा', pill: '१२२ BPM · राग यमन-खमाज', plate: 'radhavallabh-phool.webp', pos: '50% 24%', tint: 'rose', layout: 'portrait-right' },
  { num: 142, slug: 'ram-miln-ro-ghno-umavo', l1: 'राम मिलण रो', l2: 'घणो उमावो', sub: 'श्री मीराबाई · मीरा पदावली', tag: 'मीरा-रसखान धारा', pill: '११६ BPM · राग भैरवी', plate: 'katha-ram-darbar.webp', pos: '50% 26%', tint: 'golden', layout: 'bottom-center' },
  { num: 143, slug: 'bnsivara-aajyo-mhare-des', l1: 'बंसीवारा आज्यो', l2: 'म्हारे देस', sub: 'श्री मीराबाई · मीरा पदावली', tag: 'मीरा-रसखान धारा', pill: '१२२ BPM · राग माँड-खमाज', plate: 'radharaman-kesariya-venu.webp', pos: '50% 26%', tint: 'golden', layout: 'portrait-left' },
  { num: 144, slug: 'ya-braj-mein-kachhu-dekhyau-tona', l1: 'या ब्रज में कछु', l2: 'देख्यौ री टोना', sub: 'श्री मीराबाई · ब्रज अनुराग', tag: 'मीरा-रसखान धारा', pill: '१२४ BPM · राग खमाज', plate: 'radharaman-venu.webp', pos: '50% 26%', tint: 'peacock', layout: 'bottom-right' },
  { num: 145, slug: 'main-giridhar-sang-rati-gweyan', l1: 'मैं गिरिधर सँग', l2: 'राती ग्वैंयां', sub: 'श्री मीराबाई · गिरिधर प्रेम', tag: 'मीरा-रसखान धारा', pill: '१२४ BPM · राग भूपाली-माँड', plate: 'radharaman-rajat-singhasan.webp', pos: '50% 72%', tint: 'royal', layout: 'bottom-left' },
  { num: 146, slug: 'kahan-jaye-go-rasiya-bhag', l1: 'कहाँ जाए गो', l2: 'रसिया भाग', sub: 'पारंपरिक ब्रज रसिया · बरसाना होली', tag: 'मीरा-रसखान धारा', pill: '१२८ BPM · राग खमाज-काफी', plate: 'radharaman-prachin-mandap.webp', pos: '50% 28%', tint: 'holi', layout: 'portrait-right' },
  { num: 147, slug: 'phagun-laagyau-sakhi-jab-ten', l1: 'फागुन लाग्यौ', l2: 'सखी जब तें', sub: 'श्री रसखान जी · रसखान रत्नावली', tag: 'मीरा-रसखान धारा', pill: '१२८ BPM · राग काफी-देश', plate: 'radharaman-vaishnav-mala.webp', pos: '50% 26%', tint: 'holi', layout: 'bottom-center' },
  { num: 148, slug: 'maakhan-chaakhan-haaro-raakhanhaaro', l1: 'माखन चाखन हारो', l2: 'है राखनहारो', sub: 'श्री रसखान जी · शरणागति सवैया', tag: 'मीरा-रसखान धारा', pill: '१२० BPM · राग भूपाली-यमन', plate: 'radharaman-simhasan.webp', pos: '50% 24%', tint: 'golden', layout: 'bottom-left' },
  { num: 149, slug: 'tanak-dadhi-ai-piva-jaiyo', l1: 'तनक दही ऐ', l2: 'पिवा जइयो', sub: 'श्री चन्द्रसखी जी · बरसाने वारी', tag: 'मीरा-रसखान धारा', pill: '१२६ BPM · राग खमाज-पहाड़ी', plate: 'radharaman-sheet-shringar.webp', pos: '50% 24%', tint: 'emerald', layout: 'portrait-left' },
  { num: 150, slug: 'sakhi-teri-naam-batay-de-panihari', l1: 'सखी तेरी नाम', l2: 'बताय दे पनिहारी', sub: 'श्री चन्द्रसखी जी · नन्द घर बहू', tag: 'मीरा-रसखान धारा', pill: '१२६ BPM · राग खमाज-पहाड़ी', plate: 'radharaman-yugal.webp', pos: '50% 24%', tint: 'rose', layout: 'bottom-right' },
  { num: 151, slug: 'pyare-vrindavan-ke-rukh', l1: 'प्यारे वृन्दावन', l2: 'के रूख', sub: 'श्री हरिराम व्यास जी · व्यास वाणी', tag: 'मीरा-रसखान धारा', pill: '११८ BPM · राग यमन कल्याण', plate: 'radharaman-neel.webp', pos: '50% 26%', tint: 'emerald', layout: 'portrait-right' },
];

// Guarantee 100% unique real Thakur Ji darshan plates!
const seen = new Set();
for (const t of TRACKS) {
  if (seen.has(t.plate)) throw new Error(`Duplicate plate: ${t.plate}`);
  seen.add(t.plate);
  const abs = path.join(ROOT, 'public/assets/darshan', t.plate);
  if (!fs.existsSync(abs)) throw new Error(`Missing darshan plate: ${abs}`);
}

const MIME = { '.webp': 'image/webp' };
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

function buildHtml(t, port) {
  const img = `http://127.0.0.1:${port}/public/assets/darshan/${t.plate}`;
  const c = TINTS[t.tint];
  const isLeftP = t.layout === 'portrait-left';
  const isRightP = t.layout === 'portrait-right';
  const isCenter = t.layout === 'bottom-center';
  const isRightB = t.layout === 'bottom-right';
  const fontSize1 = Math.max(t.l1.length, t.l2.length) > 15 ? 86 : Math.max(t.l1.length, t.l2.length) > 12 ? 96 : 108;
  const fontSize2 = fontSize1 + 6;

  // Dynamic photo placement & soft feathered scrim so Thakur Ji is framed differently EVERY time!
  let bgStyle = `position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:${t.pos};filter:contrast(1.07) saturate(1.12) brightness(0.92);`;
  let scrim = `linear-gradient(180deg, rgba(14,9,6,0.44) 0%, rgba(14,9,6,0.08) 32%, rgba(14,9,6,0.68) 68%, rgba(10,7,4,0.96) 100%)`;
  let heroStyle = `position:absolute;left:58px;right:58px;bottom:48px;text-align:left;`;
  let rowStyle = `display:flex;align-items:center;justify-content:space-between;margin-top:16px;border-top:1px solid rgba(254,240,138,0.34);padding-top:14px;`;

  if (isCenter) {
    scrim = `radial-gradient(ellipse 72% 76% at 50% 34%, rgba(14,9,6,0.0) 0%, rgba(14,9,6,0.28) 56%, rgba(10,6,3,0.84) 100%), linear-gradient(180deg, rgba(12,8,5,0.42) 0%, rgba(12,8,5,0.0) 28%, rgba(10,6,3,0.72) 66%, rgba(10,6,3,0.96) 100%)`;
    heroStyle = `position:absolute;left:64px;right:64px;bottom:48px;text-align:center;`;
    rowStyle = `display:flex;align-items:center;justify-content:center;gap:22px;margin-top:16px;border-top:1px solid rgba(254,240,138,0.34);padding-top:14px;`;
  } else if (isRightB) {
    scrim = `linear-gradient(180deg, rgba(14,9,6,0.42) 0%, rgba(14,9,6,0.08) 32%, rgba(14,9,6,0.70) 68%, rgba(10,7,4,0.96) 100%), linear-gradient(255deg, rgba(10,6,3,0.68) 0%, transparent 56%)`;
    heroStyle = `position:absolute;left:58px;right:58px;bottom:48px;text-align:right;`;
    rowStyle = `display:flex;align-items:center;justify-content:space-between;flex-direction:row-reverse;margin-top:16px;border-top:1px solid rgba(254,240,138,0.34);padding-top:14px;`;
  } else if (isRightP) {
    bgStyle = `position:absolute;right:0;top:0;width:66%;height:100%;object-fit:cover;object-position:${t.pos};filter:contrast(1.08) saturate(1.14) brightness(0.95);`;
    scrim = `linear-gradient(90deg, ${c.base} 0%, ${c.base} 33%, rgba(14,9,6,0.82) 48%, rgba(14,9,6,0.22) 68%, rgba(14,9,6,0.04) 100%), linear-gradient(180deg, rgba(10,6,3,0.38) 0%, transparent 28%, transparent 72%, rgba(10,6,3,0.82) 100%)`;
    heroStyle = `position:absolute;left:58px;bottom:52px;width:680px;text-align:left;`;
    rowStyle = `display:flex;flex-direction:column;align-items:flex-start;gap:12px;margin-top:18px;border-top:1px solid rgba(254,240,138,0.32);padding-top:14px;`;
  } else if (isLeftP) {
    bgStyle = `position:absolute;left:0;top:0;width:66%;height:100%;object-fit:cover;object-position:${t.pos};filter:contrast(1.08) saturate(1.14) brightness(0.95);`;
    scrim = `linear-gradient(270deg, ${c.base} 0%, ${c.base} 33%, rgba(14,9,6,0.82) 48%, rgba(14,9,6,0.22) 68%, rgba(14,9,6,0.04) 100%), linear-gradient(180deg, rgba(10,6,3,0.38) 0%, transparent 28%, transparent 72%, rgba(10,6,3,0.82) 100%)`;
    heroStyle = `position:absolute;right:58px;bottom:52px;width:680px;text-align:right;`;
    rowStyle = `display:flex;flex-direction:column;align-items:flex-end;gap:12px;margin-top:18px;border-top:1px solid rgba(254,240,138,0.32);padding-top:14px;`;
  }

  return `<!DOCTYPE html><html lang="hi"><head><meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Laila:wght@600;700&family=Rozha+One&display=swap" rel="stylesheet">
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{width:1280px;height:720px;overflow:hidden;background:${c.base};font-family:'Laila',serif}
  .c{position:relative;width:1280px;height:720px;overflow:hidden;background:${c.base}}
  .ambient{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;filter:blur(42px) brightness(0.34) saturate(1.4);transform:scale(1.15);opacity:0.78}
  .bg{${bgStyle}}
  .tint{position:absolute;inset:0;background:radial-gradient(ellipse 75% 75% at 50% 42%, ${c.glow} 0%, transparent 68%)}
  .scrim{position:absolute;inset:0;background:${scrim}}
  .top{position:absolute;top:40px;left:58px;right:58px;display:flex;justify-content:space-between;align-items:center;${isLeftP ? 'flex-direction:row-reverse;' : ''}}
  .tpill{background:rgba(14,9,6,0.58);border:1.5px solid rgba(254,240,138,0.52);color:${c.accent};padding:7px 22px;border-radius:999px;font-size:18px;font-weight:700}
  .brand{color:rgba(255,251,235,0.92);font-size:19px;font-weight:600;text-shadow:0 4px 18px rgba(0,0,0,0.82)}
  .hero{${heroStyle}z-index:3}
  .l1{font-family:'Rozha One',serif;font-size:${fontSize1}px;line-height:0.97;color:#FFFFFF;text-shadow:0 12px 44px rgba(0,0,0,0.82),0 2px 10px rgba(0,0,0,0.55)}
  .l2{font-family:'Rozha One',serif;font-size:${fontSize2}px;line-height:1.03;color:${c.gold2};text-shadow:0 12px 44px rgba(0,0,0,0.84),0 2px 10px rgba(0,0,0,0.55)}
  .row{${rowStyle}}
  .sub{color:#FFF7ED;font-size:25px;font-weight:600;text-shadow:0 4px 22px rgba(0,0,0,0.82)}
  .meta{background:${c.accent};color:#1C140D;font-size:18px;font-weight:700;padding:7px 22px;border-radius:999px;white-space:nowrap}
</style></head><body><div class="c">
  ${(isLeftP || isRightP) ? `<img class="ambient" src="${img}"/>` : ''}
  <img class="bg" src="${img}"/>
  <div class="tint"></div>
  <div class="scrim"></div>
  <div class="top"><span class="tpill">${t.tag}</span><span class="brand">वृन्दोपनिषद् वाणी · #${t.num}</span></div>
  <div class="hero">
    <div class="l1">${t.l1}</div>
    <div class="l2">${t.l2}</div>
    <div class="row"><span class="sub">${t.sub}</span><span class="meta">${t.pill}</span></div>
  </div>
</div></body></html>`;
}

async function main() {
  const { server, port } = await startServer();
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const outs = [];
  try {
    for (const t of TRACKS) {
      await page.setContent(buildHtml(t, port), { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      const fp = path.join(OUT_DIR, `${t.num}-${t.slug}.jpg`);
      await page.screenshot({ path: fp, type: 'jpeg', quality: 92 });
      outs.push(fp);
    }
  } finally {
    await browser.close();
    server.close();
  }
  console.log(`STYLE_F_THAKURJI_DONE: ${outs.length}/37 UNIQUE POSTERS -> ${OUT_DIR}`);

  const mkSheet = (files, name, cols, rows) => {
    const inputs = files.flatMap((f) => ['-i', f]);
    const scales = files.map((_, i) => `[${i}:v]scale=320:180[v${i}]`).join(';');
    const rstr = Array.from({ length: rows }, (_, r) =>
      `${Array.from({ length: cols }, (_, c) => `[v${r * cols + c}]`).join('')}hstack=inputs=${cols}[r${r}]`
    ).join(';');
    const stack = `${Array.from({ length: rows }, (_, r) => `[r${r}]`).join('')}vstack=inputs=${rows}[out]`;
    execFileSync('ffmpeg', ['-v', 'error', '-y', ...inputs, '-filter_complex', `${scales};${rstr};${stack}`, '-map', '[out]', '-q:v', '2', path.join(OUT_DIR, name)]);
  };
  mkSheet(outs.slice(0, 16), 'qa-sheet-1-holi-rasik.jpg', 4, 4);
  mkSheet(outs.slice(16, 32), 'qa-sheet-2-sur-meera.jpg', 4, 4);
  console.log('QA_SHEETS_READY');
}

main().catch((err) => { console.error(err); process.exit(1); });
