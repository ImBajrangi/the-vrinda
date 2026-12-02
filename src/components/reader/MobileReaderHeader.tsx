import React from 'react';
import { ArrowLeft, ChevronDown, BookOpen } from 'lucide-react';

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
}) => {
  const showChapter = Boolean(
    chapterTitle && chapterTitle.trim() !== '' && chapterTitle.trim() !== scriptureTitle.trim()
  );

  return (
    <div
      style={sticky ? { top: isVisible ? '54px' : '0px' } : undefined}
      className={`md:hidden ${
        sticky
          ? 'sticky z-30 bg-[#FDFBF7] pt-1.5 pb-2 -mx-3 px-3 mb-2 transition-[top] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)]'
          : 'relative z-20 mb-3'
      } w-auto select-none`}
    >
      <div className="w-full rounded-full bg-white border border-amber-900/[0.08] shadow-[0_4px_14px_rgba(24,24,27,0.05)] p-1.5 flex items-center justify-between gap-1.5">
        {/* Left: Back button when inside focused shloka / sub-view */}
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="w-9 h-9 rounded-full bg-[#FAF8F4] flex items-center justify-center text-stone-700 hover:text-stone-900 active:scale-95 transition-colors cursor-pointer shrink-0 touch-manipulation"
            title="पीछे जाएँ (Back)"
            aria-label="Back"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
        )}

        {/* Center: Unified Cylindrical Scripture & Chapter Switcher */}
        <button
          type="button"
          onClick={onOpenSelector}
          className="flex-1 min-w-0 h-9 px-3 rounded-full bg-[#FAF8F4] border border-amber-900/[0.08] active:bg-amber-100/60 flex items-center justify-start min-[360px]:justify-center gap-1.5 transition-colors cursor-pointer select-none overflow-hidden touch-manipulation"
          title="ग्रंथ व पद/अध्याय सूची खोलें"
          aria-label="Table of Contents and Chapter Selection"
        >
          <BookOpen className="w-3.5 h-3.5 text-amber-800 shrink-0" />
          <span className="font-serif font-bold text-xs text-stone-900 truncate shrink min-w-0">
            {scriptureTitle}
          </span>
          {showChapter && (
            <span className="inline-flex items-center gap-1 min-w-0 shrink overflow-hidden">
              <span className="text-[10px] text-amber-700/60 font-serif shrink-0" aria-hidden="true">•</span>
              <span className="font-serif text-xs text-amber-900 font-semibold truncate min-w-0">
                {chapterTitle}
              </span>
            </span>
          )}
          <ChevronDown className="w-3.5 h-3.5 text-amber-800 shrink-0 opacity-75 ml-auto min-[360px]:ml-0" />
        </button>

        {/* Optional Progress Chip (e.g. 1 / 89) */}
        {progressLabel && (
          <span className="notranslate shrink-0 h-9 px-2.5 rounded-full bg-[#FEF08A] text-[#78350F] text-[11px] font-mono font-bold inline-flex items-center justify-center">
            {progressLabel}
          </span>
        )}

        {/* Right: Typography & Theme Drawer Toggle (Aa) */}
        {onToggleAppearance && (
          <button
            type="button"
            onClick={onToggleAppearance}
            className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-serif font-bold transition-colors cursor-pointer select-none border shrink-0 active:scale-95 ${
              isAppearanceOpen
                ? 'bg-[#FEF08A] text-[#78350F] border-amber-300'
                : 'bg-[#FAF8F4] text-stone-800 hover:text-stone-900 border-amber-900/[0.08]'
            }`}
            title="अक्षर व परिवेश (Typography & Themes)"
            aria-label="Typography and Themes"
          >
            Aa
          </button>
        )}
      </div>
    </div>
  );
};
