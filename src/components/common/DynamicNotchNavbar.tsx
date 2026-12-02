import React, { useState, useRef, useEffect } from 'react';
import {
  Compass,
  Sparkles,
  Trophy,
  Play,
  Pause,
  Search,
  Menu,
  X,
  Sun,
  Moon,
  ChevronRight,
  ChevronDown,
  ScrollText,
  Feather,
  Bell,
  BookMarked,
  Users,
  MapPin,
  Bot,
  Music,
  BookOpen,
  CalendarHeart,
  HelpCircle,
} from 'lucide-react';
import { NavTab } from './FloatingNavbar';
import { SacredLogo } from './SacredLogo';
import { computeAshtayamaPhase } from '../../services/cacheService';
import { getInitialSsrNow } from '../../services/panchangService';
import { SadhanaState } from '../../types/devotional';
import { useSoftPresence } from '../../hooks/useSoftPresence';
import { extractPurePadaTitle } from '../../utils/padaTitle';
import { queueAgentEvent } from '../../utils/agentQueue';

interface DynamicNotchNavbarProps {
  activeTab: NavTab;
  activeSpecialView?: string | null;
  onSelectTab: (tab: NavTab) => void;
  streakDays?: number;
  isPlayingAudio?: boolean;
  currentTrackTitle?: string;
  onToggleAudio?: () => void;
  onOpenPlayer?: () => void;
  isLowSpec?: boolean;
  onToggleLowSpec?: () => void;
  onOpenSearch?: () => void;
  onOpenFocus?: () => void;
  sadhana?: SadhanaState;
  onQuickJapa?: () => void;
  onNavigatePath?: (path: string) => void;
  isKnowledgeActive?: boolean;
  isMarqueeVisible?: boolean;
  isVisibleOnMobile?: boolean;
  hideOnScroll?: boolean;
}

const COLLECTION_ITEMS: ReadonlyArray<{
  id: NavTab;
  label: string;
  shortMobile: string;
  sublabel: string;
  enCue: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: string;
}> = [
  { id: 'rituals', label: 'नित्य आरती व चालीसा', shortMobile: 'आरती', sublabel: 'आरती, चालीसा, स्तोत्र', enCue: 'Aarti & Stotra', icon: Bell, tone: 'bg-amber-50 text-amber-800' },
  { id: 'stories', label: 'दिव्य कथा व लीला', shortMobile: 'कथा', sublabel: 'पौराणिक प्रसंग व शिक्षा', enCue: 'Sacred Stories', icon: BookMarked, tone: 'bg-sky-50 text-sky-800' },
  { id: 'biographies', label: 'संत व ऋषि चरित्र', shortMobile: 'चरित्र', sublabel: 'पावन जीवन दर्शन', enCue: 'Saint Lives', icon: Users, tone: 'bg-rose-50 text-rose-800' },
  { id: 'places', label: 'पावन तीर्थ व धाम', shortMobile: 'तीर्थ', sublabel: 'तीर्थ, मंदिर व परिक्रमा', enCue: 'Holy Temples', icon: MapPin, tone: 'bg-emerald-50 text-emerald-800' },
];

const STUDY_HUB_ITEMS: ReadonlyArray<{
  path: string;
  viewType: string;
  label: string;
  shortMobile: string;
  sub: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { path: '/ragas', viewType: 'ragas', label: 'शास्त्रीय राग कोष', shortMobile: 'राग कोष', sub: '२९४ राग व पद', icon: Music },
  { path: '/themes', viewType: 'themes', label: 'ब्रज लीला प्रसंग', shortMobile: 'लीला प्रसंग', sub: 'होली, राधाष्टमी, झूलन', icon: Sparkles },
  { path: '/knowledge-base', viewType: 'knowledge-base', label: 'सनातन ज्ञानकोश विकी', shortMobile: 'ज्ञानकोश', sub: '३५+ मार्गदर्शिकाएँ', icon: BookOpen },
  { path: '/glossary', viewType: 'glossary', label: 'ब्रजभाषा शब्दकोश', shortMobile: 'शब्दकोश', sub: 'सिद्धान्त व शब्दार्थ', icon: BookMarked },
  { path: '/festivals', viewType: 'festivals', label: 'ब्रज महोत्सव धरोहर', shortMobile: 'महोत्सव', sub: 'उत्सव कैलेंडर', icon: CalendarHeart },
  { path: '/faq', viewType: 'guide', label: 'साधक प्रश्नोत्तरी', shortMobile: 'FAQ', sub: 'शंका समाधान', icon: HelpCircle },
];

