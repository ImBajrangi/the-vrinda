# 09. Talhati (`@talhati`) Style & Forensic Acoustic Production Blueprint (v2)

Full empirical study across **280 non-Short videos** (`48.6 hrs`), **24 downloaded reference tracks** (`142.5 MB`), **exact 1-to-1 quantitative A/B DSP forensics (`numpy`/`scipy`)** on all 5 matched compositions + 7 viral benchmarks, and **direct side-by-side listening**.

## Quantitative Forensic Comparison (Original `@talhati` vs Flow Music v1)
| Metric | Original `@talhati` | Flow Music v1 (Problem) | v2 Production Target |
|---|---|---|---|
| **Stereo Width (`S/M`, `L/R corr`)** | `-25.5` to `-59.6 dB` (`0.994–1.000`) | `-9.0` to `-11.7 dB` (`0.775–0.874`) | **`-24 dB` (`~0.995` mono-centered room)** |
| **Sub-Bass (`20–60 Hz`)** | Near zero | **`+8.2` to `+18.6 dB` pop boom!** | `70 Hz` HPF (`18 dB/oct`) |
| **Low-Bass (`60–120 Hz`)** | Light acoustic tabla | **`+4.1` to `+11.8 dB` too heavy** | Reference-matched cut (`-4 to -6.5 dB`) |
| **Vocal/Harmonium Core (`500–4k Hz`)** | Forward, woody, commanding | **`-2.5` to `-5.6 dB` recessed** | Reference-matched lift (`+1.5 to +3.8 dB`) |
| **AI Fizz/Air (`4–16 kHz`)** | Dark natural hall (`777–1355 Hz` 85% rolloff) | **`+4.2` to `+14.1 dB` harsh shimmer** | Reference-matched shelf cut (`-4 to -7.5 dB`) |
| **Spectral Flatness (Noise/Fizz)** | `0.0020–0.0199` (pure tonal) | `0.0248–0.0402` (**10× noisier!**) | Minimal 3-instrument mandir prompt |
| **Dynamic Range (`LRA`)** | `6.8–8.6 LU` (breathing) | `2.0–2.9 LU` (brickwalled raw `.m4a`!) | Linear normalization + gentle `1.2s` swell restoration |
| **Vocals Entry / Intro** | `2–4s` (no orchestral intro) | `12–16s` Bollywood intro | Direct vocal start `<= 3s` |

## True `@talhati` Prompt Architecture (v2 — Zero Bollywood Prior)
- **ONLY 3 core acoustic elements:** single reed Harmonium doubling every vocal syllable note-for-note + quiet bare Tanpura drone + soft acoustic Tabla/Dholak tucked far behind (+ whisper Manjira on kirtan only). **NEVER** list sitar/santoor/arpeggios/strings/guitars/BPM pop grids.
- **Explicit Negatives:** `NO bass guitar, NO sub bass, NO acoustic guitar, NO sitar, NO santoor, NO strings, NO synth pads, NO shakers, NO hi-hats, NO drum kit, NO humming interludes, NO Bollywood film style, NO pop vibrato, NO autotune, NO wide stereo reverb.`
- **Exact Tonic (`Sa`) Matched to `@talhati`:** *Chaurasi 41* (`Sa=C`), *Kelimal 1* (`Sa=D`), *Yugal Geet* (`Sa=D`), *Shiv Stuti* (`Sa=D`), *Sandhya Stuti* (`Sa=D`, *vilambit*), *Yugalashtakam* (`Sa=D`), *Bhairav* (`Sa=D`), *Todi* (`Sa=D`).
- **Voice & Sangat:** `"Raw intimate mono single-microphone live Vrindavan temple satsang recording; earthy chest-forward middle-aged male Hindustani bhajaniya voice; small raw unpolished group of devotees echoing in close human unison."`

## Mastering Pipeline (`master_talhati_v2.py`)
Mono-focused `S/M = -24 dB` (Side HPF `220 Hz`) → intro dead-silence trim → `70 Hz` HPF → zero-phase FFT EQ matched to `@talhati` reference (`[-7.5, +3.8]` dB safe clamp) → slow `1.2s` macro-dynamic swell restoration → linear EBU R128 (`-14.5 LUFS`, `-1.0 dBTP` soft ceiling) → `192 kbps MP3`.

See full Vault blueprint: [Talhati Braj Sangeet & Kirtan DNA Blueprint.md](file:///Users/sakhi/Documents/Obsidian%20Vault/Knowledge/Talhati%20Braj%20Sangeet%20%26%20Kirtan%20DNA%20Blueprint.md).
