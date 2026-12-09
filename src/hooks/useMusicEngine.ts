/**
 * React 19 `useSyncExternalStore` Selector Hook for Vrindopnishad Music Engine (Phase 1g)
 *
 * Prevents full-component React re-render storms on playback clock ticks:
 * components select ONLY the exact slice of `MusicEngineSnapshot` they render,
 * compared via shallow equality so unrelated updates (like `currentTime` ticks)
 * trigger 0 React reconciliations.
 */

import { useRef, useSyncExternalStore } from 'react';
import { musicEngine } from '../audio/musicEngine';
import type { MusicEngineSnapshot } from '../types/music';

function subscribeMusic(onStoreChange: () => void): () => void {
  return musicEngine.subscribe(onStoreChange);
}

function getFullSnapshot(): MusicEngineSnapshot {
  return musicEngine.getSnapshot();
}

export function shallowEqual<T>(a: T, b: T): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || a === null || typeof b !== 'object' || b === null) {
    return false;
  }
  const keysA = Object.keys(a as Record<string, unknown>);
  const keysB = Object.keys(b as Record<string, unknown>);
  if (keysA.length !== keysB.length) return false;
  for (const k of keysA) {
    if (!Object.prototype.hasOwnProperty.call(b, k)) return false;
    if (!Object.is((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k])) {
      return false;
    }
  }
  return true;
}

/**
 * Subscribes to the full cached `MusicEngineSnapshot` via `useSyncExternalStore`.
 * Prefer `useMusicSelector` whenever a component only needs specific fields.
 */
export function useMusicEngineSnapshot(): MusicEngineSnapshot {
  return useSyncExternalStore(subscribeMusic, getFullSnapshot, getFullSnapshot);
}

/**
 * Tear-free `useSyncExternalStore` selector with shallow-equality caching.
 * Returns the previous memoized slice reference when selected fields have not changed,
 * guaranteeing 0 unnecessary React renders during continuous audio playback.
 */
export function useMusicSelector<T>(
  selector: (snapshot: MusicEngineSnapshot) => T,
  isEqual: (a: T, b: T) => boolean = shallowEqual
): T {
  const cachedRef = useRef<{ hasValue: boolean; value: T }>({
    hasValue: false,
    value: undefined as unknown as T,
  });

  const getSelectedSnapshot = (): T => {
    const next = selector(musicEngine.getSnapshot());
    if (cachedRef.current.hasValue && isEqual(cachedRef.current.value, next)) {
      return cachedRef.current.value;
    }
    cachedRef.current = { hasValue: true, value: next };
    return next;
  };

  return useSyncExternalStore(subscribeMusic, getSelectedSnapshot, getSelectedSnapshot);
}
