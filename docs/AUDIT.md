# Vrindopnishad Focus-Music & Audio Architecture Audit (Phase 0)

**Date:** 2026-12-09  
**Scope:** Full forensic audit of audio synthesis/playback, state management, UI/UX, main-thread performance, accessibility, and sound-design quality across the Vrindopnishad focus-music experience prior to Phases 1–6 overhaul.

---

## 1. Tech Stack & Current Audio Architecture

| Layer | Technology / Implementation |
| --- | --- |
| **Frontend** | React 19 + TypeScript + Vite 6.4.5 + Tailwind CSS (`src/index.css` custom dark-mode token overrides) |
| **Audio APIs** | Native Web Audio API (`AudioContext`, `GainNode`, `BiquadFilterNode`, `DynamicsCompressorNode`, `OscillatorNode`, `AudioBufferSourceNode`, `MediaElementAudioSourceNode`) + `HTMLAudioElement` fallback + SpeechSynthesis fallback (`sacredAudioEngine.ts`) |
| **Core Audio Graph** | Singleton `sharedAudioContext` (`src/audio/sharedAudioContext.ts`) routing `musicBus` (80 Hz HPF → `musicBusGain` → `masterLimiter`), `narrationBus` (`narrationBusGain` → `masterLimiter`), `effectsBus` (`effectsBusGain` → `masterLimiter`), plus direct connections to `masterLimiter` (`experimentalLab.ts`) |
| **Engines** | `musicEngine.ts` (1,896 lines — dual-deck A/B FSM, procedural beds, LUFS ducking, sleep timer), `adaptiveStemsEngine.ts` (5-stem synth mixer), `naadAcoustics.ts` (Tanpura/Venu/Shankh synth), `experimentalLab.ts` (opt-in binaural/biometrics), `sacredAudioEngine.ts` (narration + stanza sync), `DhyanaFocusModal.tsx` (uncoordinated standalone 108 Hz drone!) |
| **Backend / CDN** | Cloudflare Pages Functions (`functions/api/music/*`), Supabase PostgreSQL + RLS + Auth, R2 audio CDN + Cache Storage offline fallback (`offlineMusicCache.ts`) |
| **Bundle Guardrails** | Main entry chunk currently `213.47 kB` (hard ceiling `<= 220 kB`); initial preloaded gzip `145.55 KiB` (hard ceiling `<= 160 KB`). All new DSP/generative engines and focus UI components MUST remain lazy-loaded (`React.lazy` / dynamic `import()`). |

### Current Signal Flow (As Audited)
```
[HTMLAudio / AudioBuffer / Procedural Deck A or B]
   └─ deckGain (rAF setValueAtTime!) ─▶ lufsGain ─▶ channelGain ─▶ duckGain ─▶ speechCarveFilter (2.2 kHz dip)
      └─▶ warmFilter ─▶ sleepGain ─▶ musicHpf (80 Hz) ─▶ musicBusGain ─▶ masterLimiter (-1.5 dBFS) ─▶ destination

[Narration (sacredAudioEngine)] ──▶ narrationBusGain ──▶ masterLimiter (NO 20 Hz DC-offset HPF!)
[Effects / Naad / Dhyana Drone] ──▶ musicBus / effectsBus ──▶ masterLimiter (Dhyana drone overlaps musicEngine!)
[Binaural Lab]                  ──▶ direct to masterLimiter (NO 20 Hz DC-offset HPF!)
```

---

## 2. Severity-Ranked Findings

### P0 — Critical (Audio Jitter, Audible Clicks/Pops, Race Conditions & Memory Leaks)

#### P0-1. `requestAnimationFrame` Crossfade Zippering & Background-Tab Freeze
- **Location:** `src/audio/musicEngine.ts:1309–1362` (`runEqualPowerCrossfade`)
- **Root Cause:** Although `generateEqualPowerCurve()` is imported on line 24, `runEqualPowerCrossfade()` updates `inDeck.deckGain.gain.setValueAtTime(...)` and `outDeck.deckGain.gain.setValueAtTime(...)` inside a JS `requestAnimationFrame` loop!
- **Impact:**
  1. Main-thread frame jank (layout, React re-render, GC) creates 16–150 ms stair-step gain jumps ("zipper noise").
  2. In background tabs or locked mobile screens, `requestAnimationFrame` is paused by the browser—freezing the crossfade mid-way so **Deck A and Deck B play simultaneously indefinitely** and `teardownDeck(outDeck)` never executes.
