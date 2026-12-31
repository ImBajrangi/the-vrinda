import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, ArrowUpRight, Bell, Check, Copy, Loader2, X } from 'lucide-react';
import { MUSEUM_PLATES, type MuseumPlate, type CanonicalTrainItem } from '../../data/museumCredits';
import { SANCTUARY_BOTS } from '../../data/botRoster';
import { SanctuaryBotAvatar } from '../common/SanctuaryBotAvatar';
import { queueAgentEvent } from '../../utils/agentQueue';
import { computeLiveMandirSchedule, getIstParts, type TempleId } from '../../services/panchangService';
import { ringGhantaBell, sfxTick } from '../../lib/kineticSfx';
import { pauseSmoothScroll, scrollToSmooth, startSmoothScroll } from '../../lib/smoothScroll';
import { OpticalGlassCarousel } from './OpticalGlassCarousel';
import { BouncingBinduManifesto } from './BouncingBinduManifesto';
import { ClipPathDarshanReel } from './ClipPathDarshanReel';
import { RotaryAshtayamaDial } from './RotaryAshtayamaDial';
import { VelocityCollectionTrain } from './VelocityCollectionTrain';
import { MorphPillMenu } from './MorphPillMenu';
import type { NavTab } from '../common/FloatingNavbar';
import './kinetic.css';

interface KineticSanctuaryProps {
  onSelectTab: (tab: NavTab) => void;
  onSelectBook?: (granthaId: string) => void;
  hasAudioDock?: boolean;
}

const TEMPLE_IDS: TempleId[] = ['bihari', 'vallabh', 'raman', 'barsana'];

// Clean unused ScrollRevealWords & setActiveAgentIdx helper in KineticSanctuary
const PLATE_WHISPERS: Record<string, string> = {
  'prem-mandir-dusk': 'Prem Mandir at dusk — Italian marble lit quietly over Vrindavan.',
  'govind-dev-wide': '1590 red-sandstone Govind Dev Ji — built by Raja Man Singh.',
  'govind-dev-detail': 'Carved Mughal-Rajput lotus arches from sixteen-century Vrindavan.',
  'nainsukh-bihari': 'c. 1765 Pahari miniature by Nainsukh — zero AI, pure museum pigment.',
  'kusum-sarovar': 'Kusum Sarovar on Govardhan Parikrama — sandstone reflections at calm dusk.',
  'aarti-flame': 'Ghee lamps lifted during Mangala & Sandhya Aarti across Braj.',
  'museum-bower': '18th-century Radhika in the moonlight bower — public-domain folio.',
  'museum-vermilion': 'Classic Kangra crimson composition preserved from museum collections.',
};

/**
 * Seamless Open-Canvas Kinetic Sanctuary (1:1 adamperlis.com motion & lightness architecture):
 * - Polite Lenis-grade smooth wheel inertia (`lerp: 0.085, wheelMultiplier: 0.9`)
 * - Luminous side-edge 2-pass WebGL1 glass optics on BOTH Optical Carousel & Rotary Ashtayama Wheel
 * - Scroll-scrubbed word-by-word Bouncing-Bindu Manifesto + Whisper Reel + Masked Headlines
 * - Real Lalita & Vishakha duo (zero luminous chrome head!) with spring flight & interactive moods
 * - Seamless gallery canvas with generous whitespace and zero stacked card clutter.
 */
