# Vaani YouTube Shorts — Documented Style Variations

All variations render strictly **above** the `720×1280` reference baseline:
- **Canvas:** `1080×1920` (`9:16` Full HD, `30 fps`, `yuv420p`, `~5 Mbps`)
- **Audio:** `48 kHz`, `160 kbps` AAC stereo, `-14 LUFS` EBU R128 (`loudnorm`)
- **Typography:** `Laila` (Devanagari shaping via Playwright transparent PNG overlay, zero broken conjuncts)
- **Branding:** `/Users/sakhi/Logos/WHITE-LOGO.png` + `वृन्दोपनिषद् वाणी` + `@Vrindopnishad` + matte gold bottom strip (`#C99B3B`)
- **Duration:** `30s–175s` (supports 3-minute YouTube Shorts)

---

## Variation 1 — `maroon` (Sacred Stotra / Intense Katha Hook)
- **Best for:** Powerful stotras (*Radha Kripa Kataksh*, *Shiv Tandav*), high-attention warning/reflection katha hooks.
- **Colors:** Base `#4A1814` · Deep `#2D0D0B` · Gold Hook `#F4C95D` · Body `#FFFDF7`
- **Feathering:** Smooth vertical gradient kissing the centered `16:9` frame (`y=656..1264`) + subtle gold hairlines (`0.72` opacity).
- **CLI:**
  ```bash
  python3 scripts/youtube-shorts/make_short.py \
    --input <video.mp4> --start 14 --duration 45 --hw \
    --theme maroon --badge "दिव्य स्तोत्र · वृन्दोपनिषद् वाणी" \
    --hook-top "मन को शांत करने वाला" \
    --hook-sub "श्री राधा कृपा कटाक्ष का\nयह अद्भुत स्तोत्र अवश्य सुनें" \
    --output scratch/shorts/out-maroon.mp4
  ```

## Variation 2 — `emerald` (Seva / Prem Ras / Bhajan Bhaav)
- **Best for:** Braj bhajan bhaav, seva/karuna reflections, gentle kirtans, peaceful temple visuals.
- **Colors:** Base `#0E4435` · Deep `#07271E` · Gold Hook `#F4C95D` · Body `#FFFDF7`
- **CLI:** `--theme emerald --badge "भक्ति दर्शन · वृन्दोपनिषद् वाणी"`

## Variation 3 — `navy` (Morning Prabhat / Sant Vani / Gyan)
- **Best for:** Prabhat/dawn stotras, *Gita*, *Hit Chaurasi*, *Sant Vani*, contemplative night/evening pads.
- **Colors:** Base `#122036` · Deep `#0A1220` · Gold Hook `#F4C95D` · Body `#FFFDF7`
- **CLI:** `--theme navy --badge "संत वाणी · वृन्दोपनिषद् वाणी"`

---

## Variation 4 — `intimate-katha` (Learned from `Video-23844.mp4` / `DhSvGeVoYRC`)
- **Format & Pacing:** `1:1` centered subject (`0` hard cuts, single continuous emotional shot, `~20s`) + tiny centered **3–5 word** spoken white subtitle.
- **Acoustic DNA (Measured + Heard):**
  - Loudness **`-14.3 LUFS`** · `LRA 4.6 LU` · `TruePeak -0.5 dBFS` · `0%` silence · `92.6%` vocal active.
  - **Vocal-to-BGM ratio:** Intimate spoken katha upfront; soft melodic vocal BGM tucked **`-10 to -12 dB`** below voice so every syllable stays crisp.
  - **Beat & Texture:** Gentle **`~92 BPM`** unhurried pulse (`onsets 3.6/s`, `beat_strength 0.04`). Rolled-off highs (`>6kHz: -40.6 dB`) = velvet, zero ear fatigue.
- **Our Upgrade (Strictly UP):** Render at `1080×1920`, `160 kbps` AAC (vs `58 kbps`), larger readable `Laila` captions, and `sidechaincompress` / `-12 dB` auto-ducking.

## Variation 5 — `monochrome-kirtan` (Learned from `Video-52680.mp4` / `Dgyj_GAgZbl`)
- **Format & Pacing:** Full `9:16` vertical **high-contrast B&W / sepia visual** (tabla / harmonium / temple macro, `0` hard cuts, `~38s`) + minimalist **left-aligned Devanagari lyric reveal** over dark bottom gradient (no top banner clutter!).
- **Acoustic DNA (Measured + Heard):**
  - Loudness **`-14.1 LUFS`** · ultra-steady **`LRA 1.1 LU`** · `TruePeak -5.5 dBFS` · `99.9%` active continuous energy.
  - **Music / Beat / Vocals:** Steady **tabla/dholak pulse (`~123 BPM` / `61.5 BPM` half-time feel, `beat_strength 0.11`)** + harmonium drone + lead + chorus call-and-response.
  - **Noise Floor:** Warm continuous harmonium/room bed (`p5: -22.1 dB`), zero harsh hiss (`>6kHz: -38.5 dB`).
- **Best for Vrindopnisad:** *Samaj Gayan*, *Hit Chaurasi*, *Ashtachhap*, and tabla/flute-heavy kirtan Shorts — zero clutter, pure meditative focus.

## Variation 6 — `comfort-katha` (Learned from `Video-84852.mp4` / `DhCmsA-tbKI`)
- **Format & Pacing:** Centered intimate portrait (`0` hard cuts, `~30s`) over warm patterned backdrop + crisp **2–4 word** centered subtitle.
- **Acoustic DNA (Measured + Heard):**
  - Loudness **`-14.2 LUFS`** · expressive **`LRA 5.4 LU`** · **`TruePeak +0.2 dBFS` ⚠️ (clipped — we strictly cap at `-1.0 dBTP`!)** · `98.8%` active.
  - **EQ & Beat:** Warm low-mid hug around baritone voice (`bass 120–300Hz: -21.0 dB`, `vocal 300–3kHz: -20.3 dB`, `>6kHz: -38.3 dB`) + soft **`~75 BPM` half-time** acoustic/melodic loop (`onsets 3.74/s`, `beat_strength 0.09`).
