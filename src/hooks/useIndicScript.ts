import { useEffect, useState } from 'react';
import {
  getIndicScriptState,
  subscribeIndicScript,
  setIndicScript,
  setTamilSuperscripts,
  ensureIndicScriptFont,
  type IndicScriptId,
  type IndicScriptState,
} from '../utils/indicScript';

/**
 * SSR-safe React hook binding any reader component to the global Pan-India
 * Indic Script preference (`dev` on initial SSR pass -> hydrates user's saved
 * script cleanly with zero hydration mismatch).
 */
export function useIndicScript(): IndicScriptState & {
  setScript: (script: IndicScriptId) => void;
  setTamilSuperscripts: (enabled: boolean) => void;
} {
  const [state, setState] = useState<IndicScriptState>({
    script: 'dev',
    tamilSuperscripts: true,
  });

  useEffect(() => {
    const current = getIndicScriptState();
    setState(current);
    if (current.script !== 'dev') {
      ensureIndicScriptFont(current.script);
    }
    return subscribeIndicScript((next) => {
      setState(next);
    });
  }, []);

  return {
    script: state.script,
    tamilSuperscripts: state.tamilSuperscripts,
    setScript: setIndicScript,
    setTamilSuperscripts,
  };
}
