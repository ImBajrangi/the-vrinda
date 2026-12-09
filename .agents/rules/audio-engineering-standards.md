# Vrindopnishad Audio Engineering Standing Rules

1. **Audio-Clock Automation Only (Mandatory Standing Rule)**:
   - `requestAnimationFrame` and `setInterval` must **NEVER** step `AudioParam` values (`.gain`, `.frequency`, `.detune`, `.pan`) directly.
   - Always use Web Audio hardware-clock automation: `setValueCurveAtTime`, `setTargetAtTime`, `linearRampToValueAtTime`, or `exponentialRampToValueAtTime` scheduled on `AudioContext.currentTime`.
   - The lookahead scheduler **MAY** use a JS timer (or Worker timer), **ONLY** to schedule future events on `ctx.currentTime` — never to step continuous gain curves.
   - UI volume / layer mixer sliders must use `setTargetAtTime` (`timeConstant` ~15–50 ms) to avoid zipper noise.
   - Enforced automatically by `tests/unit/audio-standing-rule.test.mjs` inside `npm run test`.

2. **`setValueCurveAtTime` & Dual-Gain-in-Series Crossfade Invariant**:
   - Always call `cancelScheduledValues(now)` + anchor `setValueAtTime(val, now)` BEFORE scheduling `setValueCurveAtTime(curve, now + eps, durationSec)` (`eps >= 0.002 s`, curve length `>= 2`, NO other automation scheduled inside `[start, start + duration]`).
   - Never read `AudioParam.value` mid-automation to resume a fade; give every deck two gain nodes in series (`deckGain` for crossfade curves + `retireGain` exclusively for interruption micro-ramps to exact `0`).
   - Fade-out curves must end at **exact `0`** before disconnecting nodes.
   - Never call `cancelAndHoldAtTime` (not universally supported in WebKit/Safari).

3. **Shared Reverb & Master Bus Safety**:
   - Permanent `20 Hz` DC-offset HPF before `masterLimiter`; `80 Hz` HPF and `1–4 kHz` speech-carve dip on `musicBus`.
   - Single shared stereo `ConvolverNode` with decorrelated L/R IR (`|lrCorrelation| < 0.2`, mono retention `~0.707`, explicit `normalize = true`). **Never** swap `convolver.buffer` during live playback.
   - Preserve ITU-R BS.1770 LUFS ducking (`>= 15 LU`, Clear Voice `>= 20 dB`) and narration sync (`<= 100 ms`).

4. **Byte-Budgeted Audio Cache & Deterministic Voice Cleanup**:
   - Decoded `AudioBuffer` caches must enforce a **byte budget** (`<= 40 MB` default, scaled down on low/unknown `navigator.deviceMemory`), never a flat count.
   - Every transient `OscillatorNode` / `AudioBufferSourceNode` voice must disconnect all created nodes in `onended` so `liveNodes = created - disconnected` stays flat across 2+ hour sessions.
