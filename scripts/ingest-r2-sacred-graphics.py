#!/usr/bin/env python3
"""
Converts all 75 sacred artworks in /Users/sakhi/Downloads/newLordKrishn into:
  1. High-resolution SEO-named WebP plates in public/media/darshan/<slug>.webp (Google Discover >=1024px)
  2. Fast 480px WebP thumbnails in public/media/darshan/thumbs/<slug>.webp (60fps mobile cards & filmstrips)
  3. Typed catalog src/data/r2DarshanPlates.ts + scripts/r2-darshan-manifest.json
  4. Parallel upload of all 150 WebP objects to Cloudflare R2 bucket `vrindopnishad-media`
"""
import concurrent.futures
import json
import os
import subprocess
import sys
import unicodedata
from pathlib import Path
from PIL import Image

SRC_DIR = Path("/Users/sakhi/Downloads/newLordKrishn")
ROOT = Path(__file__).resolve().parent.parent
OUT_FULL = ROOT / "public" / "media" / "darshan"
OUT_THUMB = OUT_FULL / "thumbs"
TS_OUT = ROOT / "src" / "data" / "r2DarshanPlates.ts"
JSON_OUT = ROOT / "scripts" / "r2-darshan-manifest.json"

CF_TOKEN = os.environ.get("CLOUDFLARE_API_TOKEN", "")
BUCKET = "vrindopnishad-media"

