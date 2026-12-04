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
      className="fixed inset-x-3 bottom-3 sm:inset-x-auto sm:right-5 sm:bottom-5 z-[100] pointer-events-none sm:max-w-[390px]"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      {/* Concentric geometry: outer rounded-[24px], padding p-3.5 (14px) -> inner pill actions rounded-full */}
      <div className="pointer-events-auto rounded-[24px] border border-amber-900/12 bg-[#FFFDF9] p-3.5 shadow-[0_12px_36px_rgba(24,24,27,0.14)] dark:border-amber-700/35 dark:bg-[#171310] dark:shadow-[0_14px_40px_rgba(0,0,0,0.55)]">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-serif text-[13px] font-bold text-[#18181B] dark:text-[#FFF8EE]">
            गोपनीयता विकल्प · Privacy
          </h2>
          <a
            href="/privacy"
            className="text-[11px] font-semibold text-amber-800 hover:underline dark:text-amber-300 shrink-0"
          >
            नीति · Policy
          </a>
        </div>
        <p className="mt-1 text-[11.5px] leading-relaxed text-neutral-600 dark:text-neutral-300 font-laila">
          अनुमति पर ही सामान्य पृष्ठ-दर्शन हेतु Analytics सक्रिय होगा; आपका पाठ व जप पूर्णतः निजी रहता है।
        </p>
        <div className="mt-3 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => chooseConsent('denied')}
            className="h-9 rounded-full border border-neutral-300/90 px-3.5 text-[11.5px] font-semibold text-neutral-700 transition-colors hover:bg-neutral-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800 cursor-pointer"
          >
            इंकार · Decline
          </button>
          <button
            type="button"
            onClick={() => chooseConsent('granted')}
            className="h-9 rounded-full bg-[#FEF08A] px-4 text-[11.5px] font-bold text-[#422006] vrind-on-gold transition-colors hover:bg-[#FDE047] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700 cursor-pointer"
          >
            अनुमति दें · Allow
          </button>
        </div>
      </div>
    </aside>
  );
}

export default AnalyticsConsentManager;
