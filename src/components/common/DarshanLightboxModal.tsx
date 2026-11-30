import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { formatDevanagariNumerals } from '../../services/cacheService';
import { toFullAssetUrl } from '../../utils/thumbUrl';
import { useSoftPresence } from '../../hooks/useSoftPresence';
import { IOSSpinner } from './IOSActivityIndicator';

export interface DarshanLightboxSlide {
  src: string;
  caption: string;
  mandir?: string;
}

interface DarshanLightboxModalProps {
  slides: DarshanLightboxSlide[];
  activeIndex: number | null;
  onChangeIndex: (nextIndex: number) => void;
  onClose: () => void;
}

/**
 * True edge-to-edge full-screen high-resolution Darshan viewer portal.
 * - Resolves every plate through toFullAssetUrl() (never /thumbs/ assets)
 * - Preloads adjacent high-res WebP plates in background
 * - Supports Escape, Arrow keys, touch swipe, 1x/1.75x detail zoom, and native Fullscreen toggle
 * - Uses solid darkroom backgrounds (zero backdrop-blur GPU cost)
 */
export const DarshanLightboxModal: React.FC<DarshanLightboxModalProps> = ({
  slides,
  activeIndex,
  onChangeIndex,
  onClose,
}) => {
  const isOpen = activeIndex !== null && slides.length > 0;
  const [cachedIndex, setCachedIndex] = useState<number>(0);

  useEffect(() => {
    if (activeIndex !== null && slides.length > 0) {
      setCachedIndex(Math.max(0, Math.min(activeIndex, slides.length - 1)));
    }
  }, [activeIndex, slides.length]);

  const { isRendered, isClosing } = useSoftPresence(isOpen, 220);
  const currentIndex = activeIndex !== null ? activeIndex : cachedIndex;
  const activeSlide = slides[currentIndex] || slides[0];
  const highResSrc = activeSlide ? toFullAssetUrl(activeSlide.src) : '';

  const [isZoomed, setIsZoomed] = useState(false);
  const [isImageLoading, setIsImageLoading] = useState(false);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  // Reset zoom when switching images and preload adjacent full-resolution WebP files
  useEffect(() => {
    if (!isOpen || !highResSrc) return;
    setIsZoomed(false);
    const alreadyLoaded = Boolean(imgRef.current?.complete && imgRef.current.naturalWidth > 0);
    setIsImageLoading(!alreadyLoaded);

    if (typeof window !== 'undefined' && slides.length > 1) {
      const prevIdx = (currentIndex - 1 + slides.length) % slides.length;
      const nextIdx = (currentIndex + 1) % slides.length;
      [prevIdx, nextIdx].forEach((idx) => {
        const pre = new window.Image();
        pre.src = toFullAssetUrl(slides[idx].src);
      });
    }
  }, [isOpen, currentIndex, highResSrc, slides]);

  // Lock body scroll & listen for keyboard shortcuts while open
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        } else {
          onClose();
        }
      } else if (e.key === 'ArrowLeft' && slides.length > 1) {
        e.preventDefault();
        onChangeIndex((currentIndex - 1 + slides.length) % slides.length);
      } else if (e.key === 'ArrowRight' && slides.length > 1) {
        e.preventDefault();
        onChangeIndex((currentIndex + 1) % slides.length);
      }
    };

    const onFsChange = () => {
      setIsNativeFullscreen(Boolean(document.fullscreenElement));
    };

    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('fullscreenchange', onFsChange);
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
    };
  }, [isOpen, currentIndex, slides.length, onChangeIndex, onClose]);

  const handleToggleNativeFullscreen = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      if (!document.fullscreenElement && containerRef.current?.requestFullscreen) {
        await containerRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen restrictions on iOS Safari; fixed 100dvh canvas remains active
    }
  };

  if (!isRendered || !activeSlide || typeof document === 'undefined') {
    return null;
  }

  const goPrev = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (slides.length <= 1) return;
    onChangeIndex((currentIndex - 1 + slides.length) % slides.length);
  };

  const goNext = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (slides.length <= 1) return;
    onChangeIndex((currentIndex + 1) % slides.length);
  };

  return createPortal(
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label={activeSlide.caption}
      onClick={onClose}
      onTouchStart={(e) => {
        touchStartXRef.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (touchStartXRef.current === null || isZoomed || slides.length <= 1) return;
        const delta = (e.changedTouches[0]?.clientX ?? 0) - touchStartXRef.current;
        touchStartXRef.current = null;
        if (Math.abs(delta) > 48) {
          if (delta > 0) goPrev();
          else goNext();
        }
      }}
      className={`fixed inset-0 z-[120] w-screen h-[100dvh] bg-[#070503] text-white select-none flex flex-col justify-between overflow-hidden ${
        isClosing ? 'modal-backdrop-exit' : 'modal-backdrop-enter'
      }`}
    >
      {/* Top Floating Control Header (Solid Matte Dark Pills — Zero Blur) */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative z-20 flex items-center justify-between gap-2 px-3 sm:px-5 pt-3 sm:pt-4 pointer-events-none"
      >
        <div className="pointer-events-auto inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#1C140D] border border-amber-200/20 text-xs font-laila text-amber-100 max-w-[65vw] sm:max-w-md shadow-lg">
          {slides.length > 1 && (
            <span className="font-mono font-bold text-[#FEF08A] shrink-0">
              {formatDevanagariNumerals(currentIndex + 1)}/{formatDevanagariNumerals(slides.length)}
            </span>
          )}
          <span className="truncate font-semibold">{activeSlide.mandir || activeSlide.caption}</span>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsZoomed((z) => !z);
            }}
            aria-label={isZoomed ? 'सामान्य आकार देखें' : 'निकट उच्च-रिज़ॉल्यूशन दर्शन'}
            title={isZoomed ? 'Fit to screen (1x)' : 'Zoom high-res detail (1.75x)'}
            className="w-10 h-10 rounded-full bg-[#1C140D] hover:bg-[#2A1F15] border border-amber-200/20 text-amber-100 flex items-center justify-center transition-colors cursor-pointer"
          >
            {isZoomed ? <ZoomOut className="w-4 h-4" /> : <ZoomIn className="w-4 h-4" />}
          </button>

          {typeof document !== 'undefined' && document.fullscreenEnabled && (
            <button
              type="button"
              onClick={handleToggleNativeFullscreen}
              aria-label={isNativeFullscreen ? 'पूर्ण स्क्रीन से बाहर निकलें' : 'पूर्ण स्क्रीन मोड'}
              title={isNativeFullscreen ? 'Exit Full Screen' : 'Full Screen'}
              className="hidden sm:flex w-10 h-10 rounded-full bg-[#1C140D] hover:bg-[#2A1F15] border border-amber-200/20 text-amber-100 items-center justify-center transition-colors cursor-pointer"
            >
              {isNativeFullscreen ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            aria-label="पूर्ण दर्शन बंद करें"
            title="Close (Esc)"
            className="w-10 h-10 rounded-full bg-[#FEF08A] hover:bg-[#FDE047] text-[#1C140D] flex items-center justify-center transition-colors cursor-pointer shadow-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Full-Screen High-Resolution Stage */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative flex-1 min-h-0 w-full flex items-center justify-center px-1 sm:px-14 py-1 ${
          isZoomed ? 'overflow-auto' : 'overflow-hidden'
        } ${isClosing ? 'modal-dialog-exit' : 'modal-dialog-enter'}`}
      >
        {slides.length > 1 && !isZoomed && (
          <button
            type="button"
            onClick={goPrev}
            aria-label="पिछला दर्शन"
            className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-[#1C140D] hover:bg-[#2A1F15] border border-amber-200/20 text-amber-50 items-center justify-center transition-colors cursor-pointer shadow-xl"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        )}

        <div
          onClick={() => setIsZoomed((z) => !z)}
          className={`relative flex items-center justify-center ${
            isZoomed
              ? 'cursor-zoom-out min-w-full min-h-full p-4'
              : 'w-full h-full cursor-zoom-in'
          }`}
        >
          {isImageLoading && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
              <div className="w-10 h-10 rounded-full bg-[#1C140D] border border-amber-200/20 flex items-center justify-center">
                <IOSSpinner size="sm" theme="amber" />
              </div>
            </div>
          )}

          <img
            ref={imgRef}
            key={highResSrc}
            src={highResSrc}
            alt={activeSlide.caption}
            decoding="sync"
            fetchPriority="high"
            onLoad={() => setIsImageLoading(false)}
            onError={() => setIsImageLoading(false)}
            className={
              isZoomed
                ? 'w-auto h-auto max-w-none max-h-[175dvh] sm:max-h-[165vh] object-contain'
                : 'w-full h-full max-w-full max-h-full object-contain'
            }
          />
        </div>

        {slides.length > 1 && !isZoomed && (
          <button
            type="button"
            onClick={goNext}
            aria-label="अगला दर्शन"
            className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-[#1C140D] hover:bg-[#2A1F15] border border-amber-200/20 text-amber-50 items-center justify-center transition-colors cursor-pointer shadow-xl"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Bottom Caption & Navigation Capsule */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative z-20 px-3 sm:px-5 pb-3 sm:pb-4 flex items-center justify-center"
        style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
      >
        <div className="w-full max-w-3xl rounded-full bg-[#1C140D] border border-amber-200/20 px-2 py-1.5 flex items-center justify-between gap-2 shadow-xl">
          {slides.length > 1 ? (
            <button
              type="button"
              onClick={goPrev}
              aria-label="पिछला दर्शन"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#2A1F15] hover:bg-[#3A2B1D] text-amber-50 text-xs sm:text-sm font-laila cursor-pointer shrink-0 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
              <span className="hidden sm:inline">पिछला</span>
            </button>
          ) : (
            <span className="w-4 shrink-0" />
          )}

          <div className="min-w-0 flex-1 text-center px-1">
            <p className="font-serif font-semibold text-xs sm:text-sm text-amber-50 truncate">
              {activeSlide.caption}
            </p>
          </div>

          {slides.length > 1 ? (
            <button
              type="button"
              onClick={goNext}
              aria-label="अगला दर्शन"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#FEF08A] hover:bg-[#FDE047] text-[#1C140D] font-bold text-xs sm:text-sm font-laila cursor-pointer shrink-0 transition-colors"
            >
              <span className="hidden sm:inline">अगला</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <span className="w-4 shrink-0" />
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
