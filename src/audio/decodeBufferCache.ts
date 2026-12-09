/**
 * Byte-Budgeted AudioBuffer Decode Cache & Seamless Ping-Pong Loop/Seek Player (Phase 1e)
 *
 * Strictly enforces Amendment 3 memory & seam-free audio invariants:
 * - BYTE budget (NOT count!) so iOS Safari / low-RAM Android tabs never get OOM-killed:
 *     * deviceMemory >= 8 GB -> 40 MB budget (default ceiling)
 *     * deviceMemory <= 4 GB or unknown -> 24 MB budget
 *     * deviceMemory <= 2 GB -> 16 MB budget
 * - Pre-decodes ONLY the single most likely next track and evicts oldest LRU entries first.
 * - Because `AudioBufferSourceNode` cannot restart:
 *     * Loops use ping-pong overlapped equal-power crossfade slices (35 ms overlap) driven by
 *       `startAdaptiveLookaheadScheduler` (180 ms visible / 3.2 s hidden) -> click-free even
 *       on non-zero-crossing audio files!
 *     * `seek(offsetSec)` fades out the sounding slice over 30 ms to exact `0` (`onended` cleanup)
 *       and starts a fresh source at `start(now + 0.002, offsetSec)` with a 30 ms equal-power fade-in.
 */

import { buildEqualPowerFadeInCurve, buildEqualPowerFadeOutCurve, scheduleAudioClockCompletion } from './crossfadeScheduler';
import { startAdaptiveLookaheadScheduler, type AdaptiveLookaheadHandle } from './lookaheadScheduler';

export const DEFAULT_CACHE_BYTE_BUDGET = 40 * 1024 * 1024; // 40 MB ceiling on 8+ GB devices
export const MEDIUM_CACHE_BYTE_BUDGET = 24 * 1024 * 1024; // 24 MB on 4 GB or unknown RAM (iOS Safari)
export const LOW_CACHE_BYTE_BUDGET = 16 * 1024 * 1024; // 16 MB on <= 2 GB phones

export function estimateAudioBufferBytes(buf: Pick<AudioBuffer, 'length' | 'numberOfChannels'>): number {
  return Math.max(0, buf.length * Math.max(1, buf.numberOfChannels) * 4);
}

export function resolveDecodeCacheByteBudget(overrideBytes?: number): number {
  if (typeof overrideBytes === 'number' && Number.isFinite(overrideBytes) && overrideBytes > 0) {
    return Math.min(DEFAULT_CACHE_BYTE_BUDGET, Math.round(overrideBytes));
  }
  if (typeof navigator === 'undefined') return MEDIUM_CACHE_BYTE_BUDGET;
  const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory;
  if (typeof mem !== 'number' || !Number.isFinite(mem)) return MEDIUM_CACHE_BYTE_BUDGET;
  if (mem <= 2) return LOW_CACHE_BYTE_BUDGET;
  if (mem <= 4) return MEDIUM_CACHE_BYTE_BUDGET;
  return DEFAULT_CACHE_BYTE_BUDGET;
}

interface CacheEntry {
  url: string;
  buffer: AudioBuffer;
  bytes: number;
}

class ByteBudgetedDecodeCache {
  private entries = new Map<string, CacheEntry>();
  private inflight = new Map<string, Promise<AudioBuffer | null>>();
  private totalBytes = 0;
  private customBudgetBytes: number | undefined;
  private lastPrefetchUrl: string | null = null;

  public setBudgetForTesting(bytes?: number): void {
    this.customBudgetBytes = bytes;
    this.evictToFit(0);
  }

  public getByteBudget(): number {
    return resolveDecodeCacheByteBudget(this.customBudgetBytes);
  }

  public getStats(): { count: number; totalBytes: number; budgetBytes: number } {
    return {
      count: this.entries.size,
      totalBytes: this.totalBytes,
      budgetBytes: this.getByteBudget(),
    };
  }

  public getCached(url: string): AudioBuffer | null {
    const existing = this.entries.get(url);
    if (!existing) return null;
    // Touch LRU order (most recently used moves to tail)
    this.entries.delete(url);
    this.entries.set(url, existing);
    return existing.buffer;
  }

  public put(url: string, buffer: AudioBuffer): boolean {
    const bytes = estimateAudioBufferBytes(buffer);
    const budget = this.getByteBudget();
    if (bytes > budget) {
      // Single buffer exceeds entire device RAM budget -> do not cache (avoid OOM)
      return false;
    }
    const prev = this.entries.get(url);
    if (prev) {
      this.totalBytes = Math.max(0, this.totalBytes - prev.bytes);
      this.entries.delete(url);
    }
    this.evictToFit(bytes);
    this.entries.set(url, { url, buffer, bytes });
    this.totalBytes += bytes;
    return true;
  }