- **Fix (Phase 1):** Schedule equal-power curves directly on the hardware audio clock via `AudioParam.setValueCurveAtTime(curve, startTime, durationSec)` after `cancelScheduledValues` + `setValueAtTime`, paired with an audio-clock/timeout cleanup supervisor so background tabs complete transitions deterministically.

#### P0-2. Audible Non-Zero-Crossing Hard Clicks on Rapid Switching, Stop & Mode Changes
- **Locations:**
  - `src/audio/musicEngine.ts:1128–1130` (`playTrack` calls `this.teardownDeck(nextDeck)` immediately)
  - `src/audio/musicEngine.ts:1547–1564` (`stop()` tears down Decks A & B with 0 ms fade)
  - `src/audio/musicEngine.ts:725–739` (`stopPinkNoiseLayer()` calls `.stop()` with 0 ms fade)
  - `src/audio/adaptiveStemsEngine.ts:218–232` (`stop()` calls `osc.stop()` with 0 ms fade)
  - `src/utils/naadAcoustics.ts:187` (`startTanpura()` calls `teardownImmediate()` with 0 ms fade)
- **Root Cause:** Only 2 fixed deck slots (`A` and `B`) exist. When clicking Track 1 → Track 2 → Track 3 rapidly during a 3s crossfade, `nextDeck` is STILL the audibly fading-out Deck A (at ~0.85–0.95 gain). `teardownDeck(nextDeck)` calls `osc.stop()` / `disconnect()` instantaneously, producing a sharp DC discontinuity pop.
- **Fix (Phase 1):** Introduce a click-free **`retiringDecks[]` pool** that applies a rapid equal-power/exponential micro-ramp (`45–120 ms`) to any interrupted outgoing bus before stopping & disconnecting its nodes; apply `40–80 ms` ramps to `stop()`, `stopPinkNoiseLayer()`, `adaptiveStemsEngine.stop()`, and `naadAcoustics.startTanpura()`.

#### P0-3. Continuous Web Audio Node Memory Leak & Jittery `setInterval` Note Scheduling
- **Location:** `src/audio/musicEngine.ts:852–913` (`startProceduralDeck`)
- **Root Cause:**
  1. `triggerPhrase` runs inside JS `setInterval` and schedules oscillators at `t = ctx.currentTime` (`0 ms` lookahead). Under CPU load or mobile tab throttling, phrasing stutters audibly.
  2. Every phrase creates 4 new Web Audio nodes (`flute`, `overtone`, `overGain`, `env`) connected directly into the long-lived `warmth` BiquadFilterNode, and **never disconnects them on `onended`**. Over 2 hours of playback (~1,200–1,900 phrases), ~5,000–7,600 orphaned nodes accumulate in the audio graph, driving GC pauses and CPU creep.
- **Fix (Phase 1):** Replace `setInterval` direct triggering with a **Two-Clock Lookahead Scheduler** (25 ms JS timer scheduling events `180 ms` ahead on `ctx.currentTime`) and attach deterministic `onended` teardown that disconnects every transient voice node immediately on completion.

#### P0-4. Async Race Conditions & Early-Return Node Leaks on Rapid Clicking
- **Locations:**
  - `src/audio/musicEngine.ts:1096–1134` (`playTrack` awaits `updateMusicPreferences()` on line 1111 and `sharedAudioContext.unlock()` on line 1125 **without** re-checking `token !== this.transitionToken` afterwards).
  - `src/audio/musicEngine.ts:1145–1236` (`nextDeckGain`, `nextLufsGain`, and `mediaSrc` are created and wired into `this.channelGain` BEFORE `await resolveCachedOfflineAudioUrl`, `await fetch/decodeAudioData`, and `await audioEl.play()`. On early abort `if (token !== this.transitionToken) return false`, those newly connected nodes are **never disconnected**!).
  - `src/audio/musicEngine.ts:1514–1534` (`resume()` awaits `unlock()` and `audioEl.play()` without a `transitionToken` guard).
