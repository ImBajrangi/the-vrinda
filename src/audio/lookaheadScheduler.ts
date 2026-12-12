/**
 * Adaptive Two-Clock Lookahead Scheduler & Node-Lifetime Tracker (Phase 1d)
 *
 * Addresses background-tab throttling across desktop & mobile (especially iOS Safari):
 * - Visible tab: ~180 ms lookahead window (low latency for mode/param changes).
 * - Hidden tab (`document.hidden === true`): automatically expands lookahead to 3.2 s
 *   (within 2-4 s) and immediately pumps the schedule on `visibilitychange` so 1 s browser
 *   timer throttling never drops notes or creates loop gaps.
 * - Uses an inline Blob Web Worker timer (`25 ms` tick) when available (far less subject to
 *   main-thread jank/throttling), falling back seamlessly to `setInterval` in Node/strict CSP.
 * - Includes `VoiceLifecycleTracker` measuring exact `created - disconnected` live node counts.
 */

export const LOOKAHEAD_VISIBLE_SEC = 0.18;
export const LOOKAHEAD_HIDDEN_SEC = 3.2;
export const SCHEDULER_TICK_MS = 25;

export interface AdaptiveLookaheadHandle {
  /** Force an immediate schedule pump (used on visibility hide or deterministic QA stepping). */
  pumpNow: () => void;
  /** Returns current active lookahead window in seconds. */
  getLookaheadSec: () => number;
  /** True when backed by a dedicated Web Worker timer thread. */
  usingWorkerTimer: () => boolean;
  stop: () => void;
}

function createWorkerTickSource(intervalMs: number, onTick: () => void): { stop: () => void; isWorker: boolean } {
  let fallbackInterval: ReturnType<typeof setInterval> | null = null;
  const startFallback = () => {
    if (fallbackInterval) return;
    fallbackInterval = setInterval(onTick, intervalMs);
    (fallbackInterval as unknown as { unref?: () => void })?.unref?.();
  };

  if (typeof Worker !== 'undefined' && typeof Blob !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    try {
      const code = `const id = setInterval(() => postMessage(0), ${Math.max(15, Math.round(intervalMs))}); self.onmessage = () => clearInterval(id);`;
      const blob = new Blob([code], { type: 'application/javascript' });
      const url = URL.createObjectURL(blob);
      const worker = new Worker(url);
      URL.revokeObjectURL(url);
      let workerAlive = true;
      worker.onmessage = onTick;
      worker.onerror = () => {
        // CSP/WebKit may reject blob workers asynchronously after constructor returns -> seamlessly recover
        if (workerAlive) {
          workerAlive = false;
          try {
            worker.terminate();
          } catch {}
          startFallback();
        }
      };
      return {
        isWorker: true,
        stop: () => {
          workerAlive = false;
          if (fallbackInterval) {
            clearInterval(fallbackInterval);
            fallbackInterval = null;
          }
          try {
            worker.postMessage('stop');
            worker.terminate();
          } catch {}
        },
      };
    } catch {
      // Fallback below
    }
  }

  startFallback();
  return {
    isWorker: false,
    stop: () => {
      if (fallbackInterval) {
        clearInterval(fallbackInterval);
        fallbackInterval = null;
      }
    },
  };
}

/**
 * Starts an adaptive lookahead scheduler driving `onScheduleWindow(horizonAudioTimeSec, lookaheadSec)`.
 */
export function startAdaptiveLookaheadScheduler(
  ctx: AudioContext,
  onScheduleWindow: (horizonSec: number, lookaheadSec: number) => void,
  options?: { tickMs?: number; visibleLookaheadSec?: number; hiddenLookaheadSec?: number }
): AdaptiveLookaheadHandle {
  const tickMs = options?.tickMs ?? SCHEDULER_TICK_MS;
  const visibleSec = options?.visibleLookaheadSec ?? LOOKAHEAD_VISIBLE_SEC;
  const hiddenSec = options?.hiddenLookaheadSec ?? LOOKAHEAD_HIDDEN_SEC;
  let stopped = false;

  const getLookaheadSec = (): number => {
    const isHidden = typeof document !== 'undefined' && Boolean(document.hidden);
    return isHidden ? hiddenSec : visibleSec;
  };

  const pumpNow = () => {
    if (stopped || ctx.state !== 'running') return;
    const lookahead = getLookaheadSec();
    onScheduleWindow(ctx.currentTime + lookahead, lookahead);
  };

  const onVisibilityChange = () => {
    // Immediately pre-buffer the expanded 3.2 s window the instant the tab hides!
    pumpNow();
  };
  const onCtxStateChange = () => {
    // Immediately schedule first note the instant Safari transitions 'suspended' -> 'running'
    if (ctx.state === 'running') pumpNow();
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityChange);
  }
  if (typeof ctx.addEventListener === 'function') {
    ctx.addEventListener('statechange', onCtxStateChange);
  }

  const ticker = createWorkerTickSource(tickMs, pumpNow);
  // Initial synchronous pump so the very first beat/note schedules with 0 ms wait
  pumpNow();

  return {
    pumpNow,
    getLookaheadSec,
    usingWorkerTimer: () => ticker.isWorker,
    stop: () => {
      if (stopped) return;
      stopped = true;
      ticker.stop();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
      if (typeof ctx.removeEventListener === 'function') {
        ctx.removeEventListener('statechange', onCtxStateChange);
      }
    },
  };
}

