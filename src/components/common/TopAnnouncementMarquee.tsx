import React, { useState, useEffect } from 'react';
import { computeAshtayamaPhase, formatDevanagariNumerals } from '../../services/cacheService';
import { computePanchangForDate, getInitialSsrNow } from '../../services/panchangService';
import { NavTab } from './FloatingNavbar';

interface TopAnnouncementMarqueeProps {
  isScrolled?: boolean;
  onSelectTab?: (tab: NavTab) => void;
  onOpenSaintsDirectory?: () => void;
  streakDays?: number;
  isVisibleOnMobile?: boolean;
}

interface MarqueeItemData {
  id: string;
  lead?: string;
  text: string;
}

export const TopAnnouncementMarquee: React.FC<TopAnnouncementMarqueeProps> = ({
  streakDays = 1,
  isVisibleOnMobile = true,
}) => {
  // Deterministic SSR initial values matched to <meta name="vrind-ssr-now">, hydrated live on mount
  const [ashtayama, setAshtayama] = useState(() => computeAshtayamaPhase(getInitialSsrNow()));
  const [panchang, setPanchang] = useState(() => computePanchangForDate(getInitialSsrNow()));

  useEffect(() => {
    const syncClock = () => {
      const now = new Date();
      setAshtayama(computeAshtayamaPhase(now));
      setPanchang(computePanchangForDate(now));
    };
    syncClock();
    const timer = setInterval(syncClock, 60000);
    return () => clearInterval(timer);
  }, []);

  const marqueeItems: MarqueeItemData[] = [
    {
      id: 'ashtayama',
      lead: 'श्री धाम वृन्दावन अष्टयाम',
      text: `${ashtayama.nameDevanagari} प्रहर (${ashtayama.timeRange}) • ${ashtayama.descriptionDevanagari}`,
    },
    {
      id: 'panchang',
      lead: 'नित्य पंचांग',
      text: `${panchang.masaDevanagari} ${panchang.pakshaDevanagari} ${panchang.tithiNameDevanagari} • ${panchang.nakshatraDevanagari} नक्षत्र${panchang.specialOccasionDevanagari ? ` • ${panchang.specialOccasionDevanagari}` : ''}`,
    },
    {
      id: 'live-darshan',
      lead: 'श्री दर्शन सेवा',
      text: 'श्री बांके बिहारी मंदिर व श्री राधावल्लभ लाल नित्य दर्शन एवं आरती',
    },
    {
      id: 'literature',
      lead: 'पावन ग्रंथ संग्रह',
      text: '१५,२१३ निकुंज रस पद • २४ रसिक वाणी ग्रंथ (bhav.vrindopnishad.in) एवं ५ सनातन महाग्रंथ (path.vrindopnishad.in)',
    },
    {
      id: 'saints',
      lead: 'रसिक संत मंडल',
      text: '१३१ रसिक संत नामावली, पावन जीवन चरित्र व वाणी',
    },
    {
      id: 'sadhana',
      lead: 'नित्य साधना',
      text: `युगल नाम जप व चिंतन • ${formatDevanagariNumerals(streakDays)}-दिवसीय अखंड निष्ठा`,
    },
  ];

  const renderItemSet = (setKey: string, isClone = false) => (
    <div
      key={setKey}
      aria-hidden={isClone ? 'true' : undefined}
      data-nosnippet={isClone ? 'true' : undefined}
      className="inline-flex items-center pointer-events-none select-none"
    >
      {marqueeItems.map((item) => (
        <div
          key={`${setKey}-${item.id}`}
          className="inline-flex items-center gap-1.5 px-3 py-1 text-xs select-none pointer-events-none cursor-default"
        >
          {item.lead && (
            <span className="font-laila font-bold text-amber-900 whitespace-nowrap">
              {item.lead}:
            </span>
          )}

          <span
            data-ssr-marquee-id={item.id === 'panchang' ? 'panchang' : undefined}
            suppressHydrationWarning={item.id === 'panchang' || item.id === 'ashtayama' || undefined}
            className="font-laila font-medium text-stone-700 whitespace-nowrap"
          >
            {item.text}
          </span>

          {/* Golden Diamond Separator */}
          <span
            aria-hidden="true"
            className="text-amber-500/70 text-[10px] mx-3 shrink-0 select-none"
          >
            ✦
          </span>
        </div>
      ))}
    </div>
  );

  return (
    <aside
      aria-label="Vrindavan Live Announcements Ticker"
      data-nosnippet="true"
      className={`relative z-40 w-full h-7 sm:h-8 bg-[#F6EFE2] text-stone-800 select-none overflow-hidden pointer-events-none cursor-default ${
        isVisibleOnMobile ? 'block' : 'hidden md:block'
      }`}
    >
      <div className="w-full h-7 sm:h-8 flex items-center top-marquee-mask pointer-events-none">
        {/* Infinite Track with 2 identical sets for seamless -50% loop */}
        <div className="top-marquee-track pointer-events-none">
          {renderItemSet('set-a', false)}
          {renderItemSet('set-b', true)}
        </div>
      </div>
    </aside>
  );
};

