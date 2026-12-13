#!/usr/bin/env python3
"""
Curated deduplication, dual-resolution WebP transcoding, manifest registration,
and Cloudflare R2 upload for /Users/sakhi/Downloads/lord-krishn1.
Reuses core pipeline helpers from ingest-downloads-backgrounds.py.
"""
import importlib.util
from pathlib import Path

SRC_DIR = Path("/Users/sakhi/Downloads/lord-krishn1")
ROOT = Path(__file__).resolve().parent.parent

# (source_filename, slug, label_hi, mandir, focusY, tag, seoCaption, keywords, geo)
LORD_KRISHN1_PLATES = [
    (
        "WhatsApp Image 2026-12-13 at 19.10.41 (1).jpeg",
        "radha-krishna-nikunj-prasad-bhog-seva",
        "निकुञ्ज भोग प्रसादी",
        "श्री निकुञ्ज महल, वृन्दावन धाम",
        0.26,
        "निकुञ्ज विहार",
        "पुष्प-मंडप के तले स्वर्ण सिंहासन पर विराजित श्री राधा रानी अपने कर-कमलों से नन्दनन्दन श्यामसुन्दर को मोदक-प्रसादी अर्पण करती हुईं — मधुर अष्टयाम भोग सेवा दर्शन (Shri Radha Offering Modak Prasad to Lord Krishna in Floral Nikunj Pavilion).",
        ["भोग", "प्रसादी", "राधा", "कृष्ण", "निकुंज", "युगल", "हित", "केलिमाल", "अष्टयाम"],
        "Vrindavan, Mathura, Uttar Pradesh, India",
    ),
    (
        "WhatsApp Image 2026-12-13 at 19.10.41 (2).jpeg",
        "maan-leela-shri-radha-manohar-krishna",
        "मान-भञ्जन प्रणय लीला",
        "मानगढ़ मन्दिर, श्री बरसाना धाम",
        0.32,
        "मान लीला",
        "बरसाना राजप्रासाद के पुष्प-सरोवर आँगन में मानिनी श्री किशोरी जी को कर-कमल उठाकर सखियों सहित मनाते श्यामसुन्दर — दिव्य मान-भञ्जन लीला दर्शन (Lord Krishna Playfully Appeasing Shri Radha During Maan Leela in Barsana Courtyard).",
        ["मान", "प्रणय", "राधा", "बरसाना", "हित", "चौरासी", "बयालीस", "सखी", "केलिमाल"],
        "Barsana, Mathura, Uttar Pradesh, India",
    ),
    (
        "WhatsApp Image 2026-12-13 at 19.10.41 (3).jpeg",
        "radha-kripa-acharya-bhakta-vatsalya-vrindavan",
        "श्री राधा कृपा भक्त-वत्सल",
        "श्री वृन्दावन रसिक संत कुटी",
        0.26,
        "संत चरित्र",
        "भक्त-वत्सला श्री राधारानी नाम-जप रत विनम्र वैष्णव रसिक संत के शीश पर स्वयं अपनी स्वर्णिम चुनरी का आवरण ओढ़ाती हुईं — श्री राधा कृपा कटाक्ष दर्शन (Compassionate Shri Radha Covering a Devoted Vrindavan Vaishnava Saint with Her Sacred Odhani).",
        ["कृपा", "संत", "राधा", "भक्त", "नाम", "साधना", "चरित्र", "राधावल्लभ", "हरिदास"],
        "Vrindavan, Mathura, Uttar Pradesh, India",
    ),
    (
        "WhatsApp Image 2026-12-13 at 19.10.41 (4).jpeg",
        "yamuna-kadamba-jal-krida-krishna-sakha",
        "कदम्ब-यमुना जल क्रीड़ा",
        "कालीदह घाट, श्री वृन्दावन",
        0.34,
        "यमुना लीला",
        "कालिन्दी यमुना के तट पर झुके कदम्ब वृक्ष की डाल पर बैठकर ग्वाल सखाओं संग आनंदमयी जल-क्रीड़ा करते श्यामसुन्दर — श्रीमद्भागवत ब्रज लीला दर्शन (Lord Krishna Splashing Yamuna Waters with Cowherd Friends from a Kadamba Bough).",
        ["यमुना", "कदम्ब", "जल", "सखा", "कालीदह", "वृन्दावन", "ग्वाल", "सूरसागर"],
        "Kaliya Ghat, Vrindavan, Uttar Pradesh, India",
    ),
    (
        "WhatsApp Image 2026-12-13 at 19.10.41 (5).jpeg",
        "chaturbhuja-narayana-darshan-gokul-krishna",
        "चतुर्भुज नारायण दर्शन",
        "श्री मथुरा-गोकुल प्राकट्य लीला",
        0.24,
        "भगवद्दर्शन",
        "शंख, पद्म, कौमोदकी गदा एवं हृद्-ज्योति सुदर्शन धारण किए पीताम्बरधारी चतुर्भुज श्री कृष्ण-नारायण का दिव्य प्राकट्य दर्शन (Four-Armed Chaturbhuja Narayana Form Revealed by Lord Krishna Holding Conch, Lotus and Mace).",
        ["नारायण", "चतुर्भुज", "शंख", "गदा", "कमल", "भागवत", "गीता", "विश्वरूप", "विष्णु"],
        "Mathura, Uttar Pradesh, India",
    ),
    (
        "WhatsApp Image 2026-12-13 at 19.10.41 (6).jpeg",
        "parikshit-shukadev-bhagavatam-sabha-katha",
        "श्रीमद्भागवत कथा व्यासपीठ",
        "शुकताल व नैमिषारण्य तीर्थ",
        0.36,
        "भागवत कथा",
        "पावन सरिता तट स्थित दिव्य राजसभामण्डप के व्यासपीठ पर विराजमान श्री शुकदेव जी एवं ऋषि-राजन गण द्वारा श्रीमद्भागवत महापुराण श्रवण — भक्ति-ज्ञान सप्ताह कथा दर्शन (Sacred Discourse Sabha of Shrimad Bhagavatam Katha).",
        ["भागवत", "शुकदेव", "परीक्षित", "कथा", "व्यास", "स्कन्ध", "पुराण", "सत्संग"],
        "Shuktal, Muzaffarnagar, Uttar Pradesh, India",
    ),
    (
        "WhatsApp Image 2026-12-13 at 19.10.41 (7).jpeg",
        "vansivat-kadamba-yugal-shyam-radha-peacock",
        "वंशीवट कदम्ब युगल छवि",
        "श्री वंशीवट, वृन्दावन धाम",
        0.26,
        "वेणु माधुरी",
        "पुष्पित कदम्ब वृक्ष तले यमुना तीर पर मयूर, हंस एवं सुरभि गौओं के संग वंशी वादन करते श्री राधा-श्यामसुन्दर का युगल दर्शन (Divine Pair Shri Radha Krishna Beneath Blooming Kadamba at Vansivat by the Yamuna).",
        ["वंशीवट", "कदम्ब", "युगल", "राधा", "मोर", "गौ", "यमुना", "वेणु", "रास"],
        "Vansivat, Vrindavan, Uttar Pradesh, India",
    ),
    (
        "WhatsApp Image 2026-12-13 at 19.10.41 (8).jpeg",
        "bansidhar-shyam-swarna-venu-mukut-portrait",
        "बंशीधर स्वर्ण-वेणु मुखारविंद",
        "सेवा कुञ्ज, श्री वृन्दावन धाम",
        0.24,
        "वेणु माधुरी",
        "पीताम्बर उत्तरीय, स्वर्ण-मणिजड़ित मुकुट पर विराट मोरपंख एवं चम्पई कुसुम-माल धारण कर अधरों पर स्वर्ण वेणु सजाए श्यामसुन्दर का निकट मुखारविंद (Close Portrait of Lord Krishna Playing Golden Flute Under Peacock Crown).",
        ["वेणु", "मुरली", "बाँसुरी", "बंशीधर", "मुकुट", "सेवाकुञ्ज", "बिहारी", "सारंग", "बिलावल"],
        "Seva Kunj, Vrindavan, Uttar Pradesh, India",
    ),
    (
        "WhatsApp Image 2026-12-13 at 19.10.41 (9).jpeg",
        "krishna-balarama-dauji-gwal-samvad-vrindavan",
        "दाऊ-कन्हैया मधुवन संवाद",
        "मधुवन-वृन्दावन गोचारण वन",
        0.26,
        "ग्वाल लीला",
        "मधुवन के शांत कुञ्ज शिलाखण्ड पर विराजमान बड़े भैया श्री दाऊजी बलराम एवं मुरली-वाण-धर बाल श्री कृष्ण का स्नेहपूर्ण ग्वाल-संवाद दर्शन (Krishna and Elder Brother Balarama Resting Together Amid Vrindavan Woods).",
        ["बलराम", "दाऊ", "सखा", "संवाद", "गोचारण", "मधुवन", "ग्वाल", "सूरसागर"],
        "Madhuvan, Mathura, Uttar Pradesh, India",
    ),
    (
        "WhatsApp Image 2026-12-13 at 19.10.41 (10).jpeg",
        "bhagavatam-balarama-gada-hala-asura-vadh",
        "बलराम गदा-हल विजय",
        "श्रीमद्भागवत दशम स्कन्ध, ब्रज",
        0.28,
        "भागवत लीला",
        "ब्रज-रक्षक अनन्त-अवतार श्री बलराम जी अपने हल एवं स्वर्ण गदा द्वारा त्रिशूलधारी प्रबल असुर का संहार कर गौओं और ग्वालों की रक्षा करते हुए — श्रीमद्भागवत दशम स्कन्ध वीर रस लीला (Lord Balarama Defeating a Trident Demon with Plow and Mace).",
        ["भागवत", "दशम", "स्कन्ध", "बलराम", "असुर", "गदा", "गीता", "युद्ध"],
        "Vrindavan, Mathura, Uttar Pradesh, India",
    ),
    (
        "WhatsApp Image 2026-12-13 at 19.10.41 (11).jpeg",
        "akrura-yamuna-darshan-sheshashayi-vishnu",
        "अक्रूर यमुना विष्णु दर्शन",
        "अक्रूर घाट, वृन्दावन मार्ग",
        0.36,
        "भागवत लीला",
        "वृन्दावन मार्ग पर यमुना स्नान करते अक्रूर जी को जल के भीतर आदि-शेष की शय्या पर देवर्षियों व नारद-प्रह्लाद से पूजित चतुर्भुज श्री महाविष्णु का दिव्य दर्शन — अक्रूर स्तुति श्रीमद्भागवत १०.४० (Akrura Beholding Four-Armed Maha-Vishnu Seated on Adi Shesha in the Yamuna).",
        ["अक्रूर", "विष्णु", "शेषनाग", "यमुना", "भागवत", "स्तुति", "नारद", "प्रह्लाद", "दशम"],
        "Akrura Ghat, Vrindavan, Uttar Pradesh, India",
    ),
    (
        "WhatsApp Image 2026-12-13 at 19.10.41.jpeg",
        "brahma-srishti-padma-bhagavatam-tritiya-skandha",
        "चतुर्मुख ब्रह्मा पद्म-सृष्टि",
        "ब्रह्माण्ड सृष्टि, श्रीमद्भागवत",
        0.28,
        "भागवत सृष्टि",
        "नाभिकमल से उद्भूत सहस्रदल पद्म पर विराजमान चतुर्मुख श्री ब्रह्मा जी द्वारा नारद, वसिष्ठ, अत्रि आदि प्रजापतियों व सप्तस्वर संगीतमयी वैदिक सृष्टि का विस्तार — श्रीमद्भागवत तृतीय स्कन्ध दर्शन (Four-Headed Brahma on Blooming Lotus Depicting Vedic Creation).",
        ["ब्रह्मा", "सृष्टि", "कमल", "भागवत", "नारद", "वसिष्ठ", "अत्रि", "वेद", "राग", "सप्तक"],
        "Vrindavan, Mathura, Uttar Pradesh, India",
    ),
]


def load_shared_helper():
    mod_path = Path(__file__).resolve().parent / "ingest-downloads-backgrounds.py"
    spec = importlib.util.spec_from_file_location("ingest_downloads_backgrounds", str(mod_path))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


if __name__ == "__main__":
    mod = load_shared_helper()
    mod.main(src_dir=SRC_DIR, curated_plates=LORD_KRISHN1_PLATES, default_geo="Vrindavan, Mathura, Uttar Pradesh, India")
