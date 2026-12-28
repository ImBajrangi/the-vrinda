import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Globe, Check, ChevronDown, X } from 'lucide-react';
import {
  INDIC_SCRIPTS,
  INDIC_SCRIPT_MAP,
  type IndicScriptId,
} from '../../utils/indicScript';
import { useIndicScript } from '../../hooks/useIndicScript';

interface IndicScriptSwitcherProps {
  /** 'pill' (default) fits reader action bars; 'compact' fits narrow mobile bars */
  variant?: 'pill' | 'compact';
  className?: string;
}

/**
 * Calm, zero-blur Pan-India Script Switcher ("लिपि / Script").
 * Portaled to document.body with viewport collision clamping & auto-flip so it
 * NEVER clips inside overflow-hidden sidebars, modals, or behind bottom bars.
 */
export const IndicScriptSwitcher: React.FC<IndicScriptSwitcherProps> = ({
  variant = 'pill',
  className = '',
}) => {
  const { script, tamilSuperscripts, setScript, setTamilSuperscripts } = useIndicScript();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [panelPos, setPanelPos] = useState<{ top: number; left: number; isMobile: boolean } | null>(null);
  const activeMeta = INDIC_SCRIPT_MAP[script];

  const computePosition = () => {
    if (typeof window === 'undefined') return;
    const isMobile = window.innerWidth < 640;
    if (isMobile) {
      setPanelPos({ top: 0, left: 0, isMobile: true });
      return;
    }
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const panelWidth = Math.min(360, window.innerWidth - 24);
    const estHeight = 455;
    const margin = 12;

    // Align right edge with trigger by default, clamped cleanly within viewport
    let left = rect.right - panelWidth;
    left = Math.max(margin, Math.min(left, window.innerWidth - panelWidth - margin));

    // Flip upward if not enough room below trigger
    const spaceBelow = window.innerHeight - rect.bottom - margin;
    let top = rect.bottom + 8;
    if (spaceBelow < estHeight && rect.top > estHeight * 0.65) {
      top = Math.max(margin, rect.top - estHeight - 8);
    } else {
      top = Math.min(top, Math.max(margin, window.innerHeight - estHeight - margin));
    }

    setPanelPos({ top, left, isMobile: false });
  };

  useLayoutEffect(() => {
    if (!open) return;
    computePosition();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handleReposition = () => computePosition();

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    document.addEventListener('keydown', handleKey);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open]);

  const handleSelect = (id: IndicScriptId) => {
    setScript(id);
    if (id !== 'tam') {
      setOpen(false);
    }
  };

  const portalContent =
    open && typeof document !== 'undefined'
      ? createPortal(
          <div className="fixed inset-0 z-[120] pointer-events-none">
            {/* Soft mobile modal scrim; invisible click-away on desktop */}
            <div
              onClick={() => setOpen(false)}
              className={`absolute inset-0 pointer-events-auto ${
                panelPos?.isMobile ? 'bg-black/55 vrind-sheet-backdrop' : 'bg-transparent'
              }`}
            />

            <div
              ref={panelRef}
              role="dialog"
              aria-label="Pan-India Script Selection"
              style={
                panelPos && !panelPos.isMobile
                  ? { top: `${panelPos.top}px`, left: `${panelPos.left}px`, width: '360px' }
                  : undefined
              }
              className={`pointer-events-auto fixed rounded-[24px] p-3 bg-[#FFFDF9] dark:bg-[#191410] border border-amber-900/15 dark:border-[#3A3024] shadow-[0_20px_54px_rgba(0,0,0,0.28)] text-[#18181B] dark:text-[#F4EFE6] ${
                panelPos?.isMobile
                  ? 'inset-x-3 bottom-[max(14px,env(safe-area-inset-bottom))] vrind-sheet-panel'
                  : 'vrind-popover-in'
              }`}
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-2 px-1.5 pb-2 mb-2 border-b border-amber-900/10 dark:border-[#3A3024]">
                <div className="min-w-0">
                  <div className="text-xs font-serif font-bold text-[#1C140D] dark:text-[#F4EFE6]">
                    लिपि चुनें • Pan-India Script
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-[#B8AE9F] truncate">
                    Exact original pronunciation • Zero meaning loss
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close script selector"
                  className="w-8 h-8 rounded-full bg-[#FAF6EE] dark:bg-[#241D15] text-neutral-600 dark:text-[#C4BCAE] flex items-center justify-center cursor-pointer active:scale-95 shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* 11-Script Grid */}
              <div
                role="listbox"
                aria-label="Available Indian scripts"
                className="grid grid-cols-2 gap-1.5 max-h-[55dvh] sm:max-h-[365px] overflow-y-auto overscroll-contain custom-scroll pr-0.5"
              >
                {INDIC_SCRIPTS.map((item) => {
                  const active = item.id === script;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => handleSelect(item.id)}
                      className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-[12px] text-left transition-colors cursor-pointer active:scale-[0.98] border ${
                        active
                          ? 'bg-[#FEF08A] border-amber-400/60 text-[#422006] vrind-on-gold'
                          : 'bg-[#FAF8F4] dark:bg-[#241D15] hover:bg-[#F3ECE0] dark:hover:bg-[#31281E] border-transparent text-[#1C140D] dark:text-[#F4EFE6]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div
                          className="text-sm font-semibold leading-snug truncate"
                          style={{ fontFamily: item.fontFamily }}
                        >
                          {item.nativeName}
                        </div>
                        <div
                          className={`text-[10px] leading-tight truncate ${
                            active ? 'text-[#422006]/80' : 'text-neutral-500 dark:text-[#B8AE9F]'
                          }`}
                        >
                          {item.englishName}
                        </div>
                      </div>
                      {active ? (
                        <Check className="w-3.5 h-3.5 shrink-0 text-[#422006]" />
                      ) : (
                        <span
                          aria-hidden="true"
                          className="text-[10px] text-neutral-400 dark:text-[#8E8272] shrink-0 hidden sm:inline"
                          style={{ fontFamily: item.fontFamily }}
                        >
                          {item.shortLabel}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Tamil Scholarly Superscript Toggle */}
              {script === 'tam' && (
                <div className="mt-2 pt-2 border-t border-amber-900/10 dark:border-[#3A3024] flex items-center justify-between gap-2 px-1">
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-[#1C140D] dark:text-[#F4EFE6]">
                      Varga marks (க² க³ க⁴)
                    </div>
                    <div className="text-[10px] text-neutral-500 dark:text-[#B8AE9F]">
                      Exact Sanskrit chanting pronunciation
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={tamilSuperscripts}
                    onClick={() => setTamilSuperscripts(!tamilSuperscripts)}
                    className={`h-7 px-3 rounded-full text-[11px] font-bold transition-colors cursor-pointer shrink-0 active:scale-95 ${
                      tamilSuperscripts
                        ? 'bg-[#1C140D] text-[#FEF08A] vrind-on-obsidian'
                        : 'bg-[#FAF6EE] dark:bg-[#241D15] text-neutral-600 dark:text-[#C4BCAE] border border-amber-900/10 dark:border-[#3A3024]'
                    }`}
                  >
                    {tamilSuperscripts ? 'On' : 'Off'}
                  </button>
                </div>
              )}

              {/* Live sample preview */}
              <div className="mt-2 px-2.5 py-1.5 rounded-[12px] bg-[#FAF8F4] dark:bg-[#241D15] flex items-center justify-between gap-2 text-[11px]">
                <span className="text-neutral-500 dark:text-[#B8AE9F] truncate">{activeMeta.regionLabel}</span>
                <span
                  className="font-semibold text-[#78350F] dark:text-[#FEF08A] shrink-0"
                  style={{ fontFamily: activeMeta.fontFamily }}
                >
                  {activeMeta.sample}
                </span>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div className={`relative inline-block ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`Change reading script (currently ${activeMeta.englishName})`}
        title="Pan-India Script Selector (देवनागरी, తెలుగు, தமிழ், ಕನ್ನಡ, മലയാളം, বাংলা, ગુજરાતી, ଓଡ଼ିଆ, ਪੰਜਾਬੀ, অসমীয়া, IAST)"
        className={`inline-flex items-center gap-1 rounded-full font-medium transition-colors cursor-pointer shrink-0 active:scale-95 ${
          variant === 'compact' ? 'h-7 px-2.5 text-[11px]' : 'h-8 px-3 text-xs'
        } ${
          script !== 'dev'
            ? 'bg-[#FEF08A] text-[#422006] font-bold vrind-on-gold'
            : 'bg-[#FAF6EE] dark:bg-[#241D15] hover:bg-[#F3ECE0] dark:hover:bg-[#31281E] text-[#443525] dark:text-[#E7E0D4] border border-amber-900/10 dark:border-[#3A3024]'
        }`}
      >
        <Globe className={variant === 'compact' ? 'w-3 h-3 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
        <span
          className="truncate max-w-[82px]"
          style={script !== 'dev' ? { fontFamily: activeMeta.fontFamily } : undefined}
        >
          {variant === 'compact' ? activeMeta.shortLabel : activeMeta.nativeName}
        </span>
        <ChevronDown
          className={`w-3 h-3 shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {portalContent}
    </div>
  );
};