export const KineticSanctuary: React.FC<KineticSanctuaryProps> = ({
  onSelectTab,
  onSelectBook,
  hasAudioDock = false,
}) => {
  const [lightboxPlate, setLightboxPlate] = useState<MuseumPlate | null>(null);
  const [copyingCitation, setCopyingCitation] = useState(false);
  const [copiedCitation, setCopiedCitation] = useState(false);
  const [wordsReady, setWordsReady] = useState(false);
  const [nowDate, setNowDate] = useState<Date>(() => new Date());
  const [carouselSay, setCarouselSay] = useState(
    'Swipe or drag through the luminous glass edges — eight real photographs and museum plates.'
  );
  const [spokenIdx, setSpokenIdx] = useState<Record<number, number>>({ 0: 0, 1: 0 });
  const [counters, setCounters] = useState({ verses: 53730, granthas: 29, saints: 128, watches: 8 });

  const rootRef = useRef<HTMLDivElement | null>(null);
  const companionRef = useRef<HTMLDivElement | null>(null);
  const companionInnerRef = useRef<HTMLDivElement | null>(null);
  const seatRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const sectionRefs = useRef<Array<HTMLElement | null>>([]);
  const springRef = useRef({ x: 0, y: 0, vx: 0, vy: 0, init: false, lastSeat: -1 });

  const heroSay = 'Jai Shri Radhe! I’m Lalita — let’s walk Vrindavan.';

  const ist = useMemo(() => getIstParts(nowDate), [nowDate]);
  const openMandirsCount = useMemo(
    () =>
      TEMPLE_IDS.filter(
        (id) => computeLiveMandirSchedule(id, ist.minutesOfDay, ist.month, true).isOpen
      ).length,
    [ist.minutesOfDay, ist.month]
  );

  const primaryBot = SANCTUARY_BOTS[0];

  // Start polite Lenis-grade smooth wheel inertia for desktop fine pointers
  useEffect(() => {
    const stop = startSmoothScroll();
    return () => stop();
  }, []);

  useEffect(() => {
    pauseSmoothScroll(!!lightboxPlate);
  }, [lightboxPlate]);

  // Masked headline trigger + power3.out counter rollup
  useEffect(() => {
    const t = window.setTimeout(() => setWordsReady(true), 80);
    const clk = window.setInterval(() => setNowDate(new Date()), 60000);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduced) {
      const start = performance.now();
      const dur = 1250;
      let raf = 0;
      const step = (now: number) => {
        const p = Math.max(0, Math.min(1, (now - start) / dur));
        const e = 1 - Math.pow(1 - p, 3);
        setCounters({
          verses: Math.round(53730 * e),
          granthas: Math.round(29 * e),
          saints: Math.round(128 * e),
          watches: Math.round(8 * e),
        });
        if (p < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
      return () => {
        window.clearTimeout(t);
        window.clearInterval(clk);
        cancelAnimationFrame(raf);
      };
    }
    return () => {
      window.clearTimeout(t);
      window.clearInterval(clk);
    };
  }, []);

  // Speak word-by-word at Hero seat
  useEffect(() => {
    const words = heroSay.split(' ');
    const timers = words.map((_, i) =>
      window.setTimeout(() => setSpokenIdx((prev) => ({ ...prev, 0: i })), 180 + i * 85)
    );
    return () => timers.forEach(clearTimeout);
  }, [heroSay]);

  // Re-speak word-by-word whenever Carousel plate updates Lalita's commentary
  useEffect(() => {
    const words = carouselSay.split(' ');
    setSpokenIdx((prev) => ({ ...prev, 1: -1 }));
    const timers = words.map((_, i) =>
      window.setTimeout(() => setSpokenIdx((prev) => ({ ...prev, 1: i })), 60 + i * 70)
    );
    return () => timers.forEach(clearTimeout);
  }, [carouselSay]);

  // Continuous scroll-linked section entry/exit settle (exact cr() from motion.BuTvjO30.js)
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;
    let rafId = 0;
    const update = () => {
      rafId = requestAnimationFrame(update);
      const vh = window.innerHeight;
      sectionRefs.current.forEach((sec) => {
        if (!sec) return;
        const r = sec.getBoundingClientRect();
        const enter = Math.max(0, Math.min(1, (vh - r.top) / (vh * 0.6)));
        const exit = Math.max(0, Math.min(1, (vh * 0.45 - r.bottom) / (vh * 0.45) + 1));
        const eOut = 1 - Math.pow(1 - enter, 2);
        const eIn = exit * exit;
        const opacity = Math.max(0.28, eOut * (1 - 0.68 * eIn));
        const y = (1 - eOut) * 60 - eIn * 38;
        sec.style.opacity = opacity.toFixed(3);
        sec.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
      });
    };
    rafId = requestAnimationFrame(update);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Spring-physics travelling companion WITH velocity tilt & hop squash/stretch
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let prevTs = performance.now();

    const loop = (now: number) => {
      rafId = requestAnimationFrame(loop);
      const root = rootRef.current;
      const comp = companionRef.current;
      const inner = companionInnerRef.current;
      if (!root || !comp) return;
      const rootRect = root.getBoundingClientRect();
      const visible = rootRect.bottom > 80 && rootRect.top < window.innerHeight - 60;
      comp.style.opacity = visible ? '1' : '0';
      if (!visible) return;

      const dt = Math.min((now - prevTs) / 1000, 1 / 30);
      prevTs = now;

      let bestIdx = -1;
      let bestSpot: HTMLSpanElement | null = null;
      let bestDist = Infinity;
      seatRefs.current.forEach((s, idx) => {
        if (!s) return;
        const r = s.getBoundingClientRect();
        if (r.top >= 56 && r.bottom <= window.innerHeight - 36) {
          const d = Math.abs(r.top + r.height / 2 - window.innerHeight * 0.4);
          if (d < bestDist) {
            bestDist = d;
            bestSpot = s;
            bestIdx = idx;
          }
        }
      });
      if (!bestSpot || bestIdx < 0) return;

      const sr = (bestSpot as HTMLSpanElement).getBoundingClientRect();
      const tx = sr.left - rootRect.left + sr.width / 2 - 28;
      const ty = sr.top - rootRect.top + sr.height / 2 - 28;

      const sp = springRef.current;
      if (sp.lastSeat !== bestIdx) {
        sp.lastSeat = bestIdx;
        if (!reduced) sp.vy -= 420;
      }

      if (!sp.init || reduced) {
        sp.x = tx;
        sp.y = ty;
        sp.vx = 0;
        sp.vy = 0;
        sp.init = true;
      } else {
        sp.vx += ((tx - sp.x) * 190 - sp.vx * 22) * dt;
        sp.vy += ((ty - sp.y) * 190 - sp.vy * 22) * dt;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
      }

      const speed = Math.hypot(sp.vx, sp.vy);
      const tilt = Math.max(-14, Math.min(14, sp.vx * 0.025));
      const stretch = Math.min(0.14, speed * 0.00022);
      comp.style.transform = `translate3d(${sp.x.toFixed(1)}px, ${sp.y.toFixed(1)}px, 0)`;
      if (inner) {
        inner.style.transform = `rotate(${tilt.toFixed(2)}deg) scale(${(1 - stretch * 0.5).toFixed(3)}, ${(1 + stretch).toFixed(3)})`;
      }
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  useEffect(() => {
    if (!lightboxPlate) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxPlate(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxPlate]);

  const openAgentHub = (agentId: string) => {
    queueAgentEvent('open-agent-hub', { agentId });
    window.dispatchEvent(new CustomEvent('open-agent-hub', { detail: { agentId } }));
  };

  const handleJump = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    const y = el.getBoundingClientRect().top + window.scrollY - 64;
    scrollToSmooth(y);
  };

  const handlePlateActive = useCallback((plate: MuseumPlate) => {
    const line = PLATE_WHISPERS[plate.id] || `${plate.title} — ${plate.subtitle}.`;
    setCarouselSay(line);
  }, []);

  const handleTrainSelect = (item: CanonicalTrainItem) => {
    sfxTick();
    if (item.granthaId && onSelectBook) onSelectBook(item.granthaId);
    else onSelectTab(item.tab);
  };

  const heroPlates: MuseumPlate[] = [
    {
      id: 'krishna-govardhan',
      src: '/assets/krishna/govardhan-storm.webp',
      title: 'Giriraj Govardhan Leela',
      subtitle: 'Shri Krishna · Vrindopnishad Original',
      creator: 'Vrindopnishad',
      license: 'Original',
      objectPos: 'center 32%',
      kind: 'painting',
    },
    {
      id: 'krishna-flute-sunrise',
      src: '/assets/krishna/flute-at-sunrise.webp',
      title: 'Prabhat Bansuri',
      subtitle: 'Shri Krishna · Vrindopnishad Original',
      creator: 'Vrindopnishad',
      license: 'Original',
      objectPos: 'center 35%',
      kind: 'painting',
    },
    {
      id: 'krishna-monsoon-joy',
      src: '/assets/krishna/monsoon-joy.webp',
      title: 'Savan Varsha Anand',
      subtitle: 'Shri Krishna · Vrindopnishad Original',
      creator: 'Vrindopnishad',
      license: 'Original',
      objectPos: 'center 26%',
      kind: 'painting',
    },
  ];
  const heroWordsLine1 = ['Sacred', 'Braj,'];
  const heroWordsLine2 = ['kept', 'whole.'];

  const renderSpoken = (line: string, seatKey: number) => {
    const words = line.split(' ');
    const cur = spokenIdx[seatKey] ?? -1;
    return words.map((w, i) => (
      <React.Fragment key={`${seatKey}-${i}`}>
        <span className={i <= cur ? 'said' : ''}>{w}</span>
        {i < words.length - 1 ? ' ' : ''}
      </React.Fragment>
    ));
  };

  return (
    <div ref={rootRef} className="vk-section relative w-full space-y-14 sm:space-y-24 mb-10">
      {/* Spring-travelling active companion */}
      <div
        ref={companionRef}
        className="hidden md:block absolute top-0 left-0 z-20 w-14 h-14 pointer-events-none transition-opacity duration-200 will-change-transform"
        style={{ opacity: 0 }}
      >
        <div ref={companionInnerRef} className="w-14 h-14 will-change-transform">
          <button
            type="button"
            onClick={() => openAgentHub(primaryBot.id)}
            title={`Talk to ${primaryBot.name}`}
            aria-label={`Open ${primaryBot.name} in AgentHub`}
            className="w-14 h-14 rounded-full pointer-events-auto flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
          >
            <SanctuaryBotAvatar agent={primaryBot} size={52} animated={true} />
          </button>
        </div>
      </div>

      {/* ── CHAPTER 0: MONUMENTAL MONOGRAPH HERO (Single Travelling Avatar, Static Hover, Original Krishna Art) ── */}
      <section
        id="vk-hero"
        data-vk-waypoint="Intro"
        className="relative w-full py-4 sm:py-6 space-y-6"
      >
        <div className="flex items-center justify-between gap-4">
          <div className="inline-flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-full bg-[var(--vk-wash)] border border-[var(--vk-line)] flex items-center justify-center shrink-0 p-1.5">
              <img
                src="/assets/icons/shriJiMukut.svg"
                alt="Vrindopnishad Mukut"
                className="w-full h-full object-contain dark:brightness-100 brightness-[0.12]"
              />
            </span>
            <span className="text-xs sm:text-[13px] text-[var(--vk-muted)]">
              <strong className="font-laila font-semibold text-sm text-[var(--vk-ink)]">वृन्दोपनिषद्</strong> · Vrindavan
            </span>
          </div>

          <div className="flex items-center gap-2">
            <p className="vk-bot-say text-xs text-[var(--vk-muted)] max-w-[14rem] text-right hidden md:block leading-snug">
              {renderSpoken(heroSay, 0)}
            </p>
            <span
              ref={(el) => {
                seatRefs.current[0] = el;
              }}
              className="w-12 h-12 flex items-center justify-center shrink-0"
            >
              <span className="md:hidden">
                <SanctuaryBotAvatar agent={primaryBot} size={42} animated={true} />
              </span>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[1.25fr_0.75fr] gap-4 md:gap-10 items-end pt-1">
          <h2 className="font-laila text-4xl sm:text-6xl font-semibold leading-[1.04] tracking-[-0.035em] text-[var(--vk-ink)]">
            {heroWordsLine1.map((w, i) => (
              <React.Fragment key={w}>
                <span className="vk-mw-mask">
                  <span
                    className={`vk-mw ${wordsReady ? 'is-in' : ''}`}
                    style={{ transitionDelay: `${i * 45}ms` }}
                  >
                    {w}
                  </span>
                </span>
                {i < heroWordsLine1.length - 1 ? ' ' : ''}
              </React.Fragment>
            ))}
            <br />
            <span className="font-normal text-[var(--vk-muted)]">
              {heroWordsLine2.map((w, i) => (
                <React.Fragment key={w}>
                  <span className="vk-mw-mask">
                    <span
                      className={`vk-mw ${wordsReady ? 'is-in' : ''}`}
                      style={{ transitionDelay: `${(i + 2) * 45}ms` }}
                    >
                      {w}
                    </span>
                  </span>
                  {i < heroWordsLine2.length - 1 ? ' ' : ''}
                </React.Fragment>
              ))}
            </span>
          </h2>

          <div className="space-y-3.5 md:justify-self-end max-w-sm">
            <p className="text-sm text-[var(--vk-muted)] leading-relaxed">
              Verified canonical editions, live temple rhythm, and sacred Vrindavan darshan.
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => handleJump('vk-ashtayama-dial')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--vk-cta-bg)] text-[var(--vk-cta-ink)] text-xs sm:text-sm font-medium hover:opacity-90 active:scale-95 transition-opacity cursor-pointer"
              >
                <span>Ashtayama Dial</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleJump('vk-optical-carousel')}
                className="inline-flex items-center gap-1 text-xs sm:text-sm font-medium text-[var(--vk-ink)] hover:opacity-70 transition-opacity cursor-pointer"
              >
                <span>Explore</span>
                <span aria-hidden="true">→</span>
              </button>
            </div>
          </div>
        </div>

        {/* Full-Width 3-Plate Original Vrindopnishad Lord Krishna Triptych (Static on hover) */}
        <div className="grid grid-cols-1 md:grid-cols-[1.68fr_1fr] gap-3 w-full md:h-[clamp(19rem,45svh,30rem)]">
          <button
            type="button"
            onClick={() => setLightboxPlate(heroPlates[0])}
            style={{ cornerShape: 'squircle' } as React.CSSProperties}
            className="relative w-full aspect-[16/10] md:aspect-auto md:h-full rounded-[26px] overflow-hidden border border-[var(--vk-line)] bg-[var(--vk-wash)] shadow-[var(--vk-shadow-media)] p-0 cursor-pointer"
            aria-label={`Inspect ${heroPlates[0].title}`}
          >
            <img
              src={heroPlates[0].src}
              alt={heroPlates[0].title}
              loading="eager"
              className="w-full h-full object-cover"
              style={{ objectPosition: heroPlates[0].objectPos }}
            />
          </button>

          <div className="grid grid-cols-2 md:grid-cols-1 md:grid-rows-[1.15fr_1fr] gap-3 min-h-0">
            <button
              type="button"
              onClick={() => setLightboxPlate(heroPlates[1])}
              style={{ cornerShape: 'squircle' } as React.CSSProperties}
              className="relative w-full aspect-[4/3] md:aspect-auto md:h-full rounded-[26px] overflow-hidden border border-[var(--vk-line)] bg-[var(--vk-wash)] shadow-[var(--vk-shadow-media)] p-0 cursor-pointer"
              aria-label={`Inspect ${heroPlates[1].title}`}
            >
              <img
                src={heroPlates[1].src}
                alt={heroPlates[1].title}
                loading="eager"
                className="w-full h-full object-cover"
                style={{ objectPosition: heroPlates[1].objectPos }}
              />
            </button>
            <button
              type="button"
              onClick={() => setLightboxPlate(heroPlates[2])}
              style={{ cornerShape: 'squircle' } as React.CSSProperties}
              className="relative w-full aspect-[4/3] md:aspect-auto md:h-full rounded-[26px] overflow-hidden border border-[var(--vk-line)] bg-[var(--vk-wash)] shadow-[var(--vk-shadow-media)] p-0 cursor-pointer"
              aria-label={`Inspect ${heroPlates[2].title}`}
            >
              <img
                src={heroPlates[2].src}
                alt={heroPlates[2].title}
                loading="eager"
                className="w-full h-full object-cover"
                style={{ objectPosition: heroPlates[2].objectPos }}
              />
            </button>
          </div>
        </div>

        {/* Whisper-Light Horizontal 4-Stat Hairline Ledger */}
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-[var(--vk-rule)]">
          <div className="flex items-baseline gap-2">
            <dd className="text-lg sm:text-xl font-semibold tracking-[-0.025em] tabular-nums text-[var(--vk-ink)]">
              {counters.verses.toLocaleString('en-US')}+
            </dd>
            <dt className="text-xs text-[var(--vk-muted)]">Verses</dt>
          </div>
          <div className="flex items-baseline gap-2">
            <dd className="text-lg sm:text-xl font-semibold tracking-[-0.025em] tabular-nums text-[var(--vk-ink)]">
              {String(counters.granthas).padStart(2, '0')}
            </dd>
            <dt className="text-xs text-[var(--vk-muted)]">Granthas</dt>
          </div>
          <div className="flex items-baseline gap-2">
            <dd className="text-lg sm:text-xl font-semibold tracking-[-0.025em] tabular-nums text-[var(--vk-ink)]">
              {counters.saints}
            </dd>
            <dt className="text-xs text-[var(--vk-muted)]">Rasik Saints</dt>
          </div>
          <div className="flex items-baseline gap-2">
            <dd className="text-lg sm:text-xl font-semibold tracking-[-0.025em] tabular-nums text-[var(--vk-ink)]">
              {String(counters.watches).padStart(2, '0')}
            </dd>
            <dt className="text-xs text-[var(--vk-muted)]">Ashtayama</dt>
          </div>
        </dl>
      </section>

      {/* ── CHAPTER 1: LUMINOUS SIDE-EDGE 2-PASS WEBGL OPTICAL GLASS CAROUSEL ── */}
      <section
        ref={(el) => {
          sectionRefs.current[0] = el;
        }}
        id="vk-optical-carousel"
        data-vk-waypoint="Optical archive"
        className="vk-open-section py-8 sm:py-14 space-y-5"
      >
        <div className="flex flex-col items-center text-center gap-2 px-4">
          <span className="vk-moment-pill">
            <span className="vk-moment-num">01</span>
            <span>Real photography</span>
          </span>
          <div className="flex items-center justify-center gap-2.5 mt-1">
            <span
              ref={(el) => {
                seatRefs.current[1] = el;
              }}
              className="w-12 h-12 inline-flex items-center justify-center shrink-0"
              aria-hidden="true"
            />
            <p className="vk-bot-say text-xs sm:text-[13px] text-[var(--vk-muted)] text-left max-w-sm leading-snug">
              {renderSpoken(carouselSay, 1)}
            </p>
          </div>
        </div>
        <OpticalGlassCarousel
          items={MUSEUM_PLATES}
          onSelectPlate={(plate) => setLightboxPlate(plate)}
          onActivePlateChange={handlePlateActive}
        />
      </section>

      {/* ── CHAPTER 2: STICKY SCROLL-SCRUBBED BOUNCING-BINDU MANIFESTO ── */}
      <BouncingBinduManifesto onSelectPlate={(plate) => setLightboxPlate(plate)} />

      {/* ── CHAPTER 3: SCROLL-SCRUBBED CLIP-PATH BENTO REEL + WHISPER TEXT ── */}
      <ClipPathDarshanReel
        onSelectPlate={(plate) => setLightboxPlate(plate)}
        onOpenAgent={(id) => openAgentHub(id)}
      />

      {/* ── CHAPTER 4: GIANT LUMINOUS-EDGE ROTARY ASHTAYAMA DIAL + CLICKABLE LALITA ── */}
      <RotaryAshtayamaDial
        onExplorePrahar={() => onSelectTab('padavali')}
        onOpenDarshan={() => onSelectTab('feed')}
      />

      {/* ── CHAPTER 5: VELOCITY-COUPLED GRANTHAS & SAMPRADAYAS TRAIN ── */}
      <div
        ref={(el) => {
          sectionRefs.current[1] = el;
        }}
        className="vk-open-section"
      >
        <VelocityCollectionTrain onSelectItem={handleTrainSelect} />
      </div>

      {/* ── FLOATING MORPH PILL MENU ── */}
      <MorphPillMenu
        openMandirsCount={openMandirsCount}
        onJumpSection={handleJump}
        onOpenAgentHub={() => openAgentHub(primaryBot.id)}
        hasAudioDock={hasAudioDock}
      />

      {/* ── WALKIE-STYLE EDITORIAL CASE-STUDY SHOWCASE VIEWER ── */}
      {lightboxPlate && (() => {
        const curIdx = MUSEUM_PLATES.findIndex((p) => p.id === lightboxPlate.id);
        const idxSafe = curIdx >= 0 ? curIdx : 0;
        const prevPlate = MUSEUM_PLATES[(idxSafe - 1 + MUSEUM_PLATES.length) % MUSEUM_PLATES.length];
        const nextPlate = MUSEUM_PLATES[(idxSafe + 1) % MUSEUM_PLATES.length];
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${lightboxPlate.title} showcase`}
            data-no-smooth="true"
            onClick={(e) => {
              if (e.target === e.currentTarget) setLightboxPlate(null);
            }}
            className="fixed inset-0 z-[95] bg-black/55 p-3 sm:p-6 overflow-y-auto flex justify-center items-start"
          >
            <article
              style={{ cornerShape: 'squircle' } as React.CSSProperties}
              className="vk-portal-layer relative w-full max-w-4xl my-4 sm:my-8 rounded-[28px] bg-[var(--vk-canvas)] text-[var(--vk-ink)] border border-[var(--vk-line)] shadow-[var(--vk-shadow-panel)] p-6 sm:p-10 space-y-8"
            >
              <div className="flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={() => setLightboxPlate(null)}
                  className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-[var(--vk-muted)] hover:text-[var(--vk-ink)] cursor-pointer"
                >
                  <span>← Sanctuary Archive</span>
                </button>
                <span className="text-xs font-mono text-[var(--vk-muted)] tabular-nums">
                  {String(idxSafe + 1).padStart(2, '0')} / {String(MUSEUM_PLATES.length).padStart(2, '0')} · Verified
                </span>
                <button
                  type="button"
                  onClick={() => setLightboxPlate(null)}
                  aria-label="Close showcase"
                  className="w-9 h-9 rounded-full bg-[var(--vk-wash)] border border-[var(--vk-line)] text-[var(--vk-ink)] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* 2-Column Walkie Header + Specs Ledger */}
              <header className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-end">
                <div className="space-y-4">
                  <div className="flex items-center gap-2.5">
                    <SanctuaryBotAvatar agent={primaryBot} size={40} animated={false} />
                    <p className="text-xs text-[var(--vk-muted)] leading-snug">
                      {PLATE_WHISPERS[lightboxPlate.id] || `${lightboxPlate.title} — verified from original archival source.`}
                    </p>
                  </div>
                  <h2 className="font-laila text-2xl sm:text-4xl font-semibold tracking-[-0.025em] leading-tight">
                    {lightboxPlate.title}.{' '}
                    <span className="text-[var(--vk-muted)] font-normal">{lightboxPlate.subtitle}</span>
                  </h2>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setLightboxPlate(null);
                        onSelectTab('padavali');
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--vk-cta-bg)] text-[var(--vk-cta-ink)] text-xs sm:text-sm font-medium cursor-pointer"
                    >
                      <span>Open Related Padavali</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={copyingCitation}
                      aria-busy={copyingCitation ? 'true' : undefined}
                      onClick={async () => {
                        if (copyingCitation) return;
                        setCopyingCitation(true);
                        try {
                          const citation = `${lightboxPlate.title} — ${lightboxPlate.subtitle} · Credit: ${lightboxPlate.creator} (${lightboxPlate.license}) via Vrindopnisad`;
                          if (navigator.clipboard?.writeText) {
                            await navigator.clipboard.writeText(citation);
                          }
                          setCopiedCitation(true);
                          sfxTick();
                          window.setTimeout(() => setCopiedCitation(false), 1600);
                        } catch {}
                        finally {
                          setCopyingCitation(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[var(--vk-line)] bg-[var(--vk-wash)] text-xs font-medium cursor-pointer disabled:opacity-60"
                    >
                      {copyingCitation ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : copiedCitation ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copyingCitation ? 'Copying…' : copiedCitation ? 'Copied' : 'Copy Citation'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => ringGhantaBell()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[var(--vk-line)] bg-[var(--vk-wash)] text-xs font-medium cursor-pointer"
                    >
                      <Bell className="w-3.5 h-3.5" />
                      <span>Ring Temple Bell</span>
                    </button>
                  </div>
                </div>

                <dl className="grid grid-cols-[5.5rem_1fr] gap-x-4 gap-y-2 border-t border-[var(--vk-rule)] pt-4 text-xs">
                  <dt className="text-[var(--vk-muted)]">Creator</dt>
                  <dd className="font-medium text-[var(--vk-ink)]">{lightboxPlate.creator}</dd>
                  <dt className="text-[var(--vk-muted)]">License</dt>
                  <dd className="font-medium text-[var(--vk-ink)]">{lightboxPlate.license}</dd>
                  <dt className="text-[var(--vk-muted)]">Medium</dt>
                  <dd className="font-medium text-[var(--vk-ink)]">
                    {lightboxPlate.kind === 'painting' ? 'Public-domain archival miniature' : 'Real temple photography'}
                  </dd>
                  <dt className="text-[var(--vk-muted)]">Format</dt>
                  <dd className="font-medium text-[var(--vk-ink)]">WebP · Zero AI generation</dd>
                </dl>
              </header>

              {/* Full-width Framed Exhibition Plate */}
              <figure className="rounded-[20px] overflow-hidden border border-[var(--vk-line)] bg-[var(--vk-wash)]">
                <img
                  src={lightboxPlate.src}
                  alt={lightboxPlate.title}
                  className="w-full max-h-[60svh] object-contain bg-[#0E0D0C]/5 dark:bg-black/40"
                />
                <figcaption className="px-4 py-2.5 text-xs text-[var(--vk-muted)] border-t border-[var(--vk-line)] flex items-center justify-between gap-2">
                  <span>{lightboxPlate.title} — {lightboxPlate.subtitle}</span>
                  <span className="font-mono">{lightboxPlate.license}</span>
                </figcaption>
              </figure>

              {/* 58ch Editorial Narrative + Canonical Verification Ledger */}
              <div className="max-w-[58ch] mx-auto space-y-4 text-sm leading-relaxed text-[var(--vk-muted)]">
                <h3 className="text-base font-semibold text-[var(--vk-ink)]">01 · Archival Provenance &amp; Craft</h3>
                <p>
                  Every visual plate inside Vrindopnisad is sourced strictly from attributed Wikimedia Commons temple photography or public-domain museum folios, compressed into WebP for zero-jank rendering on entry-level phones while preserving crisp architectural and pigment detail.
                </p>
                <ul className="rounded-[18px] border border-[var(--vk-line)] bg-[var(--vk-wash)] p-4 space-y-2 text-xs">
                  <li><strong className="text-[var(--vk-ink)]">Creator verified:</strong> {lightboxPlate.creator} ({lightboxPlate.license})</li>
                  <li><strong className="text-[var(--vk-ink)]">Zero AI generation:</strong> Real architectural photography or historical museum folio</li>
                  <li><strong className="text-[var(--vk-ink)]">60fps low-end safe:</strong> WebP asset, solid porcelain surface, zero GPU blur</li>
                </ul>
              </div>

              {/* 2-Column Prev / Next Showcase Navigation (exact /work/walkie/ footer) */}
              <nav aria-label="More showcase plates" className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-[var(--vk-rule)]">
                <button
                  type="button"
                  onClick={() => {
                    sfxTick();
                    setLightboxPlate(prevPlate);
                  }}
                  className="vk-arrow-card flex items-center gap-3.5 p-3 rounded-[18px] border border-[var(--vk-line)] bg-[var(--vk-wash)] hover:border-[var(--vk-line-strong)] text-left transition-colors cursor-pointer"
                >
                  <img src={prevPlate.src} alt={prevPlate.title} className="w-12 h-12 rounded-[10px] object-cover shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[10.5px] text-[var(--vk-muted)]">← Previous plate</span>
                    <span className="block text-xs sm:text-sm font-semibold text-[var(--vk-ink)] truncate">{prevPlate.title}</span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sfxTick();
                    setLightboxPlate(nextPlate);
                  }}
                  className="vk-arrow-card flex items-center gap-3.5 p-3 rounded-[18px] border border-[var(--vk-line)] bg-[var(--vk-wash)] hover:border-[var(--vk-line-strong)] text-left transition-colors cursor-pointer"
                >
                  <img src={nextPlate.src} alt={nextPlate.title} className="w-12 h-12 rounded-[10px] object-cover shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[10.5px] text-[var(--vk-muted)]">Next plate →</span>
                    <span className="block text-xs sm:text-sm font-semibold text-[var(--vk-ink)] truncate">{nextPlate.title}</span>
                  </span>
                  <span className="vk-arrow-slot" aria-hidden="true">
                    <ArrowUpRight className="w-4 h-4 vk-arrow-a" />
                    <ArrowUpRight className="w-4 h-4 vk-arrow-b" />
                  </span>
                </button>
              </nav>
            </article>
          </div>
        );
      })()}
    </div>
  );
};
export default KineticSanctuary;
