/**
 * Dynamic Developer-Configurable Darshan Picture Segregation & Multi-Variation Selection Registry
 * Integrates authentic Vrindavan/Barsana temple plates + 75 Cloudflare R2 high-res sacred Leela WebP artworks.
 */
import { R2_DARSHAN_PLATES } from '../data/r2DarshanPlates';

export interface DarshanVisualChoice {
  id: string;
  src: string;
  label: string;
  mandir: string;
  /** Normalized vertical focus ratio (0.0 top .. 1.0 bottom) */
  focusY: number;
  width?: number;
  height?: number;
  tag?: string;
  seoCaption?: string;
  geo?: string;
}

export interface DarshanContextQuery {
  granthaId?: string;
  themeSlug?: string;
  category?: string;
  author?: string;
  raga?: string;
  subtitle?: string;
  searchQuery?: string;
  textSnippet?: string;
  verseSeed?: string | number;
}

export interface DeveloperDarshanOverrides {
  byGranthaId?: Record<string, string[]>;
  byCategory?: Record<string, string[]>;
  byTag?: Record<string, string[]>;
}

const TEMPLE_DARSHAN_PLATES: Record<string, DarshanVisualChoice> = {
  'radhavallabh-peacock': {
    id: 'radhavallabh-peacock',
    src: '/assets/darshan/radhavallabh-peacock.webp',
    label: 'राधावल्लभ',
    mandir: 'श्री राधावल्लभ मंदिर, वृन्दावन',
    focusY: 0.22,
    width: 1200,
    height: 1500,
    tag: 'रसिक वाणी',
    seoCaption: 'श्री हित हरिवंश महाप्रभु सेवित ठाकुर श्री राधावल्लभ लाल जी का दिव्य दर्शन, वृन्दावन धाम।',
    geo: 'Vrindavan, Mathura, Uttar Pradesh, India',
  },
  'radharaman-yugal': {
    id: 'radharaman-yugal',
    src: '/assets/darshan/radharaman-yugal.webp',
    label: 'युगल दर्शन',
    mandir: 'श्री राधारमण मंदिर, वृन्दावन',
    focusY: 0.45,
    width: 1200,
    height: 1500,
    tag: 'निकुञ्ज',
    seoCaption: 'श्री राधारमण लाल जी महाराज का पावन युगल निकुञ्ज शृंगार दर्शन, वृन्दावन।',
    geo: 'Vrindavan, Mathura, Uttar Pradesh, India',
  },
  'barsana-ladili': {
    id: 'barsana-ladili',
    src: '/assets/darshan/barsana-ladili-lal.webp',
    label: 'लाड़िली लाल',
    mandir: 'श्रीजी मंदिर, बरसाना धाम',
    focusY: 0.25,
    width: 1200,
    height: 1500,
    tag: 'बरसाना',
    seoCaption: 'बरसाना धाम स्थित श्रीजी महल में श्री लाड़िली लाल सरकार की अनुपम झांकी।',
    geo: 'Barsana, Mathura, Uttar Pradesh, India',
  },
  'barsana-nikunj': {
    id: 'barsana-nikunj',
    src: '/assets/darshan/barsana-nikunj-lata.webp',
    label: 'निकुञ्ज लता',
    mandir: 'श्री वृन्दावन निकुञ्ज',
    focusY: 0.25,
    width: 1200,
    height: 1500,
    tag: 'निकुञ्ज',
    seoCaption: 'श्री वृन्दावन धाम की सघन निकुञ्ज लताओं में प्रिया-प्रियतम की नित्य विहार स्थली।',
    geo: 'Vrindavan, Mathura, Uttar Pradesh, India',
  },
  'barsana-kishori': {
    id: 'barsana-kishori',
    src: '/assets/darshan/barsana-kishori-ju.webp',
    label: 'श्री किशोरी जू',
    mandir: 'बरसाना महल झांकी',
    focusY: 0.22,
    width: 1200,
    height: 1500,
    tag: 'बरसाना',
    seoCaption: 'करुणामयी निकुंजेश्वरी श्री राधा किशोरी जू का पावन बरसाना महल दर्शन।',
    geo: 'Barsana, Mathura, Uttar Pradesh, India',
  },
  phoolbangla: {
    id: 'phoolbangla',
    src: '/assets/darshan/radhavallabh-phool.webp',
    label: 'फूल बंगला',
    mandir: 'श्री राधावल्लभ निकुञ्ज महोत्सव',
    focusY: 0.38,
    width: 1200,
    height: 1500,
    tag: 'फूल बंगला',
    seoCaption: 'श्री वृन्दावन देवालय में सुगंधित पुष्पों से सज्जित भव्य फूल बंगला झांकी।',
    geo: 'Vrindavan, Mathura, Uttar Pradesh, India',
  },
  'radharaman-mukharavind': {
    id: 'radharaman-mukharavind',
    src: '/assets/darshan/radharaman-mukharavind.webp',
    label: 'मुखारविंद',
    mandir: 'श्री राधारमण लाल, वृन्दावन',
    focusY: 0.2,
    width: 1200,
    height: 1500,
    tag: 'गीता-भागवत',
    seoCaption: 'स्वयं-प्रकट ठाकुर श्री राधारमण लाल जी के मंदस्मित मुखारविंद का दिव्य दर्शन।',
    geo: 'Vrindavan, Mathura, Uttar Pradesh, India',
  },
  'radharaman-mayur': {
    id: 'radharaman-mayur',
    src: '/assets/darshan/radharaman-mayur-mukut.webp',
    label: 'मोर मुकुट',
    mandir: 'नित्य शृंगार दर्शन',
    focusY: 0.2,
    width: 1200,
    height: 1500,
    tag: 'कृष्ण',
    seoCaption: 'मोर-मुकुट एवं मकराकृत कुण्डल धारण किए श्री श्यामसुन्दर का मनोहारी शृंगार।',
    geo: 'Vrindavan, Mathura, Uttar Pradesh, India',
  },
  'radharaman-murali': {
    id: 'radharaman-murali',
    src: '/assets/darshan/radharaman-swarna-murali.webp',
    label: 'वेणु माधुरी',
    mandir: 'श्री राधारमण लाल',
    focusY: 0.38,
    width: 1200,
    height: 1500,
    tag: 'वेणु',
    seoCaption: 'अधरों पर स्वर्ण मुरली धारण किए वेणुगोपाल श्री राधारमण लाल जी।',
    geo: 'Vrindavan, Mathura, Uttar Pradesh, India',
  },
  'radharaman-pitambar': {
    id: 'radharaman-pitambar',
    src: '/assets/darshan/radharaman-pitambar.webp',
    label: 'पीताम्बर शृंगार',
    mandir: 'श्री राधारमण देव जू',
    focusY: 0.32,
    width: 1200,
    height: 1500,
    tag: 'गीता-भागवत',
    seoCaption: 'पीताम्बर व वैजयन्ती माला धारण किए श्री राधारमण देव जू का राजसी दर्शन।',
    geo: 'Vrindavan, Mathura, Uttar Pradesh, India',
  },
  'radharaman-tribhangi': {
    id: 'radharaman-tribhangi',
    src: '/assets/darshan/radharaman-tribhangi.webp',
    label: 'त्रिभंगी लाल',
    mandir: 'श्री राधारमण मंदिर, वृन्दावन',
    focusY: 0.3,
    width: 1200,
    height: 1500,
    tag: 'कृष्ण',
    seoCaption: 'त्रिभंगी ललित मुद्रा में विराजमान रसिकशेखर ठाकुर श्री राधारमण लाल।',
    geo: 'Vrindavan, Mathura, Uttar Pradesh, India',
  },
  'radharaman-rajat': {
    id: 'radharaman-rajat',
    src: '/assets/darshan/radharaman-rajat-singhasan.webp',
    label: 'रजत सिंहासन',
    mandir: 'श्री राधारमण देव जू',
    focusY: 0.3,
    width: 1200,
    height: 1500,
    tag: 'सिंहासन',
    seoCaption: 'भव्य रजत सिंहासन पर विराजित श्री राधारमण सरकार का उत्सव दर्शन।',
    geo: 'Vrindavan, Mathura, Uttar Pradesh, India',
  },
  'barsana-radhavallabh': {
    id: 'barsana-radhavallabh',
    src: '/assets/darshan/barsana-radhavallabh-jhanki.webp',
    label: 'रसिक झांकी',
    mandir: 'श्री राधावल्लभ लाल',
    focusY: 0.28,
    width: 1200,
    height: 1500,
    tag: 'रसिक वाणी',
    seoCaption: 'श्री राधावल्लभ मंदिर वृन्दावन की पावन रसिक झांकी एवं शृंगार सेवा।',
    geo: 'Vrindavan, Mathura, Uttar Pradesh, India',
  },
  'barsana-mandap': {
    id: 'barsana-mandap',
    src: '/assets/darshan/barsana-mahal-mandap.webp',
    label: 'बरसाना महल',
    mandir: 'श्रीजी मन्दिर बरसाना',
    focusY: 0.35,
    width: 1200,
    height: 1500,
    tag: 'बरसाना',
    seoCaption: 'भानगढ़ शिखर स्थित श्रीजी मंदिर बरसाना महल के स्वर्ण मण्डप का दर्शन।',
    geo: 'Barsana, Mathura, Uttar Pradesh, India',
  },
  'panch-aarti': {
    id: 'panch-aarti',
    src: '/assets/darshan/radharaman-panch-aarti.webp',
    label: 'संध्या आरती',
    mandir: 'श्री राधारमण मंदिर, वृन्दावन',
    focusY: 0.35,
    width: 1200,
    height: 1500,
    tag: 'आरती',
    seoCaption: 'श्री राधारमण मंदिर वृन्दावन में पंच-दीपों से संध्या आरती सेवा का दिव्य दृश्य।',
    geo: 'Vrindavan, Mathura, Uttar Pradesh, India',
  },
  'sant-darbar': {
    id: 'sant-darbar',
    src: '/assets/darshan/sant-sewa-darbar.webp',
    label: 'संत सेवा दरबार',
    mandir: 'श्री वृन्दावन संत परिकर',
    focusY: 0.2,
    width: 1200,
    height: 1500,
    tag: 'संत',
    seoCaption: 'श्री वृन्दावन धाम के रसिक संतों व आचार्यों का पावन सेवा-सत्संग दरबार।',
    geo: 'Vrindavan, Mathura, Uttar Pradesh, India',
  },
  'sant-samvad': {
    id: 'sant-samvad',
    src: '/assets/darshan/sant-satsang-samvad.webp',
    label: 'सत्संग संवाद',
    mandir: 'रसिक सत्संग दर्शन',
    focusY: 0.2,
    width: 1200,
    height: 1500,
    tag: 'संत',
    seoCaption: 'भगवन्नाम संकीर्तन एवं रसिक वाणी सत्संग संवाद में लीन भक्त-मण्डली।',
    geo: 'Vrindavan, Mathura, Uttar Pradesh, India',
  },
  'ram-darbar': {
    id: 'ram-darbar',
    src: '/assets/darshan/katha-ram-darbar.webp',
    label: 'श्री राम दरबार',
    mandir: 'अवध धाम पावन झांकी',
    focusY: 0.2,
    width: 1200,
    height: 1500,
    tag: 'रामायण',
    seoCaption: 'श्री सीताराम, लक्ष्मण एवं भक्त हनुमान जी सहित भव्य श्री राम दरबार झांकी।',
    geo: 'Ayodhya, Uttar Pradesh, India',
  },
  'raghunath-ji': {
    id: 'raghunath-ji',
    src: '/assets/darshan/katha-raghunath-ji.webp',
    label: 'श्री रघुनाथ जू',
    mandir: 'श्री रघुनाथ मंदिर दर्शन',
    focusY: 0.2,
    width: 1200,
    height: 1500,
    tag: 'रामायण',
    seoCaption: 'मर्यादा पुरुषोत्तम भगवान श्री रघुनाथ जी का सौम्य राजसी शृंगार दर्शन।',
    geo: 'Ayodhya, Uttar Pradesh, India',
  },
  'janaki-ju': {
    id: 'janaki-ju',
    src: '/assets/darshan/katha-janaki-ju.webp',
    label: 'श्री जानकी-राघव',
    mandir: 'पावन सीताराम दर्शन',
    focusY: 0.2,
    width: 1200,
    height: 1500,
    tag: 'रामायण',
    seoCaption: 'जगज्जननी माँ जानकी एवं प्रभु श्री राघवेन्द्र सरकार का युगल दर्शन।',
    geo: 'Ayodhya, Uttar Pradesh, India',
  },
  'mahotsav-dwar': {
    id: 'mahotsav-dwar',
    src: '/assets/darshan/katha-mahotsav-dwar.webp',
    label: 'महोत्सव द्वार',
    mandir: 'पावन मन्दिर प्रवेश दर्शन',
    focusY: 0.35,
    width: 1200,
    height: 1500,
    tag: 'महाग्रंथ',
    seoCaption: 'तोरण व पुष्पमालाओं से अलंकृत प्राचीन देवालय महोत्सव प्रवेश द्वार।',
    geo: 'Vrindavan, Mathura, Uttar Pradesh, India',
  },
  'mandapa-aarti': {
    id: 'mandapa-aarti',
    src: '/assets/darshan/mandapa-aarti-seva.webp',
    label: 'मण्डप आरती',
    mandir: 'पावन आरती पारायण सेवा',
    focusY: 0.28,
    width: 899,
    height: 1599,
    tag: 'आरती',
    seoCaption: 'देवालय मण्डप में शंख-घण्टा नाद के मध्य नित्य आरती पारायण सेवा।',
    geo: 'Vrindavan, Mathura, Uttar Pradesh, India',
  },
  'darshan-hasta-kamal': {
    id: 'darshan-hasta-kamal',
    src: '/assets/darshan/darshan-hasta-kamal.webp',
    label: 'हस्त-कमल दर्शन',
    mandir: 'श्री वृन्दावन धाम',
    focusY: 0.35,
    width: 895,
    height: 1120,
    tag: 'शृंगार',
    seoCaption: 'पुष्प एवं सुवर्ण कंकण शोभित ठाकुर जी के कर-कमल का दिव्य दर्शन।',
    geo: 'Vrindavan, Mathura, Uttar Pradesh, India',
  },
  'radharaman-neelamber': {
    id: 'radharaman-neelamber',
    src: '/assets/darshan/radharaman-neelamber-throne.webp',
    label: 'नीलाम्बर सिंहासन',
    mandir: 'श्री राधारमण मंदिर, वृन्दावन',
    focusY: 0.25,
    width: 960,
    height: 1200,
    tag: 'निकुञ्ज',
    seoCaption: 'नीलाम्बर शृंगार एवं सिंहासन पर विराजित ठाकुर श्री राधारमण लाल।',
    geo: 'Vrindavan, Mathura, Uttar Pradesh, India',
  },
  'radharaman-ratna-mukut': {
    id: 'radharaman-ratna-mukut',
    src: '/assets/darshan/radharaman-ratna-mukut.webp',
    label: 'रत्न मुकुट',
    mandir: 'श्री राधारमण देव जू',
    focusY: 0.22,
    width: 788,
    height: 985,
    tag: 'शृंगार',
    seoCaption: 'रत्नजटित मुकुट धारण किए ठाकुर श्री राधारमण देव जू का उज्ज्वल दर्शन।',
    geo: 'Vrindavan, Mathura, Uttar Pradesh, India',
  },
  'radharaman-sheet': {
    id: 'radharaman-sheet',
    src: '/assets/darshan/radharaman-sheet-shringar.webp',
    label: 'शीतकालीन शृंगार',
    mandir: 'श्री राधारमण मंदिर, वृन्दावन',
    focusY: 0.25,
    width: 901,
    height: 1200,
    tag: 'सेवा',
    seoCaption: 'शीतकालीन राजभोग एवं गर्म वस्त्र शृंगार में श्री राधारमण लाल।',
    geo: 'Vrindavan, Mathura, Uttar Pradesh, India',
  },
  'radharaman-vaishnav-mala': {
    id: 'radharaman-vaishnav-mala',
    src: '/assets/darshan/radharaman-vaishnav-mala.webp',
    label: 'वैजयन्ती माल',
    mandir: 'श्री राधारमण मंदिर, वृन्दावन',
    focusY: 0.28,
    width: 961,
    height: 1200,
    tag: 'भक्ति',
    seoCaption: 'पुष्प-वैजयन्ती माला से अलंकृत श्री राधारमण सरकार का भव्य दर्शन।',
    geo: 'Vrindavan, Mathura, Uttar Pradesh, India',
  },
  'radharaman-neel-shringar': {
    id: 'radharaman-neel-shringar',
    src: '/assets/darshan/radharaman-neel-shringar.webp',
    label: 'नील-कुसुम शृंगार',
    mandir: 'श्री राधारमण मंदिर, वृन्दावन',
    focusY: 0.26,
    width: 960,
    height: 1200,
    tag: 'शृंगार',
    seoCaption: 'नीलवसन व रत्न-हार धारण किए श्री राधारमण जू का सन्ध्य-दर्शन।',
    geo: 'Vrindavan, Mathura, Uttar Pradesh, India',
  },
  'radharaman-kesariya-venu': {
    id: 'radharaman-kesariya-venu',
    src: '/assets/darshan/radharaman-kesariya-venu.webp',
    label: 'केसरिया वेणु वादन',
    mandir: 'श्री राधारमण मंदिर, वृन्दावन',
    focusY: 0.28,
    width: 947,
    height: 1183,
    tag: 'वेणु',
    seoCaption: 'केसरिया बागा व वंशी सहित मधुर वेणु-नाद मुद्रा में श्री राधारमण लाल।',
    geo: 'Vrindavan, Mathura, Uttar Pradesh, India',
  },
  'radharaman-prachin-mandap': {
    id: 'radharaman-prachin-mandap',
    src: '/assets/darshan/radharaman-prachin-mandap.webp',
    label: 'प्राचीन मण्डप सेवा',
    mandir: 'श्री राधारमण देवस्थान',
    focusY: 0.3,
    width: 677,
    height: 1200,
    tag: 'धाम',
    seoCaption: 'प्राचीन शिल्प-अलंकृत मण्डप में विराजित श्री राधारमण जू का दर्शन।',
    geo: 'Vrindavan, Mathura, Uttar Pradesh, India',
  },
  'radharaman-neel-mandap': {
    id: 'radharaman-neel-mandap',
    src: '/assets/darshan/radharaman-neel-mandap.webp',
    label: 'नील मण्डप संध्या',
    mandir: 'श्री राधारमण मंदिर, वृन्दावन',
    focusY: 0.28,
    width: 959,
    height: 1200,
    tag: 'संध्या',
    seoCaption: 'गोधूलि वेला में नील मण्डप झांकी में विराजमान श्री राधारमण प्रभु।',
    geo: 'Vrindavan, Mathura, Uttar Pradesh, India',
  },
  'radharaman-yugal-mandap': {
    id: 'radharaman-yugal-mandap',
    src: '/assets/darshan/radharaman-yugal-mandap.webp',
    label: 'युगल मण्डप',
    mandir: 'श्री राधारमण निकुञ्ज',
    focusY: 0.32,
    width: 960,
    height: 1200,
    tag: 'निकुञ्ज',
    seoCaption: 'राधारमण मन्दिर के युगल मण्डप में प्रिया-प्रियतम की मनोहर झांकी।',
    geo: 'Vrindavan, Mathura, Uttar Pradesh, India',
  },
  'barsana-yugal-lal': {
    id: 'barsana-yugal-lal',
    src: '/assets/darshan/barsana-yugal-lal.webp',
    label: 'बरसाना युगल लाल',
    mandir: 'श्रीजी महल, बरसाना धाम',
    focusY: 0.24,
    width: 903,
    height: 1200,
    tag: 'बरसाना',
    seoCaption: 'श्रीधाम बरसाना महल में श्री राधा-माधव युगल सरकार का मंगलमय दर्शन।',
    geo: 'Barsana, Mathura, Uttar Pradesh, India',
  },
  'barsana-mandap-sewa': {
    id: 'barsana-mandap-sewa',
    src: '/assets/darshan/barsana-mandap-sewa.webp',
    label: 'मण्डप राजभोग सेवा',
    mandir: 'श्रीजी मंदिर बरसाना',
    focusY: 0.28,
    width: 901,
    height: 1200,
    tag: 'बरसाना',
    seoCaption: 'श्रीजी महल बरसाना के राजभोग मण्डप में दिव्य शृंगार सेवा।',
    geo: 'Barsana, Mathura, Uttar Pradesh, India',
  },
};

