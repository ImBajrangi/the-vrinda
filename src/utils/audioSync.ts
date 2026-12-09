import type { SacredPad } from '../types/devotional';
import type { WordTimingCue } from '../types/music';
import { extractMainSpeakableVerseLines } from './gnaniTtsHelper';

export interface AudioTimelineSnapshotLike {
  mode: 'idle' | 'audio' | 'speech' | 'naad';
  padId: string | null;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  previewTime?: number | null;
  duration: number;
  playbackRate?: number;
  lastSeekSeq?: number;
}

export interface StanzaTimeRange {
  index: number;
  start: number;
  end: number;
  midpoint: number;
  weight: number;
}

export function normalizePlaybackPaceOption(
  raw: string | number | null | undefined
): '0.8x' | '1.0x' | '1.2x' {
  if (raw === '0.8x' || raw === 0.8) return '0.8x';
  if (raw === '1.2x' || raw === 1.2) return '1.2x';
  return '1.0x';
}

export function playbackPaceToRate(pace: '0.8x' | '1.0x' | '1.2x' | number): number {
  if (typeof pace === 'number') {
    if (!Number.isFinite(pace) || pace <= 0) return 1.0;
    return Math.min(2.0, Math.max(0.5, Number(pace.toFixed(2))));
  }
  if (pace === '0.8x') return 0.8;
  if (pace === '1.2x') return 1.2;
  return 1.0;
}

export function getEffectiveAudioTime(snap: Pick<AudioTimelineSnapshotLike, 'currentTime' | 'previewTime' | 'duration'>): number {
  const raw = typeof snap.previewTime === 'number' && Number.isFinite(snap.previewTime)
    ? snap.previewTime
    : snap.currentTime;
  if (!Number.isFinite(raw) || raw < 0) return 0;
  if (Number.isFinite(snap.duration) && snap.duration > 0) {
    return Math.min(snap.duration, raw);
  }
  return raw;
}

/**
 * Part A4 Audio-Visual Highlight Sync (<= 100 ms drift budget + Bluetooth calibration):
 * Subtracts Web Audio hardware pipeline latency (`baseLatency + outputLatency`) plus
 * user-calibrated Bluetooth delay (`bluetoothOffsetMs`) scaled by playbackRate so
 * visual highlighting lands synchronously with what the listener actually hears.
 */
export function computeLatencyCompensatedTime(
  audioTimeSec: number,
  hardwareLatencySec = 0,
  bluetoothOffsetMs = 0,
  playbackRate = 1.0,
  durationSec?: number
): number {
  if (!Number.isFinite(audioTimeSec) || audioTimeSec <= 0) return 0;
  const hw = Number.isFinite(hardwareLatencySec) ? Math.max(0, Math.min(0.5, hardwareLatencySec)) : 0;
  const bt = Number.isFinite(bluetoothOffsetMs) ? Math.max(-300, Math.min(400, bluetoothOffsetMs)) / 1000 : 0;
  const rate = Number.isFinite(playbackRate) && playbackRate > 0 ? playbackRate : 1.0;
  const compensated = Math.max(0, audioTimeSec - (hw + bt) * rate);
  if (typeof durationSec === 'number' && Number.isFinite(durationSec) && durationSec > 0) {
    return Math.min(durationSec, compensated);
  }
  return compensated;
}

/**
 * Resolves exact active word index when word-level timestamps exist for a narration file.
 * Returns null gracefully when word timings are unavailable (falling back to stanza highlight).
 */
export function resolveWordIndexFromTimeline(
  effectiveTimeSec: number,
  wordTimings: WordTimingCue[] | undefined | null
): WordTimingCue | null {
  if (!Array.isArray(wordTimings) || wordTimings.length === 0 || !Number.isFinite(effectiveTimeSec)) {
    return null;
  }
  const t = Math.max(0, effectiveTimeSec);
  // Binary search for O(log N) 60fps lookup
  let lo = 0;
  let hi = wordTimings.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const cue = wordTimings[mid];
    if (t < cue.startSec) {
      hi = mid - 1;
    } else if (t >= cue.endSec) {
      lo = mid + 1;
    } else {
      return cue;
    }
  }
  // If between adjacent words within a 120ms micro-pause, hold previous word cleanly
  if (hi >= 0 && t - wordTimings[hi].endSec <= 0.12) {
    return wordTimings[hi];
  }
  return null;
}

