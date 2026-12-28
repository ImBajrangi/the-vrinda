#!/usr/bin/env node
/**
 * Vrindopnishad Independent YouTube Premiere Launch & Elite SEO Engine (All 55 Tracks)
 *
 * Generates:
 *   1. scratch/production-videos/youtube-seo-pack.json        (full structured JSON, backward-compatible with poster engine)
 *   2. scratch/production-videos/youtube-seo-pack.md          (complete copy-paste launch kit: Channel SEO, 10 Playlists, 55 Premieres)
 *   3. scratch/production-videos/youtube-seo-pack.csv         (schedule & upload tracker spreadsheet)
 *   4. scratch/production-videos/youtube-launch-dashboard.html (1-click Copy-Paste local Premiere Dashboard with checklist)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '../..');
const RECIPES_DIR = path.join(__dirname, 'recipes');
const TIMINGS_DIR = path.join(__dirname, 'timings');
const OUT_DIR = path.join(ROOT, 'scratch/production-videos');

const AUDIO_START_OFFSET = 3.4;

function fmtChapter(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function cleanDevanagariTitle(raw) {
  const s = String(raw || '').split(/[•|·—–]/)[0].trim();
  // Remove trailing unclosed paren or parenthetical studio labels cleanly
  return s
    .replace(/\([^)]*\)/g, '')
    .replace(/\([^)]*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanEnglishTitle(raw) {
  return String(raw || '')
    .replace(/\s*\((Devanagari Meter Studio|Clean Duet|Clean|Lofi|Lo-Fi|Folk|Reverb|Temple Reverb|Studio|Pad \d+ Dawn Cut|Pahadi-Braj|Maand Groove|Acoustic Bhakti|Sufi-Folk)\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function transliterateRaga(r) {
  const map = {
    'भैरव': 'Bhairav',
    'अहीर भैरव': 'Ahir Bhairav',
    'यमन': 'Yaman',
    'यमन कल्याण': 'Yaman Kalyan',
    'देश': 'Desh',
    'देस': 'Desh',
    'देश/यमन': 'Desh Yaman',
    'मिश्र खमाज': 'Mishra Khamaj',
    'खमाज': 'Khamaj',
    'काफी': 'Kafi',
    'मांड': 'Maand',
    'पहाड़ी': 'Pahadi',
    'मिश्र सारंग': 'Mishra Sarang',
    'सारंग': 'Sarang',
    'यमन/भैरवी': 'Yaman Bhairavi',
    'भैरवी': 'Bhairavi',
    'कान्हरा': 'Kanhra',
    'भोपाली': 'Bhupali',
    'बिलावल': 'Bilawal',
    'केदार': 'Kedar',
    'धनाश्री': 'Dhanashri',
    'सोरठ': 'Sorath',
    'कल्याण': 'Kalyan',
  };
  return map[String(r || '').trim()] || String(r || '').trim();
}

// Strict slug-only deity classifier (never matches parent album name!)
function classifyDeity(slug) {
  const s = String(slug || '').toLowerCase();
  if (s.includes('ghazal') || s.includes('shayari') || s.includes('ghalib') || s.includes('khusrau') || s.includes('muztar') || s.includes('mir') || s.includes('zafar')) return 'mehfil';
  if (s.includes('kabir') || s.includes('ghananand')) return 'krishna';
  if (s.includes('shiv')) return 'shiva';
  if (s.includes('navdha-bhakti') || s.includes('ramcharitmanas') || s.includes('bal-ram') || s.includes('nirbal-ke-bal-ram') || s.includes('ram-ratan')) return 'ram';
  if (s.includes('neela-saila')) return 'jagannath';
  if (s.includes('hori') || s.includes('fagun') || s.includes('rang-ranchi') || s.includes('kesar-ki-boondan')) return 'holi';
  if (s.includes('meera')) return 'meera';
  if (s.includes('maiya') || s.includes('jashoda') || s.includes('vatsalya') || s.includes('kanhaiya') || s.includes('jago') || s.includes('mohan-jaag')) return 'vatsalya';
  if (s.includes('bhishma') || s.includes('kunti') || s.includes('damodara') || s.includes('gita') || s.includes('yugal-geet')) return 'stuti';
  if (s.includes('radha') || s.includes('kishori') || s.includes('shyama') || s.includes('nikunj') || s.includes('kelimal') || s.includes('chaurasi') || s.includes('sahaj-jori') || s.includes('charanaravind') || s.includes('pragatyo')) return 'radha';
  return 'krishna';
}

// Hand-crafted, zero-truncation, high-search-intent YouTube Titles (ALL <= 96 chars!)
// Front-loads exact Hindi + Hinglish search query in first 55 chars for mobile feed + YouTube Search
const ELITE_TITLES = {
  'shiv-tandav-meter-devanagari-studio': 'शिव ताण्डव स्तोत्रम् | Shiv Tandav Stotram with Lyrics — रावण रचित | वृन्दोपनिषद्',
  'shiv-tandav-damaru': 'शिव ताण्डव डमरू नाद | Shiv Tandav Stotram × Damaru Folk with Lyrics | वृन्दोपनिषद्',
  'radha-kripa-kataksh': 'श्री राधा कृपा कटाक्ष स्तोत्र | Radha Kripa Kataksh Stotram with Lyrics | वृन्दोपनिषद्',
  'gehe-radha': 'गेहे राधा वने राधा | Gehe Radha Vane Radha Stotram with Lyrics | वृन्दोपनिषद्',
  'gita-awakening': 'श्रीमद्भगवद्गीता उपदेश | Bhagavad Gita Shlokas with Lyrics — Krishna Vani | वृन्दोपनिषद्',
  'samdarshi': 'प्रभु मेरे अवगुण चित ना धरो | Prabhu Mere Avgun Na Dharo — Surdas Bhajan | वृन्दोपनिषद्',
  'braj-ki-hori': 'ब्रज में हरि होरी मचाई | Braj Ki Hori — Radha Krishna Holi Bhajan Lyrics | वृन्दोपनिषद्',
  'bansi-jamuna-pe': 'बंसी जमुना पै बाज रही | Bansi Jamuna Pe — Peaceful Krishna Flute Bhajan | वृन्दोपनिषद्',
  'kesar-ki-boondan': 'किन रंग दीनीं केसर की बूँदन | Kesar Ki Boondan — Braj Rasiya Bhajan | वृन्दोपनिषद्',
  'maiya-mori-kamri': 'मैया मोरी कमरी चोर लही | Maiya Mori Kamri — Bal Krishna Bhajan Lyrics | वृन्दोपनिषद्',
  'manush-hau-to': 'मानुष हौं तो वही रसखानि | Manush Hau To Wahi Raskhani — Vrindavan Savaiya | वृन्दोपनिषद्',
  'karni-kar-lai': 'करनी कर लै हरि गुन गा लै | Karni Kar Lai — Chandrasakhi Bhakti Bhajan | वृन्दोपनिषद्',
  'hari-gun-ga-lay': 'जिस मालिक ने पैदा कीया | Hari Gun Ga Lay — Soulful Devotional Bhajan | वृन्दोपनिषद्',
  'harigun-ga-lai': 'माया में लिपटयौ अब तो चेत | Hari Gun Ga Lai — Morning Devotional Bhajan | वृन्दोपनिषद्',
  'jago-bansiwale': 'जागो वंशीवारे ललना | Jago Bansiwale Lalna — Morning Krishna Bhajan Meera | वृन्दोपनिषद्',
  'van-mor': 'माधौ जी मैं न भई वन-मोर | Madhav Ji Main Na Bhayi Van Mor — Braj Bhajan | वृन्दोपनिषद्',
  'rang-ranchi': 'मैं तो सांवरे के रंग रांची | Main To Sanwre Ke Rang Rachi — Meera Bhajan | वृन्दोपनिषद्',
  'meera-tulsidas-bhakti-dhara-clean': 'मेरे तो गिरिधर गोपाल | Mere To Giridhar Gopal — Meera Bai Bhajan Lyrics | वृन्दोपनिषद्',
  'meera-raskhan-baso-nainan-clean': 'बसो मोरे नैनन में नंदलाल | Baso More Nainan Mein Nandlal — Meera Raskhan | वृन्दोपनिषद्',
  'meera-shyam-diwani-lofi-clean': 'मैं श्याम दिवानी | Main Shyam Diwani — Peaceful Night Krishna Bhajan | वृन्दोपनिषद्',
  'meera-barsai-badariya-lofi-clean': 'बरसै बदरिया सावन की | Barsai Badariya Sawan Ki — Meera Bai Peaceful Bhajan | वृन्दोपनिषद्',
  'meera-piya-bin-soono-folk-clean': 'पिय बिन सूनो छै जी म्हारो देस | Piya Bin Soono — Meera Bai Folk Bhajan | वृन्दोपनिषद्',
  'haridas-sahaj-jori-samaj-clean': 'माई री सहज जोरी प्रगट भई | Mai Ri Sahaj Jori — Swami Haridas Kelimal Pad | वृन्दोपनिषद्',
  'raskhan-surdas-braj-vatsalya': 'धूरि भरे अति शोभित स्याम | Dhuri Bhare Ati Shobhit Shyam — Bal Krishna | वृन्दोपनिषद्',
  'meera-banshi-chori-duet': 'राधे रानी दे डारो बंशी मोरी | Radhe Rani De Daro Banshi Mori with Lyrics | वृन्दोपनिषद्',
  'meera-surdas-banke-bihari-reverb': 'हमरो प्रणाम बांके बिहारी को | Hamro Pranaam Banke Bihari Ko with Lyrics | वृन्दोपनिषद्',
  'hariram-vyas-charanaravind-samaj': 'श्री राधा प्यारी के चरनारविंद | Shri Radha Pyari Ke Charanaravind — Vyas | वृन्दोपनिषद्',
  'bhishma-stuti-bhairav': 'श्री भीष्म स्तुति | Bhishma Stuti with Lyrics — Shrimad Bhagavatam 1.9 | वृन्दोपनिषद्',
  'kunti-stuti-part-1': 'श्री कुन्ती स्तुति (भाग १) | Kunti Stuti Part 1 with Lyrics — Bhagavatam | वृन्दोपनिषद्',
  'kunti-stuti-part-2': 'श्री कुन्ती स्तुति (भाग २) | Kunti Stuti Part 2 with Lyrics — Bhagavatam | वृन्दोपनिषद्',
  'govinda-damodara-part-1': 'गोविन्द दामोदर माधवेति (भाग १) | Govinda Damodara Stotram with Lyrics | वृन्दोपनिषद्',
  'govinda-damodara-part-2': 'गोविन्द दामोदर माधवेति (भाग २) | Govinda Damodara Stotram — Yashoda Virah | वृन्दोपनिषद्',
  'govinda-damodara-part-5': 'गोविन्द दामोदर माधवेति (अंतिम भाग) | Govinda Damodara Stotram Lyrics | वृन्दोपनिषद्',
  'ahe-neela-saila-pahadi': 'आहे नील शैल | Ahe Neela Saila Full Song with Lyrics — Jagannath Bhajan | वृन्दोपनिषद्',
  'talhati-chaurasi-41-sarang': 'प्रीति की रीति रँगीलौई जानै | Hit Chaurasi Pad 41 — Vrindavan Samaj Gayan | वृन्दोपनिषद्',
  'talhati-kelimal-1-kanhara': 'केलिमाल पद १ (माई री सहज जोरी) | Swami Haridas Kelimal — Talhati Gayan | वृन्दोपनिषद्',
  'talhati-yugal-geet-kedar': 'श्री युगल गीत | Yugal Geet with Lyrics — Shrimad Bhagavatam 10.35 Kedar | वृन्दोपनिषद्',
  'talhati-shiv-stuti-bhairav': 'शंकरं शंप्रदं शिव स्तुति | Tulsidas Shiv Stuti with Lyrics (Raag Bhairav) | वृन्दोपनिषद्',
  'talhati-sandhya-stuti-yaman': 'सन्ध्या आरती स्तुति | Evening Radha Krishna Sandhya Aarti (Raag Yaman) | वृन्दोपनिषद्',
  'mohan-jaag-ho-bali-jaai-bhairav': 'मोहन जाग हौ बलि जाई | Mohan Jaag Ho Bali Jaai — Morning Krishna Prabhati | वृन्दोपनिषद्',
  'mero-man-anat-kahan-sukh-pave': 'मेरो मन अनत कहाँ सुख पावै | Mero Man Anat Kahan Sukh Pave — Surdas Bhajan | वृन्दोपनिषद्',
  'mo-sam-kaun-kutil-khal-kami': 'मो सम कौन कुटिल खल कामी | Mo Sam Kaun Kutil Khal Kami — Surdas Vinay Pad | वृन्दोपनिषद्',
  'aaju-gopal-raas-ras-khelat': 'आजु गोपाल रास रस खेलत | Aaju Gopal Raas Ras Khelat — Hit Chaurasi Pad 24 | वृन्दोपनिषद्',
  'sune-ri-maine-nirbal-ke-bal-ram': 'सुने री मैंने निरबल के बल राम | Nirbal Ke Bal Ram — Surdas Shri Ram Bhajan | वृन्दोपनिषद्',
  'kishori-mohi-apni-kar-lijai': 'किशोरी मोहि अपनी कर लीजै | Kishori Mohi Apni Kar Lijai — Radha Rani Pad | वृन्दोपनिषद्',
  'hamare-mai-shyama-ju-kau-raj': 'हमारें माई स्यामा जू कौ राज | Hamare Mai Shyama Ju Kau Raj — Vrindavan | वृन्दोपनिषद्',
  'fagun-ke-din-char-meera-holi': 'फागुन के दिन चार होली खेल मना रे | Fagun Ke Din Char — Meera Holi Bhajan | वृन्दोपनिषद्',
  'navdha-bhakti-sopaan-ramcharitmanas': 'रामचरितमानस नवधा भक्ति | Navdha Bhakti Ramcharitmanas with Lyrics | वृन्दोपनिषद्',
  'vrindavan-kyon-na-bhaye-ham-mor': 'वृन्दावन क्यों न भए हम मोर | Vrindavan Kyon Na Bhaye Ham Mor — Braj Pad | वृन्दोपनिषद्',
  'din-dulah-mero-kunwar-kanhaiya': 'दिन दूलह मेरो कुँवर कन्हैया | Din Dulah Mero Kunwar Kanhaiya — Krishna | वृन्दोपनिषद्',
  'jashoda-tere-bhagya-ki-kahi-na-jaai': 'जसोदा तेरे भाग्य की कही न जाई | Jashoda Tere Bhagya Ki — Bal Krishna Pad | वृन्दोपनिषद्',
  'pragatyo-sab-braj-ko-singar': 'प्रगट्यो सब ब्रज को सिंगार | Pragatyo Sab Braj Ko Singar — Radhashtami | वृन्दोपनिषद्',
  'nav-nikunj-mandir-mein-pyari': 'नव निकुंज मंदिर में प्यारी | Nav Nikunj Mandir Mein Pyari — Nikunj Pad | वृन्दोपनिषद्',
  'radhavallabh-merau-pyarau-vyas-vani': 'श्री राधावल्लभ मेरौ प्यारौ | Radhavallabh Merau Pyarau — Hariram Vyas | वृन्दोपनिषद्',
  'giridhar-jab-apnau-kar-jane': 'गिरिधर जब अपनौं कर जानें | Giridhar Jab Apnau Kar Jane — Krishna Bhajan | वृन्दोपनिषद्',
  // Album #11: Ashtachhap & Nikunj Ras Dhara (Tracks 56..63)
  'yah-tan-naval-kunwar-par-varon': 'यह तन नवल कुँवर पर वारौं | Yah Tan Naval Kunwar — Paramanand Das Bhajan | वृन्दोपनिषद्',
  'yeh-dhan-dharm-hi-te-payo': 'यह धन धर्म ही तें पायो | Yeh Dhan Dharm Hi Te Payo — Gokul Krishna Pad | वृन्दोपनिषद्',
  'nain-bhari-dekhyau-nandkumar': 'नैन भरि देख्यौ नंदकुमार | Nain Bhari Dekhyau Nandkumar — Kumbhandas Pad | वृन्दोपनिषद्',
  'nand-bhawan-ko-bhusan-mai': 'नंद भवन को भूषण माई | Nand Bhawan Ko Bhusan — Nanddas Bal Krishna Pad | वृन्दोपनिषद्',
  'kamal-mukh-dekhat-kon-aghaay': 'कमल मुख देखत कोन अघाय | Kamal Mukh Dekhat Kon Aghay — Krishnadas Pad | वृन्दोपनिषद्',
  'bihari-tere-naina-roop-bhare': 'बिहारी तेरे नैना रूप भरे | Bihari Tere Naina Roop Bhare — Vrindavan Pad | वृन्दोपनिषद्',
  'shyama-ju-ke-charnan-ki-balihari': 'स्यामा जू के चरणनि की बलिहारी | Shyama Ju Ke Charnan — Hit Dhruvdas Pad | वृन्दोपनिषद्',
  'bhijat-kab-dekhon-in-naina': 'भीजत कब देखौं इन नैना | Bhijat Kab Dekhon In Naina — Monsoon Radha Krishna | वृन्दोपनिषद्',
  // Album #12: Prem-Mehfil — Classic Ghazals, Shayari & Mahasangam (Tracks 64..71 — 100% Public-Domain Masters)
  'zihaal-e-miskeen-khusrau-ghazal': 'ज़े-हाल-ए-मिस्कीं मकुन तग़ाफ़ुल | Zihaal-e-Miskeen — Amir Khusrau Ghazal | वृन्दोपनिषद्',
  'dil-e-nadaan-tujhe-hua-kya-hai-ghalib': 'दिल-ए-नादाँ तुझे हुआ क्या है | Dil-e-Nadaan Tujhe Hua Kya Hai — Ghalib | वृन्दोपनिषद्',
  'joi-joi-pyaro-prem-vatika-mashup': 'जोई जोई प्यारो × प्रेम वाटिका | Prem Vatika Mashup — Hit Harivansh Raskhan | वृन्दोपनिषद्',
  'na-kisi-ki-aankh-ka-noor-muztar': 'न किसी की आँख का नूर हूँ | Na Kisi Ki Aankh Ka Noor — Muztar Khairabadi | वृन्दोपनिषद्',
  'ati-sudho-saneh-kabir-ghananand-mashup': 'अति सूधो सनेह × ढाई आखर प्रेम | Kabir & Ghananand Mahasangam with Lyrics | वृन्दोपनिषद्',
  'hasti-apni-habab-ki-si-hai-mir': 'हस्ती अपनी हबाब की सी है | Hasti Apni Habab Ki Si Hai — Mir Taqi Mir | वृन्दोपनिषद्',
  'piya-bin-suno-hamaro-pranaam-meera-mashup': 'पिय बिन सूनो × हमरो प्रणाम | Meera Bai Mahasangam — Banke Bihari Bhajan | वृन्दोपनिषद्',
  'lagta-nahi-hai-dil-mira-zafar': 'लगता नहीं है दिल मिरा | Lagta Nahi Hai Dil Mira — Bahadur Shah Zafar | वृन्दोपनिषद्',
  // Album #13: Samaj-Gayan & Shloka Mahavrund (Tracks 72..79)
  'shriban-dham-ratat-radha-samaj-chorus': 'श्रीबन धाम सबन तें नीकौं × रटत राधा | Vrindavan Samaj Chorus Lyrics | वृन्दोपनिषद्',
  'hare-krishna-kirtan-ke-yuth-samaj-chorus': 'हरे कृष्ण ही कृष्ण का कीर्तन | Hare Krishna Chorus Kirtan with Lyrics | वृन्दोपनिषद्',
  'maiya-mori-main-nahi-makhan-samaj-chorus': 'मैया मोरी मैं नहिं माखन खायो | Surdas Samaj Chorus with Lyrics | वृन्दोपनिषद्',
  'payo-ji-maine-ram-ratan-samaj-chorus': 'पायो जी मैंने राम रतन धन पायो | Meera Bai Chorus Bhajan with Lyrics | वृन्दोपनिषद्',
  'shri-krishnashtakam-bhaje-vrajaika-samaj-chorus': 'श्री कृष्णाष्टकम् (पूर्ण ८ श्लोक) | Shri Krishnashtakam Chorus Lyrics | वृन्दोपनिषद्',
  'charan-kamal-main-brajvasin-samaj-chorus': 'चरन कमल बंदौं × ब्रजवासिन की बलिहारी | Surdas Samaj Chorus Lyrics | वृन्दोपनिषद्',
  'man-mein-basi-lalan-ek-vinay-savaiya-chorus': 'मन में बसी × लालन एक विनय | Braj Savaiya Samaj Chorus with Lyrics | वृन्दोपनिषद्',
  'jab-dant-na-the-barsane-ladili-savaiya-chorus': 'जब दांत न थे × लाड़िली लाल की जै | Barsana Savaiya Chorus Lyrics | वृन्दोपनिषद्',
  // Album #14: Radha-Yugal Naam Mahasankirtan (Tracks 80..87)
  'hamarein-mayi-radha-naam-ki-tek-mahakirtan': 'हमारैं माई राधा नाम की टेक | Radha Naam Mahakirtan with Lyrics | वृन्दोपनिषद्',
  'shri-radhe-radhe-gaungi-mahakirtan': 'श्री राधे राधे गाऊँगी | Shri Radhe Radhe Gaungi Mahakirtan Lyrics | वृन्दोपनिषद्',
  'yugal-naam-mahasankirtan-128bpm': 'युगल नाम महासंकीर्तन (जय राधे जय कृष्ण) | 128 BPM Sankirtan Lyrics | वृन्दोपनिषद्',
  'mohan-radhe-radhe-bain-bolen-kirtan': 'मोहन राधे राधे बैन बोलें | Yugal Shatak Radha Kirtan with Lyrics | वृन्दोपनिषद्',
  'antim-shwas-bhajan-aatur-karo-kirtan': 'अन्तिम श्वास भजन आतुर करो | Soulful Devotional Sankirtan Lyrics | वृन्दोपनिषद्',
  'hare-krishna-radha-raman-hari-bol-mahakirtan': 'हरे कृष्ण × राधा रमण हरि बोल | Ecstatic Braj Mahasankirtan Lyrics | वृन्दोपनिषद्',
  'shri-radhe-teri-kripa-drishti-bhaktamali-kirtan': 'श्री राधे तेरी कृपा दृष्टि कब पाऊँ | Bhaktamali Radha Kirtan Lyrics | वृन्दोपनिषद्',
  'shri-radha-naam-rato-din-rain-roop-madhuri-kirtan': 'श्री राधा नाम रटो दिन रैन | Roop Madhuri Mahasankirtan Lyrics | वृन्दोपनिषद्',
  // Album #15: Rasik Yugal Mahavrund (Tracks 88..92)
  'tero-mukh-neeko-ki-mero-chandrasakhi-chorus': 'तेरो मुख नीको कि मेरो स्यामा प्यारी | Chandrasakhi Chorus Lyrics | वृन्दोपनिषद्',
  'vrindavan-ke-rookh-mohi-brajbasin-chorus': 'श्री वृन्दावन के रूख × मोहिं ब्रजबासिन | Vyas Chorus with Lyrics | वृन्दोपनिषद्',
  'aarti-kije-yugalkisor-basibo-chorus': 'आरती कीजै जुगलकिसोर की | Yugal Kishor Temple Aarti Chorus Lyrics | वृन्दोपनिषद्',
  'braj-ki-raj-rangilo-kanh-chandrasakhi-chorus': 'ब्रज की रज × रंगीलौ कान्ह | Chandrasakhi Dadra Chorus with Lyrics | वृन्दोपनिषद्',
  'braj-chaurasi-kos-doha-garland-chorus': 'ब्रज चौरासी कोस दोहावली | Braj Chaurasi Kos Chorus with Lyrics | वृन्दोपनिषद्',
  // Album #16: Braj Rasiya Mahadhamal (Tracks 93..100)
  'dekhau-braj-ke-log-naval-rasiya-dhamal': 'देखौ ब्रज के लोग नवल रसिया | Braj Rasiya Dhamal with Lyrics | वृन्दोपनिषद्',
  'fagun-maas-suhayo-barsana-rasiya': 'फागुन मास सुहायो रसिया | Barsana Holi Rasiya Dhamal with Lyrics | वृन्दोपनिषद्',
  'ho-rasiya-main-to-saran-tihari-dhamal': 'हो रसिया मैं तो सरन तिहारी | Braj Rasiya Dhamal with Lyrics | वृन्दोपनिषद्',
  'aaj-biraj-mein-hori-huranga-dhamal': 'आज बिरज में होरी रे रसिया | Aaj Biraj Mein Hori Huranga Lyrics | वृन्दोपनिषद्',
  'shri-giriraj-bas-main-paoon-dhamal': 'श्री गिरिराज बास मैं पाऊँ | Shri Giriraj Dhamal Bhajan with Lyrics | वृन्दोपनिषद्',
  'hum-braj-mandal-ke-rasiya-dhamal': 'हम ब्रज मंडल के रसिया | Hum Braj Mandal Ke Rasiya Dhamal Lyrics | वृन्दोपनिषद्',
  'bandho-prem-ki-dor-rasiya-dhamal': 'बंधौ प्रेम की डोर रसिया | Bandho Prem Ki Dor Braj Rasiya Lyrics | वृन्दोपनिषद्',
  'brajmandal-des-dikhao-rasiya-dhamal': 'ब्रजमंडल देस दिखाओ रसिया | Brajmandal Des Dikhao Rasiya Lyrics | वृन्दोपनिषद्',
  // Album #17: Rasik Sant Mahamilan (Tracks 101..108)
  'tere-nain-radhe-hi-ko-rasik-duet': 'तेरे नैंन मेरे नैंन (राधे ही को) | Rasik Duet Bhajan Lyrics | वृन्दोपनिषद्',
  'mohi-brajbasin-chasma-nitya-vihar-qawwali': 'मोहिं ब्रजबासिन सों बनि आई | Braj Qawwali Bhajan with Lyrics | वृन्दोपनिषद्',
  'ya-sanwre-jai-radhe-dadra': 'या साँवरे सों मैं प्रीति लगाई | Radha Krishna Dadra Bhajan Lyrics | वृन्दोपनिषद्',
  'bhajan-mahal-joi-joi-classical-duet': 'भजन महल × जोई-जोई प्यारौ करै | Classical Rasik Duet Lyrics | वृन्दोपनिषद्',
  'deen-dukh-harani-kavitta-bhavai': 'दीन दुख हरनी | Deen Dukh Harani Radha Kavitta with Lyrics | वृन्दोपनिषद्',
  'nandanandan-bansi-bajai-teentaal': 'नन्दनन्दन बन बंशी बजाई री | Drut Teentaal Krishna Bhajan Lyrics | वृन्दोपनिषद्',
  'vrindavan-renu-twin-female-duet': 'मेरी तो जीवन मूर वृन्दावन रेनु | Vrindavan Renu Bhajan Lyrics | वृन्दोपनिषद्',
  'ashta-rasik-mahamilan-grand-finale': 'अष्ट-रसिक महामिलन समापन | Ashta Rasik Mahamilan Chorus Lyrics | वृन्दोपनिषद्',
  // Album #18: Divya Ashtakam Mahasankalan (Tracks 109..114)
  'shri-yugalashtakam-jiva-goswami-8v': 'श्री युगलाष्टकम् | Shri Yugalashtakam 8 Verses with Lyrics | वृन्दोपनिषद्',
  'shri-yamunashtakam-vallabhacharya-8v': 'श्री यमुनाष्टकम् | Shri Yamunashtakam 8 Verses with Lyrics | वृन्दोपनिषद्',
  'shri-govindashtakam-adi-shankaracharya-8v': 'श्री गोविन्दाष्टकम् | Shri Govindashtakam 8 Verses with Lyrics | वृन्दोपनिषद्',
  'nimbarka-bilvamangal-mahavani-stotramala': 'प्रातःस्मरण × कृष्णकर्णामृतम् | Nimbarka Mahavani Stotram Lyrics | वृन्दोपनिषद्',
  'brahmanda-purana-radha-ashtaka-stotram': 'श्री राधाष्टक स्तोत्रम् | Brahmanda Purana Radha Ashtaka Lyrics | वृन्दोपनिषद्',
  'vanshi-ali-sanatkumar-radha-chalisa-stuti': 'राधा स्तुति × राधा चालीसा | Sanatkumar Samhita & Vanshi Ali | वृन्दोपनिषद्',
};

// Strategic 55-Video Independent Channel Premiere Order!
// Week 1 = 7 highest-demand search tentpoles (all already rendered MP4s!)
// Weeks 2..10 = balanced Morning (6:00 AM IST) & Evening (6:30 PM IST) Premieres keeping multi-part Stutis sequential
// Note: the 5 pending MP4s (04, 45, 49, 52, 55) are intentionally placed in Weeks 4-9 so you can schedule Weeks 1-3 IMMEDIATELY!
const PREMIERE_ORDER = [
  // WEEK 1 — DAILY FLAGSHIP LAUNCH BLITZ (Dec 26 – Jan 1)
  'radha-kripa-kataksh',                 // Day 1 (Sat 6:00 AM) — Highest Braj search volume
  'shiv-tandav-meter-devanagari-studio', // Day 2 (Sun 6:30 PM) — Massive Sanskrit Stotram traffic
  'jago-bansiwale',                      // Day 3 (Mon 6:00 AM) — Viral Morning Prabhati
  'talhati-sandhya-stuti-yaman',         // Day 4 (Tue 6:30 PM) — Evening Aarti daily repeat views
  'maiya-mori-kamri',                    // Day 5 (Wed 6:00 AM) — Bal Krishna Vatsalya hook
  'navdha-bhakti-sopaan-ramcharitmanas', // Day 6 (Thu 6:30 PM) — Massive Shri Ram / Ramcharitmanas search
  'meera-piya-bin-soono-folk-clean',     // Day 7 (Fri 6:30 PM) — High-retention Meera Folk showcase

  // WEEK 2 — CORE BHAKTI & VIRAL CLASSICS (5 Premieres/week: Sat, Sun, Mon, Wed, Fri)
  'meera-surdas-banke-bihari-reverb',
  'gita-awakening',
  'meera-tulsidas-bhakti-dhara-clean',
  'ahe-neela-saila-pahadi',
  'meera-raskhan-baso-nainan-clean',

  // WEEK 3 — SHRIMAD BHAGAVATAM & SURDAS MASTERWORKS
  'bhishma-stuti-bhairav',
  'mero-man-anat-kahan-sukh-pave',
  'kunti-stuti-part-1',
  'kunti-stuti-part-2',
  'samdarshi',

  // WEEK 4 — GOVINDA DAMODARA SERIES + VRINDAVAN RAS
  'govinda-damodara-part-1',
  'govinda-damodara-part-2',
  'govinda-damodara-part-5',
  'manush-hau-to',
  'bansi-jamuna-pe',

  // WEEK 5 — MEERA BAI NIGHT MEDITATION & SHIVA DEVOTION
  'meera-shyam-diwani-lofi-clean',
  'shiv-tandav-damaru',
  'meera-barsai-badariya-lofi-clean',
  'talhati-shiv-stuti-bhairav',
  'rang-ranchi',

  // WEEK 6 — RASIK SAMAJ GAYAN & NIKUNJ LEELA
  'haridas-sahaj-jori-samaj-clean',
  'talhati-chaurasi-41-sarang',
  'gehe-radha',                          // (after 5-video finish render)
  'nav-nikunj-mandir-mein-pyari',
  'hamare-mai-shyama-ju-kau-raj',

  // WEEK 7 — BRAJ HOLI, RAAS & RADHA RANI KRIPA
  'braj-ki-hori',
  'aaju-gopal-raas-ras-khelat',
  'kishori-mohi-apni-kar-lijai',         // (after 5-video finish render)
  'fagun-ke-din-char-meera-holi',
  'kesar-ki-boondan',

  // WEEK 8 — BAL KRISHNA VATSALYA & MORNING PRABHATI
  'mohan-jaag-ho-bali-jaai-bhairav',
  'raskhan-surdas-braj-vatsalya',
  'jashoda-tere-bhagya-ki-kahi-na-jaai',
  'din-dulah-mero-kunwar-kanhaiya',
  'meera-banshi-chori-duet',

  // WEEK 9 — VRINDAVAN RASIK VANI & RAM BHAKTI
  'sune-ri-maine-nirbal-ke-bal-ram',
  'talhati-yugal-geet-kedar',
  'vrindavan-kyon-na-bhaye-ham-mor',     // (after 5-video finish render)
  'hariram-vyas-charanaravind-samaj',
  'radhavallabh-merau-pyarau-vyas-vani',

  // WEEK 10–11 — DEEP VINAY, SUFI-BHAKTI & GRAND FINALE
  'mo-sam-kaun-kutil-khal-kami',
  'talhati-kelimal-1-kanhara',
  'pragatyo-sab-braj-ko-singar',         // (after 5-video finish render)
  'karni-kar-lai',
  'hari-gun-ga-lay',
  'harigun-ga-lai',
  'van-mor',
  'giridhar-jab-apnau-kar-jane',         // (after 5-video finish render)

  // WEEK 12–13 — ALBUM #11: ASHTACHHAP & NIKUNJ RAS DHARA (8 BRAND-NEW SONGS!)
  'bhijat-kab-dekhon-in-naina',
  'shyama-ju-ke-charnan-ki-balihari',
  'bihari-tere-naina-roop-bhare',
  'yah-tan-naval-kunwar-par-varon',
  'yeh-dhan-dharm-hi-te-payo',
  'nand-bhawan-ko-bhusan-mai',
  'kamal-mukh-dekhat-kon-aghaay',
  'nain-bhari-dekhyau-nandkumar',

  // WEEK 14–15 — ALBUM #12: PREM-MEHFIL — CLASSIC GHAZALS, SHAYARI & MAHASANGAM
  'zihaal-e-miskeen-khusrau-ghazal',
  'dil-e-nadaan-tujhe-hua-kya-hai-ghalib',
  'joi-joi-pyaro-prem-vatika-mashup',
  'na-kisi-ki-aankh-ka-noor-muztar',
  'ati-sudho-saneh-kabir-ghananand-mashup',
  'hasti-apni-habab-ki-si-hai-mir',
  'piya-bin-suno-hamaro-pranaam-meera-mashup',
  'lagta-nahi-hai-dil-mira-zafar',
  // WEEK 16–17 — ALBUM #13: SAMAJ-GAYAN & SHLOKA MAHAVRUND
  'shriban-dham-ratat-radha-samaj-chorus',
  'hare-krishna-kirtan-ke-yuth-samaj-chorus',
  'maiya-mori-main-nahi-makhan-samaj-chorus',
  'payo-ji-maine-ram-ratan-samaj-chorus',
  'shri-krishnashtakam-bhaje-vrajaika-samaj-chorus',
  'charan-kamal-main-brajvasin-samaj-chorus',
  'man-mein-basi-lalan-ek-vinay-savaiya-chorus',
  'jab-dant-na-the-barsane-ladili-savaiya-chorus',
  // WEEK 18–19 — ALBUM #14: RADHA-YUGAL NAAM MAHASANKIRTAN
  'hamarein-mayi-radha-naam-ki-tek-mahakirtan',
  'shri-radhe-radhe-gaungi-mahakirtan',
  'yugal-naam-mahasankirtan-128bpm',
  'mohan-radhe-radhe-bain-bolen-kirtan',
  'antim-shwas-bhajan-aatur-karo-kirtan',
  'hare-krishna-radha-raman-hari-bol-mahakirtan',
  'shri-radhe-teri-kripa-drishti-bhaktamali-kirtan',
  'shri-radha-naam-rato-din-rain-roop-madhuri-kirtan',
  // WEEK 20 — ALBUM #15: RASIK YUGAL MAHAVRUND
  'tero-mukh-neeko-ki-mero-chandrasakhi-chorus',
  'vrindavan-ke-rookh-mohi-brajbasin-chorus',
  'aarti-kije-yugalkisor-basibo-chorus',
  'braj-ki-raj-rangilo-kanh-chandrasakhi-chorus',
  'braj-chaurasi-kos-doha-garland-chorus',
  // WEEK 21-22 — ALBUM #16: BRAJ RASIYA MAHADHAMAL
  'dekhau-braj-ke-log-naval-rasiya-dhamal',
  'fagun-maas-suhayo-barsana-rasiya',
  'ho-rasiya-main-to-saran-tihari-dhamal',
  'aaj-biraj-mein-hori-huranga-dhamal',
  'shri-giriraj-bas-main-paoon-dhamal',
  'hum-braj-mandal-ke-rasiya-dhamal',
  'bandho-prem-ki-dor-rasiya-dhamal',
  'brajmandal-des-dikhao-rasiya-dhamal',
  // WEEK 23-24 — ALBUM #17: RASIK SANT MAHAMILAN
  'tere-nain-radhe-hi-ko-rasik-duet',
  'mohi-brajbasin-chasma-nitya-vihar-qawwali',
  'ya-sanwre-jai-radhe-dadra',
  'bhajan-mahal-joi-joi-classical-duet',
  'deen-dukh-harani-kavitta-bhavai',
  'nandanandan-bansi-bajai-teentaal',
  'vrindavan-renu-twin-female-duet',
  'ashta-rasik-mahamilan-grand-finale',
  // WEEK 25 — ALBUM #18: DIVYA ASHTAKAM MAHASANKALAN
  'shri-yugalashtakam-jiva-goswami-8v',
  'shri-yamunashtakam-vallabhacharya-8v',
  'shri-govindashtakam-adi-shankaracharya-8v',
  'nimbarka-bilvamangal-mahavani-stotramala',
  'brahmanda-purana-radha-ashtaka-stotram',
  'vanshi-ali-sanatkumar-radha-chalisa-stuti',
];

function inferPremiereSlot(track, launchIdx) {
  // Start tomorrow: Saturday, 26 Dec 2026
  const startDate = new Date('2026-12-26T00:00:00+05:30');
  let offsetDays = 0;
  if (launchIdx < 7) {
    // Week 1: Daily Premieres (days 0..6)
    offsetDays = launchIdx;
  } else {
    // Weeks 2+: 5 premieres/week pattern -> Sat(+0), Sun(+1), Mon(+2), Wed(+4), Fri(+6)
    const afterW1 = launchIdx - 7;
    const weekNum = Math.floor(afterW1 / 5) + 1; // week 1 = Jan 2..Jan 8
    const slotInWeek = [0, 1, 2, 4, 6][afterW1 % 5];
    offsetDays = weekNum * 7 + slotInWeek;
  }
  const d = new Date(startDate.getTime() + offsetDays * 86400000);
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dateLabel = `${days[d.getDay()]}, ${String(d.getDate()).padStart(2, '0')} ${months[d.getMonth()]} ${d.getFullYear()}`;
  const isoDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  // Morning (6:00 AM IST) for Prabhati, Gita, Stuti, Radha Kripa, Vatsalya; Evening (6:30 PM IST) for Sandhya, Meera, Shiva, Raas, Nikunj, Holi
  const s = `${track.slug} ${track.mood || ''}`.toLowerCase();
  const isMorning =
    s.includes('prabhat') ||
    s.includes('jago') ||
    s.includes('mohan-jaag') ||
    s.includes('radha-kripa') ||
    s.includes('gehe-radha') ||
    s.includes('gita') ||
    s.includes('maiya') ||
    s.includes('jashoda') ||
    s.includes('vatsalya') ||
    s.includes('kanhaiya') ||
    s.includes('kunti') ||
    s.includes('damodara') ||
    s.includes('bhishma') ||
    s.includes('harigun');
  const timeIST = isMorning ? '06:00 AM IST (प्रातः ब्रह्ममुहूर्त / Morning)' : '06:30 PM IST (सन्ध्या आरती / Evening)';
  const shortTime = isMorning ? '06:00 AM IST' : '06:30 PM IST';
  const weekLabel = launchIdx < 7 ? 'Week 1 (Daily Launch Blitz)' : `Week ${Math.floor((launchIdx - 7) / 5) + 2}`;
  return { dateLabel, isoDate, timeIST, shortTime, weekLabel };
}

function buildThumbnailHook(track) {
  const OVERRIDES = {
    'shiv-tandav-meter-devanagari-studio': { badge: '🔥 शक्तिशाली महादेव स्तोत्र', line1: 'रावण रचित', line2: 'शिव ताण्डव', sub: 'राग भैरव • शुद्ध संस्कृत' },
    'shiv-tandav-damaru': { badge: '🔱 कैलाश डमरू नाद', line1: 'जटाटवी गलज्जल', line2: 'शिव ताण्डव', sub: 'महादेव भैरव नाद' },
    'radha-kripa-kataksh': { badge: '🌸 श्री राधारानी की कृपा', line1: 'श्री राधा', line2: 'कृपा कटाक्ष', sub: 'मन को शांत करने वाला स्तोत्र' },
    'gehe-radha': { badge: '✨ हर स्वांस में राधा नाम', line1: 'गेहे राधा', line2: 'वने राधा', sub: 'ब्रह्माण्ड पुराण स्तोत्र' },
    'gita-awakening': { badge: '⚡ जीवन बदल देने वाला श्लोक', line1: 'श्री कृष्ण वाणी', line2: 'गीता उपदेश', sub: 'कर्मण्येवाधिकारस्ते' },
    'samdarshi': { badge: '🙏 आँखें नम कर देगा', line1: 'प्रभु मेरे', line2: 'अवगुण ना धरो', sub: 'सूरदास जी की करुण विनय' },
    'braj-ki-hori': { badge: '🎨 बरसाने की पावन होली', line1: 'ब्रज में हरि', line2: 'होरी मचाई', sub: 'रसिया फाग उत्सव' },
    'bansi-jamuna-pe': { badge: '🌙 यमुना तट की दिव्य बंसी', line1: 'बंसी जमुना पै', line2: 'बाज रही रे लाल', sub: 'रात्रि ध्यान • राग देश' },
    'kesar-ki-boondan': { badge: '✨ ब्रज रसिया मांड', line1: 'किन रंग दीनीं', line2: 'केसर की बूँदन', sub: 'राधा-कृष्ण प्रेम रस' },
    'maiya-mori-kamri': { badge: '💛 ब्रज का सबसे प्यारा पद', line1: 'मैया मोरी', line2: 'कमरी चोर लही', sub: 'बालकृष्ण वात्सल्य लीला' },
    'manush-hau-to': { badge: '🦚 रसखान का अमर सवैया', line1: 'मानुष हौं तो', line2: 'बसौं ब्रज गाँव', sub: 'वृन्दावन प्रेम सवैया' },
    'karni-kar-lai': { badge: '🕯️ अंतर्मन को जगाने वाला', line1: 'करनी कर लै', line2: 'हरि गुन गा लै', sub: 'चन्द्रसखी जी • सूफ़ी भक्ति' },
    'hari-gun-ga-lay': { badge: '🙏 दिल को छू लेने वाला', line1: 'जिस मालिक ने', line2: 'पैदा कीया', sub: 'करुण भक्ति भजन' },
    'harigun-ga-lai': { badge: '🌅 प्रातः कालीन जागृति', line1: 'माया में लिपटयौ', line2: 'अब तो चेत', sub: 'भोर का पावन स्मरण' },
    'jago-bansiwale': { badge: '🌅 सुबह सुनते ही मन खिल उठेगा', line1: 'जागो वंशीवारे', line2: 'मोरे प्यारे', sub: 'मीरा बाई प्रातः प्रभाती' },
    'van-mor': { badge: '🦚 कृष्ण प्रेम की अनूठी तड़प', line1: 'माधौ जी मैं', line2: 'न भई वन-मोर', sub: 'मोर मुकुट विरह माधुरी' },
    'rang-ranchi': { badge: '🎨 प्रेम रंग में डूबा भजन', line1: 'मैं तो सांवरे के', line2: 'रंग रांची', sub: 'संत मीरा बाई उत्सव' },
    'meera-tulsidas-bhakti-dhara-clean': { badge: '✨ मीरा और तुलसी का संगम', line1: 'मेरे गिरिधर', line2: 'दूसरो न कोई', sub: 'अनन्य भक्ति धारा' },
    'meera-raskhan-baso-nainan-clean': { badge: '💛 एक बार सुनेंगे तो खो जाएँगे', line1: 'बसो मोरे नैनन', line2: 'में नंदलाल', sub: 'मीरा × रसखान संगम' },
    'meera-shyam-diwani-lofi-clean': { badge: '🌙 रात्रि ध्यान • शांत भजन', line1: 'मैं श्याम', line2: 'दिवानी', sub: 'मीरा विरह • गहन शांति' },
    'meera-barsai-badariya-lofi-clean': { badge: '🌧️ सावन और कृष्ण प्रेम', line1: 'बरसै बदरिया', line2: 'सावन की', sub: 'संत मीरा बाई • शांत राग' },
    'meera-piya-bin-soono-folk-clean': { badge: '🕯️ आँखें नम कर देने वाली पुकार', line1: 'पिय बिन सूनो', line2: 'म्हारो देस', sub: 'मीरा बाई • मेवाड़ लोक राग' },
    'haridas-sahaj-jori-samaj-clean': { badge: '🪷 निधिवन का दुर्लभ पद', line1: 'माई री', line2: 'सहज जोरी', sub: 'स्वामी हरिदास केलिमाल' },
    'raskhan-surdas-braj-vatsalya': { badge: '💛 मन मोह लेने वाली बाल लीला', line1: 'धूरि भरे', line2: 'अति शोभित स्याम', sub: 'रसखान × सूरदास वात्सल्य' },
    'meera-banshi-chori-duet': { badge: '🪈 राधा-कृष्ण का मीठा संवाद', line1: 'राधे रानी दे डारो', line2: 'बंशी मोरी', sub: 'मधुर बंशी चोरी लीला' },
    'meera-surdas-banke-bihari-reverb': { badge: '🙏 श्री वृन्दावन मंदिर अनुभव', line1: 'हमरो प्रणाम', line2: 'बांके बिहारी को', sub: 'मंदिर गूँज वंदना' },
    'hariram-vyas-charanaravind-samaj': { badge: '🪷 वृन्दावन रसिक समाज गायन', line1: 'श्री राधा प्यारी के', line2: 'चरनारविंद', sub: 'श्री हरिराम व्यास वाणी' },
    'bhishma-stuti-bhairav': { badge: '🔥 श्रीमद्भागवत महास्तुति', line1: 'पितामह की अंतिम', line2: 'श्री भीष्म स्तुति', sub: 'शुद्ध संस्कृत • राग भैरव' },
    'kunti-stuti-part-1': { badge: '🙏 करुण शरणागति प्रार्थना', line1: 'श्रीमद्भागवत', line2: 'श्री कुन्ती स्तुति', sub: 'भाग १ • राग देश' },
    'kunti-stuti-part-2': { badge: '💛 अश्रुपूरित दामोदर स्मरण', line1: 'माता कुन्ती', line2: 'दामोदर स्तुति', sub: 'भाग २ • बाल लीला' },
    'govinda-damodara-part-1': { badge: '✨ अद्भुत नाम संकीर्तन', line1: 'गोविन्द दामोदर', line2: 'माधवेति', sub: 'भाग १ • राग भोपाली' },
    'govinda-damodara-part-2': { badge: '💛 यशोदा मैया का वात्सल्य', line1: 'गोविन्द दामोदर', line2: 'यशोदा विरह', sub: 'भाग २ • बिल्वमङ्गल स्तोत्र' },
    'govinda-damodara-part-5': { badge: '🪷 मन को अमृत से भर देगा', line1: 'जिह्वे पिबस्व', line2: 'गोविन्द दामोदर', sub: 'अंतिम मंगलाचरण' },
    'ahe-neela-saila-pahadi': { badge: '🙏 श्री जगन्नाथ महाप्रभु की पुकार', line1: 'भक्त सालबेग कृत', line2: 'आहे नील शैल', sub: 'जगन्नाथ पुरी जणाण' },
    'talhati-chaurasi-41-sarang': { badge: '🪷 निधिवन का दुर्लभ समाज गायन', line1: 'प्रीति की रीति', line2: 'रँगीलौई जानै', sub: 'श्री हित चौरासी पद ४१' },
    'talhati-kelimal-1-kanhara': { badge: '✨ स्वामी श्री हरिदास वाणी', line1: 'सहज जोरी', line2: 'केलिमाल पद १', sub: 'वृन्दावन तलहटी गायन' },
    'talhati-yugal-geet-kedar': { badge: '🪈 गोपियों का दिव्य वेणु-ध्यान', line1: 'श्रीमद्भागवत १०.३५', line2: 'श्री युगल गीत', sub: 'राग केदार • तलहटी शैली' },
    'talhati-shiv-stuti-bhairav': { badge: '🔱 तुलसीदास कृत शिव स्तुति', line1: 'शंकरं शंप्रदं', line2: 'शिव स्तुति', sub: 'विनयपत्रिका • राग भैरव' },
    'talhati-sandhya-stuti-yaman': { badge: '🪔 शाम को सुनते ही मन शांत होगा', line1: 'जय राधे जय कृष्ण', line2: 'सन्ध्या आरती', sub: 'वृन्दावन तलहटी संकीर्तन' },
    'mohan-jaag-ho-bali-jaai-bhairav': { badge: '🌅 प्रातः बालकृष्ण जागरण', line1: 'मोहन जाग हौ', line2: 'बलि जाई', sub: 'शुभ प्रभाती • राग भैरव' },
    'mero-man-anat-kahan-sukh-pave': { badge: '🙏 अनन्य समर्पण का महापद', line1: 'मेरो मन अनत', line2: 'कहाँ सुख पावै', sub: 'महाकवि सूरदास • राग भैरवी' },
    'mo-sam-kaun-kutil-khal-kami': { badge: '🕯️ हृदय को पिघला देने वाली विनय', line1: 'मो सम कौन', line2: 'कुटिल खल कामी', sub: 'सूरदास शरणागति' },
    'aaju-gopal-raas-ras-khelat': { badge: '🌕 शरद पूर्णिमा महारास दर्शन', line1: 'आजु गोपाल', line2: 'रास रस खेलत', sub: 'राधावल्लभ समाज गायन' },
    'sune-ri-maine-nirbal-ke-bal-ram': { badge: '🏹 अटूट विश्वास जगाने वाला पद', line1: 'सुने री मैंने', line2: 'निरबल के बल राम', sub: 'सूरदास भक्ति पद' },
    'kishori-mohi-apni-kar-lijai': { badge: '🌸 श्री राधारानी के चरणों की पुकार', line1: 'किशोरी मोहि', line2: 'अपनी कर लीजै', sub: 'वृन्दावन रज आश्रय' },
    'hamare-mai-shyama-ju-kau-raj': { badge: '🪷 श्री श्यामा जू का पावन राज', line1: 'हमारें माई', line2: 'स्यामा जू कौ राज', sub: 'निधिवन रसिक वाणी' },
    'fagun-ke-din-char-meera-holi': { badge: '🎨 मीरा की आध्यात्मिक होली', line1: 'फागुन के दिन चार', line2: 'होली खेल मना रे', sub: 'संत मीरा बाई • राग काफी' },
    'navdha-bhakti-sopaan-ramcharitmanas': { badge: '🏹 श्री राम द्वारा उपदिष्ट सम्पूर्ण ९', line1: 'रामचरितमानस', line2: 'नवधा भक्ति', sub: 'शबरी संवाद • राग यमन' },
    'vrindavan-kyon-na-bhaye-ham-mor': { badge: '🦚 वृन्दावन प्रेम की मीठी अभिलाषा', line1: 'वृन्दावन क्यों न', line2: 'भए हम मोर', sub: 'गोवर्धन वास पद' },
    'din-dulah-mero-kunwar-kanhaiya': { badge: '✨ नित्य मंगल ब्रज बधाई', line1: 'दिन दूलह मेरो', line2: 'कुँवर कन्हैया', sub: 'ब्रज वात्सल्य आरती' },
    'jashoda-tere-bhagya-ki-kahi-na-jaai': { badge: '💛 माता यशोदा का परम सौभाग्य', line1: 'जसोदा तेरे', line2: 'भाग्य की कही न जाई', sub: 'नन्दलाल पालना सुख' },
    'pragatyo-sab-braj-ko-singar': { badge: '🌸 श्री राधाष्टमी महाबधाई', line1: 'प्रगट्यो सब', line2: 'ब्रज को सिंगार', sub: 'बरसाना प्राकट्य उत्सव' },
    'nav-nikunj-mandir-mein-pyari': { badge: '🪷 निधिवन की दिव्य वीणा लीला', line1: 'नव निकुंज मंदिर', line2: 'सिखावति बीना', sub: 'नित्य विहार • राग यमन' },
    'radhavallabh-merau-pyarau-vyas-vani': { badge: '✨ अनन्य इष्ट निष्ठा पद', line1: 'श्री राधावल्लभ', line2: 'मेरौ प्यारौ', sub: 'श्री हरिराम व्यास वाणी' },
    'giridhar-jab-apnau-kar-jane': { badge: '🙏 सत्संग और हरिजन महिमा', line1: 'गिरिधर जब', line2: 'अपनौं कर जानें', sub: 'भक्ति व सत्संग पद' },
    // Album #11: Ashtachhap & Nikunj Ras Dhara (Tracks 56..63)
    'yah-tan-naval-kunwar-par-varon': { badge: '🪷 नव निकुंज अनन्य सेवा', line1: 'यह तन नवल कुँवर', line2: 'पर वारौं', sub: 'श्री परमानन्ददास • राग बिहाग' },
    'yeh-dhan-dharm-hi-te-payo': { badge: '💛 गोकुल का परम वात्सल्य धन', line1: 'यह धन धर्म ही', line2: 'तें पायो', sub: 'परमानन्द सागर • राग बिलावल' },
    'nain-bhari-dekhyau-nandkumar': { badge: '🌙 नयनों में बसी साँवरी मूरत', line1: 'नैन भरि देख्यौ', line2: 'नंदकुमार', sub: 'श्री कुम्भनदास • राग केदार' },
    'nand-bhawan-ko-bhusan-mai': { badge: '🦚 यशोदा के लाल की महिमा', line1: 'नंद भवन को', line2: 'भूषण माई', sub: 'श्री नंददास जी • राग सारंग' },
    'kamal-mukh-dekhat-kon-aghaay': { badge: '🪷 श्री गोवर्धनधर रूप माधुरी', line1: 'कमल मुख देखत', line2: 'कोन अघाय', sub: 'श्री कृष्णदास जी • राग सारंग' },
    'bihari-tere-naina-roop-bhare': { badge: '✨ श्री राधा-बिहारी नैन मिलन', line1: 'बिहारी तेरे नैना', line2: 'रूप भरे', sub: 'श्री ललित मोहिनी देव वाणी' },
    'shyama-ju-ke-charnan-ki-balihari': { badge: '🌧️ श्री श्यामा जू चरण महिमा', line1: 'स्यामा जू के', line2: 'चरणनि की बलिहारी', sub: 'श्री हित ध्रुवदास • राग मलार' },
    'bhijat-kab-dekhon-in-naina': { badge: '🌧️ वर्षा निकुंज युगल दर्शन', line1: 'भीजत कब देखौं', line2: 'इन नैना', sub: 'श्री भट्ट देवाचार्य • राग केदार' },
    // Album #12: Prem-Mehfil — Classic Ghazals, Shayari & Mahasangam (Tracks 64..71 — 100% Canonical Masters)
    'zihaal-e-miskeen-khusrau-ghazal': { badge: 'सूफ़ी रेख़्ता • अमीर ख़ुसरो', line1: 'ज़े-हाल-ए-मिस्कीं', line2: 'मकुन तग़ाफ़ुल', sub: 'अमीर ख़ुसरो • राग यमन' },
    'dil-e-nadaan-tujhe-hua-kya-hai-ghalib': { badge: 'कालजयी ग़ज़ल • मिर्ज़ा ग़ालिब', line1: 'दिल-ए-नादाँ', line2: 'तुझे हुआ क्या है', sub: 'मिर्ज़ा ग़ालिब • राग भीमपलासी' },
    'joi-joi-pyaro-prem-vatika-mashup': { badge: 'प्रेम वाटिका महासंगम', line1: 'जोई जोई प्यारो', line2: 'प्रेम वाटिका', sub: 'हित हरिवंश × रसखान संगम' },
    'na-kisi-ki-aankh-ka-noor-muztar': { badge: 'कालजयी ग़ज़ल • दरबारी-भैरवी', line1: 'न किसी की आँख का', line2: 'नूर हूँ मैं', sub: 'मुज़्तर ख़ैराबादी • राग दरबारी' },
    'ati-sudho-saneh-kabir-ghananand-mashup': { badge: 'प्रेम-मार्ग महासंगम', line1: 'अति सूधो सनेह', line2: 'ढाई आखर प्रेम', sub: 'संत कबीर × महाकवि घनानंद' },
    'hasti-apni-habab-ki-si-hai-mir': { badge: 'कालजयी ग़ज़ल • मीर तक़ी मीर', line1: 'हस्ती अपनी', line2: 'हबाब की सी है', sub: 'मीर तक़ी ‘मीर’ • राग खमाज' },
    'piya-bin-suno-hamaro-pranaam-meera-mashup': { badge: 'मीरा पदावली महासंगम', line1: 'पिय बिन सूनो', line2: 'हमरो प्रणाम', sub: 'संत मीरा बाई • श्री बांके बिहारी' },
    'lagta-nahi-hai-dil-mira-zafar': { badge: 'कालजयी ग़ज़ल • राग भैरवी', line1: 'लगता नहीं है', line2: 'दिल मिरा', sub: 'बहादुर शाह ‘ज़फ़र’ • राग भैरवी' },
    // Album #13: Samaj-Gayan & Shloka Mahavrund (Tracks 72..79)
    'shriban-dham-ratat-radha-samaj-chorus': { badge: 'समाज-गायन महावृंद', line1: 'श्रीबन धाम सबन तें', line2: 'रटत राधा नाम', sub: 'श्री ललित लड़ैती जी • राग यमन' },
    'hare-krishna-kirtan-ke-yuth-samaj-chorus': { badge: 'समवेत महाकीर्तन', line1: 'हरे कृष्ण ही कृष्ण का', line2: 'कीर्तन में आनंद', sub: 'वृन्दावन अखंड कीर्तन • बिलावल' },
    'maiya-mori-main-nahi-makhan-samaj-chorus': { badge: 'सूरदास वात्सल्य वृंद', line1: 'मैया मोरी मैं नहिं', line2: 'माखन खायो', sub: 'महाकवि सूरदास • राग खमाज' },
    'payo-ji-maine-ram-ratan-samaj-chorus': { badge: 'मीरा बाई समवेत भजन', line1: 'पायो जी मैंने', line2: 'राम रतन धन', sub: 'संत मीरा बाई • राग यमन' },
    'shri-krishnashtakam-bhaje-vrajaika-samaj-chorus': { badge: 'पूर्ण ८ श्लोक • समवेत', line1: 'भजे व्रजैकमण्डनम्', line2: 'श्री कृष्णाष्टकम्', sub: 'आद्य शङ्कराचार्य • राग केदार' },
    'charan-kamal-main-brajvasin-samaj-chorus': { badge: 'सूरदास समवेत वंदना', line1: 'चरन कमल बंदौं', line2: 'ब्रजवासिन बलिहारी', sub: 'महाकवि सूरदास • राग बिलावल' },
    'man-mein-basi-lalan-ek-vinay-savaiya-chorus': { badge: 'ब्रज सवैया महावृंद', line1: 'मन में बसी लालन', line2: 'एक विनय', sub: 'ब्रज सवैया संगम • राग यमन' },
    'jab-dant-na-the-barsane-ladili-savaiya-chorus': { badge: 'बरसाना लाड़िली जयघोष', line1: 'जब दांत न थे', line2: 'लाड़िली लाल की जै', sub: 'भैरवी सवैया वृंद • बरसाना' },
    // Album #14: Radha-Yugal Naam Mahasankirtan (Tracks 80..87)
    'hamarein-mayi-radha-naam-ki-tek-mahakirtan': { badge: 'राधा नाम महाकीर्तन', line1: 'हमारैं माई', line2: 'राधा नाम की टेक', sub: 'किशोरी अलि जी • ११६ BPM' },
    'shri-radhe-radhe-gaungi-mahakirtan': { badge: 'महासंकीर्तन • १२२ BPM', line1: 'श्री राधे राधे', line2: 'गाऊँगी मैं आज', sub: 'तपस्विनी कृष्णा माँ • बिलावल' },
    'yugal-naam-mahasankirtan-128bpm': { badge: 'ब्रज महासंकीर्तन', line1: 'जय राधे जय कृष्ण', line2: 'युगल नाम कीर्तन', sub: 'पारंपरिक ब्रज मंडल • १२८ BPM' },
    'mohan-radhe-radhe-bain-bolen-kirtan': { badge: 'युगल शतक महाकीर्तन', line1: 'मोहन राधे राधे', line2: 'बैन बोलें आज', sub: 'श्री भट्ट देवाचार्य • ११४ BPM' },
    'antim-shwas-bhajan-aatur-karo-kirtan': { badge: 'भावमय संकीर्तन', line1: 'अन्तिम श्वास भजन', line2: 'आतुर करो', sub: 'अग्रदास जी • राग भैरवी' },
    'hare-krishna-radha-raman-hari-bol-mahakirtan': { badge: 'द्रुत महासंकीर्तन', line1: 'हरे कृष्ण बोलो', line2: 'राधा रमण हरि', sub: 'ब्रज मंडल कीर्तन • बिलावल' },
    'shri-radhe-teri-kripa-drishti-bhaktamali-kirtan': { badge: 'कृपा याचना कीर्तन', line1: 'श्री राधे तेरी', line2: 'कृपा दृष्टि कब पाऊँ', sub: 'श्री भक्तमाली जी • ११८ BPM' },
    'shri-radha-naam-rato-din-rain-roop-madhuri-kirtan': { badge: 'राधा नाम महामंत्र', line1: 'श्री राधा नाम', line2: 'रटो दिन रैन', sub: 'श्री रूप माधुरी जी • १२४ BPM' },
    // Album #15: Rasik Yugal Mahavrund (Tracks 88..92)
    'tero-mukh-neeko-ki-mero-chandrasakhi-chorus': { badge: 'युगल दर्पण संवाद', line1: 'तेरो मुख नीको', line2: 'कि मेरो स्यामा', sub: 'श्री चन्द्रसखी जी • राग खमाज' },
    'vrindavan-ke-rookh-mohi-brajbasin-chorus': { badge: 'वृन्दावन वृक्ष वंदना', line1: 'वृन्दावन के रूख', line2: 'मोहिं ब्रजबासिन', sub: 'हरिराम व्यास × बिहारिन देव' },
    'aarti-kije-yugalkisor-basibo-chorus': { badge: 'पावन मंदिर आरती', line1: 'आरती कीजै', line2: 'जुगलकिसोर की', sub: 'नित्य आरती वृंद • राग यमन' },
    'braj-ki-raj-rangilo-kanh-chandrasakhi-chorus': { badge: 'ब्रज दादरा महावृंद', line1: 'ब्रज की रज', line2: 'रंगीलौ कान्ह', sub: 'श्री चन्द्रसखी जी • पहाड़ी-देश' },
    'braj-chaurasi-kos-doha-garland-chorus': { badge: 'चौरासी कोस दोहावली', line1: 'ब्रज चौरासी कोस', line2: 'पावन दोहावली', sub: 'समवेत वंदना • भीमपलासी' },
    // Album #16: Braj Rasiya Mahadhamal (Tracks 93..100)
    'dekhau-braj-ke-log-naval-rasiya-dhamal': { badge: '१३० BPM • ब्रज महाधमाल', line1: 'देखौ ब्रज के लोग', line2: 'नवल रसिया', sub: 'किशोरीदास जी • धमाल-कहरवा' },
    'fagun-maas-suhayo-barsana-rasiya': { badge: '१३२ BPM • बरसाना फाग', line1: 'फागुन मास', line2: 'सुहायो रसिया', sub: 'होरी महाधमाल • ढोलक-डफ' },
    'ho-rasiya-main-to-saran-tihari-dhamal': { badge: '१२८ BPM • शरणागति रसिया', line1: 'हो रसिया मैं तो', line2: 'सरन तिहारी', sub: 'प्रेम सखी जी • महाधमाल' },
    'aaj-biraj-mein-hori-huranga-dhamal': { badge: '१३२ BPM • होरी हुरंगा', line1: 'आज बिरज में', line2: 'होरी रे रसिया', sub: 'नगारा-ढोलक महाउत्सव' },
    'shri-giriraj-bas-main-paoon-dhamal': { badge: '१२६ BPM • गोवर्धन उत्सव', line1: 'श्री गिरिराज बास', line2: 'मैं पाऊँ', sub: 'घासीराम जी • प्रमुख धमाल' },
    'hum-braj-mandal-ke-rasiya-dhamal': { badge: '१३० BPM • समवेत रसिया', line1: 'हम ब्रज मंडल', line2: 'के रसिया', sub: 'मदनगोपालदास • लोक धमाल' },
    'bandho-prem-ki-dor-rasiya-dhamal': { badge: '१३२ BPM • युगल रसिया', line1: 'बंधौ प्रेम की डोर', line2: 'रसिया', sub: 'हित वृन्दावन दास • महाधमाल' },
    'brajmandal-des-dikhao-rasiya-dhamal': { badge: '१२८ BPM • ब्रज दर्शन', line1: 'ब्रजमंडल देस', line2: 'दिखाओ रसिया', sub: 'भारतेंदु हरिश्चन्द्र • धमाल' },
    // Album #17: Rasik Sant Mahamilan (Tracks 101..108)
    'tere-nain-radhe-hi-ko-rasik-duet': { badge: '१२४ BPM • युगल गायन', line1: 'तेरे नैंन मेरे नैंन', line2: 'राधे ही को', sub: 'नागरीदास × भगवत रसिक' },
    'mohi-brajbasin-chasma-nitya-vihar-qawwali': { badge: '१२० BPM • सूफ़ी कव्वाली', line1: 'मोहिं ब्रजबासिन', line2: 'सों बनि आई', sub: 'बिहारिन देव • ६-स्वर कव्वाली' },
    'ya-sanwre-jai-radhe-dadra': { badge: '१२८ BPM • दादरा मंडली', line1: 'या साँवरे सों मैं', line2: 'प्रीति लगाई', sub: 'नारायण स्वामी • दादरा' },
    'bhajan-mahal-joi-joi-classical-duet': { badge: '११६ BPM • दीपचंदी युगल', line1: 'भजन महल', line2: 'जोई प्यारौ करै', sub: 'ध्रुवदास × हित हरिवंश' },
    'deen-dukh-harani-kavitta-bhavai': { badge: '१३२ BPM • कवित्त भवई', line1: 'दीन दुख हरनी', line2: 'श्री राधे', sub: 'लाल बलबीर • गरबा-भवई' },
    'nandanandan-bansi-bajai-teentaal': { badge: '११४ BPM • द्रुत तीनताल', line1: 'नन्दनन्दन बन', line2: 'बंशी बजाई री', sub: 'नारायण स्वामी • बिहारिन देव' },
    'vrindavan-renu-twin-female-duet': { badge: '१२६ BPM • युगल स्त्री स्वर', line1: 'मेरी तो जीवन मूर', line2: 'वृन्दावन रेनु', sub: 'ललित किशोरी × रसखान' },
    'ashta-rasik-mahamilan-grand-finale': { badge: '१३० BPM • महावृंद समापन', line1: 'अष्ट-रसिक', line2: 'महामिलन समापन', sub: '८ संतों की अमर वाणी' },
    // Album #18: Divya Ashtakam Mahasankalan (Tracks 109..114)
    'shri-yugalashtakam-jiva-goswami-8v': { badge: 'पूर्ण ८ श्लोक • शुद्ध संस्कृत', line1: 'श्री युगलाष्टकम्', line2: 'राधाकृष्णौ गतिर्मम', sub: 'श्री जीव गोस्वामी • १२० BPM' },
    'shri-yamunashtakam-vallabhacharya-8v': { badge: 'पूर्ण ८ श्लोक • शुद्ध संस्कृत', line1: 'नमामि यमुनामहम्', line2: 'श्री यमुनाष्टकम्', sub: 'श्रीमद्वल्लभाचार्य • १२२ BPM' },
    'shri-govindashtakam-adi-shankaracharya-8v': { badge: 'पूर्ण ८ श्लोक • शुद्ध संस्कृत', line1: 'श्री गोविन्दाष्टकम्', line2: 'गोविन्दं परमानन्दम्', sub: 'आदि शंकराचार्य • १२४ BPM' },
    'nimbarka-bilvamangal-mahavani-stotramala': { badge: 'दुर्लभ प्रातःस्मरण स्तोत्रमाला', line1: 'प्रातर्भजामि ×', line2: 'कृष्णकर्णामृतम्', sub: 'निम्बार्काचार्य × बिल्वमंगल' },
    'brahmanda-purana-radha-ashtaka-stotram': { badge: 'पूर्ण राधाष्टक • १२६ BPM', line1: 'राधैवाराध्यते मया', line2: 'श्री राधाष्टकम्', sub: 'ब्रह्माण्ड पुराण • प्रमुख प्रस्तुति' },
    'vanshi-ali-sanatkumar-radha-chalisa-stuti': { badge: 'युगल-समवेत • ११८ BPM', line1: 'राधिके त्वं प्रसीद मे', line2: 'श्री राधा चालीसा', sub: 'सनत्कुमार संहिता × वंशी अलि' },
  };
  if (OVERRIDES[track.slug]) {
    const o = OVERRIDES[track.slug];
    return { badge: o.badge, line1: o.line1, line2: o.line2, headline: `${o.line1} ${o.line2}`, sub: o.sub };
  }
  const hi = cleanDevanagariTitle(track.titleDevanagari || track.title);
  const sub = [track.artist, track.raga ? `राग ${track.raga}` : ''].filter(Boolean).join(' • ');
  return { badge: '🪷 वृन्दावन पावन पद', line1: '', line2: hi, headline: hi, sub };
}

function buildHashtags(deity) {
  const MAP = {
    mehfil: ['#KrishnaGhazal', '#BhaktiShayari', '#Vrindopnishad'],
    shiva: ['#ShivTandav', '#Mahadev', '#Vrindopnishad'],
    ram: ['#ShriRam', '#Ramcharitmanas', '#Vrindopnishad'],
    jagannath: ['#Jagannath', '#AheNeelaSaila', '#Vrindopnishad'],
    holi: ['#BrajHoli', '#RadhaKrishna', '#Vrindopnishad'],
    meera: ['#MeeraBai', '#KrishnaBhajan', '#Vrindopnishad'],
    vatsalya: ['#BalKrishna', '#KrishnaBhajan', '#Vrindopnishad'],
    stuti: ['#SanskritStotram', '#ShrimadBhagavatam', '#Vrindopnishad'],
    radha: ['#RadhaRani', '#Vrindavan', '#Vrindopnishad'],
    krishna: ['#KrishnaBhajan', '#Vrindavan', '#Vrindopnishad'],
  };
  return MAP[deity] || ['#KrishnaBhajan', '#Vrindavan', '#Vrindopnishad'];
}

// Strict Deity-Isolated 500-char Tag Generator (zero cross-deity spam!)
function buildTags(track, albumTitle, deity) {
  const hiTitle = cleanDevanagariTitle(track.titleDevanagari || track.title);
  const enTitle = cleanEnglishTitle(track.title).split('—')[0].split('×')[0].trim();
  const ragaEn = transliterateRaga(track.raga || '');

  const DEITY_BANKS = {
    mehfil: [
      'krishna ghazal', 'bhakti shayari', 'devotional ghazal hindi', 'sufi krishna song', 'radha krishna shayari',
      'peaceful night ghazal', 'soulful hindi ghazal', 'krishna viraha song', 'heart touching krishna bhajan',
      'vrindavan devotional music', 'emotional bhakti song with lyrics', 'late night meditation ghazal',
    ],
    shiva: [
      'shiv tandav stotram', 'shiv tandav stotram with lyrics', 'ravan rachit shiv tandav', 'mahadev bhajan',
      'lord shiva stotram', 'har har mahadev', 'shiv stuti', 'sanskrit shiv stotram', 'powerful shiva mantra',
      'shiva meditation music', 'somwar shiv bhajan', 'mahashivratri song', 'bholenath bhajan',
    ],
    ram: [
      'shri ram bhajan', 'ramcharitmanas bhajan', 'navdha bhakti', 'tulsidas ram bhajan', 'jai shri ram song',
      'ram bhajan with lyrics', 'ayodhya ram bhajan', 'shabari ram bhakti', 'morning ram bhajan',
      'peaceful ram bhajan', 'hindi devotional songs', 'sant bhakti pad',
    ],
    jagannath: [
      'ahe neela saila', 'ahe nila saila with lyrics', 'bhakta salabega', 'lord jagannath bhajan',
      'jagannath puri song', 'jai jagannath bhajan', 'odia jagannath janana', 'rath yatra bhajan',
      'peaceful jagannath song', 'devotional bhajan with lyrics', 'indian classical bhakti',
    ],
    holi: [
      'braj holi bhajan', 'barsana holi song', 'radha krishna holi bhajan', 'vrindavan holi rasiya',
      'fagun holi bhajan', 'krishna holi song with lyrics', 'braj rasiya', 'vrindavan bhajan',
      'radha krishna bhajan', 'hindi bhajan with lyrics', 'banke bihari holi',
    ],
    meera: [
      'meera bai bhajan', 'mirabai pad with lyrics', 'krishna bhajan', 'peaceful krishna bhajan',
      'rajasthani meera bhajan', 'shyam bhajan', 'krishna viraha bhajan', 'night meditation bhajan',
      'hindi devotional bhajan', 'vrindavan krishna bhajan', 'sant meera bai', 'soulful krishna song',
    ],
    vatsalya: [
      'bal krishna bhajan', 'morning krishna bhajan', 'laddu gopal bhajan', 'maiya yashoda krishna',
      'prabhati krishna bhajan', 'krishna bhajan with lyrics', 'vrindavan bhajan', 'surdas bhajan',
      'braj bhasha bhajan', 'subah ka krishna bhajan', 'kanhaiya bhajan', 'peaceful morning bhajan',
    ],
    stuti: [
      'sanskrit stotram with lyrics', 'shrimad bhagavatam stuti', 'krishna stotram', 'sanskrit shloka',
      'vedic chanting', 'morning sanskrit stotra', 'bhagavad gita shloka', 'peaceful sanskrit mantra',
      'govinda damodara stotram', 'bhakti meditation', 'indian classical devotional',
    ],
    radha: [
      'radha rani bhajan', 'shri radha krishna bhajan', 'vrindavan bhajan', 'barsana radha rani',
      'radha kripa kataksh', 'radhavallabh samaj gayan', 'nidhivan bhajan', 'braj rasik padavali',
      'hit chaurasi', 'swami haridas kelimal', 'radha naam sankirtan', 'peaceful radha bhajan',
    ],
    krishna: [
      'krishna bhajan', 'krishna bhajan with lyrics', 'vrindavan bhajan', 'radha krishna bhajan',
      'peaceful krishna bhajan', 'braj bhasha bhajan', 'surdas pad', 'raskhan savaiya',
      'sandhya aarti vrindavan', 'hindi devotional songs', 'meditation bhajan', 'banke bihari bhajan',
    ],
  };

  const raw = [
    hiTitle,
    enTitle,
    `${enTitle} with lyrics`,
    `${hiTitle} lyrics`,
    'Vrindopnishad',
    'वृन्दोपनिषद्',
    ragaEn ? `Raag ${ragaEn}` : '',
    track.raga ? `राग ${track.raga}` : '',
    track.artist ? String(track.artist).split('·')[0].trim() : '',
    ...(DEITY_BANKS[deity] || DEITY_BANKS.krishna),
    albumTitle ? cleanEnglishTitle(albumTitle) : '',
    'bhav vrindopnishad',
  ].map((s) => String(s || '').trim()).filter(Boolean);

  const seen = new Set();
  const kept = [];
  let len = 0;
  for (const tag of raw) {
    const k = tag.toLowerCase();
    if (seen.has(k)) continue;
    const addLen = tag.length + (kept.length ? 2 : 0);
    if (len + addLen > 450) break;
    seen.add(k);
    kept.push(tag);
    len += addLen;
  }
  return kept;
}

function buildChapters(track, timingObj, totalDurationSec) {
  const chapters = [{ time: '00:00', label: 'वृन्दोपनिषद् (Vrindopnishad Intro)' }];
  const cues = timingObj?.cues || [];
  if (cues.length === 0) {
    chapters.push({ time: '00:03', label: cleanDevanagariTitle(track.titleDevanagari || track.title) });
    chapters.push({ time: fmtChapter(Math.max(15, totalDurationSec - 6)), label: 'Outro — bhav.vrindopnishad.in' });
    return chapters;
  }

  const firstStart = AUDIO_START_OFFSET + Number(cues[0].startSec || 0);
  if (firstStart >= 12) {
    chapters.push({ time: '00:03', label: 'मंगल आलाप (Instrumental Prelude)' });
  }
  let lastAdded = firstStart >= 12 ? 3 : 0;
  for (const c of cues) {
    const t = AUDIO_START_OFFSET + Number(c.startSec || 0);
    if (t < 10 || t > totalDurationSec - 15) continue;
    if (t - lastAdded >= 30) {
      const rawSnip = String(c.devanagari || '').replace(/\s+/g, ' ').trim();
      const snippet = rawSnip.length <= 44 ? rawSnip : rawSnip.slice(0, 44).replace(/\s+\S*$/, '').trim();
      chapters.push({ time: fmtChapter(t), label: snippet });
      lastAdded = t;
      if (chapters.length >= 6) break;
    }
  }
  chapters.push({ time: fmtChapter(Math.max(lastAdded + 12, totalDurationSec - 6)), label: 'Outro — bhav.vrindopnishad.in' });
  return chapters;
}

function buildPinnedComment(track, deity, nextTrack) {
  const hi = cleanDevanagariTitle(track.titleDevanagari || track.title);
  const greetings = {
    shiva: 'हर हर महादेव 🔱🙏',
    ram: 'जय श्री सीताराम 🏹🙏',
    jagannath: 'जय जगन्नाथ महाप्रभु 🪷🙏',
    radha: 'जय जय श्री राधे 🌸🙏',
    holi: 'जय श्री राधे! ब्रज होली की मंगल शुभकामनाएँ 🎨🌸',
    meera: 'जय श्री कृष्ण 🪈💛',
    vatsalya: 'जय श्री बालकृष्ण लाल 💛🦚',
    stuti: 'ॐ नमो भगवते वासुदेवाय 🪷🙏',
    krishna: 'राधे राधे 🙏🪷',
  };
  const g = greetings[deity] || 'राधे राधे 🙏🪷';
  const nextLine = nextTrack ? `\n\n🎵 अगला प्रीमियर (Next Premiere): ${cleanDevanagariTitle(nextTrack.titleDevanagari || nextTrack.title)}` : '';
  return `${g}\n\n"${hi}" का पूरा शुद्ध देवनागरी पाठ, शब्दार्थ और भावार्थ बिना किसी विज्ञापन के यहाँ पढ़ें व सुनें:\n🌐 https://bhav.vrindopnishad.in\n\nआप किस शहर से यह पावन भजन सुन रहे हैं? कमेंट में "${g.split(' ')[0]} ${g.split(' ')[1] || ''}" अवश्य लिखें 💛${nextLine}`;
}

function buildLiveChatWelcome(track, deity) {
  const hi = cleanDevanagariTitle(track.titleDevanagari || track.title);
  const call = deity === 'shiva' ? 'हर हर महादेव 🔱' : deity === 'ram' ? 'जय श्री राम 🏹' : deity === 'jagannath' ? 'जय जगन्नाथ 🪷' : 'जय श्री राधे 🌸';
  return `${call} वृन्दोपनिषद् के इस पावन संगीत प्रीमियर में आप सभी का हृदय से स्वागत है! 🙏 आज हम साथ मिलकर "${hi}" का श्रवण करेंगे। पूरा देवनागरी पाठ व भावार्थ: https://bhav.vrindopnishad.in`;
}

function buildSeoParagraph(track, deity, ragaEn) {
  const hi = cleanDevanagariTitle(track.titleDevanagari || track.title);
  const en = cleanEnglishTitle(track.title).split('—')[0].trim();
  const by = track.artist || 'प्राचीन रसिक परम्परा';
  const ragaText = ragaEn ? ` composed in classical Raag ${ragaEn}` : '';
  const intentMap = {
    mehfil: 'Let your heart rest in this soulful devotional ghazal & shayari — blending poetic Hindi-Urdu longing with pure Vrindavan surrender for late-night peace and reflection.',
    shiva: 'Experience the sacred Sanskrit vibration of Lord Shiva devotion — ideal for morning meditation, Pradosh, Somwar puja, and deep inner strength.',
    ram: 'Immerse yourself in the timeless devotion of Shri Ram and Goswami Tulsidas — ideal for daily prayer, peace of mind, and Ram Bhakti satsang.',
    jagannath: 'Feel the heartfelt surrender of Bhakta Salabega to Lord Jagannath of Puri — crafted for serene prayer and devotional listening.',
    holi: 'Celebrate the divine colors of Barsana and Vrindavan with authentic Braj Bhasha Holi & Rasiya pads synced word-by-word in Devanagari.',
    meera: 'Rest in the pure devotional longing of Sant Meera Bai — ideal for quiet evening dhyan, stress relief, and soulful Krishna remembrance.',
    vatsalya: 'Begin your day with the tender Bal Krishna Vatsalya leelas of Vrindavan and Gokul — ideal for morning Prabhati and Laddu Gopal seva.',
    stuti: 'Listen and recite canonical Sanskrit stotras from Shrimad Bhagavatam & sacred Puranas with crystal-clear synchronized Devanagari captions.',
    radha: 'Enter the serene nikunj devotion of Shri Radha Rani & Vrindavan Rasik Acharyas — authentic Braj Padavali presented with synced lyrics.',
    krishna: 'Discover authentic Braj Bhasha Krishna Bhajans and Vrindavan Samaj Gayan presented with synchronized Devanagari lyrics for peaceful daily listening.',
  };
  return `Experience "${hi}" (${en})${ragaText}, rooted in ${by}. ${intentMap[deity] || intentMap.krishna}`;
}

function buildDescription(track, album, deity, chapters, hashtags, nextTrack) {
  const hi = cleanDevanagariTitle(track.titleDevanagari || track.title);
  const en = cleanEnglishTitle(track.title);
  const ragaEn = transliterateRaga(track.raga || '');
  const lyricsPreview = (track.lyricsDevanagari || []).slice(0, 8).join('\n');
  const chapterLines = chapters.map((c) => `${c.time} — ${c.label}`).join('\n');
  const readUrl = 'https://bhav.vrindopnishad.in';
  const seoIntro = buildSeoParagraph(track, deity, ragaEn);

  const lines = [
    `${hi} (${en}) with Synced Devanagari Lyrics — ${track.deityTheme || 'वृन्दावन भक्ति पद'}।`,
    `📖 Read complete scripture, Bhavarth & listen ad-free: ${readUrl}`,
    '',
    '━━━━━━━━━━━━━━━━━━━━━━',
    '✨ भाव एवं परिचय | About This Sacred Track',
    seoIntro,
    '',
    '🪷 रचना विवरण | Track Credits',
    `• रचना (Composition): ${track.titleDevanagari || hi}`,
    `• संत / परम्परा (Tradition): ${track.artist || 'वृन्दोपनिषद् संकलित'}`,
    track.raga ? `• राग (Raga): ${track.raga} (Raag ${ragaEn})` : null,
    track.taal ? `• ताल (Taal): ${track.taal}` : null,
    album ? `• संग्रह (Album / Playlist): ${album.titleDevanagari} — ${album.title}` : null,
    `• भाषा (Language): ${track.language || 'Braj Bhasha / Hindi / Sanskrit'}`,
    '',
    '⏱️ Chapters (Key Moments)',
    chapterLines,
    '',
    '📜 पावन पद / श्लोक (Sacred Lyrics)',
    lyricsPreview,
    '',
    nextTrack ? `🎵 Watch Next Premiere: ${cleanDevanagariTitle(nextTrack.titleDevanagari || nextTrack.title)} (Subscribe & turn on 🔔)` : null,
    `🌐 Vrindopnishad Sacred Library & Bhav Reader: ${readUrl}`,
    `🗺️ Braj 84 Kos Yatra & Parikrama Guide: https://path.vrindopnishad.in`,
    '📩 Sacred Collaborations & Inquiries: connect@vrindopnishad.in',
    '',
    '🔔 Disclosure & Rights: Original Vrindopnishad Naad Studio production featuring AI-assisted devotional studio vocals set to canonical sacred texts. Curated independently for serene reading, meditation, and authentic Braj & Sanskrit preservation.',
    '',
    hashtags.join(' '),
  ];

  return lines.filter((l) => l !== null).join('\n');
}

function csvEsc(v) {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function buildChannelSeoPack(albums) {
  const channelKeywords = [
    'Vaani', 'Vrindopnishad Vaani', 'वृन्दोपनिषद् वाणी', 'Vrindopnishad', 'वृन्दोपनिषद्',
    'Vrindavan bhajan', 'Radha Krishna bhajan', 'Krishna bhajan with lyrics', 'Radha Kripa Kataksh',
    'Shiv Tandav Stotram', 'Meera Bai bhajan', 'Surdas pad', 'Braj Bhasha bhajan', 'Samaj Gayan Vrindavan',
    'Shrimad Bhagavatam stuti', 'Ramcharitmanas bhajan', 'morning Krishna bhajan', 'sandhya aarti Vrindavan',
    'peaceful devotional music', 'Sanskrit stotram with lyrics', 'Braj Rasik Padavali', 'Banke Bihari bhajan',
  ].join(', ');

  const channelBio = [
    'राधे राधे 🙏🪷 वाणी — वृन्दोपनिषद् (Vaani by Vrindopnishad) में आपका स्वागत है।',
    '',
    'Vaani is the official devotional music & sacred Naad channel of Vrindopnishad — dedicated to authentic Braj Bhasha Rasik Padavali, Sanskrit Stotras, Shrimad Bhagavatam Stutis, Meera Bai & Surdas Pads, Ramcharitmanas Bhakti, and serene Indian classical raga-based bhajans, presented with accurate vocal-synced Devanagari lyrics.',
    '',
    '✨ What you will find here:',
    '• Morning Prabhati & Bal Krishna Vatsalya Bhajans (प्रातःकालीन भजन)',
    '• Evening Sandhya Aarti & Peaceful Raag Dhyan (सन्ध्या आरती एवं ध्यान)',
    '• Authentic Sanskrit Stotras (Shiv Tandav, Radha Kripa Kataksh, Bhishma/Kunti/Damodara Stuti)',
    '• Rare Vrindavan Samaj Gayan (Swami Haridas Kelimal, Hit Chaurasi, Hariram Vyas)',
    '',
    '📖 Read complete scriptures & word-by-word Bhavarth ad-free: https://bhav.vrindopnishad.in',
    '🗺️ Braj 84 Kos Yatra & Dham Guide: https://path.vrindopnishad.in',
    '📩 Contact: connect@vrindopnishad.in',
  ].join('\n');

  const playlists = albums.map((a, idx) => ({
    index: idx + 1,
    id: a.id,
    title: `${a.titleDevanagari} | ${a.title} — Vrindopnishad`,
    description: `${a.subtitle || a.title} — Complete synchronized Devanagari lyric videos from the ${a.title} collection by Vrindopnishad. Read the complete sacred texts & Bhavarth at https://bhav.vrindopnishad.in`,
  }));

  return { channelKeywords, channelBio, playlists };
}

function htmlEsc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildInteractiveDashboard(rows, channelSeo) {
  const ordered = [...rows].sort((a, b) => a.launchOrder - b.launchOrder);
  const payload = JSON.stringify({ channelSeo, videos: ordered }).replace(/<\//g, '<\\/');
  return `<!doctype html>
<html lang="hi">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>वृन्दोपनिषद् — YouTube 55-Premiere Launch & SEO Cockpit</title>
<style>
  :root{
    --bg:#FAF6EE;--card:#FFFFFF;--border:#E8DEC8;--ink:#1C140D;--muted:#6B5B4A;
    --accent:#B45309;--accent-bg:#FEF3C7;--ok:#15803D;--ok-bg:#DCFCE7;--warn:#B91C1C;--warn-bg:#FEE2E2;
  }
  *{box-sizing:border-box;}
  body{margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','Noto Sans Devanagari',sans-serif;background:var(--bg);color:var(--ink);line-height:1.5;}
  header{position:sticky;top:0;z-index:20;background:#FFFDF9;border-bottom:1px solid var(--border);padding:14px 22px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;}
  .h-title{font-size:19px;font-weight:800;display:flex;align-items:center;gap:10px;}
  .pill{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:999px;font-size:12px;font-weight:700;background:var(--accent-bg);color:#92400E;}
  .pill.ok{background:var(--ok-bg);color:var(--ok);}
  .pill.warn{background:var(--warn-bg);color:var(--warn);}
  .controls{display:flex;flex-wrap:wrap;gap:8px;align-items:center;}
  input,select{padding:8px 12px;border:1px solid var(--border);border-radius:10px;background:#FFF;font-size:13px;color:var(--ink);}
  .tab-bar{display:flex;gap:8px;padding:12px 22px 0;}
  .tab-btn{border:1px solid var(--border);background:#FFFDF9;padding:8px 16px;border-radius:999px;font-weight:700;font-size:13px;cursor:pointer;color:var(--muted);}
  .tab-btn.active{background:var(--ink);color:#FFF;border-color:var(--ink);}
  main{max-width:1320px;margin:0 auto;padding:18px 22px 60px;}
  .grid{display:grid;grid-template-columns:1fr;gap:16px;}
  .card{background:var(--card);border:1px solid var(--border);border-radius:18px;padding:16px;display:grid;grid-template-columns:320px 1fr;gap:18px;}
  .card.done{border-color:#86EFAC;background:#F9FEFA;}
  @media(max-width:860px){.card{grid-template-columns:1fr;}}
  .thumb-col img{width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:12px;border:1px solid var(--border);display:block;}
  .meta-row{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;align-items:center;}
  .file-box{margin-top:10px;padding:10px;background:#FAF6EE;border-radius:10px;font-size:12px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;word-break:break-all;}
  .file-box div{margin:3px 0;}
  .field{margin-bottom:10px;}
  .field-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;font-size:12px;font-weight:700;color:var(--muted);}
  .copy-btn{border:1px solid var(--border);background:#FFFDF9;color:var(--ink);padding:5px 12px;border-radius:999px;font-size:12px;font-weight:700;cursor:pointer;}
  .copy-btn.primary{background:var(--ink);color:#FFF;border-color:var(--ink);}
  .copy-btn.copied{background:var(--ok);color:#FFF;border-color:var(--ok);}
  .box{background:#FAF6EE;border:1px solid var(--border);border-radius:10px;padding:9px 12px;font-size:13px;white-space:pre-wrap;word-break:break-word;max-height:130px;overflow:auto;}
  .box.title-box{font-size:15px;font-weight:700;max-height:none;background:#FFFBEB;border-color:#FDE68A;}
  .check-btn{margin-top:10px;width:100%;padding:9px 12px;border-radius:10px;border:1px solid var(--border);background:#FFF;font-weight:700;font-size:13px;cursor:pointer;}
  .check-btn.done{background:var(--ok);color:#FFF;border-color:var(--ok);}
  .setup-card{background:#FFF;border:1px solid var(--border);border-radius:18px;padding:18px;margin-bottom:16px;}
  .pl-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(360px,1fr));gap:12px;}
</style>
</head>
<body>
<header>
  <div class="h-title">🪷 वृन्दोपनिषद् — YouTube Premiere Launch Cockpit <span id="progPill" class="pill ok">0 / 55 Scheduled</span></div>
  <div class="controls">
    <input id="q" type="search" placeholder="Search bhajan / raga / slug..." />
    <select id="weekSel"><option value="all">All Weeks (Launch Order)</option></select>
    <select id="statusSel">
      <option value="all">All Status</option>
      <option value="todo">Not Yet Scheduled</option>
      <option value="done">Scheduled ✓</option>
    </select>
  </div>
</header>
<div class="tab-bar">
  <button class="tab-btn active" data-tab="videos">🎬 55 Premieres (Copy-Paste Order)</button>
  <button class="tab-btn" data-tab="channel">🏛️ One-Time Channel SEO & 10 Playlists</button>
</div>
<main>
  <section id="videosView" class="grid"></section>
  <section id="channelView" style="display:none;"></section>
</main>
<script>
const DATA = ${payload};
const STORE_KEY = 'vrind_yt_scheduled_v1';
let scheduled = new Set(JSON.parse(localStorage.getItem(STORE_KEY) || '[]'));

function saveState(){ localStorage.setItem(STORE_KEY, JSON.stringify([...scheduled])); updateProgress(); }
function updateProgress(){ document.getElementById('progPill').textContent = scheduled.size + ' / ' + DATA.videos.length + ' Scheduled'; }

async function copyText(text, btn){
  try { await navigator.clipboard.writeText(text); }
  catch {
    const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
  }
  const orig = btn.textContent;
  btn.textContent = 'Copied ✓';
  btn.classList.add('copied');
  setTimeout(() => { btn.textContent = orig; btn.classList.remove('copied'); }, 1400);
}

const weeks = [...new Set(DATA.videos.map(v => v.premiereWeek))];
const weekSel = document.getElementById('weekSel');
weeks.forEach(w => { const o = document.createElement('option'); o.value = w; o.textContent = w; weekSel.appendChild(o); });

function esc(s){ return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }

function renderVideos(){
  const q = document.getElementById('q').value.trim().toLowerCase();
  const wk = weekSel.value;
  const st = document.getElementById('statusSel').value;
  const host = document.getElementById('videosView');
  const list = DATA.videos.filter(v => {
    if (wk !== 'all' && v.premiereWeek !== wk) return false;
    const isDone = scheduled.has(v.slug);
    if (st === 'todo' && isDone) return false;
    if (st === 'done' && !isDone) return false;
    if (q && !(v.youtubeTitle + ' ' + v.slug + ' ' + v.playlist + ' ' + v.tags.join(' ')).toLowerCase().includes(q)) return false;
    return true;
  });

  host.innerHTML = '';
  for (const v of list) {
    const isDone = scheduled.has(v.slug);
    const el = document.createElement('article');
    el.className = 'card' + (isDone ? ' done' : '');
    const tagsStr = v.tags.join(', ');
    el.innerHTML = \`
      <div class="thumb-col">
        <img src="\${esc(v.posterFile)}" alt="\${esc(v.youtubeTitle)}" loading="lazy" />
        <div class="meta-row">
          <span class="pill">Launch #\${String(v.launchOrder).padStart(2,'0')} · \${esc(v.premiereWeek)}</span>
          <span class="pill \${v.mp4Ready ? 'ok' : 'warn'}">\${v.mp4Ready ? 'MP4 Ready ✓' : 'Render Pending'}</span>
        </div>
        <div class="meta-row">
          <span class="pill">📅 \${esc(v.premiereDate)} · \${esc(v.premiereShortTime)}</span>
        </div>
        <div class="file-box">
          <div><b>MP4:</b> \${esc(v.videoFile)}</div>
          <div><b>Poster:</b> \${esc(v.posterFile)}</div>
          <div><b>SRT:</b> \${esc(v.srtFile)}</div>
          <div><b>Playlist:</b> \${esc(v.playlist)}</div>
          <div><b>Studio:</b> Music · Hindi · Altered Content: \${v.alteredContentDisclosure ? 'Yes' : 'No'} · Not for Kids</div>
        </div>
        <button class="check-btn \${isDone ? 'done' : ''}" data-toggle="\${esc(v.slug)}">\${isDone ? '✓ Scheduled on YouTube' : 'Mark as Scheduled'}</button>
      </div>
      <div class="copy-col">
        <div class="field">
          <div class="field-head">
            <span>TITLE (\${v.youtubeTitleLength}/100)</span>
            <button class="copy-btn primary" data-copy="title">Copy Title</button>
          </div>
          <div class="box title-box">\${esc(v.youtubeTitle)}</div>
        </div>
        <div class="field">
          <div class="field-head">
            <span>DESCRIPTION (SEO + Whisper Chapters + Lyrics + Backlinks + Top-3 Hashtags)</span>
            <button class="copy-btn primary" data-copy="desc">Copy Description</button>
          </div>
          <div class="box">\${esc(v.description)}</div>
        </div>
        <div class="field">
          <div class="field-head">
            <span>TAGS (\${v.tagsCharCount}/500 — Paste directly into YouTube Tags box)</span>
            <button class="copy-btn primary" data-copy="tags">Copy Tags</button>
          </div>
          <div class="box">\${esc(tagsStr)}</div>
        </div>
        <div class="field" style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <div>
            <div class="field-head">
              <span>PINNED FIRST COMMENT</span>
              <button class="copy-btn" data-copy="pin">Copy Comment</button>
            </div>
            <div class="box">\${esc(v.pinnedComment)}</div>
          </div>
          <div>
            <div class="field-head">
              <span>PREMIERE LIVE-CHAT WELCOME</span>
              <button class="copy-btn" data-copy="chat">Copy Welcome</button>
            </div>
            <div class="box">\${esc(v.premiereLiveChat)}</div>
          </div>
        </div>
      </div>
    \`;
    el.querySelector('[data-copy="title"]').onclick = (e) => copyText(v.youtubeTitle, e.target);
    el.querySelector('[data-copy="desc"]').onclick = (e) => copyText(v.description, e.target);
    el.querySelector('[data-copy="tags"]').onclick = (e) => copyText(tagsStr, e.target);
    el.querySelector('[data-copy="pin"]').onclick = (e) => copyText(v.pinnedComment, e.target);
    el.querySelector('[data-copy="chat"]').onclick = (e) => copyText(v.premiereLiveChat, e.target);
    el.querySelector('[data-toggle]').onclick = () => {
      if (scheduled.has(v.slug)) scheduled.delete(v.slug); else scheduled.add(v.slug);
      saveState(); renderVideos();
    };
    host.appendChild(el);
  }
}

function renderChannel(){
  const c = DATA.channelSeo;
  const host = document.getElementById('channelView');
  host.innerHTML = \`
    <div class="setup-card">
      <div class="field">
        <div class="field-head"><span>1. CHANNEL DESCRIPTION (YouTube Studio → Customization → Basic Info)</span><button class="copy-btn primary" id="cpBio">Copy Channel Bio</button></div>
        <div class="box" style="max-height:260px;">\${esc(c.channelBio)}</div>
      </div>
      <div class="field">
        <div class="field-head"><span>2. CHANNEL KEYWORDS (\${c.channelKeywords.length}/500 — YouTube Studio → Settings → Channel → Basic Info)</span><button class="copy-btn primary" id="cpKw">Copy Channel Keywords</button></div>
        <div class="box">\${esc(c.channelKeywords)}</div>
      </div>
    </div>
    <div class="setup-card">
      <div class="field-head" style="margin-bottom:12px;"><span>3. CREATE THESE 10 SEO PLAYLISTS BEFORE SCHEDULING</span></div>
      <div class="pl-grid" id="plGrid"></div>
    </div>
  \`;
  document.getElementById('cpBio').onclick = (e) => copyText(c.channelBio, e.target);
  document.getElementById('cpKw').onclick = (e) => copyText(c.channelKeywords, e.target);
  const plGrid = document.getElementById('plGrid');
  c.playlists.forEach(p => {
    const d = document.createElement('div');
    d.className = 'setup-card';
    d.style.marginBottom = '0';
    d.innerHTML = \`
      <div class="field-head"><span>Playlist #\${p.index} Title</span><button class="copy-btn primary" data-t>Copy Title</button></div>
      <div class="box title-box" style="font-size:13px;margin-bottom:8px;">\${esc(p.title)}</div>
      <div class="field-head"><span>Playlist Description</span><button class="copy-btn" data-d>Copy Desc</button></div>
      <div class="box">\${esc(p.description)}</div>
    \`;
    d.querySelector('[data-t]').onclick = (e) => copyText(p.title, e.target);
    d.querySelector('[data-d]').onclick = (e) => copyText(p.description, e.target);
    plGrid.appendChild(d);
  });
}

document.querySelectorAll('.tab-btn').forEach(b => {
  b.onclick = () => {
    document.querySelectorAll('.tab-btn').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    const isV = b.dataset.tab === 'videos';
    document.getElementById('videosView').style.display = isV ? 'grid' : 'none';
    document.getElementById('channelView').style.display = isV ? 'none' : 'block';
  };
});
['q','weekSel','statusSel'].forEach(id => document.getElementById(id).oninput = renderVideos);
updateProgress(); renderChannel(); renderVideos();
</script>
</body>
</html>`;
}

async function main() {
  const { PUBLISHED_ALBUMS, PUBLISHED_ALBUM_TRACKS } = await import(
    path.join(ROOT, 'src/data/publishedMusicAlbums.ts')
  );
  const albumById = new Map(PUBLISHED_ALBUMS.map((a) => [a.id, a]));
  const trackBySlug = new Map(PUBLISHED_ALBUM_TRACKS.map((t) => [t.slug, t]));

  // Validate PREMIERE_ORDER covers every single track exactly once
  const orderMap = new Map();
  let idx = 0;
  for (const s of PREMIERE_ORDER) {
    if (trackBySlug.has(s) && !orderMap.has(s)) orderMap.set(s, idx++);
  }
  for (const t of PUBLISHED_ALBUM_TRACKS) {
    if (!orderMap.has(t.slug)) orderMap.set(t.slug, idx++);
  }
  const orderedSlugs = [...orderMap.entries()].sort((a, b) => a[1] - b[1]).map(([s]) => s);

  const pendingRenderSet = new Set();

  const rows = [];
  for (let i = 0; i < PUBLISHED_ALBUM_TRACKS.length; i++) {
    const t = PUBLISHED_ALBUM_TRACKS[i];
    const num = String(i + 1).padStart(2, '0');
    const album = albumById.get(t.albumId);
    const deity = classifyDeity(t.slug);
    const launchIdx = orderMap.get(t.slug);
    const nextSlug = orderedSlugs[launchIdx + 1] || null;
    const nextTrack = nextSlug ? trackBySlug.get(nextSlug) : null;

    const recipePath = path.join(RECIPES_DIR, `batch-${num}-${t.slug}.json`);
    const timingPath = path.join(TIMINGS_DIR, `${t.slug}.json`);
    const recipe = fs.existsSync(recipePath) ? JSON.parse(fs.readFileSync(recipePath, 'utf8')) : null;
    const timing = fs.existsSync(timingPath) ? JSON.parse(fs.readFileSync(timingPath, 'utf8')) : null;

    const durationSec = Number(recipe?.specs?.durationSeconds || (t.durationSec || 180) + 8.6);
    const ytTitle = ELITE_TITLES[t.slug] || `${cleanDevanagariTitle(t.titleDevanagari || t.title)} | ${cleanEnglishTitle(t.title)} | वृन्दोपनिषद्`;
    const thumb = buildThumbnailHook(t);
    const hashtags = buildHashtags(deity);
    const tags = buildTags(t, album?.title, deity);
    const chapters = buildChapters(t, timing, durationSec);
    const description = buildDescription(t, album, deity, chapters, hashtags, nextTrack);
    const pinnedComment = buildPinnedComment(t, deity, nextTrack);
    const premiereLiveChat = buildLiveChatWelcome(t, deity);
    const slot = inferPremiereSlot({ slug: t.slug, mood: recipe?.mood || 'prabhat' }, launchIdx);

    const mp4Path = path.join(OUT_DIR, `${num}-${t.slug}.mp4`);
    const mp4Ready = fs.existsSync(mp4Path) && !pendingRenderSet.has(t.slug);

    rows.push({
      num,
      launchOrder: launchIdx + 1,
      premiereWeek: slot.weekLabel,
      premiereDate: slot.dateLabel,
      premiereIsoDate: slot.isoDate,
      premiereTime: slot.timeIST,
      premiereShortTime: slot.shortTime,
      mp4Ready,
      deity,
      slug: t.slug,
      videoFile: `${num}-${t.slug}.mp4`,
      srtFile: `${num}-${t.slug}.srt`,
      posterFile: `posters/${num}-${t.slug}.jpg`,
      playlist: album ? `${album.titleDevanagari} | ${album.title} — Vrindopnishad` : 'Vrindopnishad Devotional',
      mood: recipe?.mood || 'prabhat',
      heroImage: recipe?.scenes?.[1]?.image?.path || '',
      textSide: recipe?.scenes?.[1]?.textRegion?.side || 'left',
      textTone: recipe?.scenes?.[1]?.textTone || 'light',
      youtubeTitle: ytTitle,
      youtubeTitleLength: ytTitle.length,
      thumbnailBadge: thumb.badge,
      thumbnailLine1: thumb.line1,
      thumbnailLine2: thumb.line2,
      thumbnailHeadline: thumb.headline,
      thumbnailSubline: thumb.sub,
      hashtags,
      tags,
      tagsCharCount: tags.join(', ').length,
      category: 'Music',
      language: 'Hindi',
      madeForKids: false,
      alteredContentDisclosure: Boolean(t.containsAiVocals),
      chapters,
      description,
      pinnedComment,
      premiereLiveChat,
      nextPremiereSlug: nextSlug,
    });
  }

  const channelSeo = buildChannelSeoPack(PUBLISHED_ALBUMS);

  // 1. JSON output (preserves track 01..55 array order for poster script compatibility, adds channelSeo + launchOrder)
  const jsonOut = path.join(OUT_DIR, 'youtube-seo-pack.json');
  fs.writeFileSync(
    jsonOut,
    JSON.stringify({ generatedAt: new Date().toISOString(), count: rows.length, channelSeo, videos: rows }, null, 2),
    'utf8'
  );

  // 2. CSV output (sorted in exact Premiere Launch Order #01 -> #55!)
  const ordered = [...rows].sort((a, b) => a.launchOrder - b.launchOrder);
  const csvHeader = [
    'Launch #', 'Week', 'Premiere Date (IST)', 'Time (IST)', 'MP4 Ready', 'Video File', 'Poster File', 'SRT File',
    'Playlist', 'YouTube Title', 'Title Len', 'Hashtags', 'Tags (<=500ch)', 'AI Disclosure', 'Pinned Comment',
    'Premiere Live Chat', 'Description',
  ];
  const csvLines = [
    csvHeader.join(','),
    ...ordered.map((r) =>
      [
        String(r.launchOrder).padStart(2, '0'),
        r.premiereWeek,
        r.premiereDate,
        r.premiereShortTime,
        r.mp4Ready ? 'Yes' : 'Pending Render',
        r.videoFile,
        r.posterFile,
        r.srtFile,
        r.playlist,
        r.youtubeTitle,
        r.youtubeTitleLength,
        r.hashtags.join(' '),
        r.tags.join(', '),
        r.alteredContentDisclosure ? 'Yes (Altered/Synthetic)' : 'No',
        r.pinnedComment,
        r.premiereLiveChat,
        r.description,
      ].map(csvEsc).join(',')
    ),
  ];
  const csvOut = path.join(OUT_DIR, 'youtube-seo-pack.csv');
  fs.writeFileSync(csvOut, csvLines.join('\n'), 'utf8');

  // 3. Complete Copy-Paste Markdown Launch Pack (ordered by Launch #01 -> #55!)
  const md = [
    '# वृन्दोपनिषद् (Vrindopnishad) — Independent YouTube 55-Premiere Launch & Elite SEO Kit',
    '',
    '> **Fastest way to upload:** Open `scratch/production-videos/youtube-launch-dashboard.html` in Safari/Chrome for **1-click Copy buttons**, poster thumbnails, and a live Premiere schedule checklist — or copy directly from this file below.',
    '',
    '## Step 0: One-Time Channel SEO Setup (Do This BEFORE Scheduling Premiere #1)',
    '- **Category Default:** `Music` · **Video Language:** `Hindi` · **Audience:** `No, not made for kids`',
    '- **Altered/Synthetic Content:** Check **`Yes`** (safe for YouTube monetization & policies on AI-assisted vocals)',
    '- **Subtitles:** Always upload the matching `.srt` file under **Subtitles → Hindi** — YouTube indexes every Devanagari word for Search!',
    '- **Premiere Settings:** Turn on **Set as Premiere** (2-min standard countdown) + add **End Screen** pointing to the next video/playlist.',
    '',
    '### Channel Description (About Tab)',
    '```text',
    channelSeo.channelBio,
    '```',
    '',
    `### Channel Keywords (${channelSeo.channelKeywords.length}/500 — Settings → Channel → Basic Info)`,
    '```text',
    channelSeo.channelKeywords,
    '```',
    '',
    '### Create These 10 SEO Playlists First',
    ...channelSeo.playlists.flatMap((p) => [
      `${p.index}. **Title:** \`${p.title}\``,
      `   **Description:** ${p.description}`,
    ]),
    '',
    '---',
    '',
    '## Master Premiere Launch Calendar (Launch #01 → #55)',
    '| Launch | Date (IST) | Time | Status | MP4 | YouTube Title | Ch |',
    '| :-: | :--- | :--- | :-: | :--- | :--- | :-: |',
    ...ordered.map(
      (r) =>
        `| **#${String(r.launchOrder).padStart(2, '0')}** | ${r.premiereDate} | ${r.premiereShortTime} | ${r.mp4Ready ? '✅' : '⏳'} | \`${r.videoFile}\` | ${r.youtubeTitle} | ${r.youtubeTitleLength} |`
    ),
    '',
    '---',
    '',
    ...ordered.flatMap((r) => [
      `## Launch #${String(r.launchOrder).padStart(2, '0')} — ${r.premiereDate} (${r.premiereShortTime}) · ${r.thumbnailHeadline}`,
      `- **Files:** Video \`scratch/production-videos/${r.videoFile}\` · Poster \`scratch/production-videos/${r.posterFile}\` · SRT \`scratch/production-videos/${r.srtFile}\``,
      `- **Schedule:** **${r.premiereDate} at ${r.premiereTime}** *(Set as Premiere ✓)*`,
      `- **Playlist:** \`${r.playlist}\``,
      `- **Studio Settings:** Category \`Music\` · Language \`Hindi\` · Altered Content \`${r.alteredContentDisclosure ? 'Yes' : 'No'}\` · Made for Kids \`No\``,
      `- **YouTube Title (${r.youtubeTitleLength}/100):**`,
      '```text',
      r.youtubeTitle,
      '```',
      `- **Tags (${r.tagsCharCount}/500):**`,
      '```text',
      r.tags.join(', '),
      '```',
      '- **Description:**',
      '```text',
      r.description,
      '```',
      '- **Pinned First Comment (Post right after scheduling):**',
      '```text',
      r.pinnedComment,
      '```',
      '- **Premiere Live-Chat Welcome:**',
      '```text',
      r.premiereLiveChat,
      '```',
      '',
    ]),
  ].join('\n');

  const mdOut = path.join(OUT_DIR, 'youtube-seo-pack.md');
  fs.writeFileSync(mdOut, md, 'utf8');

  // 4. Interactive 1-Click Copy-Paste HTML Launch Cockpit
  const htmlOut = path.join(OUT_DIR, 'youtube-launch-dashboard.html');
  fs.writeFileSync(htmlOut, buildInteractiveDashboard(rows, channelSeo), 'utf8');

  // Strict SEO QA Assertions
  const overTitle = rows.filter((r) => r.youtubeTitleLength > 100 || /\([^)]*$/.test(r.youtubeTitle));
  const overTags = rows.filter((r) => r.tagsCharCount > 500);
  const crossDeityLeaks = rows.filter((r) => {
    const t = r.tags.join(', ').toLowerCase();
    if (r.deity === 'shiva' && (t.includes('radha') || t.includes('krishna'))) return true;
    if (r.deity === 'ram' && (t.includes('radha') || t.includes('krishna'))) return true;
    if (r.deity === 'jagannath' && (t.includes('radha') || t.includes('krishna'))) return true;
    return false;
  });

  console.log('ELITE_YOUTUBE_LAUNCH_KIT_OK:', {
    count: rows.length,
    maxTitleLen: Math.max(...rows.map((r) => r.youtubeTitleLength)),
    maxTagsLen: Math.max(...rows.map((r) => r.tagsCharCount)),
    overTitleCount: overTitle.length,
    overTagsCount: overTags.length,
    crossDeityLeaks: crossDeityLeaks.map((x) => x.slug),
    mp4ReadyCount: rows.filter((r) => r.mp4Ready).length,
    files: { htmlOut, mdOut, csvOut, jsonOut },
  });
  if (overTitle.length || overTags.length || crossDeityLeaks.length) {
    console.error('SEO_QA_FAILED:', { overTitle, overTags, crossDeityLeaks });
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