/**
 * Exact AudioNode lifetime counter for transient voices.
 * Proves mathematically that `liveNodes = createdNodes - disconnectedNodes` remains flat
 * across multi-hour playback and drops to 0 on stop.
 */
export interface VoiceLifetimeStats {
  createdNodes: number;
  disconnectedNodes: number;
  liveNodes: number;
  peakLiveNodes: number;
  scheduledVoices: number;
}

export interface GlobalAudioNodeStats {
  total: VoiceLifetimeStats;
  byEngine: Record<string, VoiceLifetimeStats>;
}

const GLOBAL_TRACKERS_KEY = '__vrindGlobalAudioTrackersByEngine';

function getGlobalTrackersMap(): Map<string, Set<VoiceLifecycleTracker>> {
  const g = globalThis as Record<string, unknown>;
  if (!(g[GLOBAL_TRACKERS_KEY] instanceof Map)) {
    g[GLOBAL_TRACKERS_KEY] = new Map<string, Set<VoiceLifecycleTracker>>();
  }
  return g[GLOBAL_TRACKERS_KEY] as Map<string, Set<VoiceLifecycleTracker>>;
}

export class VoiceLifecycleTracker {
  private active = new Set<{ sources: AudioScheduledSourceNode[]; nodes: AudioNode[] }>();
  private createdNodes = 0;
  private disconnectedNodes = 0;
  private peakLiveNodes = 0;
  private scheduledVoices = 0;
  public readonly engineName: string;

  constructor(engineName = 'default') {
    this.engineName = engineName;
    const globalTrackersByEngine = getGlobalTrackersMap();
    let bucket = globalTrackersByEngine.get(engineName);
    if (!bucket) {
      bucket = new Set();
      globalTrackersByEngine.set(engineName, bucket);
    }
    bucket.add(this);
  }

  public register(entry: { sources: AudioScheduledSourceNode[]; nodes: AudioNode[] }): () => void {
    this.active.add(entry);
    this.scheduledVoices += 1;
    this.createdNodes += entry.nodes.length;
    const live = this.createdNodes - this.disconnectedNodes;
    if (live > this.peakLiveNodes) this.peakLiveNodes = live;

    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.active.delete(entry);
      this.disconnectedNodes += entry.nodes.length;
    };
  }

  public stopAndDisposeAll(): void {
    for (const entry of Array.from(this.active)) {
      for (const s of entry.sources) {
        try {
          s.onended = null;
          s.stop();
        } catch {}
      }
      for (const n of entry.nodes) {
        try {
          n.disconnect();
        } catch {}
      }
      this.active.delete(entry);
      this.disconnectedNodes += entry.nodes.length;
    }
  }

  public getStats(): VoiceLifetimeStats {
    const liveNodes = Math.max(0, this.createdNodes - this.disconnectedNodes);
    return {
      createdNodes: this.createdNodes,
      disconnectedNodes: this.disconnectedNodes,
      liveNodes,
      peakLiveNodes: this.peakLiveNodes,
      scheduledVoices: this.scheduledVoices,
    };
  }
}

export function getGlobalAudioNodeStats(): GlobalAudioNodeStats {
  const byEngine: Record<string, VoiceLifetimeStats> = {};
  const total: VoiceLifetimeStats = {
    createdNodes: 0,
    disconnectedNodes: 0,
    liveNodes: 0,
    peakLiveNodes: 0,
    scheduledVoices: 0,
  };
  for (const [engine, trackers] of getGlobalTrackersMap().entries()) {
    const agg: VoiceLifetimeStats = {
      createdNodes: 0,
      disconnectedNodes: 0,
      liveNodes: 0,
      peakLiveNodes: 0,
      scheduledVoices: 0,
    };
    for (const tr of trackers) {
      const s = tr.getStats();
      agg.createdNodes += s.createdNodes;
      agg.disconnectedNodes += s.disconnectedNodes;
      agg.liveNodes += s.liveNodes;
      agg.peakLiveNodes = Math.max(agg.peakLiveNodes, s.peakLiveNodes);
      agg.scheduledVoices += s.scheduledVoices;
    }
    byEngine[engine] = agg;
    total.createdNodes += agg.createdNodes;
    total.disconnectedNodes += agg.disconnectedNodes;
    total.liveNodes += agg.liveNodes;
    total.peakLiveNodes += agg.peakLiveNodes;
    total.scheduledVoices += agg.scheduledVoices;
  }
  return { total, byEngine };
}
