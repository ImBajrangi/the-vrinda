# Acoustic Wavelength, Frequency & Numerical Synthesis Research Report

**Analyzed Sources (Lossless 48 kHz PCM extraction via `yt-dlp` + `ffmpeg` + `scipy` DSP):**
1. **Reference A — Real Acoustic Handpan (`2S6QsXbQ1b0`)**: *"Jacket On or Jacket Off?? #handpan"* by Ethereal in E (`17.659 s`, `48,000 Hz`, `-12.7 LUFS`, `LRA 3.2 LU`, `Crest 15.45 dB`).
2. **Reference B — Pure Mathematical Function Synthesis (`VELXvefFvug`)**: *"Math Functions You Can Hear (Wait for 6/6)"* by Sound Factory (`44.791 s`, `48,000 Hz`, `-8.4 LUFS`, `LRA 0.8 LU`, `Crest 6.91 dB`).

Speed of sound used for acoustic wavelength conversions: $c = 343.0\text{ m/s}$ ($\lambda = c / f$ at $20^\circ\text{C}$).

---

## 1. Deep Frequency, Wavelength & Spectral Measurements

### Reference A: Acoustic Handpan (`2S6QsXbQ1b0`)
- **Spectral Centroid:** `445.9 Hz` | **85% Energy Rolloff:** `532.5 Hz` | **Spectral Flatness:** `0.00835`
- **Energy by Frequency Band:**
  - `20–60 Hz` Sub-bass: `0.04%`
  - `60–150 Hz` Bass (Helmholtz cavity): `1.32%`
  - `150–400 Hz` Low-mid (Core tonefields): `69.68%`
  - `400–1000 Hz` Warm-mid (Octaves): `21.27%`
  - `1–4 kHz` Presence (1:3 compound fifths): `7.59%`
  - `4–8 kHz` Brilliance: `0.11%` | `8–20 kHz` Air: `0.00%`

| Measured Frequency ($f$) | Air Wavelength ($\lambda = c/f$) | Rel. Level | Musical Note ($A_4=440\text{ Hz}$) | Acoustic Role in Handpan Shell |
|---|---|---|---|---|
| `174.92 Hz` | `1.9609 m` (`196.1 cm`) | `-4.7 dB` | `F3 (+3.0c)` | Central Ding / Root Fundamental ($f_0$) |
| `263.43 Hz` | `1.3020 m` (`130.2 cm`) | `-5.1 dB` | `C4 (+11.9c)` | Fifth Tonefield Fundamental |
| `311.48 Hz` | `1.1012 m` (`110.1 cm`) | `-8.8 dB` | `D#4 (+2.0c)` | Minor 7th Tonefield Fundamental |
| `351.50 Hz` | `0.9758 m` (`97.6 cm`) | `-5.1 dB` | `F4 (+11.2c)` | Ding **1:2 Octave Mode** (`2 × 174.92 ≈ 349.8 Hz`) + F4 tonefield |
| `393.15 Hz` | `0.8724 m` (`87.2 cm`) | `0.0 dB` | `G4 (+5.1c)` | Dominant Ninth/Second Melody Tonefield |
| `416.89 Hz` | `0.8228 m` (`82.3 cm`) | `-5.7 dB` | `G#4 (+6.6c)` | Minor 3rd Tonefield (`F Dorian / Kurd` scale color) |
| `524.33 Hz` | `0.6542 m` (`65.4 cm`) | `-14.2 dB` | `C5 (+3.6c)` | C4 **1:2 Octave Mode** (`1.990 × C4`) |
| `700.17 Hz` | `0.4899 m` (`49.0 cm`) | `-14.2 dB` | `F5 (+4.2c)` | F3 **1:4 Mode** / F4 **1:2 Octave Mode** |
| `1174.79 Hz` | `0.2920 m` (`29.2 cm`) | `-6.3 dB` | `D6 (+0.2c)` | G4 **1:3 Compound Fifth Mode** (`1174.79 / 393.15 = 2.988`) |

