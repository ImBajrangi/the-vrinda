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
import { useKeyboardOpen } from '../../hooks/useKeyboardOpen';

type ConsentState = AnalyticsConsent | 'unknown';

export interface AnalyticsConsentManagerProps {
  /** Mirrors Mobile FloatingNavbar visibility so card glides cleanly alongside bottom chrome */
  isChromeVisible?: boolean;
  /** Shifts upward gracefully when FloatingAudioPlayer dock is visible */
  isAudioDockOpen?: boolean;
}

export function AnalyticsConsentManager({
  isChromeVisible = true,
  isAudioDockOpen = false,
}: AnalyticsConsentManagerProps) {
  const [consent, setConsent] = useState<ConsentState>('unknown');
  const [isOpen, setIsOpen] = useState(false);
  const configured = isAnalyticsConfigured();
  const isKeyboardOpen = useKeyboardOpen();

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

  // Match mobile FloatingNavbar clearance smoothly & clear FloatingAudioPlayer dock cleanly on both mobile & desktop
  const mobileBottomClass = isAudioDockOpen
    ? 'bottom-[calc(8.4rem+env(safe-area-inset-bottom,0px))] md:bottom-[92px]'
    : isChromeVisible && !isKeyboardOpen
      ? 'bottom-[calc(4.7rem+env(safe-area-inset-bottom,0px))] md:bottom-5'
      : 'bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] md:bottom-5';

  return (
    <aside
      aria-label="Analytics privacy choices"
      className={`fixed inset-x-0 ${mobileBottomClass} md:inset-x-auto md:right-5 z-[100] px-2.5 max-w-md w-full mx-auto md:w-auto md:max-w-[390px] md:px-0 pointer-events-none transition-[bottom] duration-[340ms] ease-[cubic-bezier(0.22,1,0.36,1)]`}
    >
      {/* Concentric geometry: outer rounded-[24px], padding p-3 -> inner pill actions rounded-full, zero heavy shadows */}
      <div className="pointer-events-auto w-full max-w-[368px] mx-auto md:max-w-none rounded-[24px] border border-amber-900/12 dark:border-[#3A3024] bg-[#FFFDF9] dark:bg-[#171310] p-3 sm:p-3.5">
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
