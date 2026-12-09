import React, { useEffect, useMemo, useState } from 'react';
import { X, Copy, Check, Code2, BookOpen, Image as ImageIcon, Download, ExternalLink } from 'lucide-react';
import { IOSSpinner } from './IOSActivityIndicator';
import { useSlidingIndicator } from '../../hooks/useSlidingIndicator';

export interface CiteAndEmbedPayload {
  slug: string;
  title: string;
  author: string;
  granthaLabel: string;
  raga?: string;
  verseLines: string[];
  canonicalUrl: string;
  posterUrl: string;
}

interface CiteAndEmbedModalProps {
  isOpen: boolean;
  onClose: () => void;
  payload: CiteAndEmbedPayload | null;
}

type ModalTab = 'cite' | 'embed' | 'poster';

export const CiteAndEmbedModal: React.FC<CiteAndEmbedModalProps> = ({
  isOpen,
  onClose,
  payload,
}) => {
  const [activeTab, setActiveTab] = useState<ModalTab>('cite');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [embedScope, setEmbedScope] = useState<'pad' | 'daily'>('pad');
  const [embedTheme, setEmbedTheme] = useState<'light' | 'dark'>(() =>
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
      ? 'dark'
      : 'light'
  );
  const [isDownloadingWebp, setIsDownloadingWebp] = useState(false);

  const tabIndicator = useSlidingIndicator<ModalTab>(activeTab, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const citations = useMemo(() => {
    if (!payload) return [];
    const today = new Date().toISOString().split('T')[0];
    const year = today.slice(0, 4);
    const shortVerse = payload.verseLines.slice(0, 2).join(' / ');
    return [
      {
        id: 'wiki',
        label: 'Wikipedia ({{cite web}})',
        text: `{{cite web |title=${payload.title} — ${payload.granthaLabel} |author=${payload.author} |website=Vrindopnishad (वृन्दोपनिषद् 2.0) |url=${payload.canonicalUrl} |access-date=${today} |quote=${shortVerse}}}`,
      },
      {
        id: 'apa',
        label: 'APA (7th Edition)',
        text: `${payload.author}. (${year}). "${payload.title}" [${payload.granthaLabel}]. Vrindopnishad Digital Corpus. ${payload.canonicalUrl}`,
      },
      {
        id: 'mla',
        label: 'MLA (9th Edition)',
        text: `${payload.author}. "${payload.title}." ${payload.granthaLabel}, Vrindopnishad, ${payload.canonicalUrl}. Accessed ${today}.`,
      },
      {
        id: 'chicago',
        label: 'Chicago Style',
        text: `${payload.author}. "${payload.title}." In ${payload.granthaLabel}. Vrindopnishad. Accessed ${today}. ${payload.canonicalUrl}.`,
      },
      {
        id: 'markdown',
        label: 'Markdown / Blog Link',
        text: `[${payload.title} — ${payload.author} (${payload.granthaLabel})](${payload.canonicalUrl})`,
      },
      {
        id: 'url',
        label: 'Canonical URL',
        text: payload.canonicalUrl,
      },
    ];
  }, [payload]);

  const embedCode = useMemo(() => {
    if (!payload) return { script: '', iframe: '', previewUrl: '' };
    const padAttr = embedScope === 'daily' ? 'daily' : payload.slug;
    const previewUrl =
      embedScope === 'daily'
        ? `https://bhav.vrindopnishad.in/embed/daily?theme=${embedTheme}`
        : `https://bhav.vrindopnishad.in/embed/pad/${encodeURIComponent(payload.slug)}?theme=${embedTheme}`;

    const script = `<div data-vrind-pad="${padAttr}" data-theme="${embedTheme}"></div>\n<script async src="https://bhav.vrindopnishad.in/embed.js"></script>`;
    const iframe = `<iframe src="${previewUrl}" title="${payload.title} — वृन्दोपनिषद्" loading="lazy" style="width:100%;min-height:240px;border:0;border-radius:18px;"></iframe>`;
    return { script, iframe, previewUrl };
  }, [payload, embedScope, embedTheme]);

  if (!isOpen || !payload) return null;

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1800);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const handleDownloadWebpPoster = async () => {
    if (isDownloadingWebp) return;
    setIsDownloadingWebp(true);
    try {
      const res = await fetch(payload.posterUrl);
      const svgText = await res.text();
      const svgBlob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
      const blobUrl = URL.createObjectURL(svgBlob);

      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Poster image decode failed'));
        img.src = blobUrl;
      });

      const canvas = document.createElement('canvas');
      canvas.width = 1200;
      canvas.height = 800;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, 1200, 800);
        const webpBlob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), 'image/webp', 0.92)
        );
        if (webpBlob) {
          const dlUrl = URL.createObjectURL(webpBlob);
          const a = document.createElement('a');
          a.href = dlUrl;
          a.download = `${payload.slug}-vrindopnishad.webp`;
          a.click();
          URL.revokeObjectURL(dlUrl);
        }
      }
      URL.revokeObjectURL(blobUrl);
    } catch {
      window.open(payload.posterUrl, '_blank', 'noopener');
    } finally {
      setIsDownloadingWebp(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-5 bg-black/60"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cite-embed-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88dvh] flex flex-col rounded-[24px] bg-[#FFFDF9] dark:bg-[#140F0A] border border-amber-200/80 dark:border-amber-800/40 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-amber-100 dark:border-amber-900/40">
          <div>
            <h2
              id="cite-embed-modal-title"
              className="text-base sm:text-lg font-serif font-bold text-[#1C140D] dark:text-[#FEF08A]"
            >
              उद्धरण, वेबसाइट विजेट व पद चित्र
            </h2>
            <p className="text-xs text-neutral-600 dark:text-neutral-400">
              {payload.title} • {payload.author}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="बंद करें"
            className="w-10 h-10 rounded-full flex items-center justify-center bg-[#FAF6EE] dark:bg-[#231910] text-neutral-700 dark:text-neutral-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sliding Tab Switcher */}
        <div className="px-5 pt-3">
          <div
            ref={tabIndicator.containerRef}
            role="tablist"
            aria-label="Citation and Embed Tools"
            className="relative grid grid-cols-3 p-1 rounded-full bg-[#FAF6EE] dark:bg-[#231910] border border-amber-200/70 dark:border-amber-800/40"
          >
            <div
              aria-hidden="true"
              className="absolute top-1 bottom-1 left-0 rounded-full bg-[#1C140D] dark:bg-[#FEF08A] transition-[transform,width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={tabIndicator.pillStyle}
            />
            {[
              { id: 'cite' as ModalTab, label: 'उद्धरण (Cite)', icon: BookOpen },
              { id: 'embed' as ModalTab, label: 'विजेट (Embed)', icon: Code2 },
              { id: 'poster' as ModalTab, label: 'पद चित्र (Poster)', icon: ImageIcon },
            ].map((t) => {
              const Icon = t.icon;
              const isSelected = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  ref={tabIndicator.setItemRef(t.id)}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActiveTab(t.id)}
                  className={`relative z-10 flex items-center justify-center gap-1.5 py-2 px-3 rounded-full text-xs sm:text-sm font-serif font-semibold cursor-pointer transition-colors ${
                    isSelected
                      ? 'text-[#FEF08A] dark:text-[#1C140D]'
                      : 'text-[#6B5640] dark:text-[#C8B8A2]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {activeTab === 'cite' && (
            <div className="space-y-2.5">
              <p className="text-xs text-neutral-600 dark:text-neutral-300 font-serif">
                शोध पत्र, विकिपीडिया, ब्लॉग या लेख में इस पावन पद का प्रामाणिक संदर्भ जोड़ने के लिए एक क्लिक में कॉपी करें:
              </p>
              {citations.map((item) => (
                <div
                  key={item.id}
                  className="p-3.5 rounded-[16px] bg-[#FAF6EE] dark:bg-[#1C140D] border border-amber-200/60 dark:border-amber-800/30 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#92400E] dark:text-[#FDE047]">
                      {item.label}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(item.id, item.text)}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-[#1C140D] text-[#FEF08A] dark:bg-[#FEF08A] dark:text-[#1C140D] cursor-pointer"
                    >
                      {copiedId === item.id ? (
                        <>
                          <Check className="w-3 h-3" />
                          <span>कॉपी हुआ</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>कॉपी करें</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="text-[11px] sm:text-xs font-mono whitespace-pre-wrap break-all text-neutral-700 dark:text-neutral-300 select-all">
                    {item.text}
                  </pre>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'embed' && (
            <div className="space-y-3.5">
              <p className="text-xs text-neutral-600 dark:text-neutral-300 font-serif">
                अपने मंदिर, आश्रम, ब्लॉग या वेबसाइट पर "आज का पावन पद" या यह पद सीधे प्रदर्शित करें:
              </p>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setEmbedScope('pad')}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                    embedScope === 'pad'
                      ? 'bg-[#1C140D] text-[#FEF08A] dark:bg-[#FEF08A] dark:text-[#1C140D]'
                      : 'bg-[#FAF6EE] text-[#6B5640] dark:bg-[#231910] dark:text-[#C8B8A2]'
                  }`}
                >
                  केवल यह पद
                </button>
                <button
                  type="button"
                  onClick={() => setEmbedScope('daily')}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                    embedScope === 'daily'
                      ? 'bg-[#1C140D] text-[#FEF08A] dark:bg-[#FEF08A] dark:text-[#1C140D]'
                      : 'bg-[#FAF6EE] text-[#6B5640] dark:bg-[#231910] dark:text-[#C8B8A2]'
                  }`}
                >
                  प्रतिदिन बदलने वाला पद (Daily)
                </button>
                <button
                  type="button"
                  onClick={() => setEmbedTheme((t) => (t === 'light' ? 'dark' : 'light'))}
                  className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#FAF6EE] text-[#6B5640] dark:bg-[#231910] dark:text-[#C8B8A2] cursor-pointer"
                >
                  थीम: {embedTheme === 'light' ? 'Light' : 'Dark'}
                </button>
              </div>

              <div className="rounded-[16px] overflow-hidden border border-amber-200/60 dark:border-amber-800/30">
                <iframe
                  src={embedCode.previewUrl}
                  title="Embed Preview"
                  className="w-full h-[230px] border-0"
                />
              </div>

              {[
                { id: 'embed-script', label: 'HTML + Script (Auto-Height)', code: embedCode.script },
                { id: 'embed-iframe', label: 'Direct <iframe>', code: embedCode.iframe },
              ].map((snip) => (
                <div
                  key={snip.id}
                  className="p-3.5 rounded-[16px] bg-[#FAF6EE] dark:bg-[#1C140D] border border-amber-200/60 dark:border-amber-800/30 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#92400E] dark:text-[#FDE047]">
                      {snip.label}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(snip.id, snip.code)}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-[#1C140D] text-[#FEF08A] dark:bg-[#FEF08A] dark:text-[#1C140D] cursor-pointer"
                    >
                      {copiedId === snip.id ? (
                        <>
                          <Check className="w-3 h-3" />
                          <span>कॉपी हुआ</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>कोड कॉपी</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="text-[11px] font-mono whitespace-pre-wrap break-all text-neutral-700 dark:text-neutral-300">
                    {snip.code}
                  </pre>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'poster' && (
            <div className="space-y-3.5">
              <div className="rounded-[16px] overflow-hidden border border-amber-200/70 dark:border-amber-800/40 bg-[#FAF6EE]">
                <img
                  src={payload.posterUrl}
                  alt={`${payload.title} — ${payload.author} (${payload.granthaLabel}) देवनागरी पद चित्र`}
                  width={1200}
                  height={800}
                  className="w-full h-auto block"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleDownloadWebpPoster}
                  disabled={isDownloadingWebp}
                  aria-busy={isDownloadingWebp}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs sm:text-sm font-serif font-bold bg-[#1C140D] text-[#FEF08A] dark:bg-[#FEF08A] dark:text-[#1C140D] cursor-pointer disabled:opacity-60"
                >
                  {isDownloadingWebp ? (
                    <IOSSpinner size="xs" theme="current" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  <span>{isDownloadingWebp ? 'तैयार हो रहा है...' : 'WebP चित्र डाउनलोड (1200×800)'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy('poster-url', payload.posterUrl)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs sm:text-sm font-serif font-semibold bg-[#FAF6EE] dark:bg-[#231910] text-[#1C140D] dark:text-[#F5EFE6] border border-amber-200/70 dark:border-amber-800/40 cursor-pointer"
                >
                  {copiedId === 'poster-url' ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedId === 'poster-url' ? 'लिंक कॉपी हुआ' : 'चित्र लिंक कॉपी'}</span>
                </button>
                <a
                  href={payload.posterUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs sm:text-sm font-serif font-semibold bg-[#FAF6EE] dark:bg-[#231910] text-[#92400E] dark:text-[#FEF08A] border border-amber-200/70 dark:border-amber-800/40"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>पूरा चित्र खोलें</span>
                </a>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
