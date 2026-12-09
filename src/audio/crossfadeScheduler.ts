/**
 * Dual-Gain-in-Series Equal-Power Crossfade & Audio-Clock Completion Scheduler (Phase 1b)
 *
 * Strictly enforces Amendment 1b engineering invariants:
 * 1. Each deck has TWO GainNodes in series: `deckGain` -> `retireGain` -> `lufsGain`.
 *    - `deckGain` carries ONLY the equal-power `setValueCurveAtTime` fade-in/out curve.
 *    - `retireGain` is untouched until interrupted, then performs a clean 65-95 ms ramp
 *      to exact `0` via `linearRampToValueAtTime` / `setTargetAtTime` WITHOUT EVER reading
 *      an automating `AudioParam.value` or calling `cancelAndHoldAtTime`.
 * 2. `setValueCurveAtTime` rules strictly honored:
 *    - `cancelScheduledValues(now)` + `setValueAtTime(anchor, now)` strictly BEFORE
 *      `setValueCurveAtTime(curve, now + 0.002, durationSec)` (curve length >= 2, no other
 *      automation scheduled inside the curve window; fade-out curves end at EXACT `0`).
 * 3. Completion signal uses a silent `ConstantSourceNode` (or muted `OscillatorNode` fallback)
 *    with `.stop(endTime)` whose `onended` drives teardown — plus `setTimeout` safety net
 *    and `visibilitychange` reconciliation. ZERO `requestAnimationFrame` anywhere.
 */

export interface DeckGainChain {
  deckGain: GainNode;
  retireGain: GainNode;
  lufsGain: GainNode;
  /** True once `retireGain` has been triggered so we never double-schedule on it. */
  retired: boolean;
  /** AudioContext timestamp when the active curve window ends. */
  curveEndAudioTime: number;
}

export interface AudioClockTimerHandle {
  cancel: () => void;
  readonly targetAudioTime: number;
}

const pendingReconcilers = new Set<() => void>();
let visibilityBound = false;

function ensureVisibilityReconciler(): void {
  if (visibilityBound || typeof document === 'undefined') return;
  visibilityBound = true;
  document.addEventListener('visibilitychange', () => {
    for (const fn of Array.from(pendingReconcilers)) {
      try {
        fn();
      } catch {}
    }
  });
}

/**
 * Generates an equal-power fade-in curve (`0 -> 1`, `sin(t * pi/2)`, length >= 2).
 */
export function buildEqualPowerFadeInCurve(steps = 64): Float32Array {
  const count = Math.max(8, Math.min(256, Math.round(steps)));
  const curve = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    curve[i] = Math.sin(t * Math.PI * 0.5);
  }
  curve[0] = 0;
  curve[count - 1] = 1;
  return curve;
}

/**
 * Generates an equal-power fade-out curve (`1 -> 0`, `cos(t * pi/2)`, length >= 2),
 * ending at EXACT `0` before disconnect to prevent DC pop.
 */
export function buildEqualPowerFadeOutCurve(steps = 64): Float32Array {
  const count = Math.max(8, Math.min(256, Math.round(steps)));
  const curve = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    curve[i] = Math.cos(t * Math.PI * 0.5);
  }
  curve[0] = 1;
  curve[count - 1] = 0;
  return curve;
}

/**
 * Allocates the dual-gain-in-series deck output chain (`deckGain -> retireGain -> lufsGain -> output`).
 */
export function createDeckGainChain(
  ctx: AudioContext,
  outputNode: AudioNode,
  lufsTrimGain: number,
  initialDeckGain = 0
): DeckGainChain {
  const now = ctx.currentTime;
  const deckGain = ctx.createGain();
  deckGain.gain.setValueAtTime(Math.max(0, Math.min(1, initialDeckGain)), now);

  const retireGain = ctx.createGain();
  retireGain.gain.setValueAtTime(1, now);

  const lufsGain = ctx.createGain();
  lufsGain.gain.setValueAtTime(Math.max(0.1, Math.min(2.5, lufsTrimGain)), now);

  deckGain.connect(retireGain);
  retireGain.connect(lufsGain);
  lufsGain.connect(outputNode);

  return {
    deckGain,
    retireGain,
    lufsGain,
    retired: false,
    curveEndAudioTime: now,
  };
}

