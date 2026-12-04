import { useEffect, useState } from 'react';
import {
  AnalyticsConsent,
  getStoredAnalyticsConsent,
  isAnalyticsConfigured,
  saveAnalyticsConsent,
  startAnalytics,
  stopAnalytics,
  subscribeToAnalyticsPreferences,
} from '../../services/analytics';

type ConsentState = AnalyticsConsent | 'unknown';

export function AnalyticsConsentManager() {
  const [consent, setConsent] = useState<ConsentState>('unknown');
  const [isOpen, setIsOpen] = useState(false);
  const configured = isAnalyticsConfigured();

  useEffect(() => {
    if (!configured) return;
    const savedConsent = getStoredAnalyticsConsent();
    setConsent(savedConsent ?? 'unknown');
    setIsOpen(savedConsent === null);
  }, [configured]);

  useEffect(() => {
    if (consent === 'granted') return startAnalytics();
    if (consent === 'denied') stopAnalytics();
    return undefined;
  }, [consent]);

  useEffect(() => subscribeToAnalyticsPreferences(() => setIsOpen(true)), []);

  const chooseConsent = (nextConsent: AnalyticsConsent) => {
    saveAnalyticsConsent(nextConsent);
    if (nextConsent === 'denied') stopAnalytics();
    setConsent(nextConsent);
    setIsOpen(false);
  };

  if (!configured || !isOpen) return null;

  return (
    <aside
      aria-label="Analytics privacy choices"
      className="fixed inset-x-0 bottom-0 z-[100] px-3 pb-3 sm:px-5"
      style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
    >
      <div className="mx-auto flex max-w-4xl flex-col gap-4 rounded-[20px] border border-amber-200 bg-[#FFFDF9] p-4 shadow-[0_12px_48px_rgba(0,0,0,0.22)] dark:border-amber-700/70 dark:bg-[#171310] sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="max-w-2xl">
          <h2 className="font-serif text-sm font-bold text-[#18181B] dark:text-[#FFF8EE]">
            गोपनीयता विकल्प · Privacy choices
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-neutral-700 dark:text-neutral-300">
            अनुमति के बाद Google Analytics सामान्य पृष्ठ-खंडों की visits समझने में मदद करता है। हमारा tracking code खोज-पाठ या साधना गतिविधियां नहीं भेजता। Google Analytics helps us understand broad page sections after you allow it.{' '}
            <a href="/privacy" className="font-semibold text-amber-800 underline dark:text-amber-300">
              गोपनीयता नीति · Privacy policy
            </a>
          </p>
        </div>
        <div className="flex shrink-0 flex-col-reverse gap-2 sm:flex-row">
          <button
            type="button"
            onClick={() => chooseConsent('denied')}
            className="min-h-10 rounded-full border border-neutral-300 px-4 py-2 text-xs font-semibold text-neutral-800 transition-colors hover:bg-neutral-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700 dark:border-neutral-600 dark:text-neutral-100 dark:hover:bg-neutral-800"
          >
            इंकार करें · Reject analytics
          </button>
          <button
            type="button"
            onClick={() => chooseConsent('granted')}
            className="min-h-10 rounded-full bg-[#FEF08A] px-4 py-2 text-xs font-bold text-[#78350F] transition-colors hover:bg-[#FDE047] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700"
          >
            अनुमति दें · Allow analytics
          </button>
        </div>
      </div>
    </aside>
  );
}

export default AnalyticsConsentManager;