# Handcrafted semantic catalog keyed by normalized NFC filename (without .png)
CATALOG = {
    "Butter Mischief with Krishna and Friends": (
        "bal-krishna-makhan-leela-gwal-bal-gokul",
        "ग्वाल-बाल माखन लीला",
        "श्री नन्दभवन, गोकुल धाम",
        0.42,
        "माखन लीला",
        "गोकुल के नन्दभवन में ग्वाल-बाल सखाओं संग बाल कृष्ण की आनंदमयी माखन चोरी व दधि-मंथन लीला (Bal Krishna Makhan Mischief with Friends in Gokul).",
        "Gokul, Mathura, Uttar Pradesh, India",
        ["माखन", "makhan", "butter", "गोकुल", "gokul", "सूरदास", "surdas", "बाल", "ग्वाल", "नन्द"],
    ),
    "Child Rama at Sunrise by the Sarayu": (
        "bal-rama-sarayu-sunrise-prarthana-ayodhya",
        "सरयू प्रभात बाल राम",
        "पावन सरयू तट, श्री अयोध्या धाम",
        0.38,
        "रामायण",
        "अयोध्या धाम में पावन सरयू नदी के स्वर्णिम सूर्योदय तट पर करबद्ध ध्यानस्थ बाल श्री राम का दिव्य दर्शन (Child Lord Rama at Sunrise by the Sarayu River in Ayodhya).",
        "Ayodhya, Uttar Pradesh, India",
        ["राम", "rama", "अयोध्या", "ayodhya", "सरयू", "रामायण", "तुलसीदास", "वाल्मीकि", "बालकाण्ड"],
    ),
    "Child Shiva Amid Himalayan Sunrise": (
        "bal-shiva-himalayan-sunrise-kailash-darshan",
        "कैलाश प्रभात बाल शिव",
        "स्वर्णिम हिमालय कैलाश शिखर",
        0.36,
        "शिव उपासना",
        "स्वर्णिम हिमालय सूर्योदय की आभा में विराजमान बाल भगवान शिव का शांत एवं तेजस्वी कैलाश दर्शन (Child Lord Shiva Amid Himalayan Sunrise at Kailash).",
        "Kailash Himalaya, India",
        ["शिव", "shiva", "कैलाश", "शंकर", "रुद्र", "स्तोत्र", "प्रभात", "हिमालय"],
    ),
    "Cosmic Dewdrop Wonder_ Little Krishna": (
        "bal-krishna-cosmic-dewdrop-brahmanda-darshan",
        "ब्रह्माण्ड ओस-बिन्दु दर्शन",
        "श्री वृन्दावन दिव्य निकुञ्ज",
        0.40,
        "ब्रह्माण्ड लीला",
        "ओस की दिव्य बूंद में अनंत ब्रह्माण्ड का विस्मय निहारते बाल श्री कृष्ण — भागवत महापुराण लीला दर्शन (Little Krishna Beholding Cosmic Universe in a Dewdrop).",
        "Vrindavan, Mathura, Uttar Pradesh, India",
        ["ब्रह्माण्ड", "भागवत", "bhagavatam", "गीता", "कृष्ण", "विस्मय", "लीला"],
    ),
    "Divine Archer at Sunset": (
        "kodanda-rama-divine-archer-sunset-darshan",
        "कोदण्डधारी श्री रघुनाथ",
        "संध्या आभा, श्री राम दरबार",
        0.34,
        "रामायण",
        "संध्याकालीन स्वर्णिम गगन के समक्ष धनुष-बाण धारण किए धर्मरक्षक कोदण्डधारी भगवान श्री राम (Kodandarama Divine Archer at Golden Sunset).",
        "Ayodhya, Uttar Pradesh, India",
        ["राम", "rama", "धनुष", "कोदण्ड", "रामायण", "युद्धकाण्ड", "लक्ष्मण", "रघुनाथ"],
    ),
    "Golden Bansuri, Lotus and Peacock Emblem": (
        "swarna-bansuri-kamal-mayur-pankh-emblem",
        "स्वर्ण वेणु व कमल प्रतीक",
        "वृन्दोपनिषद् रस-प्रतीक दर्शन",
        0.50,
        "वेणु माधुरी",
        "स्वर्ण बाँसुरी, खिलता पद्म-कमल एवं मोरपंख का दिव्य वृन्दावन रस प्रतीक (Golden Bansuri Flute, Sacred Lotus and Peacock Feather Emblem).",
        "Vrindavan, Mathura, Uttar Pradesh, India",
        ["वेणु", "मुरली", "बाँसुरी", "flute", "कमल", "मोरपंख", "राधावल्लभ", "हित", "हरिदास"],
    ),
    "Golden-Hour Krishna by the River": (
        "yamuna-tira-swarna-sandhya-krishna-darshan",
        "यमुना तीर गोधूलि श्याम",
        "श्री कालिन्दी यमुना तट, वृन्दावन",
        0.35,
        "यमुना लीला",
        "गोधूलि बेला की स्वर्णिम आभा में कालिन्दी यमुना तट पर मंदस्मित नन्दनन्दन श्री कृष्ण (Golden-Hour Lord Krishna by the Sacred Yamuna River).",
        "Keshi Ghat, Vrindavan, Uttar Pradesh, India",
        ["यमुना", "yamuna", "कालिन्दी", "संध्या", "गोधूलि", "घाट", "वृन्दावन"],
    ),
    "Golden-Hour Makhan Handi Festival": (
        "swarna-sandhya-makhan-handi-utsav-gokul",
        "स्वर्णिम माखन हाँडी उत्सव",
        "श्री गोकुल नन्दोत्सव प्रांगण",
        0.42,
        "जन्माष्टमी उत्सव",
        "स्वर्णिम किरणों के मध्य माखन हाँडी उत्सव का आनंद लेते बाल गोपाल व ब्रज सखा (Golden-Hour Makhan Handi Janmashtami Festival in Braj).",
        "Gokul, Mathura, Uttar Pradesh, India",
        ["माखन", "हाँडी", "जन्माष्टमी", "janmashtami", "उत्सव", "गोकुल", "नन्दोत्सव"],
    ),
    "Hanuman’s Dawn Leap Over the Ocean": (
        "hanuman-sundarkand-ocean-leap-dawn-darshan",
        "सुन्दरकाण्ड सिन्धु-लंघन हनुमान",
        "प्रभात सागर लंघन, सुन्दरकाण्ड",
        0.38,
        "हनुमान उपासना",
        "प्रभात सूर्य की अरुणिम आभा में श्री राम मुद्रिका लिए महासागर लंघन करते महावीर पवनपुत्र हनुमान (Lord Hanuman Dawn Leap Over the Ocean in Sundarkand).",
        "Rameswaram, Tamil Nadu, India",
        ["हनुमान", "hanuman", "सुन्दरकाण्ड", "sundarkand", "चालीसा", "पवनपुत्र", "बजरंग", "राम"],
    ),
    "Hanuman’s Leap Toward the Sun": (
        "bal-hanuman-surya-udana-divya-leela",
        "रवि-मण्डल उड्डयन बाल हनुमान",
        "प्रभात गगन, अंजनी-नन्दन लीला",
        0.35,
        "हनुमान उपासना",
        "युग सहस्र योजन पर भानु को मधुर फल जानकर आकाश में छलांग लगाते बाल हनुमान जी (Young Hanuman Leaping Toward the Rising Sun).",
        "Hampi Kishkindha, Karnataka, India",
        ["हनुमान", "hanuman", "चालीसा", "भानु", "सूर्य", "अंजनी", "किष्किन्धा"],
    ),
    "Joyful Child Shiva with Trident and Damaru": (
        "anandamaya-bal-shiva-trishul-damaru-darshan",
        "त्रिशूल-डमरू धारी बाल शिव",
        "श्री कैलाश आनन्द निकेतन",
        0.38,
        "शिव उपासना",
        "त्रिशूल एवं डमरू धारण किए मधुर मुस्कान युक्त बाल सदाशिव महादेव का मंगलकारी दर्शन (Joyful Child Shiva with Trident and Damaru).",
        "Varanasi, Uttar Pradesh, India",
        ["शिव", "shiva", "डमरू", "त्रिशूल", "रुद्राष्टक", "महादेव", "शंकर", "चालीसा"],
    ),
    "Joyful Holi Krishna Celebration": (
        "braj-rangotsav-holi-gulal-krishna-celebration",
        "ब्रज रंगोत्सव गुलाल श्याम",
        "बरसाना-वृन्दावन फाग महोत्सव",
        0.36,
        "फाग व होरी",
        "अबीर-गुलाल की रंगीन फुहारों के मध्य खिलखिलाते ब्रजराज श्री कृष्ण — ब्रज फाग व होरी रसिया उत्सव (Joyful Braj Holi Gulal Celebration with Lord Krishna).",
        "Barsana, Mathura, Uttar Pradesh, India",
        ["होरी", "होली", "holi", "फाग", "phag", "रसिया", "गुलाल", "बसंत", "उत्सव"],
    ),
    "Joyful Krishna Reaching Through Sunlit Petals": (
        "sunlit-pushpa-nikunj-krishna-madhuri",
        "पुष्प-निकुञ्ज स्वर्णिम कन्हैया",
        "श्री वृन्दावन कुसुम वाटिका",
        0.38,
        "निकुञ्ज विहार",
        "धूप से दमकती पुष्प-पंखुड़ियों के मध्य खिलखिलाते सुकुमार श्यामसुन्दर — कुसुम सरोवर निकुञ्ज माधुरी (Joyful Krishna Amid Sunlit Flower Petals in Vrindavan).",
        "Kusum Sarovar, Govardhan, Mathura, India",
        ["पुष्प", "फूल", "निकुंज", "कुसुम", "बसंत", "राधा", "केलिमाल", "ललित"],
    ),
    "Krishna Beneath the Golden Sunset": (
        "godhuli-swarna-astachal-krishna-vrindavan",
        "गोधूलि स्वर्ण-संध्या गोपाल",
        "श्री वृन्दावन गोचारण पथ",
        0.38,
        "संध्या सेवा",
        "स्वर्णिम सूर्यास्त की गोधूलि बेला में शांत-मधुर भाव में खड़े ब्रजमोहन श्री कृष्ण (Lord Krishna Beneath the Golden Sunset of Vrindavan).",
        "Vrindavan, Mathura, Uttar Pradesh, India",
        ["संध्या", "गोधूलि", "आरती", "अष्टयाम", "कल्याण", "गौरी", "वृन्दावन"],
    ),
    "Krishna Boy and the Firefly Glow": (
        "sharad-rajani-jugnu-prakash-bal-krishna",
        "निशि जुगनू-ज्योति बाल श्याम",
        "निधिवन निकुञ्ज रात्रि दर्शन",
        0.40,
        "निशि लीला",
        "शांत रात्रि निकुञ्ज में चमकते जुगनुओं की दिव्य ज्योति निहारते बाल गोपाल (Little Krishna Enchanted by Firefly Glow in Vrindavan Night).",
        "Nidhivan, Vrindavan, Uttar Pradesh, India",
        ["रात्रि", "निशि", "शयन", "निधिवन", "विहाग", "केदार", "कान्हरा"],
    ),
    "Krishna Child Reaching for a Peacock Feather": (
        "bal-krishna-mayur-pankh-kautuk-vrindavan",
        "मोरपंख कौतुक बाल गोविन्द",
        "मोरकुटी गहवरवन, बरसाना",
        0.40,
        "बाल लीला",
        "हवा में लहराते मयूर-पंख को पकड़ने की मधुर चेष्टा करते नटखट बाल गोविन्द (Child Krishna Reaching Playfully for a Peacock Feather).",
        "Morkuti, Barsana, Mathura, India",
        ["मोर", "मयूर", "मोरपंख", "मोरकुटी", "बरसाना", "बाल", "रसखान"],
    ),
    "Krishna Hiding in a Lotus at Dawn": (
        "brahma-muhurta-kamal-dala-krishna-ushakala",
        "उषाकाल कमल-दल श्याम",
        "पावन मानसरोवर पद्म-वन, ब्रज",
        0.42,
        "मंगला प्रभात",
        "प्रभात उषाकाल में खिले सहस्रदल कमल की पंखुड़ियों के मध्य लुका-छिपी करते श्यामसुन्दर (Krishna Hiding Amid Blooming Lotus Petals at Dawn).",
        "Vrindavan, Mathura, Uttar Pradesh, India",
        ["कमल", "प्रभात", "मंगला", "विभास", "भैरव", "ललित", "उषा"],
    ),
    "Krishna Holds the Mountain Through the Storm": (
        "shri-giriraj-govardhan-dharan-leela-vrindavan",
        "श्री गिरिराज गोवर्धन धारण",
        "श्री गोवर्धन पर्वत तलेटी, ब्रज धाम",
        0.38,
        "गोवर्धन लीला",
        "मूसलाधार मेघ-गर्जना के मध्य कनिष्ठिका अंगुली पर श्री गिरिराज गोवर्धन धारण कर ब्रजवासियों की रक्षा करते गिरिधर लाल (Lord Krishna Lifting Mount Govardhan Through the Storm).",
        "Govardhan, Mathura, Uttar Pradesh, India",
        ["गोवर्धन", "govardhan", "गिरिराज", "गिरिधर", "पर्वत", "अन्नकूट", "इन्द्र", "मेघ", "चन्द्रसखी"],
    ),
    "Krishna Joyfully Welcomes the Monsoon": (
        "pavas-varsha-swagat-anand-krishna-malhar",
        "पावस मेघ-मल्हार आनंद",
        "श्री वृन्दावन पावस निकुञ्ज",
        0.38,
        "पावस व मल्हार",
        "सावन की प्रथम फुहारों का बाहें फैलाकर स्वागत करते रसिक नन्दनन्दन — राग मेघ मल्हार दर्शन (Lord Krishna Joyfully Welcoming the Vrindavan Monsoon).",
        "Vrindavan, Mathura, Uttar Pradesh, India",
        ["पावस", "सावन", "मल्हार", "malhar", "वर्षा", "झूलन", "मेघ", "हिंडोला"],
    ),
    "Krishna Peeking Beneath the Basket": (
        "tokari-luka-chhipi-kautuk-bal-gopala",
        "टोकरी लुका-छिपी बाल गोपाल",
        "मैया यशोदा आँगन, नन्दगाँव",
        0.45,
        "वात्सल्य लीला",
        "नन्दभवन के आँगन में बाँस की टोकरी के नीचे छिपकर झांकते नटखट यशोदा-नन्दन (Little Krishna Peeking Playfully Beneath a Wicker Basket).",
        "Nandgaon, Mathura, Uttar Pradesh, India",
        ["यशोदा", "नन्दगाँव", "वात्सल्य", "सूरसागर", "सूरदास", "बाल", "आँगन"],
    ),
    "Krishna Peeking Over a Brass Pot": (
        "pital-kalash-makhan-kautuk-nandlal",
        "स्वर्ण-कलश झांकते नन्दलाल",
        "श्री गोकुल माखन भण्डार",
        0.42,
        "माखन लीला",
        "पीतल के माखन-कलश के पीछे से बड़ी-बड़ी अंखियों से झांकते चंचल नन्दलाल (Bal Krishna Peeking Over a Gleaming Brass Butter Pot).",
        "Gokul, Mathura, Uttar Pradesh, India",
        ["माखन", "कलश", "नन्दलाल", "सूरदास", "गोकुल", "चोरी"],
    ),
    "Krishna Reaching for the Butter Pot": (
        "chhika-makhan-matki-sparsh-bal-krishna",
        "छींका माखन-मटकी स्पर्श",
        "श्री नन्दभवन रसोई, गोकुल",
        0.40,
        "माखन लीला",
        "ऊँचे छींके पर टंगी दधि-माखन की मटकी तक नन्हे कर-कमल बढ़ाते बाल मुकुन्द (Little Krishna Reaching Up for the Hanging Butter Pot).",
        "Gokul, Mathura, Uttar Pradesh, India",
        ["छींका", "माखन", "मटकी", "दधि", "सूरदास", "परमानन्द", "गोकुल"],
    ),
    "Krishna Reaching for the Floating Feather": (
        "pavan-lahar-mayur-pankh-sparsh-krishna",
        "पवन-लहर मयूर-चन्द्रिका",
        "श्री बंशीवट यमुना पुलिन",
        0.38,
        "वेणु व मयूर",
        "स्वर्णिम पवन में तैरती मोर-चन्द्रिका की ओर स्नेहिल हाथ बढ़ाते ब्रजचन्द्र श्याम (Krishna Reaching for a Floating Peacock Feather in Golden Light).",
        "Bansivat, Vrindavan, Uttar Pradesh, India",
        ["बंशीवट", "मोरपंख", "मयूर", "पवन", "वृन्दावन", "श्याम"],
    ),
    "Krishna Shelters Villagers from the Storm": (
        "giridhar-govardhan-brajwasi-raksha-darshan",
        "ब्रजजन-रक्षक श्री गिरिधर लाल",
        "श्री गोवर्धन छत्र-छाया, ब्रज",
        0.40,
        "गोवर्धन लीला",
        "प्रलयंकारी वर्षा से समस्त ब्रजवासियों व गोवंश को गोवर्धन छत्र के नीचे अभय आश्रय देते गिरिधर गोपाल (Giridhari Krishna Sheltering Braj Villagers Under Govardhan).",
        "Govardhan, Mathura, Uttar Pradesh, India",
        ["गोवर्धन", "गिरिधर", "ब्रजवासी", "रक्षा", "शरणागति", "भागवत", "अन्नकूट"],
    ),
    "Krishna and Calf’s Golden Morning": (
        "go-vatsa-swarna-prabhat-gopal-vrindavan",
        "गो-वत्स स्वर्णिम प्रभात",
        "श्री गोपाष्टमी गोचारण वन, ब्रज",
        0.40,
        "गो-सेवा लीला",
        "प्रातःकालीन स्वर्णिम धूप में नन्हे बछड़े के साथ दुलार करते गोपाल श्री कृष्ण (Lord Krishna and Sacred Calf in Golden Vrindavan Morning).",
        "Gokul Vrindavan, Mathura, India",
        ["गौ", "गाय", "बछड़ा", "गोपाल", "गोपाष्टमी", "गोचारण", "प्रभात", "बिलावल"],
    ),
    "Krishna and Calf’s Golden Nuzzle": (
        "kamdhenu-vatsa-sneha-alingan-gopala",
        "धेनु-वत्स स्नेह स्पर्श",
        "श्री नन्दगाँव गोशाला प्रांगण",
        0.42,
        "गो-सेवा लीला",
        "गौ-बछड़े से कपोल सटाकर असीम वात्सल्य लुटाते करुणासिन्धु गोविन्द (Tender Golden Nuzzle Between Bal Krishna and His Beloved Calf).",
        "Nandgaon, Mathura, Uttar Pradesh, India",
        ["गौ", "धेनु", "बछड़ा", "गोविन्द", "नन्दगाँव", "वात्सल्य", "रसखान"],
    ),
    "Krishna and the Enchanted Raindrop": (
        "amrit-varsha-bindu-kautuk-shyam-sundar",
        "अमृत वर्षा-बिन्दु कौतुक",
        "पावस निकुञ्ज, श्री वृन्दावन",
        0.40,
        "पावस व मल्हार",
        "आकाश से झरती मोती-सी वर्षा-बूंद को हथेली पर थामते मुग्ध श्यामसुन्दर (Krishna Enchanted by a Luminous Monsoon Raindrop).",
        "Vrindavan, Mathura, Uttar Pradesh, India",
        ["वर्षा", "पावस", "मल्हार", "बूंद", "सावन", "निकुंज"],
    ),
    "Krishna and the Enchanted Ukhal": (
        "damodar-ukhal-bandhan-yamalarjuna-leela",
        "श्री दामोदर ऊखल-बंधन लीला",
        "यमलार्जुन प्रांगण, श्री गोकुल धाम",
        0.40,
        "दामोदर लीला",
        "कार्तिक मास की पावन दामोदर लीला — ऊखल से बंधे नन्हे कन्हैया द्वारा यमलार्जुन उद्धार का तेजस्वी प्रसंग (Damodar Bal Krishna Pulling the Wooden Ukhal Mortar in Gokul).",
        "Gokul, Mathura, Uttar Pradesh, India",
        ["दामोदर", "damodar", "ऊखल", "कार्तिक", "यशोदा", "भागवत", "गोकुल", "दामोदराष्टक"],
    ),
    "Krishna and the Sparrow at Sunrise": (
        "ushakala-bihag-sparrow-sneha-bal-krishna",
        "प्रभात विहग-स्नेह कन्हैया",
        "श्री वृन्दावन प्रातः निकुञ्ज",
        0.38,
        "मंगला प्रभात",
        "प्रातः अरुणोदय की किरणों में नन्ही गौरैया पक्षी से मधुर संवाद करते करुणामय बाल कृष्ण (Bal Krishna Greeting a Little Sparrow at Golden Sunrise).",
        "Vrindavan, Mathura, Uttar Pradesh, India",
        ["प्रभात", "पक्षी", "विभास", "ललित", "मंगला", "वृन्दावन"],
    ),
    "Krishna at Sunrise by the River": (
        "kalindi-yamuna-arunodaya-krishna-darshan",
        "कालिन्दी अरुणोदय श्याम दर्शन",
        "श्री यमुना पुलिन, वृन्दावन धाम",
        0.36,
        "यमुना लीला",
        "यमुना जी के शांत जल-तट पर प्रातःकालीन सूर्य की स्वर्ण-रश्मियों में शोभायमान श्री कृष्ण (Lord Krishna at Arunodaya Sunrise by the Yamuna River).",
        "Vrindavan, Mathura, Uttar Pradesh, India",
        ["यमुना", "कालिन्दी", "प्रभात", "सूर्योदय", "बिलावल", "आसावरी", "घाट"],
    ),
    "Krishna’s Butter-Splattered Frog Surprise": (
        "makhan-manduka-hasya-kautuk-bal-krishna",
        "माखन-मण्डूक हास्य कौतुक",
        "श्री गोकुल कुंज आँगन",
        0.42,
        "बाल लीला",
        "माखन खाते समय नन्हे मेंढक के उछलने पर खिलखिलाकर हँसते माखन-लिप्त बाल गोपाल (Butter-Splattered Little Krishna Laughing in Joyful Surprise).",
        "Gokul, Mathura, Uttar Pradesh, India",
        ["माखन", "हास्य", "बाल", "गोकुल", "सूरदास", "कौतुक"],
    ),
    "Krishna’s Butterfly Moment": (
        "kusum-titli-madhurya-nikunj-gopala",
        "कुसुम-तितली निकुञ्ज माधुरी",
        "श्री सेवाकुञ्ज पुष्प वन, वृन्दावन",
        0.38,
        "निकुञ्ज विहार",
        "सेवाकुञ्ज की पुष्प-वाटिका में नन्ही रंगीन तितली को निहारते कोमल-हृदय नन्दलाल (Little Krishna Sharing a Gentle Moment with a Glowing Butterfly).",
        "Seva Kunj, Vrindavan, Uttar Pradesh, India",
        ["तितली", "पुष्प", "सेवाकुंज", "निकुंज", "बसंत", "कोमल"],
    ),
    "Krishna’s Firefly of Wonder": (
        "nikunj-nishant-khadyot-jyoti-shyam",
        "निकुञ्ज खद्योत-ज्योति विस्मय",
        "श्री वृन्दावन रात्रि कुञ्ज",
        0.38,
        "निशि लीला",
        "अंधियारी कुञ्ज-गली में नन्हे जुगनू की स्वर्णिम आभा से आलोकित श्यामसुन्दर का मुखारविन्द (Krishna's Radiant Face Lit by a Magical Firefly at Night).",
        "Vrindavan, Mathura, Uttar Pradesh, India",
        ["जुगनू", "रात्रि", "मुखारविन्द", "केदार", "कान्हरा", "विहाग"],
    ),
    "Krishna’s Flute and Sparrow at Sunrise": (
        "venu-madhuri-bihag-prabhat-shyam-sundar",
        "प्रभात वेणु-नाद व विहग",
        "श्री बंशीवट अरुणोदय, वृन्दावन",
        0.36,
        "वेणु माधुरी",
        "स्वर्णिम सूर्योदय में बाँसुरी पर बैठी नन्ही चिड़िया को प्रेमपूर्वक निहारते मुरलीधर श्याम (Muralidhar Krishna with a Sparrow Perched on His Golden Flute at Sunrise).",
        "Bansivat, Vrindavan, Uttar Pradesh, India",
        ["वेणु", "मुरली", "बाँसुरी", "बंशीवट", "प्रभात", "विभास", "हरिवंश", "हरिदास"],
    ),
    "Krishna’s Flute at Sunrise": (
        "bansivat-prabhat-murali-naad-krishna",
        "बंशीवट प्रभात मुरली-नाद",
        "श्री बंशीवट तट, वृन्दावन धाम",
        0.36,
        "वेणु माधुरी",
        "उषाकाल की स्वर्ण-किरणों में अधरों पर मुरली धरे त्रिभुवन-मोहन वेणुगोपाल (Venugopal Krishna Playing Divine Flute at Golden Sunrise).",
        "Bansivat, Vrindavan, Uttar Pradesh, India",
        ["मुरली", "वेणु", "बंशीवट", "प्रभात", "भैरव", "बिलावल", "ललित", "हित चौरासी"],
    ),
    "Krishna’s Garden Glimpse": (
        "nikunj-lata-jhanki-darshan-bihari-ji",
        "निकुञ्ज-लता झांकी दर्शन",
        "श्री निधिवन लता-मण्डप, वृन्दावन",
        0.38,
        "निकुञ्ज विहार",
        "हरी-भरी निकुञ्ज लताओं के झुरमुट से मधुर झांकी देते कुञ्जबिहारी श्री कृष्ण (Glimpse of Kunjbihari Krishna Through Lush Vrindavan Garden Vines).",
        "Nidhivan, Vrindavan, Uttar Pradesh, India",
        ["कुंज", "निकुंज", "लता", "झांकी", "बिहारी", "हरिदास", "केलिमाल"],
    ),
    "Krishna’s Golden Hour Tug-of-War": (
        "godhuli-go-vatsa-krida-gopal-braj",
        "गोधूलि गो-वत्स क्रीड़ा",
        "श्री ब्रज गोचारण चरागाह",
        0.42,
        "गो-सेवा लीला",
        "संध्या की स्वर्ण-धूलि में अपने प्यारे बछड़े संग स्नेहमयी रस्साकशी क्रीड़ा करते बाल गोपाल (Playful Golden-Hour Tug-of-War Between Bal Krishna and His Calf).",
        "Gokul, Mathura, Uttar Pradesh, India",
        ["बछड़ा", "गौ", "क्रीड़ा", "गोधूलि", "गोचारण", "रसखान"],
    ),
    "Krishna’s Heart in the Rain-Steamed Window": (
        "pavas-gavaksh-prema-chinha-shyam-sundar",
        "पावस गवाक्ष प्रेम-संदेश",
        "श्री वृन्दावन निकुञ्ज झरोखा",
        0.38,
        "प्रेम भक्ति",
        "वर्षा-भीगी ओस-वाष्पित खिड़की पर अपनी नन्ही अंगुली से प्रेम-चिह्न उकेरते अनुरागी श्याम (Little Krishna Drawing a Heart on a Rain-Misted Window).",
        "Vrindavan, Mathura, Uttar Pradesh, India",
        ["प्रेम", "विरह", "पावस", "झरोखा", "वर्षा", "अनुराग", "मीरा"],
    ),
    "Krishna’s Heartfelt Sunrise Smile": (
        "arunodaya-madhur-smita-mukharavind-krishna",
        "अरुणोदय मधुर-स्मित मुखारविन्द",
        "श्री वृन्दावन मंगला दर्शन",
        0.36,
        "मंगला प्रभात",
        "प्रातः सूर्य की प्रथम किरण-सी निर्मल व हृदयस्पर्शी मुस्कान बिखेरते नन्दनन्दन (Lord Krishna's Heartfelt Radiant Smile at Sunrise).",
        "Vrindavan, Mathura, Uttar Pradesh, India",
        ["मुस्कान", "मुखारविन्द", "मंगला", "प्रभात", "दर्शन", "कृपा"],
    ),
    "Krishna’s Joyful Dahi Handi Festival": (
        "gokul-dahi-handi-mahotsav-gopala",
        "दही-हाँडी आनंद महोत्सव",
        "श्री गोकुल-मथुरा चौक प्रांगण",
        0.40,
        "जन्माष्टमी उत्सव",
        "दही-हाँडी उत्सव में दधि-माखन की धारा के मध्य उल्लासित गोपाल व ब्रज ग्वाल-मण्डली (Joyful Dahi Handi Janmashtami Celebration with Bal Krishna).",
        "Mathura, Uttar Pradesh, India",
        ["दही", "हाँडी", "जन्माष्टमी", "मथुरा", "गोकुल", "उत्सव", "ग्वाल"],
    ),
    "Krishna’s Joyful Heart Window": (
        "prema-gavaksh-anand-darshan-kanhaiya",
        "प्रेम-झरोखा आनन्द दर्शन",
        "श्री बरसाना-वृन्दावन कुञ्ज महल",
        0.38,
        "प्रेम भक्ति",
        "वाष्पित झरोखे पर बने हृदय-चिह्न के पार से भक्तों को निहारते प्रेममूर्ति कन्हैया (Joyful Little Krishna Smiling Through a Heart Drawn on Glass).",
        "Vrindavan, Mathura, Uttar Pradesh, India",
        ["प्रेम", "भक्ति", "दर्शन", "झरोखा", "हृदय", "कन्हैया"],
    ),
    "Krishna’s Moonlit Reflection": (
        "sharad-chandrika-jal-pratibimba-krishna",
        "शरद-चन्द्रिका जल-प्रतिबिम्ब",
        "श्री यमुना सरोवर रात्रि दर्शन",
        0.42,
        "शरद पूर्णिमा",
        "शरद पूर्णिमा की रजत चाँदनी में शांत जल-दर्पण में अपना प्रतिबिम्ब निहारते श्यामसुन्दर (Krishna Gazing at His Moonlit Reflection on Sharad Purnima Night).",
        "Yamuna Pulin, Vrindavan, India",
        ["शरद", "चन्द्र", "चाँदनी", "रास", "रात्रि", "यमुना", "प्रतिबिम्ब"],
    ),
    "Krishna’s Playful Calf Cuddle": (
        "bal-gopala-go-vatsa-vatsalya-alingan",
        "बाल गोपाल गो-वत्स आलिंगन",
        "श्री गोकुल गोष्ठ प्रांगण",
        0.40,
        "गो-सेवा लीला",
        "श्वेत बछड़े को गले लगाकर खिलखिलाते गोपाल — ब्रज गो-सेवा एवं वात्सल्य रस की जीवंत छवि (Bal Gopala Playfully Cuddling a Sacred White Calf).",
        "Gokul, Mathura, Uttar Pradesh, India",
        ["गौ", "बछड़ा", "गोपाल", "गोकुल", "स्नेह", "गोपाष्टमी"],
    ),
    "Krishna’s Playful Peacock Feather Sneeze": (
        "mayur-pankh-hasya-leela-nandkishore",
        "मोरपंख गुदगुदी हास्य-लीला",
        "श्री नन्दभवन बाल-क्रीड़ा",
        0.38,
        "बाल लीला",
        "मोरपंख के कोमल स्पर्श से नासिका पर गुदगुदी होने से मुदित नन्हे नन्दकिशोर (Little Nandkishore Giggling from a Ticklish Peacock Feather).",
        "Nandgaon, Mathura, Uttar Pradesh, India",
        ["मोरपंख", "हास्य", "बाल", "नन्दकिशोर", "सूरदास"],
    ),
    "Krishna’s Playful Plate Reflection": (
        "kansya-thali-mukha-darpan-bal-krishna",
        "स्वर्ण-थाल मुख-दर्पण कौतुक",
        "मैया यशोदा भवन, गोकुल",
        0.40,
        "वात्सल्य लीला",
        "झिलमिलाती स्वर्ण-कांस्य थाली में अपना ही सलोना मुखड़ा देखकर मुग्ध होते बाल कृष्ण — 'मैया मोहिं चन्द्र खिलौना लैहौं' भाव (Bal Krishna Admiring His Reflection in a Shining Brass Plate).",
        "Gokul, Mathura, Uttar Pradesh, India",
        ["चन्द्र", "खिलौना", "यशोदा", "दर्पण", "सूरदास", "वात्सल्य"],
    ),
    "Krishna’s Quiet Butter Heist": (
        "ekanta-makhan-chori-gupta-leela-gokul",
        "चुपके-चुपके माखन-चोरी",
        "श्री नन्दभवन निभृत प्रकोष्ठ",
        0.40,
        "माखन लीला",
        "मैया की आहट सुनते हुए दबे पाँव मटकी से ताजा नवनीत चुराते माखनचोर कन्हैया (Makhan Chor Krishna on a Quiet Butter Heist in Gokul).",
        "Gokul, Mathura, Uttar Pradesh, India",
        ["माखनचोर", "माखन", "नवनीत", "चोरी", "गोकुल", "सूरसागर"],
    ),
    "Krishna’s Rainy Window Wonder": (
        "varsha-jharokha-vismaya-darshan-gopala",
        "वर्षा-झरोखा विस्मय दर्शन",
        "श्री वृन्दावन पावस महल",
        0.38,
        "पावस व मल्हार",
        "झमाझम बरसती सावन की बूंदों को महल के झरोखे से अपलक निहारते सुकुमार गोपाल (Little Gopala Watching Monsoon Raindrops from a Palace Window).",
        "Vrindavan, Mathura, Uttar Pradesh, India",
        ["वर्षा", "सावन", "मल्हार", "झरोखा", "पावस"],
    ),
    "Krishna’s Shy Lotus Dawn": (
        "kamal-sarovar-lajja-smita-ushakala-shyam",
        "कमल-सरोवर लज्जा-स्मित श्याम",
        "श्री प्रेम सरोवर प्रातः दर्शन",
        0.40,
        "मंगला प्रभात",
        "गुलाबी कमलों से भरे प्रातः सरोवर में मधुर संकोच व स्मित से युक्त नन्दनन्दन (Shy Smiling Little Krishna Amid Pink Lotuses at Dawn).",
        "Prem Sarovar, Barsana, Mathura, India",
        ["कमल", "प्रेम सरोवर", "प्रभात", "बरसाना", "राधा"],
    ),
    "Krishna’s Sparkling Wonder at Sunrise": (
        "divya-jyoti-kiran-kautuk-prabhat-krishna",
        "प्रभात किरण-ज्योति विस्मय",
        "श्री वृन्दावन स्वर्णिम निकुञ्ज",
        0.38,
        "मंगला प्रभात",
        "उगते सूर्य की झिलमिलाती स्वर्ण-किरणों व प्रकाश-कणों के मध्य आलोकित बाल मुकुन्द (Bal Mukunda Surrounded by Sparkling Golden Sunbeams at Dawn).",
        "Vrindavan, Mathura, Uttar Pradesh, India",
        ["ज्योति", "प्रभात", "किरण", "मंगला", "विभास", "गीता"],
    ),
    "Krishna’s Sunlit Heartprint": (
        "swarna-kiran-hridaya-mudra-prema-shyam",
        "स्वर्ण-किरण प्रेम-मुद्रा",
        "श्री वृन्दावन भक्ति निकुञ्ज",
        0.38,
        "प्रेम भक्ति",
        "सुनहरी धूप में ओस-भीगे काँच पर प्रेम-हृदय रचकर भक्तों को स्नेह-आशीष देते श्यामसुन्दर (Sunlit Heartprint of Divine Love by Little Krishna).",
        "Vrindavan, Mathura, Uttar Pradesh, India",
        ["प्रेम", "भक्ति", "कृपा", "स्नेह", "अनुराग"],
    ),
    "Krishna’s Tender Calf Embrace": (
        "karunamaya-gopala-go-vatsa-prem-alingan",
        "करुणामय गोपाल धेनु-आलिंगन",
        "श्री वृन्दावन गो-तीर्थ",
        0.40,
        "गो-सेवा लीला",
        "नन्हे गो-वत्स को हृदय से लगाकर नेत्र मूँदे असीम करुणा बरसाते गोविन्द (Karunamaya Krishna Embracing a Young Calf with Pure Devotion).",
        "Vrindavan, Mathura, Uttar Pradesh, India",
        ["गौ", "धेनु", "करुणा", "गोविन्द", "गोपाल", "गोपाष्टमी"],
    ),
    "Krishna’s Tender Diya Glow": (
        "sandhya-dipotsav-jyoti-darshan-krishna",
        "संध्या दीप-ज्योति आराधना",
        "श्री वृन्दावन दीपदान उत्सव",
        0.42,
        "आरती व दीपदान",
        "कार्तिक दीपदान एवं संध्या आरती के पावन घृत-दीप की शांत लौ निहारते ज्योतिर्मय गोपाल (Little Krishna Illuminated by the Warm Glow of a Sacred Diya Lamp).",
        "Keshi Ghat, Vrindavan, Uttar Pradesh, India",
        ["दीप", "दीपावली", "आरती", "संध्या", "कार्तिक", "दीपदान", "उपासना"],
    ),
    "Krishna’s Tender Sunrise Blessing": (
        "prabhat-ashirvad-karuna-drishti-krishna",
        "प्रभात करुणा-आशीष दर्शन",
        "श्री वृन्दावन प्रातः संदर्शन",
        0.34,
        "मंगला प्रभात",
        "प्रातःकालीन कोमल आभा में भक्तों पर अभय व प्रेमाशीष बरसाते करुणासागर श्री कृष्ण (Tender Sunrise Blessing of Lord Shri Krishna).",
        "Vrindavan, Mathura, Uttar Pradesh, India",
        ["आशीष", "कृपा", "प्रभात", "स्तोत्र", "गीता", "शरणागति"],
    ),
    "Krishna’s Wonder Beneath the Peacock Feather": (
        "mayur-chandrika-chhaya-vismaya-gopala",
        "मयूर-चन्द्रिका छत्र-छाया",
        "श्री वृन्दावन मोर-निकुञ्ज",
        0.38,
        "वेणु व मयूर",
        "विशाल मयूर-चन्द्रिका की इंद्रधनुषी आभा के नीचे विस्मय-विमुग्ध बाल कृष्ण (Little Krishna Gazing Up in Wonder Beneath a Peacock Feather).",
        "Vrindavan, Mathura, Uttar Pradesh, India",
        ["मोरपंख", "मयूर", "वृन्दावन", "शृंगार", "राधारमण"],
    ),
    "Krishna’s Wonder at the Peacock Feather": (
        "indradhanushi-mor-pankh-niharate-shyam",
        "मोर-चन्द्रिका निहारते श्याम",
        "श्री मोरकुटी बरसाना धाम",
        0.38,
        "वेणु व मयूर",
        "मोरपंख के नीलमणि-स्वर्ण रंगों में श्री राधारानी के प्रेम-रंग का दर्शन करते नन्दलाल (Bal Krishna Admiring the Iridescent Eye of a Peacock Feather).",
        "Barsana, Mathura, Uttar Pradesh, India",
        ["मोरपंख", "मयूर", "राधा", "बरसाना", "शृंगार"],
    ),
    "Little Krishna Beneath the Wicker Basket": (
        "bans-tokari-luka-chhipi-nandbhavan-leela",
        "नन्दभवन लुका-छिपी कौतुक",
        "श्री नन्दभवन प्रांगण, गोकुल",
        0.45,
        "वात्सल्य लीला",
        "मैया यशोदा से छिपकर टोकरी के नीचे मुस्कुराते नटखट कन्हैया की मनोहारी बाल-छवि (Playful Little Krishna Hiding Under a Wicker Basket in Nandbhavan).",
        "Gokul, Mathura, Uttar Pradesh, India",
        ["यशोदा", "टोकरी", "बाल", "गोकुल", "वात्सल्य", "सूरदास"],
    ),
    "Little Krishna in Golden Garden Light": (
        "swarna-nikunj-vatika-bal-bihari-darshan",
        "स्वर्ण-निकुञ्ज वाटिका बिहारी",
        "श्री वृन्दावन सेवाकुञ्ज वन",
        0.34,
        "निकुञ्ज विहार",
        "स्वर्णिम किरणों से नहाई वृन्दावन निकुञ्ज वाटिका में विचरते सुकुमार बिहारी लाल (Little Bihari Krishna Standing in Golden Vrindavan Garden Light).",
        "Vrindavan, Mathura, Uttar Pradesh, India",
        ["वाटिका", "निकुंज", "बिहारी", "वृन्दावन", "हरिदास", "ललित"],
    ),
    "Mischievous Krishna Behind the Misty Window": (
        "shishir-kuhasa-jharokha-natkhat-kanha",
        "शिशिर-वाष्प झरोखा नटखट कान्हा",
        "श्री वृन्दावन शीत-कालीन झांकी",
        0.38,
        "बाल लीला",
        "ओस व कुहासे से ढके झरोखे के पीछे से नटखट मुस्कान संग झांकते लाड़िले कान्हा (Mischievous Little Kanha Peeking Behind a Misty Window).",
        "Vrindavan, Mathura, Uttar Pradesh, India",
        ["शिशिर", "शीत", "कान्हा", "झरोखा", "बाल"],
    ),
    "Mischievous Krishna Caught with Butter": (
        "range-hath-makhan-chori-yashoda-kanha",
        "रंगे-हाथ माखनचोर कन्हैया",
        "मैया यशोदा आँगन, श्री गोकुल",
        0.38,
        "माखन लीला",
        "'मैया मैं नहिं माखन खायो' — मुख पर माखन लगे रंगे-हाथ पकड़े गए भोले-भाले नन्दलाल (Mischievous Bal Krishna Caught Red-Handed with Fresh Butter).",
        "Gokul, Mathura, Uttar Pradesh, India",
        ["माखन", "यशोदा", "सूरदास", "मैया", "चोरी", "गोकुल"],
    ),
    "Mischievous Krishna Hiding in Butter Pot": (
        " विशाल-माखन-घट-लुका-छिपी-गोपाल".strip().replace(" विशाल-माखन-घट-लुका-छिपी-गोपाल", "makhan-matki-luka-chhipi-natkhat-gopal"),
        "माखन-घट लुका-छिपी गोपाल",
        "श्री गोकुल गोरस भण्डार",
        0.38,
        "माखन लीला",
        "माखन के विशाल मृद्भाण्ड (मटके) के भीतर छिपकर झांकते नटखट गोपाल (Mischievous Little Gopal Hiding Inside an Earthen Butter Pot).",
        "Gokul, Mathura, Uttar Pradesh, India",
        ["मटकी", "माखन", "गोरस", "गोपाल", "गोकुल", "सूरसागर"],
    ),
    "Mischievous Krishna Peeking Over Pot": (
        "dadhi-kalash-ot-jhankate-makhanchor",
        "दधि-कलश ओट झांकते माखनचोर",
        "श्री नन्दगाँव गोरस गृह",
        0.40,
        "माखन लीला",
        "दधि-माखन की हाँडी की ओट से चंचल नेत्रों से ताकते ब्रज के लाड़िले माखनचोर (Makhan Chor Krishna Peeking Over an Earthen Curd Pot).",
        "Nandgaon, Mathura, Uttar Pradesh, India",
        ["दधि", "माखन", "माखनचोर", "नन्दगाँव", "बाल"],
    ),
    "Mischievous Krishna Peeking Through a Carved Door": (
        "haveli-kashtha-dwar-jhanki-bal-krishna",
        "नन्द-हवेली काष्ठ-द्वार झांकी",
        "प्राचीन नन्द-महल, गोकुल धाम",
        0.38,
        "वात्सल्य लीला",
        "नक्काशीदार प्राचीन हवेली के द्वार से अर्ध-झांकी देते नन्दभवन के सुकुमार लाल (Bal Krishna Peeking Through an Intricately Carved Temple Haveli Door).",
        "Gokul, Mathura, Uttar Pradesh, India",
        ["हवेली", "द्वार", "नन्दभवन", "झांकी", "पुष्टिमार्ग", "वल्लभ"],
    ),
    "Mischievous Krishna and the Butter Pot(1)": (
        "navneet-kalash-anand-bal-mukunda-gokul",
        "नवनीत-कलश आनन्द मुकुन्द",
        "श्री गोकुल माखन लीला स्थली",
        0.40,
        "माखन लीला",
        "ताजे श्वेत नवनीत (माखन) से भरी मटकी थामे प्रफुल्लित बाल मुकुन्द — वात्सल्य रस दर्शन (Bal Mukunda Rejoicing Beside a Fresh Butter Pot in Gokul).",
        "Gokul, Mathura, Uttar Pradesh, India",
        ["नवनीत", "माखन", "मुकुन्द", "गोकुल", "वात्सल्य"],
    ),
    "Mischievous Krishna and the Butter Pot(2)": (
        "gopi-griha-makhan-leela-natkhat-shyam",
        "गोपी-गृह माखन कौतुक श्याम",
        "श्री वृन्दावन-गोकुल गोपी कुटीर",
        0.40,
        "माखन लीला",
        "ब्रज गोपियों के भवन में माखन-मटकी संग मधुर ठिठोली करते रसिक बाल श्याम (Natkhat Shyam Enjoying Butter in a Braj Gopi Household).",
        "Gokul, Mathura, Uttar Pradesh, India",
        ["गोपी", "माखन", "श्याम", "ब्रज", "सूरदास"],
    ),
    "Mischievous Krishna and the Butter Pot": (
        "shri-gokul-makhanchor-divya-bal-darshan",
        "श्री गोकुल माखनचोर दर्शन",
        "श्री नन्दभवन ठाकुरजी, गोकुल",
        0.40,
        "माखन लीला",
        "दोनों नन्हे हाथों से माखन का आस्वादन करते गोकुल के प्राणधन बाल कृष्ण (Divine Darshan of Gokul's Beloved Makhan Chor Bal Krishna).",
        "Gokul, Mathura, Uttar Pradesh, India",
        ["माखनचोर", "माखन", "गोकुल", "बाल", "कृष्ण", "सूरसागर"],
    ),
    "Mischievous Krishna with a Golden Laddu": (
        "laddu-gopala-swarna-modak-bhog-darshan",
        "स्वर्ण-मोदक भोग लड्डू गोपाल",
        "श्री वृन्दावन राजभोग सेवा",
        0.40,
        "अष्टयाम राजभोग",
        "कर-कमल में केसरिया स्वर्ण-लड्डू धारण किए अष्टयाम राजभोग सेवा के लाड़िले लड्डू गोपाल (Beloved Laddu Gopala Holding a Golden Sweet Laddu Offering).",
        "Vrindavan, Mathura, Uttar Pradesh, India",
        ["लड्डू गोपाल", "भोग", "राजभोग", "अष्टयाम", "सेवा", "सारंग"],
    ),
    "Moonlit Himalayan Shiva Meditation": (
        "sharad-indu-kailash-shiva-nandi-dhyana",
        "चन्द्रमौलि कैलाश शिव-ध्यान",
        "रजत हिमालय शिखर व नन्दीश्वर",
        0.42,
        "शिव उपासना",
        "पूर्ण चन्द्रमा की शीतल चाँदनी में हिमालय शिखर पर नन्दी संग गहन समाधि में लीन चन्द्रशेखर महादेव (Moonlit Himalayan Shiva Meditation with Nandi Trishul and Damaru).",
        "Mount Kailash, Himalaya",
        ["शिव", "shiva", "चन्द्रशेखर", "महादेव", "नन्दी", "ध्यान", "कैलाश", "शिवरात्रि", "स्तोत्र"],
    ),
    "Playful Krishna and the Honeybee": (
        "madhukar-bhramar-kautuk-krishna-vrindavan",
        "मधुकर-भ्रमर संवाद श्याम",
        "श्री वृन्दावन कुञ्ज-निकुञ्ज",
        0.38,
        "भ्रमरगीत व निकुञ्ज",
        "कमल-पुष्प पर मंडराते गुंजार करते भ्रमर (मधुकर) से मधुर विनोद करते श्यामसुन्दर — भ्रमरगीत रस-संदर्भ (Playful Krishna conversing with a Golden Honeybee in Vrindavan).",
        "Vrindavan, Mathura, Uttar Pradesh, India",
        ["भ्रमर", "मधुकर", "भ्रमरगीत", "सूरसागर", "उद्धव", "पुष्प", "कुंज"],
    ),
    "Rain-Kissed Krishna and the Broken Feather": (
        "varsha-bhiga-mor-pankh-karuna-krishna",
        "पावस-भीगा मयूर-पंख स्नेह",
        "श्री वृन्दावन वर्षा-वन",
        0.38,
        "पावस व मल्हार",
        "वर्षा की बूंदों से भीगे मयूर-पंख को कोमल करुणा से सहलाते वर्षा-स्नात श्यामसुन्दर (Rain-Kissed Little Krishna Gently Holding a Wet Peacock Feather).",
        "Vrindavan, Mathura, Uttar Pradesh, India",
        ["वर्षा", "मयूर", "मोरपंख", "करुणा", "पावस", "मल्हार"],
    ),
    "Rain-Kissed Krishna in the Forest": (
        "vrindavan-van-varsha-snata-bihari-darshan",
        "वृन्दावन वर्षा-स्नात वनबिहारी",
        "श्री वृन्दावन सघन तमाल-वन",
        0.38,
        "पावस व मल्हार",
        "सघन तमाल-वृक्षों के वन में सावन की रिमझिम फुहारों में भीगते वनबिहारी श्री कृष्ण (Rain-Kissed Vanabihari Krishna Amid Lush Vrindavan Forest).",
        "Vrindavan, Mathura, Uttar Pradesh, India",
        ["तमाल", "वन", "वर्षा", "पावस", "मल्हार", "वनबिहारी", "वृन्दावन"],
    ),
    "Serene Krishna with a Glowing Conch": (
        "panchajanya-divya-shankha-jyoti-krishna",
        "पाञ्चजन्य दिव्य-शंख ज्योति",
        "श्रीमद्भगवद्गीता व स्तोत्र पीठ",
        0.38,
        "गीता व स्तोत्र",
        "दिव्य ज्योतिर्मय पाञ्चजन्य शंख को कर-कमलों में धारण किए शांत-गंभीर योगेश्वर श्री कृष्ण (Serene Lord Krishna Holding a Luminous Panchajanya Conch).",
        "Kurukshetra & Mathura, India",
        ["शंख", "पाञ्चजन्य", "गीता", "bhagavad-gita", "स्तोत्र", "आरती", "विष्णु", "भागवत"],
    ),
    "Shy Krishna by the Lotus Pond": (
        "padma-sarovar-komal-darshan-shyam-sundar",
        "पद्म-सरोवर कोमल श्याम",
        "श्री राधाकुण्ड-श्यामकुण्ड तट, गोवर्धन",
        0.38,
        "सरोवर लीला",
        "कमल-सरोवर के निर्मल जल-तट पर मधुर मुस्कान बिखेरते रसिक श्यामसुन्दर (Gentle Smiling Krishna Beside a Blooming Sacred Lotus Pond).",
        "Radha Kund, Govardhan, Mathura, India",
        ["सरोवर", "कमल", "राधाकुण्ड", "श्यामकुण्ड", "गोवर्धन", "लीला"],
    ),
    "Young Hanuman Reaching for the Sun": (
        "anjani-nandan-bal-hanuman-surya-leela",
        "अंजनी-नन्दन सूर्य-कौतुक लीला",
        "प्रभात गगन, श्री हनुमान चरित",
        0.38,
        "हनुमान उपासना",
        "प्रातःकालीन बाल-सूर्य की स्वर्ण-प्रभा की ओर लपकते तेजस्वी बाल बजरंगबली (Young Anjani-Nandan Hanuman Reaching Joyfully for the Morning Sun).",
        "Kishkindha, India",
        ["हनुमान", "hanuman", "बजरंगबली", "अंजनी", "सूर्य", "चालीसा", "मंगलवार"],
    ),
    "Young Rama at Sunrise Palace": (
        "ayodhya-kanak-bhavan-prabhat-bal-rama",
        "कनक-भवन प्रभात बाल राघव",
        "श्री कनक भवन राजमहल, अयोध्या धाम",
        0.36,
        "रामायण",
        "अयोध्या के स्वर्णिम राजप्रासाद में प्रातः अरुणोदय की आभा में विराजमान दशरथ-नन्दन बाल राम (Young Prince Rama at Golden Sunrise in Ayodhya Palace).",
        "Kanak Bhavan, Ayodhya, Uttar Pradesh, India",
        ["राम", "rama", "अयोध्या", "कनक भवन", "दशरथ", "रामायण", "रामचरितमानस", "बालकाण्ड"],
    ),
    "Young Shiva’s Cosmic Dance": (
        "nataraja-bal-shiva-ananda-tandava-darshan",
        "आनन्द-ताण्डव नटराज बाल शिव",
        "चिदम्बरम-कैलाश दिव्य व्योम",
        0.36,
        "शिव उपासना",
        "दिव्य ज्योति-मण्डल के मध्य ब्रह्माण्डीय आनन्द-नृत्य करते नटराज बाल महादेव (Cosmic Ananda Tandava Dance of Young Lord Shiva).",
        "Chidambaram & Kailash, India",
        ["शिव", "shiva", "नटराज", "ताण्डव", "डमरू", "स्तोत्र", "शिवताण्डव"],
    ),
    "बाल राम का स्वर्णिम प्रभात": (
        "swarnim-prabhat-ayodhya-raghav-lalla-darshan",
        "बाल राघव स्वर्णिम प्रभात",
        "श्री राम जन्मभूमि मन्दिर, अयोध्या धाम",
        0.36,
        "रामायण",
        "श्री अयोध्या धाम के स्वर्णिम प्रभात में कोमल मुस्कान व दिव्य आभूषणों से सुशोभित बाल रामलला सरकार (Golden Dawn Darshan of Bal Ram Lalla in Ayodhya Dham).",
        "Shri Ram Janmabhoomi, Ayodhya, India",
        ["राम", "रामलला", "अयोध्या", "प्रभात", "रामचरितमानस", "तुलसीदास", "कौशल्या"],
    ),
}


