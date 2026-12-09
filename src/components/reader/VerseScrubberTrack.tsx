import React, { useEffect, useMemo } from 'react';
import { SacredPad } from '../../types/devotional';
import { useSlidingIndicator } from '../../hooks/useSlidingIndicator';

interface VerseScrubberTrackProps {
  pads: SacredPad[];
  startIndex?: number;
  streamLimit: number;
  activePadId: string;
  sliderTestId: 'mobile-verse-slider' | 'desktop-verse-slider';
  minButtonWidthClass?: string;
  textSizeClass?: string;
  inactiveBtnClass?: string;
  enableWheelHorizontalScroll?: boolean;
  showTitleTooltip?: boolean;
  onSelectPad: (pad: SacredPad) => void;
  onLoadMore?: () => void;
}

const SLIDER_TRANSITION =
  'transform 320ms cubic-bezier(0.32, 0.72, 0, 1), width 320ms cubic-bezier(0.32, 0.72, 0, 1)';

/**
 * Isolated memoized horizontal verse counter track with GPU-composited sliding gold capsule.
 * Keeps pill layout measurements scoped here so the heavy PadavaliReader tree never double-renders
 * during scroll or tap glides.
 */
export const VerseScrubberTrack: React.FC<VerseScrubberTrackProps> = React.memo(
  ({
    pads,
    startIndex = 0,
    streamLimit,
    activePadId,
    sliderTestId,
    minButtonWidthClass = 'min-w-[36px]',
    textSizeClass = 'text-[11px]',
    inactiveBtnClass = 'text-neutral-600',
    enableWheelHorizontalScroll = false,
    showTitleTooltip = false,
    onSelectPad,
    onLoadMore,
  }) => {
    const visiblePads = useMemo(() => pads.slice(startIndex, streamLimit), [pads, startIndex, streamLimit]);
    const firstPadId = visiblePads[0]?.id ?? '';

    const { containerRef, setItemRef, pillStyle, itemRefs } = useSlidingIndicator<string>(activePadId, [
      startIndex,
      streamLimit,
      visiblePads.length,
      firstPadId,
    ]);

    // Edge-aware horizontal centering: keep visible pills stationary on track while slider glides;
    // only smoothly scroll the track when the active pill approaches or crosses viewport edges.
    useEffect(() => {
      const track = containerRef.current;
      const btn = activePadId ? itemRefs.current.get(activePadId) : null;
      if (!track || !btn) return;
      if (track.scrollWidth <= track.clientWidth + 2) return;

      const edgeMargin = 4;
      const btnLeft = btn.offsetLeft;
      const btnRight = btnLeft + btn.offsetWidth;
      const viewLeft = track.scrollLeft;
      const viewRight = viewLeft + track.clientWidth;

      // Only smoothly reveal when an item is genuinely clipped/touching the outer edge;
      // keeps visible items (e.g. 1..6) rock-steady so the pill glides monotonically in Safari/WebKit & Firefox.
      if (btnLeft < viewLeft + edgeMargin || btnRight > viewRight - edgeMargin) {
        const targetLeft = Math.max(0, btnLeft - track.clientWidth / 2 + btn.offsetWidth / 2);
        if (Math.abs(targetLeft - viewLeft) > 4) {
          track.scrollTo({ left: targetLeft, behavior: 'smooth' });
        }
      }
    }, [activePadId, visiblePads.length, containerRef, itemRefs]);

    const handleWheel: React.WheelEventHandler<HTMLDivElement> | undefined = enableWheelHorizontalScroll
      ? (e) => {
          const el = e.currentTarget;
          if (el.scrollWidth > el.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            el.scrollLeft += e.deltaY;
          }
        }
      : undefined;

    return (
      <div
        ref={containerRef}
        dir="ltr"
        translate="no"
        onWheel={handleWheel}
        className="notranslate relative flex items-center gap-1 overflow-x-auto no-scrollbar touch-pan-x flex-1 min-w-0 px-0.5"
      >
        {pillStyle.ready && (
          <span
            data-testid={sliderTestId}
            aria-hidden="true"
            className="absolute top-0 bottom-0 left-0 z-[5] rounded-full bg-[#FEF08A] pointer-events-none"
            style={{
              width: `${pillStyle.width}px`,
              transform: `translate3d(${pillStyle.left}px, 0, 0)`,
              willChange: 'transform',
              transition: SLIDER_TRANSITION,
            }}
          />
        )}
        {visiblePads.map((pad, idx) => {
          const isActive = activePadId === pad.id;
          return (
            <button
              key={pad.id}
              ref={setItemRef(pad.id)}
              type="button"
              onClick={() => onSelectPad(pad)}
              className={`relative z-10 h-7 ${minButtonWidthClass} px-2.5 rounded-full ${textSizeClass} font-mono font-bold flex items-center justify-center shrink-0 cursor-pointer transition-colors duration-200 ${
                isActive ? 'text-[#78350F] vrind-on-gold' : inactiveBtnClass
              }`}
              title={
                showTitleTooltip
                  ? pad.verseNumber
                    ? `पद ${pad.verseNumber}: ${pad.titleDevanagari}`
                    : pad.titleDevanagari
                  : undefined
              }
            >
              <span className="tabular-nums">{startIndex + idx + 1}</span>
            </button>
          );
        })}
        {pads.length > streamLimit && onLoadMore && (
          <button
            type="button"
            onClick={onLoadMore}
            aria-label={`और ${pads.length - streamLimit} पद दिखाएँ`}
            title="और पद दिखाएँ"
            className={`relative z-10 h-7 px-2.5 rounded-full text-[#78350F] dark:text-[#FDE68A] hover:bg-amber-900/[0.06] dark:hover:bg-white/[0.08] ${textSizeClass} font-mono font-bold shrink-0 cursor-pointer transition-colors duration-200`}
          >
            +{pads.length - streamLimit}
          </button>
        )}
      </div>
    );
  }
);

VerseScrubberTrack.displayName = 'VerseScrubberTrack';
