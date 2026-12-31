import React, { useEffect, useRef, useState } from 'react';
import { Home, Volume2, VolumeX, X, Compass } from 'lucide-react';
import {
  getKineticSoundEnabled,
  setKineticSoundEnabled,
  sfxSparkle,
  sfxTick,
} from '../../lib/kineticSfx';
import { SanctuaryBotAvatar } from '../common/SanctuaryBotAvatar';
import { SANCTUARY_BOTS } from '../../data/botRoster';
import { useSlidingIndicator } from '../../hooks/useSlidingIndicator';

interface MorphPillMenuProps {
  openMandirsCount: number;
  onJumpSection: (id: string) => void;
  onOpenAgentHub: () => void;
  hasAudioDock?: boolean;
}

const MENU_ITEMS = [
  { num: '01', label: 'Sanctuary Hero', id: 'vk-hero' },
  { num: '02', label: 'Real Photography (GLSL)', id: 'vk-optical-carousel' },
  { num: '03', label: 'Bouncing Bindu Manifesto', id: 'vk-manifesto' },
  { num: '04', label: 'Darshan Bento Reel', id: 'vk-reel' },
  { num: '05', label: 'Ashtayama Rotary Dial', id: 'vk-ashtayama-dial' },
  { num: '06', label: 'Granthas & Vanis Train', id: 'vk-collections' },
];

/**
 * Floating Morph Pill Command Menu ported from adamperlis.com/Layout.js.
 * - Solid Warm Porcelain / dark surface (ZERO backdrop-filter)
 * - Dynamic transformOrigin anchored directly to the Menu pill center
 * - Sliding matte appearance switcher (Light | Dark) via useSlidingIndicator
 * - Positioned cleanly at desktop bottom-left so top notch & bottom-right bot never collide.
 */
