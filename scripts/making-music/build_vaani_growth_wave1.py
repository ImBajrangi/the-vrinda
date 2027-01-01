#!/usr/bin/env python3
"""
Vaani Growth Wave 1 — Seamless Long-Loop Watch-Time Engine (6 Flagship Videos, ~175 min total).

Produces:
  01_Radhavallabh_Harivansh_10m_MIDROLL.mp4  (~10:22, RDGM × Hita Ambrish Ji, AI=No, 1..5 cycles)
  02_Akhand_Radha_Naam_Mahakirtan_30m.mp4    (~30:00, 8 unique Radha Naam tracks + chapters)
  03_Braj_Holi_Nonstop_Jukebox_39m.mp4       (~39:15, 12 unique Holi/Rasiya tracks + chapters)
  04_Radha_Kripa_Kataksh_4x_Cycles_12m.mp4   (~11:32, 4 cycles + chapters)
  05_Divya_Ashtakam_Complete_23m.mp4         (~22:40, 6 Sanskrit Ashtakams & Stotras + chapters)
  06_Radhavallabh_Harivansh_1Hr_Akhand.mp4   (~62:00, 1-hour nonstop sankirtan via concat -c copy!)

Pipeline order:
  Step A (`--prep`): writes _work/overlay_specs.json + builds all seamless audio masters (-14 LUFS / <= -1.2 dBTP)
                     + computes exact measured chapter timestamps for YouTube descriptions.
  Step B (`node render_vaani_wave1_art.mjs`): renders 6 Real-Darshan thumbnails, all transparent PNG overlays,
                     and 4 Community wallpaper carousels.
  Step C (`--render`): encodes all 6 1080p BT.709 H.264 MP4s using Apple VideoToolbox hardware encoder
                     (`h264_videotoolbox`), subtle organic Ken Burns breathing, soft cross-dissolves,
                     temporal anti-banding dither (`noise=alls=2:allf=t`), and writes VAANI_WAVE1_SEO_MANIFEST.json.
"""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path("/Users/sakhi/Code/vrindopnisad")
ASSETS = ROOT / "scratch/making-music/assets"
BG = ASSETS / "backgrounds"
PIN_BG = BG / "pinterest"
FLICKR = ASSETS / "flickr-premanand/photos"
PIN_RK = ASSETS / "pinterest-deities/radha_krishna"
PIN_K = ASSETS / "pinterest-deities/krishna"

OUT = Path("/Users/sakhi/Downloads/VAANI_GROWTH_WAVE_1")
VID_DIR = OUT / "01_Long_Loop_Flagships"
WORK = OUT / "_work"
OV_DIR = WORK / "overlays"
AUD_DIR = WORK / "audio"
SEG_DIR = WORK / "segs"

for d in (VID_DIR, WORK, OV_DIR, AUD_DIR, SEG_DIR):
    d.mkdir(parents=True, exist_ok=True)

XFADE_AUDIO = 2.5  # seconds sinusoidal crossfade


def ffprobe_dur(p: Path) -> float:
    out = subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(p)]
    ).decode().strip()
    return float(out)


def fmt_ts(sec: float) -> str:
    s = max(0, int(round(sec)))
    h, r = divmod(s, 3600)
    m, s = divmod(r, 60)
    return f"{h}:{m:02d}:{s:02d}" if h else f"{m:02d}:{s:02d}"


