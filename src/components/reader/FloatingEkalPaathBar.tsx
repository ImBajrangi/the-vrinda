import React from 'react';
import { BookOpen, ChevronLeft, ChevronRight } from 'lucide-react';

export interface FloatingEkalPaathBarProps {
  /** Switch directly from single-pad Ekal Paath into Continuous Stream (Akhand Paath) */
  onSwitchToContinuous: () => void;
  hasPrev?: boolean;
  hasNext?: boolean;
  prevHref?: string;
  nextHref?: string;
  onPrev?: () => void;
  onNext?: () => void;
  /** Mirrors Mobile FloatingNavbar visibility so mobile thumb dock clears bottom navigation cleanly */
  isChromeVisible?: boolean;
  /** When the mini/expanded FloatingAudioPlayer occupies mobile bottom space, keep inline on mobile */
  isAudioDockOpen?: boolean;
}

/**
 * Sticky floating bottom Ekal Paath dock:
 * - Mobile (< md): Concentric pill [Prev | अखंड पाठ · Continuous | Next] synced with bottom navbar glide.
 * - Desktop (>= md): Focused obsidian-and-gold "संपूर्ण ग्रंथ अखंड पाठ (Continuous Reading) में पढ़ें" capsule.
 */
export const FloatingEkalPaathBar: React.FC<FloatingEkalPaathBarProps> = ({
  onSwitchToContinuous,
  hasPrev = false,
  hasNext = false,
  prevHref,
  nextHref,
  onPrev,
  onNext,
  isChromeVisible: _isChromeVisible = true,
  isAudioDockOpen = false,
}) => {
  // Sticky bottom clearance: sits 6px clear above mobile FloatingNavbar (70px), lifting to 140px when audio dock is open, and naturally parks at end of Pad container
  const stickyBottomClass = isAudioDockOpen
    ? 'bottom-[calc(8.75rem+env(safe-area-inset-bottom,0px))]'
    : 'bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))]';

  const handleLinkClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    handler?: () => void,
    disabled?: boolean
  ) => {
    if (disabled) {
      e.preventDefault();
      return;
    }
    if (handler && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
      e.preventDefault();
      handler();
    }
  };

  const renderThumbNav = (direction: 'prev' | 'next') => {
    const isPrev = direction === 'prev';
    const enabled = isPrev ? hasPrev : hasNext;
    const href = isPrev ? prevHref : nextHref;
    const handler = isPrev ? onPrev : onNext;
    const label = isPrev ? 'पिछला पद' : 'अगला पद';
    const Icon = isPrev ? ChevronLeft : ChevronRight;
    const baseClasses =
      'w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-colors';
    const stateClasses = enabled
      ? 'bg-[#FAF6EE] dark:bg-[#2E251C] hover:bg-[#EFE7D8] text-[#443528] dark:text-[#FEF08A] cursor-pointer active:scale-95'
      : 'opacity-30 text-[#64748B] cursor-not-allowed pointer-events-none';

    if (enabled && href) {
      return (
        <a
          href={href}
          onClick={(e) => handleLinkClick(e, handler, !enabled)}
          aria-label={label}
          title={label}
          className={`${baseClasses} ${stateClasses} no-underline`}
        >
          <Icon className="w-4 h-4" />
        </a>
      );
    }

    return (
      <button
        type="button"
        disabled={!enabled}
        onClick={enabled ? handler : undefined}
        aria-label={label}
        title={label}
        className={`${baseClasses} ${stateClasses}`}
      >
        <Icon className="w-4 h-4" />
      </button>
    );
  };

  const hasStepNav = Boolean(onPrev || onNext || prevHref || nextHref);

  return (
    <div
      className={`sticky ${stickyBottomClass} md:bottom-6 z-20 flex justify-center pointer-events-none pt-3 pb-1 transition-[bottom] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)]`}
    >
      {/* Mobile (< md): Relative sticky floating thumb dock cleanly above bottom nav */}
      <div
        className="md:hidden pointer-events-auto inline-flex items-center p-1 gap-1 rounded-full bg-[#FFFDF9] dark:bg-[#191410] border border-amber-900/12 dark:border-[#3A3024] shadow-[0_8px_24px_rgba(24,24,27,0.12)] dark:shadow-[0_10px_28px_rgba(0,0,0,0.45)] max-w-[calc(100vw-24px)]"
      >
        {hasStepNav && renderThumbNav('prev')}

        <button
          type="button"
          onClick={onSwitchToContinuous}
          aria-label="संपूर्ण ग्रंथ अखंड पाठ (Continuous Reading) में पढ़ें"
          className="h-10 px-4 rounded-full bg-[#FEF08A] hover:bg-[#FDE047] active:scale-[0.98] text-[#422006] vrind-on-gold font-bold text-xs font-serif flex items-center gap-1.5 cursor-pointer transition-colors min-w-0 shadow-[0_1px_4px_rgba(202,138,4,0.18)]"
        >
          <BookOpen className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate whitespace-nowrap">
            अखंड पाठ{' '}
            <span className="font-sans font-semibold text-[11px] opacity-85 max-[340px]:hidden">
              · Continuous
            </span>
          </span>
        </button>

        {hasStepNav && renderThumbNav('next')}
      </div>

      {/* Desktop (>= md): Crisp regal floating Continuous Reading capsule */}
      <button
        type="button"
        onClick={onSwitchToContinuous}
        aria-label="संपूर्ण ग्रंथ अखंड पाठ (Continuous Reading) में पढ़ें"
        title="सभी पदों को एक साथ अखंड पाठ (Continuous Stream) में पढ़ें"
        className="hidden md:inline-flex pointer-events-auto items-center gap-2 px-5 py-2.5 rounded-full bg-[#1C140D] hover:bg-[#2F2217] text-[#FEF08A] border border-amber-300/40 ring-1 ring-amber-200/15 shadow-[0_12px_32px_rgba(0,0,0,0.3)] text-xs font-serif font-bold transition-colors cursor-pointer max-w-full"
      >
        <BookOpen className="w-4 h-4 shrink-0" />
        <span className="truncate">संपूर्ण ग्रंथ अखंड पाठ (Continuous Reading) में पढ़ें</span>
        <ChevronRight className="w-4 h-4 shrink-0" />
      </button>
    </div>
  );
};
