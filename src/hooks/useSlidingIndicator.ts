import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

interface IndicatorGeometry {
  left: number;
  width: number;
  ready: boolean;
}

/**
 * Shared measurement hook for sliding active background pills across segmented bars,
 * filter strips, and scrollable pill tabs. Zero layout thrash via ResizeObserver.
 */
export function useSlidingIndicator<K extends string | number>(
  activeKey: K | null | undefined,
  deps: unknown[] = []
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Map<K, HTMLElement | null>>(new Map());
  const [pillStyle, setPillStyle] = useState<IndicatorGeometry>({
    left: 0,
    width: 0,
    ready: false,
  });

  const setItemRef = useCallback(
    (key: K) => (el: HTMLElement | null) => {
      itemRefs.current.set(key, el);
    },
    []
  );

  const measure = useCallback(() => {
    if (activeKey === null || activeKey === undefined) {
      setPillStyle((prev) => (prev.ready ? { ...prev, ready: false } : prev));
      return;
    }
    const target = itemRefs.current.get(activeKey);
    if (!target) {
      setPillStyle((prev) => (prev.ready ? { ...prev, ready: false } : prev));
      return;
    }
    const left = target.offsetLeft;
    const width = target.offsetWidth;
    if (width <= 0) return;
    setPillStyle((prev) =>
      prev.ready && prev.left === left && prev.width === width ? prev : { left, width, ready: true }
    );
  }, [activeKey]);

  useLayoutEffect(() => {
    measure();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [measure, ...deps]);

  useEffect(() => {
    const container = containerRef.current;
    const target = activeKey !== null && activeKey !== undefined ? itemRefs.current.get(activeKey) : null;
    if ((!container && !target) || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measure());
    if (container) ro.observe(container);
    if (target) ro.observe(target);
    return () => ro.disconnect();
  }, [measure, activeKey]);

  return { containerRef, setItemRef, pillStyle, remeasure: measure };
}