def norm(s: str) -> str:
    return unicodedata.normalize("NFC", s)


def process_one(png_path: Path):
    stem = norm(png_path.stem)
    if stem not in CATALOG:
        raise KeyError(f"Unmapped file in newLordKrishn: {stem!r}")
    slug, label, mandir, focus_y, tag, seo_caption, geo, keywords = CATALOG[stem]
    full_out = OUT_FULL / f"{slug}.webp"
    thumb_out = OUT_THUMB / f"{slug}.webp"

    with Image.open(png_path) as im:
        im = im.convert("RGB")
        w, h = im.size
        # Cap ultra-huge dimensions if any exceed 1800 while preserving exact aspect ratio
        if max(w, h) > 1800:
            scale = 1800.0 / max(w, h)
            w, h = round(w * scale), round(h * scale)
            im_full = im.resize((w, h), Image.Resampling.LANCZOS)
        else:
            im_full = im
        im_full.save(full_out, "WEBP", quality=84, method=6)

        # Fast 480px longest-edge thumbnail for mobile grids & gallery variation strip
        t_scale = 480.0 / max(w, h)
        tw, th = max(1, round(w * t_scale)), max(1, round(h * t_scale))
        im_thumb = im_full.resize((tw, th), Image.Resampling.LANCZOS)
        im_thumb.save(thumb_out, "WEBP", quality=80, method=6)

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
        "geo": geo,
        "keywords": keywords,
        "fullBytes": full_out.stat().st_size,
        "thumbBytes": thumb_out.stat().st_size,
    }


