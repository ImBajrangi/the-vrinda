import React, { useState, useEffect } from 'react';
import { IOSSpinner } from '../common/IOSActivityIndicator';
import {
  getCachedDevotionalSummarySync,
  getDevotionalSummary,
  DevotionalSummaryRequest,
} from '../../services/devotionalSummaryService';
import { Sparkles } from 'lucide-react';
import { SacredPad } from '../../types/devotional';
import { sanitizeSacredText } from '../../services/sacredDatabase';

interface InlinePurportCardProps {
  pad: SacredPad;
  isOpen: boolean;
  /** When false (e.g. initial shloka spotlight mount), reads cache/translation silently without firing background Groq calls */
  autoFetch?: boolean;
}

const EPIC_COLLECTION_IDS = new Set([
  'valmiki-ramayana',
  'shrimad-bhagavatam',
  'ramcharitmanas',
  'bhagavad-gita',
  'durga-saptashati',
]);

export const InlinePurportCard: React.FC<InlinePurportCardProps> = ({
  pad,
  isOpen,
  autoFetch = true,
}) => {
  const [hasOpenedOnce, setHasOpenedOnce] = useState(isOpen);
  const [summary, setSummary] = useState<string>('');
  const [loading, setLoading] = useState(false);

  const isEpic = EPIC_COLLECTION_IDS.has(pad.collectionId || '');
  const embeddedTranslation =
    pad.purport?.trim() ||
    pad.hindiMeaning?.trim() ||
    (pad.verses || [])
      .flatMap((v) => v.linesEnglish || [])
      .filter(Boolean)
      .join(' ')
      .trim();

  useEffect(() => {
    if (isOpen) setHasOpenedOnce(true);
  }, [isOpen]);

  const req: DevotionalSummaryRequest = {
    id: pad.id,
    text:
      pad.verses?.map((v) => v.linesDevanagari?.join(' ')).filter(Boolean).join('\n') ||
      pad.titleDevanagari,
    source: pad.collectionId || pad.rag,
    author: pad.author,
    type: isEpic ? 'verse' : 'pad',
    fallbackText: isEpic
      ? embeddedTranslation ||
        `${pad.chapterName || pad.titleDevanagari} — इस पावन श्लोक के शास्त्रीय भाव एवं प्रसंग का चिंतन करें।`
      : 'श्री युगल रस का यह पावन पद अंतःकरण में असीम शांति और दिव्य प्रेम का संचार करता है।',
    collectionId: pad.collectionId,
    padId: pad.id,
    stanzaNumber: 1,
  };

  const handleGenerateOnDemand = async () => {
    if (loading) return;
    setLoading(true);
    try {
      const res = await getDevotionalSummary(req);
      setSummary(res.summary);
    } catch {
      setSummary(req.fallbackText || '');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const peek = getCachedDevotionalSummarySync(req);
    if (peek) {
      setSummary(peek);
      setLoading(false);
      return;
    }
    if (embeddedTranslation) {
      setSummary(embeddedTranslation);
      setLoading(false);
      return;
    }
    if (!autoFetch) {
      setSummary('');
      setLoading(false);
      return;
    }
    setLoading(true);
    getDevotionalSummary(req)
      .then((res) => setSummary(res.summary))
      .catch(() => setSummary(req.fallbackText || ''))
      .finally(() => setLoading(false));
  }, [isOpen, pad.id, autoFetch, embeddedTranslation]);

  if (!hasOpenedOnce && !isOpen) return null;

  const displayText = sanitizeSacredText(summary || req.fallbackText || '');

  return (
    <div
      className={`accordion-slide-container ${isOpen ? 'is-open mt-3' : 'is-closed'}`}
      aria-hidden={!isOpen}
      inert={!isOpen ? true : undefined}
    >
      <div className="accordion-slide-content">
        <div className="accordion-slide-card p-4 rounded-xl bg-amber-50/70 border border-amber-200/80 text-neutral-800 space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900 uppercase font-mono tracking-wider">
              <Sparkles className="w-3.5 h-3.5 text-amber-700" />
              <span>{isEpic && embeddedTranslation && !summary ? 'श्लोक अर्थ (Translation)' : 'भावार्थ एवं चिंतन (Purport)'}</span>
            </div>
            {!autoFetch && !summary && (
              <button
                type="button"
                disabled={loading}
                aria-busy={loading}
                onClick={handleGenerateOnDemand}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1C140D] hover:bg-[#2F2217] text-[#FEF08A] text-[11px] font-serif font-bold cursor-pointer disabled:opacity-70 transition-colors"
              >
                {loading ? <IOSSpinner size="xs" theme="current" /> : <Sparkles className="w-3 h-3" />}
                <span>{loading ? 'भावार्थ बन रहा है...' : 'हिंदी भावार्थ उत्पन्न करें'}</span>
              </button>
            )}
          </div>
          {loading ? (
            <div className="py-3 flex items-center justify-center gap-2 text-xs text-amber-800">
              <IOSSpinner size="xs" theme="amber" />
              <span>भावार्थ संकलित हो रहा है...</span>
            </div>
          ) : (
            <p className="text-sm sm:text-base leading-relaxed text-neutral-800 font-devanagari">
              {displayText}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

