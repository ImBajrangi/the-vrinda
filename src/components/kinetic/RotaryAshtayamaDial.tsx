import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SacredDatabase } from '../../services/sacredDatabase';
import { computeAshtayamaPhase } from '../../services/cacheService';
import { SANCTUARY_BOTS } from '../../data/botRoster';
import { SanctuaryBotAvatar } from '../common/SanctuaryBotAvatar';
import { sfxSparkle, sfxTick } from '../../lib/kineticSfx';
import {
  createWebGLOpticalCarousel,
  type OpticalCarouselHandle,
} from './webglOpticalEngine';

const ASHTAYAMA_PLATES: Record<string, string> = {
  mangala: '/assets/museum/real-aarti-flame.webp',
  shringar: '/assets/darshan/radharaman-kesar-shringar.webp',
  gwal: '/assets/darshan/radharaman-swarna-murali.webp',
  rajbhog: '/assets/museum/real-govind-dev-wide.webp',
  utthan: '/assets/darshan/barsana-ladili-lal.webp',
  utthapan: '/assets/darshan/barsana-ladili-lal.webp',
  bhog: '/assets/darshan/barsana-yugal-jhanki.webp',
  bhoga: '/assets/darshan/barsana-yugal-jhanki.webp',
  sandhya: '/assets/darshan/radharaman-aarti-jyoti.webp',
  shayana: '/assets/darshan/barsana-nikunj-lata.webp',
};

const SAKHI_MOODS = [
  'Keep scrolling — or drag the wheel.',
  'Every prahar sings its own Raga.',
  'Real Vrindavan darshan. Zero AI.',
  'Tap any watch on the rim.',
];

function parseCssBgRgb(el: HTMLElement | null): [number, number, number] {
  if (el) {
    const m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(
      window.getComputedStyle(el).backgroundColor || ''
    );
    if (m) return [Number(m[1]) / 255, Number(m[2]) / 255, Number(m[3]) / 255];
  }
  const isDark = document.documentElement.classList.contains('dark');
  return isDark ? [0.114, 0.102, 0.09] : [0.961, 0.961, 0.949];
}

interface RotaryAshtayamaDialProps {
  onExplorePrahar: () => void;
  onOpenDarshan: () => void;
}