def build_videos_spec():
    rv_mp3 = Path("/Users/sakhi/Downloads/जय जय राधावल्लभ श्री हरिवंश नाम संकीर्तन! @RajendraDasjiMaharaj @hitaambrish.mp3")
    rkk_wav = Path("/Users/sakhi/Code/vrindopnisad-release-pack/01_Audio_WAV_44k1_16bit/05_sanskrit-mashups/01_radha-kripa-kataksh.wav")
    pub = ROOT / "public/audio"
    holi_j = Path("/Users/sakhi/Downloads/Batch18_Jugalbandi_Duos/Audio/02_mm-jugalb-004_Holi_Jugalbandi.m4a")

    rv_photos = [
        BG / "bg-radha-vallabh-laal.webp",
        BG / "darshan-hq-07-55537389317.webp",
        BG / "bg-rdgm-1.webp",
        BG / "darshan-hq-10-55613500097.webp",
        BG / "bg-rdgm-2.webp",
        BG / "darshan-hq-12-55692243419.webp",
        PIN_BG / "pin-radhavallabh-mandir-eve.webp",
        FLICKR / "premanand_53562848426_6f4f08.webp",
        FLICKR / "premanand_53562848681_04460d.webp",
        FLICKR / "premanand_53563041078_0e94fa.webp",
    ]
    rk_photos = [
        BG / "darshan-hq-25-55560308220.webp",
        BG / "darshan-hq-23-55346043084.webp",
        BG / "darshan-hq-10-55613500097.webp",
        PIN_RK / "radha_krishna_1148558711233909218_824ff291.webp",
        PIN_RK / "radha_krishna_1148558711233909632_a3771bf0.webp",
        PIN_RK / "radha_krishna_1148558711236991158_d3fde591.webp",
        PIN_RK / "radha_krishna_1129418412832069319_645c6f4d.webp",
        PIN_RK / "radha_krishna_1148558711233909659_5e089950.webp",
        PIN_BG / "pin-keshighat-golden.webp",
        PIN_BG / "pin-radhavallabh-mandir-eve.webp",
    ]
    holi_photos = [
        BG / "bg-radha-vallabh-laal.webp",
        BG / "darshan-hq-25-55560308220.webp",
        BG / "darshan-hq-23-55346043084.webp",
        BG / "darshan-hq-07-55537389317.webp",
        PIN_K / "krishna_1134555331158926963_262f2d7a.webp",
        PIN_K / "krishna_1098104321636593782_22d8caf0.webp",
        PIN_RK / "radha_krishna_1148558711233909218_824ff291.webp",
        PIN_RK / "radha_krishna_1148558711233909620_955e8f14.webp",
        PIN_K / "krishna_1148558711209831092_ee506d75.webp",
        PIN_BG / "pin-keshighat-golden.webp",
        BG / "darshan-hq-12-55692243419.webp",
        BG / "darshan-hq-10-55613500097.webp",
    ]
    asht_photos = [
        PIN_BG / "pin-keshighat-golden.webp",
        PIN_BG / "pin-radhavallabh-mandir-eve.webp",
        BG / "darshan-hq-10-55613500097.webp",
        BG / "darshan-hq-25-55560308220.webp",
        PIN_K / "krishna_1134555331158926963_262f2d7a.webp",
        PIN_RK / "radha_krishna_1148558711233909218_824ff291.webp",
    ]

    return [
        {
            "id": "01_radhavallabh_harivansh_10m",
            "out": VID_DIR / "01_Radhavallabh_Harivansh_Sankirtan_10m_MIDROLL.mp4",
            "thumb": "thumbnails/01_radhavallabh_harivansh_10m.jpg",
            "ai": False,
            "badge": "108 नाम जप · 10 मिनट",
            "title_yt": "Jai Jai Radhavallabh Shri Harivansh | 108 Naam Sankirtan | राजेन्द्रदास जी महाराज × हित अम्बरीष जी",
            "pinned": "सुबह का पहला नाम — अगर मन को शांति मिली हो तो कमेंट में लिखिए 'जय श्री हरिवंश · श्री राधे' 🌸🙏",
            "tracks": [
                (rv_mp3, "चक्र 1 / 5 · श्री हरिवंश संकीर्तन", "जय जय राधावल्लभ श्री हरिवंश नाम संकीर्तन", "पूज्य श्री राजेन्द्रदास जी महाराज × हित अम्बरीष जी"),
                (rv_mp3, "चक्र 2 / 5 · निरंतर नाम स्मरण", "जय जय राधावल्लभ श्री हरिवंश", "शांति एवं गहन भक्ति ध्यान"),
                (rv_mp3, "चक्र 3 / 5 · वृन्दावन भाव धारा", "जय जय राधावल्लभ श्री हरिवंश", "प्रामाणिक सुर श्याम गौशाला संकीर्तन"),
                (rv_mp3, "चक्र 4 / 5 · मन की एकाग्रता", "जय जय राधावल्लभ श्री हरिवंश", "अन्तःकरण की शुद्धि एवं रस भाव"),
                (rv_mp3, "चक्र 5 / 5 · पूर्णता एवं प्रणाम", "जय जय राधावल्लभ श्री हरिवंश", "108 नाम जप पूर्ण · जय श्री राधे"),
            ],
            "photos": rv_photos,
            "tags": "Radhavallabh Shri Harivansh,Jai Jai Radhavallabh,Shri Harivansh Naam Sankirtan,Rajendra Das Ji Maharaj,Hita Ambrish Ji,Premanand Ji Maharaj,Radha Vallabh Lal,Vrindavan Kirtan,108 Naam Jaap,Morning Sankirtan,Peaceful Bhajan,Naam Jaap For Anxiety,Radha Naam Dhun,Shri Hit Harivansh,Vrindopnishad,Vaani,Malook Peeth,Sur Shyam Gaushala,Akhand Sankirtan,Bhajan For Meditation,Spiritual Healing Music,Devotional Chanting",
            "hashtags": "#ShriHarivansh #Radhavallabh #RajendraDasJiMaharaj #HitaAmbrish #PremanandJiMaharaj #NaamSankirtan #Vrindavan #RadhaNaam #MorningBhajan #PeacefulChanting #108Jaap #Vrindopnishad #Vaani #BhaktiMusic #SpiritualPeace",
        },
        {
            "id": "02_akhand_radha_naam_30m",
            "out": VID_DIR / "02_Akhand_Radha_Naam_Mahakirtan_30m.mp4",
            "thumb": "thumbnails/02_akhand_radha_naam_30m.jpg",
            "ai": True,
            "badge": "30 MIN अखण्ड कीर्तन",
            "title_yt": "Akhand Radha Naam Mahakirtan (30 Min) | अखण्ड श्री राधा नाम कीर्तन | Nonstop Peaceful Bhakti Dhun",
            "pinned": "सुबह या संध्या पूजा में चलाएँ — कमेंट में लिखिए 'जय श्री राधे' और बताइए आप कहाँ से सुन रहे हैं 🌸",
            "tracks": [
                (pub / "radha-yugal-naam-mahakirtan/w7-01-radha-naam-ki-tek-mahakirtan.mp3", "01 / 08 · अखण्ड राधा कीर्तन", "हमारैं माई राधा नाम की टेक", "श्री किशोरी अलि एवं श्री रूप माधुरी"),
                (pub / "radha-yugal-naam-mahakirtan/w7-02-shri-radhe-radhe-gaungi-josh.mp3", "02 / 08 · उत्साह संकीर्तन", "श्री राधे राधे गाऊँगी", "तपस्विनी कृष्णा माँ"),
                (pub / "radha-yugal-naam-mahakirtan/w7-03-yugal-naam-mahanad-kirtan.mp3", "03 / 08 · युगल महानाद", "युगल नाम महासंकीर्तन", "पारंपरिक ब्रज मंडल"),
                (pub / "radha-yugal-naam-mahakirtan/w7-04-mohan-radhe-bain-bolen-kirtan.mp3", "04 / 08 · युगल शतक", "मोहन राधे राधे बैन बोलें", "श्री भट्ट देवाचार्य जी"),
                (pub / "radha-yugal-naam-mahakirtan/w7-05-antim-shwas-radha-naam-kirtan.mp3", "05 / 08 · शरणागति भाव", "अन्तिम श्वास — राधा नाम", "श्री अग्रदास जी एवं रूप कुँवरि जी"),
                (pub / "radha-yugal-naam-mahakirtan/w7-06-hare-krishna-radha-raman-mahakirtan.mp3", "06 / 08 · महामंत्र संगम", "हरे कृष्ण × राधा रमण हरि बोल", "गौड़ीय-निम्बार्क संकीर्तन परंपरा"),
                (pub / "radha-yugal-naam-mahakirtan/w7-07-shri-radhe-teri-kripa-drishti-bhaktamali.mp3", "07 / 08 · कृपा प्रार्थना", "श्री राधे तेरी कृपा दृष्टि कब पाऊँ", "श्री भक्तमाली जी"),
                (pub / "radha-yugal-naam-mahakirtan/w7-08-radha-naam-rato-din-rain-roop-madhuri.mp3", "08 / 08 · रूप माधुरी", "श्री राधा नाम रटो दिन रैन", "श्री रूप माधुरी जी"),
            ],
            "photos": rk_photos,
            "tags": "Akhand Radha Naam,Radha Naam Kirtan,30 Min Nonstop Bhajan,Radha Naam Dhun,Yugal Naam Mahasankirtan,Peaceful Radha Bhajan,Morning Puja Bhajan,Radha Krishna Kirtan,Vrindavan Rasik Vani,Hare Krishna Radha Raman,Meditation Bhajan,Calm Anxiety Chanting,Bhakti For Sleep,Radhe Radhe,Shri Radha Rani,Vrindopnishad,Vaani,Rasik Padavali,Nonstop Kirtan Jukebox,Deep Devotion Music,Braj Bhajan",
            "hashtags": "#RadhaNaam #AkhandKirtan #RadheRadhe #NonstopBhajan #30MinBhajan #Vrindavan #RadhaKrishna #MorningBhajan #PeacefulMusic #Meditation #BhaktiDhun #RasikVani #Vrindopnishad #Vaani #SpiritualPeace",
        },
        {
            "id": "03_braj_holi_jukebox_39m",
            "out": VID_DIR / "03_Braj_Holi_Nonstop_Jukebox_39m.mp4",
            "thumb": "thumbnails/03_braj_holi_jukebox_39m.jpg",
            "ai": True,
            "badge": "40 MIN ब्रज होली रसिया",
            "title_yt": "Nonstop Braj Holi & Rasiya Jukebox (39 Min) | आज बिरज में होरी रे रसिया | Barsana Dhamal Songs 2027",
            "pinned": "बरसाना व वृन्दावन की पावन होली का रंग! आपका सबसे प्रिय रसिया कौन सा है? कमेंट में लिखिए 'राधे राधे' 🎨🌸",
            "tracks": [
                (pub / "braj-rasiya-mahadhamal/w8c-04-aaj-biraj-mein-hori-huranga-dhamal.mp3", "01 / 12 · हुरंगा धमाल", "आज बिरज में होरी रे रसिया", "पारंपरिक ब्रज मंडल धमाल"),
                (pub / "albums/braj-ki-hori.mp3", "02 / 12 · सूरदास × रसिया", "ब्रज में हरि होरी मचाई", "महाकवि सूरदास एवं ब्रज रसिया"),
                (holi_j, "03 / 12 · होली जुगलबन्दी", "रंग-अबीर होली जुगलबन्दी", "सूरदास × मीरा बाई युगल भाव"),
                (pub / "braj-rasiya-mahadhamal/w8c-02-fagun-maas-suhayo-dhamal.mp3", "04 / 12 · बरसाना फाग", "फागुन मास सुहायो रसिया", "श्री सरयू सखी जी"),
                (pub / "braj-rasiya-mahadhamal/w8c-01-dekhau-braj-ke-log-dhamal.mp3", "05 / 12 · नवल रसिया", "देखौ ब्रज के लोग नवल रसिया", "श्री किशोरीदास जी"),
                (pub / "braj-rasiya-mahadhamal/w8c-03-ho-rasiya-main-to-saran-tihari-dhamal.mp3", "06 / 12 · शरणागति धमाल", "हो रसिया मैं तो सरन तिहारी", "श्री प्रेम सखी जी"),
                (pub / "braj-rasiya-mahadhamal/w8c-05-shri-giriraj-bas-dhamal.mp3", "07 / 12 · गिरिराज भाव", "श्री गिरिराज बास मैं पाऊँ", "श्री घासीराम जी"),
                (pub / "braj-rasiya-mahadhamal/w8c-06-hum-braj-mandal-ke-rasiya-dhamal.mp3", "08 / 12 · ब्रज मंडल", "हम ब्रज मंडल के रसिया", "भारतेंदु × वृन्दावन दास जी"),
                (pub / "braj-rasiya-mahadhamal/w8c-07-bandho-prem-ki-dor-dhamal.mp3", "09 / 12 · प्रेम डोर", "बंधौ प्रेम की डोर रसिया", "पारंपरिक रसिक संत"),
                (pub / "braj-rasiya-mahadhamal/w8c-08-brajmandal-des-dikhao-rasiya-dhamal.mp3", "10 / 12 · ब्रज दर्शन", "ब्रजमंडल देस दिखाओ रसिया", "श्री पुरुषोत्तम जी · मदनगोपालदास जी"),
                (pub / "rasik-yugal-mahavrund/w6-04-braj-ki-raj-rangilo-kanh-chorus.mp3", "11 / 12 · दादरा कोरस", "ब्रज की रज × रंगीलौ कान्ह", "श्री चन्द्रसखी जी"),
                (pub / "albums/rang-ranchi.mp3", "12 / 12 · मीरा रंग रांची", "मैं तो सांवरे के रंग रांची", "संत मीरा बाई जी"),
            ],
            "photos": holi_photos,
            "tags": "Braj Holi Songs 2027,Holi Bhajan Nonstop,Aaj Biraj Mein Hori Re Rasiya,Barsana Holi Geet,Vrindavan Holi Rasiya,Fagun Ke Bhajan,Radha Krishna Holi Jukebox,Braj Dhamal Songs,Huranga Holi,Chandra Sakhi Holi,Meera Bai Rang Rachi,Surdas Holi Pad,40 Min Holi Nonstop,Phagun Geet,Shyam Holi Bhajan,Vrindopnishad,Vaani,Lathmar Holi Music,Festival Bhajan Jukebox,Holi Special 2027",
            "hashtags": "#BrajHoli2027 #HoliBhajan #AajBirajMeinHori #BarsanaHoli #VrindavanHoli #Rasiya #Fagun #RadhaKrishna #NonstopJukebox #BrajDhamal #MeeraBai #Surdas #HoliSpecial #Vrindopnishad #Vaani",
        },
        {
            "id": "04_radha_kripa_kataksh_12m",
            "out": VID_DIR / "04_Radha_Kripa_Kataksh_4x_Cycles_12m.mp4",
            "thumb": "thumbnails/04_radha_kripa_kataksh_12m.jpg",
            "ai": True,
            "badge": "4× CYCLES · 12 MIN",
            "title_yt": "Shri Radha Kripa Kataksh Stotram (4 Cycles · 12 Min) | श्री राधा कृपा कटाक्ष स्तोत्रम् | Deep Peace",
            "pinned": "श्री राधा रानी की कृपा कटाक्ष जिस पर पड़ जाए उसका जीवन धन्य हो जाता है — कमेंट में लिखिए 'जय श्री राधे कृपा' 🌸",
            "tracks": [
                (rkk_wav, "आवृत्ति 1 / 4 · श्री राधा कृपा कटाक्ष", "मुनीन्द्रवृन्दवन्दिते त्रिलोकशोकहारिणि", "ब्रह्माण्ड पुराण / ऊर्ध्वाम्नाय तंत्र स्तोत्र"),
                (rkk_wav, "आवृत्ति 2 / 4 · मन की शांति हेतु", "श्री राधा कृपा कटाक्ष स्तोत्रम्", "गहन ध्यान एवं प्रातः स्मरण"),
                (rkk_wav, "आवृत्ति 3 / 4 · कृपा अनुभूति", "श्री राधा कृपा कटाक्ष स्तोत्रम्", "पूर्ण श्रद्धा एवं समर्पण"),
                (rkk_wav, "आवृत्ति 4 / 4 · पूर्णता एवं प्रणाम", "श्री राधा कृपा कटाक्ष स्तोत्रम्", "4 आवृत्ति पूर्ण · जय श्री राधे"),
            ],
            "photos": rk_photos[:6],
            "tags": "Radha Kripa Kataksh Stotram,Shri Radha Kripa Kataksh,Radha Kripa Kataksh 4 Times,Radha Stotram Full,Munindra Vrinda Vandite,Powerful Radha Mantra,Morning Stotra For Peace,Anxiety Relief Mantra,Vrindavan Radha Rani,Radhe Radhe,Sanskrit Stotram,Vrindopnishad,Vaani,Brahma Muhurta Stotra,Meditation Chanting,Peaceful Devotional Music,Radha Ashtakam,Daily Puja Stotra",
            "hashtags": "#RadhaKripaKataksh #RadhaStotram #ShriRadha #MunindraVrindaVandite #MorningStotra #SanskritMantra #Vrindavan #PeacefulChanting #Meditation #RadheRadhe #DailyPuja #Vrindopnishad #Vaani #DevotionalMusic #SpiritualHealing",
        },
        {
            "id": "05_divya_ashtakam_23m",
            "out": VID_DIR / "05_Divya_Ashtakam_Complete_23m.mp4",
            "thumb": "thumbnails/05_divya_ashtakam_23m.jpg",
            "ai": True,
            "badge": "6 STOTRAS · 23 MIN",
            "title_yt": "6 Powerful Sanskrit Ashtakams & Stotras (23 Min) | युगलाष्टक · यमुनाष्टक · गोविन्दाष्टक · राधाष्टक",
            "pinned": "प्रातः 4 बजे ब्रह्म मुहूर्त के दिव्य स्तोत्र — आपका प्रिय अष्टकम् कौन सा है? कमेंट में नाम लिखें 🙏",
            "tracks": [
                (pub / "divya-ashtakam-mahasankalan/w10-02-yugalashtakam-8v.mp3", "01 / 06 · श्री युगलाष्टकम्", "श्री युगलाष्टकम् (संपूर्ण 8 श्लोक)", "श्री जीव गोस्वामी जी"),
                (pub / "divya-ashtakam-mahasankalan/w10-05-yamunashtakam-8v.mp3", "02 / 06 · श्री यमुनाष्टकम्", "श्री यमुनाष्टकम् (संपूर्ण 8 श्लोक)", "श्रीमद्वल्लभाचार्य महाप्रभु"),
                (pub / "divya-ashtakam-mahasankalan/w10-06-govindashtakam-8v.mp3", "03 / 06 · श्री गोविन्दाष्टकम्", "श्री गोविन्दाष्टकम् (संपूर्ण 8 श्लोक)", "जगद्गुरु आदि शंकराचार्य जी"),
                (pub / "divya-ashtakam-mahasankalan/w10-07-nimbarka-bilvamangal-stotra.mp3", "04 / 06 · प्रातः स्मरण", "प्रातःस्मरण × कृष्णकर्णामृतम् × महावाणी", "निम्बार्काचार्य · बिल्वमंगल · हरिव्यास जी"),
                (pub / "divya-ashtakam-mahasankalan/w10-08-brahmanda-radha-ashtaka-stotra.mp3", "05 / 06 · श्री राधाष्टकम्", "श्री राधाष्टक स्तोत्रम्", "ब्रह्माण्ड पुराण · महर्षि वेदव्यास"),
                (pub / "divya-ashtakam-mahasankalan/w10-09-vanshi-ali-sanatkumar-stuti.mp3", "06 / 06 · राधा स्तुति", "सनत्कुमार संहिता × वंशी अलि × राधा चालीसा", "श्री वंशी अलि जी एवं रसिक संत"),
            ],
            "photos": asht_photos,
            "tags": "Divya Ashtakam Collection,Shri Yugalashtakam,Shri Yamunashtakam,Shri Govindashtakam,Radha Ashtakam,Sanskrit Stotram Collection,Morning Stotras Brahma Muhurta,Adi Shankaracharya Govindashtakam,Vallabhacharya Yamunashtakam,Jiva Goswami Yugalashtakam,Radha Chalisa,Pratah Smaran,23 Min Sanskrit Chanting,Peaceful Morning Mantra,Vrindopnishad,Vaani,Krishnakarnamritam,Daily Puja Stotra",
            "hashtags": "#Ashtakam #Yugalashtakam #Yamunashtakam #Govindashtakam #RadhaAshtakam #SanskritStotram #BrahmaMuhurta #MorningMantra #AdiShankaracharya #Vallabhacharya #Vrindavan #DailyPuja #Vrindopnishad #Vaani #DevotionalChanting",
        },
        {
            "id": "06_radhavallabh_harivansh_1hr",
            "out": VID_DIR / "06_Radhavallabh_Harivansh_1Hr_Akhand.mp4",
            "thumb": "thumbnails/06_radhavallabh_harivansh_1hr.jpg",
            "ai": False,
            "reuse_visual_from": "01_radhavallabh_harivansh_10m",
            "repeats_visual": 6,
            "badge": "1 HOUR NONSTOP",
            "title_yt": "1 Hour Nonstop Shri Harivansh Naam Sankirtan | जय जय राधावल्लभ श्री हरिवंश | Peace, Focus & Sleep",
            "pinned": "गहरी नींद, ध्यान या प्रातः साधना के लिए 1 घंटा अखण्ड नाम संकीर्तन — कमेंट में लिखिए 'श्री हरिवंश' 🙏✨",
            "tracks": [(rv_mp3, f"आवृत्ति {i+1}/30", "जय जय राधावल्लभ श्री हरिवंश", "पूज्य श्री राजेन्द्रदास जी महाराज × हित अम्बरीष जी") for i in range(30)],
            "photos": rv_photos,
            "tags": "1 Hour Radha Vallabh Shri Harivansh,Nonstop Naam Sankirtan 1 Hour,Shri Harivansh Dhun,Deep Sleep Bhajan,Calm Anxiety Mantra,Rajendra Das Ji Maharaj,Hita Ambrish Ji,Premanand Ji Maharaj,Akhand Naam Jaap,Meditation Music 1 Hour,Vrindavan Live Kirtan,Radha Naam Jaap,Morning Puja 1 Hour,Spiritual Healing Chanting,Vrindopnishad,Vaani,Sur Shyam Gaushala,Focus Chanting Music",
            "hashtags": "#1HourKirtan #ShriHarivansh #Radhavallabh #NonstopSankirtan #DeepSleepBhajan #RajendraDasJiMaharaj #HitaAmbrish #PremanandJiMaharaj #AkhandNaamJaap #MeditationMusic #CalmAnxiety #Vrindavan #Vrindopnishad #Vaani #BhaktiMusic",
        },
    ]


