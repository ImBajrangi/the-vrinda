import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Image as ImageIcon,
  FileText,
  Download,
  Share2,
  MessageCircle,
  Copy,
  Check,
  Sparkles,
  Languages,
  Upload,
  ChevronDown,
  Focus,
} from 'lucide-react';
import { IOSSpinner } from './IOSActivityIndicator';
import { useSlidingIndicator } from '../../hooks/useSlidingIndicator';
import { resolveDarshanChoicesForContent } from '../../config/darshanVisualRules';
import { toAsciiSlug, transliterateDevanagari } from '../../utils/transliterate';
import {
  SacredSharePayload,
  ShareCardThemeId,
  CoverFocusMode,
  RenderedPdfResult,
  renderSingleShareCardJpegBlob,
  renderWholeContentPdfBlob,
} from '../../utils/sacredShareRenderer';

interface SacredShareStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  payload: SacredSharePayload | null;
}

type ShareFormatMode = 'jpg' | 'pdf';

const FOCUS_CYCLE: Array<{ id: CoverFocusMode; label: string }> = [
  { id: 'auto', label: 'सटीक' },
  { id: 'top', label: 'मुख' },
  { id: 'center', label: 'मध्य' },
  { id: 'contain', label: 'पूरा' },
];

const THEME_SWATCHES: Array<{ id: ShareCardThemeId; fill: string; ring: string; label: string; badgeEn: string }> = [
  { id: 'parchment', fill: '#F7EFE0', ring: '#C49A2C', label: 'ब्रज सन्ध्या', badgeEn: 'Minimal Parchment' },
  { id: 'nikunj', fill: '#0B0B0B', ring: '#D4AF37', label: 'निकुंज रात्रि', badgeEn: 'Nikunj Dark' },
  { id: 'yamuna', fill: '#091825', ring: '#0F4C5C', label: 'यमुना कृष्ण', badgeEn: 'Yamuna Krishna' },
];