  private evictToFit(incomingBytes: number): void {
    const budget = this.getByteBudget();
    while (this.entries.size > 0 && this.totalBytes + incomingBytes > budget) {
      const oldestKey = this.entries.keys().next().value;
      if (!oldestKey) break;
      const entry = this.entries.get(oldestKey);
      this.entries.delete(oldestKey);
      if (entry) {
        this.totalBytes = Math.max(0, this.totalBytes - entry.bytes);
      }
    }
  }

  public clear(): void {
    this.entries.clear();
    this.totalBytes = 0;
    this.lastPrefetchUrl = null;
  }

  public async getOrDecode(ctx: AudioContext, url: string): Promise<AudioBuffer | null> {
    const cached = this.getCached(url);
    if (cached) return cached;

    const existingJob = this.inflight.get(url);
    if (existingJob) return existingJob;

    const job = (async (): Promise<AudioBuffer | null> => {
      try {
        const resp = await fetch(url);
        if (!resp.ok) return null;
        const arrayBuf = await resp.arrayBuffer();
        const audioBuf = await ctx.decodeAudioData(arrayBuf);
        this.put(url, audioBuf);
        return audioBuf;
      } catch {
        return null;
      } finally {
        this.inflight.delete(url);
      }
    })();

    this.inflight.set(url, job);
    return job;
  }

  /**
   * Pre-decodes ONLY the single most likely next track (never fans out multiple decodes).
   */
  public prefetchNextOnly(ctx: AudioContext | null, url: string | null): void {
    if (!ctx || !url || url === this.lastPrefetchUrl) return;
    if (this.entries.has(url) || this.inflight.has(url)) {
      this.lastPrefetchUrl = url;
      return;
    }
    this.lastPrefetchUrl = url;
    void this.getOrDecode(ctx, url);
  }
}

export const decodeBufferCache = new ByteBudgetedDecodeCache();

/**
 * Finds the nearest sample zero-crossing within +-15 ms of `targetSec` to minimize loop phase jump.
 */