export function disconnectDeckGainChain(chain: DeckGainChain | null | undefined): void {
  if (!chain) return;
  try { chain.deckGain.disconnect(); } catch {}
  try { chain.retireGain.disconnect(); } catch {}
  try { chain.lufsGain.disconnect(); } catch {}
}

/**
 * Schedules a callback aligned to `targetAudioTime` using a silent Web Audio
 * `ConstantSourceNode` (or muted `OscillatorNode` fallback) `.stop(targetAudioTime)` `onended`
 * signal, backed by a `setTimeout` safety net and `visibilitychange` reconciliation.
 */
export function scheduleAudioClockCompletion(
  ctx: AudioContext,
  durationSec: number,
  onComplete: () => void
): AudioClockTimerHandle {
  ensureVisibilityReconciler();
  const safeDur = Math.max(0.02, durationSec);
  const startAudioTime = ctx.currentTime;
  const targetAudioTime = startAudioTime + safeDur;
  let settled = false;
  let srcNode: AudioScheduledSourceNode | null = null;
  let muteSink: GainNode | null = null;
  let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

  const cleanupSignal = () => {
    pendingReconcilers.delete(reconcile);
    if (fallbackTimer) {
      clearTimeout(fallbackTimer);
      fallbackTimer = null;
    }
    if (srcNode) {
      try {
        srcNode.onended = null;
        srcNode.stop();
        srcNode.disconnect();
      } catch {}
      srcNode = null;
    }
    if (muteSink) {
      try {
        muteSink.disconnect();
      } catch {}
      muteSink = null;
    }
  };

  const fireOnce = () => {
    if (settled) return;
    settled = true;
    cleanupSignal();
    onComplete();
  };

  const reconcile = () => {
    if (settled) return;
    if (ctx.currentTime >= targetAudioTime - 0.005) {
      fireOnce();
    }
  };
  pendingReconcilers.add(reconcile);

  try {
    muteSink = ctx.createGain();
    muteSink.gain.setValueAtTime(0, startAudioTime);
    muteSink.connect(ctx.destination);

    if (typeof ctx.createConstantSource === 'function') {
      const cs = ctx.createConstantSource();
      cs.offset.setValueAtTime(0, startAudioTime);
      cs.connect(muteSink);
      cs.onended = fireOnce;
      cs.start(startAudioTime);
      cs.stop(targetAudioTime);
      srcNode = cs;
    } else {
      const osc = ctx.createOscillator();
      osc.frequency.setValueAtTime(1, startAudioTime);
      osc.connect(muteSink);
      osc.onended = fireOnce;
      osc.start(startAudioTime);
      osc.stop(targetAudioTime);
      srcNode = osc;
    }
  } catch {
    // Safety net timer below still guarantees deterministic completion
  }

  // Safety-net timeout in case AudioContext suspends or a mock does not emit `onended`
  const fallbackMs = Math.round(safeDur * 1000) + 120;
  fallbackTimer = setTimeout(fireOnce, fallbackMs);
  (fallbackTimer as unknown as { unref?: () => void })?.unref?.();

  return {
    targetAudioTime,
    cancel: () => {
      settled = true;
      cleanupSignal();
    },
  };
}

/**
 * Schedules a sample-accurate equal-power fade-in on `inChain.deckGain` (`0 -> 1`)
 * and, if `outChain` is provided:
 * - If `outChain` is NOT mid-curve, schedules an equal-power fade-out (`1 -> 0`) on `outChain.deckGain`.
 * - If `outChain` IS mid-curve (e.g. rapid click interrupted an in-progress fade-in!), leaves
 *   `outChain.deckGain` untouched and smoothly ramps `outChain.retireGain` (`1 -> 0`) so we NEVER
 *   read an automating `AudioParam.value` or throw on overlapping `setValueCurveAtTime` windows!
 */
