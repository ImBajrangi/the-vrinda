import React, { useEffect, useRef } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { MUSEUM_PLATES, type MuseumPlate } from '../../data/museumCredits';

interface BouncingBinduManifestoProps {
  onSelectPlate: (plate: MuseumPlate) => void;
}

const LINES = [
  'You don’t need scattered verses anymore.',
  'Every pad, stotra, and prahar lives whole.',
  'Read slowly. Listen deeply. Walk the Dham.',
];

interface FlatWord {
  word: string;
  lineIdx: number;
  endOfLine: boolean;
}

const FLAT_WORDS: FlatWord[] = [];
LINES.forEach((line, li) => {
  const parts = line.split(/\s+/);
  parts.forEach((word, wi) => {
    FLAT_WORDS.push({ word, lineIdx: li, endOfLine: wi === parts.length - 1 });
  });
});

function easeOutQuad(t: number): number {
  return 1 - (1 - t) * (1 - t);
}
function easeInQuad(t: number): number {
  return t * t;
}

/**
 * Sticky Scroll-Scrubbed Bouncing-Bindu Manifesto (direct port of rr() in motion.BuTvjO30.js):
 * - Sticky 230svh runway: scrolling smoothly scrubs word-by-word illumination (0.14 -> 1.0),
 *   line-by-line polite entrance & dimming (1.0 -> 0.44), and parabolic Bindu bounces!
 * - Smooth damped interpolation (k = 0.14) makes every wheel tick feel light and polite.
 * - Impact squash-and-stretch (scaleX 1.4, scaleY 0.62) on every word landing.
 * - Supports both natural scroll scrubbing AND one-click auto-play demonstration.
 * - Parks `#vk-bindu-origin` cleanly beside the last word to hand off into RotaryAshtayamaDial!
 */