export const SacredShareStudioModal: React.FC<SacredShareStudioModalProps> = ({
  isOpen,
  onClose,
  payload,
}) => {
  const [mode, setMode] = useState<ShareFormatMode>('jpg');
  const [theme, setTheme] = useState<ShareCardThemeId>(() => {
    if (typeof document !== 'undefined' && document.documentElement.classList.contains('dark')) {
      return 'nikunj';
    }
    return 'parchment';
  });
  // Clean pure script by default; user opts in to Roman pronunciation or Bhavarth cleanly
  const [includeMeaning, setIncludeMeaning] = useState<boolean>(false);
  const [includeRoman, setIncludeRoman] = useState<boolean>(false);
  const [showPhotoPicker, setShowPhotoPicker] = useState<boolean>(false);
  const [selectedDarshanUrl, setSelectedDarshanUrl] = useState<string | null>(null);
  const [coverFocusMode, setCoverFocusMode] = useState<CoverFocusMode>('auto');
  const [customPhotoUrl, setCustomPhotoUrl] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [cachedJpgBlob, setCachedJpgBlob] = useState<Blob | null>(null);
  const [cachedPdfResult, setCachedPdfResult] = useState<RenderedPdfResult | null>(null);
  const [isRenderingPreview, setIsRenderingPreview] = useState<boolean>(false);
  const [isPreparingPdf, setIsPreparingPdf] = useState<boolean>(false);
  const [pdfProgress, setPdfProgress] = useState<{ done: number; total: number } | null>(null);
  const [activeAction, setActiveAction] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const inflightPdfRef = useRef<{ key: string; promise: Promise<RenderedPdfResult> } | null>(null);
  const payloadRef = useRef<SacredSharePayload | null>(payload);
  payloadRef.current = payload;
  const completedPdfKeyRef = useRef<string>('');
  const modeIndicator = useSlidingIndicator<ShareFormatMode>(mode, [isOpen]);

  const darshanResolution = useMemo(
    () =>
      resolveDarshanChoicesForContent({
        granthaId: payload?.granthaId,
        category: payload?.category,
        author: payload?.author,
        raga: payload?.raga,
        subtitle: payload?.subtitle,
        searchQuery: payload?.searchQuery,
        verseSeed: payload?.verseSeed || payload?.title,
      }),
    [
      payload?.granthaId,
      payload?.category,
      payload?.author,
      payload?.raga,
      payload?.subtitle,
      payload?.searchQuery,
      payload?.verseSeed,
      payload?.title,
    ]
  );

  const selectedPlateFocusY = useMemo(() => {
    if (!selectedDarshanUrl) return 0.35;
    const matched = darshanResolution.choices.find((p) => p.src === selectedDarshanUrl);
    return matched?.focusY ?? 0.35;
  }, [selectedDarshanUrl, darshanResolution.choices]);

  useEffect(() => {
    return () => {
      if (customPhotoUrl) {
        URL.revokeObjectURL(customPhotoUrl);
      }
    };
  }, [customPhotoUrl]);

  useEffect(() => {
    if (!isOpen) return;
    setStatusNotice(null);
    setCopiedLink(false);
    setShowPhotoPicker(false);
    setCoverFocusMode('auto');
    setSelectedDarshanUrl(darshanResolution.recommended?.src || null);
  }, [isOpen, payload?.title, darshanResolution.recommended?.src]);

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || !payloadRef.current) return;
    let cancelled = false;
    setIsRenderingPreview(true);

    renderSingleShareCardJpegBlob(payloadRef.current, {
      theme,
      includeMeaning,
      includeRoman,
      backgroundImageUrl: selectedDarshanUrl,
      coverFocusY: selectedPlateFocusY,
      coverFocusMode,
    })
      .then((res) => {
        if (cancelled) return;
        setPreviewUrl(res.dataUrl);
        setCachedJpgBlob(res.blob);
      })
      .catch(() => {
        if (!cancelled) setStatusNotice('चित्र निर्माण में त्रुटि हुई, पुनः प्रयास करें।');
      })
      .finally(() => {
        if (!cancelled) setIsRenderingPreview(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    isOpen,
    payload?.title,
    payload?.shareUrl,
    theme,
    includeMeaning,
    includeRoman,
    selectedDarshanUrl,
    selectedPlateFocusY,
    coverFocusMode,
  ]);

  const pdfCustomCoverUrl =
    selectedDarshanUrl && selectedDarshanUrl === customPhotoUrl ? selectedDarshanUrl : null;

  const pdfConfigKey = payload
    ? `${payload.title}|${payload.shareUrl}|${theme}|${includeMeaning}|${includeRoman}|${pdfCustomCoverUrl || ''}`
    : '';

  useEffect(() => {
    // Only build multi-page PDF when PDF tab is active (prevents low-RAM Android OOM on simple JPG shares)
    if (!isOpen || mode !== 'pdf' || !payloadRef.current || !pdfConfigKey) {
      if (!isOpen) {
        setCachedPdfResult(null);
        setPdfProgress(null);
        setIsPreparingPdf(false);
        completedPdfKeyRef.current = '';
        inflightPdfRef.current = null;
      }
      return;
    }

    if (completedPdfKeyRef.current === pdfConfigKey && cachedPdfResult) {
      return;
    }

    let cancelled = false;
    if (completedPdfKeyRef.current !== pdfConfigKey) {
      setCachedPdfResult(null);
      setPdfProgress(null);
    }

    const startOrAttachPdf = () => {
      const activePayload = payloadRef.current;
      if (cancelled || !activePayload) return;

      if (inflightPdfRef.current?.key === pdfConfigKey) {
        setIsPreparingPdf(true);
        inflightPdfRef.current.promise
          .then((res) => {
            if (!cancelled) {
              completedPdfKeyRef.current = pdfConfigKey;
              setCachedPdfResult(res);
            }
          })
          .finally(() => {
            if (!cancelled) setIsPreparingPdf(false);
          });
        return;
      }

      setIsPreparingPdf(true);
      const promise = renderWholeContentPdfBlob(activePayload, {
        theme,
        includeMeaning,
        includeRoman,
        backgroundImageUrl: pdfCustomCoverUrl,
        onProgress: (done, total) => {
          if (!cancelled) {
            setPdfProgress({ done, total });
          }
        },
      });

      inflightPdfRef.current = { key: pdfConfigKey, promise };

      promise
        .then((res) => {
          if (!cancelled) {
            completedPdfKeyRef.current = pdfConfigKey;
            setCachedPdfResult(res);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setStatusNotice('PDF पूर्वावलोकन तैयार करने में त्रुटि हुई।');
          }
        })
        .finally(() => {
          if (!cancelled) {
            setIsPreparingPdf(false);
          }
          if (inflightPdfRef.current?.key === pdfConfigKey && inflightPdfRef.current.promise === promise) {
            inflightPdfRef.current = null;
          }
        });
    };

    const timer = window.setTimeout(startOrAttachPdf, 40);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    isOpen,
    mode,
    pdfConfigKey,
    theme,
    includeMeaning,
    includeRoman,
    pdfCustomCoverUrl,
    cachedPdfResult,
  ]);

  if (!isOpen || !payload) return null;

  const getOrBuildPdf = async (): Promise<RenderedPdfResult> => {
    if (cachedPdfResult) return cachedPdfResult;
    if (inflightPdfRef.current?.key === pdfConfigKey) {
      const res = await inflightPdfRef.current.promise;
      completedPdfKeyRef.current = pdfConfigKey;
      setCachedPdfResult(res);
      return res;
    }
    const promise = renderWholeContentPdfBlob(payload, {
      theme,
      includeMeaning,
      includeRoman,
      backgroundImageUrl: pdfCustomCoverUrl,
      onProgress: (done, total) => setPdfProgress({ done, total }),
    });
    inflightPdfRef.current = { key: pdfConfigKey, promise };
    try {
      const res = await promise;
      completedPdfKeyRef.current = pdfConfigKey;
      setCachedPdfResult(res);
      return res;
    } finally {
      if (inflightPdfRef.current?.key === pdfConfigKey && inflightPdfRef.current.promise === promise) {
        inflightPdfRef.current = null;
      }
    }
  };

  // Clean ASCII-transliterated filename so Android/iOS Share Sheets always display image & PDF previews cleanly
  const sanitizeFilename = (raw: string) => {
    const ascii = toAsciiSlug(transliterateDevanagari(raw || ''))
      .replace(/[^a-zA-Z0-9-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 56);
    return ascii ? `vrindopnishad-${ascii}` : 'vrindopnishad-shloka';
  };

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const handleSelectCustomPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const objUrl = URL.createObjectURL(file);
    setCustomPhotoUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return objUrl;
    });
    setSelectedDarshanUrl(objUrl);
    setMode('jpg');
    e.target.value = '';
  };

  const handleCycleFocus = () => {
    const idx = FOCUS_CYCLE.findIndex((f) => f.id === coverFocusMode);
    const next = FOCUS_CYCLE[(idx + 1) % FOCUS_CYCLE.length];
    setCoverFocusMode(next.id);
  };

  const handleDownloadJpg = async () => {
    if (activeAction) return;
    setActiveAction('download-jpg');
    setStatusNotice(null);
    try {
      const jpgBlob =
        cachedJpgBlob ||
        (
          await renderSingleShareCardJpegBlob(payload, {
            theme,
            includeMeaning,
            includeRoman,
            backgroundImageUrl: selectedDarshanUrl,
            coverFocusY: selectedPlateFocusY,
            coverFocusMode,
          })
        ).blob;
      triggerDownload(jpgBlob, `${sanitizeFilename(payload.title)}.jpg`);
      setStatusNotice('उच्च गुणवत्ता JPG चित्र डाउनलोड हो गया।');
    } finally {
      setActiveAction(null);
    }
  };

  const handleDownloadPdf = async () => {
    if (activeAction) return;
    setActiveAction('download-pdf');
    setStatusNotice(null);
    try {
      const { blob, pageCount } = await getOrBuildPdf();
      const baseName = sanitizeFilename(
        payload.fullDocumentTitle || payload.scriptureName || payload.title
      );
      triggerDownload(blob, `${baseName}-vrindopnishad.pdf`);
      setStatusNotice(`संपूर्ण ${pageCount}-पृष्ठीय PDF तैयार व डाउनलोड हो गई।`);
    } finally {
      setActiveAction(null);
    }
  };

  const handleNativeShareFile = async () => {
    if (activeAction) return;
    setActiveAction('native-share');
    setStatusNotice(null);
    try {
      if (mode === 'jpg') {
        const jpgBlob =
          cachedJpgBlob ||
          (
            await renderSingleShareCardJpegBlob(payload, {
              theme,
              includeMeaning,
              includeRoman,
              backgroundImageUrl: selectedDarshanUrl,
              coverFocusY: selectedPlateFocusY,
              coverFocusMode,
            })
          ).blob;
        const fileName = `${sanitizeFilename(payload.title)}.jpg`;
        const file = new File([jpgBlob], fileName, { type: 'image/jpeg' });

        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({
            title: payload.title,
            text: `${payload.scriptureName} • ${payload.shareUrl}`,
            files: [file],
          });
          return;
        }
        triggerDownload(jpgBlob, fileName);
        setStatusNotice('डिवाइस डायरेक्ट फाइल शेयर अनुपलब्ध — JPG डाउनलोड हो गया।');
      } else {
        const { blob } = cachedPdfResult ? cachedPdfResult : await getOrBuildPdf();
        const fileName = `${sanitizeFilename(
          payload.fullDocumentTitle || payload.scriptureName
        )}-vrindopnishad.pdf`;
        const file = new File([blob], fileName, { type: 'application/pdf' });

        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({
            title: payload.fullDocumentTitle || payload.scriptureName,
            text: `${payload.scriptureName} • ${payload.shareUrl}`,
            files: [file],
          });
          return;
        }
        triggerDownload(blob, fileName);
        setStatusNotice('PDF डाउनलोड हो गई — आप इसे कहीं भी साझा कर सकते हैं।');
      }
    } catch {
      // User dismissed share sheet cleanly
    } finally {
      setActiveAction(null);
    }
  };

  const handleWhatsAppShare = () => {
    const verseSnippet = payload.lines.slice(0, 4).join('\n');
    const text = `🌸 ${payload.title}\n${payload.scriptureName}${
      payload.subtitle ? ` • ${payload.subtitle}` : ''
    }\n\n${verseSnippet}\n\n📖 मूल पाठ व भावार्थ: ${payload.shareUrl}`;
    window.open(
      `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  const handleCopyQuote = async () => {
    if (activeAction) return;
    setActiveAction('copy');
    try {
      const body = `${payload.title} (${payload.scriptureName})\n${payload.lines.join('\n')}${
        includeMeaning && payload.meaning ? `\n\nभावार्थ: ${payload.meaning}` : ''
      }\n\n${payload.shareUrl}`;
      await navigator.clipboard?.writeText(body);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } finally {
      setActiveAction(null);
    }
  };

  const curatedPlates = darshanResolution.choices;
  const activeFocusLabel = FOCUS_CYCLE.find((f) => f.id === coverFocusMode)?.label || 'सटीक';

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="साझा व PDF निर्माण कक्ष"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[92dvh] flex flex-col rounded-t-[28px] sm:rounded-[28px] bg-[#FFFDF9] dark:bg-[#1A140E] border border-[#E6DEC8] dark:border-[#342B22] shadow-[0_20px_50px_-10px_rgba(28,20,13,0.3)] overflow-hidden select-none"
      >
        {/* Calm Header with Compact Mode Switch */}
        <div className="px-4 py-3 border-b border-amber-900/10 dark:border-[#342B22] bg-[#FAF6EE] dark:bg-[#221B14] space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#FFFDF9] dark:bg-[#2C231A] border border-amber-900/10 dark:border-[#3A3024] flex items-center justify-center shrink-0">
                <img src="/official-logo.svg" alt="" className="w-4 h-4 object-contain" />
              </div>
              <div className="min-w-0">
                <h3 className="font-laila font-bold text-sm text-[#1C140D] dark:text-[#FFFDF9] truncate">
                  साझा एवं PDF कक्ष
                </h3>
                <p className="font-laila text-[11px] text-amber-900/80 dark:text-[#FCD34D] truncate">
                  {payload.scriptureName}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="बंद करें"
              className="w-8 h-8 rounded-full bg-[#FFFDF9] dark:bg-[#2C231A] border border-amber-900/10 dark:border-[#3A3024] text-stone-700 dark:text-[#EAE3D2] hover:text-stone-900 flex items-center justify-center cursor-pointer active:scale-95 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Single Primary Mode Switcher */}
          <div
            ref={modeIndicator.containerRef}
            role="tablist"
            aria-label="साझा प्रारूप चुनें"
            className="relative flex items-center bg-[#F3ECE0] dark:bg-[#17120D] border border-amber-900/[0.08] dark:border-[#3A3024] rounded-full p-1"
          >
            {modeIndicator.pillStyle.ready && (
              <span
                aria-hidden="true"
                style={{
                  transform: `translate3d(${modeIndicator.pillStyle.left}px, 0, 0)`,
                  width: `${modeIndicator.pillStyle.width}px`,
                }}
                className="absolute left-0 top-1 bottom-1 rounded-full bg-[#FEF08A] transition-[transform,width] duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)] pointer-events-none"
              />
            )}
            <button
              ref={modeIndicator.setItemRef('jpg')}
              type="button"
              role="tab"
              aria-selected={mode === 'jpg'}
              onClick={() => setMode('jpg')}
              className={`relative z-10 flex-1 h-8 rounded-full font-laila text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                mode === 'jpg'
                  ? 'text-[#422006] font-bold vrind-on-gold'
                  : 'text-stone-600 dark:text-[#C4BCAE] font-medium'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5 shrink-0" />
              <span>एकल श्लोक / पद (JPG)</span>
            </button>
            <button
              ref={modeIndicator.setItemRef('pdf')}
              type="button"
              role="tab"
              aria-selected={mode === 'pdf'}
              onClick={() => setMode('pdf')}
              className={`relative z-10 flex-1 h-8 rounded-full font-laila text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                mode === 'pdf'
                  ? 'text-[#422006] font-bold vrind-on-gold'
                  : 'text-stone-600 dark:text-[#C4BCAE] font-medium'
              }`}
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>संपूर्ण पाठ (PDF)</span>
            </button>
          </div>
        </div>

        {/* Clean Gallery-First Body: Hero Preview First -> Single Calm Utility Row */}
        <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
          {/* Concentric Preview Frame (p-3.5 -> rounded-[14px], internal p-2 -> rounded-[6px]) */}
          {mode === 'jpg' ? (
            <div className="relative rounded-[14px] bg-[#FAF6EE] dark:bg-[#221B14] border border-amber-900/10 dark:border-[#342B22] p-2 flex items-center justify-center min-h-[260px]">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt={payload.title}
                  className="w-auto max-w-full max-h-[370px] object-contain rounded-[6px] shadow-[0_6px_18px_rgba(28,20,13,0.12)]"
                />
              ) : (
                <div className="py-12 flex flex-col items-center gap-2 text-stone-500 dark:text-[#C4BCAE]">
                  <IOSSpinner size="sm" theme="amber" />
                  <span className="font-laila text-xs">Laila हिंदी चित्र तैयार हो रहा है...</span>
                </div>
              )}
              {isRenderingPreview && previewUrl && (
                <div className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-[#FFFDF9] dark:bg-[#2C231A] border border-amber-900/10 dark:border-[#3A3024] flex items-center gap-1.5 text-[11px] font-laila text-amber-900 dark:text-[#FEF08A] shadow-xs">
                  <IOSSpinner size="xs" theme="amber" />
                  <span>अपडेट</span>
                </div>
              )}
            </div>
          ) : (
            <div className="relative rounded-[14px] bg-[#EFE9DD] dark:bg-[#140F0B] border border-amber-900/10 dark:border-[#2E251C] p-2 flex items-center justify-center min-h-[260px]">
              {cachedPdfResult ? (
                <span className="absolute top-3 right-3 z-10 px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-900 dark:text-emerald-200 font-laila font-bold text-[10.5px] shadow-xs">
                  {cachedPdfResult.pageCount} पृष्ठ तैयार ✓
                </span>
              ) : (
                <span className="absolute top-3 right-3 z-10 px-2.5 py-1 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold font-laila font-bold text-[10.5px] flex items-center gap-1.5 shadow-xs">
                  <IOSSpinner size="xs" theme="amber" />
                  <span>
                    {pdfProgress && pdfProgress.total > 0
                      ? `पृष्ठ ${pdfProgress.done}/${pdfProgress.total}`
                      : 'तैयार हो रहा है'}
                  </span>
                </span>
              )}

              {cachedPdfResult?.firstPageDataUrl ? (
                <img
                  src={cachedPdfResult.firstPageDataUrl}
                  alt={`${payload.fullDocumentTitle || payload.scriptureName} — A4 Page 1`}
                  className="w-auto max-w-full max-h-[370px] object-contain rounded-[6px] shadow-[0_6px_18px_rgba(28,20,13,0.14)]"
                />
              ) : (
                <div className="py-12 flex flex-col items-center gap-2 text-stone-600 dark:text-[#C4BCAE]">
                  <IOSSpinner size="sm" theme="amber" />
                  <span className="font-laila text-xs">
                    {isPreparingPdf && pdfProgress
                      ? `A4 पुस्तिका तैयार हो रही है (${pdfProgress.done}/${pdfProgress.total})...`
                      : 'A4 पुस्तिका तैयार हो रही है...'}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Single Calm Control Row: Two Atmospheres + Yamuna Swatches & Utility Chips */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
            {/* Tactile Atmosphere Swatch Dots */}
            <div className="flex items-center gap-2 min-w-0" role="group" aria-label="परिवेश चुनें">
              <div className="flex items-center gap-1.5 shrink-0">
                {THEME_SWATCHES.map((sw) => {
                  const isActive = theme === sw.id;
                  return (
                    <button
                      key={sw.id}
                      type="button"
                      aria-pressed={isActive}
                      aria-label={`${sw.label} (${sw.badgeEn})`}
                      title={`${sw.label} • ${sw.badgeEn}`}
                      onClick={() => setTheme(sw.id)}
                      style={{
                        backgroundColor: sw.fill,
                        borderColor: isActive ? '#D4AF37' : sw.ring,
                      }}
                      className={`w-7 h-7 rounded-full border-2 cursor-pointer transition-colors ${
                        isActive ? 'ring-2 ring-[#FEF08A] ring-offset-1 dark:ring-offset-[#1A140E]' : 'opacity-85 hover:opacity-100'
                      }`}
                    />
                  );
                })}
              </div>
              <span className="text-[10.5px] font-laila font-semibold text-stone-600 dark:text-[#D5CEBE] truncate">
                {THEME_SWATCHES.find((s) => s.id === theme)?.badgeEn}
              </span>
            </div>

            {/* Quiet Utility Chips (Roman & Meaning OFF by default) */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                aria-pressed={includeRoman}
                onClick={() => setIncludeRoman((v) => !v)}
                className={`h-8 px-2.5 rounded-full text-[11px] font-laila font-semibold border flex items-center gap-1 cursor-pointer transition-colors shrink-0 ${
                  includeRoman
                    ? 'bg-[#FEF08A] text-[#422006] vrind-on-gold border-[#EAB308]'
                    : 'bg-[#FAF6EE] dark:bg-[#241D15] text-stone-700 dark:text-[#D5CEBE] border-amber-900/10 dark:border-[#3A3024]'
                }`}
              >
                <Languages className="w-3.5 h-3.5 shrink-0" />
                <span>रोमन</span>
              </button>

              <button
                type="button"
                aria-pressed={includeMeaning}
                onClick={() => setIncludeMeaning((v) => !v)}
                className={`h-8 px-2.5 rounded-full text-[11px] font-laila font-semibold border flex items-center gap-1 cursor-pointer transition-colors shrink-0 ${
                  includeMeaning
                    ? 'bg-[#FEF08A] text-[#422006] vrind-on-gold border-[#EAB308]'
                    : 'bg-[#FAF6EE] dark:bg-[#241D15] text-stone-700 dark:text-[#D5CEBE] border-amber-900/10 dark:border-[#3A3024]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>भावार्थ</span>
              </button>

              {mode === 'jpg' && (
                <button
                  type="button"
                  aria-expanded={showPhotoPicker}
                  onClick={() => setShowPhotoPicker((v) => !v)}
                  className={`h-8 px-2.5 rounded-full text-[11px] font-laila font-semibold border flex items-center gap-1.5 cursor-pointer transition-colors shrink-0 ${
                    showPhotoPicker
                      ? 'bg-[#1C140D] dark:bg-[#FEF08A] text-[#FEF08A] dark:text-[#422006] border-transparent'
                      : 'bg-[#FAF6EE] dark:bg-[#241D15] text-stone-700 dark:text-[#D5CEBE] border-amber-900/10 dark:border-[#3A3024]'
                  }`}
                >
                  {selectedDarshanUrl ? (
                    <img
                      src={selectedDarshanUrl}
                      alt=""
                      className="w-4 h-4 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>छवि</span>
                  <ChevronDown
                    className={`w-3 h-3 transition-transform ${showPhotoPicker ? 'rotate-180' : ''}`}
                  />
                </button>
              )}
            </div>
          </div>

          {/* Expandable Darshan / WhatsApp Gallery Tray (Hidden by default so modal stays calm) */}
          {mode === 'jpg' && showPhotoPicker && (
            <div className="rounded-[14px] bg-[#FAF6EE] dark:bg-[#221B14] border border-amber-900/10 dark:border-[#342B22] p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-laila text-[11px] font-bold text-stone-700 dark:text-[#EAE3D2] truncate">
                  {darshanResolution.matchedRuleLabel}
                </span>
                {selectedDarshanUrl && (
                  <button
                    type="button"
                    onClick={handleCycleFocus}
                    className="h-6 px-2.5 rounded-full bg-[#FFFDF9] dark:bg-[#2C231A] border border-amber-900/10 dark:border-[#3A3024] font-laila text-[10.5px] font-semibold text-amber-900 dark:text-[#FEF08A] flex items-center gap-1 cursor-pointer"
                  >
                    <Focus className="w-3 h-3" />
                    <span>फ़ोकस: {activeFocusLabel}</span>
                  </button>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleSelectCustomPhoto}
                className="hidden"
              />

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                <button
                  type="button"
                  onClick={() => setSelectedDarshanUrl(null)}
                  className={`w-11 h-11 rounded-[10px] border shrink-0 flex flex-col items-center justify-center gap-0.5 text-[9.5px] font-laila font-bold cursor-pointer transition-colors ${
                    !selectedDarshanUrl
                      ? 'bg-[#FEF08A] text-[#422006] vrind-on-gold border-amber-400'
                      : 'bg-[#FFFDF9] dark:bg-[#2C231A] text-stone-600 dark:text-[#C4BCAE] border-amber-900/10 dark:border-[#3A3024]'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>सादा</span>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className={`w-12 h-11 rounded-[10px] border shrink-0 flex flex-col items-center justify-center gap-0.5 text-[9.5px] font-laila font-bold cursor-pointer transition-colors ${
                    selectedDarshanUrl && selectedDarshanUrl === customPhotoUrl
                      ? 'bg-[#1C140D] text-[#FEF08A] border-[#1C140D]'
                      : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800/60 hover:bg-emerald-100'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>गैलरी</span>
                </button>

                {curatedPlates.map((plate) => {
                  const active = selectedDarshanUrl === plate.src;
                  return (
                    <button
                      key={plate.id}
                      type="button"
                      onClick={() => setSelectedDarshanUrl(active ? null : plate.src)}
                      title={plate.label}
                      className={`relative w-11 h-11 rounded-[10px] overflow-hidden shrink-0 border-2 cursor-pointer transition-colors ${
                        active ? 'border-[#CA8A04]' : 'border-transparent hover:border-amber-300'
                      }`}
                    >
                      <img
                        src={plate.src}
                        alt={plate.label}
                        loading="lazy"
                        className="w-full h-full object-cover object-top"
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {statusNotice && (
            <div className="px-3 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-200 text-xs font-laila text-center">
              {statusNotice}
            </div>
          )}
        </div>

        {/* Bottom Export & Share Actions */}
        <div className="p-3.5 border-t border-amber-900/10 dark:border-[#342B22] bg-[#FAF6EE] dark:bg-[#221B14] space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={Boolean(activeAction)}
              aria-busy={activeAction === 'download-jpg' || activeAction === 'download-pdf'}
              onClick={mode === 'jpg' ? handleDownloadJpg : handleDownloadPdf}
              className="h-11 px-3 rounded-full bg-[#1C140D] dark:bg-[#2E241B] text-[#FEF08A] border border-transparent dark:border-[#4A3B2C] font-laila font-bold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 active:scale-[0.98]"
            >
              {activeAction === 'download-jpg' || activeAction === 'download-pdf' ? (
                <IOSSpinner size="xs" theme="amber" />
              ) : (
                <Download className="w-4 h-4 shrink-0" />
              )}
              <span>{mode === 'jpg' ? 'JPG डाउनलोड करें' : 'PDF डाउनलोड करें'}</span>
            </button>

            <button
              type="button"
              disabled={Boolean(activeAction)}
              aria-busy={activeAction === 'native-share'}
              onClick={handleNativeShareFile}
              className="h-11 px-3 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold font-laila font-bold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 active:scale-[0.98]"
            >
              {activeAction === 'native-share' ? (
                <IOSSpinner size="xs" theme="amber" />
              ) : (
                <Share2 className="w-4 h-4 shrink-0" />
              )}
              <span>{mode === 'jpg' ? 'चित्र भेजें' : 'PDF भेजें'}</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleWhatsAppShare}
              className="h-9 px-3 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-200 font-laila font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer hover:bg-emerald-100"
            >
              <MessageCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>WhatsApp पाठ</span>
            </button>

            <button
              type="button"
              disabled={Boolean(activeAction)}
              aria-busy={activeAction === 'copy'}
              onClick={handleCopyQuote}
              className="h-9 px-3 rounded-full bg-[#FFFDF9] dark:bg-[#2C231A] border border-amber-900/10 dark:border-[#3A3024] text-stone-700 dark:text-[#EAE3D2] font-laila font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer hover:bg-white dark:hover:bg-[#352B21]"
            >
              {copiedLink ? (
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              ) : (
                <Copy className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{copiedLink ? 'कॉपी हो गया' : 'श्लोक व लिंक कॉपी'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
