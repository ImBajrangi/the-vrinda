#!/usr/bin/env python3
"""
Curated deduplication, WebP dual-resolution transcoding, manifest generation,
and Cloudflare R2 upload for /Users/sakhi/Downloads/[1]/Backgrounds.

Policy:
  - Perceptual 64-bit dHash (Hamming <= 6) AND 64x64 RMSE (< 32) deduplication
    against all existing `public/assets/darshan`, `public/media/darshan`,
    `public/assets/temples`, `public/assets/saints` AND intra-batch duplicates.
  - Excludes non-image files (.heic clone, .mp4 video), informal modern stickers/
    smartphones/signboards, and near-identical crop repeats.
  - Transcodes distinct curated photos into WebP (max 1400px longest edge q=83,
    plus 480px mobile thumbnail q=78), merges cleanly into:
      - scripts/r2-darshan-manifest.json
      - src/data/r2DarshanPlates.ts
  - Uploads only newly ingested objects to Cloudflare R2 `vrindopnishad-media`.
"""
import concurrent.futures
import glob
import json
import os
import subprocess
import sys
from pathlib import Path
from PIL import Image, ImageChops, ImageOps, ImageStat

SRC_DIR = Path("/Users/sakhi/Downloads/[1]/Backgrounds")
ROOT = Path(__file__).resolve().parent.parent
OUT_FULL = ROOT / "public" / "media" / "darshan"
OUT_THUMB = OUT_FULL / "thumbs"
TS_OUT = ROOT / "src" / "data" / "r2DarshanPlates.ts"
JSON_OUT = ROOT / "scripts" / "r2-darshan-manifest.json"
BUCKET = "vrindopnishad-media"
CF_TOKEN = os.environ.get("CLOUDFLARE_API_TOKEN", "")

