# Vrindopnishad Audio & Music Engineering Knowledge Base

*Last updated: 2026-12-11 • Grounded in Chrome `OfflineAudioContext` DSP analysis, Playwright Chromium/WebKit E2E profiling, and listening reviews.*

---

## 1. Acoustic Synthesis Lessons Learned

### A. Why "Soft Rain" Sounded Like Old AM Radio Static (and How We Fixed It)
- **Root Cause (`src/audio/focusTextures.ts`)**: Routing stationary pink noise through a `1280 Hz` bandpass filter (`Q = 0.45`) with a slow single sine LFO mimics a narrowband AM/shortwave speaker (`700–2500 Hz` stationary Gaussian turbulence). A single-sample `seed & 0x1fff` `1.45×` multiplier lasts `22 µs` at `44.1 kHz` — perceived as digital grit rather than rain.
- **Physical 3-Layer Courtyard Rainfall Solution**:
  1. **Dark Canopy & Foliage Earth Wash**: `68%` leaky brown wash (`0.990`) + `32%` 1-pole veiled pink mist modulated with loop-harmonic gusts (`k=1, 2`) so the wash breathes naturally without loop bumps.
  2. **Leaf & Sandstone Patter Impacts**: `~22` independent L/R Poisson droplet micro-bursts per second (`2 ms` attack, `16–52 ms` exponential decay) through per-drop state-variable bandpass filters (`850–4100 Hz`), with log-normal loudness variation and secondary courtyard bounces on heavy drops.
  3. **Physics-Based Minnaert Water Bubble Chirps**: `~5–7` brief (`13–24 ms`) upward pitch-chirping micro-bubbles (`f0 → 1.32..1.64×f0`, `620–1900 Hz`) smoothly windowed (`sin` × exponential decay) at delicate amplitude (`0.018–0.062`) to give authentic liquid water identity.
  4. **AM-Radio Midrange Scoop**: Replaced the `1280 Hz` bandpass box with a `-6.0 dB` peaking scoop at **`1450 Hz`** feeding a gentle breathing `4400 Hz` lowpass canopy filter, wrapped with a `2048`-sample (`~46 ms`) equal-power overlap crossfade across a `12`-second stereo buffer.
- **Verified Chrome `OfflineAudioContext` Delta**:
  - Stationary `pink` noise: `crestDb = 15.95 dB`, `breathRangeDb = 2.26 dB`
  - Physical `soft-rain`: **`crestDb = 24.90 dB`**, **`rmsDb = -35.05 dB`**, **`stereoCorr = -0.009`** (independent stereo droplets), **`maxSampleStep = 0.08576`** (zero seam clicks).

### B. Why Ensembles & Pads Felt Like a "Constantly Working Machine"
- **Root Causes**:
  1. **Unfiltered `sawtooth` & `triangle` harmonics**: Raw digital `sawtooth` oscillators boosted by `+7.5 dB` peaking EQs (`realAcousticInstruments.ts` initial version) and 12 continuous pad/drone oscillators (`createHarmonicPadAndDroneBed`) created continuous electronic buzz on small speakers.
  2. **Dense Nonstop Quantized Grids**: Scheduling `13` percussion strokes + `10` guitar strums per bar at `78–84 BPM` endlessly without empty space leaves zero silence for notes to decay.
  3. **Mono Dry Image**: Initial rendered correlation measured `stereoCorr = 0.984–0.989` (dry in-head mono).
- **Clean & Clear Musical Solutions**:
  - **Custom `PeriodicWave` Timbres (`realAcousticInstruments.ts`)**: Cached smooth partial rolloff (`1/n^1.35` harmonics for Sitar, velvet wood partials for Harmonium/Shehnai) replacing raw `sawtooth` buzz, paired with gentle warm lowpass slopes (`1850–2850 Hz`) while preserving empirically measured formant centers (`980→2650 Hz` Jivari bloom, `+5.2c` reed beat, `2050 Hz` conical woodwind center).
  - **Tidal Breathing Sine Pads (`focusInstruments.ts` & `musicEngine.ts`)**: Converted continuous pad pairs from `triangle` to pure `sine`, lowered stationary drone levels, and deepened slow tidal breath LFOs (`0.023–0.057 Hz`).
  - **4-Bar *Viram* Rest Architecture & Spacious Tempo (`realEnsembleEngine.ts` & `generativeFocusEngine.ts`)**: Relaxed pulse to `54–68 BPM` (`60 BPM` in Focus `creative`), lowered `rhythmBus` to `0.46` behind a `2200 Hz` acoustic room lowpass, pruned drum grids to spacious heartbeat pockets (`~5` strokes/bar), left open fingerstyle guitar decay (`3` arpeggio notes/bar), and silenced drums completely on **every 4th bar (`barIndex % 4 === 3`)** so listeners breathe in silence.
  - **Asymmetric L/R Courtyard Echo (`280–465 ms`, dark `< 1.35 kHz` LPF)**: Drops stereo correlation cleanly (`0.984 → 0.809` in `calm-break`, `0.842` in `creative`), adding gentle hall spaciousness without continuous reverb CPU weight.