/** Perceptual dHash duplicate families — never place two members in the same 4-plate carousel */
const DUPLICATE_PLATE_GROUPS: ReadonlyArray<readonly string[]> = [
  ['barsana-radhavallabh', 'radhavallabh-peacock'],
  ['radharaman-jamuni', 'radharaman-simhasan'],
  ['r2-gopi-griha-makhan-leela-natkhat-shyam', 'r2-shri-gokul-makhanchor-divya-bal-darshan'],
  ['r2-gokul-dahi-handi-mahotsav-gopala', 'r2-swarna-sandhya-makhan-handi-utsav-gokul'],
];

const DUPLICATE_FAMILY_MAP: Record<string, string> = {};
for (const grp of DUPLICATE_PLATE_GROUPS) {
  const familyKey = grp[0];
  for (const id of grp) {
    DUPLICATE_FAMILY_MAP[id] = familyKey;
  }
}

const R2_PLATES_MAP: Record<string, DarshanVisualChoice> = {};
const R2_KEYWORD_INDEX: Record<string, string[]> = {};

for (const item of R2_DARSHAN_PLATES) {
  R2_PLATES_MAP[item.id] = {
    id: item.id,
    src: item.src,
    label: item.label,
    mandir: item.mandir,
    focusY: item.focusY,
    width: item.width,
    height: item.height,
    tag: item.tag,
    seoCaption: item.seoCaption,
    geo: item.geo,
  };
  for (const kw of item.keywords) {
    const k = kw.toLowerCase().trim();
    if (!k) continue;
    if (!R2_KEYWORD_INDEX[k]) R2_KEYWORD_INDEX[k] = [];
    R2_KEYWORD_INDEX[k].push(item.id);
  }
}

