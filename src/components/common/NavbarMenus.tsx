import React from 'react';
import {
  ChevronRight,
  Search,
  Bot,
  Sun,
  Moon,
  Sparkles,
} from 'lucide-react';
import type { NavTab } from './FloatingNavbar';
import { queueAgentEvent } from '../../utils/agentQueue';

export interface CollectionNavItem {
  id: NavTab;
  label: string;
  shortMobile: string;
  sublabel: string;
  enCue: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: string;
}

export interface StudyHubNavItem {
  path: string;
  viewType: string;
  label: string;
  shortMobile: string;
  sub: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface SangrahaDesktopPopoverProps {
  dropdownRef: React.RefObject<HTMLDivElement | null>;
  isClosing: boolean;
  isKnowledgeActive: boolean;
  activeTab: NavTab;
  activeSpecialView?: string | null;
  collectionItems: readonly CollectionNavItem[];
  studyHubItems: readonly StudyHubNavItem[];
  onSelectNav: (tabId: NavTab) => void;
  onNavigatePath?: (path: string) => void;
  onClose: () => void;
}

export const SangrahaDesktopPopover: React.FC<SangrahaDesktopPopoverProps> = ({
  dropdownRef,
  isClosing,
  isKnowledgeActive,
  activeTab,
  activeSpecialView = null,
  collectionItems,
  studyHubItems,
  onSelectNav,
  onNavigatePath,
  onClose,
}) => {
  const musicHub = studyHubItems.find((h) => h.viewType === 'music');
  const featuredStudy = studyHubItems.filter((h) => h.viewType !== 'music').slice(0, 3);
  const referenceHubs = studyHubItems.filter((h) => h.viewType !== 'music').slice(3);

  return (
    <div className="fixed top-[66px] inset-x-0 z-[80] flex justify-center px-4 pointer-events-none">
      <div
        ref={dropdownRef}
        className={`pointer-events-auto w-full max-w-[860px] bg-[#FFFDF9] dark:bg-[#191410] border border-amber-900/12 dark:border-white/[0.09] rounded-[26px] p-4 sm:p-5 shadow-[0_24px_64px_rgba(24,24,27,0.22)] grid grid-cols-3 gap-5 text-[#18181B] dark:text-[#F5EFE6] ${
          isClosing ? 'popover-exit' : 'vrind-popover-in'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Column 1: Sacred Collections */}
        <div className="space-y-1.5">
          <div className="px-2.5 pb-1 text-[10.5px] font-bold uppercase tracking-[0.12em] text-amber-800/75 dark:text-[#FACC15]/80 font-mono">
            पावन संकलन
          </div>
          {collectionItems.map((item) => {
            const ItemIcon = item.icon;
            const isItemActive = !isKnowledgeActive && activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectNav(item.id);
                  onClose();
                }}
                className={`w-full text-left flex items-center gap-3 p-2.5 rounded-[16px] transition-colors cursor-pointer ${
                  isItemActive
                    ? 'bg-[#FEF08A] text-[#422006] font-bold vrind-on-gold'
                    : 'hover:bg-[#FAF6EE] dark:hover:bg-[#241E18] text-[#1C140D] dark:text-[#F5EFE6]'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                    isItemActive
                      ? 'bg-[#422006]/10 text-[#422006]'
                      : 'bg-[#FAF6EE] dark:bg-[#26201A] text-amber-800 dark:text-[#FACC15]'
                  }`}
                >
                  <ItemIcon className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] leading-tight font-serif font-semibold truncate">{item.label}</div>
                  <div className={`text-[11px] truncate mt-0.5 ${isItemActive ? 'text-[#422006]/80' : 'text-neutral-500 dark:text-[#B8AE9F]'}`}>
                    {item.sublabel}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Column 2: Featured Music Sanctuary + Ragas & Leelas */}
        <div className="space-y-2 pl-5 border-l border-amber-900/10 dark:border-white/[0.08]">
          <div className="px-1 pb-0.5 text-[10.5px] font-bold uppercase tracking-[0.12em] text-amber-800/75 dark:text-[#FACC15]/80 font-mono">
            संगीत व राग कोष
          </div>
          {musicHub && (() => {
            const MusicIcon = musicHub.icon;
            const isMusicActive = activeSpecialView === musicHub.viewType;
            return (
              <a
                href={musicHub.path}
                aria-current={isMusicActive ? 'page' : undefined}
                onClick={(e) => {
                  if (onNavigatePath && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
                    e.preventDefault();
                    onNavigatePath(musicHub.path);
                    onClose();
                  }
                }}
                className={`block p-3.5 rounded-[18px] no-underline transition-colors border ${
                  isMusicActive
                    ? 'bg-[#FEF08A] border-amber-400/60 text-[#422006] vrind-on-gold'
                    : 'bg-[#FAF6EE] dark:bg-[#231D17] hover:bg-[#FEF08A]/70 dark:hover:bg-[#2C241C] border-amber-900/10 dark:border-white/[0.06] text-[#1C140D] dark:text-[#F5EFE6]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${isMusicActive ? 'bg-[#422006]/10 text-[#422006]' : 'bg-[#FEF08A] text-[#422006]'}`}>
                    <MusicIcon className="w-4 h-4" />
                  </span>
                  <ChevronRight className="w-4 h-4 opacity-55 mt-1 shrink-0" />
                </div>
                <div className="mt-2.5 text-[13.5px] font-serif font-bold leading-snug">
                  {musicHub.label}
                </div>
                <div className={`text-[11px] mt-0.5 ${isMusicActive ? 'text-[#422006]/80' : 'text-neutral-600 dark:text-[#B8AE9F]'}`}>
                  18 संग्रह · 114 भजन · पावन बोल
                </div>
              </a>
            );
          })()}

          <div className="space-y-1 pt-0.5">
            {featuredStudy.map((linkItem) => {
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
                      onClose();
                    }
                  }}
                  className={`w-full text-left flex items-center gap-2.5 px-2.5 py-2 rounded-[14px] transition-colors no-underline ${
                    isHubActive
                      ? 'bg-[#FEF08A] text-[#422006] font-bold vrind-on-gold'
                      : 'hover:bg-[#FAF6EE] dark:hover:bg-[#241E18] text-[#1C140D] dark:text-[#F5EFE6]'
                  }`}
                >
                  <HubIcon className={`w-4 h-4 shrink-0 ${isHubActive ? 'text-[#422006]' : 'text-amber-700 dark:text-[#FACC15]'}`} />
                  <div className="min-w-0 flex-1">
                    <div className="text-[12.5px] font-serif font-semibold truncate">{linkItem.label}</div>
                    <div className={`text-[10.5px] truncate ${isHubActive ? 'text-[#422006]/80' : 'text-neutral-500 dark:text-[#B8AE9F]'}`}>{linkItem.sub}</div>
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 opacity-40 shrink-0" />
                </a>
              );
            })}
          </div>
        </div>

        {/* Column 3: Reference Library & Guides */}
        <div className="space-y-1.5 pl-5 border-l border-amber-900/10 dark:border-white/[0.08]">
          <div className="px-2.5 pb-1 text-[10.5px] font-bold uppercase tracking-[0.12em] text-amber-800/75 dark:text-[#FACC15]/80 font-mono">
            संदर्भ व सहायता
          </div>
          {referenceHubs.map((linkItem) => {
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
                    onClose();
                  }
                }}
                className={`w-full text-left flex items-center gap-2.5 px-2.5 py-2.5 rounded-[14px] transition-colors no-underline ${
                  isHubActive
                    ? 'bg-[#FEF08A] text-[#422006] font-bold vrind-on-gold'
                    : 'hover:bg-[#FAF6EE] dark:hover:bg-[#241E18] text-[#1C140D] dark:text-[#F5EFE6]'
                }`}
              >
                <HubIcon className={`w-4 h-4 shrink-0 ${isHubActive ? 'text-[#422006]' : 'text-amber-700 dark:text-[#FACC15]'}`} />
                <div className="min-w-0 flex-1">
                  <div className="text-[12.5px] font-serif font-semibold truncate">{linkItem.label}</div>
                  <div className={`text-[10.5px] truncate ${isHubActive ? 'text-[#422006]/80' : 'text-neutral-500 dark:text-[#B8AE9F]'}`}>{linkItem.sub}</div>
                </div>
                <ChevronRight className="w-3.5 h-3.5 opacity-40 shrink-0" />
              </a>
            );
          })}
        </div>
      </div>
    </div>
  );
};

