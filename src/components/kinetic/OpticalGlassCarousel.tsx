import React, { useEffect, useRef, useState, useCallback } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { MuseumPlate } from '../../data/museumCredits';
import { sfxTick } from '../../lib/kineticSfx';
import {
  createWebGLOpticalCarousel,
  type OpticalCarouselHandle,
} from './webglOpticalEngine';

interface OpticalGlassCarouselProps {
  items: MuseumPlate[];
  onSelectPlate: (plate: MuseumPlate) => void;
  onActivePlateChange?: (plate: MuseumPlate, index: number) => void;
  autoAdvanceMs?: number;
}

function parsePageBgRgb(): [number, number, number] {
  const m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(
    window.getComputedStyle(document.body).backgroundColor || ''
  );
  if (m) return [Number(m[1]) / 255, Number(m[2]) / 255, Number(m[3]) / 255];
  const isDark = document.documentElement.classList.contains('dark');
  return isDark ? [0.078, 0.071, 0.063] : [0.992, 0.984, 0.969];
}

/**
 * Full-Viewport 2-Pass WebGL1 Curved-Ribbon & Luminous Side-Edge Glass Carousel.
 * Exact physics & GLSL discLens refraction ported from adamperlis.com/engine.B48XLon6.js:
 * - Airy gallery proportions (aspect 1.05, radius 0.21, gap 0.56, maxPanelW 0.25)
 * - Outer side panels curve in 3D perspective and ignite shimmering cyan-blue (#009dff)
 *   content-masked glass refraction + 8-tap RGB chromatic dispersion along both sides
 * - Staggered caption text transitions (280ms + 45ms delay) + plate change callback.
 */
export const OpticalGlassCarousel: React.FC<OpticalGlassCarouselProps> = ({
  items,
  onSelectPlate,
  onActivePlateChange,
  autoAdvanceMs = 3500,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const handleRef = useRef<OpticalCarouselHandle | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [fallbackMode, setFallbackMode] = useState(false);

  const count = items.length;
  const activePlate = items[activeIdx] || items[0];

  const onActiveSwap = useCallback(
    (idx: number) => {
      setActiveIdx(idx);
      if (items[idx]) onActivePlateChange?.(items[idx], idx);
    },
    [items, onActivePlateChange]
  );

  useEffect(() => {
    const el = mountRef.current;
    if (!el || count === 0) return;

    const handle = createWebGLOpticalCarousel(
      el,
      items.map((it) => ({ src: it.src, objectPos: it.objectPos })),
      {
        aspect: 1.0,
        radius: 0.225,
        panelH: 0.6,
        maxPanelW: 0.22,
        gap: 0.6,
        centerBoost: 0.3,
        boostFalloff: 0.6,
        turn: 64,
        turnFalloff: 1.0,
        focal: 2.6,
        dispersion: 16,
        glow: 4.2,
        blueRing: 5.0,
        ringOnContent: true,
        ringRadius: 0.49,
        ringWidth: 0.016,
        shimmer: true,
        shimmerFreq: 12,
        shimmerSpeed: 3.5,
        shimmerDepth: 0.12,
        blueColor: [0.0, 0.616, 1.0], // exact #009dff delicate luminous glass
        rimStart: 0.62,
        rimTangential: 0.18,
        rimInward: 0.12,
        fitScale: 1.02,
        driftMs: autoAdvanceMs,
        autoEntry: true,
        clearColor: parsePageBgRgb(),
        getBackdropRgb: parsePageBgRgb,
        onActiveChange: (i) => {
          sfxTick();
          onActiveSwap(i);
        },
        onSelect: (i) => {
          if (items[i]) onSelectPlate(items[i]);
        },
      }
    );

    if (!handle) {
      setFallbackMode(true);
      return;
    }
    handleRef.current = handle;

    const mo = new MutationObserver(() => {
      handle.setClearColor(parsePageBgRgb());
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

    return () => {
      mo.disconnect();
      handle.destroy();
      handleRef.current = null;
    };
  }, [items, count, autoAdvanceMs, onActiveSwap, onSelectPlate]);

  const step = (dir: number) => {
    sfxTick();
    if (handleRef.current) {
      handleRef.current.step(dir);
    } else {
      const next = (activeIdx + dir + count) % count;
      onActiveSwap(next);
    }
  };

  if (!activePlate) return null;

  return (
    <div className="w-full flex flex-col items-center">
      {/* True Full-Bleed 2-Pass WebGL Luminous Glass Stage */}
      <div
        ref={mountRef}
        className="relative w-full h-[18rem] sm:h-[clamp(18rem,42vh,24.5rem)] overflow-hidden"
        aria-roledescription="carousel"
        aria-label="Real Vrindavan photography and public-domain paintings — drag or swipe"
      >
        {fallbackMode && (
          <div className="w-full h-full flex items-center justify-center px-4">
            <button
              type="button"
              onClick={() => onSelectPlate(activePlate)}
              className="w-full max-w-md aspect-square rounded-[36px] overflow-hidden border border-[var(--vk-line)]"
            >
              <img
                src={activePlate.src}
                alt={activePlate.title}
                className="w-full h-full object-cover"
                style={{ objectPosition: activePlate.objectPos }}
              />
            </button>
          </div>
        )}
      </div>

      {/* Staggered caption swap — light & airy */}
      <div className="flex flex-col items-center text-center gap-0.5 px-4 mt-3 min-h-[3rem]">
        <h4
          key={`title-${activeIdx}`}
          className="vk-text-swap text-base sm:text-xl font-semibold tracking-[-0.02em] text-[var(--vk-ink)]"
        >
          {activePlate.title}
        </h4>
        <p
          key={`meta-${activeIdx}`}
          className="vk-text-swap-2 text-xs sm:text-sm text-[var(--vk-muted)] max-w-md"
        >
          {activePlate.subtitle}
        </p>
      </div>

      {/* Exact adamperlis.com [ ← ]  [ (●) ]  [ → ] controls — zero extra helper text */}
      <div className="flex items-center justify-center gap-3 mt-4">
        <button
          type="button"
          onClick={() => step(-1)}
          aria-label="Previous plate"
          className="w-10 h-10 rounded-full border border-[var(--vk-line)] bg-[var(--vk-chip)] text-[var(--vk-ink)] flex items-center justify-center active:scale-95 transition-colors hover:bg-[var(--vk-wash)] cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => onSelectPlate(activePlate)}
          aria-label={`Open full showcase for ${activePlate.title}`}
          title={`Open ${activePlate.title}`}
          className="w-12 h-12 rounded-full bg-[var(--vk-chip)] shadow-[inset_0_0_0_5px_var(--vk-canvas)] border border-[var(--vk-line)] flex items-center justify-center active:scale-[0.95] transition-transform cursor-pointer"
        >
          <span className="w-6 h-6 rounded-full border border-[var(--vk-ink)]/70 flex items-center justify-center">
            <span className="w-2 h-2 rounded-full bg-[var(--vk-ink)]" />
          </span>
        </button>
        <button
          type="button"
          onClick={() => step(1)}
          aria-label="Next plate"
          className="w-10 h-10 rounded-full border border-[var(--vk-line)] bg-[var(--vk-chip)] text-[var(--vk-ink)] flex items-center justify-center active:scale-95 transition-colors hover:bg-[var(--vk-wash)] cursor-pointer"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