/**
 * Measures absolute visual-vs-acoustic highlight drift in milliseconds for CI drift tests.
 */
export function measureHighlightDriftMs(
  visualTimeSec: number,
  acousticHeardTimeSec: number
): number {
  if (!Number.isFinite(visualTimeSec) || !Number.isFinite(acousticHeardTimeSec)) return Infinity;
  return Number((Math.abs(visualTimeSec - acousticHeardTimeSec) * 1000).toFixed(2));
}

/**
 * Computes per-stanza speakable line weights matching gnaniTtsHelper's cleaning rules
 * so Web Speech fallback aligns exactly with multi-line stanzas instead of drifting.
 */
function getStanzaWeights(
  pad: SacredPad | null | undefined,
  totalStanzas: number,
  mode: 'audio' | 'speech' | 'naad'
): number[] {
  if (totalStanzas <= 0) return [];
  const verses = pad?.verses;
  if (!Array.isArray(verses) || verses.length !== totalStanzas) {
    return Array.from({ length: totalStanzas }, () => 1);
  }

  if (mode === 'speech') {
    const lineCounts = verses.map((v) => {
      const cleaned = (v?.linesDevanagari || [])
        .map((l) => String(l || '').trim())
        .filter((l) => l.length > 0 && !/^[-–—•]/.test(l));
      return cleaned.length;
    });
    const sumLines = lineCounts.reduce((acc, n) => acc + n, 0);
    if (sumLines > 0) {
      // Scale slightly if all stanzas had non-zero lines; guard against 0-line trailing attribution cards
      return lineCounts.map((c) => Math.max(0.25, c));
    }
    return Array.from({ length: totalStanzas }, () => 1);
  }

  // In sung Padavali ('audio') and meditation ('naad'), longer stanzas (more syllables/chars)
  // take proportionally longer to recite than brief 1-line refrains.
  const charWeights = verses.map((v) => {
    const joined = (v?.linesDevanagari || [])
      .map((l) =>
        String(l || '')
          .replace(/\|\|\s*[०-९\d]+\s*\|\|/g, '')
          .replace(/॥\s*[०-९\d]+\s*॥/g, '')
          .replace(/\[\s*[०-९\d]+\s*\]/g, '')
          .trim()
      )
      .filter((l) => l.length > 0 && !/^[-–—•]/.test(l))
      .join(' ');
    // Gentle floor keeps very short refrains from shrinking to < 12 chars of weight
    return Math.max(18, joined.length);
  });

  const totalChars = charWeights.reduce((acc, n) => acc + n, 0);
  if (totalChars <= 0) {
    return Array.from({ length: totalStanzas }, () => 1);
  }
  return charWeights;
}

/**
 * Produces contiguous, gap-free [start, end) time intervals covering [0, duration]
 * for each stanza of a pad so timestamp resolution and stanza seeking are exact inverses.
 */