export function scheduleDualGainCrossfade(
  ctx: AudioContext,
  inChain: DeckGainChain,
  outChain: DeckGainChain | null,
  durationSec: number,
  onComplete: () => void
): AudioClockTimerHandle {
  const safeDur = Math.max(0.12, Math.min(8, durationSec));
  const now = ctx.currentTime;
  const curveStart = now + 0.002; // Strictly after anchor timestamp -> zero Chromium click!
  const steps = Math.min(128, Math.max(32, Math.round(safeDur * 32)));

  // Incoming deck fade-in: 0 -> 1 on `deckGain`
  const inCurve = buildEqualPowerFadeInCurve(steps);
  try {
    inChain.deckGain.gain.cancelScheduledValues(now);
    inChain.deckGain.gain.setValueAtTime(0, now);
    if (typeof inChain.deckGain.gain.setValueCurveAtTime === 'function') {
      inChain.deckGain.gain.setValueCurveAtTime(inCurve, curveStart, safeDur);
    } else {
      inChain.deckGain.gain.linearRampToValueAtTime(1, curveStart + safeDur);
    }
    inChain.curveEndAudioTime = curveStart + safeDur;
  } catch {
    try {
      inChain.deckGain.gain.setTargetAtTime(1, now, Math.max(0.04, safeDur / 4));
    } catch {}
  }

  // Outgoing deck fade-out
  if (outChain && !outChain.retired) {
    const outMidCurve = now < outChain.curveEndAudioTime + 0.015;
    if (outMidCurve) {
      // Outgoing deck is still automating on `deckGain` -> fade cleanly on `retireGain` using ONLY
      // `setTargetAtTime(0, now, tau)`! Because `retireGain` NEVER uses `setValueCurveAtTime`, a later
      // rapid click can safely accelerate retirement on `retireGain` via a faster `setTargetAtTime(0)`
      // with ZERO Web Audio NotSupportedError overlap exceptions and ZERO mid-curve `.value` reads!
      outChain.retired = true;
      const tau = Math.max(0.03, safeDur / 3.8);
      try {
        outChain.retireGain.gain.setTargetAtTime(0, now, tau);
      } catch {}
    } else {
      const outCurve = buildEqualPowerFadeOutCurve(steps);
      try {
        outChain.deckGain.gain.cancelScheduledValues(now);
        outChain.deckGain.gain.setValueAtTime(1, now);
        if (typeof outChain.deckGain.gain.setValueCurveAtTime === 'function') {
          outChain.deckGain.gain.setValueCurveAtTime(outCurve, curveStart, safeDur);
        } else {
          outChain.deckGain.gain.linearRampToValueAtTime(0, curveStart + safeDur);
        }
        outChain.curveEndAudioTime = curveStart + safeDur;
      } catch {
        // Never assign `.value` over an active curve; fall back cleanly to `retireGain`!
        outChain.retired = true;
        try {
          outChain.retireGain.gain.setTargetAtTime(0, now, Math.max(0.03, safeDur / 3.8));
        } catch {}
      }
    }
  }

  return scheduleAudioClockCompletion(ctx, safeDur + 0.02, onComplete);
}

/**
 * Smoothly retires an interrupted deck via its dedicated `retireGain` (`1 -> 0` over 45-120 ms)
 * using ONLY composable `setTargetAtTime(0, now, tau)` -> NEVER conflicts with any prior ramp
 * or active `setValueCurveAtTime` on `deckGain`, NEVER reads `AudioParam.value`, NEVER throws!
 */
export function scheduleDeckMicroRetire(
  ctx: AudioContext,
  chain: DeckGainChain,
  fadeSec = 0.08,
  onFinished: () => void
): AudioClockTimerHandle {
  const safeFade = Math.max(0.045, Math.min(0.25, fadeSec));
  const now = ctx.currentTime;
  const tau = Math.max(0.012, safeFade / 4.2); // Reaches < 1.5% by `safeFade`, exact silence before teardown

  chain.retired = true;
  try {
    // Anchor at 1 only if untouched; otherwise `setTargetAtTime(0)` smoothly bends current live trajectory!
    chain.retireGain.gain.setTargetAtTime(0, now, tau);
    // Guarantee exact 0 right before node disconnect (after `safeFade` > 4 time constants)
    chain.retireGain.gain.setValueAtTime(0, now + safeFade + 0.012);
  } catch {}

  return scheduleAudioClockCompletion(ctx, safeFade + 0.025, onFinished);
}
