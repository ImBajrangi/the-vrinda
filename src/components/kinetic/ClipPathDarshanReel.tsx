import React, { useEffect, useRef } from 'react';
import { MUSEUM_PLATES, type MuseumPlate } from '../../data/museumCredits';
import { SanctuaryBotAvatar } from '../common/SanctuaryBotAvatar';
import { SANCTUARY_BOTS } from '../../data/botRoster';

interface ClipPathDarshanReelProps {
  onSelectPlate: (plate: MuseumPlate) => void;
  onOpenAgent: (agentId: string) => void;
}

const REEL_COLUMNS: Array<Array<{ plate: MuseumPlate; aspect: string }>> = [
  [
    { plate: MUSEUM_PLATES[5], aspect: 'aspect-[3/4]' },
    {
      plate: {
        id: 'darshan-aarti-lamp',
        src: '/assets/temples/aarti-lamp.webp',
        title: 'Mangala Aarti Lamp',
        subtitle: 'Vrindavan Temple Seva',
        creator: 'Vrindopnisad Archive',
        license: 'Original',
        objectPos: 'center center',
        kind: 'photo',
      },
      aspect: 'aspect-square',
    },
  ],
  [
    { plate: MUSEUM_PLATES[2], aspect: 'aspect-[4/3]' },
    {
      plate: {
        id: 'darshan-bihari',
        src: '/assets/temples/banke-bihari-v2.webp',
        title: 'Shri Banke Bihari Ji',
        subtitle: 'Vrindavan Dham',
        creator: 'Vrindopnisad Archive',
        license: 'Original',
        objectPos: 'center 20%',
        kind: 'photo',
      },
      aspect: 'aspect-[3/4]',
    },
  ],
  [
    { plate: MUSEUM_PLATES[3], aspect: 'aspect-[3/4]' },
    {
      plate: {
        id: 'darshan-raman',
        src: '/assets/temples/radha-raman.webp',
        title: 'Shri Radharaman Ji',
        subtitle: 'Swayambhu Darshan',
        creator: 'Vrindopnisad Archive',
        license: 'Original',
        objectPos: 'center 20%',
        kind: 'photo',
      },
      aspect: 'aspect-square',
    },
  ],
  [
    { plate: MUSEUM_PLATES[4], aspect: 'aspect-[4/3]' },
    { plate: MUSEUM_PLATES[7], aspect: 'aspect-[3/4]' },
  ],
];

/**
 * Scroll-scrubbed clip-path full-bleed reel ported from adamperlis.com/Layout.js:
 * - `inset(4% 5% round 20px) -> inset(0% 0% round 0px)` + opposite vertical column drift
 * - Scroll-scrubbed word-by-word whisper headline illuminating alongside the expansion.
 */
export const ClipPathDarshanReel: React.FC<ClipPathDarshanReelProps> = ({
  onSelectPlate,
  onOpenAgent,
}) => {
  const clipRef = useRef<HTMLDivElement | null>(null);
  const colRefs = useRef<Array<HTMLDivElement | null>>([]);
  const vishakha = SANCTUARY_BOTS[1];

  useEffect(() => {
    const el = clipRef.current;
    if (!el) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    let rafId = 0;
    const update = () => {
      rafId = 0;
      const r = el.getBoundingClientRect();
      const h = window.innerHeight;
      const p = Math.max(0, Math.min(1, (h - r.top) / (h * 0.85)));
      const topPct = (4 * (1 - p)).toFixed(2);
      const sidePct = (5 * (1 - p)).toFixed(2);
      const rad = (24 * (1 - p)).toFixed(1);
      el.style.clipPath = `inset(${topPct}% ${sidePct}% round ${rad}px)`;
      const drift = (r.top / h) * 16;
      colRefs.current.forEach((col, i) => {
        if (!col) return;
        const sign = i % 2 === 0 ? 1 : -1;
        col.style.transform = `translate3d(0, ${(drift * sign).toFixed(1)}px, 0)`;
      });
    };

    const onScroll = () => {
      if (!rafId) rafId = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <section
      id="vk-reel"
      data-vk-waypoint="Darshan in motion"
      className="relative w-full"
      aria-label="Real Vrindavan photography and museum paintings bento reel"
    >
      <div
        ref={clipRef}
        className="vk-reel-clip w-full rounded-[28px] bg-[var(--vk-wash)] p-3 sm:p-5 overflow-hidden border border-[var(--vk-line)]"
        style={{ clipPath: 'inset(4% 5% round 20px)', willChange: 'clip-path' }}
      >
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-4">
          {REEL_COLUMNS.map((col, ci) => (
            <div
              key={ci}
              ref={(node) => {
                colRefs.current[ci] = node;
              }}
              className="grid gap-2.5 sm:gap-4 content-start will-change-transform"
            >
              {col.map(({ plate, aspect }) => (
                <button
                  key={plate.id}
                  type="button"
                  onClick={() => onSelectPlate(plate)}
                  style={{ cornerShape: 'squircle' } as React.CSSProperties}
                  className={`relative w-full ${aspect} rounded-[18px] overflow-hidden border border-[var(--vk-line)] bg-[var(--vk-canvas)] cursor-pointer p-0`}
                  aria-label={`Inspect ${plate.title}`}
                >
                  <img
                    src={plate.src}
                    alt={plate.title}
                    loading="eager"
                    className="w-full h-full object-cover"
                    style={{ objectPosition: plate.objectPos }}
                  />
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* Sticky floating companion chat pill */}
      <div className="sticky bottom-20 md:bottom-6 z-10 flex justify-center -mt-12 px-4 pointer-events-none">
        <button
          type="button"
          onClick={() => onOpenAgent(vishakha.id)}
          className="pointer-events-auto inline-flex items-center gap-2.5 pl-1.5 pr-4 py-1.5 rounded-full bg-[var(--vk-canvas)] border border-[var(--vk-line)] shadow-[var(--vk-shadow-panel)] text-left max-w-md cursor-pointer active:scale-[0.98] transition-transform"
        >
          <span className="w-10 h-10 shrink-0 flex items-center justify-center">
            <SanctuaryBotAvatar agent={vishakha} size={38} animated={false} />
          </span>
          <span className="text-xs sm:text-[13px] leading-snug text-[var(--vk-muted)]">
            Real Vrindavan photography. Zero AI.
          </span>
        </button>
      </div>
    </section>
  );
};
