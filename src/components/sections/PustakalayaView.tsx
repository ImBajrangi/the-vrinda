import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Download,
  ExternalLink,
  FileText,
  Search,
  Sparkles,
  X,
  ArrowLeft,
} from 'lucide-react';
import {
  PUSTAKALAYA_BOOKS,
  PUSTAKALAYA_CATEGORIES,
  PustakalayaBook,
  PustakalayaCategory,
  PustakalayaVolume,
} from '../../data/pustakalayaCatalog';
import { useSlidingIndicator } from '../../hooks/useSlidingIndicator';

interface PustakalayaViewProps {
  onNavigateHome?: () => void;
  onNavigatePath?: (path: string) => void;
}

export const PustakalayaView: React.FC<PustakalayaViewProps> = ({
  onNavigateHome,
  onNavigatePath,
}) => {
  const [category, setCategory] = useState<PustakalayaCategory>('all');
  const [query, setQuery] = useState('');
  const [previewVolume, setPreviewVolume] = useState<{ book: PustakalayaBook; vol: PustakalayaVolume } | null>(null);

  const catSlider = useSlidingIndicator(category, [PUSTAKALAYA_CATEGORIES.length]);

  const filteredBooks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PUSTAKALAYA_BOOKS.filter((book) => {
      if (category !== 'all' && book.category !== category) return false;
      if (!q) return true;
      return (
        book.titleDevanagari.toLowerCase().includes(q) ||
        book.titleEnglish.toLowerCase().includes(q) ||
        book.author.toLowerCase().includes(q) ||
        book.summary.toLowerCase().includes(q) ||
        book.highlights.some((h) => h.toLowerCase().includes(q))
      );
    });
  }, [category, query]);

  return (
    <section
      aria-label="पवित्र ग्रंथ पुस्तकालय (Sacred PDF Pustakalaya)"
      className="w-full max-w-6xl mx-auto py-3 sm:py-5 space-y-5"
    >
      {/* Header Banner */}
      <div
        style={{ cornerShape: 'squircle' } as React.CSSProperties}
        className="rounded-[24px] bg-[#FFFDF9] dark:bg-[#191410] border border-amber-900/10 dark:border-[#3A3024] p-4 sm:p-6 shadow-2xs space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold text-[11px] font-serif font-bold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>पावन ग्रंथ एवं PDF पुस्तकालय</span>
            </div>
            <h1 className="font-rozha text-2xl sm:text-[32px] text-[#18181B] dark:text-[#F4EFE6] leading-tight pt-1">
              श्री वृन्दोपनिषद् ग्रंथ पुस्तकालय
            </h1>
            <p className="text-xs sm:text-sm font-serif text-stone-600 dark:text-[#B8AFA0] max-w-2xl leading-relaxed">
              गीताप्रेस एवं वैष्णव परम्परा के ११ प्रामाणिक ग्रंथ — श्री रामचरितमानस, साधक संजीवनी, सम्पूर्ण श्री भक्तमाल (१,००६ पृष्ठ), शुक सुधा, सुन्दरकाण्ड, रामरक्षा व विष्णु सहस्रनाम निःशुल्क पठन व डाउनलोड हेतु उपलब्ध हैं।
            </p>
          </div>
          {onNavigateHome && (
            <button
              type="button"
              onClick={onNavigateHome}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#FAF6EE] dark:bg-[#241D15] text-stone-700 dark:text-[#D6CEC2] border border-amber-900/10 dark:border-[#3A3024] text-xs font-serif font-semibold cursor-pointer active:scale-95 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>मुख्य साधना पृष्ठ</span>
            </button>
          )}
        </div>

        {/* Search + Sliding Filter Pills */}
        <div className="flex flex-col md:flex-row md:items-center gap-3 pt-1">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ग्रंथ का नाम, लेखक या विषय खोजें (जैसे: भक्तमाल, सुन्दरकाण्ड, गीता)..."
              aria-label="पुस्तकालय में ग्रंथ खोजें"
              className="w-full h-10 pl-10 pr-4 rounded-full bg-[#FAF6EE] dark:bg-[#241D15] border border-amber-900/10 dark:border-[#3A3024] text-xs sm:text-sm font-serif text-[#18181B] dark:text-[#F4EFE6] placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-amber-400/40"
            />
          </div>

          <div
            ref={catSlider.containerRef}
            role="tablist"
            aria-label="पुस्तकालय श्रेणियाँ"
            className="relative inline-flex items-center overflow-x-auto no-scrollbar rounded-full bg-[#FAF6EE] dark:bg-[#241D15] border border-amber-900/10 dark:border-[#3A3024] p-1 shrink-0"
          >
            {catSlider.pillStyle.ready && (
              <span
                aria-hidden="true"
                style={{
                  transform: `translate3d(${catSlider.pillStyle.left}px, 0, 0)`,
                  width: `${catSlider.pillStyle.width}px`,
                }}
                className="absolute left-0 top-1 bottom-1 rounded-full bg-[#FEF08A] transition-[transform,width] duration-[300ms] ease-[cubic-bezier(0.22,1,0.36,1)] pointer-events-none"
              />
            )}
            {PUSTAKALAYA_CATEGORIES.map((c) => {
              const active = category === c.id;
              return (
                <button
                  key={c.id}
                  ref={catSlider.setItemRef(c.id)}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategory(c.id)}
                  className={`relative z-10 px-3 sm:px-3.5 h-8 rounded-full font-serif text-xs whitespace-nowrap transition-colors cursor-pointer touch-manipulation ${
                    active ? 'text-[#422006] font-bold vrind-on-gold' : 'text-stone-600 dark:text-[#C4BCAE] font-medium'
                  }`}
                >
                  {c.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Books Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredBooks.map((book) => (
          <article
            key={book.id}
            style={{ cornerShape: 'squircle' } as React.CSSProperties}
            className="rounded-[24px] bg-[#FFFDF9] dark:bg-[#191410] border border-amber-900/10 dark:border-[#3A3024] p-4 sm:p-5 flex flex-col justify-between gap-4 shadow-2xs"
          >
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FAF6EE] dark:bg-[#241D15] border border-amber-900/10 dark:border-[#3A3024] text-[10.5px] font-serif font-semibold text-amber-900 dark:text-[#FACC15]">
                  {book.categoryLabel}
                </span>
                <span className="text-[11px] font-mono text-stone-500 dark:text-[#A3998B]">
                  {book.totalPages} पृष्ठ · {book.language}
                </span>
              </div>

              <h2 className="font-serif font-bold text-base sm:text-lg text-[#18181B] dark:text-[#F4EFE6] leading-snug">
                {book.titleDevanagari}
              </h2>
              <p className="text-xs font-serif text-amber-800/90 dark:text-[#FCD34D]">
                रचयिता / प्रकाशन: {book.author} · {book.publisher}
              </p>
              <p className="text-xs sm:text-[13px] font-laila text-stone-700 dark:text-[#D6CEC2] leading-relaxed">
                {book.summary}
              </p>

              <div className="flex flex-wrap gap-1.5 pt-1">
                {book.highlights.map((h) => (
                  <span
                    key={h}
                    className="px-2.5 py-0.5 rounded-full bg-[#FAF8F4] dark:bg-[#221B14] border border-amber-900/10 dark:border-[#3A3024] text-[10.5px] font-serif text-stone-600 dark:text-[#C4BCAE]"
                  >
                    ✦ {h}
                  </span>
                ))}
              </div>
            </div>

            {/* Volume Actions (Concentric nested pills/buttons: 24 outer - 16/20 pad -> rounded-full or 12px) */}
            <div className="space-y-2 pt-2 border-t border-amber-900/10 dark:border-[#3A3024]">
              <div className="flex flex-wrap gap-2">
                {book.volumes.map((vol) => (
                  <div key={vol.pdfPath} className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPreviewVolume({ book, vol })}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#FEF08A] hover:bg-[#FDE047] text-[#422006] vrind-on-gold text-xs font-serif font-bold cursor-pointer active:scale-95 transition-colors"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>{book.volumes.length > 1 ? `पढ़ें · ${vol.label}` : 'PDF यहीं पढ़ें'}</span>
                    </button>
                    <a
                      href={vol.pdfPath}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#FAF6EE] dark:bg-[#241D15] hover:bg-[#F3EDE0] dark:hover:bg-[#31281E] text-stone-700 dark:text-[#D6CEC2] border border-amber-900/10 dark:border-[#3A3024] text-[11px] font-serif font-semibold no-underline active:scale-95 transition-colors"
                      title={`${book.titleDevanagari} — प्रत्यक्ष PDF खोलें`}
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>सीधा PDF</span>
                    </a>
                    <a
                      href={`${vol.pdfPath}?download=1`}
                      download
                      rel="nofollow"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#FAF6EE] dark:bg-[#241D15] hover:bg-[#F3EDE0] dark:hover:bg-[#31281E] text-stone-700 dark:text-[#D6CEC2] border border-amber-900/10 dark:border-[#3A3024] text-[11px] font-mono no-underline active:scale-95 transition-colors"
                      title={`${vol.label} डाउनलोड करें (${vol.sizeLabel})`}
                    >
                      <Download className="w-3 h-3" />
                      <span>{vol.sizeLabel}</span>
                    </a>
                  </div>
                ))}

                {book.webReaderPath && onNavigatePath && (
                  <button
                    type="button"
                    onClick={() => onNavigatePath(book.webReaderPath!)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white dark:bg-[#221B14] border border-amber-900/15 dark:border-[#3A3024] text-amber-900 dark:text-[#FEF08A] text-xs font-serif font-semibold cursor-pointer active:scale-95 transition-colors"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>पाठ कक्ष में खोलें</span>
                  </button>
                )}
              </div>
            </div>
          </article>
        ))}
      </div>

      {/* Inline PDF Reader Overlay Modal (Solid surface, Zero GPU blur) */}
      {previewVolume && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={previewVolume.book.titleDevanagari}
          className="fixed inset-0 z-[95] bg-black/75 p-2 sm:p-5 flex items-center justify-center"
          onClick={() => setPreviewVolume(null)}
        >
          <div
            className="w-full max-w-5xl h-[88vh] rounded-[24px] bg-[#FFFDF9] dark:bg-[#191410] border border-amber-900/15 dark:border-[#3A3024] flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-amber-900/10 dark:border-[#3A3024] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-serif font-bold text-sm sm:text-base text-[#18181B] dark:text-[#F4EFE6] truncate">
                  {previewVolume.book.titleDevanagari}
                </h3>
                <p className="text-[11px] font-mono text-stone-500 dark:text-[#A3998B]">
                  {previewVolume.vol.label} · {previewVolume.vol.pages} पृष्ठ · {previewVolume.vol.sizeLabel}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewVolume.vol.pdfPath}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold text-xs font-serif font-bold no-underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">नए टैब में खोलें</span>
                </a>
                <a
                  href={`${previewVolume.vol.pdfPath}?download=1`}
                  download
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#FAF6EE] dark:bg-[#241D15] text-stone-700 dark:text-[#D6CEC2] border border-amber-900/10 dark:border-[#3A3024] text-xs font-serif font-semibold no-underline"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">डाउनलोड</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewVolume(null)}
                  aria-label="बंद करें"
                  className="w-8 h-8 rounded-full bg-[#FAF6EE] dark:bg-[#241D15] text-stone-700 dark:text-[#D6CEC2] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <iframe
              src={previewVolume.vol.pdfPath}
              title={previewVolume.book.titleDevanagari}
              className="w-full flex-1 bg-neutral-100 dark:bg-[#120E0B] border-0"
            />
          </div>
        </div>
      )}
    </section>
  );
};
