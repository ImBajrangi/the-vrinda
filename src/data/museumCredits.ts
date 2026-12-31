export interface MuseumPlate {
  id: string;
  src: string;
  title: string;
  subtitle: string;
  creator: string;
  license: string;
  objectPos: string;
  kind: 'photo' | 'painting';
}

/**
 * Verified real Wikimedia Commons photographs & Public Domain museum paintings.
 * Zero AI-generated images, zero watermarks. All assets compressed to WebP under /assets/museum/.
 */
export const MUSEUM_PLATES: MuseumPlate[] = [
  {
    id: 'prem-mandir-dusk',
    src: '/assets/museum/real-prem-mandir-dusk.webp',
    title: 'Prem Mandir at Dusk',
    subtitle: 'Vrindavan Dham • Twilight marble illumination',
    creator: 'Parfen Rogozhin',
    license: 'CC BY 2.0',
    objectPos: 'center 42%',
    kind: 'photo',
  },
  {
    id: 'govind-dev-wide',
    src: '/assets/museum/real-govind-dev-wide.webp',
    title: 'Govind Dev Ji Temple, 1590',
    subtitle: 'Historic red sandstone architecture in Vrindavan',
    creator: 'Aman.arch',
    license: 'CC BY-SA 4.0',
    objectPos: 'center 38%',
    kind: 'photo',
  },
  {
    id: 'kusum-sarovar',
    src: '/assets/museum/real-kusum-sarovar.webp',
    title: 'Kusum Sarovar',
    subtitle: 'Sacred Govardhan sandstone pavilions & still water',
    creator: 'Aman.arch',
    license: 'CC BY-SA 4.0',
    objectPos: 'center 50%',
    kind: 'photo',
  },
  {
    id: 'nainsukh-bihari',
    src: '/assets/museum/real-nainsukh-bihari.webp',
    title: 'The Poet Bihari Offers Homage',
    subtitle: 'Pahari miniature attributed to Nainsukh, c. 1760–65',
    creator: 'attr. Nainsukh',
    license: 'Public Domain',
    objectPos: 'center 22%',
    kind: 'painting',
  },
  {
    id: 'aarti-flame',
    src: '/assets/museum/real-aarti-flame.webp',
    title: 'Temple Aarti Jyoti',
    subtitle: 'Evening flame offering along the sacred ghats',
    creator: 'Philip Nalangan',
    license: 'CC BY-SA 4.0',
    objectPos: 'center 48%',
    kind: 'photo',
  },
  {
    id: 'govind-dev-detail',
    src: '/assets/museum/real-govind-dev-detail.webp',
    title: 'Govind Dev Sandstone Arch',
    subtitle: '16th-century carved floral & bracket stonework',
    creator: 'Sharvarism',
    license: 'CC BY-SA 4.0',
    objectPos: 'center 42%',
    kind: 'photo',
  },
  {
    id: 'museum-bower',
    src: '/assets/museum/real-museum-bower.webp',
    title: 'Radha Awaiting Reconciliation',
    subtitle: 'Classical Pahari miniature depicting nikunj viraha',
    creator: 'Pahari School',
    license: 'Public Domain',
    objectPos: 'center 25%',
    kind: 'painting',
  },
  {
    id: 'museum-vermilion',
    src: '/assets/museum/real-museum-vermilion.webp',
    title: 'Krishna and Radha',
    subtitle: 'Archival vermilion miniature, Albright–Knox Art Gallery',
    creator: 'Indian Miniature Archive',
    license: 'Public Domain',
    objectPos: 'center 25%',
    kind: 'painting',
  },
];

export interface CanonicalTrainItem {
  label: string;
  devanagari: string;
  tab: 'padavali' | 'granthas' | 'rituals' | 'stories' | 'biographies' | 'places';
  granthaId?: string;
}

export const COLLECTION_TRAIN_ITEMS: CanonicalTrainItem[] = [
  { label: 'Hit Chaurasi', devanagari: 'हित चौरासी', tab: 'padavali', granthaId: 'hit-chaurasi' },
  { label: 'Kelimal', devanagari: 'केलिमाल', tab: 'padavali', granthaId: 'kelimal' },
  { label: 'Bhagavad Gita', devanagari: 'भगवद्गीता', tab: 'granthas', granthaId: 'bhagavad-gita' },
  { label: 'Ramcharitmanas', devanagari: 'रामचरितमानस', tab: 'granthas', granthaId: 'ramcharitmanas' },
  { label: 'Shrimad Bhagavatam', devanagari: 'श्रीमद्भागवत', tab: 'granthas', granthaId: 'shrimad-bhagavatam' },
  { label: 'Valmiki Ramayana', devanagari: 'वाल्मीकि रामायण', tab: 'granthas', granthaId: 'valmiki-ramayana' },
  { label: 'Durga Saptashati', devanagari: 'दुर्गा सप्तशती', tab: 'granthas', granthaId: 'durga-saptashati' },
  { label: 'Bayalis Leela', devanagari: 'बयालीस लीला', tab: 'padavali', granthaId: 'bayalees-leela' },
  { label: 'Prem Vatika', devanagari: 'प्रेम वाटिका', tab: 'padavali', granthaId: 'raskhan-padavali' },
  { label: 'Nitya Stotras', devanagari: 'नित्य स्तोत्र', tab: 'rituals' },
  { label: 'Rasik Charitra', devanagari: 'रसिक चरित्र', tab: 'biographies' },
  { label: 'Braj Katha', devanagari: 'ब्रज कथा', tab: 'stories' },
  { label: 'Sacred Dhams', devanagari: 'ब्रज धाम', tab: 'places' },
  { label: 'Yamunashtakam', devanagari: 'यमुनाष्टकम्', tab: 'rituals' },
];
