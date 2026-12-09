import React from 'react';
import {
  ArrowLeft,
  BookOpen,
  BookMarked,
  CalendarHeart,
  Feather,
  Music,
  Sparkles,
} from 'lucide-react';
import { navigateSpaRoute } from '../../services/botGroqEngine';

export type SanctuaryHubId =
  | 'ragas'
  | 'themes'
  | 'knowledge-base'
  | 'glossary'
  | 'festivals';

interface SanctuaryHubNavProps {
  active: SanctuaryHubId;
  onNavigateHome?: () => void;
  className?: string;
}

const HUB_ITEMS: ReadonlyArray<{
  id: SanctuaryHubId;
  href: string;
  labelHi: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'ragas', href: '/ragas', labelHi: 'शास्त्रीय राग', icon: Music },
  { id: 'themes', href: '/themes', labelHi: 'लीला प्रसंग', icon: Sparkles },
  { id: 'knowledge-base', href: '/knowledge-base', labelHi: 'ज्ञानकोश विकी', icon: BookOpen },
  { id: 'glossary', href: '/glossary', labelHi: 'ब्रज शब्दकोश', icon: BookMarked },
  { id: 'festivals', href: '/festivals', labelHi: 'ब्रज महोत्सव', icon: CalendarHeart },
];

/**
 * Unified 1-click cross-hub switcher shared by Raga Directory, Themes,
 * Knowledge Base, Braj Glossary, and Sacred Festivals so users glide effortlessly between hubs.
 */
export const SanctuaryHubNav: React.FC<SanctuaryHubNavProps> = ({
  active,
  onNavigateHome,
  className = '',
}) => {
  return (
    <nav
      aria-label="Sanctuary Hubs Navigation"
      style={{ cornerShape: 'squircle' } as React.CSSProperties}
      className={`rounded-[20px] bg-white px-3 sm:px-4 py-2.5 shadow-[0_2px_12px_rgba(24,24,27,0.025)] flex items-center justify-between gap-2.5 flex-wrap ${className}`}
    >
      <a
        href="/"
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey) return;
          e.preventDefault();
          if (onNavigateHome) onNavigateHome();
          else navigateSpaRoute('/');
        }}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FAF8F4] hover:bg-[#F5EFE3] text-xs font-serif font-bold text-amber-950 no-underline transition-colors shrink-0"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Home</span>
      </a>

      <div className="flex items-center gap-1 p-1 rounded-[14px] bg-[#FAF8F4] overflow-x-auto no-scrollbar max-w-full">
        {HUB_ITEMS.map((item) => {
          const Icon = item.icon;
          const isCurrent = active === item.id;
          return (
            <a
              key={item.id}
              href={item.href}
              aria-current={isCurrent ? 'page' : undefined}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                e.preventDefault();
                navigateSpaRoute(item.href);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] text-xs font-serif whitespace-nowrap no-underline transition-colors shrink-0 ${
                isCurrent
                  ? 'bg-[#FEF08A] text-[#78350F] font-bold shadow-[0_1px_2px_rgba(24,24,27,0.04)]'
                  : 'text-neutral-600 hover:text-neutral-900 hover:bg-white/70 font-semibold'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{item.labelHi}</span>
            </a>
          );
        })}
      </div>

      <a
        href="/padavali"
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey) return;
          e.preventDefault();
          navigateSpaRoute('/padavali');
        }}
        className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#1C140D] hover:bg-[#2F2217] text-[#FEF08A] text-xs font-serif font-bold no-underline transition-colors shrink-0"
      >
        <Feather className="w-3.5 h-3.5" />
        <span>पद्यावली</span>
      </a>
    </nav>
  );
};
