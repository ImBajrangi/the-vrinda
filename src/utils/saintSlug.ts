/**
 * Lightweight, zero-dictionary Saint slug & deep-decoding helpers kept in main chunk (~0.5 kB)
 * while full Devanagari transliteration stays code-split in transliterate.ts.
 */

export function safeDecodeDeep(value: string, maxDepth = 3): string {
  if (!value) return '';
  let current = value;
  for (let i = 0; i < maxDepth; i++) {
    if (!/%[0-9A-Fa-f]{2}/.test(current)) break;
    try {
      const next = decodeURIComponent(current);
      if (next === current) break;
      current = next;
    } catch {
      break;
    }
  }
  return current;
}

export function stripSaintHonorifics(value: string): string {
  if (!value) return '';
  return value
    .trim()
    .toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, ' ')
    .replace(/\s+(?:की\s+(?:वाणी|बानी|वानी)|ग्रंथावली|पदावली)$/g, '')
    .replace(/^(?:(?:ललिता\s*अवतार|विशाखा\s*अवतार|रसिक\s*अनन्य|भक्त\s*शिरोमणि|श्री\s*जी|श्री|संत|गोस्वामी|स्वामी|महाकवि|श्रीमहाकवी|भक्त|महाप्रभु|परम\s*पूज्य|जगद्गुरु|जगदगुरु|जगद्गुरू|जगदगुरू|जगदुगुरु|आचार्य|चाचा|डंडी\s*स्वामी|दंडी\s*स्वामी)\s+)+/g, '')
    .replace(/^(?:(?:shri|sri|sant|goswami|swami|mahakavi|bhakt|mahaprabhu|acharya|jagadguru)[-\s]+)+/g, '')
    .replace(/(?:\s+(?:जी|जू|जु|महाराज|महराज|महाप्रभु|देवाचार्य|गोस्वामी|स्वामी|बाबा))+$/g, '')
    .replace(/(?:[-\s]+(?:ji|mahaprabhu|maharaj))+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function compactSaintKey(value: string): string {
  return stripSaintHonorifics(safeDecodeDeep(value))
    .replace(/ठ्ठ/g, 'ट्ठ')
    .replace(/बानी$/g, 'वाणी')
    .replace(/[ंँ]/g, '')
    .replace(/श|ष/g, 'स')
    .replace(/[\s\-_.]+/g, '')
    .trim();
}
