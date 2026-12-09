import { useEffect, useRef } from 'react';
import { computeComfortableStanzaScrollTop } from '../utils/audioSync';

export interface UseAudioStanzaAutoScrollOptions {
  /** Enable syncing viewport to focused stanza while playback advances */
  enabled: boolean;
  /** Currently playing pad ID matching audio engine */
  activePadId: string | null | undefined;
  /** Live resolved stanza index [0..N-1], or -1 when inactive */
  activeStanzaIdx: number;
  /** True only during active playback */
  isPlaying: boolean;
  /** Monotonic counter bumped on explicit user seeks / stanza clicks */
  lastSeekSeq?: number;
  /** Lookup DOM element for a stanza index */
  getStanzaElement: (stanzaIdx: number) => HTMLElement | null;
  /** Invoked immediately before programmatic scroll (lets ScrollSpy pause) */
  onBeforeProgrammaticScroll?: () => void;
  /** Manual user scroll cooldown window in ms (default 5500ms) */
  manualCooldownMs?: number;
}

/**
 * Keeps the currently focused audio stanza smoothly inside the readable viewport band
 * across mobile and desktop while strictly honoring manual user wheel/touch scrolling.
 */
export function useAudioStanzaAutoScroll({
  enabled,
  activePadId,
  activeStanzaIdx,
  isPlaying,
  lastSeekSeq = 0,
  getStanzaElement,
  onBeforeProgrammaticScroll,
  manualCooldownMs = 5500,
}: UseAudioStanzaAutoScrollOptions): void {
  const lastManualScrollAtRef = useRef<number>(0);
  const prevStateRef = useRef<{ padId: string | null; stanzaIdx: number; seekSeq: number }>({
    padId: null,
    stanzaIdx: -1,
    seekSeq: 0,
  });
  const pendingRafRef = useRef<number>(0);

  // Track genuine manual user scroll intent (wheel, touchmove, scroll-keys) without reacting to smooth scrollTo
  useEffect(() => {
    if (typeof window === 'undefined' || !enabled) return;

    const markManualScroll = () => {
      lastManualScrollAtRef.current = Date.now();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key)) {
        markManualScroll();
      }
    };

    window.addEventListener('wheel', markManualScroll, { passive: true });
    window.addEventListener('touchmove', markManualScroll, { passive: true });
    window.addEventListener('keydown', handleKeyDown, { passive: true });

    return () => {
      window.removeEventListener('wheel', markManualScroll);
      window.removeEventListener('touchmove', markManualScroll);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [enabled]);

  useEffect(() => {
    if (pendingRafRef.current) {
      cancelAnimationFrame(pendingRafRef.current);
      pendingRafRef.current = 0;
    }

    if (typeof window === 'undefined' || !enabled || !activePadId || activeStanzaIdx < 0) {
      prevStateRef.current = {
        padId: activePadId || null,
        stanzaIdx: activeStanzaIdx,
        seekSeq: lastSeekSeq,
      };
      return;
    }

    const prev = prevStateRef.current;
    const seekTriggered = lastSeekSeq !== prev.seekSeq;
    const stanzaChanged = prev.padId !== activePadId || prev.stanzaIdx !== activeStanzaIdx;

    prevStateRef.current = {
      padId: activePadId,
      stanzaIdx: activeStanzaIdx,
      seekSeq: lastSeekSeq,
    };

    // Explicit seek clears recent manual scroll cooldown so requested stanza scrolls into view cleanly
    if (seekTriggered) {
      lastManualScrollAtRef.current = 0;
    }

    if (!seekTriggered && (!isPlaying || !stanzaChanged)) {
      return;
    }

    if (!seekTriggered && Date.now() - lastManualScrollAtRef.current < manualCooldownMs) {
      return;
    }

    pendingRafRef.current = window.requestAnimationFrame(() => {
      pendingRafRef.current = 0;
      const el = getStanzaElement(activeStanzaIdx);
      if (!el) return;

      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return;

      const isDesktop = window.innerWidth >= 768;
      const safeTopPx = isDesktop ? 136 : 148;
      const safeBottomPx = isDesktop ? 104 : 136;

      const scrollY = window.scrollY;
      const targetY = computeComfortableStanzaScrollTop({
        elementTopInDoc: rect.top + scrollY,
        elementBottomInDoc: rect.bottom + scrollY,
        scrollY,
        viewportHeight: window.innerHeight,
        safeTopPx,
        safeBottomPx,
      });

      if (targetY === null) return;

      onBeforeProgrammaticScroll?.();
      window.scrollTo({
        top: targetY,
        behavior: 'smooth',
      });
    });

    return () => {
      if (pendingRafRef.current) {
        cancelAnimationFrame(pendingRafRef.current);
        pendingRafRef.current = 0;
      }
    };
  }, [
    enabled,
    activePadId,
    activeStanzaIdx,
    isPlaying,
    lastSeekSeq,
    getStanzaElement,
    onBeforeProgrammaticScroll,
    manualCooldownMs,
  ]);
}