/** Master catalog of curated high-resolution WebP plates (`/assets/darshan/*` + Cloudflare R2 `/media/darshan/*`) */
export const MASTER_DARSHAN_PLATES: Record<string, DarshanVisualChoice> = {
  ...TEMPLE_DARSHAN_PLATES,
  ...R2_PLATES_MAP,
};

export const DARSHAN_RULES_BY_GRANTHA: Record<string, string[]> = {
  'valmiki-ramayana': [
    'r2-bal-rama-sarayu-sunrise-prarthana-ayodhya',
    'r2-kodanda-rama-divine-archer-sunset-darshan',
    'r2-hanuman-sundarkand-ocean-leap-dawn-darshan',
    'r2-ayodhya-kanak-bhavan-prabhat-bal-rama',
    'r2-swarnim-prabhat-ayodhya-raghav-lalla-darshan',
    'ram-darbar',
    'raghunath-ji',
    'janaki-ju',
  ],
  ramcharitmanas: [
    'r2-swarnim-prabhat-ayodhya-raghav-lalla-darshan',
    'r2-bal-rama-sarayu-sunrise-prarthana-ayodhya',
    'r2-hanuman-sundarkand-ocean-leap-dawn-darshan',
    'r2-kodanda-rama-divine-archer-sunset-darshan',
    'r2-ayodhya-kanak-bhavan-prabhat-bal-rama',
    'raghunath-ji',
    'ram-darbar',
    'janaki-ju',
  ],
  'bhagavad-gita': [
    'r2-chaturbhuja-narayana-darshan-gokul-krishna',
    'r2-panchajanya-divya-shankha-jyoti-krishna',
    'r2-prabhat-ashirvad-karuna-drishti-krishna',
    'r2-bal-krishna-cosmic-dewdrop-brahmanda-darshan',
    'r2-brahma-srishti-padma-bhagavatam-tritiya-skandha',
    'r2-divya-jyoti-kiran-kautuk-prabhat-krishna',
    'radharaman-mukharavind',
    'radharaman-pitambar',
    'radharaman-tribhangi',
  ],
  'shrimad-bhagavatam': [
    'r2-parikshit-shukadev-bhagavatam-sabha-katha',
    'r2-akrura-yamuna-darshan-sheshashayi-vishnu',
    'r2-brahma-srishti-padma-bhagavatam-tritiya-skandha',
    'r2-chaturbhuja-narayana-darshan-gokul-krishna',
    'r2-shri-giriraj-govardhan-dharan-leela-vrindavan',
    'r2-damodar-ukhal-bandhan-yamalarjuna-leela',
    'r2-bal-krishna-makhan-leela-gwal-bal-gokul',
    'r2-krishna-balarama-dauji-gwal-samvad-vrindavan',
    'r2-bhagavatam-balarama-gada-hala-asura-vadh',
    'radharaman-mayur',
    'radharaman-murali',
  ],
  'srimad-bhagavatam': [
    'r2-parikshit-shukadev-bhagavatam-sabha-katha',
    'r2-akrura-yamuna-darshan-sheshashayi-vishnu',
    'r2-chaturbhuja-narayana-darshan-gokul-krishna',
    'r2-shri-giriraj-govardhan-dharan-leela-vrindavan',
    'r2-damodar-ukhal-bandhan-yamalarjuna-leela',
    'r2-bal-krishna-makhan-leela-gwal-bal-gokul',
    'radharaman-mayur',
    'radharaman-yugal',
  ],
  'durga-saptashati': [
    'r2-sandhya-dipotsav-jyoti-darshan-krishna',
    'panch-aarti',
    'mandapa-aarti',
    'mahotsav-dwar',
  ],
  'hit-chaurasi': [
    'radhavallabh-peacock',
    'r2-radha-krishna-nikunj-prasad-bhog-seva',
    'r2-vansivat-kadamba-yugal-shyam-radha-peacock',
    'r2-bansidhar-shyam-swarna-venu-mukut-portrait',
    'r2-radharaman-chauri-sakhi-pichwai-mandap',
    'r2-bansivat-prabhat-murali-naad-krishna',
    'r2-maan-leela-shri-radha-manohar-krishna',
    'r2-sunlit-pushpa-nikunj-krishna-madhuri',
    'barsana-nikunj',
    'r2-swarna-bansuri-kamal-mayur-pankh-emblem',
    'phoolbangla',
  ],
  'sevak-vani': [
    'radhavallabh-peacock',
    'r2-radha-kripa-acharya-bhakta-vatsalya-vrindavan',
    'sant-darbar',
    'r2-swarna-bansuri-kamal-mayur-pankh-emblem',
    'barsana-radhavallabh',
    'r2-prabhat-ashirvad-karuna-drishti-krishna',
  ],
  'bayalees-leela': [
    'r2-maan-leela-shri-radha-manohar-krishna',
    'r2-radha-krishna-nikunj-prasad-bhog-seva',
    'barsana-nikunj',
    'r2-nikunj-lata-jhanki-darshan-bihari-ji',
    'r2-sharad-chandrika-jal-pratibimba-krishna',
    'barsana-ladili',
    'r2-bansidhar-shyam-swarna-venu-mukut-portrait',
    'radharaman-yugal',
    'phoolbangla',
  ],
  'bayalis-lila': [
    'barsana-nikunj',
    'r2-nikunj-lata-jhanki-darshan-bihari-ji',
    'barsana-ladili',
    'radharaman-yugal',
  ],
  kelimal: [
    'r2-radharaman-chauri-sakhi-pichwai-mandap',
    'r2-nikunj-lata-jhanki-darshan-bihari-ji',
    'r2-radharaman-firozi-choga-swarna-bansuri',
    'r2-sunlit-pushpa-nikunj-krishna-madhuri',
    'r2-swarna-nikunj-vatika-bal-bihari-darshan',
    'radharaman-murali',
    'barsana-nikunj',
    'r2-kusum-titli-madhurya-nikunj-gopala',
  ],
  'sur-sagar': [
    'r2-bal-krishna-makhan-leela-gwal-bal-gokul',
    'r2-kamal-harsha-bal-gopal-vrindavan',
    'r2-madhuvan-mayur-sakha-bal-murali',
    'r2-range-hath-makhan-chori-yashoda-kanha',
    'r2-damodar-ukhal-bandhan-yamalarjuna-leela',
    'r2-shri-giriraj-govardhan-dharan-leela-vrindavan',
    'r2-padma-vatika-dhyana-bal-mukund',
    'r2-go-vatsa-swarna-prabhat-gopal-vrindavan',
  ],
  'vyas-vani': [
    'barsana-radhavallabh',
    'r2-venu-madhuri-bihag-prabhat-shyam-sundar',
    'r2-braj-rangotsav-holi-gulal-krishna-celebration',
    'radhavallabh-peacock',
    'sant-samvad',
  ],
  'raskhan-padavali': [
    'r2-go-vatsa-swarna-prabhat-gopal-vrindavan',
    'r2-bal-krishna-mayur-pankh-kautuk-vrindavan',
    'r2-bansivat-prabhat-murali-naad-krishna',
    'r2-shri-giriraj-govardhan-dharan-leela-vrindavan',
    'radharaman-tribhangi',
    'r2-kamdhenu-vatsa-sneha-alingan-gopala',
  ],
  'prem-vatika': [
    'r2-sunlit-pushpa-nikunj-krishna-madhuri',
    'r2-swarna-nikunj-vatika-bal-bihari-darshan',
    'radharaman-tribhangi',
    'barsana-nikunj',
    'r2-swarna-kiran-hridaya-mudra-prema-shyam',
  ],
  stotras: [
    'r2-panchajanya-divya-shankha-jyoti-krishna',
    'barsana-ladili',
    'r2-sharad-indu-kailash-shiva-nandi-dhyana',
    'barsana-kishori',
    'r2-prabhat-ashirvad-karuna-drishti-krishna',
    'r2-sandhya-dipotsav-jyoti-darshan-krishna',
    'panch-aarti',
  ],
  'radha-sudha-nidhi': [
    'barsana-kishori',
    'barsana-ladili',
    'r2-kamal-sarovar-lajja-smita-ushakala-shyam',
    'r2-sunlit-pushpa-nikunj-krishna-madhuri',
    'radharaman-yugal',
    'radhavallabh-peacock',
  ],
  'gopi-geet': [
    'r2-sharad-nisha-jyoti-shyamsundar',
    'r2-sharad-chandrika-jal-pratibimba-krishna',
    'r2-radhakund-venu-swar-bal-krishna',
    'r2-bansivat-prabhat-murali-naad-krishna',
    'r2-yamuna-tira-swarna-sandhya-krishna-darshan',
    'radharaman-murali',
    'barsana-nikunj',
  ],
  'braj-rasiya': [
    'r2-braj-rangotsav-holi-gulal-krishna-celebration',
    'r2-radharaman-basant-surajmukhi-firozi-mukharavind',
    'r2-gokul-dahi-handi-mahotsav-gopala',
    'phoolbangla',
    'barsana-ladili',
    'r2-sunlit-pushpa-nikunj-krishna-madhuri',
  ],
  'braj-dohe': [
    'r2-swarna-bansuri-kamal-mayur-pankh-emblem',
    'r2-venu-madhuri-bihag-prabhat-shyam-sundar',
    'radhavallabh-peacock',
    'r2-indradhanushi-mor-pankh-niharate-shyam',
    'barsana-nikunj',
  ],
  'braj-savaiya': [
    'r2-go-vatsa-swarna-prabhat-gopal-vrindavan',
    'r2-kalindi-yamuna-arunodaya-krishna-darshan',
    'radharaman-tribhangi',
    'r2-pavan-lahar-mayur-pankh-sparsh-krishna',
  ],
  'braj-dham': [
    'r2-shri-giriraj-govardhan-dharan-leela-vrindavan',
    'r2-padma-sarovar-komal-darshan-shyam-sundar',
    'barsana-mandap',
    'r2-kalindi-yamuna-arunodaya-krishna-darshan',
    'barsana-nikunj',
    'phoolbangla',
  ],
  ashtadash: [
    'r2-swarna-bansuri-kamal-mayur-pankh-emblem',
    'radharaman-murali',
    'sant-darbar',
    'barsana-nikunj',
  ],
  vrindavan: [
    'r2-vrindavan-van-varsha-snata-bihari-darshan',
    'barsana-nikunj',
    'r2-nikunj-lata-jhanki-darshan-bihari-ji',
    'radhavallabh-peacock',
    'phoolbangla',
  ],
};

