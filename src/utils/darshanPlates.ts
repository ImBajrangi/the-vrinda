/**
 * Curated high-resolution WebP Nitya Darshan plates shared across
 * Smaran hero showcase, Mahagranth gallery plates, and Full-Screen Lightbox.
 */
export interface DarshanPlateItem {
  id: string;
  label: string;
  caption: string;
  mandir: string;
  pos: string;
  src: string;
}

export const NITYA_DARSHAN_PLATES: DarshanPlateItem[] = [
  {
    id: 'yugal',
    label: 'युगल दर्शन',
    caption: 'श्री राधारमण देव जू • नित्य शृंगार सिंहासन',
    mandir: 'श्री राधारमण मंदिर, वृन्दावन',
    pos: 'object-[center_45%]',
    src: '/assets/darshan/radharaman-yugal.webp',
  },
  {
    id: 'radhavallabh',
    label: 'राधावल्लभ',
    caption: 'श्री राधावल्लभ लाल • मोरपंख पीठिका दर्शन',
    mandir: 'श्री राधावल्लभ मंदिर, वृन्दावन',
    pos: 'object-[center_22%]',
    src: '/assets/darshan/radhavallabh-peacock.webp',
  },
  {
    id: 'barsana',
    label: 'श्री लाड़िली लाल',
    caption: 'श्री लाड़िली लाल • पावन बरसाना महल झांकी',
    mandir: 'श्रीजी मंदिर, बरसाना धाम',
    pos: 'object-[center_25%]',
    src: '/assets/darshan/barsana-ladili-lal.webp',
  },
  {
    id: 'panch-aarti',
    label: 'संध्या आरती',
    caption: 'पावन पंच-आरती ज्योति • नित्य संध्या आराधना',
    mandir: 'श्री राधारमण मंदिर, वृन्दावन',
    pos: 'object-[center_35%]',
    src: '/assets/darshan/radharaman-panch-aarti.webp',
  },
  {
    id: 'phoolbangla',
    label: 'फूल बंगला',
    caption: 'दिव्य पुष्प सज्जा • नित्य फूल बंगला झांकी',
    mandir: 'श्री राधावल्लभ मंदिर, वृन्दावन',
    pos: 'object-[center_38%]',
    src: '/assets/darshan/radhavallabh-phool.webp',
  },
  {
    id: 'rajat-singhasan',
    label: 'रजत सिंहासन',
    caption: 'श्री राधारमण देव जू • श्वेत-सुवर्ण रजत सिंहासन',
    mandir: 'श्री राधारमण मंदिर, वृन्दावन',
    pos: 'object-[center_30%]',
    src: '/assets/darshan/radharaman-rajat-singhasan.webp',
  },
  {
    id: 'mayur-mukut',
    label: 'मोर मुकुट',
    caption: 'नील पाग व मोर मुकुट • रसभरी मुस्कान छवि',
    mandir: 'नित्य शृंगार दर्शन',
    pos: 'object-[center_18%]',
    src: '/assets/darshan/radharaman-mayur-mukut.webp',
  },
  {
    id: 'swarna-murali',
    label: 'वेणु माधुरी',
    caption: 'रत्नजड़ित स्वर्ण मुरली व कुण्डल शृंगार',
    mandir: 'श्री राधारमण लाल',
    pos: 'object-[center_35%]',
    src: '/assets/darshan/radharaman-swarna-murali.webp',
  },
  {
    id: 'nikunj-lata',
    label: 'निकुञ्ज लता',
    caption: 'हरित लता मण्डप • प्रिया-प्रियतम विहार छवि',
    mandir: 'श्री वृन्दावन निकुञ्ज',
    pos: 'object-[center_25%]',
    src: '/assets/darshan/barsana-nikunj-lata.webp',
  },
  {
    id: 'mukharavind',
    label: 'मुखारविंद',
    caption: 'श्री राधारमण लाल • निकट मुखारविंद दर्शन',
    mandir: 'नित्य शृंगार दर्शन',
    pos: 'object-[center_18%]',
    src: '/assets/darshan/radharaman-mukharavind.webp',
  },
  {
    id: 'bihari',
    label: 'बाँके बिहारी',
    caption: 'श्री बाँके बिहारी लाल जी • मंगला व संध्या झांकी',
    mandir: 'श्री बाँके बिहारी मंदिर, वृन्दावन',
    pos: 'object-[center_25%]',
    src: '/assets/temples/banke-bihari-v2.webp',
  },
  {
    id: 'mandapa',
    label: 'मण्डप सेवा',
    caption: 'गोस्वामी सेवक मण्डप • नित्य चंवर व पुष्प अर्पण',
    mandir: 'श्री वृन्दावन धाम सेवा',
    pos: 'object-[center_20%]',
    src: '/assets/darshan/mandapa-aarti-seva.webp',
  },
  {
    id: 'radharaman-chauri-pichwai',
    label: 'चँवर पिछवाई',
    caption: 'कल्पवृक्ष व चँवर-सखी पिछवाई में श्री राधारमण जू दरबार',
    mandir: 'श्री राधारमण मन्दिर, वृन्दावन',
    pos: 'object-[center_26%]',
    src: '/media/darshan/radharaman-chauri-sakhi-pichwai-mandap.webp',
  },
  {
    id: 'radharaman-rakt-chandrika',
    label: 'रक्त-चन्द्रिका शृंगार',
    caption: 'रक्त मखमल व स्वर्ण जालीदार चन्द्रिका में श्री राधारमण लाल',
    mandir: 'श्री राधारमण मन्दिर, वृन्दावन',
    pos: 'object-[center_22%]',
    src: '/media/darshan/radharaman-rakt-chandrika-mukut.webp',
  },
  {
    id: 'radharaman-manik-nupur',
    label: 'माणिक-नूपुर शृंगार',
    caption: 'पन्ना-माणिक्य पदक व स्वर्ण घूँघरू नूपुर दर्शन',
    mandir: 'श्री राधारमण मन्दिर, वृन्दावन',
    pos: 'object-[center_35%]',
    src: '/media/darshan/radharaman-manik-padak-ghungroo.webp',
  },
  {
    id: 'radharaman-panch-deep',
    label: 'सन्ध्या पंच-आरती',
    caption: 'कांस्य-नन्दी चौकी पर प्रज्वलित पंच-आरती ज्योति',
    mandir: 'श्री राधारमण मन्दिर, वृन्दावन',
    pos: 'object-[center_38%]',
    src: '/media/darshan/radharaman-nandi-chauk-deepa-aarti.webp',
  },
  {
    id: 'sharad-nisha-shyam',
    label: 'शरद-निशा ज्योत्स्ना',
    caption: 'शरद ज्योत्स्ना में वंशीधर श्यामसुन्दर निकुञ्ज छवि',
    mandir: 'वंशीवट, श्री वृन्दावन धाम',
    pos: 'object-[center_26%]',
    src: '/media/darshan/sharad-nisha-jyoti-shyamsundar.webp',
  },
];
