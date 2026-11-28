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
    .replace(/\(.*?\)/g, ' ')
    .replace(/^(?:(?:श्री|संत|गोस्वामी|स्वामी|महाकवि|भक्त|महाप्रभु|परम\s*पूज्य|जगद्गुरु|आचार्य)\s+)+/g, '')
    .replace(/^(?:(?:shri|sri|sant|goswami|swami|mahakavi|bhakt|mahaprabhu|acharya)[-\s]+)+/g, '')
    .replace(/(?:\s+(?:जी|महाराज|महाप्रभु))+$/g, '')
    .replace(/(?:[-\s]+(?:ji|mahaprabhu|maharaj))+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function compactSaintKey(value: string): string {
  return stripSaintHonorifics(safeDecodeDeep(value))
    .replace(/[\s\-_.]+/g, '')
    .trim();
}