export const DynamicNotchNavbar: React.FC<DynamicNotchNavbarProps> = ({
  activeTab,
  activeSpecialView = null,
  onSelectTab,
  streakDays: _streakDays = 1,
  isPlayingAudio = false,
  currentTrackTitle = 'Hit Chaurasi Pad 01',
  onToggleAudio,
  onOpenPlayer,
  onOpenSearch,
  onOpenFocus,
  sadhana: _sadhana,
  onQuickJapa: _onQuickJapa,
  onNavigatePath,
  isKnowledgeActive = false,
  isVisibleOnMobile = true,
  hideOnScroll = false,
}) => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isMenuRendered, setIsMenuRendered] = useState(false);
  const [isMenuClosing, setIsMenuClosing] = useState(false);

  const menuTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (isMobileMenuOpen) {
      if (menuTimerRef.current) {
        clearTimeout(menuTimerRef.current);
        menuTimerRef.current = null;
      }
      setIsMenuRendered(true);
      setIsMenuClosing(false);
    } else if (isMenuRendered) {
      setIsMenuClosing(true);
      if (menuTimerRef.current) {
        clearTimeout(menuTimerRef.current);
      }
      menuTimerRef.current = setTimeout(() => {
        setIsMenuRendered(false);
        setIsMenuClosing(false);
        menuTimerRef.current = null;
      }, 260);
    }
  }, [isMobileMenuOpen]);

  useEffect(() => {
    return () => {
      if (menuTimerRef.current) clearTimeout(menuTimerRef.current);
    };
  }, []);

  const handleToggleMenu = () => {
    if (isMenuClosing) return;
    setIsMobileMenuOpen((prev) => !prev);
  };

  const [ashtayama, setAshtayama] = useState(() =>
    computeAshtayamaPhase(getInitialSsrNow())
  );

  useEffect(() => {
    setAshtayama(computeAshtayamaPhase());
    const timer = setInterval(() => {
      setAshtayama(computeAshtayamaPhase());
    }, 60000);
    return () => clearInterval(timer);
  }, []);

  const [indicatorStyle, setIndicatorStyle] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });
  const navRef = useRef<HTMLElement>(null);
  const tabRefs = useRef<{ [key in NavTab]?: HTMLButtonElement | null }>({});
  const mobileMenuRef = useRef<HTMLDivElement>(null);
  const mobileToggleRef = useRef<HTMLButtonElement>(null);
  const [isSangrahaOpen, setIsSangrahaOpen] = useState(false);
  const { isRendered: isSangrahaRendered, isClosing: isSangrahaClosing } = useSoftPresence(isSangrahaOpen, 220);
  const sangrahaRef = useRef<HTMLDivElement>(null);

  const isSangrahaActive =
    isKnowledgeActive ||
    activeTab === 'rituals' ||
    activeTab === 'stories' ||
    activeTab === 'biographies' ||
    activeTab === 'places';

  // Platform-wide consistent dismissal: close mobile menu & desktop sangraha dropdown on outside tap or Escape
  useEffect(() => {
    if (!isMobileMenuOpen && !isSangrahaOpen) return;

    const handleOutsideClick = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (isMobileMenuOpen && !isMenuClosing) {
        if (
          mobileMenuRef.current &&
          !mobileMenuRef.current.contains(target) &&
          mobileToggleRef.current &&
          !mobileToggleRef.current.contains(target)
        ) {
          setIsMobileMenuOpen(false);
        }
      }
      if (isSangrahaOpen) {
        if (sangrahaRef.current && !sangrahaRef.current.contains(target)) {
          setIsSangrahaOpen(false);
        }
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMobileMenuOpen(false);
        setIsSangrahaOpen(false);
      }
    };

    document.addEventListener('pointerdown', handleOutsideClick);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('pointerdown', handleOutsideClick);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMobileMenuOpen, isMenuClosing, isSangrahaOpen]);

  const navItems: { id: NavTab; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'smaran', label: 'Home Sanctuary', shortLabel: 'Home', icon: Compass },
    { id: 'granthas', label: 'Sanatan Epics', shortLabel: 'Epics', icon: ScrollText },
    { id: 'padavali', label: 'Padavali & Chhand', shortLabel: 'Vani', icon: Feather },
    { id: 'feed', label: 'Darshan Feed', shortLabel: 'Darshan', icon: Sparkles },
    { id: 'milestones', label: 'Devotion', shortLabel: 'Sadhana', icon: Trophy },
  ];

  const activeStudyHub = activeSpecialView
    ? STUDY_HUB_ITEMS.find((h) => h.viewType === activeSpecialView)
    : undefined;
  const activeCollection = !isKnowledgeActive
    ? COLLECTION_ITEMS.find((c) => c.id === activeTab)
    : undefined;
  const activeMobileContext: {
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    isExplore: boolean;
  } | null = activeStudyHub
    ? { label: activeStudyHub.shortMobile, icon: activeStudyHub.icon, isExplore: true }
    : activeSpecialView === 'pad-page'
      ? { label: 'पद पाठ', icon: Feather, isExplore: false }
      : activeCollection
        ? { label: activeCollection.shortMobile, icon: activeCollection.icon, isExplore: true }
        : activeTab === 'granthas'
          ? { label: 'महाग्रंथ', icon: ScrollText, isExplore: false }
          : activeTab === 'padavali'
            ? { label: 'पद्यावली', icon: Feather, isExplore: false }
            : activeTab === 'feed'
              ? { label: 'दर्शन', icon: Sparkles, isExplore: false }
              : activeTab === 'milestones'
                ? { label: 'साधना', icon: Trophy, isExplore: false }
                : null;
  const ActiveCtxIcon = activeMobileContext?.icon;

  useEffect(() => {
    let rafId = 0;
    const updateIndicator = () => {
      const targetTabKey = isKnowledgeActive ? 'rituals' : activeTab;
      const el = tabRefs.current[targetTabKey];
      const navEl = navRef.current;
      if (el && navEl && el.offsetParent !== null) {
        const navRect = navEl.getBoundingClientRect();
        const elRect = el.getBoundingClientRect();
        const left = el.offsetParent === navEl ? el.offsetLeft : elRect.left - navRect.left;
        const width = el.offsetWidth;
        setIndicatorStyle((prev) =>
          prev.ready && prev.left === left && prev.width === width
            ? prev
            : { left, width, ready: true }
        );
      }
    };
    const scheduleUpdate = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(updateIndicator);
    };
    updateIndicator();
    window.addEventListener('resize', scheduleUpdate);
    const navEl = navRef.current;
    let ro: ResizeObserver | null = null;
    let mo: MutationObserver | null = null;
    if (navEl) {
      if (typeof ResizeObserver !== 'undefined') {
        ro = new ResizeObserver(scheduleUpdate);
        ro.observe(navEl);
        Object.values(tabRefs.current).forEach((tabEl) => {
          if (tabEl) ro?.observe(tabEl);
        });
      }
      if (typeof MutationObserver !== 'undefined') {
        mo = new MutationObserver(scheduleUpdate);
        mo.observe(navEl, { childList: true, subtree: true, characterData: true });
      }
    }
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', scheduleUpdate);
      ro?.disconnect();
      mo?.disconnect();
    };
  }, [activeTab, isKnowledgeActive]);

  const handleSelectNav = (tabId: NavTab) => {
    onSelectTab(tabId);
    setIsMobileMenuOpen(false);
  };

  return (
    <>
      {/* Subtle dark backdrop when mobile menu is open - tap outside closes menu with fadeout */}
      {isMenuRendered && (
        <div
          className={`fixed inset-0 z-[45] bg-black/35 md:hidden pointer-events-auto transition-opacity ${
            isMenuClosing ? 'modal-backdrop-exit' : 'modal-backdrop-enter'
          }`}
          onClick={() => {
            if (isMenuClosing) return;
            setIsMobileMenuOpen(false);
          }}
          aria-hidden="true"
        />
      )}
      <header
        style={{
          transform: hideOnScroll && !isMenuRendered ? 'translate3d(0, -100%, 0)' : 'translate3d(0, 0, 0)',
          transition: hideOnScroll && !isMenuRendered
            ? 'transform 300ms cubic-bezier(0.4, 0, 0.2, 1), opacity 240ms ease'
            : 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1), opacity 260ms ease',
        }}
        className={`sticky top-0 z-50 w-full bg-white shadow-[0_2px_18px_rgba(24,24,27,0.045)] select-none will-change-transform md:!transform-none ${
          !isVisibleOnMobile ? 'hidden md:block' : 'block'
        } ${
          hideOnScroll && !isMenuRendered
            ? 'pointer-events-none md:pointer-events-auto opacity-0 md:opacity-100'
            : 'opacity-100'
        }`}
      >
      <div className="relative w-full max-w-full md:max-w-6xl xl:max-w-[1440px] 2xl:max-w-[1680px] mx-auto px-3 sm:px-6 lg:px-8 2xl:px-12 flex flex-col">
        
        {/* Clean Borderless Solid Header Row — FarmDirect Sticky Flow + Apple Spatial Rhythm */}
        <div className="w-full py-1.5 sm:py-2">
          <div className="flex items-center justify-between gap-2 sm:gap-3 min-h-[44px]">
            
            {/* 1. Left: Brand Identity & Sacred Logo */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => handleSelectNav('smaran')}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && handleSelectNav('smaran')}
              className="flex items-center gap-2 sm:gap-2.5 cursor-pointer select-none shrink-0 py-0.5"
              title="श्री वृन्दोपनिषद् 2.0 • Daily Sadhana Sanctuary"
            >
              <SacredLogo size={30} className="shrink-0 sm:w-8 sm:h-8" />
              <div className="flex items-baseline gap-1.5 notranslate" translate="no">
                <span className="font-devanagari font-bold text-[15px] sm:text-[18px] leading-[1.45] py-0.5 text-[#1C140D] tracking-tight whitespace-nowrap">
                  वृन्दोपनिषद्
                </span>
                <span className="hidden min-[420px]:inline font-mono font-bold text-[10px] leading-normal text-amber-800/80 uppercase shrink-0">
                  2.0
                </span>
              </div>
            </div>

            {/* 2. Center: Open Borderless Navigation Rail (Desktop & Tablet >= md) */}
            <nav
              ref={navRef}
              dir="ltr"
              aria-label="Main Navigation Menu"
              className="relative hidden md:flex items-center gap-0.5 xl:gap-1 min-w-0 max-w-full overflow-x-auto no-scrollbar"
            >
              {/* Dynamic Elastic Sliding Indicator Bar */}
              {indicatorStyle.ready && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 bottom-0 rounded-full bg-[#FEF08A] pointer-events-none transition-[transform,width] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[transform,width]"
                  style={{
                    transform: `translate3d(${indicatorStyle.left}px, 0, 0)`,
                    width: `${indicatorStyle.width}px`,
                    left: 0,
                  }}
                />
              )}

              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = !isKnowledgeActive && activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    ref={(el) => {
                      tabRefs.current[item.id] = el;
                    }}
                    type="button"
                    onClick={() => handleSelectNav(item.id)}
                    className={`relative z-10 flex items-center gap-1.5 px-3 lg:px-3.5 xl:px-4 py-2 rounded-full text-xs font-semibold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'text-[#1C140D] font-bold'
                        : 'text-[#6E675F] hover:text-[#1C140D] hover:bg-[#FAF6EE]'
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 shrink-0 stroke-[2.1] transition-colors duration-150 ${isActive ? 'text-[#B45309]' : 'text-[#78716C]'}`} />
                    <span aria-hidden="true" className="inline xl:hidden">{item.shortLabel}</span>
                    <span className="hidden xl:inline">{item.label}</span>
                  </button>
                );
              })}

              {/* Sangraha Dropdown Menu for Desktop */}
              <div ref={sangrahaRef} className="relative z-10">
                <button
                  type="button"
                  ref={(el) => {
                    tabRefs.current['rituals'] = el;
                    tabRefs.current['stories'] = el;
                    tabRefs.current['biographies'] = el;
                    tabRefs.current['places'] = el;
                  }}
                  onClick={() => setIsSangrahaOpen((prev) => !prev)}
                  className={`flex items-center gap-1 px-2.5 lg:px-3 py-1.5 rounded-full text-xs font-semibold transition-colors duration-200 cursor-pointer ${
                    isSangrahaActive
                      ? 'text-[#18181B] font-bold'
                      : 'text-[#71717A] hover:text-[#18181B]'
                  }`}
                  aria-expanded={isSangrahaOpen}
                  aria-haspopup="true"
                >
                  <BookMarked className={`w-3.5 h-3.5 shrink-0 stroke-[2.2] transition-colors duration-200 ${isSangrahaActive ? 'text-[#B45309]' : 'text-[#71717A]'}`} />
                  <span>संग्रह</span>
                  <ChevronDown className={`w-3 h-3 text-neutral-500 transition-transform duration-200 ${isSangrahaOpen ? 'rotate-180' : ''}`} />
                </button>

                {isSangrahaRendered && (
                  <div
                    className={`absolute top-full right-0 mt-2 w-[390px] lg:w-[420px] bg-white rounded-[22px] p-3 shadow-[0_14px_40px_rgba(24,24,27,0.14)] grid grid-cols-2 gap-2.5 origin-top-right z-50 text-[#18181B] ${
                      isSangrahaClosing ? 'popover-exit' : 'popover-enter'
                    }`}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="space-y-1">
                      <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-neutral-400 font-mono">
                        पावन संकलन
                      </div>
                      {COLLECTION_ITEMS.map((item) => {
                        const ItemIcon = item.icon;
                        const isItemActive = !isKnowledgeActive && activeTab === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              handleSelectNav(item.id);
                              setIsSangrahaOpen(false);
                            }}
                            className={`w-full text-left flex items-center gap-2 p-2 rounded-[12px] transition-colors cursor-pointer ${
                              isItemActive
                                ? 'bg-[#FEF08A] text-[#78350F] font-bold'
                                : 'hover:bg-[#FAF8F4] text-neutral-800'
                            }`}
                          >
                            <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${isItemActive ? 'bg-white text-amber-900' : 'bg-[#FAF8F4] text-neutral-600'}`}>
                              <ItemIcon className="w-3.5 h-3.5" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs leading-tight font-serif truncate">{item.label}</div>
                              <div className="text-[10px] text-neutral-500 truncate">{item.sublabel}</div>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    <div className="space-y-1 pl-2 border-l border-amber-900/[0.08]">
                      <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-neutral-400 font-mono">
                        राग व ज्ञानकोश
                      </div>
                      {STUDY_HUB_ITEMS.map((linkItem) => {
                        const HubIcon = linkItem.icon;
                        const isHubActive = activeSpecialView === linkItem.viewType;
                        return (
                          <a
                            key={linkItem.path}
                            href={linkItem.path}
                            aria-current={isHubActive ? 'page' : undefined}
                            onClick={(e) => {
                              if (onNavigatePath && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
                                e.preventDefault();
                                onNavigatePath(linkItem.path);
                                setIsSangrahaOpen(false);
                              }
                            }}
                            className={`w-full text-left flex items-center gap-2 px-2 py-1.5 rounded-[10px] transition-colors no-underline ${
                              isHubActive
                                ? 'bg-[#FEF08A] text-[#78350F] font-bold'
                                : 'hover:bg-[#FAF8F4] text-neutral-800'
                            }`}
                          >
                            <HubIcon className={`w-3.5 h-3.5 shrink-0 ${isHubActive ? 'text-amber-900' : 'text-amber-700/80'}`} />
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-serif font-semibold truncate">{linkItem.label}</div>
                              <div className="text-[10px] text-neutral-500 truncate">{linkItem.sub}</div>
                            </div>
                            <ChevronRight className="w-3 h-3 text-neutral-400 shrink-0" />
                          </a>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </nav>

            {/* 3. Right: Borderless Tonal Actions Deck */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">

              {/* FarmDirect 14-Bot Interactive Hub Trigger */}
              <button
                type="button"
                onClick={() => {
                  queueAgentEvent('open-agent-hub', {});
                  window.dispatchEvent(new CustomEvent('open-agent-hub', { detail: {} }));
                }}
                aria-label="Open 14 Interactive Bots Hub"
                title="AI Sakha • 14 Interactive Bots"
                className="flex items-center justify-center gap-1.5 w-8 h-8 sm:w-auto sm:px-3 sm:h-9 rounded-full bg-[#FEF08A] hover:bg-[#FDE047] text-[#78350F] text-xs font-bold transition-colors cursor-pointer shrink-0"
              >
                <Bot className="w-3.5 h-3.5 stroke-[2.3]" />
                <span className="hidden lg:inline text-xs">14 Bots</span>
              </button>

              {/* Spotlight Search Trigger */}
              {onOpenSearch && (
                <button
                  type="button"
                  onClick={onOpenSearch}
                  aria-label="Search (Cmd+K)"
                  title="Search: Verses, Saints, Scriptures (Cmd+K)"
                  className="w-8 h-8 sm:w-auto flex items-center justify-center gap-2 sm:px-3.5 sm:h-9 rounded-full bg-[#F5F1E8] hover:bg-[#EDE6D6] text-[#1C140D] text-xs font-semibold transition-colors cursor-pointer shrink-0"
                >
                  <Search className="w-3.5 h-3.5 text-amber-900 stroke-[2.2]" />
                  <span className="hidden sm:inline text-xs">Search</span>
                  <kbd translate="no" className="notranslate hidden lg:inline text-[9.5px] font-mono text-amber-900/70">⌘K</kbd>
                </button>
              )}

              {/* Audio Shravan Pill */}
              <div
                className={`flex items-center justify-center gap-1.5 h-8 sm:h-9 rounded-full transition-colors shrink-0 ${
                  isPlayingAudio
                    ? 'bg-[#FEF08A] text-[#78350F] px-2 sm:px-3.5 font-bold'
                    : 'bg-[#1C140D] hover:bg-[#2F2217] text-[#FEF08A] w-8 sm:w-auto sm:px-3.5 font-semibold'
                }`}
              >
                <button
                  type="button"
                  onClick={onToggleAudio}
                  aria-label={isPlayingAudio ? 'Pause Sacred Audio' : 'Play Sacred Audio'}
                  title={isPlayingAudio ? 'Pause Sacred Audio' : 'Play Sacred Audio'}
                  className={`w-5 h-5 rounded-full flex items-center justify-center transition-colors cursor-pointer font-bold ${
                    isPlayingAudio
                      ? 'bg-[#B45309] text-white'
                      : 'bg-[#FEF08A] text-[#1C140D]'
                  }`}
                >
                  {isPlayingAudio ? (
                    <Pause className="w-2.5 h-2.5 fill-current" />
                  ) : (
                    <Play className="w-2.5 h-2.5 fill-current ml-0.5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={onOpenPlayer}
                  title={`Track: ${currentTrackTitle ? extractPurePadaTitle(currentTrackTitle).title : ''}`}
                  className="hidden sm:inline text-xs font-semibold truncate max-w-[80px] lg:max-w-[110px] cursor-pointer"
                >
                  <span key={isPlayingAudio ? 'playing' : 'audio'}>{isPlayingAudio ? 'Playing' : 'Audio'}</span>
                </button>
              </div>

              {/* Mobile Explore & Collections Drawer Trigger (< md only): shows Explore pill cleanly unless inside a sub-collection */}
              <button
                ref={mobileToggleRef}
                type="button"
                onClick={handleToggleMenu}
                aria-label={isMobileMenuOpen ? 'Close Menu' : 'Open Explore & Collections Menu'}
                aria-expanded={isMobileMenuOpen}
                className={`md:hidden h-8 sm:h-9 px-2.5 rounded-full flex items-center justify-center gap-1 text-xs font-serif font-bold transition-colors cursor-pointer shrink-0 ${
                  isMobileMenuOpen
                    ? 'bg-[#1C140D] text-[#FEF08A]'
                    : activeMobileContext?.isExplore
                      ? 'bg-[#FEF08A] text-[#78350F]'
                      : 'bg-[#F5F1E8] hover:bg-[#EDE6D6] text-[#1C140D]'
                }`}
              >
                {isMobileMenuOpen ? (
                  <>
                    <X className="w-3.5 h-3.5 shrink-0" />
                    <span className="text-[11px] font-sans font-semibold">Close</span>
                  </>
                ) : activeMobileContext?.isExplore && ActiveCtxIcon ? (
                  <>
                    <ActiveCtxIcon className="w-3.5 h-3.5 shrink-0" />
                    <span className="max-w-[68px] truncate text-[11px]">{activeMobileContext.label}</span>
                    <ChevronDown className="w-3 h-3 opacity-75 shrink-0" />
                  </>
                ) : (
                  <>
                    <Menu className="w-3.5 h-3.5 shrink-0" />
                    <span className="text-[11px] font-sans font-semibold">Explore</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Structured 3-Shelf Explore Drawer (Floats cleanly as true overlay with 0px background layout shift) */}
        {isMenuRendered && (
          <div
            ref={mobileMenuRef}
            onClick={(e) => e.stopPropagation()}
            className={`md:hidden absolute top-full left-3 right-3 sm:left-6 sm:right-6 z-50 pointer-events-auto mt-2 p-3 sm:p-4 rounded-[24px] bg-white border border-amber-900/10 shadow-[0_14px_40px_rgba(24,24,27,0.16)] space-y-3.5 max-h-[calc(100dvh-76px)] overflow-y-auto no-scrollbar text-[#18181B] origin-top ${
              isMenuClosing ? 'apple-view-exit' : 'apple-view-enter'
            }`}
          >
            {/* Current Location Breadcrumb & Quick Home Return (User always knows where they are) */}
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[14px] bg-[#FAF6EE] border border-amber-900/10">
              <div className="min-w-0 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-amber-600 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="text-[9.5px] font-mono uppercase tracking-wider text-amber-900/65 font-bold">
                    वर्तमान पृष्ठ · Location
                  </div>
                  <div className="text-xs font-serif font-bold text-[#1C140D] truncate">
                    {activeMobileContext ? activeMobileContext.label : 'गृह आश्रम · Home Sanctuary'}
                  </div>
                </div>
              </div>
              {activeMobileContext && (
                <button
                  type="button"
                  onClick={() => handleSelectNav('smaran')}
                  className="shrink-0 h-7 px-2.5 rounded-full bg-white hover:bg-[#FEF08A] text-[#78350F] border border-amber-900/10 text-[10.5px] font-sans font-bold cursor-pointer transition-colors"
                >
                  ← Home
                </button>
              )}
            </div>

            {/* Global Search Trigger */}
            {onOpenSearch && (
              <button
                type="button"
                onClick={() => {
                  onOpenSearch();
                  setIsMobileMenuOpen(false);
                }}
                className="w-full h-10 px-3.5 rounded-[14px] bg-[#FAF8F4] hover:bg-[#F5EFE3] text-neutral-700 flex items-center justify-between text-xs font-medium cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Search className="w-4 h-4 text-amber-800 shrink-0" />
                  <span className="text-neutral-600 truncate">पद, संत, राग या ग्रंथ खोजें...</span>
                </div>
                <kbd className="text-[10px] font-mono text-amber-900/70 bg-white px-1.5 py-0.5 rounded-[6px] shrink-0">
                  ⌘K
                </kbd>
              </button>
            )}

            {/* Shelf 1: पावन संग्रह · Explore Collections (Symmetric 2x2) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-[10.5px] font-bold uppercase tracking-wider text-amber-900/70 font-mono">
                  पावन संग्रह · Collections
                </span>
                <span className="text-[10px] text-neutral-400 font-serif">उपासना · कथा · तीर्थ</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {COLLECTION_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isItemActive = !isKnowledgeActive && activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectNav(item.id)}
                      className={`flex items-center gap-2.5 p-2.5 rounded-[16px] text-left transition-colors cursor-pointer ${
                        isItemActive
                          ? 'bg-[#FEF08A] text-[#78350F] font-bold shadow-2xs'
                          : 'bg-[#FAF8F4] hover:bg-[#F5EFE3] text-[#18181B]'
                      }`}
                    >
                      <div className={`w-8 h-8 rounded-[11px] flex items-center justify-center shrink-0 ${isItemActive ? 'bg-white text-amber-900' : item.tone}`}>
                        <Icon className="w-4 h-4 stroke-[2.1]" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-devanagari font-bold text-xs leading-tight truncate">
                          {item.shortMobile}
                        </div>
                        <div className="text-[10px] text-neutral-500 font-medium truncate mt-0.5">
                          {item.enCue}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Shelf 2: अध्ययन व कोष · Study & Reference Hubs (Symmetric 2x3 with Shared Icons) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-[10.5px] font-bold uppercase tracking-wider text-amber-900/70 font-mono">
                  अध्ययन कोष · Study Hubs
                </span>
                <span className="text-[10px] text-neutral-400 font-serif">राग · शब्दकोश · पर्व</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {STUDY_HUB_ITEMS.map((linkItem) => {
                  const HubIcon = linkItem.icon;
                  const isHubActive = activeSpecialView === linkItem.viewType;
                  return (
                    <a
                      key={linkItem.path}
                      href={linkItem.path}
                      aria-current={isHubActive ? 'page' : undefined}
                      onClick={(e) => {
                        if (onNavigatePath && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
                          e.preventDefault();
                          onNavigatePath(linkItem.path);
                          setIsMobileMenuOpen(false);
                        }
                      }}
                      className={`flex items-center gap-2 p-2 rounded-[14px] no-underline transition-colors ${
                        isHubActive
                          ? 'bg-[#FEF08A] text-[#78350F] font-bold'
                          : 'bg-[#FAF8F4] hover:bg-[#F5EFE3] text-[#18181B]'
                      }`}
                    >
                      <div className={`w-7 h-7 rounded-[9px] flex items-center justify-center shrink-0 ${isHubActive ? 'bg-white text-amber-900' : 'bg-white text-amber-800'}`}>
                        <HubIcon className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-serif font-bold truncate leading-tight">
                          {linkItem.shortMobile}
                        </div>
                        <div className="text-[9.5px] text-neutral-500 truncate">
                          {linkItem.sub}
                        </div>
                      </div>
                    </a>
                  );
                })}
              </div>
            </div>

            {/* Shelf 3: त्वरित साधन · Quick Sanctuary Tools */}
            <div className="pt-2.5 border-t border-amber-900/[0.08]">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    queueAgentEvent('open-agent-hub', {});
                    window.dispatchEvent(new CustomEvent('open-agent-hub', { detail: {} }));
                    setIsMobileMenuOpen(false);
                  }}
                  className="px-3 py-2 rounded-[14px] bg-[#FEF08A] hover:bg-[#FDE047] text-xs font-serif font-bold text-[#78350F] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Bot className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Sakhi · Sakha (14)</span>
                </button>

                {onOpenFocus ? (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenFocus();
                      setIsMobileMenuOpen(false);
                    }}
                    className="px-3 py-2 rounded-[14px] bg-[#1C140D] text-[#FEF08A] text-xs font-serif font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    {['शयन', 'मंगला'].includes(ashtayama.nameDevanagari) ? (
                      <Moon className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <Sun className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span className="truncate">ध्यान कक्ष</span>
                  </button>
                ) : (
                  <div className="px-3 py-2 rounded-[14px] bg-[#FAF8F4] text-xs font-serif font-bold text-amber-900 flex items-center justify-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{ashtayama.nameDevanagari} वेला</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </header>
    </>
  );
};