- **Best for Vrindopnisad:** Comforting hope/sharanagati quotes, *Gita* assurances, and calm evening *Sant Vani* Reels.

---

## Locked Universal Audio Mastering Formula (Across All 6 Variations)
- **Target Loudness:** **`-14.1` to `-14.3 LUFS`** (`loudnorm=I=-14:TP=-1.0:LRA=5`) — **strict `-1.0 dBTP` ceiling** (never clip!)
- **Tonal Warmth:** Roll off harsh highs (`>6 kHz` kept ~`-38` to `-41 dB` relative) + gentle `highpass=f=85` rumble clean-up
- **Pacing Rule:** **`0` jarring fast cuts** — calm continuous single-frame devotional absorption (`20s–45s` for Reels, `30s–175s` for YouTube Shorts)
- **BGM Ducking:** For spoken content (`intimate-katha`, `comfort-katha`), keep BGM **`-10` to `-12 dB`** under voice; for musical kirtan (`monochrome-kirtan`), let vocals + percussion breathe naturally
- **Our Encoding Floor (Strictly Above IG):** `1080×1920 @ 30fps`, `48 kHz`, `160 kbps` AAC stereo (vs IG's `46–59 kbps` compressed streams)

---

## Variation 7 — `story-doc-bw` (Cloned from `Video-14885.mp4` — Dense 12-Frame Verified)
- **Visual & Pacing:** NOT a flat slideshow — single sacred painting brought alive with: **`0.5s` blur-in + white radiant glow-burst** → **`2–3.3s` volumetric god-rays** → **`3.8s` exposure flash bloom on beat** → **`6–18.5s` slow push-in straight to the eyes/tilak (warm sepia → cool violet-silver tint shift)** → **`21.5–24.5s` rapid macro detail cuts (hand → garment/crown → held emblem)**. Zero banner clutter.
- **Acoustic DNA:** `-14.9 LUFS` · `LRA 2.7 LU` · `TruePeak -0.4 dBTP` · `p5 -31.5 dB` · `air >6kHz: -43.5 dB` (cleanest narration floor of all 7 refs!). `~92 BPM` gentle phrasing.
- **Clone Command:**
  ```bash
  python3 scripts/youtube-shorts/make_montage_short.py \
    --style story-bw --audio <owned-narration.mp3> --duration 26 --hw \
    --hook-top "श्री कृष्ण काली मंदिर" --hook-sub "वृन्दावन की दिव्य लीला कथा" \
    --output scratch/shorts/clone-story-bw.mp4
  ```

## Variation 8 — `beat-montage-gold` (Cloned from `Video-63515.mp4` — Dense 12-Frame Verified)
- **Visual & Pacing:** **Layered Foreground-Cutout Flipbook!** Opens pitch black with a glowing **scallop/lotus badge revealing `"श्री राधे"`** (`0–2s`) → **locked foreground cutout (bottom-left)** stays STILL while **ONLY the vintage golden-sepia background paintings swap every `0.2–0.5s` on the beat** (`2–6s`) → transitions into full golden Radha-Krishna darshan paintings + floating dust motes + glowing sung-word gold callout (`"श्यामा"`, `"Radhe Shyam"`).
- **Acoustic DNA:** `-14.1 LUFS` · `LRA 2.7 LU` · `TruePeak -3.8 dBTP` · `~133.3 BPM` (`beat_strength 0.12`, `99.4%` active chorus/kirtan).
- **Clone Command:**
  ```bash
  python3 scripts/youtube-shorts/make_montage_short.py \
    --style gold-heritage --audio <owned-kirtan.mp3> --start 18 --duration 28 --hw \
    --hook-top "राधे श्याम" --hook-sub "व्रज जन मन सुखकारी" \
    --output scratch/shorts/clone-gold-montage.mp4
  ```

## Variation 9 — `cinematic-ambient` (Cloned from `Video-75985.mp4` — Dense 12-Frame Verified)
- **Visual & Pacing:** **`0` cuts, camera breathes with the music!** Slow pan right-to-center + **continuous push-in to face (`0–14s`)** mirroring the bass swell → **gentle pull-back out (`14–26.7s`)** as the track resolves. Dark atmospheric shadows + single tiny centered white hook (`--theme cinematic`). Zero banners.
- **Acoustic DNA:** `-14.3 LUFS` · **`LRA 9.0 LU`** (wide emotional swell!) · **`beat_strength 0.34`** (strongest steady bass pulse of all refs!) · **`sub <120Hz: -22.0 dB`**, `~60/120 BPM` hypnotic pulse.
- **Clone Command:** `--theme cinematic --eq cinematic-bass`

## Variation 10 — `quote-letterbox` (Cloned from `Video-82586.mp4` — Dense 12-Frame Verified)
- **Visual & Pacing:** Completely locked camera (`0` cuts, `0` motion) framed inside pure matte black `#060909` letterbox — zero distraction so eyes lock onto hands, eyes, and the short wisdom hook directly above the frame (`--theme obsidian`, clean text — never copy reference typos like trailing `"`).
- **Acoustic DNA:** `-14.2 LUFS` · `LRA 3.2 LU` · **`vocal 300–3kHz: -18.5 dB` vs `sub <120Hz: -32.2 dB` (`+13.7 dB` voice clarity!)** · `~77.4 BPM` gentle ballad bed.
- **Clone Command:** `--theme obsidian --eq katha-voice-crisp`