def build_seamless_audio(tracks, out_wav: Path, xfade: float = XFADE_AUDIO):
    """Crossfades N tracks into one seamless mastered 48kHz stereo WAV (-14 LUFS, <= -1.2 dBTP) and returns chapter start times."""
    durs = [ffprobe_dur(p) for p, *_ in tracks]
    starts = []
    cur = 0.0
    for i, d in enumerate(durs):
        starts.append(cur)
        cur += d - (xfade if i < len(durs) - 1 else 0.0)
    total_dur = cur

    # Fast path for repeated single source (like 30x Harivansh 1hr!) — build 5x first, then 6x stream cleanly
    unique_paths = {str(p) for p, *_ in tracks}
    if len(unique_paths) == 1 and len(tracks) > 6:
        base_wav = out_wav.with_name(out_wav.stem + "_5x.wav")
        raw_5 = AUD_DIR / f"_raw_{out_wav.stem}_5x.wav"
        p0 = tracks[0][0]
        cmd = ["ffmpeg", "-v", "error", "-y"]
        for _ in range(5):
            cmd += ["-i", str(p0)]
        fc = []
        last = "[0:a]"
        for i in range(1, 5):
            nxt = f"[{i}:a]"
            lbl = f"[m{i}]"
            fc.append(f"{last}{nxt}acrossfade=d={xfade}:c1=qsin:c2=qsin{lbl}")
            last = lbl
        fc.append(f"{last}aresample=48000,aformat=sample_fmts=s16:channel_layouts=stereo,alimiter=limit=0.84:level=false[aout]")
        subprocess.run(cmd + ["-filter_complex", ";".join(fc), "-map", "[aout]", str(base_wav)], check=True)
        # Chain 6x base_wav -> 30x total
        cmd2 = ["ffmpeg", "-v", "error", "-y"]
        for _ in range(6):
            cmd2 += ["-i", str(base_wav)]
        fc2 = []
        last = "[0:a]"
        for i in range(1, 6):
            nxt = f"[{i}:a]"
            lbl = f"[k{i}]"
            fc2.append(f"{last}{nxt}acrossfade=d={xfade}:c1=qsin:c2=qsin{lbl}")
            last = lbl
        fc2.append(f"{last}loudnorm=I=-14.0:TP=-1.2:LRA=11,alimiter=limit=0.84:level=false,aresample=48000[aout]")
        subprocess.run(cmd2 + ["-filter_complex", ";".join(fc2), "-map", "[aout]", "-c:a", "aac", "-b:a", "192k", str(out_wav)], check=True)
        real_dur = ffprobe_dur(out_wav)
        # recompute exact starts evenly
        step = real_dur / 6.0
        chap_starts = [i * step for i in range(6)]
        if base_wav.exists():
            base_wav.unlink()
        return chap_starts, real_dur

    cmd = ["ffmpeg", "-v", "error", "-y"]
    for p, *_ in tracks:
        cmd += ["-i", str(p)]
    fc = []
    # pre-normalize each input sample rate to 48000 stereo so acrossfade never glitches
    for i in range(len(tracks)):
        fc.append(f"[{i}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo[s{i}]")
    last = "[s0]"
    for i in range(1, len(tracks)):
        lbl = f"[m{i}]"
        fc.append(f"{last}[s{i}]acrossfade=d={xfade}:c1=qsin:c2=qsin{lbl}")
        last = lbl
    fc.append(f"{last}loudnorm=I=-14.0:TP=-1.2:LRA=11,alimiter=limit=0.84:level=false,aresample=48000[aout]")
    subprocess.run(cmd + ["-filter_complex", ";".join(fc), "-map", "[aout]", "-c:a", "aac", "-b:a", "192k", str(out_wav)], check=True)
    real_dur = ffprobe_dur(out_wav)
    return starts, real_dur