export const DARSHAN_RULES_BY_THEME: Record<string, string[]> = {
  'holi-fag': [
    'r2-braj-rangotsav-holi-gulal-krishna-celebration',
    'phoolbangla',
    'barsana-ladili',
    'barsana-mandap',
    'r2-sunlit-pushpa-nikunj-krishna-madhuri',
  ],
  radhashtami: [
    'barsana-ladili',
    'barsana-kishori',
    'barsana-mandap',
    'r2-kamal-sarovar-lajja-smita-ushakala-shyam',
    'r2-sunlit-pushpa-nikunj-krishna-madhuri',
  ],
  jhulan: [
    'r2-pavas-varsha-swagat-anand-krishna-malhar',
    'r2-vrindavan-van-varsha-snata-bihari-darshan',
    'r2-varsha-bhiga-mor-pankh-karuna-krishna',
    'r2-nikunj-lata-jhanki-darshan-bihari-ji',
    'phoolbangla',
  ],
  'sharad-purnima-maharaas': [
    'r2-sharad-chandrika-jal-pratibimba-krishna',
    'r2-bansivat-prabhat-murali-naad-krishna',
    'r2-nikunj-nishant-khadyot-jyoti-shyam',
    'radharaman-yugal',
    'r2-sharad-rajani-jugnu-prakash-bal-krishna',
  ],
  'ashtayama-aarti': [
    'panch-aarti',
    'mandapa-aarti',
    'r2-sandhya-dipotsav-jyoti-darshan-krishna',
    'r2-laddu-gopala-swarna-modak-bhog-darshan',
    'radharaman-rajat',
  ],
  ekadashi: [
    'r2-panchajanya-divya-shankha-jyoti-krishna',
    'r2-sandhya-dipotsav-jyoti-darshan-krishna',
    'mandapa-aarti',
    'r2-prabhat-ashirvad-karuna-drishti-krishna',
  ],
  'radha-naam-mahima': [
    'barsana-kishori',
    'barsana-ladili',
    'radhavallabh-peacock',
    'radharaman-yugal',
    'r2-sunlit-pushpa-nikunj-krishna-madhuri',
  ],
  'vrindavan-dham-mahima': [
    'barsana-nikunj',
    'r2-vrindavan-van-varsha-snata-bihari-darshan',
    'r2-shri-giriraj-govardhan-dharan-leela-vrindavan',
    'r2-kalindi-yamuna-arunodaya-krishna-darshan',
    'radhavallabh-peacock',
  ],
  'nikunj-seva-padas': [
    'r2-radha-krishna-nikunj-prasad-bhog-seva',
    'r2-maan-leela-shri-radha-manohar-krishna',
    'radharaman-yugal',
    'r2-nikunj-lata-jhanki-darshan-bihari-ji',
    'barsana-nikunj',
    'r2-sunlit-pushpa-nikunj-krishna-madhuri',
    'phoolbangla',
  ],
  'virah-prem-padas': [
    'r2-pavas-gavaksh-prema-chinha-shyam-sundar',
    'r2-prema-gavaksh-anand-darshan-kanhaiya',
    'r2-swarna-kiran-hridaya-mudra-prema-shyam',
    'r2-madhukar-bhramar-kautuk-krishna-vrindavan',
  ],
  'prabhati-mangala-padas': [
    'r2-prabhat-ashirvad-karuna-drishti-krishna',
    'r2-arunodaya-madhur-smita-mukharavind-krishna',
    'r2-brahma-muhurta-kamal-dala-krishna-ushakala',
    'r2-ushakala-bihag-sparrow-sneha-bal-krishna',
  ],
  'shayan-aarti-padas': [
    'r2-sandhya-dipotsav-jyoti-darshan-krishna',
    'panch-aarti',
    'r2-godhuli-swarna-astachal-krishna-vrindavan',
    'r2-sharad-rajani-jugnu-prakash-bal-krishna',
  ],
  'sharanagati-vinay-padas': [
    'r2-prabhat-ashirvad-karuna-drishti-krishna',
    'radharaman-mukharavind',
    'barsana-kishori',
    'r2-giridhar-govardhan-brajwasi-raksha-darshan',
  ],
  'guru-vandana-padas': [
    'r2-radha-kripa-acharya-bhakta-vatsalya-vrindavan',
    'sant-darbar',
    'sant-samvad',
    'radhavallabh-peacock',
    'mandapa-aarti',
  ],
  'yamuna-stuti-padas': [
    'r2-yamuna-kadamba-jal-krida-krishna-sakha',
    'r2-akrura-yamuna-darshan-sheshashayi-vishnu',
    'r2-kalindi-yamuna-arunodaya-krishna-darshan',
    'r2-yamuna-tira-swarna-sandhya-krishna-darshan',
    'r2-padma-sarovar-komal-darshan-shyam-sundar',
    'r2-bansivat-prabhat-murali-naad-krishna',
  ],
  'barsana-nandgaon-padas': [
    'barsana-mandap',
    'barsana-ladili',
    'r2-haveli-kashtha-dwar-jhanki-bal-krishna',
    'r2-shri-giriraj-govardhan-dharan-leela-vrindavan',
  ],
  'banke-bihari-stuti': [
    'r2-nikunj-lata-jhanki-darshan-bihari-ji',
    'radhavallabh-peacock',
    'radharaman-yugal',
    'r2-swarna-nikunj-vatika-bal-bihari-darshan',
  ],
  'murali-bansivat-padas': [
    'r2-vansivat-kadamba-yugal-shyam-radha-peacock',
    'r2-bansidhar-shyam-swarna-venu-mukut-portrait',
    'r2-bansivat-prabhat-murali-naad-krishna',
    'r2-venu-madhuri-bihag-prabhat-shyam-sundar',
    'r2-swarna-bansuri-kamal-mayur-pankh-emblem',
    'radharaman-murali',
  ],
};