# Visually verified curated catalog of the 78 distinct serene devotional works & Darshans:
# (source_filename, slug, label_hi, mandir, focusY, tag, seoCaption, keywords)
CURATED_PLATES = [
    # --- 7 Serene Bal-Gopal & Nikunj Digital Artworks ---
    ("340bd0d5-0601-455f-aeb4-ac1bff3e5a17.jpg", "radhakund-venu-swar-bal-krishna", "वेणु-स्वर बाल कृष्ण", "पावन वृन्दावन निकुञ्ज", 0.34, "वेणु माधुरी", "कुसुम व दिव्य आभा में वंशी वादन करते बाल श्री कृष्ण (Child Krishna Playing Flute in Sacred Floral Radiance).", ["वेणु", "बाँसुरी", "बाल", "कृष्ण", "गोकुल", "मुरली"]),
    ("440f9e74-0763-4a4d-91a1-f35eabada7af.jpg", "kamal-harsha-bal-gopal-vrindavan", "पद्म-हर्ष बाल गोपाल", "श्री गोकुल पद्म सरोवर", 0.32, "बाल लीला", "विकसित पद्म-कमलों के मध्य प्रसन्नवदन बाल गोपाल का दिव्य दर्शन (Joyful Bal Krishna Among Blooming Lotuses).", ["कमल", "बाल", "लीला", "सूरदास", "गोकुल"]),
    ("4de0234e-342c-44d7-a631-8c59831ae8f9.jpg", "mayur-pankh-divya-bal-gopal", "मोरपंख दिव्य बाल गोपाल", "श्री नन्दभवन, गोकुल धाम", 0.30, "मोर मुकुट", "मोरपंखों के मंगल आलोक में विराजित बाल कृष्ण कन्हैया (Divine Child Krishna Surrounded by Peacock Feathers).", ["मोरपंख", "मुकुट", "गोपाल", "बाल", "कन्हैया"]),
    ("8fb8d48b-4f8a-4de5-a4f7-2a03f0b7d8b8.jpg", "madhuvan-mayur-sakha-bal-murali", "मयूर-सखा बाल मुरली", "मधुवन निकुञ्ज, वृन्दावन", 0.28, "मधुवन लीला", "मधुवन में मयूर संग मधुर मुरली वादन करते बाल गोपाल लाल (Child Krishna Playing Flute Alongside a Peacock in Madhuvan).", ["मधुवन", "मोर", "मुरली", "वृन्दावन", "बाल"]),
    ("c506980e-fc8c-46ee-a928-7120a85683f9.jpg", "padma-vatika-dhyana-bal-mukund", "पद्म-वाटिका बाल मुकुन्द", "निधिवन कमल कुञ्ज, वृन्दावन", 0.30, "भक्ति", "कमल वाटिका में शांत आसन पर विराजित बाल मुकुन्द प्रभु (Serene Bal Mukund Seated in a Glowing Lotus Garden).", ["कमल", "कुञ्ज", "ध्यान", "भक्ति", "मुकुन्द"]),
    ("d084d6f0-daa5-43d5-b29b-74e3b2ef1b0c.jpg", "sharad-nisha-jyoti-shyamsundar", "शरद-निशा ज्योत्स्ना श्याम", "वंशीवट, श्री वृन्दावन धाम", 0.26, "शरद पूर्णिमा", "शरद ज्योत्स्ना की रजत आभा में वंशीधर श्री श्यामसुन्दर (Luminous Flute-Bearing Shyamsundar Under Autumn Moonlight).", ["शरद", "चन्द्र", "रास", "निशा", "वेणु", "श्याम"]),
    ("e7a11c46-833e-4512-bdd7-66f1f5d2aa3e.jpg", "varsha-gavaksh-morpankh-shyam", "वर्षा-गवाक्ष मोरपंख दर्शन", "पावस निकुञ्ज, श्री वृन्दावन", 0.28, "पावस व मल्हार", "पावस वर्षा की मृदु बूँदों के समक्ष मोरपंख लिए श्री श्यामसुन्दर (Krishna Holding a Peacock Feather by a Misty Rain Window).", ["वर्षा", "मल्हार", "मेघ", "मोरपंख", "पावस"]),

    # --- 71 Curated Distinct Shri Radharaman Ju Temple Darshan Photographs ---
    ("PHOTO-2026-11-23-23-08-59.jpg", "radharaman-mayur-neel-pag-shringar", "नील-मोर पाग शृंगार", "श्री राधारमण मन्दिर, वृन्दावन", 0.24, "राधारमण शृंगार", "नील-हरित पाग, मोतियों के हार व श्वेत पोशाक में श्री राधारमण जू का दिव्य शृंगार।", ["राधारमण", "शृंगार", "पाग", "मुकुट", "वृन्दावन"]),
    ("PHOTO-2026-11-24-14-18-53.jpg", "radharaman-rakt-chandrika-mukut", "रक्त-मखमल स्वर्ण चन्द्रिका", "श्री राधारमण मन्दिर, वृन्दावन", 0.22, "राधारमण शृंगार", "रक्त मखमली पाग, भव्य स्वर्ण जाली चन्द्रिका व वेणु सहित श्री राधारमण लाल।", ["राधारमण", "चन्द्रिका", "मुकुट", "मखमल", "वेणु"]),
    ("PHOTO-2026-12-09-14-06-16 2.jpg", "radharaman-muktahari-venu-hasta", "मुक्ताहार वेणु कर-कमल", "श्री राधारमण मन्दिर, वृन्दावन", 0.36, "वेणु माधुरी", "मुक्ताहार व रत्नजड़ित वंशी धारण किए श्री राधारमण लाल के कर-कमलों का निकट दर्शन।", ["वेणु", "मुक्ता", "राधारमण", "कर", "वंशी"]),
    ("PHOTO-2026-12-09-14-06-16.jpg", "radharaman-manik-padak-ghungroo", "माणिक-पन्ना पदक व नूपुर", "श्री राधारमण मन्दिर, वृन्दावन", 0.34, "चरण कमल", "गुलनार ज़री पोशाक, पन्ना-माणिक्य पदक व स्वर्ण घूँघरू नूपुरों का अद्भुत शृंगार दर्शन।", ["चरण", "नूपुर", "घूँघरू", "राधारमण", "शृंगार"]),
    ("PHOTO-2026-12-09-14-06-17 2.jpg", "radharaman-gulabi-zardozi-mandap", "गुलनार ज़री-मण्डप झांकी", "श्री राधारमण मन्दिर, वृन्दावन", 0.28, "राधारमण शृंगार", "रक्त-गुलनार कशीदा पोशाक व रत्न सिंहासन पर विराजमान श्री राधारमण सरकार।", ["राधारमण", "सिंहासन", "गुलनार", "झांकी", "वृन्दावन"]),
    ("PHOTO-2026-12-09-14-06-17.jpg", "radharaman-patal-gher-payal-nupur", "पाटल गेर-पोशाक पायल", "श्री राधारमण मन्दिर, वृन्दावन", 0.42, "चरण कमल", "गुलाबी रेशमी वसन की किनारी व रजत सिंहासन पर श्री चरण-कमल नूपुर छवि।", ["पायल", "चरण", "नूपुर", "शृंगार", "राधारमण"]),
    ("PHOTO-2026-12-09-14-06-18 2.jpg", "radharaman-kusum-mukharavind-smaran", "कुसुम-माल मुखारविंद", "श्री राधारमण मन्दिर, वृन्दावन", 0.24, "राधारमण शृंगार", "सुवर्ण चन्द्रिका व लाल पुष्पों से सुशोभित श्री राधारमण जू का निकट मुखारविंद।", ["मुखारविंद", "राधारमण", "पुष्प", "शृंगार", "दर्शन"]),
    ("PHOTO-2026-12-09-14-06-18.jpg", "radharaman-gulabi-gher-harit-kunja", "पाटल घेर हरित पिछवाई", "श्री राधारमण मन्दिर, वृन्दावन", 0.38, "पटमण्डप", "हरित कुञ्ज पिछवाई के मध्य पाटल-गुलनार घेर पोशाक में रजत आसन दर्शन।", ["पिछवाई", "राधारमण", "निकुञ्ज", "सिंहासन"]),
    ("PHOTO-2026-12-09-14-06-19 2.jpg", "radharaman-rajat-toran-pushpa-sewa", "रजत तोरण व पुष्प सेवा", "श्री राधारमण मन्दिर, वृन्दावन", 0.28, "पटमण्डप", "मण्डलाकार रजत मेहराब व गुलनार पुष्प सज्जा में विराजमान श्री राधारमण लाल।", ["तोरण", "मण्डप", "राधारमण", "पुष्प", "सेवा"]),
    ("PHOTO-2026-12-09-14-06-19.jpg", "radharaman-padma-gher-rajat-sinhasan", "पद्म-घेर रजत सिंहासन", "श्री राधारमण मन्दिर, वृन्दावन", 0.36, "पटमण्डप", "कलमकारी लता-द्वार पिछवाई में गद्दी व श्री विग्रह सेवा की नित्य भव्य झांकी।", ["पिछवाई", "सिंहासन", "गद्दी", "राधारमण", "मंदिर"]),
    ("PHOTO-2026-12-09-21-15-22.jpg", "radharaman-shwet-kamal-charan-chhavi", "श्वेत कमल-पल्लव चरण", "श्री राधारमण मन्दिर, वृन्दावन", 0.38, "चरण कमल", "गुलाबी ज़री व श्वेत कमलों के मध्य श्री राधारमण जू के मंगलमय श्री चरण-कमल।", ["चरण", "कमल", "राधारमण", "सेवा", "नूपुर"]),
    ("PHOTO-2026-12-09-23-32-07 2.jpg", "radharaman-hemant-shwet-gulabi-pag", "शिशिर-गुलनार मखमल पाग", "श्री राधारमण मन्दिर, वृन्दावन", 0.25, "राधारमण शृंगार", "शिशिर ऋतु के कोमल रोयेंदार वसन व गुलाबी पाग में श्री राधारमण जू का शृंगार।", ["शिशिर", "पाग", "राधारमण", "वसन", "वृन्दावन"]),
    ("PHOTO-2026-12-09-23-32-07 3.jpg", "radharaman-harit-bel-pichwai-sandhya", "हरित बेल-लता संध्या झांकी", "श्री राधारमण मन्दिर, वृन्दावन", 0.34, "संध्या", "हरित लता-पताका पिछवाई के मध्य श्वेत-पन्ना पोशाक में संध्या दर्शन।", ["संध्या", "पिछवाई", "निकुञ्ज", "राधारमण"]),
    ("PHOTO-2026-12-09-23-32-07.jpg", "radharaman-chauri-sakhi-pichwai-mandap", "चँवर-सखी पद्म पिछवाई", "श्री राधारमण मन्दिर, वृन्दावन", 0.34, "पटमण्डप", "पद्म-धारिणी सखियों वाली कल्पवृक्ष लता पिछवाई में श्री राधारमण जू का भव्य दरबार।", ["चँवर", "सखी", "पिछवाई", "निकुञ्ज", "राधारमण"]),
    ("PHOTO-2026-12-09-23-32-08.jpg", "radharaman-shwet-sheeth-murali-hasta", "शीत-वसन मुरली-धर", "श्री राधारमण मन्दिर, वृन्दावन", 0.34, "वेणु माधुरी", "गेंदा-पुष्प, मृदु शीत वसन व मोतियों की माला संग वंशी धारण किए श्री राधारमण लाल।", ["मुरली", "वेणु", "पुष्प", "शीत", "राधारमण"]),
    ("PHOTO-2026-12-11-12-55-18.jpg", "radharaman-jamuni-mukut-chandrika-closeup", "जामुनी जरी-चन्द्रिका शृंगार", "श्री राधारमण मन्दिर, वृन्दावन", 0.30, "राधारमण शृंगार", "सुवर्ण कलाबत्तू तोरण व जामुनी वसन पर सजे दिव्य मुकुट व गदा-चक्र आभूषण।", ["शृंगार", "जारी", "राधारमण", "मुकुट"]),
    ("PHOTO-2026-12-11-12-55-19.jpg", "radharaman-mukta-venu-shyam-hasta", "मुक्ता-हार श्याम हस्त वंशी", "श्री राधारमण मन्दिर, वृन्दावन", 0.34, "वेणु माधुरी", "बहु-लड़ी मुक्ताहार व स्वर्ण जड़ित वंशी पर टिकी कोमल अंगुलियों का दिव्य दर्शन।", ["वंशी", "मुक्ता", "वेणु", "राधारमण", "हस्त"]),
    ("PHOTO-2026-12-11-12-55-20 2.jpg", "radharaman-firozi-choga-swarna-bansuri", "फ़िरोज़ी वसन स्वर्ण बाँसुरी", "श्री राधारमण मन्दिर, वृन्दावन", 0.36, "वेणु माधुरी", "फ़िरोज़ी मखमली बागा, रत्न कंगन व पीताम्बरी पादुक-सुवर्ण बाँसुरी का निकट दर्शन।", ["बाँसुरी", "वेणु", "राधारमण", "कंगन"]),
    ("PHOTO-2026-12-11-12-55-20 3.jpg", "radharaman-jamuni-makhmal-shahi-poshak", "राजसी जामुनी मखमल पोशाक", "श्री राधारमण मन्दिर, वृन्दावन", 0.28, "राधारमण शृंगार", "रक्त-जामुनी मखमली बागा व रजत कलात्मक सिंहासन पर विराजमान श्री राधारमण सरकार।", ["राधारमण", "जामुनी", "पोशाक", "शृंगार", "सिंहासन"]),
    ("PHOTO-2026-12-11-12-55-20.jpg", "radharaman-baigani-sava-chakra-mukut", "बैंगनी सवा-चक्र मुकुट छवि", "श्री राधारमण मन्दिर, वृन्दावन", 0.24, "राधारमण शृंगार", "बैंगनी पाग पर अर्धचन्द्राकार रत्नजड़ित मुकुट और मधुर मंदस्मित मुखारविंद।", ["मुकुट", "मुखारविंद", "राधारमण", "शृंगार"]),
    ("PHOTO-2026-12-11-12-55-21 2.jpg", "radharaman-kasida-jamuni-gher-simhasan", "कशीदाकारी जामुनी सिंहासन", "श्री राधारमण मन्दिर, वृन्दावन", 0.34, "पटमण्डप", "रजत कशीदा मेहराब व मणियुक्त बैंगनी आसन पर श्री राधारमण लाल की विराजमान छवि।", ["सिंहासन", "कशीदा", "राधारमण", "मण्डप"]),
    ("PHOTO-2026-12-11-12-55-21 3.jpg", "radharaman-harit-kunja-jamuni-sewa", "हरित कुञ्ज जामुनी सेवा", "श्री राधारमण मन्दिर, वृन्दावन", 0.34, "पटमण्डप", "हरित लता मण्डप पिछवाई के मध्य जामुनी मखमली वसन व छत्र सेवा झांकी।", ["कुञ्ज", "पिछवाई", "छत्र", "राधारमण"]),
    ("PHOTO-2026-12-11-12-55-21.jpg", "radharaman-mayur-toran-gardi-darshan", "मयूर-तोरण गद्दी व सिंहासन", "श्री राधारमण मन्दिर, वृन्दावन", 0.32, "पटमण्डप", "पुष्प-लता अलंकृत भव्य तोरण द्वार के भीतर गद्दी व श्री विग्रह दर्शन।", ["तोरण", "मण्डप", "राधारमण", "गद्दी"]),
    ("PHOTO-2026-12-11-20-20-55 2.jpg", "radharaman-panch-deep-sandhya-aarti-jyoti", "पंच-दीप सन्ध्या आरती ज्योति", "श्री राधारमण मन्दिर, वृन्दावन", 0.42, "संध्या आरती", "नक्काशीदार पीतल पर सजी पांच प्रज्वलित आरती-बत्तियों की दिव्य आलोक छवि।", ["आरती", "दीप", "ज्योति", "संध्या", "राधारमण"]),
    ("PHOTO-2026-12-11-20-20-55 3.jpg", "radharaman-asmani-choga-mukta-venuswar", "आसमानी चोग़ा व वेणु कर", "श्री राधारमण मन्दिर, वृन्दावन", 0.34, "वेणु माधुरी", "आसमानी रेशमी चोग़ा, मुक्ता-हार व बाँसुरी पर सजे कोमल कर-कमलों का दर्शन।", ["वेणु", "आसमानी", "मुक्ता", "राधारमण"]),
    ("PHOTO-2026-12-11-20-20-55.jpg", "radharaman-charan-kamal-hem-nupur", "चरण-कमल हेम नूपुर झंकार", "श्री राधारमण मन्दिर, वृन्दावन", 0.36, "चरण कमल", "गुलनार ज़री वसन के नीचे शोभित श्री चरणारविन्द, पैंजनी व स्वर्ण घूँघरू दर्शन।", ["चरण", "नूपुर", "पैंजनी", "राधारमण", "वन्दना"]),
    ("PHOTO-2026-12-11-20-20-56 2.jpg", "radharaman-firozi-pag-pushpa-chhavi", "फ़िरोज़ी वस्त्र पुष्प-हार छवि", "श्री राधारमण मन्दिर, वृन्दावन", 0.28, "राधारमण शृंगार", "सुवर्ण गोटापत्ती, मोतियों की लड़ी व नील-कमल पुष्प से सजा हृदय-हार दर्शन।", ["पुष्प", "शृंगार", "मुरली", "राधारमण"]),
    ("PHOTO-2026-12-11-20-20-56.jpg", "radharaman-harit-patka-shwet-firozi-jhanki", "फ़िरोज़ी-श्वेत पट्टमण्डप झांकी", "श्री राधारमण मन्दिर, वृन्दावन", 0.30, "पटमण्डप", "लाल-हरित कलमकारी पिछवाई में फ़िरोज़ी व श्वेत आसन पर विराजमान श्री राधारमण लाल।", ["मण्डप", "राधारमण", "पिछवाई", "झांकी"]),
    ("PHOTO-2026-12-11-20-20-58.jpg", "radharaman-basanti-rajat-gardi-utsav", "बसन्ती रजत गद्दी उत्सव", "श्री राधारमण मन्दिर, वृन्दावन", 0.34, "गौराङ्ग-बसंती", "बसन्ती पुष्प-वसन व नील गद्दी आसन पर विराजित श्री राधारमण देव जू।", ["बसंती", "सिंहासन", "राधारमण", "उत्सव"]),
    ("PHOTO-2026-12-11-20-21-00 2.jpg", "radharaman-saffron-brocade-sindoori-pag", "सिन्दूरी पाग व केसरी दरी", "श्री राधारमण मन्दिर, वृन्दावन", 0.24, "प्रभात", "भगवा-केसरी पिछवाई, नील पोशाक व सिन्दूरी मुकुट में तेजस्वी प्रभात दर्शन।", ["प्रभात", "सिन्दूरी", "राधारमण", "पाग", "केसरी"]),
    ("PHOTO-2026-12-11-20-21-00.jpg", "radharaman-basanti-gardi-nilambari-mukut", "बसन्ती-नील अम्बरी मुकुट", "श्री राधारमण मन्दिर, वृन्दावन", 0.22, "गौराङ्ग-बसंती", "पीत बसन्ती पट के सम्मुख नीलाम्बरी वसन व मोरपंख पाग में रसिक-रमण छवि।", ["बसंती", "राधारमण", "नील", "मुकुट", "शृंगार"]),
    ("PHOTO-2026-12-11-20-21-04.jpg", "radharaman-basant-surajmukhi-firozi-mukharavind", "सूरजमुखी बसन्ती मुखारविंद", "श्री राधारमण मन्दिर, वृन्दावन", 0.22, "गौराङ्ग-बसंती", "पीत सूरजमुखी पुष्पों की आभा में नील-पाग व हीरक-श्रृंगार सहित श्री राधारमण जू।", ["सूरजमुखी", "बसंती", "बसंत", "राधारमण", "मुखारविंद"]),
    ("WhatsApp Image 2026-12-11 at 21.46.32.jpeg", "radharaman-swarna-jaali-kesariya-sewa", "स्वर्ण जाली केसरी सेवा", "श्री राधारमण मन्दिर, वृन्दावन", 0.28, "पटमण्डप", "केसरी दमकती जाली पिछवाई के मध्य श्वेत-नील वसन में नित्य सेवा झांकी।", ["मण्डप", "केसरी", "राधारमण", "सेवा"]),
    ("WhatsApp Image 2026-12-11 at 21.46.33 (1).jpeg", "radharaman-sharad-chandrika-rajshahi", "राजशाही मुक्ता-चन्द्रिका शृंगार", "श्री राधारमण मन्दिर, वृन्दावन", 0.22, "राधारमण शृंगार", "बैंगनी-गुलाबी ज़री, गोल स्वर्ण चन्द्रिका व मुक्ता-हार में अनुपम रूप माधुरी।", ["चन्द्रिका", "राधारमण", "शृंगार", "मुकुट"]),
    ("WhatsApp Image 2026-12-11 at 21.46.33 (2).jpeg", "radharaman-shwet-chatri-rajat-temple", "रजत छत्री मन्दिर महल", "श्री राधारमण मन्दिर, वृन्दावन", 0.34, "धाम", "नक्काशीदार संपूर्ण रजत छत्री सिंहासन व तारकांकित नील पिछवाई का विहंगम दर्शन।", ["मन्दिर", "रजत", "सिंहासन", "धाम", "राधारमण"]),
    ("WhatsApp Image 2026-12-11 at 21.46.33.jpeg", "radharaman-tarakankit-neel-patka-sewa", "तारकांकित नीलाम्बर सेवा", "श्री राधारमण मन्दिर, वृन्दावन", 0.30, "राधारमण शृंगार", "स्वर्ण सितारों जड़ित नील पिछवाई के समक्ष गजरा-पुष्प व बागा धारण किए ठाकुर जी।", ["नीलाम्बर", "राधारमण", "शृंगार", "तारा"]),
    ("WhatsApp Image 2026-12-11 at 21.46.34 (2).jpeg", "radharaman-mangala-aarti-archana-darshan", "मंगला आरती अर्चना सेवा", "श्री राधारमण मन्दिर, वृन्दावन", 0.32, "प्रभात आरती", "प्रातः आरती दीप उतारते पुजारी जी व रक्त वसन में विराजमान श्री राधारमण सरकार।", ["मंगला", "आरती", "सेवा", "प्रभात", "राधारमण"]),
    ("WhatsApp Image 2026-12-11 at 21.46.35 (1).jpeg", "radharaman-rajat-toran-yugal-gadi", "रजत सिंहासन युगल गद्दी", "श्री राधारमण मन्दिर, वृन्दावन", 0.34, "पटमण्डप", "लता-पुष्प वृन्दावन पिछवाई व रजत मेहराब आसन पर श्री ठाकुर व गद्दी सेवा।", ["गद्दी", "युगल", "राधारमण", "सिंहासन"]),
    ("WhatsApp Image 2026-12-11 at 21.46.35.jpeg", "radharaman-shringari-swarna-moti-mukut", "मुक्ता-कुण्डल स्वर्ण मुकुट", "श्री राधारमण मन्दिर, वृन्दावन", 0.22, "राधारमण शृंगार", "मोतियों व केसर-पीत अलंकरण से सुशोभित विशाल स्वर्ण मुकुट व मुस्कुराते नेत्र।", ["मुकुट", "स्वर्ण", "कुण्डल", "राधारमण", "नेत्र"]),
    ("WhatsApp Image 2026-12-11 at 21.46.37 (1).jpeg", "radharaman-basanti-pushpa-shyam-chhavi", "पीत कुसुम-आभा श्याम", "श्री राधारमण मन्दिर, वृन्दावन", 0.24, "गौराङ्ग-बसंती", "पीले गेंदा-सूरजमुखी के पार्श्व में पन्ना-नीलमणि पाग व वेणु धारण किए प्रभु।", ["बसंत", "पुष्प", "श्याम", "राधारमण", "वेणु"]),
    ("WhatsApp Image 2026-12-11 at 21.46.37 (2).jpeg", "radharaman-neel-parda-gambhir-jhanki", "नील-पर्दा गम्भीर झांकी", "श्री राधारमण मन्दिर, वृन्दावन", 0.34, "संध्या", "गहन नीले मखमली पर्दे व रजत आसन पर बैंगनी-गुलाबी शृंगार की शांत झांकी।", ["संध्या", "नील", "राधारमण", "सिंहासन"]),
    ("WhatsApp Image 2026-12-11 at 21.46.37.jpeg", "radharaman-rakt-kalabattu-gaddi-sewa", "कशीदा-आसन गद्दी सेवा", "श्री राधारमण मन्दिर, वृन्दावन", 0.32, "राधारमण शृंगार", "कालाबत्तू गोटा व जामुनी वसन में विराजमान श्री राधारमण जू व पावन पाटे की झांकी।", ["गद्दी", "शृंगार", "राधारमण", "सेवा"]),
    ("WhatsApp Image 2026-12-11 at 21.46.39 (1).jpeg", "radharaman-begani-ghunghroo-paduka-sewa", "बैंगनी रेशम घूँघरू सेवा", "श्री राधारमण मन्दिर, वृन्दावन", 0.38, "चरण कमल", "बैंगनी मखमली किनारी व स्वर्ण कामदानी आसन पर विराजित श्री चरण-नूपुर।", ["चरण", "नूपुर", "बैंगनी", "राधारमण"]),
    ("WhatsApp Image 2026-12-11 at 21.46.39 (2).jpeg", "radharaman-nandi-chauk-deepa-aarti", "नन्दी-चौकी पंच-आरती दीप", "श्री राधारमण मन्दिर, वृन्दावन", 0.38, "संध्या आरती", "नक्काशीदार चौकी व कांस्य आरती में जलती चार प्रज्वलित ज्योतियाँ।", ["आरती", "दीप", "ज्योति", "संध्या", "आराधना"]),
    ("WhatsApp Image 2026-12-11 at 21.46.39 (3).jpeg", "radharaman-deep-neelambari-parda-sinhasan", "गहन नीलाम्बर रजत दरबार", "श्री राधारमण मन्दिर, वृन्दावन", 0.36, "पटमण्डप", "नील मखमली पट के भीतर पीत पुष्प सज्जा व स्वर्ण छत्र युक्त विशाल सिंहासन।", ["दरबार", "सिंहासन", "राधारमण", "नीलाम्बर"]),
    ("WhatsApp Image 2026-12-11 at 21.46.39.jpeg", "radharaman-pushpa-kashida-shwet-poshak", "श्वेत कशीदा पुष्प शृंगार", "श्री राधारमण मन्दिर, वृन्दावन", 0.32, "राधारमण शृंगार", "श्वेत-गुलाबी कशीदाकारी पोशाक व कुसुम गजरे में कोमल सलोना दर्शन।", ["श्वेत", "पुष्प", "शृंगार", "राधारमण"]),
    ("WhatsApp Image 2026-12-11 at 21.46.40 (2).jpeg", "radharaman-morpankh-firozi-satins-darshan", "फ़िरोज़ी रेशम-साटन शृंगार", "श्री राधारमण मन्दिर, वृन्दावन", 0.34, "पटमण्डप", "आभायुक्त फ़िरोज़ी साटन पोशाक व रजत छत्र के नीचे विराजित श्री विग्रह।", ["फ़िरोज़ी", "सिंहासन", "राधारमण", "छत्र"]),
    ("WhatsApp Image 2026-12-11 at 21.46.40.jpeg", "radharaman-kamal-vedika-ratna-bansi", "स्वर्ण वेदी व रत्न-वंशी चरण", "श्री राधारमण मन्दिर, वृन्दावन", 0.40, "चरण कमल", "पुष्प-वेदी व पल्लव नूपुरों संग विराजित स्वर्ण-रत्न जड़ित मुरली व श्री चरण।", ["वेदी", "चरण", "मुरली", "राधारमण", "नूपुर"]),
    ("WhatsApp Image 2026-12-11 at 21.46.41 (1).jpeg", "radharaman-shwet-fagun-rakt-pag", "फागुन श्वेत पट रक्त-पाग", "श्री राधारमण मन्दिर, वृन्दावन", 0.32, "गौराङ्ग-बसंती", "शीत श्वेत दुशाला, आसमानी आसन व लाल पाग में शांत एकांत दर्शन।", ["फागुन", "श्वेत", "राधारमण", "पाग"]),
    ("WhatsApp Image 2026-12-11 at 21.46.41 (2).jpeg", "radharaman-neel-patka-gendaphool-mala", "नील गोटा-बागा गेंदा माला", "श्री राधारमण मन्दिर, वृन्दावन", 0.24, "राधारमण शृंगार", "नील मखमली बागा, श्वेत-पीत पुष्प हार व नयनाभिराम हीरक-तिलक छवि।", ["तिलक", "माला", "गेंदा", "राधारमण", "बागा"]),
    ("WhatsApp Image 2026-12-11 at 21.46.41 (3).jpeg", "radharaman-garbhagriha-mahadwar-sinhasan", "गर्भगृह महाद्वार सिंहासन", "श्री राधारमण मन्दिर, वृन्दावन", 0.36, "धाम", "नक्काशीदार श्याम गर्भगृह कपाट के भीतर नीले पट संग भव्य रजत दरबार।", ["गर्भगृह", "मंदिर", "धाम", "राधारमण"]),
    ("WhatsApp Image 2026-12-11 at 21.46.41.jpeg", "radharaman-asmani-sindoori-pag-thade", "आसमानी-केसरी ठाड़े दर्शन", "श्री राधारमण मन्दिर, वृन्दावन", 0.24, "प्रभात", "लाल पगड़ी व श्वेत-सलेटी धारीदार पोशाक में खड़ा भव्य ठाकुर दर्शन।", ["ठाड़े", "राधारमण", "पगड़ी", "प्रभात"]),
    ("WhatsApp Image 2026-12-11 at 21.46.42 (1).jpeg", "radharaman-panchaarti-nikat-mukharavind", "आरती-आलोक मुखारविंद", "श्री राधारमण मन्दिर, वृन्दावन", 0.26, "संध्या आरती", "प्रज्वलित पंच-आरती बत्तियों के पावन आलोक में दमकते श्री राधारमण लाल।", ["आरती", "आलोक", "मुखारविंद", "राधारमण"]),
    ("WhatsApp Image 2026-12-11 at 21.46.42 (2).jpeg", "radharaman-sindoori-sindoor-mandap-sewa", "सुवर्ण-मण्डप गोधूलि सेवा", "श्री राधारमण मन्दिर, वृन्दावन", 0.34, "संध्या", "नील पट व रजत गद्दी के मध्य सिन्दूरी गजरे में संध्या सेवा दर्शन।", ["संध्या", "गद्दी", "सिंहासन", "राधारमण"]),
    ("WhatsApp Image 2026-12-11 at 21.46.42 (3).jpeg", "radharaman-swarna-pag-genda-chhavi", "सुवर्ण पाग गुलाबी बागा", "श्री राधारमण मन्दिर, वृन्दावन", 0.24, "राधारमण शृंगार", "सुवर्ण जरीदार पाग, गुलनार पटुका व मोगरा पुष्प हार सहित मधुराकृति।", ["पाग", "मोगरा", "राधारमण", "शृंगार"]),
    ("WhatsApp Image 2026-12-11 at 21.46.42.jpeg", "radharaman-soneri-bansi-anguli-madhuri", "सोनहरी बाँसुरी अंगुलि-माधुरी", "श्री राधारमण मन्दिर, वृन्दावन", 0.32, "वेणु माधुरी", "स्वर्ण वंशी व लटकती रत्न घंटी पर टिके श्री हस्तों का दुर्लभ निकट दर्शन।", ["बाँसुरी", "वेणु", "रत्न", "राधारमण"]),
    ("WhatsApp Image 2026-12-11 at 21.46.43 (2).jpeg", "radharaman-kusum-chitrakari-rang-mahal", "कुसुम-चित्रकारी रंगमहल झांकी", "श्री राधारमण मन्दिर, वृन्दावन", 0.34, "पटमण्डप", "लाल-गुलाबी कुंज द्वार भित्तिचित्र के सम्मुख राधारमण व श्री राधा-प्रतीक दर्शन।", ["रंगमहल", "कुंज", "राधारमण", "मण्डप"]),
    ("WhatsApp Image 2026-12-11 at 21.46.43.jpeg", "radharaman-lal-zardozi-maharaj-sinhasan", "लाल ज़री महासिंहासन", "श्री राधारमण मन्दिर, वृन्दावन", 0.34, "राधारमण शृंगार", "संपूर्ण रक्त-लाल ज़री घेर व रजत छत्र के तले विराजित श्री राधारमण सरकार।", ["सिंहासन", "ज़री", "राधारमण", "रक्त"]),
    ("WhatsApp Image 2026-12-11 at 21.46.44 (1).jpeg", "radharaman-kesariya-utsaah-neel-parda", "केसरिया उत्सव रजत आसन", "श्री राधारमण मन्दिर, वृन्दावन", 0.34, "प्रभात", "ज्वलंत केसरिया-लाल रेशमी वसन में प्रमुदित प्रातःकालीन राधारमण दर्शन।", ["केसरिया", "उत्सव", "प्रभात", "राधारमण"]),
    ("WhatsApp Image 2026-12-11 at 21.46.44 (2).jpeg", "radharaman-nilambari-harit-mahal-sinhasan", "हरित कुञ्ज श्वेत दरबार", "श्री राधारमण मन्दिर, वृन्दावन", 0.32, "पटमण्डप", "वृन्दा-लता हरित कपाट में श्वेत वसन व रजत सिंहासन पर राधारमण जू।", ["कुञ्ज", "श्वेत", "राधारमण", "सिंहासन"]),
    ("WhatsApp Image 2026-12-11 at 21.46.44 (3).jpeg", "radharaman-basanti-kusum-rajat-gadi", "बसन्ती कुसुम रजत गद्दी", "श्री राधारमण मन्दिर, वृन्दावन", 0.34, "गौराङ्ग-बसंती", "पीत बसन्ती पुष्प-मुद्रित वसन व नील गद्दी आसन का मनोहारी दर्शन।", ["बसंत", "पीत", "पुष्प", "राधारमण"]),
    ("WhatsApp Image 2026-12-11 at 21.46.44.jpeg", "radharaman-pashmina-gambhir-sandhya", "पश्मीना संध्या शयन सेवा", "श्री राधारमण मन्दिर, वृन्दावन", 0.32, "शयन", "गुलाबी शीत-पट, नील रजाई व शांतिपूर्ण गोधूलि सेवा में श्री राधारमण लाल।", ["शयन", "संध्या", "राधारमण", "शीत"]),
    ("WhatsApp Image 2026-12-11 at 21.46.45 (1).jpeg", "radharaman-rajat-gardi-nilambari-sewa", "राजत गद्दी नीलाम्बरी सेवा", "श्री राधारमण मन्दिर, वृन्दावन", 0.34, "पटमण्डप", "नीले दुशाले व रेशमी धारीदार पोशाक संग रजत सिंहासन का कोमल दर्शन।", ["गद्दी", "नीलाम्बरी", "राधारमण", "सेवा"]),
    ("WhatsApp Image 2026-12-11 at 21.46.45 (2).jpeg", "radharaman-hemant-shwet-feta-pag", "श्वेत रत्न-फेटा पाग छवि", "श्री राधारमण मन्दिर, वृन्दावन", 0.30, "राधारमण शृंगार", "रक्त पगड़ी पर श्वेत जरीदार बंध व मुक्ताहार से विभूषित श्री विग्रह दर्शन।", ["पाग", "श्वेत", "राधारमण", "फेटा"]),
    ("WhatsApp Image 2026-12-11 at 21.46.45.jpeg", "radharaman-kamod-firozi-gher-harit", "फ़िरोज़ी घेर हरित लता आसन", "श्री राधारमण मन्दिर, वृन्दावन", 0.36, "पटमण्डप", "हरित-केसरी आसन पर सुशोभित फ़िरोज़ी चाँद-सितारे वाली घेर पोशाक।", ["फ़िरोज़ी", "सिंहासन", "राधारमण", "हरित"]),
    ("WhatsApp Image 2026-12-11 at 21.46.49 (3).jpeg", "radharaman-neela-mor-mukut-kardhani", "नीलाम्बर मोर-पाग करधनी", "श्री राधारमण मन्दिर, वृन्दावन", 0.24, "राधारमण शृंगार", "आकाशी नील पोशाक, गुलाबी लहरिया पाग व दिव्य रत्नजड़ित मुस्कान।", ["लहरिया", "पाग", "राधारमण", "नीलाम्बर"]),
    ("WhatsApp Image 2026-12-11 at 21.46.50 (1).jpeg", "radharaman-firozi-lahariya-nikat-mukharavind", "लहरिया पाग निकट मुखारविंद", "श्री राधारमण मन्दिर, वृन्दावन", 0.24, "राधारमण शृंगार", "गुलाबी लहरिया पाग व मुक्ताहार में दमकता श्री राधारमण जू का निकट मुख।", ["मुखारविंद", "लहरिया", "राधारमण", "तिलक"]),
    ("WhatsApp Image 2026-12-11 at 21.46.50 (2).jpeg", "radharaman-firozi-bazu-bandh-venu-nikat", "फ़िरोज़ी बाजूबंद व वेणु", "श्री राधारमण मन्दिर, वृन्दावन", 0.34, "वेणु माधुरी", "फ़िरोज़ी कफ, रत्नजड़ित बाजूबंद व मधुर वंशी पर शोभित श्री हस्त।", ["बाजूबंद", "वेणु", "राधारमण", "हस्त"]),
    ("WhatsApp Image 2026-12-11 at 21.46.50 (3).jpeg", "radharaman-neel-basanti-simhasan-aarti", "नील-बसन्ती रजत छत्र झांकी", "श्री राधारमण मन्दिर, वृन्दावन", 0.32, "संध्या", "नील-रक्त पिछवाई में श्वेत-सुवर्ण पोशाक और ऊर्ध्व छत्र सहित राजसी झांकी।", ["छत्र", "सिंहासन", "राधारमण", "संध्या"]),
    ("WhatsApp Image 2026-12-11 at 21.46.50.jpeg", "radharaman-hem-tarak-gadi-patti", "सुवर्ण-तारक गद्दी पाटी झांकी", "श्री राधारमण मन्दिर, वृन्दावन", 0.32, "राधारमण शृंगार", "गहरा बैंगनी-नील दरबार, जरीदार पीत वसन व पावन गद्दी आसन दर्शन।", ["दरबार", "गद्दी", "राधारमण", "पीत"]),
    ("WhatsApp Image 2026-12-11 at 21.46.51.jpeg", "radharaman-saral-silver-chandrika-thade", "रजत-चन्द्रिका एकाकी ठाड़े दर्शन", "श्री राधारमण मन्दिर, वृन्दावन", 0.24, "राधारमण शृंगार", "पीत-गुलाबी धारीदार पीताम्बर व विशाल रजत चन्द्रिका सहित शांत खड़े दर्शन।", ["चन्द्रिका", "ठाड़े", "राधारमण", "पीताम्बर"]),
]


