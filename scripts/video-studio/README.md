# Vrindopnishad Production Video Studio

Reusable, deterministic, recipe-driven video renderer (`Playwright Chromium` + `ffmpeg image2pipe`) for producing BhaktiPath-grade CinemaScope (`16:9` / `2.39:1`) and vertical (`9:16`) devotional videos with zero token waste.

## Quick Start

1. Create a compact JSON recipe in `scripts/video-studio/recipes/<name>.json` (see `haridas-sahaj-jori-sample.json`).
2. Generate both the MP4 and synced `.srt` subtitles in one command:

```bash
node scripts/video-studio/render-video.mjs \
  --recipe scripts/video-studio/recipes/haridas-sahaj-jori-sample.json \
  --out scratch/sample-video/vrindopnishad-sample.mp4
```

## CLI Options

- `--recipe <path>` — JSON recipe defining `specs`, `audio`, `cues` (for `.srt`), and `scenes`.
- `--out <mp4>` — Output MP4 path (also writes `<basename>.srt` automatically if `cues` exist).
- `--srt <path>` — Custom `.srt` output path.
- `--srt-only` — Emit only the `.srt` subtitle file without launching Chromium.
- `--aspect <16:9|9:16>` — Override output dimensions (`1920x1080` or `1080x1920`).
- `--help` — Print CLI usage.

## Features Built Into `template.html`

- **Official Brand Intro**: Metallic-gold `official-logo.svg` sweep on `#000000` with golden particle sweep IN & dispersion OUT.
- **Readable Typography**: `Laila` for Devanagari padas, `Rozha One` for display wordmarks, `Cinzel` & `Playfair Display` for credits/meanings.
- **Invisible Optical Contrast**: Scene-matched feathered color gradient + blurred negative-space layer (no boxes or pills).
- **Living Atmosphere**: 22 luminous pulsing jugnus + 12 layered drifting sacred leaves & petals, automatically steered outside the central outro safe zone.
