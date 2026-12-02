import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Home, BookOpen, Feather, Award, Users } from 'lucide-react';
import { useKeyboardOpen } from '../../hooks/useKeyboardOpen';

export type NavTab =
  | 'smaran'
  | 'granthas'
  | 'padavali'
  | 'milestones'
  | 'feed'
  | 'stories'
  | 'biographies'
  | 'places'
  | 'rituals';

interface FloatingNavbarProps {
  activeTab: NavTab;
  activeSpecialView?: string | null;
  onSelectTab: (tab: NavTab) => void;
  onOpenFab: () => void;
  isPlayingAudio: boolean;
  isVisible?: boolean;
}

/**
 * Authentic Braj Devotional Icon: Krishna's Sacred Flute (मुरली / वेणु)
 */
export const SacredFluteIcon: React.FC<{ className?: string; size?: number }> = ({
  className = '',
  size = 24,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M5 18.5C3.8 20 3.2 21.2 3.8 22C4.5 22 5.2 20.8 5.5 19.2"
      stroke="#D4A359"
      strokeWidth="1.2"
      strokeLinecap="round"
    />
    <circle cx="3.8" cy="22" r="1" fill="#F59E0B" />
    <circle cx="5" cy="20.5" r="0.75" fill="#FEF3C7" />
    <line
      x1="4.5"
      y1="18.5"
      x2="17.5"
      y2="5.5"
      stroke="#FDE68A"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
    <line x1="4.5" y1="18.5" x2="6" y2="17" stroke="#D97706" strokeWidth="2.8" strokeLinecap="round" />
    <line x1="16" y1="7" x2="17.5" y2="5.5" stroke="#D97706" strokeWidth="2.8" strokeLinecap="round" />
    <line x1="10" y1="13" x2="10.8" y2="12.2" stroke="#D97706" strokeWidth="2.6" />
    <circle cx="7.5" cy="15.5" r="0.75" fill="#18181B" />
    <circle cx="9.5" cy="13.5" r="0.75" fill="#18181B" />
    <circle cx="11.5" cy="11.5" r="0.75" fill="#18181B" />
    <circle cx="13.5" cy="9.5" r="0.75" fill="#18181B" />
    <circle cx="15.5" cy="7.5" r="0.75" fill="#18181B" />
    <path
      d="M17 6C16.8 2.8 19.2 1.5 21.2 2.5C22.5 3.8 21.8 6.5 17.5 6.8Z"
      fill="#047857"
      fillOpacity="0.9"
      stroke="#F59E0B"
      strokeWidth="0.8"
      strokeLinejoin="round"
    />
    <path
      d="M18 5.2C18.2 3.6 19.8 3 20.5 3.8C21 4.5 20.2 5.8 18.5 5.6Z"
      fill="#38BDF8"
    />
    <circle cx="19.4" cy="4.2" r="0.9" fill="#18181B" />
    <circle cx="19.4" cy="4.2" r="0.4" fill="#F59E0B" />
    <path
      d="M11 4.5C12.5 3.5 14.5 3.8 15.5 4.8"
      stroke="#F59E0B"
      strokeWidth="1"
      strokeLinecap="round"
      opacity="0.85"
    />
  </svg>
);

const TABS = [
  { id: 'smaran' as NavTab, label: 'Sadhana', title: 'Home · साधना स्मरण', icon: Home },
  { id: 'granthas' as NavTab, label: 'Epics', title: 'Sanatan Epics · महाग्रंथ', icon: BookOpen },
  { id: 'padavali' as NavTab, label: 'Padavali', title: 'Rasik Padavali · वाणी', icon: Feather },
  { id: 'feed' as NavTab, label: 'Darshan', title: 'Darshan Feed · दर्शन', icon: Users },
  { id: 'milestones' as NavTab, label: 'Streaks', title: 'Sadhana Streaks · नियम', icon: Award },
];

export const FloatingNavbar: React.FC<FloatingNavbarProps> = ({
  activeTab,
  activeSpecialView = null,
  onSelectTab,
  onOpenFab,
  isPlayingAudio,
  isVisible = true,
}) => {
  const resolvedBottomTab: NavTab | null =
    activeSpecialView === 'ragas' || activeSpecialView === 'themes' || activeSpecialView === 'pad-page'
      ? 'padavali'
      : activeSpecialView
        ? null
        : TABS.some((t) => t.id === activeTab)
          ? activeTab
          : null;

  const activeIndex = resolvedBottomTab ? TABS.findIndex((t) => t.id === resolvedBottomTab) : -1;
  const hasActivePill = activeIndex >= 0;

  const trackRef = useRef<HTMLDivElement | null>(null);
  const [sliderGeom, setSliderGeom] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 74,
    ready: false,
  });

  const computeTargetGeometry = () => {
    const track = trackRef.current;
    if (!track || activeIndex < 0) return null;
    const trackWidth = track.clientWidth;
    if (!trackWidth) return null;
    const restWidth = typeof window !== 'undefined' && window.innerWidth >= 375 ? 44 : 40;
    const gap = 4; // gap-1
    const activeWidth = Math.max(70, trackWidth - (TABS.length - 1) * restWidth - (TABS.length - 1) * gap);
    const activeLeft = activeIndex * (restWidth + gap);
    return { left: activeLeft, width: activeWidth };
  };

  useLayoutEffect(() => {
    if (activeIndex < 0) return;
    const nextGeom = computeTargetGeometry();
    if (nextGeom) {
      setSliderGeom({ ...nextGeom, ready: true });
    }
  }, [activeIndex]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      const nextGeom = computeTargetGeometry();
      if (nextGeom) {
        setSliderGeom((prev) =>
          prev.left === nextGeom.left && prev.width === nextGeom.width && prev.ready
            ? prev
            : { ...nextGeom, ready: true }
        );
      }
    });
    ro.observe(track);
    return () => ro.disconnect();
  }, [activeIndex]);

  const isKeyboardOpen = useKeyboardOpen();
  const effectiveVisible = isVisible && !isKeyboardOpen;

  return (
    // Minimal icon-only mobile dock (< md): clean matte #FEF08A sliding cylindrical pill + hides when keyboard opens
    <div
      style={{
        transform: effectiveVisible ? 'translate3d(0, 0, 0)' : 'translate3d(0, calc(100% + 24px), 0)',
        transition: effectiveVisible
          ? 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1), opacity 240ms ease'
          : 'transform 220ms cubic-bezier(0.4, 0, 0.2, 1), opacity 180ms ease',
      }}
      className={`md:hidden fixed bottom-2.5 min-[380px]:bottom-3.5 left-0 right-0 z-40 flex items-center justify-center px-3 max-w-md w-full mx-auto pointer-events-none box-border will-change-transform ${
        effectiveVisible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      {/* Concentric floating dock: true cylindrical rounded-full caps + soft circular seats + flat matte #FEF08A sliding cylinder */}
      <nav
        aria-label="Mobile Navigation"
        className={`relative w-full max-w-[336px] h-[56px] rounded-full bg-white border border-neutral-900/[0.06] shadow-[0_8px_28px_rgba(24,24,27,0.10),0_2px_6px_rgba(0,0,0,0.03)] flex items-center p-[6px] gap-1.5 box-border transform-gpu touch-manipulation select-none ${
          effectiveVisible ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      >
        <div ref={trackRef} dir="ltr" className="relative flex-1 min-w-0 h-full flex items-center justify-between gap-1">
          {/* Layer 1 (z-[5]): True cylindrical flat matte sliding pill (zero squircle flattening) */}
          <div
            data-testid="floating-nav-slider"
            aria-hidden="true"
            className="absolute top-0 bottom-0 left-0 z-[5] rounded-full bg-[#FEF08A] pointer-events-none will-change-transform"
            style={{
              width: `${sliderGeom.width}px`,
              opacity: hasActivePill && sliderGeom.ready ? 1 : 0,
              transform: `translate3d(${sliderGeom.left}px, 0, 0)`,
              transition:
                'transform 320ms cubic-bezier(0.22, 1, 0.36, 1), width 320ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease',
            }}
          />

          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = resolvedBottomTab === tab.id;

            return (
              <button
                key={tab.id}
                type="button"
                aria-label={tab.label}
                aria-current={isActive ? 'page' : undefined}
                title={tab.title}
                onPointerDown={() => {
                  if (resolvedBottomTab !== tab.id || activeSpecialView) {
                    onSelectTab(tab.id);
                  }
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (resolvedBottomTab !== tab.id || activeSpecialView) {
                    onSelectTab(tab.id);
                  }
                }}
                className={`relative border-0 h-[44px] rounded-full flex items-center justify-center transition-[flex-grow,width] duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer touch-manipulation select-none active:scale-95 ${
                  isActive
                    ? 'flex-1 min-w-[70px]'
                    : hasActivePill
                      ? 'w-[40px] min-[375px]:w-[44px] shrink-0'
                      : 'flex-1'
                }`}
              >
                {/* Layer 0 (z-0): Soft warm circular disc distinguishes every section clearly at rest */}
                <span
                  aria-hidden="true"
                  className="absolute inset-0 z-0 rounded-full bg-[#FAF6EE] pointer-events-none"
                />
                <Icon
                  className={`relative z-10 shrink-0 transition-colors duration-200 ${
                    isActive
                      ? 'w-5 h-5 stroke-[2.3] text-[#92400E]'
                      : 'w-[18px] h-[18px] stroke-[2] text-[#71717A]'
                  }`}
                />
              </button>
            );
          })}
        </div>

        {/* Flush Circular Sacred Shravan / Audio Trigger */}
        <button
          type="button"
          onClick={onOpenFab}
          aria-label="Open Sacred Audio Player"
          title="Open Sacred Audio Player"
          className={`relative z-10 w-[44px] h-[44px] rounded-full shrink-0 flex items-center justify-center text-[#78350F] transition-colors active:scale-95 cursor-pointer ${
            isPlayingAudio
              ? 'bg-[#1C140D] text-[#FEF08A]'
              : 'bg-[#FAF6EE] hover:bg-[#FEF08A]'
          }`}
        >
          <SacredFluteIcon className="w-[19px] h-[19px] shrink-0" />
        </button>
      </nav>
    </div>
  );
};