export const DARSHAN_RULES_BY_CATEGORY: Record<string, string[]> = {
  महाग्रंथ: [
    'r2-panchajanya-divya-shankha-jyoti-krishna',
    'r2-shri-giriraj-govardhan-dharan-leela-vrindavan',
    'r2-bal-rama-sarayu-sunrise-prarthana-ayodhya',
    'radharaman-mukharavind',
    'ram-darbar',
  ],
  epics: [
    'r2-bal-rama-sarayu-sunrise-prarthana-ayodhya',
    'r2-shri-giriraj-govardhan-dharan-leela-vrindavan',
    'r2-panchajanya-divya-shankha-jyoti-krishna',
    'r2-hanuman-sundarkand-ocean-leap-dawn-darshan',
  ],
  'रसिक वाणी': [
    'radhavallabh-peacock',
    'r2-venu-madhuri-bihag-prabhat-shyam-sundar',
    'barsana-ladili',
    'r2-sunlit-pushpa-nikunj-krishna-madhuri',
    'barsana-nikunj',
    'phoolbangla',
  ],
  'काव्य व छंद': [
    'r2-swarna-bansuri-kamal-mayur-pankh-emblem',
    'r2-go-vatsa-swarna-prabhat-gopal-vrindavan',
    'r2-braj-rangotsav-holi-gulal-krishna-celebration',
    'r2-panchajanya-divya-shankha-jyoti-krishna',
    'radharaman-tribhangi',
  ],
  'संत वाणी': [
    'sant-darbar',
    'sant-samvad',
    'radhavallabh-peacock',
    'r2-prabhat-ashirvad-karuna-drishti-krishna',
  ],
  'धाम व लीला': [
    'r2-shri-giriraj-govardhan-dharan-leela-vrindavan',
    'r2-padma-sarovar-komal-darshan-shyam-sundar',
    'barsana-mandap',
    'r2-kalindi-yamuna-arunodaya-krishna-darshan',
    'barsana-nikunj',
  ],
};