- **Fix (Phase 1):** Enforce a strict transition state machine (`idle -> preparing -> fading -> playing`) that checks `token !== this.transitionToken` after EVERY `await`, defers graph wiring until after async decode/readiness, and guarantees node disposal in `finally` / abort paths.

#### P0-5. Critical-Path Audio Fetch & Decode Blocking Switches (No Decoded Buffer Cache)
- **Locations:** `src/audio/musicEngine.ts:1168–1188` and `1385–1401`
- **Root Cause:** `preloadNextTrack()` only hints `<audio preload="metadata">`. For gapless `AudioBuffer` loopable tracks (`<= 45 s`), `playTrack()` performs `fetch() → arrayBuffer() → ctx.decodeAudioData()` **synchronously on the track-switch critical path**, creating audible gaps/stutters.
- **Fix (Phase 1):** Add an in-memory bounded LRU **`AudioBuffer` pre-decode cache** (`max 6 buffers`) warmed in idle background via `preloadNextTrack()`, plus zero-crossing / overlap-crossfade loop conditioning.

#### P0-6. Missing Master `20 Hz` DC-Offset High-Pass Filter & Silent `seek()` Bug on Buffer Decks
- **Locations:**
  - `src/audio/sharedAudioContext.ts:79–103`: Only `musicBus` has an 80 Hz HPF; `narrationBus`, `effectsBus`, and direct-to-limiter binaural/drone paths enter `masterLimiter` with no subsonic/DC protection.
  - `src/audio/musicEngine.ts:1566–1580`: `seek()` updates `this.currentTime` and `active.startEpochMs`, but never restarts `AudioBufferSourceNode` at the seeked offset—causing UI playhead vs audio desync on gapless buffer tracks.
- **Fix (Phase 1):** Insert a master `20 Hz` DC-blocking HPF right before `masterLimiter` in `sharedAudioContext.ts`; implement click-free buffer offset restart on `seek()`.

---

### P1 — High (Main-Thread Blocking, Competing Audio, Evidence Violations & Critical A11y)

#### P1-1. Severe React Re-Render Storms During Playback (60 Hz / 10 Hz / 4 Hz)
- **Locations:**
  - `src/components/reader/BreathPacerOverlay.tsx:49–58`: Calls `setElapsedSec(...)` inside `requestAnimationFrame` (**60 React re-renders/sec**!).
  - `src/components/focus/DhyanaFocusModal.tsx:100–123`: Calls `setBreathPhase` + `setBreathProgress` every `100 ms` (**10 React re-renders/sec** on a 966-line modal!).
  - `src/audio/musicEngine.ts:930–974`: `clockTimer` fires `this.emit()` every `250 ms` (**4 full-snapshot React re-renders/sec**) across `FloatingAudioPlayer.tsx` (947 lines) and `MusicStudioPanel.tsx` (1,000+ lines), even when the player sheet is collapsed!
  - `src/audio/musicEngine.ts:1132–1133`: Emits `LOADING` synchronously even for instant 0 KB procedural decks, forcing double React reconciliation on the exact frame Web Audio nodes are instantiated.
- **Fix (Phases 1–2):**
  - Drive breathing visuals in `BreathPacerOverlay` and `DhyanaFocusModal` via direct DOM `ref` `transform`/`opacity` updates (0 React re-renders during smooth motion; React state updates only on phase boundary transitions ~every 4s).
  - Decouple `musicEngine` high-frequency playhead ticks from full state snapshots (or throttle non-expanded ticks to 1 Hz / ref-driven scrubber) and skip `LOADING` emit for instant procedural/cached decks.

#### P1-2. Uncoordinated Competing Audio Drone in `DhyanaFocusModal.tsx`
- **Location:** `src/components/focus/DhyanaFocusModal.tsx:160–211`
- **Root Cause:** `DhyanaFocusModal` spawns its own independent 108 Hz + 162 Hz `OscillatorNode` graph directly onto `sharedAudioContext.getMusicBus()`, completely bypassing `musicEngine`! If ambient music is already playing, both drones clash harmonically and double-layer; stopping `musicEngine` does not stop `DhyanaFocusModal`'s drone.
- **Fix (Phase 1–2):** Route `DhyanaFocusModal` audio strictly through the unified `musicEngine` / generative focus audio engine so only ONE coordinated audio manager ever emits sound.

