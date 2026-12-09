/**
 * Dynamic Lazy-Loader & Preloader for `naadAcoustics` (Phase 2.0)
 *
 * Keeps `src/utils/naadAcoustics.ts` (896 lines) cleanly OUT of the main entry bundle
 * while guaranteeing zero added delay on first Tanpura or narration start by:
 * 1. Preloading on idle (`requestIdleCallback` / `setTimeout`) after reader mounts.
 * 2. Preloading immediately on play-intent (pointer/focus on audio controls or `playPadNow`).
 * 3. Running callbacks synchronously once cached so iOS Safari user-gesture audio unlock is preserved.
 */

import type { NaadAcousticsSnapshot } from './naadAcoustics';

type NaadModule = typeof import('./naadAcoustics');
type NaadInstance = NaadModule['naadAcoustics'];

export const DEFAULT_NAAD_SNAPSHOT: NaadAcousticsSnapshot = {
  tanpuraActive: false,
  ttsBedActive: false,
  duckingActive: false,
  pitchKey: 'D',
  tuningHz: 440,
  saFrequencyHz: 146.83,
  ragaRaw: 'राग कल्याण',
  ragaDisplay: 'राग कल्याण',
  volume: 0.28,
  voiceStyle: 'mandir',
  speechSpeed: 0.9,
};

let cachedNaad: NaadInstance | null = null;
let inflightPromise: Promise<NaadInstance> | null = null;
let idlePreloadScheduled = false;
const pendingSubscribers = new Set<(snap: NaadAcousticsSnapshot) => void>();
const promotedUnsubs = new Map<(snap: NaadAcousticsSnapshot) => void, () => void>();

export function getLoadedNaadAcoustics(): NaadInstance | null {
  return cachedNaad;
}

export function loadNaadAcoustics(): Promise<NaadInstance> {
  if (cachedNaad) return Promise.resolve(cachedNaad);
  if (!inflightPromise) {
    inflightPromise = import('./naadAcoustics')
      .then((mod) => {
        cachedNaad = mod.naadAcoustics;
        const snap = cachedNaad.getSnapshot();
        for (const fn of Array.from(pendingSubscribers)) {
          try {
            fn(snap);
            const unsub = cachedNaad.subscribe(fn);
            promotedUnsubs.set(fn, unsub);
          } catch {}
        }
        pendingSubscribers.clear();
        return cachedNaad;
      })
      .catch((err) => {
        inflightPromise = null;
        throw err;
      });
  }
  return inflightPromise;
}

/** Immediate warm-up on play-intent (hover/focus/tap on audio controls). */
export function preloadNaadAcousticsNow(): void {
  if (typeof window === 'undefined' || cachedNaad) return;
  loadNaadAcoustics().catch(() => {});
}

/** Idle warm-up after reader mounts so first Tanpura / narration start has 0 ms extra delay. */
export function preloadNaadAcousticsOnIdle(): void {
  if (typeof window === 'undefined' || cachedNaad || idlePreloadScheduled) return;
  idlePreloadScheduled = true;
  const trigger = () => {
    loadNaadAcoustics().catch(() => {
      idlePreloadScheduled = false;
    });
  };
  const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number })
    .requestIdleCallback;
  if (typeof ric === 'function') {
    ric(trigger, { timeout: 1500 });
  } else {
    window.setTimeout(trigger, 800);
  }
}

/**
 * Executes `fn` synchronously when `naadAcoustics` is already warm (preserving iOS gesture stack),
 * or loads dynamically and executes immediately when cold.
 */
export function withNaadAcoustics(fn: (naad: NaadInstance) => void): void {
  if (cachedNaad) {
    fn(cachedNaad);
    return;
  }
  loadNaadAcoustics()
    .then((inst) => fn(inst))
    .catch(() => {});
}

/**
 * Lazily subscribes to `naadAcoustics` snapshot updates without pulling `naadAcoustics.ts`
 * into the main entry chunk. Safe to unsubscribe before the dynamic module resolves.
 */
export function subscribeNaadAcousticsLazy(listener: (snap: NaadAcousticsSnapshot) => void): () => void {
  if (cachedNaad) {
    listener(cachedNaad.getSnapshot());
    return cachedNaad.subscribe(listener);
  }
  pendingSubscribers.add(listener);
  return () => {
    pendingSubscribers.delete(listener);
    const unsub = promotedUnsubs.get(listener);
    if (unsub) {
      unsub();
      promotedUnsubs.delete(listener);
    }
  };
}
