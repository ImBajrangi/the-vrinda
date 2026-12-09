# Evidence-Graded Focus Music & Psychoacoustics Research Report

**Document:** `docs/MUSIC_RESEARCH.md`  
**Last Reviewed:** 2026-12-09  
**Purpose:** Ground Vrindopnishad's focus-music synthesis, generative composition engine, and UX copy in peer-reviewed cognitive neuroscience and psychoacoustics—clearly separating well-supported findings from mixed/early hypotheses and rejecting pseudoscience.

---

## Evidence Grading Key

| Grade | Meaning | Product Policy |
| --- | --- | --- |
| **STRONG** | Supported by multiple peer-reviewed meta-analyses and replicated lab experiments with consistent direction of effect. | Baked into default architecture and sound-design constraints. |
| **MODERATE** | Supported by controlled peer-reviewed studies, with meaningful individual differences or task-dependent moderation. | Offered as default-safe presets and user-adjustable controls (never forced). |
| **WEAK / MIXED** | Conflicting EEG/behavioral reviews, small sample sizes, or vendor-linked trials needing independent replication. | Strictly **opt-in**, **off by default**, tagged `Experimental` with honest wording. |
| **UNPROVEN / PSEUDOSCIENCE** | Failed replication or zero peer-reviewed basis. | **Banned** from UI copy, claims, and marketing. |

---

## Part A — What the Evidence Supports for Focus