export function computeStanzaRanges(
  pad: SacredPad | null | undefined,
  duration: number,
  mode: 'idle' | 'audio' | 'speech' | 'naad',
  totalStanzasFallback?: number
): StanzaTimeRange[] {
  if (mode === 'idle' || !Number.isFinite(duration) || duration <= 0) {
    return [];
  }

  const totalStanzas = pad?.verses?.length || totalStanzasFallback || 0;
  if (totalStanzas <= 0) return [];

  // Exact integer line mapping in speech mode when extracted line count matches stanza lines
  if (mode === 'speech' && pad) {
    const totalSpeechLines = extractMainSpeakableVerseLines(pad).length;
    if (totalSpeechLines > 0 && Math.abs(duration - totalSpeechLines) < 0.01 && pad.verses?.length === totalStanzas) {
      const perStanzaCounts = pad.verses.map((v) =>
        (v?.linesDevanagari || [])
          .map((l) => String(l || '').trim())
          .filter((l) => {
            if (!l || /^[-–—•]/.test(l)) return false;
            const cleaned = l
              .replace(/\|\|\s*[०-९\d]+\s*\|\|/g, '')
              .replace(/॥\s*[०-९\d]+\s*॥/g, '')
              .replace(/\[\s*[०-९\d]+\s*\]/g, '')
              .replace(/^[•\-–—*]+\s*/g, '')
              .replace(/\s+/g, ' ')
              .trim();
            return (
              cleaned.length > 0 &&
              !/^[\s*•\-–—।॥]*(?:दोहा|चौपाई|सोरठा|छन्द|छंद|श्लोक|सवैया|कवित्त|पद|श्री\s*नित्य\s*निकुञ्ज\s*रस\s*वाणी)[\s।॥:：\-–—]*$/u.test(
                cleaned
              )
            );
          }).length
      );
      const rawSum = perStanzaCounts.reduce((a, b) => a + b, 0);
      if (rawSum >= totalSpeechLines && rawSum > 0) {
        const ranges: StanzaTimeRange[] = [];
        let cursor = 0;
        let remaining = totalSpeechLines;
        for (let i = 0; i < totalStanzas; i += 1) {
          const isLast = i === totalStanzas - 1;
          const span = isLast ? Math.max(0, remaining) : Math.min(remaining, perStanzaCounts[i]);
          const start = cursor;
          const end = isLast ? duration : Math.min(duration, cursor + span);
          ranges.push({
            index: i,
            start,
            end,
            midpoint: (start + end) / 2,
            weight: Math.max(0.25, span),
          });
          cursor = end;
          remaining = Math.max(0, remaining - span);
        }
        return ranges;
      }
    }
  }

  // Gentle opening allowance for sung Padavali instrumental intro (> 30s recordings)
  const intro = mode === 'audio' && duration > 30 ? Math.min(8, duration * 0.04) : 0;
  const effective = Math.max(0.001, duration - intro);
  const weights = getStanzaWeights(pad, totalStanzas, mode);
  const totalWeight = weights.reduce((acc, w) => acc + w, 0) || totalStanzas;

  const ranges: StanzaTimeRange[] = [];
  let cursor = intro;

  for (let i = 0; i < totalStanzas; i += 1) {
    const share = (weights[i] / totalWeight) * effective;
    const rawStart = i === 0 ? 0 : cursor;
    const end = i === totalStanzas - 1 ? duration : Math.min(duration, cursor + share);
    // Keep stanza 0's vocal entry point right after intro so seekPadToStanza(0) skips intro lag if present
    const vocalStart = i === 0 ? intro : rawStart;
    ranges.push({
      index: i,
      start: rawStart,
      end,
      midpoint: (vocalStart + end) / 2,
      weight: weights[i],
    });
    cursor = i === 0 ? intro + share : end;
  }

  return ranges;
}

/**
 * Maps current engine state (including pause, buffering, and scrub preview) to the exact stanza index [0..N-1],
 * or -1 when idle / unrelated pad / reset at 0:00 while stopped.
 */
export function resolveStanzaIndexFromTimeline(params: {
  snap: AudioTimelineSnapshotLike;
  pad?: SacredPad | null;
  padId?: string | null;
  totalStanzas: number;
  includePaused?: boolean;
}): number {
  const { snap, pad, padId, totalStanzas, includePaused = true } = params;
  const targetId = pad?.id || padId;
  if (!targetId || snap.padId !== targetId || snap.mode === 'idle' || totalStanzas <= 0 || snap.duration <= 0) {
    return -1;
  }

  const hasPreview = typeof snap.previewTime === 'number' && Number.isFinite(snap.previewTime);
  const t = getEffectiveAudioTime(snap);

  if (!snap.isPlaying && !snap.isBuffering && !hasPreview) {
    if (!includePaused || t <= 0) {
      return -1;
    }
  }

  const ranges = computeStanzaRanges(pad, snap.duration, snap.mode, totalStanzas);
  if (ranges.length === 0) return -1;

  for (let i = 0; i < ranges.length; i += 1) {
    if (t < ranges[i].end - 1e-4) {
      return ranges[i].index;
    }
  }
  return ranges[ranges.length - 1].index;
}