export const DARSHAN_RULES_BY_TAG: Record<string, string[]> = {
  ...R2_KEYWORD_INDEX,
  तुलसीदास: [
    'r2-swarnim-prabhat-ayodhya-raghav-lalla-darshan',
    'r2-bal-rama-sarayu-sunrise-prarthana-ayodhya',
    'r2-hanuman-sundarkand-ocean-leap-dawn-darshan',
    'raghunath-ji',
    'ram-darbar',
  ],
  वाल्मीकि: [
    'r2-bal-rama-sarayu-sunrise-prarthana-ayodhya',
    'r2-kodanda-rama-divine-archer-sunset-darshan',
    'r2-ayodhya-kanak-bhavan-prabhat-bal-rama',
    'ram-darbar',
  ],
  सुन्दरकाण्ड: [
    'r2-hanuman-sundarkand-ocean-leap-dawn-darshan',
    'r2-bal-hanuman-surya-udana-divya-leela',
    'r2-anjani-nandan-bal-hanuman-surya-leela',
    'ram-darbar',
  ],
  sundar: [
    'r2-hanuman-sundarkand-ocean-leap-dawn-darshan',
    'r2-bal-hanuman-surya-udana-divya-leela',
    'r2-anjani-nandan-bal-hanuman-surya-leela',
    'ram-darbar',
  ],
  हरिवंश: [
    'radhavallabh-peacock',
    'r2-bansivat-prabhat-murali-naad-krishna',
    'r2-swarna-bansuri-kamal-mayur-pankh-emblem',
    'barsana-radhavallabh',
    'barsana-nikunj',
  ],
  हरिदास: [
    'r2-nikunj-lata-jhanki-darshan-bihari-ji',
    'r2-swarna-nikunj-vatika-bal-bihari-darshan',
    'radharaman-murali',
    'radharaman-yugal',
    'barsana-nikunj',
  ],
  सूरदास: [
    'r2-bal-krishna-makhan-leela-gwal-bal-gokul',
    'r2-range-hath-makhan-chori-yashoda-kanha',
    'r2-damodar-ukhal-bandhan-yamalarjuna-leela',
    'r2-kansya-thali-mukha-darpan-bal-krishna',
    'r2-madhukar-bhramar-kautuk-krishna-vrindavan',
    'r2-ekanta-makhan-chori-gupta-leela-gokul',
  ],
  रसखान: [
    'r2-go-vatsa-swarna-prabhat-gopal-vrindavan',
    'r2-kamdhenu-vatsa-sneha-alingan-gopala',
    'r2-bal-krishna-mayur-pankh-kautuk-vrindavan',
    'r2-shri-giriraj-govardhan-dharan-leela-vrindavan',
  ],
  मीरा: [
    'r2-bansivat-prabhat-murali-naad-krishna',
    'r2-pavas-gavaksh-prema-chinha-shyam-sundar',
    'r2-shri-giriraj-govardhan-dharan-leela-vrindavan',
    'radharaman-murali',
  ],
  कटाक्ष: [
    'barsana-kishori',
    'barsana-ladili',
    'r2-sharad-indu-kailash-shiva-nandi-dhyana',
    'r2-prabhat-ashirvad-karuna-drishti-krishna',
  ],
  kataksh: [
    'barsana-kishori',
    'barsana-ladili',
    'r2-sharad-indu-kailash-shiva-nandi-dhyana',
    'r2-prabhat-ashirvad-karuna-drishti-krishna',
  ],
  राधा: [
    'barsana-ladili',
    'barsana-kishori',
    'r2-sunlit-pushpa-nikunj-krishna-madhuri',
    'radhavallabh-peacock',
    'radharaman-yugal',
    'r2-kamal-sarovar-lajja-smita-ushakala-shyam',
  ],
  radha: [
    'barsana-ladili',
    'barsana-kishori',
    'r2-sunlit-pushpa-nikunj-krishna-madhuri',
    'radhavallabh-peacock',
    'radharaman-yugal',
  ],
};