export const RotaryAshtayamaDial: React.FC<RotaryAshtayamaDialProps> = ({
  onOpenDarshan,
}) => {
  const periods = useMemo(() => SacredDatabase.getAshtayamaPeriods(), []);
  const lalita = SANCTUARY_BOTS[0];

  const sectionRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const faceRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const circleRef = useRef<SVGCircleElement | null>(null);
  const needleRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const flyingDotRef = useRef<HTMLDivElement | null>(null);
  const dialCarouselMountRef = useRef<HTMLDivElement | null>(null);
  const dialCarouselRef = useRef<OpticalCarouselHandle | null>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const majorTickRefs = useRef<Array<HTMLSpanElement | null>>([]);

  const [nowTick, setNowTick] = useState<Date>(() => new Date());
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [twinkleKey, setTwinkleKey] = useState(0);
  const [moodIdx, setMoodIdx] = useState(0);
  const [spinKey, setSpinKey] = useState(0);
  const [spokenLine, setSpokenLine] = useState(SAKHI_MOODS[0]);
  const [spokenCount, setSpokenCount] = useState(0);
  const [isDraggingWheel, setIsDraggingWheel] = useState(false);

  const livePhase = useMemo(() => computeAshtayamaPhase(nowTick), [nowTick]);
  const liveWatchIdx = useMemo(() => {
    const idx = periods.findIndex(
      (p) =>
        p.nameDevanagari.includes(livePhase.nameDevanagari) ||
        livePhase.nameDevanagari.includes(p.nameDevanagari)
    );
    return idx >= 0 ? idx : 0;
  }, [periods, livePhase]);

  const stepDeg = 360 / Math.max(1, periods.length);
  const stateRef = useRef({
    scrollBase: 0,
    manualOff: -liveWatchIdx * stepDeg,
    curDeg: -liveWatchIdx * stepDeg,
    activeIdx: liveWatchIdx,
    lastVib: 0,
    needleTop: 84,
    landed: false,
    initialized: false,
    dragging: false,
    pointerId: null as number | null,
    pointerType: 'mouse',
    axis: 'none' as 'none' | 'x' | 'y',
    startX: 0,
    startY: 0,
    lastX: 0,
    dragDist: 0,
    dragVelDeg: 0,
    lastDragTs: 0,
    wheelSnapAt: 0,
  });

  // Word-by-word illumination whenever Lalita speaks a new line
  useEffect(() => {
    const words = spokenLine.split(' ');
    setSpokenCount(0);
    const timers = words.map((_, i) =>
      window.setTimeout(() => setSpokenCount(i + 1), 70 + i * 75)
    );
    return () => timers.forEach(clearTimeout);
  }, [spokenLine]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(new Date()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    stateRef.current.manualOff = -liveWatchIdx * stepDeg;
    stateRef.current.activeIdx = liveWatchIdx;
    setSelectedIdx(liveWatchIdx);
  }, [liveWatchIdx, stepDeg]);

  // Mount live 2-pass WebGL LUMINOUS SIDE-EDGE glass carousel INSIDE the rotary dial disc!
  useEffect(() => {
    const mount = dialCarouselMountRef.current;
    if (!mount || periods.length === 0) return;

    const handle = createWebGLOpticalCarousel(
      mount,
      periods.map((p) => ({
        src: ASHTAYAMA_PLATES[p.id] || '/assets/museum/real-govind-dev-wide.webp',
      })),
      {
        aspect: 1.65,
        radius: 0.065,
        panelH: 0.8,
        maxPanelW: 0.68,
        gap: 0.54,
        centerBoost: 0.22,
        turn: 64,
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
        blueColor: [0.0, 0.616, 1.0], // exact #009dff delicate luminous glass from ref.mp4
        rimStart: 0.62,
        rimTangential: 0.18,
        rimInward: 0.12,
        fitScale: 1.04,
        interactive: false,
        autoEntry: false,
        clearColor: parseCssBgRgb(faceRef.current),
        getBackdropRgb: () => parseCssBgRgb(faceRef.current),
      }
    );
    dialCarouselRef.current = handle;
    handle?.goTo(stateRef.current.activeIdx);

    const mo = new MutationObserver(() => {
      handle?.setClearColor(parseCssBgRgb(faceRef.current));
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

    return () => {
      mo.disconnect();
      handle?.destroy();
      dialCarouselRef.current = null;
    };
  }, [periods]);

  // Polar ring geometry: 180 fine ticks + 8 major index ticks + airy label ring
  useEffect(() => {
    const layout = () => {
      const stage = stageRef.current;
      const wheel = wheelRef.current;
      const face = faceRef.current;
      const svg = svgRef.current;
      const circle = circleRef.current;
      if (!stage || !wheel || !face || !svg || !circle) return;

      const w = stage.clientWidth;
      const h = stage.clientHeight;
      const r =
        w < 640
          ? Math.max(270, Math.min(w * 0.78, 330))
          : Math.max(h * 0.72, Math.min(w * 0.92, 660));
      const faceR = r + 58;
      const ringR = r + 30;
      const circ = 2 * Math.PI * ringR;
      const topY =
        w < 640
          ? Math.max(h * 0.7, r + 135)
          : Math.max(h * 0.96, r + Math.min(h * 0.18, 145));

      wheel.style.top = `${topY}px`;
      face.style.width = `${faceR * 2}px`;
      face.style.height = `${faceR * 2}px`;
      face.style.left = `${-faceR}px`;
      face.style.top = `${-faceR}px`;

      svg.style.width = `${ringR * 2}px`;
      svg.style.height = `${ringR * 2}px`;
      svg.style.left = `${-ringR}px`;
      svg.style.top = `${-ringR}px`;
      svg.style.transform = 'rotate(-90deg)';
      svg.setAttribute('viewBox', `0 0 ${ringR * 2} ${ringR * 2}`);
      circle.setAttribute('cx', String(ringR));
      circle.setAttribute('cy', String(ringR));
      circle.setAttribute('r', String(ringR));
      circle.setAttribute('stroke-width', '8');
      circle.setAttribute('stroke-dasharray', `1.2 ${(circ / 180 - 1.2).toFixed(2)}`);

      itemRefs.current.forEach((el, i) => {
        if (!el) return;
        el.style.transform = `rotate(${i * stepDeg}deg) translateY(${-r}px) translate(-50%, -50%)`;
      });
      majorTickRefs.current.forEach((el, i) => {
        if (!el) return;
        el.style.transform = `rotate(${i * stepDeg}deg) translateY(${-ringR}px) translate(-50%, -50%)`;
      });

      const nTop = Math.max(26, topY - ringR - 30);
      stateRef.current.needleTop = nTop;
      if (needleRef.current) needleRef.current.style.top = `${nTop}px`;
      if (knobRef.current) knobRef.current.style.top = `${nTop - 8}px`;
    };

    layout();
    window.addEventListener('resize', layout);
    return () => window.removeEventListener('resize', layout);
  }, [stepDeg, periods.length]);

  // Dual-exponential spring ticker + DETACHED FLYING BINDU HANDOFF + 4-point star twinkle!
  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let prev = performance.now();

    const elasticBounce = () => {
      const k = knobRef.current;
      if (!k || reduced) return;
      setTwinkleKey((v) => v + 1);
      k.animate?.(
        [
          { transform: 'translateX(-50%) translateY(0px) scaleX(1.42) scaleY(0.58)' },
          { transform: 'translateX(-50%) translateY(-18px) scaleX(0.92) scaleY(1.1)' },
          { transform: 'translateX(-50%) translateY(0px) scaleX(1.22) scaleY(0.8)' },
          { transform: 'translateX(-50%) translateY(-6px) scaleX(0.96) scaleY(1.05)' },
          { transform: 'translateX(-50%) translateY(0px) scaleX(1) scaleY(1)' },
        ],
        { duration: 600, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
      );
    };

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(50, Math.max(1, now - prev));
      prev = now;
      const sec = sectionRef.current;
      const wheel = wheelRef.current;
      const stage = stageRef.current;
      if (!sec || !wheel || !stage) return;

      const sr = sec.getBoundingClientRect();
      const total = Math.max(1, sec.offsetHeight - window.innerHeight);
      const prog = Math.max(0, Math.min(1, -sr.top / total));
      stateRef.current.scrollBase = -prog * (stepDeg * Math.max(1, periods.length - 1));

      if (stateRef.current.wheelSnapAt > 0 && now > stateRef.current.wheelSnapAt && !stateRef.current.dragging) {
        stateRef.current.wheelSnapAt = 0;
        const proj = stateRef.current.scrollBase + stateRef.current.manualOff;
        const snapped = Math.round(proj / stepDeg) * stepDeg;
        stateRef.current.manualOff = snapped - stateRef.current.scrollBase;
      }

      const target = stateRef.current.scrollBase + stateRef.current.manualOff;

      if (reduced) {
        stateRef.current.curDeg = target;
      } else if (stateRef.current.dragging) {
        // Immediate tactile response while user drags mouse or swipes finger directly on wheel
        const dragEase = 1 - Math.pow(1 - 0.42, (dt / 1000) * 60);
        stateRef.current.curDeg += (target - stateRef.current.curDeg) * dragEase;
      } else {
        const diff = target - stateRef.current.curDeg;
        const tau = Math.abs(diff) > 12 ? 60 : 130;
        stateRef.current.curDeg += diff * (1 - Math.exp(-dt / tau));
        if (Math.abs(diff) < 0.02) stateRef.current.curDeg = target;
      }

      wheel.style.transform = `rotate(${stateRef.current.curDeg.toFixed(2)}deg)`;
      // 1:1 continuous lockstep: WebGL curved-glass ribbon tracks exact fractional dial angle!
      dialCarouselRef.current?.setContinuousIndex(-stateRef.current.curDeg / stepDeg);

      let nearest = 0;
      let bestAbs = 999;
      itemRefs.current.forEach((el, i) => {
        const a = (((i * stepDeg + stateRef.current.curDeg) % 360) + 540) % 360 - 180;
        const abs = Math.abs(a);
        if (abs < bestAbs) {
          bestAbs = abs;
          nearest = i;
        }
        if (el) el.style.opacity = Math.max(0.08, 1 - abs / 80).toFixed(2);
      });

      if (nearest !== stateRef.current.activeIdx) {
        stateRef.current.activeIdx = nearest;
        setSelectedIdx(nearest);
        const p = periods[nearest];
        if (p && stateRef.current.initialized) {
          setSpokenLine(`${p.nameEnglish} — ${p.raga}.`);
        }
        stateRef.current.initialized = true;
        if (sr.top < window.innerHeight && sr.bottom > 0) {
          sfxTick();
          if (now - stateRef.current.lastVib > 55 && 'vibrate' in navigator) {
            stateRef.current.lastVib = now;
            try {
              navigator.vibrate(6);
            } catch {}
          }
        }
      } else if (!stateRef.current.initialized) {
        stateRef.current.initialized = true;
      }

      const fd = flyingDotRef.current;
      const knob = knobRef.current;
      const origEl = document.getElementById('vk-bindu-origin');
      const stR = stage.getBoundingClientRect();
      if (fd && knob && !reduced) {
        const enterProg = Math.max(0, Math.min(1, (window.innerHeight - sr.top) / (window.innerHeight * 0.92)));
        if (enterProg > 0.02 && enterProg < 0.98) {
          const origR = origEl?.getBoundingClientRect();
          const destX = stR.left + stR.width / 2;
          const destY = stR.top + stateRef.current.needleTop - 2;
          const startX = origR ? origR.left + 7 : destX - 180;
          const startY = origR ? origR.top + 7 : destY - 260;

          const c = enterProg;
          const sCurve = c * c * (3 - 2 * c);
          const x = startX + (destX - startX) * sCurve + 70 * Math.sin(2 * Math.PI * c) * (1 - c);
          const y = startY + (destY - startY) * (c * c);
          fd.style.opacity = '1';
          fd.style.transform = `translate3d(${(x - 7).toFixed(1)}px, ${(y - 7).toFixed(1)}px, 0)`;
          knob.style.opacity = '0';
          stateRef.current.landed = false;
        } else {
          fd.style.opacity = '0';
          knob.style.opacity = '1';
          if (enterProg >= 0.98 && !stateRef.current.landed) {
            stateRef.current.landed = true;
            elasticBounce();
          }
        }
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [periods, stepDeg]);

  const jumpTo = (i: number) => {
    const curProj = stateRef.current.scrollBase + stateRef.current.manualOff;
    const curSlot = Math.round(-curProj / stepDeg);
    const n = periods.length;
    const curMod = ((curSlot % n) + n) % n;
    let delta = (((i - curMod) % n) + n) % n;
    if (delta > n / 2) delta -= n;
    const targetDeg = -(curSlot + delta) * stepDeg;
    stateRef.current.manualOff = targetDeg - stateRef.current.scrollBase;
    sfxTick();
  };

  const stepWheel = (dir: number) => {
    const curProj = stateRef.current.scrollBase + stateRef.current.manualOff;
    const curSlot = Math.round(-curProj / stepDeg);
    const targetDeg = -(curSlot + dir) * stepDeg;
    stateRef.current.manualOff = targetDeg - stateRef.current.scrollBase;
    sfxTick();
  };

  const handleSakhiClick = () => {
    const next = (moodIdx + 1) % SAKHI_MOODS.length;
    setMoodIdx(next);
    setSpinKey((k) => k + 1);
    setSpokenLine(SAKHI_MOODS[next]);
    sfxSparkle();
  };

  const activePeriod = periods[selectedIdx] || periods[0];
  const spokenWords = spokenLine.split(' ');

  const getDragSpanPx = () => {
    const w = stageRef.current?.clientWidth || window.innerWidth;
    return Math.max(145, Math.min(230, w * 0.2));
  };

  // Non-passive horizontal trackpad wheel scrubber so horizontal swipe never triggers browser back/forward
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const onWheel = (e: WheelEvent) => {
      const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
      if (!dx) return;
      e.preventDefault();
      const mult = e.deltaMode === 1 ? 20 : 1;
      const span = Math.max(145, Math.min(230, stage.clientWidth * 0.2));
      stateRef.current.manualOff -= ((dx * mult) / span) * stepDeg;
      stateRef.current.wheelSnapAt = performance.now() + 180;
    };
    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => stage.removeEventListener('wheel', onWheel);
  }, [stepDeg]);

  const finishWheelDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = stateRef.current;
    if (!st.dragging || (st.pointerId !== null && e.pointerId !== st.pointerId)) return;
    st.dragging = false;
    setIsDraggingWheel(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
    st.pointerId = null;

    if (st.axis === 'x') {
      const idleMs = performance.now() - st.lastDragTs;
      const v = idleMs > 95 ? 0 : st.dragVelDeg;
      const flickThrow = Math.max(-stepDeg * 2.2, Math.min(stepDeg * 2.2, v / 0.12));
      const projected = st.scrollBase + st.manualOff + flickThrow;
      const snapped = Math.round(projected / stepDeg) * stepDeg;
      st.manualOff = snapped - st.scrollBase;

      // Tap without drag on left/right side of carousel steps directly; center opens Darshan
      if (st.dragDist <= 6 && dialCarouselMountRef.current?.contains(e.target as Node)) {
        const r = dialCarouselMountRef.current.getBoundingClientRect();
        const rel = (e.clientX - r.left) / Math.max(1, r.width);
        if (rel < 0.28) stepWheel(-1);
        else if (rel > 0.72) stepWheel(1);
        else onOpenDarshan();
      }
    }
    st.axis = 'none';
    st.dragVelDeg = 0;
  };

  return (
    <section
      ref={sectionRef}
      id="vk-ashtayama-dial"
      data-vk-waypoint="Ashtayama"
      aria-label="Interactive 24-hour Rotary Ashtayama Dial & Live Vrindavan Temple Status"
      className="relative w-full h-[260svh] sm:h-[300svh]"
    >
      {/* Detached flying Bindu orb rendered fixed during parabola handoff */}
      <div
        ref={flyingDotRef}
        aria-hidden="true"
        className="fixed top-0 left-0 w-3.5 h-3.5 rounded-full bg-[var(--vk-accent)] shadow-[0_8px_22px_-4px_rgba(180,83,9,0.45)] pointer-events-none z-40 opacity-0"
      />

      <div
        ref={stageRef}
        className={`sticky top-12 sm:top-14 h-[calc(100svh-3rem)] sm:h-[calc(100svh-3.5rem)] overflow-x-clip flex flex-col items-center justify-end select-none ${
          isDraggingWheel ? 'cursor-grabbing' : 'cursor-grab'
        }`}
        style={{ touchAction: 'pan-y' }}
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          if ((e.target as HTMLElement)?.closest('button, a, input, select')) return;
          const st = stateRef.current;
          st.dragging = true;
          st.pointerId = e.pointerId;
          st.pointerType = e.pointerType || 'mouse';
          st.startX = st.lastX = e.clientX;
          st.startY = e.clientY;
          st.dragDist = 0;
          st.dragVelDeg = 0;
          st.lastDragTs = performance.now();
          st.axis = st.pointerType === 'mouse' ? 'x' : 'none';
          if (st.pointerType === 'mouse') {
            setIsDraggingWheel(true);
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {}
          }
        }}
        onPointerMove={(e) => {
          const st = stateRef.current;
          if (!st.dragging || e.pointerId !== st.pointerId) return;
          if (st.axis === 'none') {
            const adx = Math.abs(e.clientX - st.startX);
            const ady = Math.abs(e.clientY - st.startY);
            if (adx > 5 || ady > 5) {
              if (adx >= ady) {
                st.axis = 'x';
                setIsDraggingWheel(true);
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {}
              } else {
                st.axis = 'y';
                st.dragging = false;
                st.pointerId = null;
                return;
              }
            }
          }
          if (st.axis === 'x') {
            const now = performance.now();
            const dtFrames = Math.max(0.25, ((now - st.lastDragTs) / 1000) * 60);
            const dx = e.clientX - st.lastX;
            st.lastX = e.clientX;
            st.dragDist += Math.abs(dx);
            const deltaDeg = (dx / getDragSpanPx()) * stepDeg;
            st.manualOff += deltaDeg;
            st.dragVelDeg = st.dragVelDeg * 0.65 + (deltaDeg / dtFrames) * 0.35;
            st.lastDragTs = now;
          }
        }}
        onPointerUp={finishWheelDrag}
        onPointerCancel={finishWheelDrag}
      >
        {/* Giant Circular Dial Layer */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div ref={wheelRef} className="absolute left-1/2 w-0 h-0">
            <div
              ref={faceRef}
              className="absolute rounded-full bg-[var(--vk-wash)] border border-[var(--vk-line)]"
            />
            <svg ref={svgRef} className="absolute text-[var(--vk-muted)]">
              <circle ref={circleRef} fill="none" stroke="currentColor" strokeOpacity="0.28" />
            </svg>
            {periods.map((p, i) => (
              <span
                key={`tick-${p.id}`}
                ref={(el) => {
                  majorTickRefs.current[i] = el;
                }}
                aria-hidden="true"
                className="absolute top-0 left-0 origin-top-left w-[1.5px] h-[18px] bg-[var(--vk-muted)]/55"
              />
            ))}
            {periods.map((p, i) => (
              <button
                key={p.id}
                ref={(el) => {
                  itemRefs.current[i] = el;
                }}
                type="button"
                onClick={() => jumpTo(i)}
                className="absolute top-0 left-0 origin-top-left text-xs sm:text-[13.5px] font-medium whitespace-nowrap text-[var(--vk-ink)] pointer-events-auto cursor-pointer"
              >
                {p.nameEnglish}
              </button>
            ))}
          </div>
        </div>

        {/* Top Crown Needle, Elastic Bindu Knob & 4-Point Twinkle Burst */}
        <div
          ref={needleRef}
          aria-hidden="true"
          className="absolute left-1/2 -translate-x-1/2 w-[1.5px] h-7 bg-[var(--vk-ink)] z-[6] pointer-events-none"
        />
        <div
          ref={knobRef}
          aria-hidden="true"
          className="absolute left-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-[var(--vk-accent)] shadow-[0_6px_16px_-4px_rgba(180,83,9,0.45)] z-[7] pointer-events-none"
        />
        {twinkleKey > 0 && (
          <svg
            key={twinkleKey}
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="vk-twinkle absolute left-1/2 w-7 h-7 text-[var(--vk-accent)] z-[8] pointer-events-none"
            style={{ top: `${stateRef.current.needleTop - 1}px` }}
          >
            <path
              fill="currentColor"
              d="M12 0L14.5 9.5L24 12L14.5 14.5L12 24L9.5 14.5L0 12L9.5 9.5Z"
            />
          </svg>
        )}

        {/* Ultra-Light Center Stage (1:1 adamperlis.com calm): Sakhi -> Wide WebGL Glass -> 3 Whisper Lines */}
        <div className="relative z-[5] w-full max-w-5xl px-4 pb-8 sm:pb-12 flex flex-col items-center text-center gap-3">
          {/* Interactive Clickable Sakhi seated cleanly inside the upper arc */}
          <div className="flex items-center justify-center gap-3 max-w-md px-2">
            <button
              type="button"
              onClick={handleSakhiClick}
              aria-label={`Interact with ${lalita.name}`}
              className="relative shrink-0 w-12 h-12 rounded-full flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
            >
              <span key={spinKey} className={spinKey > 0 ? 'vk-sakhi-spin inline-flex' : 'inline-flex'}>
                <SanctuaryBotAvatar agent={lalita} size={46} animated={true} />
              </span>
            </button>
            <p className="vk-bot-say text-left text-xs sm:text-[13.5px] leading-snug text-[var(--vk-muted)]">
              {spokenWords.map((w, i) => (
                <React.Fragment key={`${spokenLine}-${i}`}>
                  <span className={i < spokenCount ? 'said' : ''}>{w}</span>
                  {i < spokenWords.length - 1 ? ' ' : ''}
                </React.Fragment>
              ))}
            </p>
          </div>

          {/* Wide LIVE 2-Pass WebGL Curved-Glass Stage (directly draggable & swipeable!) */}
          <div
            ref={dialCarouselMountRef}
            className={`w-full max-w-[52rem] h-[14.5rem] sm:h-[clamp(16rem,38svh,23.5rem)] overflow-hidden ${
              isDraggingWheel ? 'cursor-grabbing' : 'cursor-grab'
            }`}
            aria-label="Interactive 24-hour Ashtayama darshan wheel"
          />

          {/* Pure 3-Line Caption (zero extra buttons, zero pill walls!) */}
          <div className="space-y-1 min-h-[4.4rem]">
            <p className="text-[11px] sm:text-xs font-medium text-[var(--vk-muted)] tracking-wide">
              Ashtayama
            </p>
            <h3
              key={`dial-title-${selectedIdx}`}
              className="vk-text-swap font-laila text-2xl sm:text-[2.15rem] font-semibold text-[var(--vk-ink)] leading-tight tracking-[-0.02em]"
            >
              {activePeriod?.nameDevanagari}
            </h3>
            <p
              key={`dial-detail-${selectedIdx}`}
              className="vk-text-swap-2 text-xs sm:text-sm text-[var(--vk-muted)]"
            >
              {activePeriod?.timeRange} · {activePeriod?.raga}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};