interface MobileExploreDrawerProps {
  mobileMenuRef: React.RefObject<HTMLDivElement | null>;
  isClosing: boolean;
  activeTab: NavTab;
  activeSpecialView?: string | null;
  isKnowledgeActive: boolean;
  activeMobileContextLabel?: string | null;
  ashtayamaNameDevanagari: string;
  collectionItems: readonly CollectionNavItem[];
  studyHubItems: readonly StudyHubNavItem[];
  onSelectNav: (tabId: NavTab) => void;
  onNavigatePath?: (path: string) => void;
  onOpenSearch?: () => void;
  onOpenFocus?: () => void;
  onCloseMobileMenu: () => void;
}

export const MobileExploreDrawer: React.FC<MobileExploreDrawerProps> = ({
  mobileMenuRef,
  isClosing,
  activeTab,
  activeSpecialView = null,
  isKnowledgeActive,
  activeMobileContextLabel,
  ashtayamaNameDevanagari,
  collectionItems,
  studyHubItems,
  onSelectNav,
  onNavigatePath,
  onOpenSearch,
  onOpenFocus,
  onCloseMobileMenu,
}) => (
  <div
    ref={mobileMenuRef}
    onClick={(e) => e.stopPropagation()}
    className={`md:hidden absolute top-full left-3 right-3 sm:left-6 sm:right-6 z-50 pointer-events-auto mt-2 p-3 sm:p-4 rounded-[24px] bg-white border border-amber-900/10 shadow-[0_14px_40px_rgba(24,24,27,0.16)] space-y-3.5 max-h-[calc(100dvh-76px)] overflow-y-auto no-scrollbar text-[#18181B] origin-top ${
      isClosing ? 'apple-view-exit' : 'apple-view-enter'
    }`}
  >
    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[14px] bg-[#FAF6EE] border border-amber-900/10">
      <div className="min-w-0 flex items-center gap-2">
        <span className="w-2 h-2 rounded-full bg-amber-600 shrink-0" aria-hidden="true" />
        <div className="min-w-0">
          <div className="text-[9.5px] font-mono uppercase tracking-wider text-amber-900/65 font-bold">
            वर्तमान पृष्ठ · Location
          </div>
          <div className="text-xs font-serif font-bold text-[#1C140D] truncate">
            {activeMobileContextLabel || 'गृह आश्रम · Home Sanctuary'}
          </div>
        </div>
      </div>
      {activeMobileContextLabel && (
        <button
          type="button"
          onClick={() => onSelectNav('smaran')}
          className="shrink-0 h-7 px-2.5 rounded-full bg-white hover:bg-[#FEF08A] text-[#78350F] border border-amber-900/10 text-[10.5px] font-sans font-bold cursor-pointer transition-colors"
        >
          ← Home
        </button>
      )}
    </div>

    {onOpenSearch && (
      <button
        type="button"
        onClick={() => {
          onOpenSearch();
          onCloseMobileMenu();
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

    <div className="space-y-1.5">
      <div className="flex items-center justify-between px-1">
        <span className="text-[10.5px] font-bold uppercase tracking-wider text-amber-900/70 font-mono">
          पावन संग्रह · Collections
        </span>
        <span className="text-[10px] text-neutral-400 font-serif">उपासना · कथा · तीर्थ</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {collectionItems.map((item) => {
          const Icon = item.icon;
          const isItemActive = !isKnowledgeActive && activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectNav(item.id)}
              className={`flex items-center gap-2.5 p-2.5 rounded-[16px] text-left transition-colors cursor-pointer ${
                isItemActive
                  ? 'bg-[#FEF08A] text-[#78350F] font-bold shadow-2xs vrind-on-gold'
                  : 'bg-[#FAF8F4] hover:bg-[#F5EFE3] text-[#18181B]'
              }`}
            >
              <div className={`w-8 h-8 rounded-[11px] flex items-center justify-center shrink-0 ${isItemActive ? 'bg-white/60 text-[#422006]' : item.tone}`}>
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

    <div className="space-y-1.5">
      <div className="flex items-center justify-between px-1">
        <span className="text-[10.5px] font-bold uppercase tracking-wider text-amber-900/70 font-mono">
          अध्ययन कोष · Study Hubs
        </span>
        <span className="text-[10px] text-neutral-400 font-serif">राग · शब्दकोश · पर्व</span>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        {studyHubItems.map((linkItem) => {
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
                  onCloseMobileMenu();
                }
              }}
              className={`flex items-center gap-2 p-2 rounded-[14px] no-underline transition-colors ${
                isHubActive
                  ? 'bg-[#FEF08A] text-[#78350F] font-bold vrind-on-gold'
                  : 'bg-[#FAF8F4] hover:bg-[#F5EFE3] text-[#18181B]'
              }`}
            >
              <div className={`w-7 h-7 rounded-[9px] flex items-center justify-center shrink-0 ${isHubActive ? 'bg-white/60 text-[#422006]' : 'bg-white text-amber-800'}`}>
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

    <div className="pt-2.5 border-t border-amber-900/[0.08]">
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            queueAgentEvent('open-agent-hub', {});
            window.dispatchEvent(new CustomEvent('open-agent-hub', { detail: {} }));
            onCloseMobileMenu();
          }}
          className="px-3 py-2 rounded-[14px] bg-[#FEF08A] hover:bg-[#FDE047] text-xs font-serif font-bold text-[#78350F] vrind-on-gold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
        >
          <Bot className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Sakhi · Sakha (14)</span>
        </button>

        {onOpenFocus ? (
          <button
            type="button"
            onClick={() => {
              onOpenFocus();
              onCloseMobileMenu();
            }}
            className="px-3 py-2 rounded-[14px] bg-[#1C140D] text-[#FEF08A] text-xs font-serif font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            {['शयन', 'मंगला'].includes(ashtayamaNameDevanagari) ? (
              <Moon className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Sun className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="truncate">ध्यान कक्ष</span>
          </button>
        ) : (
          <div className="px-3 py-2 rounded-[14px] bg-[#FAF8F4] text-xs font-serif font-bold text-amber-900 flex items-center justify-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{ashtayamaNameDevanagari} वेला</span>
          </div>
        )}
      </div>
    </div>
  </div>
);