export const BouncingBinduManifesto: React.FC<BouncingBinduManifestoProps> = ({
  onSelectPlate,
}) => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const dotRef = useRef<HTMLSpanElement | null>(null);
  const wordRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const lineRefs = useRef<Array<HTMLParagraphElement | null>>([]);
  const cardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduced) {
      wordRefs.current.forEach((w) => w && (w.style.opacity = '1'));
      lineRefs.current.forEach((l) => l && ((l.style.opacity = '1'), (l.style.transform = 'none')));
      if (cardRef.current) {
        cardRef.current.style.opacity = '1';
        cardRef.current.style.transform = 'none';
      }
      return;
    }

    let rafId = 0;
    let curProg = 0;
    const totalWords = FLAT_WORDS.length;

    const getAnchor = (idx: number) => {
      const wrap = wrapRef.current;
      const el = wordRefs.current[idx];
      if (!wrap || !el) return { x: 0, y: 0 };
      const base = wrap.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      return {
        x: r.left - base.left + r.width / 2 - 7,
        y: r.top - base.top - 11,
      };
    };

    const tick = () => {
      rafId = requestAnimationFrame(tick);
      const sec = sectionRef.current;
      const dot = dotRef.current;
      if (!sec || !dot) return;

      const sr = sec.getBoundingClientRect();
      const runway = Math.max(1, sec.offsetHeight - window.innerHeight);
      // Scroll-scrubbed progress: starts gently as section enters and completes across sticky runway
      const targetProg = Math.max(
        0,
        Math.min(1, (-sr.top + window.innerHeight * 0.28) / (runway + window.innerHeight * 0.28))
      );

      // Polite damped lerp so even quick scroll wheels glide smoothly
      curProg += (targetProg - curProg) * 0.14;
      if (Math.abs(targetProg - curProg) < 0.0005) curProg = targetProg;

      // Timeline segments:
      // [0.00 .. 0.08] Bindu drops from above onto word 0
      // [0.08 .. 0.90] Bindu hops word-by-word across all words (with taller arc on line breaks)
      // [0.90 .. 1.00] Bindu parks beside last word & editorial card reveals
      const dropEnd = 0.08;
      const hopEnd = 0.90;

      let activeWordFloat = -1;
      if (curProg <= 0.004) {
        dot.style.opacity = '0';
      } else if (curProg < dropEnd) {
        const t = curProg / dropEnd;
        const first = getAnchor(0);
        const y = first.y - 120 + 120 * easeInQuad(t);
        const s = 1.55 - 0.55 * t;
        dot.style.opacity = Math.min(1, t * 2.2).toFixed(2);
        dot.style.transform = `translate3d(${first.x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${s.toFixed(2)}, ${s.toFixed(2)})`;
        activeWordFloat = t > 0.85 ? 0 : -1;
      } else if (curProg <= hopEnd) {
        const hopNorm = (curProg - dropEnd) / (hopEnd - dropEnd);
        const fIdx = hopNorm * (totalWords - 1);
        activeWordFloat = fIdx;
        const i0 = Math.min(totalWords - 1, Math.floor(fIdx));
        const i1 = Math.min(totalWords - 1, i0 + 1);
        const localT = fIdx - i0;

        const a0 = getAnchor(i0);
        const a1 = getAnchor(i1);
        const lineJump = FLAT_WORDS[i1].lineIdx !== FLAT_WORDS[i0].lineIdx;
        const arcH = lineJump ? 54 : 16;

        const x = a0.x + (a1.x - a0.x) * localT;
        const peakY = Math.min(a0.y, a1.y) - arcH;
        const y =
          localT < 0.5
            ? a0.y + (peakY - a0.y) * easeOutQuad(localT * 2)
            : peakY + (a1.y - peakY) * easeInQuad((localT - 0.5) * 2);

        // Crisp impact squash-and-stretch right at word contact
        const distToContact = Math.min(localT, 1 - localT);
        const recoil = Math.max(0, 1 - distToContact / 0.2);
        const sx = 1 + 0.38 * recoil * recoil;
        const sy = 1 - 0.36 * recoil * recoil;

        dot.style.opacity = '1';
        dot.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
      } else {
        activeWordFloat = totalWords;
        const exitT = Math.min(1, (curProg - hopEnd) / (1 - hopEnd));
        const last = getAnchor(totalWords - 1);
        const px = last.x + 28 * easeOutQuad(exitT);
        const py = last.y - 6 * easeOutQuad(exitT);
        dot.style.opacity = '1';
        dot.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) scale(1, 1)`;
      }

      // Compute which line is currently active so earlier lines politely dim & future lines glide in!
      const litWordIdx = Math.floor(activeWordFloat + 0.12);
      const currentLine =
        litWordIdx < 0
          ? 0
          : litWordIdx >= totalWords
            ? LINES.length
            : FLAT_WORDS[Math.min(totalWords - 1, litWordIdx)].lineIdx;

      lineRefs.current.forEach((p, li) => {
        if (!p) return;
        if (li < currentLine) {
          // Completed line dims politely to 0.44
          p.style.opacity = '0.44';
          p.style.transform = 'translate3d(0, 0, 0)';
        } else if (li === currentLine) {
          p.style.opacity = '1';
          p.style.transform = 'translate3d(0, 0, 0)';
        } else {
          // Upcoming line waits quietly with soft lift preview
          p.style.opacity = '0.18';
          p.style.transform = 'translate3d(0, 10px, 0)';
        }
      });

      wordRefs.current.forEach((span, wi) => {
        if (!span) return;
        const lit = wi <= litWordIdx ? 1 : 0.16;
        span.style.opacity = String(lit);
      });

      if (cardRef.current) {
        const cardP = Math.max(0, Math.min(1, (curProg - 0.86) / 0.12));
        cardRef.current.style.opacity = cardP.toFixed(3);
        cardRef.current.style.transform = `translate3d(0, ${((1 - easeOutQuad(cardP)) * 16).toFixed(1)}px, 0)`;
        cardRef.current.style.pointerEvents = cardP > 0.5 ? 'auto' : 'none';
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const featuredPainting = MUSEUM_PLATES[6];
  let runningIdx = 0;

  return (
    <section
      ref={sectionRef}
      id="vk-manifesto"
      data-vk-waypoint="Manifesto"
      aria-label="Canonical scripture integrity manifesto"
      className="relative w-full h-[175svh] sm:h-[195svh]"
    >
      <div className="sticky top-12 sm:top-14 h-[calc(100svh-3rem)] sm:h-[calc(100svh-3.5rem)] flex items-center justify-center px-5">
        <div
          ref={wrapRef}
          className="relative max-w-[44rem] w-full flex flex-col items-center text-center gap-4 sm:gap-5"
        >
          <span
            ref={dotRef}
            id="vk-bindu-origin"
            data-vk-bindu-origin="true"
            className="vk-bindu"
            aria-hidden="true"
          />

          {LINES.map((line, li) => {
            const words = line.split(/\s+/);
            return (
              <p
                key={li}
                ref={(el) => {
                  lineRefs.current[li] = el;
                }}
                className="font-laila text-2xl sm:text-[2.25rem] font-medium leading-[1.3] tracking-[-0.025em] text-balance text-[var(--vk-ink)] transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform"
                style={{ opacity: li === 0 ? 1 : 0.18 }}
              >
                {words.map((w, wi) => {
                  const myIdx = runningIdx++;
                  return (
                    <React.Fragment key={`${li}-${wi}`}>
                      <span
                        ref={(node) => {
                          wordRefs.current[myIdx] = node;
                        }}
                        className="vk-lyric-word"
                      >
                        {w}
                      </span>
                      {wi < words.length - 1 ? ' ' : ''}
                    </React.Fragment>
                  );
                })}
              </p>
            );
          })}

          <div
            ref={cardRef}
            style={{ opacity: 0, transform: 'translate3d(0, 16px, 0)', pointerEvents: 'none' }}
            className="mt-5 will-change-transform"
          >
            <button
              type="button"
              onClick={() => onSelectPlate(featuredPainting)}
              style={{ cornerShape: 'squircle' } as React.CSSProperties}
              className="vk-arrow-card group flex items-center gap-3.5 p-2 pr-4 rounded-[20px] border border-[var(--vk-line)] bg-[var(--vk-canvas)] hover:bg-[var(--vk-wash)] hover:border-[var(--vk-line-strong)] transition-colors text-left active:scale-[0.99] cursor-pointer max-w-[23.5rem]"
            >
              <span className="w-14 h-14 rounded-[12px] overflow-hidden shrink-0 bg-[var(--vk-wash)]">
                <img
                  src={featuredPainting.src}
                  alt={featuredPainting.title}
                  loading="eager"
                  className="w-full h-full object-cover"
                  style={{ objectPosition: featuredPainting.objectPos }}
                />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-semibold text-[var(--vk-ink)] truncate">
                  Why 1..N verified sequence matters
                </span>
                <span className="block text-[11.5px] text-[var(--vk-muted)] truncate mt-0.5">
                  {featuredPainting.title} · {featuredPainting.license}
                </span>
              </span>
              <span className="vk-arrow-slot" aria-hidden="true">
                <ArrowUpRight className="w-4 h-4 vk-arrow-a" />
                <ArrowUpRight className="w-4 h-4 vk-arrow-b" />
              </span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