#### Why Real Handpan Music Sounds Rich & Alive (Time-Domain Strike Physics)
Measuring the isolated `G4 (392.6 Hz)` strike at `t = 13.92 s` over `720 ms` revealed two non-obvious physical behaviors currently missing from Vrindopnishad's 1D Karplus-Strong `handpan` model (`src/audio/focusInstruments.ts:180-306`):
1. **Staged Mode Bloom vs Instant Transient:** At `+20 ms` after impact, Mode 3 (`1175 Hz`, `30.26 dB`) already peaks higher than Mode 1 (`393 Hz`, `28.97 dB`), whereas Mode 1 swells to `49.75 dB` at `+120 ms` and sustains longest (`-12 dB` around `117–128 ms` then long exponential tail).
2. **Double-Mode Velocity Coupling & Cavity Resonance:** Harder strikes selectively excite Mode 3 (`~2.993 × f0`) relative to Mode 1 (`1.0 × f0`), while soft palm strokes excite the damped Helmholtz **"Gu" cavity thump (`87–175 Hz`, $\tau \approx 85\text{ ms}$)**.

---

### Reference B: Mathematical Function Music (`VELXvefFvug`)
- **Spectral Centroid:** `504.3 Hz` | **85% Energy Rolloff:** `758.1 Hz` | **Spectral Flatness:** `0.02547` (pure steady frames reach `0.0000` — zero analog noise floor)
- **Systematic Pitch Offset (`+41 cents` / `×1.024`):** Measured dominant peaks (`378.92 Hz`, `451.34 Hz`, `505.72 Hz`, `601.50 Hz`, `675.26 Hz`, `757.60 Hz`, `1011.26 Hz`) preserve pure integer interval ratios (`1011.26 / 505.72 = 1.9996`, `757.60 / 505.72 = 1.498`, `505.72 / 378.92 = 1.335`) uniformly shifted by `~1.024x`.
- **Harmonic Roll-Off Law (`t = 12.2 s`, $f_0 = 505.5\text{ Hz}$):**
  Measured harmonic ratios `1..8`: `1.000, 0.465, 0.248, 0.151, 0.109, 0.066, 0.058, 0.041` — closely matching a smooth power law $A_n \propto n^{-1.35}$ (band-limited warm timbre, zero harsh Nyquist aliasing).

#### Measured Micro-Behaviors Across All 6 Equation Segments (`1/6 .. 6/6`)
1. **`1/6` Nonlinear Equation Waveshaping (`0.00–7.50 s`):** Waveshaping/warped sine phase modulated across pitches (`142–298 Hz`) with sub-bass kicks (`85–111 Hz`, `crest = 1.94..2.00`).
2. **`2/6` Melodic Riff from Sequence (`7.50–15.00 s`):** Clean stepped contour (`755.9 -> 679.7 -> 503.9 -> 451.2 -> 503.9 Hz`) with pure harmonic decay $A_n \approx n^{-1.35}$.
3. **`3/6` Octave-Drop Music Box + Pitch-Swept Percussion (`15.00–22.50 s`):**
   - **Octave Drop Envelope:** Every plucked tone starts ~1 octave higher (`1254 Hz -> 756.4 Hz` at `t=15.13s`, `1032 Hz -> 676.0 Hz` at `t=15.37s`) and relaxes exponentially with time constant $\tau \approx 22\text{ ms}$, giving mechanical strike character with pure sine harmonics.
   - **Pure Math Kick:** Sweeps downward `118.4 -> 85.5 Hz` ($\lambda: 2.90\text{ m} \to 4.01\text{ m}$) over `~150 ms`.
   - **Zigzag Snare:** Triangle/FM downward sweep `351.6 -> 271.4 Hz` over `~180 ms` (`t=15.835..16.015s`) without noisy white hiss.
4. **`4/6` Fast Single-Line Chord Multiplexing (`22.50–30.00 s`):** Rapidly cycles `root -> 3rd -> 5th` (`24×` per beat; FFT at `t=27.0s` reveals symmetric sidebands at `306.2, 375.0, 443.8 Hz` spaced by `Δf = 68.8 Hz`). **Devotional adaptation note:** at `2–4 Hz` or `8–16 Hz` soft crossfaded arpeggios, this produces lush chordal motion suitable for *Raga* backing without harsh ring-modulation buzz.
5. **`5/6` Expressive Glide-Up (*Meend*) + Wobble (*Andolan*) (`30.00–37.25 s`):**
   - **Glide-Up (*Meend*):** Note onsets slide smoothly up from ~2 semitones below (`498.2 -> 566 Hz` in `~75 ms`, `τ ≈ 55 ms`).
   - **FM Vibrato (*Andolan*):** Held sustains oscillate sinusoidally (`559.7 <-> 576.9 Hz`, `±8.5 Hz` / `±26 cents`, visible as `1337.4 / 1362.3 Hz` Bessel sidebands around `2f0`); in Vrindopnishad's serene vocal/bansuri voices, scaling the wobble rate down to `4.5–5.5 Hz` creates warm, soothing breathing expression.
