/**
 * ReadingMusicPrompt — Calm, Non-Autoplay Reading Ambience Pill
 *
 * Strictly obeys browser autoplay policies: zero audio starts until a user gesture.
 * Offers:
 *  - A gentle, once-dismissible inline pill to enable curated serene reading music.
 *  - A subtle suggestion chip when navigating to a scripture with a different mapped mood/raga
 *    while the user has manually locked a track.
 *  - A respectful quiet indicator on scriptures marked "Sacred Silence" (`isSilentContext`).
 */

import React, { useState } from 'react';
import { Music, Sparkles, VolumeX, X } from 'lucide-react';
import { IOSSpinner } from '../common/IOSActivityIndicator';
import type { MusicEngineSnapshot } from '../../types/music';

export interface ReadingMusicPromptProps {
  musicSnap: MusicEngineSnapshot;
  onEnableMusic: () => Promise<void>;
  onAcceptSuggestion: () => Promise<void>;
  onDismissPrompt: () => void;
  onOpenMixer?: () => void;
}

export const ReadingMusicPrompt: React.FC<ReadingMusicPromptProps> = ({
  musicSnap,
  onEnableMusic,
  onAcceptSuggestion,
  onDismissPrompt,
  onOpenMixer,
}) => {
  const [isBusy, setIsBusy] = useState(false);

  // 1. Sacred Silence indicator (when a scripture is explicitly marked silent)
  if (musicSnap.isSilentContext) {
    return (
      <div
        role="status"
        data-testid="music-silent-banner"
        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#FAF6EE] dark:bg-[#221B14] border border-amber-900/10 dark:border-[#3A3024] text-[11.5px] font-serif text-[#5C4B3B] dark:text-[#C4B9A8]"
      >
        <VolumeX className="w-3.5 h-3.5 text-amber-800 dark:text-[#FACC15] shrink-0" />
        <span>मौन पाठ क्षेत्र — इस पावन मंत्र/पाठ हेतु पृष्ठभूमि संगीत शांत रखा गया है</span>
      </div>
    );
  }

  // 2. Non-intrusive contextual suggestion when music is playing on a user-locked track
  if (
    musicSnap.isPlaying &&
    musicSnap.userLockedTrack &&
    musicSnap.suggestedResolution &&
    musicSnap.suggestedResolution.trackId &&
    musicSnap.suggestedResolution.trackId !== musicSnap.currentTrack?.id
  ) {
    return (
      <div
        role="status"
        data-testid="music-context-suggestion"
        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#FAF6EE] dark:bg-[#221B14] border border-amber-900/15 dark:border-[#3A3024] text-[11.5px] font-serif text-[#1C140D] dark:text-[#F5EFE6]"
      >
        <Sparkles className="w-3.5 h-3.5 text-amber-700 dark:text-[#FACC15] shrink-0" />
        <span className="truncate max-w-[200px] sm:max-w-[280px]">
          {musicSnap.suggestedResolution.mappingName || 'इस ग्रंथ हेतु अनुशंसित धुन'}
          {musicSnap.suggestedResolution.basisLabel ? ` · ${musicSnap.suggestedResolution.basisLabel}` : ''}
        </span>
        <button
          type="button"
          disabled={isBusy}
          aria-busy={isBusy}
          onClick={async () => {
            if (isBusy) return;
            setIsBusy(true);
            try {
              await onAcceptSuggestion();
            } finally {
              setIsBusy(false);
            }
          }}
          className="px-2.5 py-0.5 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold font-bold text-[11px] cursor-pointer disabled:opacity-60 inline-flex items-center gap-1"
        >
          {isBusy && <IOSSpinner size="xs" theme="current" />}
          <span>बदलें</span>
        </button>
      </div>
    );
  }

  // 3. First-visit gentle non-autoplay prompt (only when music off & not dismissed)
  if (
    musicSnap.isPlaying ||
    musicSnap.preferences.musicEnabled ||
    musicSnap.preferences.readingPromptDismissed ||
    musicSnap.preferences.voiceOnly
  ) {
    return null;
  }

  return (
    <div
      data-testid="reading-music-prompt"
      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#FAF6EE] dark:bg-[#221B14] border border-amber-900/15 dark:border-[#3A3024] text-[11.5px] font-serif text-[#1C140D] dark:text-[#F5EFE6]"
    >
      <Music className="w-3.5 h-3.5 text-amber-800 dark:text-[#FACC15] shrink-0" />
      <span>शांत पठन संगीत</span>
      <span className="hidden sm:inline px-1.5 py-0.5 rounded-full bg-white dark:bg-[#14100C] text-[9.5px] font-mono text-[#6B5B4B] dark:text-[#B8AE9F]">
        Silence-first · Instrumental
      </span>
      <button
        type="button"
        disabled={isBusy}
        aria-busy={isBusy}
        onClick={async () => {
          if (isBusy) return;
          setIsBusy(true);
          try {
            await onEnableMusic();
          } finally {
            setIsBusy(false);
          }
        }}
        className="px-2.5 py-0.5 rounded-full bg-[#1C140D] text-[#FEF08A] dark:bg-[#FEF08A] dark:text-[#422006] dark:vrind-on-gold font-bold text-[11px] cursor-pointer disabled:opacity-60 inline-flex items-center gap-1 transition-colors"
      >
        {isBusy && <IOSSpinner size="xs" theme="current" />}
        <span>आरम्भ करें</span>
      </button>
      {onOpenMixer && (
        <button
          type="button"
          onClick={onOpenMixer}
          className="text-[11px] text-[#78350F] dark:text-[#D6CEC2] underline underline-offset-2 cursor-pointer"
        >
          धुनें
        </button>
      )}
      <button
        type="button"
        onClick={onDismissPrompt}
        aria-label="शांत संगीत सुझाव छिपाएँ"
        className="w-5 h-5 rounded-full inline-flex items-center justify-center text-neutral-500 hover:bg-amber-900/10 cursor-pointer"
      >
        <X className="w-3 h-3" />
      </button>
    </div>
  );
};