export const MorphPillMenu: React.FC<MorphPillMenuProps> = ({
  openMandirsCount,
  onJumpSection,
  onOpenAgentHub,
  hasAudioDock = false,
}) => {
  const [open, setOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const toggleBtnRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const lalita = SANCTUARY_BOTS[0];

  const { containerRef: themeTrackRef, setItemRef: setThemeRef, pillStyle: themePill } =
    useSlidingIndicator<'light' | 'dark'>(theme);

  useEffect(() => {
    setSoundOn(getKineticSoundEnabled());
    setTheme(document.documentElement.classList.contains('dark') ? 'dark' : 'light');
    const onSoundEv = (e: Event) => {
      const detail = (e as CustomEvent<{ on: boolean }>)?.detail;
      if (typeof detail?.on === 'boolean') setSoundOn(detail.on);
    };
    window.addEventListener('vrind-kinetic-sound', onSoundEv);
    return () => window.removeEventListener('vrind-kinetic-sound', onSoundEv);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        toggleBtnRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const applyTheme = (next: 'light' | 'dark') => {
    setTheme(next);
    document.documentElement.classList.toggle('dark', next === 'dark');
    try {
      window.localStorage.setItem('vrind_theme', next);
    } catch {
      // ignore storage errors
    }
    sfxTick();
  };

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setKineticSoundEnabled(next);
    if (next) sfxSparkle();
  };

  const handleToggleOpen = () => {
    sfxTick();
    if (!open && toggleBtnRef.current && panelRef.current) {
      const r = toggleBtnRef.current.getBoundingClientRect();
      panelRef.current.style.transformOrigin = `${Math.round(r.left + r.width / 2)}px ${Math.round(
        r.top + r.height / 2
      )}px`;
    }
    setOpen((v) => !v);
  };

  return (
    <div className="vk-portal-layer">
      {/* Floating Pill Cluster (Desktop bottom-right beside Bot FAB: zero overlap with Privacy toast or centered controls) */}
      <div
        className={`hidden md:flex fixed right-[86px] z-[48] items-center gap-1.5 transition-[transform,bottom] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          hasAudioDock ? 'bottom-24' : 'bottom-[22px]'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            sfxTick();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          aria-label="Scroll to top"
          className="w-10 h-10 rounded-full border border-[var(--vk-line)] bg-[var(--vk-canvas)] text-[var(--vk-ink)] shadow-[var(--vk-shadow-pill)] flex items-center justify-center hover:bg-[var(--vk-wash)] active:scale-95 transition-colors cursor-pointer"
        >
          <Home className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={toggleSound}
          aria-pressed={soundOn}
          aria-label={soundOn ? 'Mute sanctuary foley' : 'Enable sanctuary foley'}
          className="w-10 h-10 rounded-full border border-[var(--vk-line)] bg-[var(--vk-canvas)] text-[var(--vk-ink)] shadow-[var(--vk-shadow-pill)] flex items-center justify-center hover:bg-[var(--vk-wash)] active:scale-95 transition-colors cursor-pointer"
        >
          {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 opacity-60" />}
        </button>

        <button
          ref={toggleBtnRef}
          type="button"
          onClick={handleToggleOpen}
          aria-expanded={open}
          aria-controls="vk-morph-menu-panel"
          className="h-10 px-4 rounded-full border border-[var(--vk-line)] bg-[var(--vk-canvas)] text-[var(--vk-ink)] shadow-[var(--vk-shadow-pill)] inline-flex items-center gap-2 text-xs font-semibold hover:bg-[var(--vk-wash)] active:scale-95 transition-colors cursor-pointer"
        >
          {open ? <X className="w-4 h-4" /> : <Compass className="w-4 h-4" />}
          <span>{open ? 'Close' : 'Sanctuary Index'}</span>
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
        </button>
      </div>

      {/* Full-Viewport Rounded Morph Panel */}
      <div
        id="vk-morph-menu-panel"
        aria-hidden={!open}
        onClick={(e) => {
          if (e.target === e.currentTarget) setOpen(false);
        }}
        className={`fixed inset-0 z-[70] bg-black/35 dark:bg-black/65 p-4 flex items-center justify-center transition-opacity duration-300 ${
          open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-label="Kinetic Sanctuary Index"
          style={{ cornerShape: 'squircle' } as React.CSSProperties}
          className={`w-full max-w-lg rounded-[28px] bg-[var(--vk-canvas)] border border-[var(--vk-line)] shadow-[var(--vk-shadow-panel)] p-6 sm:p-8 flex flex-col gap-6 transition-[transform,opacity] duration-[460ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${
            open ? 'scale-100 opacity-100' : 'scale-95 opacity-0'
          }`}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="w-12 h-12 shrink-0 flex items-center justify-center">
                <SanctuaryBotAvatar agent={lalita} size={46} animated={open} />
              </span>
              <div>
                <p className="text-sm font-semibold text-[var(--vk-ink)]">
                  Right then. Where to next in Vrindavan?
                </p>
                <p className="text-xs text-[var(--vk-muted)] mt-0.5">
                  {openMandirsCount}/4 Holy Mandirs open right now (live IST)
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close Sanctuary Index"
              className="w-9 h-9 rounded-full border border-[var(--vk-line)] bg-[var(--vk-wash)] text-[var(--vk-ink)] flex items-center justify-center cursor-pointer active:scale-95"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <ul className="grid gap-1">
            {MENU_ITEMS.map((it, idx) => (
              <li
                key={it.id}
                style={{
                  transitionDelay: open ? `${60 + idx * 32}ms` : '0ms',
                }}
                className={`transition-[opacity,transform] duration-[380ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${
                  open ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-1.5'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onJumpSection(it.id);
                  }}
                  className="w-full py-1.5 flex items-baseline gap-3 text-left text-xl sm:text-2xl tracking-[-0.025em] text-[var(--vk-muted)] hover:text-[var(--vk-ink)] transition-colors cursor-pointer"
                >
                  <span className="text-xs font-mono text-[var(--vk-faint)] tabular-nums">
                    {it.num}
                  </span>
                  <span>{it.label}</span>
                </button>
              </li>
            ))}
            <li>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenAgentHub();
                }}
                className="w-full py-1.5 flex items-baseline gap-3 text-left text-xl sm:text-2xl tracking-[-0.025em] text-[var(--vk-muted)] hover:text-[var(--vk-ink)] transition-colors cursor-pointer"
              >
                <span className="text-xs font-mono text-[var(--vk-faint)] tabular-nums">07</span>
                <span>Open 14-Bot AgentHub</span>
              </button>
            </li>
          </ul>

          <div className="pt-4 border-t border-[var(--vk-rule)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--vk-muted)]">
              <a href="https://bhav.vrindopnishad.in/" className="hover:text-[var(--vk-ink)]">
                bhav ↗
              </a>
              <a href="https://path.vrindopnishad.in/" className="hover:text-[var(--vk-ink)]">
                path ↗
              </a>
              <a href="https://din.vrindopnishad.in/" className="hover:text-[var(--vk-ink)]">
                din ↗
              </a>
              <a href="https://pic.vrindopnishad.in/" className="hover:text-[var(--vk-ink)]">
                pic ↗
              </a>
            </div>

            <div
              ref={themeTrackRef}
              role="group"
              aria-label="Appearance"
              className="relative inline-flex items-center p-1 rounded-full bg-[var(--vk-wash)] border border-[var(--vk-line)]"
            >
              {themePill.ready && (
                <span
                  aria-hidden="true"
                  className="absolute top-1 bottom-1 left-0 rounded-full bg-[var(--vk-cta-bg)] transition-[transform,width] duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)] pointer-events-none"
                  style={{
                    width: `${themePill.width}px`,
                    transform: `translate3d(${themePill.left}px, 0, 0)`,
                  }}
                />
              )}
              {(['light', 'dark'] as const).map((mode) => (
                <button
                  key={mode}
                  ref={setThemeRef(mode)}
                  type="button"
                  aria-pressed={theme === mode}
                  onClick={() => applyTheme(mode)}
                  className={`relative z-10 px-3 py-1 rounded-full text-xs font-medium capitalize transition-colors cursor-pointer ${
                    theme === mode ? 'text-[var(--vk-cta-ink)]' : 'text-[var(--vk-muted)]'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
