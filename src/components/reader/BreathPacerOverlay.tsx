/**
 * BreathPacerOverlay — Calm Visual Breath-Paced Chanting Guide (~6 breaths/min / 0.1 Hz)
 *
 * Evidence Tag: EXPERIMENTAL (general ~6 breaths/min slow breathing is research-supported,
 * whereas stanza-aligned chanting pacing is experimental; includes lightheadedness comfort stop).
 *
 * Performance:
 * - Zero 60 Hz React re-render storm! Smooth progress bar scaleX is driven directly via a
 *   DOM ref (`transform: scaleX(...)` — GPU composited only) inside rAF, while React state
 *   updates at most ~2 Hz when the displayed phase or 0.5 s countdown changes.
 * - Strictly respects `prefers-reduced-motion`.
 * - Solid Warm Porcelain / Deep Sandalwood surface (zero backdrop-blur).
 */

import React, { useEffect, useRef, useState } from 'react';
import { Wind, X } from 'lucide-react';
import {
  clampBreathBpm,
  computeBreathPhaseAtTime,
  type BreathPhaseSnapshot,
} from '../../audio/breathPaceEngine';
import type { BreathSegmentCue } from '../../types/music';

export interface BreathPacerOverlayProps {
  enabled: boolean;
  bpm: number;
  activeStanzaIndex?: number;
  customCue?: BreathSegmentCue | null;
  onChangeBpm: (nextBpm: number) => void;
  onClose: () => void;
}

export const BreathPacerOverlay: React.FC<BreathPacerOverlayProps> = ({
  enabled,
  bpm,
  activeStanzaIndex,
  customCue,
  onChangeBpm,
  onClose,
}) => {
  const [reducedMotion, setReducedMotion] = useState(false);
  const [displaySnap, setDisplaySnap] = useState<BreathPhaseSnapshot>(() =>
    computeBreathPhaseAtTime(0, bpm, customCue)
  );
  const barRef = useRef<HTMLDivElement | null>(null);
  const lastUiKeyRef = useRef<string>('');

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', handler);
    return () => mq.removeEventListener?.('change', handler);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let rafId: number | null = null;
    const startMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    lastUiKeyRef.current = '';

    const applySnapshot = (elapsedSec: number) => {
      const snap = computeBreathPhaseAtTime(elapsedSec, bpm, customCue);
      const scaleRatio = reducedMotion
        ? snap.phase === 'inhale'
          ? 1
          : snap.phase === 'exhale'
            ? 0.5
            : 0.12
        : snap.phase === 'inhale'
          ? Math.max(0.06, snap.phaseProgress01)
          : snap.phase === 'exhale'
            ? Math.max(0.08, 1 - snap.phaseProgress01)
            : 0.08;

      if (barRef.current) {
        barRef.current.style.transform = `scaleX(${scaleRatio.toFixed(4)})`;
      }

      // Update React text only when phase or half-second countdown bucket actually changes (~2 Hz max)
      const halfSecBucket = Math.round(snap.remainingInPhaseSec * 2);
      const key = `${snap.phase}:${halfSecBucket}:${snap.bpm}`;
      if (key !== lastUiKeyRef.current) {
        lastUiKeyRef.current = key;
        setDisplaySnap(snap);
      }
    };

    applySnapshot(0);

    const tick = () => {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      applySnapshot((now - startMs) / 1000);
      rafId = window.requestAnimationFrame(tick);
    };

    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      if (rafId !== null && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [enabled, activeStanzaIndex, bpm, customCue, reducedMotion]);

  if (!enabled) return null;

  const snap = displaySnap;

  return (
    <div
      role="region"
      aria-label="श्वास-लय पाठ मार्गदर्शक (Breath-paced chanting relaxation guide)"
      data-testid="breath-pacer-overlay"
      className="rounded-[16px] bg-[#FAF6EE] dark:bg-[#221B14] border border-amber-900/15 dark:border-[#3A3024] p-3 space-y-2"
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-7 h-7 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold flex items-center justify-center shrink-0">
            <Wind className="w-3.5 h-3.5" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-serif font-bold text-[12px] text-[#1C140D] dark:text-[#F5EFE6]">
                श्वास-लय पाठ ({snap.bpm} / min · {snap.cycleDurationSec}s)
              </span>
              <span className="px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 text-[9.5px] font-mono font-semibold">
                Experimental
              </span>
            </div>
            <p className="text-[10.5px] font-serif text-[#5C4B3B] dark:text-[#B8AE9F]">
              Gentle relaxation practice — breathe naturally and pause anytime if you feel lightheaded.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {[5, 6, 7].map((val) => (
            <button
              key={val}
              type="button"
              onClick={() => onChangeBpm(clampBreathBpm(val))}
              className={`min-h-[32px] px-2.5 py-1 rounded-full text-[10.5px] font-mono cursor-pointer ${
                Math.round(bpm) === val
                  ? 'bg-[#1C140D] text-[#FEF08A] dark:bg-[#FEF08A] dark:text-[#422006] vrind-on-gold font-bold'
                  : 'bg-white dark:bg-[#14100C] text-[#5C4B3B] dark:text-[#C4B9A8] border border-amber-900/10 dark:border-[#3A3024]'
              }`}
            >
              {val} bpm
            </button>
          ))}
          <button
            type="button"
            data-testid="breath-comfort-stop"
            onClick={onClose}
            className="min-h-[32px] px-2.5 py-1 rounded-full bg-white dark:bg-[#14100C] border border-amber-900/15 dark:border-[#3A3024] text-[10px] font-serif font-semibold text-[#78350F] dark:text-[#FEF08A] cursor-pointer"
          >
            Natural Pace
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="श्वास मार्गदर्शक बंद करें"
            className="w-8 h-8 rounded-full bg-white dark:bg-[#14100C] text-[#5C4B3B] dark:text-[#C4B9A8] flex items-center justify-center cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Live Breath Phase Bar (GPU scaleX driven via ref — zero React re-renders) */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11.5px] font-serif">
          <span className="font-bold text-[#78350F] dark:text-[#FEF08A]">
            {snap.labelHi} · {snap.labelEn}
          </span>
          <span className="font-mono text-[11px] text-[#5C4B3B] dark:text-[#C4B9A8] tabular-nums">
            {snap.remainingInPhaseSec.toFixed(1)}s
          </span>
        </div>
        <div className="h-2 w-full rounded-full bg-[#EFE6D5] dark:bg-[#14100C] overflow-hidden">
          <div
            ref={barRef}
            className={`h-full w-full origin-left rounded-full will-change-transform ${
              snap.phase === 'inhale'
                ? 'bg-amber-600 dark:bg-[#FACC15]'
                : snap.phase === 'exhale'
                  ? 'bg-emerald-600 dark:bg-emerald-400'
                  : 'bg-amber-900/30 dark:bg-amber-200/30'
            }`}
            style={{ transform: 'scaleX(0.08)' }}
          />
        </div>
      </div>
    </div>
  );
};
