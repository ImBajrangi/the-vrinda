import React, { useEffect, useMemo, useState } from 'react';
import { Expand, Share2, Sparkles } from 'lucide-react';
import { DarshanVisualChoice } from '../../config/darshanVisualRules';
import { useSlidingIndicator } from '../../hooks/useSlidingIndicator';
import { formatDevanagariNumerals } from '../../services/cacheService';
import { toFullAssetUrl, toThumbAssetUrl } from '../../utils/thumbUrl';
import { DarshanLightboxModal, DarshanLightboxSlide } from './DarshanLightboxModal';

export interface SacredDarshanGalleryProps {
  variations: DarshanVisualChoice[];
  entityTitle: string;
  entitySubtitle?: string;
  /** Layout footprint: 'banner' wide reader plate, 'split' 4:3 detail hero, 'sidebar' compact right rail */
  variant?: 'banner' | 'split' | 'sidebar' | 'compact';
  onShare?: () => void;
  shareLabel?: string;
  eagerFirst?: boolean;
  className?: string;
}

/**
 * Reusable Multi-Variation Sacred Darshan Gallery.
 * - Concentric nested border radii: outer `rounded-[22px]` (`p-2` = 8px) -> inner stage `rounded-[14px]`
 * - Mandatory sliding active capsule (`useSlidingIndicator`, flat matte `#FEF08A`, zero hover lift, zero GPU blur)
 * - Fast `thumbs/` WebP filmstrip avatars + high-res stage + 1-tap Fullscreen Lightbox darkroom
 */
