import { useState, useEffect, useRef, useCallback } from 'react';

export type ScrollDirection = 'up' | 'down' | 'idle';

interface UseScrollDirectionOptions {
  /** Minimum scroll distance (px) before direction flips. Prevents jitter on slow scrolls. Default: 8 */
  threshold?: number;
  /** If true, auto-hide returns 'down' when scrolling down (chrome should hide). Default: true */
  enabled?: boolean;
  /** Whether pausing scroll for 1.5s automatically reveals hidden chrome (false keeps reading calm until user scrolls back up). Default: true */
  autoRevealOnIdle?: boolean;
}

interface ScrollDirectionState {
  direction: ScrollDirection;
  /** true when chrome should be visible (idle, scrolling up, or near top) */
  showChrome: boolean;
  /** Current scroll Y position */
  scrollY: number;
  /** true if user is within the top 80px of the page */
  isNearTop: boolean;
}

/**
 * Lightweight scroll direction hook for auto-hiding mobile chrome.
 * Uses passive event listeners and requestAnimationFrame for 60fps perf.
 * Avoids layout thrashing — reads scrollY only, never triggers reflows.
 */
export function useScrollDirection(options: UseScrollDirectionOptions = {}): ScrollDirectionState {
  const { threshold = 28, enabled = true, autoRevealOnIdle = true } = options;

  const [state, setState] = useState<ScrollDirectionState>({
    direction: 'idle',
    showChrome: true,
    scrollY: 0,
    isNearTop: true,
  });

  const lastScrollY = useRef(0);
  const ticking = useRef(false);
  const lastDirection = useRef<ScrollDirection>('idle');
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const update = useCallback(() => {
    const rawY = window.scrollY;
    // Ignore iOS Safari negative rubber-band overscroll so bounce never flips chrome state
    const currentY = rawY < 0 ? 0 : rawY;
    const delta = currentY - lastScrollY.current;
    const isNearTop = currentY < 110;

    const windowHeight = window.innerHeight;
    const documentHeight = typeof document !== 'undefined' ? document.documentElement.scrollHeight : 0;
    const isScrollableLong = documentHeight > windowHeight + 240;
    const isNearBottom = isScrollableLong && windowHeight + currentY >= documentHeight - 120;

    let direction: ScrollDirection = lastDirection.current;
    // Decisive downward threshold prevents micro-jitter hiding; responsive upward threshold feels natural
    const hideThreshold = Math.max(threshold, 30);
    const revealThreshold = Math.max(Math.round(threshold * 0.78), 20);
    const effectiveThreshold = delta > 0 ? hideThreshold : revealThreshold;

    if (Math.abs(delta) >= effectiveThreshold) {
      direction = delta > 0 ? 'down' : 'up';
      lastScrollY.current = currentY;
      lastDirection.current = direction;
    } else if (
      (direction === 'down' && delta > 0) ||
      (direction === 'up' && delta < 0)
    ) {
      // Advance anchor in active scroll direction so reverse jitter stays damped
      lastScrollY.current = currentY;
    }

    // Always show chrome near top of page, near bottom of page, or when scrolling up
    const showChrome = !enabled || isNearTop || isNearBottom || direction === 'up' || direction === 'idle';

    setState((prev) => {
      if (
        prev.showChrome === showChrome &&
        prev.direction === direction &&
        prev.isNearTop === isNearTop
      ) {
        return prev;
      }
      return { direction, showChrome, scrollY: currentY, isNearTop };
    });
    ticking.current = false;

    // Reset to idle / visible chrome after 1.5s only when autoRevealOnIdle is enabled
    if (idleTimer.current) clearTimeout(idleTimer.current);
    if (!showChrome && autoRevealOnIdle) {
      idleTimer.current = setTimeout(() => {
        lastDirection.current = 'idle';
        setState((prev) => {
          if (prev.direction === 'idle' && prev.showChrome) return prev;
          return { ...prev, direction: 'idle', showChrome: true };
        });
      }, 1500);
    }
  }, [threshold, enabled, autoRevealOnIdle]);

  useEffect(() => {
    if (!enabled) {
      setState({ direction: 'idle', showChrome: true, scrollY: 0, isNearTop: true });
      return;
    }

    const onScroll = () => {
      if (!ticking.current) {
        ticking.current = true;
        requestAnimationFrame(update);
      }
    };

    // Passive listener: zero performance overhead on scroll
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (idleTimer.current) clearTimeout(idleTimer.current);
    };
  }, [update, enabled]);

  return state;
}

/**
 * Hook to detect single tap on the reading canvas to toggle chrome visibility.
 * Distinguishes taps from scroll gestures.
 */
export function useTapToToggle(onToggle: () => void) {
  const startY = useRef(0);
  const startTime = useRef(0);

  const onTouchStart = useCallback((e: React.TouchEvent) => {
    startY.current = e.touches[0].clientY;
    startTime.current = Date.now();
  }, []);

  const onTouchEnd = useCallback((e: React.TouchEvent) => {
    const endY = e.changedTouches[0].clientY;
    const elapsed = Date.now() - startTime.current;
    const distance = Math.abs(endY - startY.current);

    // Only trigger if it was a tap (< 200ms, < 10px movement)
    if (elapsed < 200 && distance < 10) {
      onToggle();
    }
  }, [onToggle]);

  return { onTouchStart, onTouchEnd };
}