#### P1-3. Pseudoscientific & Fabricated Metrics in `DhyanaFocusModal.tsx`
- **Locations:**
  - `src/components/focus/DhyanaFocusModal.tsx:283, 684–704`: Computes and displays fabricated **`-{betaWaveNoiseReduction}% Noise`** ("Beta Wave to Alpha-Theta Shift") and **`Neural Coherence`** badge (line 651).
  - `src/components/focus/DhyanaFocusModal.tsx:706–723`: Displays fake hardcoded **`Devotional Heart Coherence: उत्कृष्ट (85%)`** ("हृदय गति व श्वास में पूर्ण संतुलन") with no heart-rate sensor!
  - `src/components/focus/DhyanaFocusModal.tsx:725–742`: Displays fake hardcoded **`१४ दिवस (90%)`** streak regardless of actual user practice history!
- **Impact:** Directly violates the platform's mandatory evidence integrity policy (zero unverified brainwave/biometric/medical claims).
- **Fix (Phase 2):** Replace fabricated impact cards with real, truthful local session metrics (session duration, actual persisted daily streak, actual chant/focus blocks completed, and honest evidence tags) and add `DhyanaFocusModal.tsx` to our automated zero-claims linter.

#### P1-4. Global Removal of Keyboard Focus Outlines (`WCAG 2.4.7` Failure)
- **Location:** `src/index.css:129–133`
  ```css
  input:focus,
  input:focus-visible,
  button:focus-visible {
    outline: none;
  }
  ```
- **Also:** `src/components/focus/DhyanaFocusModal.tsx:916` and `src/components/player/FloatingAudioPlayer.tsx:627` apply `focus:outline-none`.
- **Impact:** Keyboard-only and screen-reader users have **zero visual focus indication** across every button and input in the entire platform.
- **Fix (Phase 2):** Restore high-contrast, calm warm-amber `:focus-visible` outlines (`2px solid #D97706`, `outline-offset: 2px`; `#FDE047` in `html.dark`) while keeping mouse click `:focus:not(:focus-visible)` clean.

---

### P2 — Medium (UI/UX Polish, Cognitive Load, Dark Mode & Accessibility)

#### P2-1. High Cognitive Load & Missing Core Focus Sanctuary Screen (`MusicStudioPanel.tsx`)
- **Location:** `src/components/player/MusicStudioPanel.tsx` (1,000+ lines)
- **Issues:**
  - Cramps 5 tabs, 4 header badges, inline breath pacer, 12 Sa buttons, 4 profile cards, 3 sliders, sleep buttons, LUFS pills, Bluetooth calibrator, and 4 checkboxes inside `max-h-[260px]` scroll containers.
  - Missing a serene, focus-first default view with: **one prominent Play/Pause button**, **5 Focus Modes** (`Deep Work`, `Creative`, `Reading/Study`, `Calm/Break`, `Wind Down`), **Pomodoro/custom session timer with auto-stop fade-out**, **4-layer smooth mixer (`Bed / Texture / Melody / Noise`)**, **explicit `Loading / Transitioning / Playing / Error` state badge**, and an **optional low-motion toggleable visualizer**.
- **Fix (Phase 2):** Redesign the default view around a calm, low-cognitive-load Focus Sanctuary layout adhering strictly to `.agents/rules/ui-design-standards.md` (zero `backdrop-blur`, concentric radii, matte sliding capsules, zero hover `translateY`). Keep advanced acoustic controls cleanly tucked in secondary tabs.

#### P2-2. Undersized Mobile Touch Targets (`< 44×44 px`)
- **Locations:**
  - `src/components/player/MusicStudioPanel.tsx`: `w-6 h-6` (24px), `h-7` (28px), `w-7 h-7` (28px) buttons.
  - `src/components/player/FloatingAudioPlayer.tsx:446,463,871,886,914,925,938`: `w-7 h-7` (28px) and `w-8 h-8` (32px) transport controls.
