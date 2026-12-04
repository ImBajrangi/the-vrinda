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
} from 'lucide-react';
import { IOSSpinner } from './IOSActivityIndicator';
import { useSlidingIndicator } from '../../hooks/useSlidingIndicator';
import { resolveDarshanChoicesForContent } from '../../config/darshanVisualRules';
import {
  SacredSharePayload,
  ShareCardThemeId,
  CoverFocusMode,
  RenderedPdfResult,
  SHARE_THEMES,
  renderSingleShareCardJpegBlob,
  renderWholeContentPdfBlob,
} from '../../utils/sacredShareRenderer';

interface SacredShareStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  payload: SacredSharePayload | null;
}

type ShareFormatMode = 'jpg' | 'pdf';

export const SacredShareStudioModal: React.FC<SacredShareStudioModalProps> = ({
  isOpen,
  onClose,
  payload,
}) => {
  const [mode, setMode] = useState<ShareFormatMode>('jpg');
  const [theme, setTheme] = useState<ShareCardThemeId>(() => {
    if (typeof document !== 'undefined' && document.documentElement.classList.contains('dark')) {
      return 'sandhya';
    }
    return 'porcelain';
  });
  const [includeMeaning, setIncludeMeaning] = useState<boolean>(true);
  const [includeRoman, setIncludeRoman] = useState<boolean>(true);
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
  const themeIndicator = useSlidingIndicator<ShareCardThemeId>(theme, [isOpen]);
  const focusIndicator = useSlidingIndicator<CoverFocusMode>(coverFocusMode, [isOpen, selectedDarshanUrl]);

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

  // Clean up local object URLs on unmount/swap
  useEffect(() => {
    return () => {
      if (customPhotoUrl) {
        URL.revokeObjectURL(customPhotoUrl);
      }
    };
  }, [customPhotoUrl]);

  // Dynamically bind contextual Darshan plate & reset transient notice per opened verse/filter
  useEffect(() => {
    if (!isOpen) return;
    setStatusNotice(null);
    setCopiedLink(false);
    setCoverFocusMode('auto');
    setSelectedDarshanUrl(darshanResolution.recommended?.src || null);
  }, [isOpen, payload?.title, darshanResolution.recommended?.src]);

  // Lock body scrolling cleanly when modal overlay is active
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  // Escape closes cleanly
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  // Live render JPEG preview whenever theme / options / darshan picture changes
  useEffect(() => {
    if (!isOpen || !payload) return;
    let cancelled = false;
    setIsRenderingPreview(true);

    renderSingleShareCardJpegBlob(payload, {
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
    payload,
    theme,
    includeMeaning,
    includeRoman,
    selectedDarshanUrl,
    selectedPlateFocusY,
    coverFocusMode,
  ]);

  const pdfConfigKey = payload
    ? `${payload.title}|${payload.shareUrl}|${theme}|${includeMeaning}|${includeRoman}|${selectedDarshanUrl || ''}`
    : '';

  // Pre-warm PDF cleanly whenever config changes or PDF tab is opened (survives tab toggles cleanly)
  useEffect(() => {
    if (!isOpen || !payloadRef.current || !pdfConfigKey) {
      setCachedPdfResult(null);
      setPdfProgress(null);
      setIsPreparingPdf(false);
      completedPdfKeyRef.current = '';
      inflightPdfRef.current = null;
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
        backgroundImageUrl: selectedDarshanUrl,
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

    const delayMs = mode === 'pdf' ? 0 : 400;
    const timer = window.setTimeout(startOrAttachPdf, delayMs);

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
    selectedDarshanUrl,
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
      backgroundImageUrl: selectedDarshanUrl,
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

  const sanitizeFilename = (raw: string) =>
    (raw || 'vrindopnishad-shloka')
      .replace(/[^\u0900-\u097Fa-zA-Z0-9_-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 64) || 'vrindopnishad';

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
        // Use synchronous pre-warmed Blob when ready so Safari/Chrome preserves user activation for navigator.share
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

  const totalPdfVerses = payload.fullDocumentVerses?.length || 1;
  const curatedPlates = darshanResolution.choices;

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
        {/* Header Bar */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-amber-900/10 dark:border-[#342B22] bg-[#FAF6EE] dark:bg-[#221B14]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-[#FFFDF9] dark:bg-[#2C231A] border border-amber-900/10 dark:border-[#3A3024] flex items-center justify-center shrink-0">
              <img src="/official-logo.svg" alt="" className="w-4 h-4 object-contain" />
            </div>
            <div className="min-w-0">
              <h3 className="font-laila font-bold text-sm text-[#1C140D] dark:text-[#FFFDF9] truncate">
                चित्र एवं संपूर्ण PDF साझा कक्ष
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

        {/* Scrollable Studio Body */}
        <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
          {/* Format Mode Segmented Switcher (Sliding Pill) */}
          <div
            ref={modeIndicator.containerRef}
            role="tablist"
            aria-label="साझा प्रारूप चुनें"
            className="relative flex items-center bg-[#FAF6EE] dark:bg-[#241D15] border border-amber-900/[0.08] dark:border-[#3A3024] rounded-full p-1"
          >
            {modeIndicator.pillStyle.ready && (
              <span
                aria-hidden="true"
                style={{
                  transform: `translate3d(${modeIndicator.pillStyle.left}px, 0, 0)`,
                  width: `${modeIndicator.pillStyle.width}px`,
                }}
                className="absolute left-0 top-1 bottom-1 rounded-full bg-[#FEF08A] transition-[transform,width] duration-[300ms] ease-[cubic-bezier(0.22,1,0.36,1)] pointer-events-none"
              />
            )}
            <button
              ref={modeIndicator.setItemRef('jpg')}
              type="button"
              role="tab"
              aria-selected={mode === 'jpg'}
              onClick={() => setMode('jpg')}
              className={`relative z-10 flex-1 h-9 rounded-full font-laila text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                mode === 'jpg' ? 'text-[#422006] font-bold vrind-on-gold' : 'text-stone-600 dark:text-[#C4BCAE] font-medium'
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
              className={`relative z-10 flex-1 h-9 rounded-full font-laila text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                mode === 'pdf' ? 'text-[#422006] font-bold vrind-on-gold' : 'text-stone-600 dark:text-[#C4BCAE] font-medium'
              }`}
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>संपूर्ण पाठ (PDF)</span>
            </button>
          </div>

          {/* Theme Palette Selector (Sliding Pill) + Roman & Meaning Toggles */}
          <div className="space-y-2">
            <div
              ref={themeIndicator.containerRef}
              role="tablist"
              aria-label="पत्र रंग"
              className="relative flex items-center bg-[#FAF6EE] dark:bg-[#241D15] border border-amber-900/[0.08] dark:border-[#3A3024] rounded-full p-1"
            >
              {themeIndicator.pillStyle.ready && (
                <span
                  aria-hidden="true"
                  style={{
                    transform: `translate3d(${themeIndicator.pillStyle.left}px, 0, 0)`,
                    width: `${themeIndicator.pillStyle.width}px`,
                  }}
                  className="absolute left-0 top-1 bottom-1 rounded-full bg-[#FEF08A] transition-[transform,width] duration-[300ms] ease-[cubic-bezier(0.22,1,0.36,1)] pointer-events-none"
                />
              )}
              {(['porcelain', 'swarna', 'sandhya'] as ShareCardThemeId[]).map((tid) => (
                <button
                  key={tid}
                  ref={themeIndicator.setItemRef(tid)}
                  type="button"
                  role="tab"
                  aria-selected={theme === tid}
                  onClick={() => setTheme(tid)}
                  className={`relative z-10 flex-1 h-8 px-2 rounded-full font-laila text-[11px] truncate cursor-pointer transition-colors ${
                    theme === tid ? 'text-[#422006] font-bold vrind-on-gold' : 'text-stone-600 dark:text-[#C4BCAE] font-medium'
                  }`}
                >
                  {SHARE_THEMES[tid].label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setIncludeRoman((v) => !v)}
                className={`h-8 px-3 rounded-full text-[11px] font-laila font-semibold border flex items-center gap-1.5 cursor-pointer transition-colors shrink-0 ${
                  includeRoman
                    ? 'bg-[#1C140D] dark:bg-[#FEF08A] text-[#FEF08A] dark:text-[#422006] border-[#1C140D] dark:border-[#FEF08A]'
                    : 'bg-[#FAF6EE] dark:bg-[#241D15] text-stone-700 dark:text-[#EAE3D2] border-amber-900/[0.08] dark:border-[#3A3024]'
                }`}
              >
                <Languages className="w-3.5 h-3.5 shrink-0" />
                <span>{includeRoman ? 'रोमन लिपि चालू' : 'रोमन लिपि जोड़ें'}</span>
              </button>

              <button
                type="button"
                onClick={() => setIncludeMeaning((v) => !v)}
                className={`h-8 px-3 rounded-full text-[11px] font-laila font-semibold border flex items-center gap-1.5 cursor-pointer transition-colors shrink-0 ${
                  includeMeaning
                    ? 'bg-[#1C140D] dark:bg-[#FEF08A] text-[#FEF08A] dark:text-[#422006] border-[#1C140D] dark:border-[#FEF08A]'
                    : 'bg-[#FAF6EE] dark:bg-[#241D15] text-stone-700 dark:text-[#EAE3D2] border-amber-900/[0.08] dark:border-[#3A3024]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>भावार्थ व शब्दार्थ</span>
              </button>
            </div>
          </div>

          {/* Darshan Picture & WhatsApp Gallery Strip (JPG mode) */}
          {mode === 'jpg' && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-laila text-[11px] font-bold text-stone-600 dark:text-[#C4BCAE] truncate">
                    दर्शन छवि / WhatsApp फोटो
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold text-[9.5px] font-laila font-bold shrink-0">
                    {darshanResolution.matchedRuleLabel}
                  </span>
                </div>
                {selectedDarshanUrl && (
                  <button
                    type="button"
                    onClick={() => setSelectedDarshanUrl(null)}
                    className="font-laila text-[11px] font-semibold text-amber-800 dark:text-[#FCD34D] hover:underline cursor-pointer"
                  >
                    छवि हटाएँ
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

              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
                {/* Plain no-image card */}
                <button
                  type="button"
                  onClick={() => setSelectedDarshanUrl(null)}
                  className={`w-12 h-12 rounded-[12px] border shrink-0 flex flex-col items-center justify-center gap-0.5 text-[9.5px] font-laila font-bold cursor-pointer transition-colors ${
                    !selectedDarshanUrl
                      ? 'bg-[#FEF08A] text-[#422006] vrind-on-gold border-amber-400'
                      : 'bg-[#FAF6EE] dark:bg-[#241D15] text-stone-600 dark:text-[#C4BCAE] border-amber-900/10 dark:border-[#3A3024]'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>सादा</span>
                </button>

                {/* Upload WhatsApp / Phone Photo */}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className={`w-14 h-12 rounded-[12px] border shrink-0 flex flex-col items-center justify-center gap-0.5 text-[9.5px] font-laila font-bold cursor-pointer transition-colors ${
                    selectedDarshanUrl && selectedDarshanUrl === customPhotoUrl
                      ? 'bg-[#1C140D] text-[#FEF08A] border-[#1C140D]'
                      : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800/60 hover:bg-emerald-100'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>गैलरी से</span>
                </button>

                {/* Built-in Nitya Darshan WebP Plates */}
                {curatedPlates.map((plate) => {
                  const active = selectedDarshanUrl === plate.src;
                  return (
                    <button
                      key={plate.id}
                      type="button"
                      onClick={() => setSelectedDarshanUrl(active ? null : plate.src)}
                      title={plate.label}
                      className={`relative w-12 h-12 rounded-[12px] overflow-hidden shrink-0 border-2 cursor-pointer transition-colors ${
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

              {/* Clean Sliding Focus Control when a Darshan or WhatsApp photo is active */}
              {selectedDarshanUrl && (
                <div
                  ref={focusIndicator.containerRef}
                  role="tablist"
                  aria-label="चित्र फोकस"
                  className="relative flex items-center bg-[#FAF6EE] dark:bg-[#241D15] border border-amber-900/[0.08] dark:border-[#3A3024] rounded-full p-1 mt-1"
                >
                  {focusIndicator.pillStyle.ready && (
                    <span
                      aria-hidden="true"
                      style={{
                        transform: `translate3d(${focusIndicator.pillStyle.left}px, 0, 0)`,
                        width: `${focusIndicator.pillStyle.width}px`,
                      }}
                      className="absolute left-0 top-1 bottom-1 rounded-full bg-[#FEF08A] transition-[transform,width] duration-[300ms] ease-[cubic-bezier(0.22,1,0.36,1)] pointer-events-none"
                    />
                  )}
                  {(
                    [
                      ['auto', 'सटीक फोकस'],
                      ['top', 'ऊपर (मुख)'],
                      ['center', 'मध्य'],
                      ['contain', 'पूरा चित्र'],
                    ] as Array<[CoverFocusMode, string]>
                  ).map(([fId, fLabel]) => (
                    <button
                      key={fId}
                      ref={focusIndicator.setItemRef(fId)}
                      type="button"
                      role="tab"
                      aria-selected={coverFocusMode === fId}
                      onClick={() => setCoverFocusMode(fId)}
                      className={`relative z-10 flex-1 h-7 px-1.5 rounded-full font-laila text-[10.5px] truncate cursor-pointer transition-colors ${
                        coverFocusMode === fId ? 'text-[#422006] font-bold vrind-on-gold' : 'text-stone-600 dark:text-[#C4BCAE] font-medium'
                      }`}
                    >
                      {fLabel}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Concentric Preview Area (Modal padding 14px -> preview box rounded-[14px] padding 6px -> img rounded-[8px]) */}
          {mode === 'jpg' ? (
            <div className="relative rounded-[14px] bg-[#FAF6EE] dark:bg-[#221B14] border border-amber-900/10 dark:border-[#342B22] p-1.5 flex items-center justify-center min-h-[240px]">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt={payload.title}
                  className="w-auto max-w-full max-h-[340px] object-contain rounded-[8px] shadow-[0_6px_18px_rgba(28,20,13,0.12)]"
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
                  <span>अपडेट हो रहा है</span>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-[14px] bg-[#FAF6EE] dark:bg-[#221B14] border border-amber-900/10 dark:border-[#342B22] p-2.5 space-y-2.5">
              {/* Compact A4 Metadata Pill Strip */}
              <div className="flex items-center justify-between gap-2 px-1">
                <div className="min-w-0">
                  <h4 className="font-laila font-bold text-xs sm:text-sm text-[#1C140D] dark:text-[#FFFDF9] truncate">
                    {payload.fullDocumentTitle || payload.scriptureName}
                  </h4>
                  <p className="font-laila text-[11px] text-stone-600 dark:text-[#C4BCAE] truncate">
                    {Math.min(totalPdfVerses, 120)} पद/श्लोक • Laila पोथी संस्करण
                    {includeRoman ? ' + रोमन' : ''}
                  </p>
                </div>
                {cachedPdfResult ? (
                  <span className="px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-900 dark:text-emerald-200 font-laila font-bold text-[10.5px] shrink-0">
                    {cachedPdfResult.pageCount} पृष्ठ तैयार ✓
                  </span>
                ) : (
                  <span className="px-2.5 py-1 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold font-laila font-bold text-[10.5px] flex items-center gap-1.5 shrink-0">
                    <IOSSpinner size="xs" theme="amber" />
                    <span>
                      {pdfProgress && pdfProgress.total > 0
                        ? `पृष्ठ ${pdfProgress.done}/${pdfProgress.total}`
                        : 'पृष्ठ बन रहे हैं'}
                    </span>
                  </span>
                )}
              </div>

              {/* Live Page-1 A4 Visual Preview */}
              <div className="relative rounded-[10px] bg-[#EFE9DD] dark:bg-[#140F0B] border border-amber-900/10 dark:border-[#2E251C] p-1.5 flex items-center justify-center min-h-[220px]">
                {cachedPdfResult?.firstPageDataUrl ? (
                  <img
                    src={cachedPdfResult.firstPageDataUrl}
                    alt={`${payload.fullDocumentTitle || payload.scriptureName} — A4 Page 1`}
                    className="w-auto max-w-full max-h-[310px] object-contain rounded-[6px] shadow-[0_6px_18px_rgba(28,20,13,0.14)]"
                  />
                ) : (
                  <div className="py-10 flex flex-col items-center gap-2 text-stone-600 dark:text-[#C4BCAE]">
                    <IOSSpinner size="sm" theme="amber" />
                    <span className="font-laila text-xs">
                      {isPreparingPdf && pdfProgress
                        ? `A4 पारायण पुस्तिका तैयार हो रही है (${pdfProgress.done}/${pdfProgress.total})...`
                        : 'A4 पारायण पुस्तिका तैयार हो रही है...'}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {statusNotice && (
            <div className="px-3 py-2 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-200 text-xs font-laila text-center">
              {statusNotice}
            </div>
          )}
        </div>

        {/* Bottom Primary Export & Share Actions */}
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