---

## 2. Browser Audio, Play/Close & Background Stability Rules

### A. Background Wakeup Catch-Up Bomb (Root Cause of Clutter & Jitter)
- **What Broke**: Lookahead schedulers (`while (nextStepTime < horizon)`) scheduled missed events clamped onto `Math.max(ctx.currentTime + 0.01, nextStepTime)` whenever a background tab, modal close, or GC pause delayed JS by `35 ms – 800 ms`. On wakeup, 8–15 notes triggered on the **exact same `t + 0.01` timestamp** — creating an immediate burst of cluttered hits.
- **Invariant Fix (`realEnsembleEngine.ts`, `generativeFocusEngine.ts`, `musicEngine.ts`)**:
  - Any clock lagging below **`ctx.currentTime - 0.035`** MUST silently advance step/phrase counters (`+= missed * stride`) without scheduling stale backlog onto `now + 0.01`.
  - Cap rhythmic steps scheduled per single tick (`<= 12`).
  - Verified by regression unit test in `tests/unit/real-acoustic-instruments.test.mjs` (`6.4 s` background sleep wakeup).

### B. Elimination of UI Re-Render Storms, Close Flicker & Background Drain
- **`FloatingAudioPlayer.tsx` Selector Scoping**: Replaced `Object.is(a, b)` when the Music sheet is open (`which triggered full FloatingAudioPlayer + MusicStudioPanel + FocusSanctuaryView re-renders every 1 second from 1 Hz clock ticks!`) with structural field equality (`sleepTimer.remainingSec` tracked only while sleep timer actively counts down). Profiling dropped expanded active playback to **`4–6` renders over `3 s` (`~1.5/s`, mostly initial mount + 1s timer)**.
- **Clock & Animation Discipline on Hidden Tabs**:
  - `musicEngine.ts` skips `1 Hz` React state emissions while `document.hidden === true`, reconciling cleanly on return to foreground.
  - `DhyanaFocusModal.tsx` caps breathing ring DOM updates at `<= 30 fps` (`33 ms`) and suspends `rAF` + timer state updates via `visibilitychange` while hidden.
- **Synchronous Close Synchronization (`App.tsx` + `FloatingAudioPlayer.tsx`)**:
  - Replaced competing transform keyframes (`apple-view-enter`/`exit` fighting `<aside>` transitions + constant `animate-apple-eq-*` repaint bars) with clean single-layer transitions (`180 ms`) and synchronized `App.tsx` `onClose` optimistic state clearing alongside `musicEngine.pause({ softFadeSec: 0.45 })`, preventing close/remount flicker during smooth audio fade-out.

### C. Core Safety & Evidence Standards (Unchanged Invariants)
- **Single Shared Context**: `SharedAudioContextManager` (`latencyHint: 'playback'`, `20 Hz` DC block HPF, `-2.5 dB` limiter, `80 Hz` mobile speaker HPF, dynamic `2.4 kHz` speech carve filter).
- **Dual-Gain Crossfading**: Dedicated `deckGain` (`setValueCurveAtTime` exact `0` end) + `retireGain` (`setTargetAtTime` interrupt ramp) + silent `ConstantSourceNode.onended` completion signal. Zero `rAF` or `setInterval` stepping `AudioParam` values.
- **Node Lifetime Conservation**: `VoiceLifecycleTracker` across all engines verifies `createdNodes === disconnectedNodes` (`0` leaks over 2-hour simulated run and Chrome `OfflineAudioContext` renders).
- **Cognitive & Reading Science**: Silence default in Reading Mode; `fail-closed` unrated tracks; measured ITU-R BS.1770 LUFS separation (`>= 15 LU` default, `>= 20 dB` Clear Voice); honest evidence labels without clinical claims.
