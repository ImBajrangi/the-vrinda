import React, { useEffect, useRef } from 'react';
import { COLLECTION_TRAIN_ITEMS, type CanonicalTrainItem } from '../../data/museumCredits';
import { getSmoothScrollVelocity } from '../../lib/smoothScroll';

interface VelocityCollectionTrainProps {
  onSelectItem: (item: CanonicalTrainItem) => void;
}

/**
 * Velocity-coupled infinite horizontal marquee ported directly from
 * adamperlis.com/LogoTrain.js:
 * - Base drift: 36 px/s
 * - Scroll velocity (from smoothScroll or native delta) clamped to [-40, 40] * 6,
 *   smoothed with 0.06 lerp
 * - Doubled seamless modulo loop with ResizeObserver
 */
export const VelocityCollectionTrain: React.FC<VelocityCollectionTrainProps> = ({
  onSelectItem,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const track = trackRef.current;
    const container = containerRef.current;
    if (!track || !container) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    let halfWidth = track.scrollWidth / 2;
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            halfWidth = track.scrollWidth / 2;
          })
        : null;
    ro?.observe(track);

    let x = 0;
    let smoothVel = 0;
    let prevScrollY = window.scrollY;
    let prevTs = performance.now();
    let inView = false;
    let rafId = 0;

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      if (!inView || !halfWidth || document.hidden) return;
      const dtMs = Math.min(50, Math.max(1, now - prevTs));
      prevTs = now;
      const sy = window.scrollY;
      const smoothV = getSmoothScrollVelocity();
      const rawVel =
        Math.abs(smoothV) > 0.02 ? smoothV : (sy - prevScrollY) / (dtMs / 16.67);
      prevScrollY = sy;
      const clamped = Math.max(-40, Math.min(40, rawVel));
      smoothVel += (clamped * 6 - smoothVel) * 0.06;
      x -= (36 + smoothVel) * (dtMs / 1000);
      x = ((x % halfWidth) - halfWidth) % halfWidth;
      track.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0)`;
    };

    const io = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      prevTs = performance.now();
      prevScrollY = window.scrollY;
    });
    io.observe(container);
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      io.disconnect();
      ro?.disconnect();
    };
  }, []);

  const doubled = [...COLLECTION_TRAIN_ITEMS, ...COLLECTION_TRAIN_ITEMS];

  return (
    <section
      ref={containerRef}
      id="vk-collections"
      data-vk-waypoint="Collections"
      className="py-12 sm:py-16 overflow-hidden"
      aria-label="Canonical Granthas and Sampradayas"
    >
      <div className="w-full overflow-hidden vk-train-mask">
        <div ref={trackRef} className="flex items-center w-max will-change-transform">
          {doubled.map((item, idx) => (
            <button
              key={`${item.label}-${idx}`}
              type="button"
              onClick={() => onSelectItem(item)}
              className="shrink-0 pr-12 sm:pr-16 inline-flex items-center gap-2.5 text-base sm:text-lg font-semibold tracking-[-0.02em] text-[var(--vk-ink)] opacity-75 hover:opacity-100 transition-opacity whitespace-nowrap cursor-pointer"
            >
              <span>{item.label}</span>
              <span className="font-laila font-medium text-[var(--vk-muted)] text-sm sm:text-base">
                {item.devanagari}
              </span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};