def prep():
    specs = build_videos_spec()
    overlay_specs = []
    audio_meta = {}
    for v in specs:
        vid = v["id"]
        print(f"[prep] Mixing seamless audio for {vid} ({len(v['tracks'])} segments)...")
        out_m4a = AUD_DIR / f"{vid}.m4a"
        starts, total = build_seamless_audio(v["tracks"], out_m4a)
        print(f"  ✓ {vid}.m4a -> {fmt_ts(total)} ({total:.1f}s)")
        # Overlay specs (only for rendered visuals; 06 reuses 01's visual)
        if not v.get("reuse_visual_from"):
            for i, (p, kicker, title, sub) in enumerate(v["tracks"]):
                overlay_specs.append({
                    "id": f"{vid}_chap_{i:02d}",
                    "kicker": kicker,
                    "title": title,
                    "sub": sub,
                    "cornerBadge": v["badge"],
                    "showBrand": True,
                })
            # Also a quiet persistent corner-only overlay for between-chapter breathing
            overlay_specs.append({
                "id": f"{vid}_corner",
                "kicker": "",
                "title": "",
                "sub": "",
                "cornerBadge": v["badge"],
                "showBrand": True,
            })
        audio_meta[vid] = {
            "total": total,
            "starts": starts,
            "chapters": (
                [(fmt_ts(s), f"Cycle {i+1} · 10 Min Sankirtan") for i, s in enumerate(starts)]
                if vid == "06_radhavallabh_harivansh_1hr"
                else [(fmt_ts(starts[i]), v["tracks"][i][2]) for i in range(len(starts))]
            ),
        }
    (WORK / "overlay_specs.json").write_text(json.dumps(overlay_specs, ensure_ascii=False, indent=2), encoding="utf-8")
    (WORK / "audio_meta.json").write_text(json.dumps(audio_meta, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"DONE prep: {len(overlay_specs)} overlay specs written.")


def render_photo_clip(photo: Path, out_mp4: Path, dur: float, idx: int):
    """Smooth organic Ken Burns breathing clip (1920x1080 @ 30fps, BT.709, VideoToolbox HW)."""
    fps = 30
    frames = max(30, int(round(dur * fps)))
    # Alternate gentle zoom-in / zoom-out + tiny horizontal pan (zero jitter, zero sharp edges)
    if idx % 2 == 0:
        z_expr = f"1.02+0.075*(on/{frames})"
        x_expr = "iw/2-(iw/zoom/2)"
    else:
        z_expr = f"1.095-0.075*(on/{frames})"
        x_expr = f"(iw-iw/zoom)*(0.45+0.10*(on/{frames}))"
    y_expr = "(ih-ih/zoom)*0.22"
    vf = (
        f"scale=2240:1260:force_original_aspect_ratio=increase,crop=2240:1260:(iw-2240)/2:(ih-1260)*0.20,"
        f"zoompan=z='{z_expr}':x='{x_expr}':y='{y_expr}':d={frames}:s=1920x1080:fps={fps},"
        f"eq=brightness=-0.01:contrast=1.04:saturation=1.07,"
        f"vignette=angle=0.28,"
        f"noise=alls=2:allf=t,"
        f"format=yuv420p"
    )
    subprocess.run([
        "ffmpeg", "-v", "error", "-y", "-i", str(photo),
        "-vf", vf,
        "-t", f"{dur:.3f}",
        "-c:v", "h264_videotoolbox", "-b:v", "3000k", "-maxrate", "4200k", "-bufsize", "6000k",
        "-profile:v", "high", "-color_range", "tv",
        "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
        "-movflags", "+faststart", "-an", str(out_mp4),
    ], check=True)


def render_all(only: set[str] | None = None):
    specs = build_videos_spec()
    ameta = json.loads((WORK / "audio_meta.json").read_text(encoding="utf-8"))
    manifest = []

    for v in specs:
        vid = v["id"]
        if only and vid not in only:
            continue
        t0 = time.time()
        out_mp4 = v["out"]
        aud_m4a = AUD_DIR / f"{vid}.m4a"
        meta = ameta[vid]
        total_dur = meta["total"]

        # Fast reuse path for 1-Hour Akhand (concat 6x exact visual stream copy + continuous 62m audio!)
        if v.get("reuse_visual_from"):
            src_vid = next(x["out"] for x in specs if x["id"] == v["reuse_visual_from"])
            print(f"[render] Building 1-Hour copy-concat {vid} from {src_vid.name}...")
            list_txt = SEG_DIR / f"{vid}_concat.txt"
            list_txt.write_text("\n".join([f"file '{src_vid}'" for _ in range(v["repeats_visual"])]) + "\n", encoding="utf-8")
            subprocess.run([
                "ffmpeg", "-v", "error", "-y",
                "-f", "concat", "-safe", "0", "-i", str(list_txt),
                "-i", str(aud_m4a),
                "-map", "0:v:0", "-map", "1:a:0",
                "-c:v", "copy", "-c:a", "copy",
                "-shortest", "-movflags", "+faststart", str(out_mp4),
            ], check=True)
            mb = out_mp4.stat().st_size / (1024 * 1024)
            print(f"  ✓ {out_mp4.name} ({mb:.1f} MB, {fmt_ts(ffprobe_dur(out_mp4))}) in {time.time()-t0:.1f}s")
        else:
            print(f"\n[render] Rendering {vid} ({fmt_ts(total_dur)}, {len(v['tracks'])} chapters)...")
            photos = [p for p in v["photos"] if p.exists()]
            if not photos:
                raise RuntimeError(f"No photos found for {vid}")

            # Target ~32s per visual shot (calm devotional pace) with 1.8s smooth fade between shots
            shot_base = 34.0 if total_dur >= 900 else 28.0
            n_shots = max(len(v["tracks"]) * 2, int(round(total_dur / shot_base)))
            seg_d = total_dur / n_shots
            xf = 1.6
            # Pre-render 1 clip per unique photo at exact `seg_d + xf` (capped at 10 unique photos -> FAST!)
            unique_clips = []
            for pi, p in enumerate(photos):
                cp = SEG_DIR / f"{vid}_p{pi:02d}.mp4"
                if not cp.exists():
                    render_photo_clip(p, cp, seg_d + xf + 0.1, pi)
                unique_clips.append(cp)

            # Build visual slideshow per chapter window (~2-5 shots per chapter) using fast concat + dissolve inside ffmpeg
            # Render each shot block with exact fade-in/out to prevent memory blowup on 30-40 min videos!
            shot_list_txt = SEG_DIR / f"{vid}_shots.txt"
            shot_files = []
            for si in range(n_shots):
                start_t = si * seg_d
                # Pick matching chapter index
                ci = 0
                for k, st in enumerate(meta["starts"]):
                    if start_t >= st - 0.5:
                        ci = k
                base_clip = unique_clips[si % len(unique_clips)]
                is_chapter_open = (si == 0) or any(abs(start_t - st) < seg_d * 0.6 for k, st in enumerate(meta["starts"]) if k > 0)
                ov_png = OV_DIR / (f"{vid}_chap_{ci:02d}.png" if is_chapter_open else f"{vid}_corner.png")
                out_shot = SEG_DIR / f"{vid}_s{si:03d}.mp4"
                fade_in = "fade=t=in:st=0:d=1.0," if si == 0 else "fade=t=in:st=0:d=0.8,"
                fade_out = f"fade=t=out:st={seg_d-0.8:.3f}:d=0.8"
                ov_fade = f",format=rgba,fade=t=in:st=0.4:d=0.7:alpha=1,fade=t=out:st={min(seg_d-0.9, 6.2):.2f}:d=0.7:alpha=1" if is_chapter_open else ""
                fc = (
                    f"[0:v]trim=duration={seg_d:.3f},setpts=PTS-STARTPTS,{fade_in}{fade_out}[bg];"
                    f"[1:v]loop=loop=-1:size=1:start=0,trim=duration={seg_d:.3f},setpts=PTS-STARTPTS{ov_fade}[ov];"
                    f"[bg][ov]overlay=0:0:shortest=1,format=yuv420p[v]"
                )
                subprocess.run([
                    "ffmpeg", "-v", "error", "-y",
                    "-i", str(base_clip), "-i", str(ov_png),
                    "-filter_complex", fc, "-map", "[v]",
                    "-t", f"{seg_d:.3f}",
                    "-c:v", "h264_videotoolbox", "-b:v", "2600k", "-maxrate", "3800k", "-bufsize", "5200k",
                    "-profile:v", "high", "-color_range", "tv",
                    "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
                    "-an", str(out_shot),
                ], check=True)
                shot_files.append(out_shot)

            shot_list_txt.write_text("\n".join([f"file '{f}'" for f in shot_files]) + "\n", encoding="utf-8")
            subprocess.run([
                "ffmpeg", "-v", "error", "-y",
                "-f", "concat", "-safe", "0", "-i", str(shot_list_txt),
                "-i", str(aud_m4a),
                "-map", "0:v:0", "-map", "1:a:0",
                "-c:v", "copy", "-c:a", "copy",
                "-shortest", "-movflags", "+faststart", str(out_mp4),
            ], check=True)

            # Cleanup per-shot temp files immediately to keep disk super lean!
            for f in shot_files + unique_clips:
                if f.exists():
                    f.unlink()

            mb = out_mp4.stat().st_size / (1024 * 1024)
            print(f"  ✓ {out_mp4.name} ({mb:.1f} MB, {fmt_ts(ffprobe_dur(out_mp4))}) in {time.time()-t0:.1f}s")

        # Build rich YouTube SEO description with exact chapters
        chap_block = "\n".join([f"{ts} {lbl}" for ts, lbl in meta["chapters"]])
        desc = (
            f"{v['title_yt']}\n\n"
            f"वृन्दोपनिषद् वाणी (Vaani) की ओर से पावन नाम संकीर्तन, भजन, ध्यान एवं आत्मिक शांति हेतु प्रस्तुति।\n"
            f"Listen during morning puja, meditation, study, stress/anxiety relief, or peaceful sleep.\n\n"
            f"⏱️ Chapters / अध्याय:\n{chap_block}\n\n"
            f"🌐 संपूर्ण हिंदी बोल (देवनागरी) व मूल ग्रंथ पढ़ें:\n"
            f"https://vrindopnishad.in\n"
            f"https://bhav.vrindopnishad.in\n\n"
            f"🔔 प्रतिदिन प्रातः 4:00 AM (ब्रह्म मुहूर्त) व संध्या 6:30 PM IST पर नए दिव्य भजन।\n"
            f"कृपया इस वीडियो को Like, Share और Subscribe करें। कमेंट में लिखें — जय श्री राधे 🙏\n\n"
            f"{v['hashtags']}"
        )
        manifest.append({
            "id": vid,
            "file": str(out_mp4),
            "sizeMb": round(out_mp4.stat().st_size / (1024 * 1024), 1),
            "duration": fmt_ts(ffprobe_dur(out_mp4)),
            "thumbnailJpg": str(VID_DIR / v["thumb"]),
            "title": v["title_yt"][:100],
            "aiDisclosed": v["ai"],
            "madeForKids": False,
            "pinnedComment": v["pinned"],
            "tags": v["tags"][:495],
            "chapters": meta["chapters"],
            "description": desc,
        })

    man_path = OUT / "VAANI_WAVE1_SEO_MANIFEST.json"
    man_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\nALL DONE -> {man_path}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--prep", action="store_true")
    ap.add_argument("--render", action="store_true")
    ap.add_argument("--only", default="")
    args = ap.parse_args()
    only = {x.strip() for x in args.only.split(",") if x.strip()} or None
    if args.prep:
        prep()
    if args.render:
        render_all(only)
