import { useEffect, useState } from 'react';

const TEXT_INPUT_TYPES = new Set([
  '',
  'text',
  'search',
  'email',
  'url',
  'tel',
  'password',
  'number',
]);

function isTextInputElement(target: EventTarget | null): boolean {
  if (!target || typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement)) {
    return false;
  }
  if (target.isContentEditable) return true;
  if (target instanceof HTMLTextAreaElement) return !target.readOnly && !target.disabled;
  if (target instanceof HTMLInputElement) {
    return !target.readOnly && !target.disabled && TEXT_INPUT_TYPES.has((target.type || '').toLowerCase());
  }
  return false;
}

/**
 * Detects an open software keyboard on mobile viewports (< 768px) using both
 * visualViewport height compression and active text input focus, avoiding sudden
 * floating-bar jumps on Android Chrome and iOS Safari.
 */
export function useKeyboardOpen(): boolean {
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    let baselineHeight = Math.max(window.innerHeight, window.visualViewport?.height || 0);
    let blurTimer: number | null = null;

    const evaluate = () => {
      if (window.innerWidth >= 768) {
        setIsKeyboardOpen(false);
        return;
      }

      const vv = window.visualViewport;
      const layoutHeight = window.innerHeight;
      if (layoutHeight > baselineHeight) baselineHeight = layoutHeight;

      const viewportDelta = vv ? baselineHeight - vv.height : 0;
      const heightCompressed = viewportDelta > 110;
      const inputFocused = isTextInputElement(document.activeElement);

      setIsKeyboardOpen(heightCompressed || inputFocused);
    };

    const handleFocusIn = (e: FocusEvent) => {
      if (blurTimer !== null) {
        window.clearTimeout(blurTimer);
        blurTimer = null;
      }
      if (isTextInputElement(e.target)) {
        evaluate();
      }
    };

    const handleFocusOut = () => {
      if (blurTimer !== null) window.clearTimeout(blurTimer);
      blurTimer = window.setTimeout(() => {
        blurTimer = null;
        evaluate();
      }, 90);
    };

    const handleOrientation = () => {
      baselineHeight = Math.max(window.innerHeight, window.visualViewport?.height || 0);
      evaluate();
    };

    document.addEventListener('focusin', handleFocusIn, true);
    document.addEventListener('focusout', handleFocusOut, true);
    window.addEventListener('resize', evaluate, { passive: true });
    window.addEventListener('orientationchange', handleOrientation, { passive: true });
    window.visualViewport?.addEventListener('resize', evaluate, { passive: true });

    evaluate();

    return () => {
      if (blurTimer !== null) window.clearTimeout(blurTimer);
      document.removeEventListener('focusin', handleFocusIn, true);
      document.removeEventListener('focusout', handleFocusOut, true);
      window.removeEventListener('resize', evaluate);
      window.removeEventListener('orientationchange', handleOrientation);
      window.visualViewport?.removeEventListener('resize', evaluate);
    };
  }, []);

  return isKeyboardOpen;
}
