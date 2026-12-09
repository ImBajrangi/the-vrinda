export type PustakalayaCategory = 'all' | 'mahagranth' | 'bhakti-charitra' | 'stotra-paath';

export interface PustakalayaVolume {
  label: string;
  pages: number;
  sizeLabel: string;
  pdfPath: string;
}

export interface PustakalayaBook {
  id: string;
  titleDevanagari: string;
  titleEnglish: string;
  author: string;
  publisher: string;
  category: Exclude<PustakalayaCategory, 'all'>;
  categoryLabel: string;
  language: 'हिन्दी / संस्कृत' | 'संस्कृत / हिन्दी' | 'हिन्दी (अर्थ सहित)' | 'English';
  totalPages: number;
  summary: string;
  highlights: string[];
  volumes: PustakalayaVolume[];
  webReaderPath?: string;
}

export const PUSTAKALAYA_CATEGORIES: ReadonlyArray<{ id: PustakalayaCategory; label: string }> = [
  { id: 'all', label: 'समस्त ग्रंथ (११)' },
  { id: 'mahagranth', label: 'महाकाव्य व गीता' },
  { id: 'bhakti-charitra', label: 'भक्तमाल व चरित्र' },
  { id: 'stotra-paath', label: 'नित्य स्तोत्र व पाठ' },
];

