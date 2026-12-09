import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bookmark,
  BookOpen,
  Check,
  Clock,
  Download,
  History,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  clearReadingHistory,
  exportSanctuaryProgressBundle,
  getBookmarksAsync,
  getBookmarksSync,
  getLastReadingProgressSync,
  getReadingHistoryAsync,
  getReadingHistorySync,
  importSanctuaryProgressBundle,
  removeBookmarkById,
  subscribeSanctuaryLibrary,
  type ReadingProgressEntry,
  type SacredBookmarkRecord,
} from '../../services/readingProgressService';
import { useSlidingIndicator } from '../../hooks/useSlidingIndicator';
import { useSoftPresence } from '../../hooks/useSoftPresence';
import { formatDevanagariNumerals } from '../../services/cacheService';
import { IOSSpinner } from './IOSActivityIndicator';

export interface SavedSanctuaryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenBookmark: (record: SacredBookmarkRecord) => void;
  onResumeProgress: (entry: ReadingProgressEntry) => void;
}

function formatRelativeTimeHindi(ts: number): string {
  if (!Number.isFinite(ts) || ts <= 0) return 'अभी';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'अभी-अभी';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${formatDevanagariNumerals(mins)} मिनट पूर्व`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${formatDevanagariNumerals(hrs)} घंटे पूर्व`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return 'कल';
  return `${formatDevanagariNumerals(days)} दिन पूर्व`;
}