### 1. Lyrics and Speech Impair Language-Heavy Cognition — **STRONG**
- **Mechanism:** The *irrelevant-speech effect* (changing-state interference in Baddeley's phonological loop). Processing intelligible words competes directly with the same verbal working-memory circuits required for reading, writing, coding, and comprehension.
- **Key Literature:**
  - Vasilev, Kirkby & Angele (2018), *PLOS ONE* — Bayesian meta-analysis of 65 studies (`N > 2,000`): background speech, noise, and lyrical music all reliably impair reading performance; intelligible speech causes the largest cost.
  - Souza & Barbosa (2023), *Journal of Cognition* — Music with lyrics impaired verbal memory, visual memory, and reading comprehension, whereas instrumental low-arousal lo-fi showed no credible negative effect compared to silence. Native-language lyrics were significantly more disruptive than unfamiliar-language lyrics.
  - Kämpfe, Sedlmeier & Renkewitz (2011), *Psychology of Music* — Meta-analysis showing background music has a small negative effect on reading comprehension (`r ≈ -0.11`) and memory, driven predominantly by lyrical/high-arousal tracks.
  - **Metacognitive trap:** Listeners consistently rate energetic or lyrical tracks as more *enjoyable* and mistakenly believe they helped productivity even when objective comprehension dropped.
- **Architectural Implication:**
  - Reading/Study mode defaults to **silence**; when enabled, **strictly instrumental only** (zero lyrics, zero vocals, zero speech).

### 2. Optimal Predictability, Low Arousal & Narrow Dynamic Range — **STRONG to MODERATE**
- **Mechanism:** Sudden acoustic transients, sharp note attacks, abrupt harmonic surprises, or wide loudness swings trigger involuntary *deviance distraction* (orienting reflex / auditory P3a event-related potential), pulling executive attention away from the task. Meanwhile, music reward follows an *inverted-U* predictability curve (Berlyne's Wundt curve): completely static tones cause sensory habituation/fatigue, while high surprise steals working memory.
- **Key Literature:**
  - Parmentier (2014), *Quarterly Journal of Experimental Psychology* — Unexpected acoustic deviants reliably slow primary-task processing via involuntary attention capture.
  - Cheung et al. (2019), *Current Biology* & Gold et al. (2019), *Journal of Neuroscience* — Musical pleasure depends on the interaction of uncertainty and surprise; low-to-moderate surprise maintains pleasant engagement without attentional disruption.
  - Salimpoor et al. (2011), *Nature Neuroscience* — Striatal dopamine responds to anticipation and structural resolution; steady, predictable progressions sustain calm immersion.
  - Pelletier (2004) & de Witte et al. (2020), *Health Psychology Review* — Meta-analyses of calm, slow-tempo music (`~60–80 BPM` or beatless) show modest physiological stress reduction (heart rate `d ≈ 0.456`), though healthy resting listeners sometimes show no difference vs. silence.
- **Architectural Implication:**
  - Enforce a **low surprise budget**: soft attack envelopes, narrow dynamic range (`~6 dB` variation), consistent integrated loudness (`-20` to `-16 LUFS`), gentle low-pass ceiling (`6–8 kHz`), consonant modes with slow harmonic rhythm (`8–32 s` chord shifts), and Brian Eno–style **incommensurable loop periods** (`17 s / 23 s / 31 s`) + slow `0.02–0.1 Hz` filter/stereo drift so the music stays subtly alive for hours without startling spikes or obvious repetition.

### 3. Task Complexity × Arousal Fit (Yerkes-Dodson & Arousal-Mood) — **MODERATE**
- **Mechanism:** Optimal arousal depends on cognitive load. High-complexity verbal/analytical tasks (reading scripture, dense study, deep debugging) have tight working-memory margins and degrade under rhythmic or spectral complexity. Low-complexity, repetitive, or divergent creative tasks tolerate—and sometimes benefit from—mild rhythmic pulse and richer harmonic warmth via improved mood/vigilance.
- **Key Literature:**
  - Thompson, Schellenberg & Husain (2001), *Psychological Science* — Arousal-mood hypothesis: cognitive gains previously misattributed to specific compositions arise from mild positive affect and optimal arousal.
  - Gonzalez & Aiello (2019), *Journal of Applied Research in Memory and Cognition* — Complex tasks suffered with complex/loud music, whereas simple tasks improved when participants listened to mildly stimulating music.
  - Kiss & Linnell (2021), *Psychological Research* — Background music can reduce mind-wandering on monotonous vigilance tasks by sustaining task-focused state, especially when matched to user preference.
- **Architectural Implication:**
  - Provide 5 task-calibrated Focus Modes rather than one generic loop:
    1. **Reading / Study** — Sparsest texture, beatless, lowest spectral centroid (`~2.4 kHz` LPF), zero pulse.
    2. **Deep Work** — Steady warm bed + minimal Markov motifs, zero harsh percussion, ultra-low surprise.
    3. **Creative** — Warmer Lydian/Mixolydian harmony, gentle soft pulse (`64 BPM`), felt piano + nylon plucks.
    4. **Calm / Break** — Airy flute/ney + sparse Tibetan singing bowls + gentle rain/wind texture.
    5. **Wind Down** — Darkening filter, gradually thinning density, slowest harmonic rhythm (`24–32 s`), optional timed fade-out.

### 4. Personal Preference, Familiarity & Listener Autonomy — **MODERATE to STRONG**
- **Mechanism:** Unwanted or unfamiliar sound acts as an affective stressor and increases cognitive load; self-selected or user-tunable soundscapes produce higher comfort and lower annoyance.
- **Key Literature:**
  - Johansson et al. (2012), *Applied Cognitive Psychology* & Kiss & Linnell (2021) — Subjective preference strongly moderates whether background audio helps or hinders sustained work.
  - Torcoli et al. (2021), *Audio Engineering Society* — Listening preferences for background music under speech vary substantially across listeners (recommending `>= 10 LU` below speech for music and `>= 15 LU` for ambience as defaults, with user tuning allowed and `>= 20 dB` for accessibility / WCAG 1.4.7).
- **Architectural Implication:**
  - Give listeners immediate, calm control: 4 independent layer sliders (**Bed / Texture / Melody / Noise**), master volume, preset choice, optional **"Evolve Over Time"** density tapering, and instant 1-tap silence/mute.

### 5. Steady Broadband Noise (Pink / Brown / White) & Masking — **MODERATE (Masking / ADHD); MIXED (General); SLEEP CAVEAT**
- **Mechanism:** Smooth broadband noise raises the acoustic floor gently, masking intermittent environmental spikes (chatter, traffic, door slams) that would otherwise trigger orienting reflexes. In individuals with ADHD/inattention, moderate broadband noise is hypothesized to provide beneficial *stochastic resonance*.
- **Key Literature:**
  - Nigg et al. (2024), *Journal of the American Academy of Child & Adolescent Psychiatry* — Systematic review & meta-analysis of 13 studies (`N = 335`): white/pink noise yielded a small-to-moderate statistically significant benefit (`g ≈ 0.25`) on cognitive tasks for individuals with ADHD or elevated ADHD symptoms, while showing a slight negative or null effect in neurotypical controls.
  - Söderlund et al. (2007, 2010), *Behavioral and Brain Functions* — Individual baseline attention moderates noise benefit; noise is NOT universally helpful.
  - **Sleep Safety Caveat:** Basner et al. (2026), *Sleep* (University of Pennsylvania lab study, `n = 25`, 7 nights) reported that continuous 50 dB pink noise throughout the night was associated with an ~19-minute reduction in REM sleep (single small lab study; long-term home effects require further study).
- **Architectural Implication:**
  - Offer smoothly modulated **Pink Noise, Brown Noise, Soft Rain, Wind, and Room Tone** as an independent **Noise/Texture** layer (quiet by default, easily dialed to 0%).
  - In Sleep / Wind Down mode, **refuse continuous pink noise without a timed fade-out** (`20–40 min`) and cap maximum linear gain (`<= 0.08`).

---

## Part B — Experimental or Contested (Opt-In Only, Off by Default)

### 1. Binaural Beats — **WEAK / MIXED**
- **Evidence:** Garcia-Argibay, Santed & Reales (2019), *Psychological Research* meta-analysis reported a medium overall behavioral effect (`g = 0.45`), whereas Ingendoh, Posny & Heine (2023), *PLOS ONE* systematic review of 14 EEG studies found **5 supporting brainwave entrainment, 8 contradicting, and 1 mixed**—concluding that neural entrainment is not reliably demonstrated.
- **Product Policy:** Strictly opt-in inside **Experimental Sound Lab**, off by default, mandatory stereo headphone confirmation, carrier strictly `200–400 Hz` (`< 1,000 Hz`), beat `1–30 Hz` (e.g., `10 Hz` alpha or `14–20 Hz` low-beta presets labeled *Experimental — scientific results are mixed*), volume ceiling + low-volume reminder, 1-tap exit.

### 2. Isochronic Tones / Amplitude-Modulated Focus Audio — **WEAK / MIXED**
- **Evidence:** Woods et al. (2024), *Communications Biology* (`N = 677` online trial with vendor-affiliated researchers) reported improved sustained attention from beta-band rapid amplitude modulation primarily among participants with higher ADHD traits, concluding personalization is critical and independent replication is needed.
- **Product Policy:** Optional opt-in lab toggle only; never marketed as proven cognitive enhancement.

### 3. Adaptive / Generative Soundscapes — **EARLY / MIXED**
- **Evidence:** Early small-N studies suggest personalized adaptive soundscapes can outperform static music playlists, but long-term randomized controlled evidence against silence remains sparse.
- **Product Policy:** Build cleanly as an enjoyable, zero-fatigue musical instrument + keep a **mandatory silence control arm** in opt-in A/B experiments (`musicExperiments.ts`).

---

## Part C — Explicitly Rejected Claims (UNPROVEN / PSEUDOSCIENCE — Never in UI Copy)

| Claim | Status | Scientific Reality | Platform Rule |
| --- | --- | --- | --- |
| **"432 Hz heals / aligns nature"** | **UNPROVEN** | Controlled EEG comparisons show no reliable therapeutic or neurophysiological healing advantage over 440 Hz (one small pilot `n=43` found minor HR dip without blinded EEG replication). | Offer 432 Hz / 440 Hz strictly as a neutral pitch/tuning preference with zero healing copy. |
| **Solfeggio frequencies (396/528/741 Hz)** | **PSEUDOSCIENCE** | Zero peer-reviewed clinical or neuroscientific support for DNA repair or healing claims. | Completely excluded from synthesis & UI. |
| **The "Mozart Effect"** | **REFUTED / UNPROVEN** | Pietschnig, Voracek & Formann (2010, *Intelligence*, `N > 3,000` meta-analysis) found no specific IQ or spatial-reasoning benefit beyond generic mood/arousal. | Never referenced or claimed. |
| **Fabricated "Beta-Wave Noise Reduction %" / "Neural Coherence" / "Heart Coherence"** | **PSEUDOSCIENCE** | Software timers cannot measure EEG brainwaves or HRV without sensors; displaying fake percentages deceives users. | Removed from `DhyanaFocusModal.tsx` and blocked by our automated zero-claims CI linter. |
| **Medical Claims ("treats anxiety/insomnia/ADHD")** | **UNETHICAL / PROHIBITED** | Music is a comfort/focus tool, not a clinical intervention. | Always use modest phrasing: *"may help you settle, read, or focus"*. |

---

## Part D — Psychoacoustic Instrument & Sound-Design Matrix (Phase 4 Blueprint)

Every instrument in Vrindopnishad's focus engine enforces:
- **Spectral ceiling:** gentle low-pass filter (`2.2–7.5 kHz`, always below `8 kHz`) for a warm, low spectral centroid.
- **Soft envelopes:** zero clicky transients; pads `2–6 s` attack; soft plucks/keys damped before `4.5 kHz`.
- **Dynamic range:** tightly controlled (`~6 dB` crest variance), target loudness `-20` to `-16 LUFS`, protected by a `20 Hz` DC-blocking HPF + `80 Hz` music HPF + soft master limiter.
- **Micro-evolution:** slow `0.02–0.10 Hz` stereo width & filter drift + shared warm stereo convolver reverb (`2.4 s` RT60, tail damped at `4.2 kHz`) so the sound feels spacious and alive without capturing conscious attention.

| Instrument / Layer | Synthesis Architecture | Psychoacoustic Profile | Effect on Attention, Arousal & Mood | Usage Guardrail |
| --- | --- | --- | --- | --- |
| **Soft Felt Piano / Rhodes** | Warm fundamental + damped 2nd/3rd harmonics + subtle felt-hammer lowpass envelope (`20–35 ms` soft attack, mid-low register C3–E4) | Warm, familiar, intimate; low spectral centroid (`~650 Hz`) | Mild positive affect, low arousal, minimal intrusion during sparse melodic motifs | Soft velocity only; sparse density (`>= 4–8 s` rests) |
| **Warm Pads** | Detuned filtered triangle + mellow saw pair through dual-pole resonant LPF (`480–1,400 Hz`) with `2.5–5.5 s` attack & `0.04 Hz` filter LFO | Smooth, continuous harmonic bed; zero transients | Masks environmental distraction; stabilizes sustained attention | Never bright/buzzy; slow crossfaded chord voicings |
| **Tonic + Fifth Drone** | Grounded Sa + Pa (`1:1.5`) + gentle sub-octave + micro-detuned shimmer (`+3 cents`) with `0.03–0.07 Hz` breath LFO | Anchoring, beatless harmonic floor | Reduces mind-wandering triggers; induces calm continuity | Slow spectral drift prevents ear fatigue |
| **Harp / Kalimba / Handpan / Marimba (Soft)** | Damped Karplus-Strong plucked-string waveguide (or warm modal sine+triangle resonance with soft mallet attack `12–25 ms`) | Organic wood/string decay; gentle rhythmic texture without hard snare transients | Adds subtle forward momentum for Creative & Deep Work without breaking verbal focus | Keep density sparse; damp above `3.2 kHz` |
| **Tibetan / Singing Bowls** | Inharmonic additive synthesis (partials at `1.0×, 2.76×, 5.40×` with slow amplitude beating `0.4–1.2 Hz` & long `8–14 s` decay) | Meditative, shimmering long tail | Calm restorative marker for Calm/Break & Wind Down | Use **very sparsely** (every `18–35 s`)—frequent bowls grab attention |
| **Airy Cello / Legato Strings / Flute / Ney** | Soft formant-filtered bowed triangle/saw (`cello`) or breath-noise-blended pure sine (`flute/ney`) with slow `0.8–1.8 s` swell & subtle vibrato (`4.2 Hz`, tiny depth) | Warm, human, breathing sustained line | Deepens calm emotional resonance without lyrics | Roll off harsh highs (`< 2.8 kHz`); never shrill upper octave |
| **Fingerpicked Nylon Guitar** | Warm Karplus-Strong nylon low-pass feedback loop (`cutoff ~1.9 kHz`, gentle pluck impulse) | Familiar, earthy, mellow mid-register | Comforting organic warmth for Creative & Reading-Break moods | Low velocity, gentle arpeggios, never strumming spikes |
| **Pink / Brown Noise, Soft Rain, Wind, Room Tone** | Filtered noise buffers (Paul Kellet pink `-3 dB/oct`, integrated brown `-6 dB/oct`, dual-bandpass modulated wind/rain drops) with `0.03–0.08 Hz` slow stereo/filter LFO | Smooth broadband acoustic blanket | Masks irregular external noise; supports focus in noise-sensitive/ADHD listeners | Modulate gently so ear stays comfortable; Sleep pink noise requires fade timer |
| **AVOIDED SOUNDS** | Prominent snare/hi-hat, brass stabs, distorted synths, bright high-register bells, abrupt swells, any lyrics/vocals | High spectral centroid, sharp onsets, semantic interference | Triggers P3a involuntary orienting response & phonological-loop clash | Strictly banned from focus presets |