export function findNearestZeroCrossingSec(buffer: AudioBuffer, targetSec: number, windowSec = 0.015): number {
  const sr = buffer.sampleRate || 44100;
  const center = Math.max(1, Math.min(buffer.length - 2, Math.round(targetSec * sr)));
  const radius = Math.min(Math.floor(sr * windowSec), Math.floor(buffer.length / 4));
  const data = buffer.getChannelData(0);

  let bestIdx = center;
  let bestDist = Infinity;
  const lo = Math.max(1, center - radius);
  const hi = Math.min(buffer.length - 2, center + radius);
  for (let i = lo; i <= hi; i++) {
    if ((data[i - 1] <= 0 && data[i] >= 0) || (data[i - 1] >= 0 && data[i] <= 0)) {
      const dist = Math.abs(i - center);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
  }
  return bestIdx / sr;
}

/**
 * Ping-Pong Overlapped Equal-Power Loop & Click-Free Seek Player for `AudioBuffer`.
 * Schedules overlapping slices (`35 ms` equal-power fade) via `startAdaptiveLookaheadScheduler`
 * so even non-zero-crossing loops and live `seek()` operations stay click-free across
 * foreground AND backgrounded tabs.
 */
export interface GaplessBufferDeckHandle {
  seek: (offsetSec: number) => void;
  stopImmediate: () => void;
  getActiveSliceCount: () => number;
}

export function startPingPongGaplessBufferDeck(
  ctx: AudioContext,
  buffer: AudioBuffer,
  outputNode: AudioNode,
  options?: {
    startOffsetSec?: number;
    loopStartSec?: number;
    loopEndSec?: number;
    overlapSec?: number;
  }
): GaplessBufferDeckHandle {
  const rawStart = Math.max(0, options?.loopStartSec ?? 0);
  const rawEnd =
    typeof options?.loopEndSec === 'number' && options.loopEndSec > rawStart + 0.1
      ? Math.min(buffer.duration, options.loopEndSec)
      : buffer.duration;

  const loopStart = rawStart > 0 ? findNearestZeroCrossingSec(buffer, rawStart) : 0;
  const loopEnd = rawEnd < buffer.duration ? findNearestZeroCrossingSec(buffer, rawEnd) : buffer.duration;
  const loopDuration = Math.max(0.15, loopEnd - loopStart);
  const overlapSec = Math.min(options?.overlapSec ?? 0.035, loopDuration * 0.25);

  const activeSlices = new Set<{ src: AudioBufferSourceNode; gain: GainNode; retireGain: GainNode }>();
  let disposed = false;
  let nextSliceAudioTime = ctx.currentTime + 0.002;
  let nextOffsetSec =
    loopStart + (Math.max(0, options?.startOffsetSec ?? 0) % loopDuration);

  const inCurve = buildEqualPowerFadeInCurve(32);
  const outCurve = buildEqualPowerFadeOutCurve(32);

  const scheduleSlice = (startAt: number, offsetSec: number, fadeIn: boolean) => {
    if (disposed) return;
    const playLen = Math.max(0.06, loopEnd - offsetSec);
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const gain = ctx.createGain();
    const retireGain = ctx.createGain();
    retireGain.gain.setValueAtTime(1, ctx.currentTime);

    if (fadeIn) {
      gain.gain.setValueAtTime(0, Math.max(ctx.currentTime, startAt - 0.002));
      if (typeof gain.gain.setValueCurveAtTime === 'function') {
        gain.gain.setValueCurveAtTime(inCurve, startAt, overlapSec);
      } else {
        gain.gain.linearRampToValueAtTime(1, startAt + overlapSec);
      }
    } else {
      gain.gain.setValueAtTime(1, Math.max(ctx.currentTime, startAt - 0.002));
    }

    const fadeOutStart = Math.max(startAt + overlapSec + 0.002, startAt + playLen - overlapSec);
    const fadeOutDur = Math.max(0.008, startAt + playLen - fadeOutStart);
    if (typeof gain.gain.setValueCurveAtTime === 'function') {
      gain.gain.setValueCurveAtTime(outCurve, fadeOutStart, fadeOutDur);
    } else {
      gain.gain.linearRampToValueAtTime(0, fadeOutStart + fadeOutDur);
    }

    src.connect(gain);
    gain.connect(retireGain);
    retireGain.connect(outputNode);

    const entry = { src, gain, retireGain };
    activeSlices.add(entry);

    const cleanup = () => {
      if (!activeSlices.has(entry)) return;
      activeSlices.delete(entry);
      try { src.onended = null; src.disconnect(); } catch {}
      try { gain.disconnect(); } catch {}
      try { retireGain.disconnect(); } catch {}
    };

    src.onended = cleanup;
    src.start(startAt, offsetSec, playLen + 0.01);
    src.stop(startAt + playLen + 0.01);

    // Advance next slice seamlessly to overlap by `overlapSec`
    nextSliceAudioTime = startAt + playLen - overlapSec;
    nextOffsetSec = loopStart;
  };

  let isFirstSlice = true;
  const scheduler: AdaptiveLookaheadHandle = startAdaptiveLookaheadScheduler(ctx, (horizonSec) => {
    if (disposed) return;
    if (nextSliceAudioTime < ctx.currentTime - 0.5) {
      nextSliceAudioTime = ctx.currentTime + 0.004;
    }
    while (nextSliceAudioTime < horizonSec) {
      scheduleSlice(nextSliceAudioTime, nextOffsetSec, !isFirstSlice);
      isFirstSlice = false;
    }
  });

  const seek = (targetOffsetSec: number) => {
    if (disposed) return;
    const now = ctx.currentTime;
    const seekFadeSec = 0.03;
    // Fade out every existing sounding/scheduled slice smoothly via its separate `retireGain` -> exact 0
    const retiring = Array.from(activeSlices);
    activeSlices.clear();
    for (const s of retiring) {
      try {
        s.retireGain.gain.cancelScheduledValues(now);
        s.retireGain.gain.setValueAtTime(1, now);
        s.retireGain.gain.linearRampToValueAtTime(0, now + seekFadeSec);
      } catch {
        s.retireGain.gain.value = 0;
      }
      scheduleAudioClockCompletion(ctx, seekFadeSec + 0.015, () => {
        try { s.src.onended = null; s.src.stop(); s.src.disconnect(); } catch {}
        try { s.gain.disconnect(); } catch {}
        try { s.retireGain.disconnect(); } catch {}
      });
    }

    // Start a fresh AudioBufferSourceNode at the seeked offset with a 30 ms equal-power fade-in
    const wrapped = loopStart + (((targetOffsetSec - loopStart) % loopDuration) + loopDuration) % loopDuration;
    nextOffsetSec = wrapped;
    nextSliceAudioTime = now + 0.004;
    isFirstSlice = false; // Fade in cleanly!
    scheduler.pumpNow();
  };

  return {
    seek,
    getActiveSliceCount: () => activeSlices.size,
    stopImmediate: () => {
      disposed = true;
      scheduler.stop();
      for (const s of Array.from(activeSlices)) {
        try { s.src.onended = null; s.src.stop(); s.src.disconnect(); } catch {}
        try { s.gain.disconnect(); } catch {}
        try { s.retireGain.disconnect(); } catch {}
      }
      activeSlices.clear();
    },
  };
}