- **Fix (Phase 2):** Upgrade primary focus & transport controls to `>= 44×44 px` touch hit areas (or visually compact icons with generous padding/hit targets) to meet WCAG 2.5.8 / Apple HIG touch ergonomics.

#### P2-3. Missing Keyboard Handlers, Motion Safety & Dark-Mode Polish in `DhyanaFocusModal.tsx`
- **Locations:**
  - `src/components/focus/DhyanaFocusModal.tsx:545–550`: `<div onClick={incrementChant} role="button" tabIndex={0}>` lacks `onKeyDown` (`Enter`/`Space`) — inoperable via keyboard!
  - `src/components/focus/DhyanaFocusModal.tsx:528–529, 950`: Uses `blur-md` GPU filter + `transition-all duration-700` + `animate-pulse` with zero `prefers-reduced-motion` guard.
  - `src/components/focus/DhyanaFocusModal.tsx:423,429,478,550,614,747,840,948`: Relies entirely on light-mode utility tokens + global CSS `!important` overrides (`bg-[#F4F4F5]`, `bg-[#FAFAFA]`, `bg-[#FFFBF0]`, `border-[#E9D8B4]`) rather than clean, verified dual-theme surface contrast.
- **Fix (Phase 2):** Convert interactive `div` to semantic `<button>`, remove `blur-md` & `transition-all` (use composited `transform` & `opacity` only), guard all motion with `prefers-reduced-motion`, and verify light + dark contrast in Chromium and WebKit.

---

### P3 — Sound Design & Generative Composition Quality Gaps

#### P3-1. Thin Synthesis & Deterministic Repetitive Loops (`src/audio/musicEngine.ts:818–889`)
- **Current state:** Procedural tracks consist of 5 raw oscillators (`sine`/`triangle`) + a single `lowpass` filter + a deterministic modulo loop (`preset.semitones[phraseIdx % len]`).
- **Missing psychoacoustic depth:**
  - No stereo convolver reverb (synthetic room/sanctuary depth).
  - No slow stereo width or filter movement (`0.02–0.1 Hz`) to prevent auditory habituation without drawing attention.
  - No real instrument timbres (soft felt piano / Rhodes, 2–6s warm evolving pads, tonic+fifth evolving drone, Karplus-Strong soft harp/kalimba/handpan/marimba, sparse inharmonic Tibetan singing bowls, airy cello/legato strings & flute/ney, fingerpicked nylon guitar, modulated pink/brown noise, rain, wind, room tone).
  - No harmonic progression or smooth voice leading (8–32s chord rhythm in consonant modes: major/minor pentatonic, Lydian, Dorian, Mixolydian — zero tritones/clusters).
  - No Markov/weighted motif selection, Brian Eno incommensurable loop lengths (`17 s / 23 s / 31 s`), micro-humanization (`±10–30 ms`, velocity & slight detune), seeded PRNG reproducibility, or gradual "evolve over time" density thinning after 25 minutes.
  - No 4-layer live stem mixer (`Bed / Texture / Melody / Noise`) exposed cleanly to the user.

---

## 3. Prioritized Execution Plan (Phases 1 → 6)

Priority strictly follows: **(1) Jitter-free switching → (2) UI polish → (3) Sound quality → (4) New generative features**, keeping main bundle `<= 220 kB` and preserving all existing Vrindopnishad Padavali reading, Hit Chaurasi narration sync (`<= 100 ms`), LUFS ducking (`>= 15 LU` / Clear Voice `>= 20 dB`), Search, Bookmarks, and CMS features.

1. **Phase 1 — Zero-Jitter Audio Engine Overhaul (`sharedAudioContext.ts`, `musicEngine.ts`, `adaptiveStemsEngine.ts`, `naadAcoustics.ts`)**
   - Add master `20 Hz` DC-offset HPF before `masterLimiter`, shared synthetic stereo convolver reverb bus, and bounded LRU `AudioBuffer` pre-decode cache.
   - Replace `rAF` crossfades with audio-clock `setValueCurveAtTime` equal-power curves (`2–6s` configurable), add `retiringDecks[]` zero-click rapid-switch pool, smooth ramp-outs on every `stop()`/`pause()`/pink-noise/tanpura teardown, token-guarded transition FSM across every `await`, buffer-deck `seek()`, and a Two-Clock Lookahead Scheduler (`25 ms` / `180 ms` lookahead) with strict `onended` node disconnection.
   - Eliminate 60 Hz / 10 Hz / 4 Hz React re-render storms and unify `DhyanaFocusModal` onto `musicEngine`.