export const SavedSanctuaryModal: React.FC<SavedSanctuaryModalProps> = ({
  isOpen,
  onClose,
  onOpenBookmark,
  onResumeProgress,
}) => {
  const { isRendered, isClosing } = useSoftPresence(isOpen, 220);
  const [activeTab, setActiveTab] = useState<'bookmarks' | 'history'>('bookmarks');
  const [bookmarks, setBookmarks] = useState<SacredBookmarkRecord[]>(() => getBookmarksSync());
  const [history, setHistory] = useState<ReadingProgressEntry[]>(() => getReadingHistorySync());
  const [lastProgress, setLastProgress] = useState<ReadingProgressEntry | null>(() => getLastReadingProgressSync());
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const backdropPressedRef = useRef(false);

  const { containerRef, setItemRef, pillStyle } = useSlidingIndicator<'bookmarks' | 'history'>(
    isRendered ? activeTab : null,
    [isRendered, bookmarks.length, history.length]
  );

  useEffect(() => {
    if (!isOpen) return;
    setBookmarks(getBookmarksSync());
    setHistory(getReadingHistorySync());
    setLastProgress(getLastReadingProgressSync());

    Promise.all([getBookmarksAsync(), getReadingHistoryAsync()])
      .then(([b, h]) => {
        setBookmarks(b);
        setHistory(h);
        setLastProgress(getLastReadingProgressSync());
      })
      .catch(() => {});

    return subscribeSanctuaryLibrary(() => {
      setBookmarks(getBookmarksSync());
      setHistory(getReadingHistorySync());
      setLastProgress(getLastReadingProgressSync());
    });
  }, [isOpen]);

  useEffect(() => {
    if (!isRendered) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isRendered, onClose]);

  if (!isRendered || typeof document === 'undefined') return null;

  const handleRemoveBookmark = async (id: string) => {
    setBusyActionId(`del:${id}`);
    try {
      const next = await removeBookmarkById(id);
      setBookmarks(next);
      setStatusNotice('बुकमार्क हटाया गया');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleClearHistory = async () => {
    setBusyActionId('clear-history');
    try {
      await clearReadingHistory();
      setHistory([]);
      setStatusNotice('पठन इतिहास साफ़ किया गया');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleExportBundle = async () => {
    setBusyActionId('export');
    try {
      const bundle = await exportSanctuaryProgressBundle();
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `vrindopnisad-sanctuary-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setStatusNotice(`${formatDevanagariNumerals(bundle.bookmarks.length)} बुकमार्क व ${formatDevanagariNumerals(bundle.history.length)} इतिहास सहेजा गया`);
    } catch {
      setStatusNotice('बैकअप सहेजने में त्रुटि आई');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusyActionId('import');
    try {
      const rawText = await file.text();
      const parsed = JSON.parse(rawText);
      const res = await importSanctuaryProgressBundle(parsed);
      setBookmarks(getBookmarksSync());
      setHistory(getReadingHistorySync());
      setLastProgress(getLastReadingProgressSync());
      setStatusNotice(`${formatDevanagariNumerals(res.bookmarksCount)} बुकमार्क और ${formatDevanagariNumerals(res.historyCount)} इतिहास पुनर्स्थापित`);
    } catch {
      setStatusNotice('अमान्य बैकअप फ़ाइल — कृपया मान्य .json चुनें');
    } finally {
      setBusyActionId(null);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="सहेजे गए बुकमार्क व पठन इतिहास"
      onMouseDown={(e) => {
        backdropPressedRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (backdropPressedRef.current && e.target === e.currentTarget) {
          onClose();
        }
        backdropPressedRef.current = false;
      }}
      className={`fixed inset-0 z-[105] bg-black/55 flex items-end sm:items-center justify-center p-0 sm:p-4 transition-opacity ${
        isClosing ? 'modal-backdrop-exit' : 'modal-backdrop-enter'
      }`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-2xl bg-[#FFFDF9] dark:bg-[#191410] text-[#18181B] dark:text-[#F4EFE6] rounded-t-[28px] sm:rounded-[28px] border border-amber-900/12 dark:border-[#3A3024] max-h-[88dvh] flex flex-col overflow-hidden p-4 sm:p-5 space-y-3.5 ${
          isClosing ? 'sheet-exit' : 'modal-dialog-enter'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full bg-[#FEF08A] text-[#78350F] flex items-center justify-center shrink-0">
              <Bookmark className="w-4 h-4 fill-current" />
            </div>
            <div className="min-w-0">
              <h2 className="font-serif font-bold text-base sm:text-lg truncate">
                सहेजे गए पाठ व पठन इतिहास
              </h2>
              <p className="text-[11px] font-mono text-neutral-500 dark:text-[#B8AE9F] truncate">
                Bookmarks · Exact Resume Position · Cross-Device Backup
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="बन्द करें"
            className="w-8 h-8 rounded-full bg-[#FAF6EE] dark:bg-[#241D15] hover:bg-[#EFE7D8] dark:hover:bg-[#31281E] flex items-center justify-center text-neutral-700 dark:text-[#D6CEC2] cursor-pointer transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Active Continue Reading Hero Pill Card */}
        {lastProgress && (
          <div className="rounded-[16px] bg-[#FAF8F4] dark:bg-[#241D15] border border-amber-900/10 dark:border-[#3A3024] p-3 flex items-center justify-between gap-3 shrink-0">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[10.5px] font-mono font-bold text-amber-800 dark:text-[#FACC15]">
                <Clock className="w-3 h-3 shrink-0" />
                <span>जहाँ छोड़ा था ({formatRelativeTimeHindi(lastProgress.updatedAt)})</span>
                {typeof lastProgress.stanzaIndex === 'number' && (
                  <span>• चरण {formatDevanagariNumerals(lastProgress.stanzaIndex + 1)}</span>
                )}
              </div>
              <p className="font-serif font-bold text-sm text-[#18181B] dark:text-[#F4EFE6] truncate mt-0.5">
                {lastProgress.title}
              </p>
              {lastProgress.subtitle && (
                <p className="text-[11px] text-neutral-500 dark:text-[#B8AE9F] truncate">
                  {lastProgress.subtitle}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                onResumeProgress(lastProgress);
                onClose();
              }}
              className="h-9 px-3.5 rounded-full bg-[#1C140D] hover:bg-[#2F2217] text-[#FEF08A] text-xs font-serif font-bold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>जारी रखें</span>
            </button>
          </div>
        )}

        {/* Sliding Tab Switcher: Bookmarks vs History */}
        <div className="flex items-center justify-between gap-2 shrink-0">
          <div
            ref={containerRef}
            role="tablist"
            aria-label="बुकमार्क व इतिहास चुनें"
            className="relative flex-1 flex items-center p-1 rounded-full bg-[#FAF6EE] dark:bg-[#241D15] border border-amber-900/10 dark:border-[#3A3024]"
          >
            {pillStyle.ready && (
              <span
                aria-hidden="true"
                className="absolute top-1 bottom-1 left-0 rounded-full bg-[#FEF08A] pointer-events-none transition-[transform,width] duration-[300ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
                style={{
                  width: `${pillStyle.width}px`,
                  transform: `translate3d(${pillStyle.left}px, 0, 0)`,
                }}
              />
            )}

            <button
              ref={setItemRef('bookmarks')}
              type="button"
              role="tab"
              aria-selected={activeTab === 'bookmarks'}
              onClick={() => setActiveTab('bookmarks')}
              className={`relative z-10 flex-1 py-1.5 px-3 rounded-full text-xs font-serif font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'bookmarks'
                  ? 'text-[#422006] font-bold vrind-on-gold'
                  : 'text-[#5C4B3B] dark:text-[#B8AE9F]'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span>बुकमार्क ({formatDevanagariNumerals(bookmarks.length)})</span>
            </button>

            <button
              ref={setItemRef('history')}
              type="button"
              role="tab"
              aria-selected={activeTab === 'history'}
              onClick={() => setActiveTab('history')}
              className={`relative z-10 flex-1 py-1.5 px-3 rounded-full text-xs font-serif font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'history'
                  ? 'text-[#422006] font-bold vrind-on-gold'
                  : 'text-[#5C4B3B] dark:text-[#B8AE9F]'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>पठन इतिहास ({formatDevanagariNumerals(history.length)})</span>
            </button>
          </div>

          {activeTab === 'history' && history.length > 0 && (
            <button
              type="button"
              disabled={busyActionId === 'clear-history'}
              aria-busy={busyActionId === 'clear-history'}
              onClick={handleClearHistory}
              className="h-9 px-3 rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200/70 dark:border-rose-800/60 text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-60"
            >
              {busyActionId === 'clear-history' ? (
                <IOSSpinner size="xs" theme="current" />
              ) : (
                <Trash2 className="w-3.5 h-3.5" />
              )}
              <span>साफ़ करें</span>
            </button>
          )}
        </div>

        {/* Main List Container */}
        <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-0.5 custom-scroll">
          {activeTab === 'bookmarks' ? (
            bookmarks.length === 0 ? (
              <div data-testid="bookmarks-empty-state" className="py-10 text-center space-y-2">
                <Bookmark className="w-7 h-7 mx-auto text-amber-700/50" />
                <p className="font-serif text-sm text-neutral-700 dark:text-[#D6CEC2]">
                  अभी कोई पद या श्लोक बुकमार्क नहीं किया गया है।
                </p>
                <p className="text-xs text-neutral-500 dark:text-[#B8AE9F] max-w-sm mx-auto">
                  पढ़ते समय किसी भी पद या श्लोक पर बुकमार्क आइकन दबाएँ — वह सटीक स्थान सहित यहाँ सुरक्षित रहेगा।
                </p>
              </div>
            ) : (
              bookmarks.map((bm) => (
                <div
                  key={bm.id}
                  data-testid={`bookmark-item-${bm.id}`}
                  className="rounded-[14px] bg-[#FAF8F4] dark:bg-[#241D15] border border-amber-900/10 dark:border-[#3A3024] p-3 flex items-center justify-between gap-2.5"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onOpenBookmark(bm);
                      onClose();
                    }}
                    className="flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold">
                        {bm.kind === 'epic' ? 'महाग्रंथ' : 'पद वाणी'}
                      </span>
                      {typeof bm.stanzaIndex === 'number' && (
                        <span className="text-[10px] font-mono text-amber-800 dark:text-[#FACC15]">
                          चरण {formatDevanagariNumerals(bm.stanzaIndex + 1)}
                        </span>
                      )}
                      {typeof bm.scrollY === 'number' && bm.scrollY > 0 && (
                        <span className="text-[10px] font-mono text-neutral-400">
                          • स्थिति सुरक्षित
                        </span>
                      )}
                    </div>
                    <h3 className="font-serif font-bold text-sm text-[#18181B] dark:text-[#F4EFE6] truncate mt-1">
                      {bm.title}
                    </h3>
                    {bm.subtitle && (
                      <p className="text-[11px] text-neutral-500 dark:text-[#B8AE9F] truncate">
                        {bm.subtitle}
                      </p>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={busyActionId === `del:${bm.id}`}
                    aria-busy={busyActionId === `del:${bm.id}`}
                    aria-label={`बुकमार्क हटाएँ: ${bm.title}`}
                    onClick={() => handleRemoveBookmark(bm.id)}
                    className="w-8 h-8 rounded-full bg-white dark:bg-[#191410] hover:bg-rose-50 text-neutral-500 hover:text-rose-600 border border-amber-900/10 dark:border-[#3A3024] flex items-center justify-center shrink-0 cursor-pointer transition-colors disabled:opacity-60"
                  >
                    {busyActionId === `del:${bm.id}` ? (
                      <IOSSpinner size="xs" theme="current" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              ))
            )
          ) : history.length === 0 ? (
            <div data-testid="history-empty-state" className="py-10 text-center space-y-2">
              <History className="w-7 h-7 mx-auto text-amber-700/50" />
              <p className="font-serif text-sm text-neutral-700 dark:text-[#D6CEC2]">
                पठन इतिहास अभी रिक्त है।
              </p>
              <p className="text-xs text-neutral-500 dark:text-[#B8AE9F]">
                जैसे ही आप कोई पद, स्तोत्र या महाग्रंथ पढ़ेंगे, आपकी प्रगति स्वतः सहेजी जाएगी।
              </p>
            </div>
          ) : (
            history.map((item) => (
              <button
                key={`${item.key}-${item.updatedAt}`}
                type="button"
                onClick={() => {
                  onResumeProgress(item);
                  onClose();
                }}
                className="w-full text-left rounded-[14px] bg-[#FAF8F4] dark:bg-[#241D15] hover:bg-[#F3EDE2] dark:hover:bg-[#31281E] border border-amber-900/10 dark:border-[#3A3024] p-3 flex items-center justify-between gap-2.5 cursor-pointer transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-[10px] font-mono text-amber-800 dark:text-[#FACC15]">
                    <span>{item.kind === 'epic' ? 'महाग्रंथ' : 'पद'}</span>
                    {typeof item.stanzaIndex === 'number' && (
                      <span>• चरण {formatDevanagariNumerals(item.stanzaIndex + 1)}</span>
                    )}
                    {item.chapterName && <span className="truncate">• {item.chapterName}</span>}
                  </div>
                  <h3 className="font-serif font-bold text-sm text-[#18181B] dark:text-[#F4EFE6] truncate mt-0.5">
                    {item.title}
                  </h3>
                  {item.subtitle && (
                    <p className="text-[11px] text-neutral-500 dark:text-[#B8AE9F] truncate">
                      {item.subtitle}
                    </p>
                  )}
                </div>
                <span className="text-[10.5px] font-mono text-neutral-500 dark:text-[#B8AE9F] shrink-0">
                  {formatRelativeTimeHindi(item.updatedAt)}
                </span>
              </button>
            ))
          )}
        </div>

        {/* Cross-Device Export / Restore Bar */}
        <div className="pt-2.5 border-t border-amber-900/10 dark:border-[#3A3024] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5 text-[11px] text-neutral-500 dark:text-[#B8AE9F] min-w-0">
            {statusNotice ? (
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-semibold truncate">
                <Check className="w-3.5 h-3.5 shrink-0" />
                {statusNotice}
              </span>
            ) : (
              <span className="truncate">
                लोकल + मल्टी-टैब सिंक सक्रिय • अन्य डिवाइस पर ले जाने हेतु बैकअप चुनें
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportFile}
              className="hidden"
            />
            <button
              type="button"
              disabled={busyActionId === 'import'}
              aria-busy={busyActionId === 'import'}
              onClick={() => fileInputRef.current?.click()}
              className="h-8 px-3 rounded-full bg-[#FAF6EE] dark:bg-[#241D15] hover:bg-[#EFE7D8] text-xs font-semibold text-[#1C140D] dark:text-[#F4EFE6] border border-amber-900/12 dark:border-[#3A3024] flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {busyActionId === 'import' ? (
                <IOSSpinner size="xs" theme="current" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              <span>आयात</span>
            </button>
            <button
              type="button"
              disabled={busyActionId === 'export'}
              aria-busy={busyActionId === 'export'}
              onClick={handleExportBundle}
              className="h-8 px-3 rounded-full bg-[#1C140D] hover:bg-[#2F2217] text-xs font-semibold text-[#FEF08A] flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {busyActionId === 'export' ? (
                <IOSSpinner size="xs" theme="current" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>बैकअप सहेजें</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