export const SacredDarshanGallery: React.FC<SacredDarshanGalleryProps> = ({
  variations,
  entityTitle,
  entitySubtitle,
  variant = 'banner',
  onShare,
  shareLabel = 'दर्शन कार्ड साझा करें',
  eagerFirst = true,
  className = '',
}) => {
  const safeVariations = useMemo(
    () => (variations && variations.length > 0 ? variations : []),
    [variations]
  );
  const firstKey = safeVariations[0]?.id || '';
  const [activeIdx, setActiveIdx] = useState(0);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  useEffect(() => {
    setActiveIdx(0);
  }, [firstKey]);

  const safeIdx = activeIdx < safeVariations.length ? activeIdx : 0;
  const activePlate = safeVariations[safeIdx];
  const activeId = activePlate?.id || '0';

  const { containerRef, setItemRef, pillStyle } = useSlidingIndicator<string>(activeId, [
    safeVariations.length,
    firstKey,
  ]);

  const lightboxSlides = useMemo<DarshanLightboxSlide[]>(
    () =>
      safeVariations.map((v) => ({
        src: toFullAssetUrl(v.src),
        caption: `${v.label} — ${entityTitle}`,
        mandir: v.mandir,
      })),
    [safeVariations, entityTitle]
  );

  if (!activePlate) return null;

  const aspectClass =
    variant === 'split'
      ? 'aspect-[4/3]'
      : variant === 'sidebar'
      ? 'aspect-[16/10]'
      : variant === 'compact'
      ? 'aspect-[16/8] max-h-[220px]'
      : 'aspect-[16/8] sm:aspect-[21/8] max-h-[285px]';

  return (
    <div
      data-testid="sacred-darshan-gallery"
      className={`rounded-[22px] bg-[#FAF8F4] dark:bg-[#191410] border border-amber-900/[0.12] dark:border-[#3A3024] p-2 space-y-2 ${className}`}
    >
      {/* Main Concentric Darshan Stage (R_inner = 22 - 8 = 14px) */}
      <figure className={`w-full relative rounded-[14px] overflow-hidden bg-[#EFE7D8] dark:bg-[#231E18] ${aspectClass}`}>
        <img
          key={activePlate.src}
          src={toFullAssetUrl(activePlate.src)}
          alt={
            activePlate.seoCaption ||
            `${entityTitle} — ${activePlate.label}, ${activePlate.mandir}${entitySubtitle ? ` | ${entitySubtitle}` : ''}`
          }
          width={activePlate.width || 1254}
          height={activePlate.height || 1254}
          loading={eagerFirst ? 'eager' : 'lazy'}
          decoding="async"
          onClick={() => setLightboxIdx(safeIdx)}
          className="w-full h-full object-cover cursor-zoom-in transition-opacity duration-200"
          style={{ objectPosition: `center ${Math.round((activePlate.focusY ?? 0.35) * 100)}%` }}
        />

        {/* Top-Right Fullscreen Zoom Pill (Solid Opaque — Zero GPU Blur) */}
        <button
          type="button"
          onClick={() => setLightboxIdx(safeIdx)}
          title="पूर्ण स्क्रीन दर्शन (Zoom)"
          className="absolute top-2.5 right-2.5 h-7 px-2.5 rounded-full bg-[#1C140D] text-[#FEF08A] border border-amber-200/25 text-[10.5px] font-serif font-bold inline-flex items-center gap-1 cursor-pointer active:scale-95 transition-colors"
        >
          <Expand className="w-3 h-3" />
          <span className="hidden sm:inline">पूर्ण दर्शन</span>
          <span className="font-mono text-[10px] opacity-85">
            {formatDevanagariNumerals(safeIdx + 1)}/{formatDevanagariNumerals(safeVariations.length)}
          </span>
          <span className="sr-only"> — पूर्ण स्क्रीन दिव्य दर्शन देखें</span>
        </button>

        <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-3 sm:px-3.5 py-2.5 flex items-center justify-between gap-2 text-[#FFFDF9] text-xs font-laila pointer-events-none">
          <div className="min-w-0 truncate">
            <span className="font-bold text-[#FEF08A]">{activePlate.label}</span>
            <span className="mx-1.5 text-white/60">•</span>
            <span className="text-white/90">{activePlate.mandir}</span>
          </div>
          {onShare && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onShare();
              }}
              className="pointer-events-auto shrink-0 px-2.5 py-1 rounded-full bg-[#FEF08A] hover:bg-[#FDE047] text-[#422006] vrind-on-gold text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer active:scale-95 transition-colors"
            >
              <Share2 className="w-3 h-3" />
              <span>{shareLabel}</span>
            </button>
          )}
        </figcaption>
      </figure>

      {/* Multi-Variation Switcher Filmstrip with Mandatory Sliding Gold Capsule */}
      {safeVariations.length > 1 && (
        <div
          ref={containerRef}
          role="tablist"
          aria-label={`${entityTitle} — दिव्य चित्र विविधताएँ`}
          className="relative flex items-center gap-1 overflow-x-auto no-scrollbar rounded-full bg-[#FFFDF9] dark:bg-[#14100C] border border-amber-900/[0.08] dark:border-[#2E251C] p-1"
        >
          {pillStyle.ready && (
            <span
              aria-hidden="true"
              className="absolute top-1 bottom-1 left-0 z-[1] rounded-full bg-[#FEF08A] pointer-events-none"
              style={{
                width: `${pillStyle.width}px`,
                transform: `translate3d(${pillStyle.left}px, 0, 0)`,
                willChange: 'transform',
                transition:
                  'transform 280ms cubic-bezier(0.22, 1, 0.36, 1), width 280ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            />
          )}
          {safeVariations.map((plate, idx) => {
            const isSelected = idx === safeIdx;
            return (
              <button
                key={plate.id}
                ref={setItemRef(plate.id)}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveIdx(idx)}
                className={`relative z-[2] flex-1 min-w-0 h-8 px-2 rounded-full inline-flex items-center justify-center gap-1.5 text-[11px] font-laila transition-colors duration-150 cursor-pointer select-none ${
                  isSelected
                    ? 'text-[#422006] font-bold vrind-on-gold'
                    : 'text-stone-600 dark:text-[#C4BCAE] hover:text-stone-900 dark:hover:text-[#F4EFE6]'
                }`}
                title={`${plate.label} (${plate.mandir})`}
              >
                <img
                  src={toThumbAssetUrl(plate.src)}
                  alt={`${plate.label} — ${entityTitle} चित्र ${idx + 1}`}
                  width={22}
                  height={22}
                  loading="lazy"
                  decoding="async"
                  className="w-5 h-5 rounded-full object-cover shrink-0 border border-amber-900/15"
                  style={{ objectPosition: `center ${Math.round((plate.focusY ?? 0.35) * 100)}%` }}
                />
                <span className="truncate hidden sm:inline">{plate.label}</span>
                <span className="sm:hidden font-mono text-[10.5px]">
                  { idx === 0 && variant !== 'sidebar' ? (
                    <span className="inline-flex items-center gap-0.5">
                      <Sparkles className="w-2.5 h-2.5" />
                      {formatDevanagariNumerals(idx + 1)}
                    </span>
                  ) : (
                    formatDevanagariNumerals(idx + 1)
                  )}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <DarshanLightboxModal
        slides={lightboxSlides}
        activeIndex={lightboxIdx}
        onChangeIndex={setLightboxIdx}
        onClose={() => setLightboxIdx(null)}
      />
    </div>
  );
};