/**
 * Computes the exact audio target timestamp (seconds) that lands strictly inside `stanzaIdx`'s range.
 */
export function getSeekTargetForStanza(params: {
  pad: SacredPad | null | undefined;
  stanzaIdx: number;
  totalStanzas: number;
  duration: number;
  mode: 'idle' | 'audio' | 'speech' | 'naad';
}): number {
  const { pad, stanzaIdx, totalStanzas, duration, mode } = params;
  const effectiveDuration = Number.isFinite(duration) && duration > 0 ? duration : Math.max(1, totalStanzas * 8);
  const effectiveMode = mode === 'idle' ? 'audio' : mode;
  const safeIdx = Math.max(0, Math.min(Math.max(1, totalStanzas) - 1, stanzaIdx));
  const ranges = computeStanzaRanges(pad, effectiveDuration, effectiveMode, totalStanzas);
  const targetRange = ranges[safeIdx];
  if (!targetRange) return 0;

  if (effectiveMode === 'speech') {
    return Math.floor(targetRange.start);
  }

  const intro = effectiveMode === 'audio' && safeIdx === 0 && effectiveDuration > 30
    ? Math.min(8, effectiveDuration * 0.04)
    : 0;
  const entryStart = safeIdx === 0 ? intro : targetRange.start;
  const span = Math.max(0, targetRange.end - entryStart);
  return Math.min(effectiveDuration, entryStart + Math.min(0.12, span * 0.1));
}

/**
 * Determines whether and where the viewport should gently scroll to keep the active stanza visible
 * without fighting manual scrolling or nudging stanzas that are already comfortably visible.
 */
export function computeComfortableStanzaScrollTop(params: {
  elementTopInDoc: number;
  elementBottomInDoc: number;
  scrollY: number;
  viewportHeight: number;
  safeTopPx: number;
  safeBottomPx: number;
}): number | null {
  const {
    elementTopInDoc,
    elementBottomInDoc,
    scrollY,
    viewportHeight,
    safeTopPx,
    safeBottomPx,
  } = params;

  if (!Number.isFinite(viewportHeight) || viewportHeight <= safeTopPx + safeBottomPx + 40) {
    return null;
  }

  const bandTop = scrollY + safeTopPx;
  const bandBottom = scrollY + viewportHeight - safeBottomPx;
  const bandHeight = bandBottom - bandTop;
  const elHeight = elementBottomInDoc - elementTopInDoc;

  if (elHeight <= bandHeight) {
    // Already comfortably inside the safe reading window -> do nothing (zero jitter!)
    if (elementTopInDoc >= bandTop + 12 && elementBottomInDoc <= bandBottom - 12) {
      return null;
    }
    const comfortOffset = Math.min(44, Math.max(14, (bandHeight - elHeight) * 0.28));
    const targetY = Math.max(0, elementTopInDoc - safeTopPx - comfortOffset);
    return Math.abs(targetY - scrollY) >= 18 ? Math.round(targetY) : null;
  }

  // Tall stanza (> viewport band): only scroll if its head is completely above or below the readable band
  if (elementTopInDoc >= bandTop - 24 && elementTopInDoc <= bandBottom - 64) {
    return null;
  }
  const targetY = Math.max(0, elementTopInDoc - safeTopPx - 16);
  return Math.abs(targetY - scrollY) >= 18 ? Math.round(targetY) : null;
}