export const PUSTAKALAYA_BOOKS: PustakalayaBook[] = [
  {
    id: 'ramcharitmanas-hindi-gitapress',
    titleDevanagari: 'श्री रामचरितमानस (हिन्दी टीका सहित — गीताप्रेस)',
    titleEnglish: 'Shri Ramcharitmanas Hindi (Gita Press Edition)',
    author: 'गोस्वामी तुलसीदास जी',
    publisher: 'गीताप्रेस, गोरखपुर',
    category: 'mahagranth',
    categoryLabel: 'महाकाव्य व गीता',
    language: 'हिन्दी (अर्थ सहित)',
    totalPages: 611,
    summary: 'सात काण्डों (बालकाण्ड से उत्तरकाण्ड पर्यन्त) में प्रभु श्रीराम के पावन चरित्र, मर्यादा व भक्ति-रस का प्रामाणिक हिन्दी भावार्थ सहित सम्पूर्ण संस्करण।',
    highlights: ['सात काण्ड सम्पूर्ण', 'सरल हिन्दी टीका सहित', 'प्रातः व अखण्ड पाठ हेतु उपयुक्त'],
    volumes: [{ label: 'सम्पूर्ण ग्रंथ PDF', pages: 611, sizeLabel: '7.4 MB', pdfPath: '/books/ramcharitmanas-hindi-gitapress.pdf' }],
    webReaderPath: '/grantha/ramcharitmanas',
  },
  {
    id: 'sadhak-sanjivani-gita',
    titleDevanagari: 'साधक संजीवनी (श्रीमद्भगवद्गीता विशद टीका)',
    titleEnglish: 'Sadhak Sanjivani — Swami Ramsukhdas Ji',
    author: 'स्वामी रामसुखदास जी महाराज',
    publisher: 'गीताप्रेस, गोरखपुर',
    category: 'mahagranth',
    categoryLabel: 'महाकाव्य व गीता',
    language: 'हिन्दी (अर्थ सहित)',
    totalPages: 1299,
    summary: 'श्रीमद्भगवद्गीता के प्रत्येक श्लोक पर संतशिरोमणि स्वामी रामसुखदास जी महाराज की सुगम, व्यावहारिक और हृदयस्पर्शी व्याख्या।',
    highlights: ['१८ अध्याय विशद भाष्य', 'साधकों के प्रश्नों का समाधान', 'गीता दर्शन का सरल बोध'],
    volumes: [{ label: 'सम्पूर्ण भाष्य PDF', pages: 1299, sizeLabel: '7.7 MB', pdfPath: '/books/sadhak-sanjivani-swami-ramsukhdas.pdf' }],
    webReaderPath: '/grantha/bhagavad-gita',
  },
  {
    id: 'shri-bhaktamal-gitapress',
    titleDevanagari: 'श्री भक्तमाल (भक्ति-सुधा-बिन्दुस्वादिनि टीका — गीताप्रेस)',
    titleEnglish: 'Shri Bhaktamal Complete 4 Volumes (Gita Press)',
    author: 'नाभादास जी (टीकाकार: प्रियादास जी एवं रूपकला जी)',
    publisher: 'गीताप्रेस, गोरखपुर',
    category: 'bhakti-charitra',
    categoryLabel: 'भक्तमाल व चरित्र',
    language: 'हिन्दी / संस्कृत',
    totalPages: 1006,
    summary: 'सतयुग से कलियुग तक अनन्य भक्तों एवं रसिक संतों के पावन चरित्रों का प्रामाणिक महाग्रंथ (सम्पूर्ण मूल संस्करण Cloudflare R2 पर सुरक्षित)।',
    highlights: ['१,००६ पृष्ठ सम्पूर्ण एक ही PDF में', 'प्रियादास जी की कवित्त टीका', 'संत समागम व चरित्र चिंतन'],
    volumes: [
      { label: 'सम्पूर्ण भक्तमाल PDF', pages: 1006, sizeLabel: '38 MB', pdfPath: '/books/shri-bhaktamal-gitapress.pdf' },
    ],
    webReaderPath: '/stories',
  },
  {
    id: 'shuk-sudha-bhagavat',
    titleDevanagari: 'शुक-सुधा (श्रीमद्भागवत सार एवं कथा संग्रह — गीताप्रेस)',
    titleEnglish: 'Shuk Sudha (Gita Press Edition)',
    author: 'गीताप्रेस संपादक मण्डल',
    publisher: 'गीताप्रेस, गोरखपुर',
    category: 'mahagranth',
    categoryLabel: 'महाकाव्य व गीता',
    language: 'हिन्दी (अर्थ सहित)',
    totalPages: 1071,
    summary: 'शुकदेव जी द्वारा परीक्षित को सुनाई गई श्रीमद्भागवत कथा का सरस हिन्दी संकलन — भागवत महात्म्य से श्रीकृष्ण लीलामृत तक।',
    highlights: ['श्रीमद्भागवत महात्म्य सहित', 'दशम स्कन्ध लीला माधुर्य', 'अध्यायवार सुगम अनुक्रमणिका'],
    volumes: [{ label: 'सम्पूर्ण ग्रंथ PDF', pages: 1071, sizeLabel: '3.8 MB', pdfPath: '/books/shuk-sudha-gitapress.pdf' }],
    webReaderPath: '/grantha/shrimad-bhagavatam',
  },
  {
    id: 'ramcharitmanas-english-gitapress',
    titleDevanagari: 'श्रीरामचरितमानस (English Translation — Gita Press)',
    titleEnglish: 'Sri Ramacharitamanasa with English Translation',
    author: 'गोस्वामी तुलसीदास जी',
    publisher: 'गीताप्रेस, गोरखपुर',
    category: 'mahagranth',
    categoryLabel: 'महाकाव्य व गीता',
    language: 'English',
    totalPages: 1119,
    summary: 'Complete bilingual Romanized / English rendition of all seven Kandas of Goswami Tulsidas Ji’s Shri Ramcharitmanas.',
    highlights: ['All 7 Kandas Complete', 'Authentic English Meanings', 'Ideal for Global Seekers'],
    volumes: [{ label: 'Complete PDF Edition', pages: 1119, sizeLabel: '4.9 MB', pdfPath: '/books/ramcharitmanas-english-gitapress.pdf' }],
    webReaderPath: '/grantha/ramcharitmanas',
  },
  {
    id: 'satsang-ke-bikhare-moti',
    titleDevanagari: 'सत्संग के बिखरे मोती (संत उपदेश व बोध प्रसंग)',
    titleEnglish: 'Satsang Ke Bikhare Moti',
    author: 'संत परंपरा संकलन',
    publisher: 'पावन सत्संग प्रकाशन',
    category: 'bhakti-charitra',
    categoryLabel: 'भक्तमाल व चरित्र',
    language: 'हिन्दी / संस्कृत',
    totalPages: 205,
    summary: 'नामस्मरण, संत-सेवा, वैराग्य और भक्ति के अमृत उपदेशों तथा लघु सत्संग प्रसंगों का संकलित ग्रंथ।',
    highlights: ['दैनिक सत्संग चिंतन', 'भक्ति व सदाचार सूत्र', '२०५ पृष्ठ पठनीय संकलन'],
    volumes: [{ label: 'सम्पूर्ण पुस्तक PDF', pages: 205, sizeLabel: '6.3 MB', pdfPath: '/books/satsang-ke-bikhare-moti.pdf' }],
  },
  {
    id: 'sunderkand-gitapress',
    titleDevanagari: 'श्री सुन्दरकाण्ड (मूल व अर्थ सहित — गीताप्रेस)',
    titleEnglish: 'Sunderkand Complete with Meaning (Gita Press)',
    author: 'गोस्वामी तुलसीदास जी',
    publisher: 'गीताप्रेस, गोरखपुर',
    category: 'stotra-paath',
    categoryLabel: 'नित्य स्तोत्र व पाठ',
    language: 'हिन्दी (अर्थ सहित)',
    totalPages: 130,
    summary: 'मंगलवार व शनिवार के नित्य पारायण हेतु हनुमद् चरित्र, लंका दहन एवं विभीषण शरणागति से परिपूर्ण श्री सुन्दरकाण्ड।',
    highlights: ['स्पष्ट देवनागरी अक्षर', 'प्रत्येक दोहा-चौपाई का हिन्दी भावार्थ', 'हनुमान चालीसा व आरती सहित'],
    volumes: [{ label: 'सम्पूर्ण सुन्दरकाण्ड PDF', pages: 130, sizeLabel: '1.9 MB', pdfPath: '/books/sunderkand-gitapress.pdf' }],
    webReaderPath: '/grantha/ramcharitmanas/sundar-kand',
  },
  {
    id: 'ramraksha-stotra-gitapress',
    titleDevanagari: 'श्री रामरक्षास्तोत्रम् (विधि व अर्थ सहित — गीताप्रेस)',
    titleEnglish: 'Shri Ramraksha Stotram (Gita Press)',
    author: 'बुधकौशिक मुनि',
    publisher: 'गीताप्रेस, गोरखपुर',
    category: 'stotra-paath',
    categoryLabel: 'नित्य स्तोत्र व पाठ',
    language: 'संस्कृत / हिन्दी',
    totalPages: 34,
    summary: 'रक्षा कवच स्वरूप पावन श्री रामरक्षा स्तोत्रम् — विनियोग, ध्यान, ३८ सम्पूर्ण श्लोक एवं पारायण फलश्रुति सहित।',
    highlights: ['३८ श्लोक व विनियोग', 'हिन्दी अनुवाद व पारायण विधि', 'अभय व स्वास्थ्य प्रदायक'],
    volumes: [{ label: 'स्तोत्र पुस्तिका PDF', pages: 34, sizeLabel: '597 KB', pdfPath: '/books/shri-ramraksha-stotra-gitapress.pdf' }],
    webReaderPath: '/ritual/shri-ramraksha-stotram',
  },
  {
    id: 'vishnu-sahasranam-gitapress',
    titleDevanagari: 'श्री विष्णु सहस्रनाम स्तोत्रम् (गीताप्रेस)',
    titleEnglish: 'Shri Vishnu Sahasranama Stotram (Gita Press)',
    author: 'महर्षि वेदव्यास (भीष्म-युधिष्ठिर संवाद)',
    publisher: 'गीताप्रेस, गोरखपुर',
    category: 'stotra-paath',
    categoryLabel: 'नित्य स्तोत्र व पाठ',
    language: 'संस्कृत / हिन्दी',
    totalPages: 32,
    summary: 'महाभारत के अनुशासनपर्व अन्तर्गत पितामह भीष्म द्वारा उपदिष्ट भगवान श्रीविष्णु के १,००० पावन नामों का स्तोत्र।',
    highlights: ['पूर्ण ध्यान व पूर्वपीठिका', '१००० दिव्य नाम स्तोत्र रूप में', 'नित्य प्रातः पाठ हेतु श्रेष्ठ'],
    volumes: [{ label: 'सहस्रनाम PDF', pages: 32, sizeLabel: '70 KB', pdfPath: '/books/vishnu-sahasranam-gitapress.pdf' }],
    webReaderPath: '/ritual/shri-vishnu-sahasranam-path',
  },
  {
    id: 'bhakt-surdas-ji',
    titleDevanagari: 'भक्त शिरोमणि महाकवि श्री सूरदास जी चरित्र',
    titleEnglish: 'Sant Surdas Ji Maharaj — Divya Charitra',
    author: 'ब्रज संत चरित्र परम्परा',
    publisher: 'पुष्टिमार्ग / ब्रज साहित्य संग्रह',
    category: 'bhakti-charitra',
    categoryLabel: 'भक्तमाल व चरित्र',
    language: 'हिन्दी / संस्कृत',
    totalPages: 24,
    summary: 'अष्टछाप के प्रमुख कवि श्री सूरदास जी का दिव्य जीवन, वल्लभाचार्य जी से दीक्षा एवं पारसौली में ठाकुर मिलन का पावन प्रसंग।',
    highlights: ['जन्म एवं दीक्षा प्रसंग', 'सूरसागर पद माधुर्य', 'अन्तिम लीला एवं दर्शन'],
    volumes: [{ label: 'चरित्र पुस्तिका PDF', pages: 24, sizeLabel: '213 KB', pdfPath: '/books/bhakt-surdas-ji-charitra.pdf' }],
    webReaderPath: '/bio/surdas-ji',
  },
  {
    id: 'goswami-viththalnath-ji',
    titleDevanagari: 'गोस्वामी श्री विट्ठलनाथ जी (श्री गुसाँईं जी) चरित्र',
    titleEnglish: 'Goswami Shri Viththalnath Ji Charitra',
    author: 'पुष्टिमार्ग वैष्णव परम्परा',
    publisher: 'पुष्टिमार्ग / ब्रज साहित्य संग्रह',
    category: 'bhakti-charitra',
    categoryLabel: 'भक्तमाल व चरित्र',
    language: 'हिन्दी / संस्कृत',
    totalPages: 21,
    summary: 'श्री वल्लभाचार्य जी के द्वितीय पुत्र एवं अष्टछाप की स्थापना करने वाले गोस्वामी श्री विट्ठलनाथ जी के अलौकिक चरित्र व ताज बीबी उद्धार प्रसंग।',
    highlights: ['अष्टछाप मण्डली की स्थापना', 'गोकुल सेवा प्रणाली व उत्सव', 'भक्त ताज बीबी प्रसंग'],
    volumes: [{ label: 'चरित्र पुस्तिका PDF', pages: 21, sizeLabel: '172 KB', pdfPath: '/books/goswami-viththalnath-ji.pdf' }],
    webReaderPath: '/bio/goswami-viththalnath-ji',
  },
];