const STORAGE_KEY = 'vrind_dev_darshan_rules';
let runtimeOverrides: DeveloperDarshanOverrides | null = null;

export function setDeveloperDarshanOverrides(overrides: DeveloperDarshanOverrides | null): void {
  runtimeOverrides = overrides;
  if (typeof window !== 'undefined') {
    try {
      if (overrides) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(overrides));
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {}
  }
}

function getActiveOverrides(): DeveloperDarshanOverrides | null {
  if (runtimeOverrides) return runtimeOverrides;
  if (typeof window !== 'undefined') {
    const winGlobal = (window as unknown as { __VRIND_DARSHAN_RULES__?: DeveloperDarshanOverrides })
      .__VRIND_DARSHAN_RULES__;
    if (winGlobal) return winGlobal;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        runtimeOverrides = JSON.parse(raw) as DeveloperDarshanOverrides;
        return runtimeOverrides;
      }
    } catch {}
  }
  return null;
}

export function hashDarshanSeed(input: string | number | undefined): number {
  const s = String(input ?? '1');
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/**
 * Resolves a contextual picture pool + rotated primary recommendation AND multi-picture variations
 * based on scripture (`granthaId`), verse/story text keywords, saint/raga filters, and deterministic seed.
 */
interface CompiledTagRule {
  tag: string;
  tLow: string;
  re: RegExp;
  boundaryWeight: number;
  subWeight: number;
  canSub: boolean;
  ids: string[];
}

let cachedBuiltInTagRules: CompiledTagRule[] | null = null;
let cachedBuiltInGranthaRules: Array<[string, string[]]> | null = null;
let cachedBuiltInCategoryRules: Array<[string, string[]]> | null = null;
let cachedAllPlateKeys: string[] | null = null;

function buildBoundaryRegex(tLow: string): RegExp {
  const escaped = tLow.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|[\\s,।॥'"()\\-])${escaped}(?=$|[\\s,।॥'"()\\-])`);
}

function getCompiledBuiltInTagRules(): CompiledTagRule[] {
  if (cachedBuiltInTagRules) return cachedBuiltInTagRules;
  const compiled: CompiledTagRule[] = [];
  for (const [tag, ids] of Object.entries(DARSHAN_RULES_BY_TAG)) {
    const tLow = tag.toLowerCase().trim();
    if (tLow.length < 3) continue;
    if (tLow === 'ब्रज' || tLow === 'लीला' || tLow === 'कृष्ण' || tLow === 'braj' || tLow === 'krishna') continue;
    compiled.push({
      tag,
      tLow,
      re: buildBoundaryRegex(tLow),
      boundaryWeight: tLow.length + 4,
      subWeight: tLow.length,
      canSub: tLow.length >= 5,
      ids,
    });
  }
  cachedBuiltInTagRules = compiled;
  return compiled;
}

function resolveDarshanInternal(
  context: DarshanContextQuery,
  includeAllChoices: boolean
): {
  recommended: DarshanVisualChoice;
  variations: DarshanVisualChoice[];
  choices: DarshanVisualChoice[];
  matchedRuleLabel: string;
} {
  const overrides = getActiveOverrides();
  const granthaKey = (context.granthaId || '').toLowerCase().trim();
  const categoryKey = (context.category || '').toLowerCase().trim();
  const searchSpace = [
    context.subtitle,
    context.searchQuery,
    context.textSnippet,
    context.raga,
    context.author,
    context.category,
    context.granthaId,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  const matchedIds: string[] = [];
  let matchedRuleLabel = 'नित्य संदर्शन';
  const themeKey = (context.themeSlug || '').toLowerCase().trim();

  // 0. Explicit Curated Theme Hub Pool (keeps exact primary theme imagery intact at index 0)
  if (themeKey && DARSHAN_RULES_BY_THEME[themeKey]) {
    matchedIds.push(...DARSHAN_RULES_BY_THEME[themeKey]);
    matchedRuleLabel = 'प्रसंग-विशेष दर्शन';
  }

  // 1. Developer Grantha Overrides
  if (granthaKey && overrides?.byGranthaId) {
    for (const [k, ids] of Object.entries(overrides.byGranthaId)) {
      if (granthaKey.includes(k.toLowerCase())) {
        matchedIds.push(...ids);
        matchedRuleLabel = 'डेवलपर नियम';
      }
    }
  }

  // 2. Semantic Keyword / Tag Matches ranked by specificity & pre-filtered with SIMD indexOf
  if (searchSpace) {
    const idScores = new Map<string, number>();
    const normalizedSearch = ` ${searchSpace} `;
    const rules = getCompiledBuiltInTagRules();
    const overrideTags = overrides?.byTag;

    for (let r = 0; r < rules.length; r++) {
      const rule = rules[r];
      // If developer override replaces this tag, evaluate override map below instead
      if (overrideTags && rule.tag in overrideTags) continue;
      if (!normalizedSearch.includes(rule.tLow)) continue;
      const boundaryHit = rule.re.test(normalizedSearch);
      if (!boundaryHit && !rule.canSub) continue;
      const weight = boundaryHit ? rule.boundaryWeight : rule.subWeight;
      const ids = rule.ids;
      for (let idx = 0; idx < ids.length; idx++) {
        const id = ids[idx];
        idScores.set(id, (idScores.get(id) || 0) + weight + (idx < 3 ? 3 - idx : 0));
      }
      if (matchedRuleLabel === 'नित्य संदर्शन') matchedRuleLabel = `${rule.tag} दर्शन`;
    }

    if (overrideTags) {
      for (const [tag, ids] of Object.entries(overrideTags)) {
        const tLow = tag.toLowerCase().trim();
        if (tLow.length < 3) continue;
        if (tLow === 'ब्रज' || tLow === 'लीला' || tLow === 'कृष्ण' || tLow === 'braj' || tLow === 'krishna') continue;
        if (!normalizedSearch.includes(tLow)) continue;
        const boundaryHit = buildBoundaryRegex(tLow).test(normalizedSearch);
        if (!boundaryHit && tLow.length < 5) continue;
        const weight = boundaryHit ? tLow.length + 4 : tLow.length;
        for (let idx = 0; idx < ids.length; idx++) {
          const id = ids[idx];
          idScores.set(id, (idScores.get(id) || 0) + weight + (idx < 3 ? 3 - idx : 0));
        }
        if (matchedRuleLabel === 'नित्य संदर्शन') matchedRuleLabel = `${tag} दर्शन`;
      }
    }

    if (idScores.size > 0) {
      const rankedTagIds = Array.from(idScores.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([id]) => id);
      matchedIds.push(...rankedTagIds);
    }
  }

  // 3. Built-in Grantha / Scripture Rules
  if (granthaKey) {
    if (!cachedBuiltInGranthaRules) {
      cachedBuiltInGranthaRules = Object.entries(DARSHAN_RULES_BY_GRANTHA).map(([k, ids]) => [k.toLowerCase(), ids]);
    }
    for (const [kLow, ids] of cachedBuiltInGranthaRules) {
      if (granthaKey.includes(kLow)) {
        matchedIds.push(...ids);
        if (matchedRuleLabel === 'नित्य संदर्शन') matchedRuleLabel = 'ग्रंथ-संदर्भ दर्शन';
      }
    }
  }

  // 4. Category Segregation Rules
  if (categoryKey) {
    if (!cachedBuiltInCategoryRules) {
      cachedBuiltInCategoryRules = Object.entries(DARSHAN_RULES_BY_CATEGORY).map(([cat, ids]) => [cat.toLowerCase(), ids]);
    }
    for (const [catLow, ids] of cachedBuiltInCategoryRules) {
      if (categoryKey.includes(catLow)) {
        matchedIds.push(...ids);
        if (matchedRuleLabel === 'नित्य संदर्शन') matchedRuleLabel = `${catLow} दर्शन`;
      }
    }
    if (overrides?.byCategory) {
      for (const [cat, ids] of Object.entries(overrides.byCategory)) {
        if (categoryKey.includes(cat.toLowerCase())) {
          matchedIds.push(...ids);
          if (matchedRuleLabel === 'नित्य संदर्शन') matchedRuleLabel = `${cat} दर्शन`;
        }
      }
    }
  }

  const uniqueMatched: string[] = [];
  const seen = new Set<string>();
  for (const id of matchedIds) {
    if (MASTER_DARSHAN_PLATES[id] && !seen.has(id)) {
      seen.add(id);
      uniqueMatched.push(id);
    }
  }

  if (!cachedAllPlateKeys) {
    cachedAllPlateKeys = Object.keys(MASTER_DARSHAN_PLATES);
  }
  const fallbackKeys: string[] = [];
  if (includeAllChoices || uniqueMatched.length < 4) {
    for (const key of cachedAllPlateKeys) {
      if (!seen.has(key)) {
        seen.add(key);
        fallbackKeys.push(key);
      }
    }
  }

  const seed = hashDarshanSeed(context.verseSeed || searchSpace || 'vrind');
  const activePoolIds = uniqueMatched.length >= 4 ? uniqueMatched : [...uniqueMatched, ...fallbackKeys];
  const poolLen = activePoolIds.length;

  // When a curated themeSlug pool matches, preserve exact ordered priority (no cosmic/generic scatter!)
  const variations: DarshanVisualChoice[] = [];
  const usedVar = new Set<string>();
  const usedFamilies = new Set<string>();
  const canUsePlate = (id: string): boolean => {
    if (!MASTER_DARSHAN_PLATES[id] || usedVar.has(id)) return false;
    const fam = DUPLICATE_FAMILY_MAP[id];
    if (fam && usedFamilies.has(fam)) return false;
    return true;
  };
  const markPlateUsed = (id: string): void => {
    usedVar.add(id);
    const fam = DUPLICATE_FAMILY_MAP[id];
    if (fam) usedFamilies.add(fam);
  };

  if (themeKey && DARSHAN_RULES_BY_THEME[themeKey]) {
    for (const id of activePoolIds) {
      if (variations.length >= 4) break;
      if (canUsePlate(id)) {
        markPlateUsed(id);
        variations.push(MASTER_DARSHAN_PLATES[id]);
      }
    }
  } else {
    const windowSize = uniqueMatched.length >= 4 ? Math.min(8, uniqueMatched.length) : Math.min(24, poolLen);
    const startIdx = seed % Math.max(1, windowSize);
    const step = 3; // co-prime rotation inside top-relevant window only
    for (let i = 0; i < windowSize && variations.length < 4; i++) {
      const id = activePoolIds[(startIdx + i * step) % windowSize];
      if (id && canUsePlate(id)) {
        markPlateUsed(id);
        variations.push(MASTER_DARSHAN_PLATES[id]);
      }
    }
  }
  for (const id of activePoolIds) {
    if (variations.length >= 4) break;
    if (canUsePlate(id)) {
      markPlateUsed(id);
      variations.push(MASTER_DARSHAN_PLATES[id]);
    }
  }

  const recommended = variations[0] || MASTER_DARSHAN_PLATES['radhavallabh-peacock'];
  if (!includeAllChoices) {
    return { recommended, variations, choices: variations, matchedRuleLabel };
  }
  const orderedAll = [...uniqueMatched, ...fallbackKeys].map((id) => MASTER_DARSHAN_PLATES[id]);
  const choices = [
    ...variations,
    ...orderedAll.filter((item) => !usedVar.has(item.id)),
  ];

  return { recommended, variations, choices, matchedRuleLabel };
}

/**
 * Resolves a contextual picture pool + rotated primary recommendation AND multi-picture variations
 * based on scripture (`granthaId`), verse/story text keywords, saint/raga filters, and deterministic seed.
 */
export function resolveDarshanChoicesForContent(context: DarshanContextQuery): {
  recommended: DarshanVisualChoice;
  variations: DarshanVisualChoice[];
  choices: DarshanVisualChoice[];
  matchedRuleLabel: string;
} {
  return resolveDarshanInternal(context, true);
}

/** Convenience helper returning `count` (default 4) distinct contextual picture variations for any content item */
export function resolveDarshanVariations(
  context: DarshanContextQuery,
  count = 4
): DarshanVisualChoice[] {
  const needAll = count > 4;
  const { variations, choices } = resolveDarshanInternal(context, needAll);
  return (variations.length >= count ? variations : choices).slice(0, count);
}
