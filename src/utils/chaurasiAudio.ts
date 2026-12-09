import type { SacredPad } from '../types/devotional';

export const CHAURASI_STORAGE_KEYS = {
  LAST_PAD_ID: 'vrind_chaurasi_last_pad_id',
  REPEAT_MODE: 'vrind_audio_repeat_mode',
} as const;

export type AudioRepeatMode = 'queue' | 'one';

/**
 * Verifies a pad truly belongs to Shri Hit Chaurasi Ji (distinct from Sphut Vani / Radha Sudha Nidhi
 * chunks that share the `hit-chaurasi` bundle file).
 */
export function isHitChaurasiPad(pad: SacredPad | null | undefined): boolean {
  if (!pad) return false;
  if (pad.chapterId === 'hit-chaurasi') return true;
  if (/चौरासी/.test(pad.chapterName || '')) return true;
  if (/श्री\s*हित\s*चौरासी|हित\s*चौरासी/.test(pad.titleDevanagari || '')) return true;
  return false;
}

/**
 * Extracts canonical Hit Chaurasi verse number (1..84) for audio file resolution and sorting.
 */
export function getHitChaurasiPadNumber(pad: SacredPad | null | undefined): number | null {
  if (!isHitChaurasiPad(pad)) return null;
  const match = (pad?.titleDevanagari || '').match(/पद\s*(\d+)/);
  const raw = pad?.verseNumber || (match ? parseInt(match[1], 10) : pad?.index);
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 1 && raw <= 84) {
    return raw;
  }
  return null;
}

/**
 * Resolves static Cloudflare Pages MP3 URL (free tier `$0` static CDN under `/audio/*`) for a SacredPad.
 */
export function resolvePadAudioSrc(pad: SacredPad | null | undefined): string | undefined {
  if (!pad) return undefined;
  if (pad.audioUrl) return pad.audioUrl;
  const num = getHitChaurasiPadNumber(pad);
  if (num !== null) {
    return `/audio/hit-chaurasi/SHCJ${num}.mp3`;
  }
  return undefined;
}

/**
 * Builds the ordered, deduplicated 84-pad queue (`SHCJ1`–`SHCJ84`) from loaded SacredDatabase padas.
 */
export function buildHitChaurasiQueue(allPads: SacredPad[]): SacredPad[] {
  const byNum = new Map<number, SacredPad>();
  for (const pad of allPads) {
    const num = getHitChaurasiPadNumber(pad);
    if (num === null) continue;
    const existing = byNum.get(num);
    if (!existing) {
      byNum.set(num, pad);
      continue;
    }
    const existingScore = (existing.verses?.length || 0) + (existing.author ? 1 : 0);
    const nextScore = (pad.verses?.length || 0) + (pad.author ? 1 : 0);
    if (nextScore > existingScore) {
      byNum.set(num, pad);
    }
  }
  return Array.from(byNum.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([, pad]) => pad);
}

const DEVANAGARI_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];

export function toDevanagariDigits(value: number): string {
  return String(Math.max(0, Math.floor(value))).replace(/\d/g, (d) => DEVANAGARI_DIGITS[Number(d)] ?? d);
}

export function loadStoredLastAudioPadId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(CHAURASI_STORAGE_KEYS.LAST_PAD_ID);
  } catch {
    return null;
  }
}

export function saveStoredLastAudioPadId(padId: string): void {
  if (typeof window === 'undefined' || !padId) return;
  try {
    window.localStorage.setItem(CHAURASI_STORAGE_KEYS.LAST_PAD_ID, padId);
  } catch {}
}

export function loadStoredRepeatMode(): AudioRepeatMode {
  if (typeof window === 'undefined') return 'queue';
  try {
    const val = window.localStorage.getItem(CHAURASI_STORAGE_KEYS.REPEAT_MODE);
    return val === 'one' ? 'one' : 'queue';
  } catch {
    return 'queue';
  }
}

export function saveStoredRepeatMode(mode: AudioRepeatMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CHAURASI_STORAGE_KEYS.REPEAT_MODE, mode);
  } catch {}
}