def upload_r2(local_path: Path, r2_key: str):
    env = os.environ.copy()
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


def main():
    OUT_FULL.mkdir(parents=True, exist_ok=True)
    OUT_THUMB.mkdir(parents=True, exist_ok=True)

    png_files = sorted([p for p in SRC_DIR.iterdir() if p.is_file() and p.suffix.lower() == ".png"])
    print(f"Converting {len(png_files)} sacred PNG artworks to dual-tier WebP...")

    records = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex:
        for rec in ex.map(process_one, png_files):
            records.append(rec)

    records.sort(key=lambda r: r["slug"])
    total_full_kb = sum(r["fullBytes"] for r in records) / 1024.0
    total_thumb_kb = sum(r["thumbBytes"] for r in records) / 1024.0
    print(f"Converted {len(records)} masters ({total_full_kb:.1f} KB) + {len(records)} thumbs ({total_thumb_kb:.1f} KB)")

    # Write JSON manifest for sitemap / RSS scripts
    JSON_OUT.write_text(json.dumps(records, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # Write TypeScript catalog for frontend + Edge SSR
    ts_lines = [
        "// Auto-generated by scripts/ingest-r2-sacred-graphics.py — Cloudflare R2 Sacred Darshan WebP Catalog",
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
                for r in records
            ],
            ensure_ascii=False,
            indent=2,
        )
        + ";\n",
    ]
    TS_OUT.write_text("\n".join(ts_lines), encoding="utf-8")
    print(f"Wrote {TS_OUT} and {JSON_OUT}")

    if "--skip-upload" in sys.argv:
        return

    tasks = []
    for r in records:
        slug = r["slug"]
        tasks.append((OUT_FULL / f"{slug}.webp", f"media/darshan/{slug}.webp"))
        tasks.append((OUT_THUMB / f"{slug}.webp", f"media/darshan/thumbs/{slug}.webp"))

    print(f"Uploading {len(tasks)} WebP objects to Cloudflare R2 `{BUCKET}` (10 parallel workers)...")
    done = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=10) as ex:
        futs = [ex.submit(upload_r2, lp, rk) for lp, rk in tasks]
        for f in concurrent.futures.as_completed(futs):
            f.result()
            done += 1
            if done % 25 == 0 or done == len(tasks):
                print(f"  Uploaded {done}/{len(tasks)} objects to R2...")

    print("ALL 150 R2 SACRED WEBP GRAPHICS UPLOADED SUCCESSFULLY!")


if __name__ == "__main__":
    main()
