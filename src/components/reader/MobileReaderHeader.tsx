import React from 'react';
import { ArrowLeft, ChevronDown, BookOpen, ALargeSmall } from 'lucide-react';

interface MobileReaderHeaderProps {
  /** Title of current scripture / epic, e.g. "श्री हित चौरासी" */
  scriptureTitle: string;
  /** Sub-title / chapter / verse label, e.g. "पद ५" or "सुन्दरकाण्ड" */
  chapterTitle?: string;
  /** Compact progress label (e.g. "1 / 89") shown in a calm sunlit gold pill */
  progressLabel?: string;
  /** Callback when user taps title pill to open scripture/chapter selector */
  onOpenSelector: () => void;
  /** Optional back button callback */
  onBack?: () => void;
  /** Typography / Appearance drawer toggle */
  onToggleAppearance?: () => void;
  isAppearanceOpen?: boolean;
  /** Legacy unused props kept optional for drop-in call compatibility */
  isPlayingAudio?: boolean;
  onToggleAudio?: () => void;
  hasAudio?: boolean;
  onOpenSearch?: () => void;
  /** Make header stick calmly at top of viewport while scrolling deep chapters */
  sticky?: boolean;
  /** Whether the header should be visible */
  isVisible?: boolean;
  /** Optional secondary bar (e.g. verse scrubber) stacked cleanly inside the same floating sticky layer */
  bottomSlot?: React.ReactNode;
  /** Optional contextual popover drawer (Appearance or Word Study) anchored cleanly below the sticky bars without scrolling */
  drawerSlot?: React.ReactNode;
}

/**
 * Unified Mobile Reader Header Bar (< md).
 * Zero duplicate Search/Audio buttons (already present in top DynamicNotchNavbar),
 * zero duplicate scripture/chapter titles, and optional sticky pinning with verse counter.
 */
export const MobileReaderHeader: React.FC<MobileReaderHeaderProps> = ({
  scriptureTitle,
  chapterTitle,
  progressLabel,
  onOpenSelector,
  onBack,
  onToggleAppearance,
  isAppearanceOpen = false,
  sticky = false,
  isVisible = true,
  bottomSlot,
  drawerSlot,
}) => {
  const showChapter = Boolean(
    chapterTitle && chapterTitle.trim() !== '' && chapterTitle.trim() !== scriptureTitle.trim()
  );

  return (
    <div
      data-nosnippet="true"
      style={
        sticky
          ? {
              transform: isVisible ? 'translate3d(0, 0, 0)' : 'translate3d(0, -56px, 0)',
              transition: 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)',
            }
          : undefined
      }
      className={`md:hidden ${
        sticky
          ? 'sticky top-[56px] z-[35] pt-2 pb-2.5 -mx-3 px-3 mb-2 vrind-sticky-veil pointer-events-none will-change-transform'
          : 'relative z-20 mb-3'
      } w-auto select-none`}
    >
      <div className="pointer-events-auto w-full h-11 rounded-full bg-[#FFFDF9] dark:bg-[#191410] border border-amber-900/[0.12] dark:border-[#3A3024] p-1.5 flex items-center gap-1">
        {/* Left: Back button when inside focused shloka / sub-view */}
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="w-8 h-8 rounded-full flex items-center justify-center text-stone-700 dark:text-[#D6CEC2] hover:bg-[#F4EDE0]/75 dark:hover:bg-[#241D15] hover:text-stone-900 dark:hover:text-[#F4EFE6] active:bg-[#EBE1CE] active:scale-95 transition-colors cursor-pointer shrink-0 touch-manipulation"
            title="पीछे जाएँ (Back)"
            aria-label="Back"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
        )}

        {/* Center: Unified Borderless Scripture & Chapter Switcher */}
        <button
          type="button"
          onClick={onOpenSelector}
          className="flex-1 min-w-0 h-8 px-2.5 rounded-full hover:bg-[#F4EDE0]/65 dark:hover:bg-[#241D15] active:bg-[#EBE1CE]/80 flex items-center justify-start min-[360px]:justify-center gap-1.5 transition-colors cursor-pointer select-none overflow-hidden touch-manipulation"
          title="ग्रंथ व पद/अध्याय सूची खोलें"
        >
          <BookOpen className="w-3.5 h-3.5 text-amber-800/90 dark:text-[#FACC15] shrink-0" />
          <span className="font-serif font-bold text-xs text-stone-900 dark:text-[#F4EFE6] truncate shrink min-w-0">
            {scriptureTitle}
          </span>
          {showChapter && (
            <span className="inline-flex items-center gap-1 min-w-0 shrink overflow-hidden">
              <span className="text-[10px] text-amber-700/60 dark:text-amber-400/50 font-serif shrink-0" aria-hidden="true">•</span>
              <span className="font-serif text-xs text-amber-900 dark:text-[#FDE68A] font-semibold truncate min-w-0">
                {chapterTitle}
              </span>
            </span>
          )}
          <span className="sr-only"> — Table of Contents and Chapter Selection</span>
          <ChevronDown className="w-3.5 h-3.5 text-amber-800/75 dark:text-[#FACC15] shrink-0 ml-auto min-[360px]:ml-0" />
        </button>

        {/* Optional Compact Progress Badge (e.g. 1/89) */}
        {progressLabel && (
          <span className="notranslate shrink-0 h-8 px-2.5 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold text-[11px] font-mono font-bold tabular-nums inline-flex items-center justify-center">
            {progressLabel}
          </span>
        )}

        {/* Right: Clean Hairline Divider + Crisp Typography Toggle Icon */}
        {onToggleAppearance && (
          <>
            <span className="w-px h-4 bg-amber-900/12 dark:bg-[#3A3024] mx-0.5 shrink-0" aria-hidden="true" />
            <button
              type="button"
              data-reader-toggle="appearance"
              onClick={onToggleAppearance}
              className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer select-none shrink-0 active:scale-95 touch-manipulation ${
                isAppearanceOpen
                  ? 'bg-[#FEF08A] text-[#422006] vrind-on-gold'
                  : 'text-stone-700 dark:text-[#D6CEC2] hover:bg-[#F4EDE0]/75 dark:hover:bg-[#241D15] hover:text-stone-900 dark:hover:text-[#F4EFE6] active:bg-[#EBE1CE]'
              }`}
              title="अक्षर व परिवेश (Typography & Themes)"
              aria-label="Typography and Themes"
              aria-expanded={isAppearanceOpen}
            >
              <ALargeSmall className="w-4 h-4 stroke-[1.9]" />
            </button>
          </>
        )}
      </div>
      {bottomSlot}
      {drawerSlot}
    </div>
  );
};