def compute_dhash(im: Image.Image, size: int = 8) -> int:
    gray = im.convert("L").resize((size + 1, size), Image.Resampling.LANCZOS)
    px = list(gray.get_flattened_data()) if hasattr(gray, "get_flattened_data") else list(gray.getdata())
    bits = 0
    for r in range(size):
        for c in range(size):
            bits = (bits << 1) | (1 if px[r * (size + 1) + c] > px[r * (size + 1) + c + 1] else 0)
    return bits


def sig64(im: Image.Image) -> Image.Image:
    return im.convert("RGB").resize((64, 64), Image.Resampling.LANCZOS)


def verify_and_transcode(src_dir: Path = SRC_DIR, curated_plates=CURATED_PLATES, default_geo: str = "Vrindavan, Mathura, Uttar Pradesh, India"):
    OUT_FULL.mkdir(parents=True, exist_ok=True)
    OUT_THUMB.mkdir(parents=True, exist_ok=True)

    # Build deduplication index of all existing repo plates EXCEPT slugs being regenerated
    target_slugs = {row[1] for row in curated_plates}
    repo_hashes = []
    for pat in [
        "public/assets/darshan/*.webp",
        "public/media/darshan/*.webp",
        "public/assets/temples/*.webp",
        "public/assets/saints/*.webp",
    ]:
        for p in sorted(glob.glob(str(ROOT / pat))):
            if "-thumb." in p or "/thumbs/" in p:
                continue
            stem = Path(p).stem
            if stem in target_slugs:
                continue
            with Image.open(p) as im:
                im_t = ImageOps.exif_transpose(im)
                repo_hashes.append((p, compute_dhash(im_t), sig64(im_t)))

    seen_batch = []
    ingested_records = []
    skipped = []

    def handle_entry(row):
        fname, slug, label, mandir, focus_y, tag, seo_caption, keywords = row[:8]
        row_geo = row[8] if len(row) > 8 and row[8] else default_geo
        src_path = src_dir / fname
        if not src_path.exists():
            raise FileNotFoundError(f"Missing source file: {src_path}")

        with Image.open(src_path) as raw_im:
            im = ImageOps.exif_transpose(raw_im).convert("RGB")
            dh = compute_dhash(im)
            s = sig64(im)

            for ep, edh, esig in repo_hashes:
                hd = (dh ^ edh).bit_count()
                if hd <= 6:
                    return ("dup-repo-dhash", fname, ep, hd)
                rmse = sum(ImageStat.Stat(ImageChops.difference(s, esig)).rms) / 3.0
                if rmse < 32:
                    return ("dup-repo-rmse", fname, ep, rmse)

            for bf, bdh, bsig in seen_batch:
                hd = (dh ^ bdh).bit_count()
                if hd <= 6:
                    return ("dup-batch-dhash", fname, bf, hd)
                rmse = sum(ImageStat.Stat(ImageChops.difference(s, bsig)).rms) / 3.0
                if rmse < 26:
                    return ("dup-batch-rmse", fname, bf, rmse)

            seen_batch.append((fname, dh, s))

            w, h = im.size
            if max(w, h) > 1400:
                scale = 1400.0 / max(w, h)
                w, h = max(1, round(w * scale)), max(1, round(h * scale))
                im_full = im.resize((w, h), Image.Resampling.LANCZOS)
            else:
                im_full = im

            full_out = OUT_FULL / f"{slug}.webp"
            thumb_out = OUT_THUMB / f"{slug}.webp"
            im_full.save(full_out, "WEBP", quality=83, method=6)

            t_scale = 480.0 / max(w, h)
            tw, th = max(1, round(w * t_scale)), max(1, round(h * t_scale))
            im_thumb = im_full.resize((tw, th), Image.Resampling.LANCZOS)
            im_thumb.save(thumb_out, "WEBP", quality=78, method=6)

            return {
                "id": f"r2-{slug}",
                "slug": slug,
                "src": f"/media/darshan/{slug}.webp",
                "thumbSrc": f"/media/darshan/thumbs/{slug}.webp",
                "label": label,
                "mandir": mandir,
                "focusY": focus_y,
                "width": w,
                "height": h,
                "tag": tag,
                "seoCaption": seo_caption,
                "geo": row_geo,
                "keywords": keywords,
                "fullBytes": full_out.stat().st_size,
                "thumbBytes": thumb_out.stat().st_size,
            }

    for row in curated_plates:
        res = handle_entry(row)
        if isinstance(res, tuple):
            skipped.append(res)
        else:
            ingested_records.append(res)

    print(f"Curated unique ingested: {len(ingested_records)} | Skipped duplicates: {len(skipped)}")
    for sk in skipped:
        print("  SKIP:", sk)

    # Merge into existing scripts/r2-darshan-manifest.json without losing existing 75 R2 plates
    existing_manifest = []
    if JSON_OUT.exists():
        existing_manifest = json.loads(JSON_OUT.read_text(encoding="utf-8"))

    by_slug = {r["slug"]: r for r in existing_manifest if r.get("slug")}
    for rec in ingested_records:
        by_slug[rec["slug"]] = rec

    merged = sorted(by_slug.values(), key=lambda r: r["slug"])
    JSON_OUT.write_text(json.dumps(merged, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # Write compact src/data/r2DarshanPlates.ts (all merged records)
    ts_lines = [
        "// Auto-generated by scripts/ingest-r2-sacred-graphics.py & scripts/ingest-downloads-backgrounds.py",
        "// Cloudflare R2 Sacred Darshan WebP Catalog",
        "export interface R2DarshanPlateMeta {",
        "  id: string;",
        "  src: string;",
        "  label: string;",
        "  mandir: string;",
        "  focusY: number;",
        "  width: number;",
        "  height: number;",
        "  tag: string;",
        "  seoCaption: string;",
        "  geo: string;",
        "  keywords: readonly string[];",
        "}",
        "",
        "export const R2_DARSHAN_PLATES: readonly R2DarshanPlateMeta[] = "
        + json.dumps(
            [
                {
                    "id": r["id"],
                    "src": r["src"],
                    "label": r["label"],
                    "mandir": r["mandir"],
                    "focusY": r["focusY"],
                    "width": r["width"],
                    "height": r["height"],
                    "tag": r["tag"],
                    "seoCaption": r["seoCaption"],
                    "geo": r["geo"],
                    "keywords": r["keywords"],
                }
                for r in merged
            ],
            ensure_ascii=False,
            indent=2,
        )
        + ";\n",
    ]
    TS_OUT.write_text("\n".join(ts_lines), encoding="utf-8")

    total_new_kb = sum(r["fullBytes"] + r["thumbBytes"] for r in ingested_records) / 1024.0
    print(f"Wrote {len(ingested_records)} new WebP pairs ({total_new_kb/1024:.2f} MB total) | Manifest total = {len(merged)} plates")
    return ingested_records


def upload_r2(local_path: Path, r2_key: str):
    env = os.environ.copy()
    if CF_TOKEN:
        env["CLOUDFLARE_API_TOKEN"] = CF_TOKEN
    cmd = [
        "npx",
        "wrangler",
        "r2",
        "object",
        "put",
        f"{BUCKET}/{r2_key}",
        f"--file={local_path}",
        "--content-type=image/webp",
        "--cache-control=public, max-age=31536000, immutable",
        "--remote",
    ]
    res = subprocess.run(cmd, cwd=str(ROOT), env=env, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"R2 upload failed for {r2_key}: {res.stderr or res.stdout}")
    return r2_key


def main(src_dir: Path = SRC_DIR, curated_plates=CURATED_PLATES, default_geo: str = "Vrindopnishad, Vrindavan, Uttar Pradesh, India"):
    records = verify_and_transcode(src_dir=src_dir, curated_plates=curated_plates, default_geo=default_geo)
    if "--skip-upload" in sys.argv:
        return
    if not records:
        print("No new records to upload.")
        return

    tasks = []
    for r in records:
        slug = r["slug"]
        tasks.append((OUT_FULL / f"{slug}.webp", f"media/darshan/{slug}.webp"))
        tasks.append((OUT_THUMB / f"{slug}.webp", f"media/darshan/thumbs/{slug}.webp"))

    print(f"Uploading {len(tasks)} new WebP objects to Cloudflare R2 `{BUCKET}` (10 workers)...")
    done = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=10) as ex:
        futs = [ex.submit(upload_r2, lp, rk) for lp, rk in tasks]
        for fut in concurrent.futures.as_completed(futs):
            fut.result()
            done += 1
            if done % 25 == 0 or done == len(tasks):
                print(f"  Uploaded {done}/{len(tasks)} objects to R2...")
    print("ALL NEW DEDUPLICATED BACKGROUNDS UPLOADED TO R2 SUCCESSFULLY!")


if __name__ == "__main__":
    main()
