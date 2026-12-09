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
  isChromeVisible = true,
  isAudioDockOpen = false,
}) => {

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
      ? 'bg-[#FAF6EE] dark:bg-[#2E251C] hover:bg-[#EFE7D8] dark:hover:bg-[#3A2E23] text-[#443528] dark:text-[#FEF08A] cursor-pointer active:scale-95'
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
  const mobileBottomClass = isAudioDockOpen
    ? 'bottom-[136px]'
    : isChromeVisible
      ? 'bottom-[76px]'
      : 'bottom-3';

  return (
    <div
      data-testid="ekal-paath-continuity-bar"
      className={`sticky md:relative ${mobileBottomClass} md:bottom-auto z-30 flex justify-center mt-6 mb-2 pointer-events-none transition-[bottom] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]`}
    >
      {/* Mobile (< md): Floating sticky thumb dock clearing bottom FloatingNavbar / Audio Player cleanly */}
      <div
        className="md:hidden pointer-events-auto inline-flex items-center p-1 gap-1 rounded-full bg-[#FFFDF9] dark:bg-[#191410] border border-amber-900/12 dark:border-[#3A3024] max-w-[calc(100vw-24px)]"
      >
        {hasStepNav && renderThumbNav('prev')}

        <button
          type="button"
          onClick={onSwitchToContinuous}
          aria-label="संपूर्ण ग्रंथ अखंड पाठ (Continuous Reading) में पढ़ें"
          className="h-10 px-4 rounded-full bg-[#FEF08A] hover:bg-[#FDE047] active:scale-[0.98] text-[#422006] vrind-on-gold font-bold text-xs font-serif flex items-center gap-1.5 cursor-pointer transition-colors min-w-0"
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

      {/* Desktop (>= md): Clean relative Continuous Reading capsule positioned below verses */}
      <button
        type="button"
        onClick={onSwitchToContinuous}
        aria-label="संपूर्ण ग्रंथ अखंड पाठ (Continuous Reading) में पढ़ें"
        title="सभी पदों को एक साथ अखंड पाठ (Continuous Stream) में पढ़ें"
        className="hidden md:inline-flex pointer-events-auto items-center gap-2 px-5 py-2.5 rounded-full bg-[#1C140D] hover:bg-[#2F2217] text-[#FEF08A] border border-amber-300/40 ring-1 ring-amber-200/15 text-xs font-serif font-bold transition-colors cursor-pointer max-w-full"
      >
        <BookOpen className="w-4 h-4 shrink-0" />
        <span className="truncate">संपूर्ण ग्रंथ अखंड पाठ (Continuous Reading) में पढ़ें</span>
        <ChevronRight className="w-4 h-4 shrink-0" />
      </button>
    </div>
  );
};