6. **`6/6` Chiptune Drop Bass (`37.25–44.79 s`):** `50–65%` spectral energy below `150 Hz` (`86.4 Hz` F2, `98.1 Hz` G2, `129.0 Hz` C3).

---

## 2. Verification: Offline Numerical Handpan Recreation
Synthesizing a 3-mode handpan model ($1.000 f_0$, $2.000 f_0$, $2.993 f_0$ with velocity-coupled Mode-3 bloom + $87.5\text{ Hz}$ Helmholtz cavity impulse + $0.8\%$ initial strike pitch sag) vs `short1_2S6QsXbQ1b0.wav` (`20 Hz – 4 kHz` Welch PSD):
- **Original Centroid:** `447.1 Hz` | **Numerical Model Centroid:** `385.5 Hz` (`Δ = 61.6 Hz`)
- **Spectral Envelope Cosine Similarity:** `0.7941` on first pass with **zero audio samples**.

---

## 3. Architecture Blueprint: From Ambient Textures to Real Expressive Music Across All Devices

How to deploy this dynamically inside Vrindopnishad (`src/audio/`) while honoring every standing rule (`sharedAudioContext` `{ latencyHint: 'playback' }`, `lookaheadScheduler`, `reverbBus` post-fader `sleepGain`, zero `rAF` `AudioParam` automation, and zero node leaks):

1. **Upgrade `handpan` in `focusInstruments.ts` from 1D Karplus-Strong to 3-Mode Steel Resonator + Cavity Model:**
   - Replace string feedback loop for `'handpan'` with 3 tuned `OscillatorNode` modes (`1.0`, `2.0`, `2.993`) + delayed low-mode attack (`18 ms` Mode-1 rise vs `4 ms` Mode-3 transient) + optional `87–115 Hz` Helmholtz cavity thump (`4` nodes total, `onended` cleanup via `VoiceLifecycleTracker`).
   - Optionally tune the handpan dimples dynamically to the active **Raga / Consonant Scale** (`CONSONANT_SCALES`, `SA_MIDI_TABLE`).
2. **Add `MathExpressiveVoice` Synthesis Primitives (`WaveShaper` + Pitch-Envelope Expressions):**
   - **Meend (Glide) & Delayed Andolan (Vibrato):** Drive `osc.frequency` via `(1 - Δ * e^{-t/τ})` exponential ramp + fade-in `LFO -> GainNode -> osc.detune` (`4.8–5.4 Hz`, delayed `180 ms` after onset) for expressive **Bansuri / Sitar / Sarangi** phrasing without heavy samples.
   - **Clean Celesta / Santoor Strike ("Music-Box Octave Drop"):** Pre-attack `osc.frequency` at `1.8×–2.0×` dropping cleanly to `f0` via `exponentialRampToValueAtTime(f0, t + 0.024)` + harmonic partial pair ($1, 1/2.5, 1/5$) for shimmering acoustic attacks.
   - **Gentle Frame/Mridanga Pulse:** Pure math pitch-swept sine (`135 Hz -> f_root` over `95 ms`) replacing noisy white-noise transients cleanly on phone speakers.
3. **Structured Musical Phrase Engine (Beat & Call-and-Response Grammar in `generativeFocusEngine.ts`):**
   - Instead of purely independent Markov notes, compose **4-bar / 8-bar Question–Answer (`A–A'–B–A`) phrases**:
     - *Antecedent (`A`)* ends on sustained tension tones (5th *Pa* / 3rd *Ga*) with soft *meend* glide;
     - *Consequent (`B`)* resolves down step-wise onto Tonic *Sa* over slow handpan arpeggios;
     - Keep `Reading / Study` strictly sparse & beatless (A1 rule), while unlocking rhythmic *Handpan + Santoor + Bansuri* compositions for `Creative`, `Calm / Break`, and Listening playlists.
4. **Universal Cross-Device CPU Safety:**
   - Every voice above runs on native browser C++ `OscillatorNode` + `BiquadFilterNode` + `WaveShaperNode` (zero WASM/AudioWorklet blockers on older iOS Safari or low-end Android).
   - Band-limit partials strictly (`<= 6.0 kHz`) and enforce `n <= 6` harmonics on low-memory / mobile devices (`navigator.deviceMemory <= 2`).