2. **Phase 2 — Focus-First UI/UX & Accessibility Overhaul (`index.css`, `FocusSanctuaryView.tsx` [lazy], `MusicStudioPanel.tsx`, `DhyanaFocusModal.tsx`, `FloatingAudioPlayer.tsx`, `BreathPacerOverlay.tsx`)**
   - Restore accessible `:focus-visible` rings globally; upgrade primary touch targets to `>= 44 px`; remove `blur-md`, `transition-all`, and all fabricated pseudoscientific metrics in `DhyanaFocusModal.tsx`.
   - Build a serene, low-cognitive-load **Focus Sanctuary** view (big Play/Pause, clear `Loading / Transitioning / Playing / Error` status pill, 5 Focus Modes, Pomodoro/custom timer with auto-stop fade-out, smooth 4-layer `Bed / Texture / Melody / Noise` mixer + master volume, toggleable low-motion `transform`/`opacity`-only visualizer respecting `prefers-reduced-motion`, keyboard shortcuts, persisted settings).
   - Profile main-thread render/frame counts before vs. after.
3. **Phase 3 — Evidence-Graded Music Research (`docs/MUSIC_RESEARCH.md` & `docs/evidence.md` alignment)**
   - Write comprehensive, citation-backed, evidence-graded (`strong / moderate / weak / unproven`) report covering irrelevant-speech effect, optimal predictability, Yerkes-Dodson task-arousal fit, preference/mood effects, steady pink/brown/white noise (including ADHD findings), optional contested binaural (`200–400 Hz` carrier, `10 Hz` alpha / `14–20 Hz` low beta) & isochronic tones (off by default), and explicit rejection of pseudoscience.
4. **Phase 4 — Psychoacoustic Instrument & Texture Synthesis (`src/audio/focusInstruments.ts`, `src/audio/focusTextures.ts`, lazy-loaded)**
   - Implement low-CPU, warm-filtered (`6–8 kHz` LPF, low spectral centroid, soft attacks, `~6 dB` dynamic range, `-20..-16 LUFS`, slow `0.02–0.1 Hz` LFO/stereo drift, shared convolver reverb) models for felt piano/Rhodes, slow-attack pads, tonic+fifth evolving drones, Karplus-Strong soft plucks (harp/kalimba/handpan/marimba), sparse inharmonic singing bowls, airy cello/strings/flute/ney, fingerpicked nylon guitar, and modulated pink/brown noise, rain, wind, and warm room tone.
5. **Phase 5 — Layered Generative Composition Engine (`src/audio/generativeFocusEngine.ts`, lazy-loaded)**
   - Implement seeded PRNG (`mulberry32`), 4-layer live mix (`Bed / Texture / Melody / Noise` + optional soft `50–80 BPM` pulse), consonant mode harmony (`major/minor pentatonic, Lydian, Dorian, Mixolydian`, `8–32 s` smooth voice-led chord changes), Markov-weighted motif melody + Brian Eno incommensurable periods (`17 s / 23 s / 31 s`), micro-humanization (`±10–30 ms`, velocity & slight detune), `"evolve over time"` density curve (25 min thinning), and 5 research-grounded presets (`Deep Work`, `Creative`, `Reading/Study`, `Calm/Break`, `Wind Down`) switching seamlessly via Phase 1 crossfade.
6. **Phase 6 — QA, Endurance & Cross-Browser Verification**
   - Add automated tests for 10x rapid switching, 2-hour simulated endurance (zero node leaks), background-tab crossfade completion, seeded generative determinism, expanded zero-claims linter, `npm run build` + `npm run test` (`13/13` bundle/quality gates), Chromium & WebKit E2E + before/after profiling, `graphify update .`, and Obsidian Second Brain sync.
