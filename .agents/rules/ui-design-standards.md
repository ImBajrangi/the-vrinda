---
trigger: always_on
description: Enforce Warm Sanctuary UI craft standards including mandatory sliding active background bars across all multi-tab/filter pills, concentric border radii, zero hover translateY, and GPU blur-free surfaces.
---

# Vrindopnisad UI Design Standards

1. **Mandatory Sliding Active Background Bar**:
   - Every multi-option pill switcher, category filter strip, bottom dock active state, or segmented control (`role="tablist"` / filter bar) **must** use a single continuously animated **sliding background active capsule** (`position: absolute` behind buttons inside `position: relative`), transitioning smoothly via `transform: translate3d(left, 0, 0)` and `width` (`280ms–340ms cubic-bezier(0.22, 1, 0.36, 1)`).
   - **Never** toggle static discrete background colors directly on individual buttons without a sliding background track (`useSlidingIndicator` in `src/hooks/useSlidingIndicator.ts` provides a zero-dependency shared helper using `offsetLeft`/`offsetWidth` + `ResizeObserver`).
   - Keep active sliding pills **clean, flat, matte** (`bg-[#FEF08A]` sunlit gold on dock/hub strips or `bg-[#1C140D]` deep sandalwood on porcelain filter tracks) — **never** add glossy linear gradients, heavy glowing box-shadows, `scaleY` distortion, or extra underline dashes inside the active pill.

2. **Concentric Nested Border Radii (`R_inner = R_outer - padding`) & True Cylindrical Pill Shapes**:
   - Every nested pill, card, button, and queue row must strictly preserve concentric curvature (`R_inner = R_outer - padding`).
   - Prefer warm circular (`rounded-full`) badges, search capsules, utility pills, and pill-shaped list rows over sharp square or boxy small-radius rectangles (`rounded-[9px]` / `rounded-[12px]`), and keep soft warm resting circles (`bg-[#FAF6EE]`) visible behind inactive dock icons so sections read cleanly at rest while the active sliding pill (`z-[5]`) glides seamlessly above them.
   - **Never** apply `corner-shape: squircle` onto `rounded-full` capsules, bottom navigation docks, sliding pills, or floating audio playbars — CSS `corner-shape: squircle` flattens semicircular ends into rectangular/boxy corners in supporting browsers. Reserve `squircle` strictly for large rectangular cards.
   - Audio progress scrubbers must track pointer drag at `0ms` synchronous latency (never put `transition-[width]` on the played fill track) using Material 3 flex-split gap styling (`Played Pill` · gap · `Vertical Capsule Handle` · gap · `Remaining Track`).

3. **Zero GPU Blur & Low-End Device Smoothness**:
   - Never use `backdrop-filter: blur(...)` (`backdrop-blur-*`) on floating navigation bars, audio sheets, drawers, or modals. Use pure solid Warm Porcelain (`#FFFDF9` / `#FFFFFF` / `#FAF8F4`) with crisp hairline borders so 60fps holds across entry-level mobile devices.

4. **Anti-Hover Discipline**:
   - Never add generic AI hover lift effects (`hover:-translate-y-*`, `hover:scale-*`) on cards or buttons unless explicitly requested. Use quiet background/color shifts and subtle tactile active feedback (`active:scale-95`).

5. **The "Settled Room" Discipline, Smart-Default Restraint & Dedicated Reader Typography**:
   - Never clutter audio players or reader drawers by exposing rarely used customization switches (`C#/D/E/G#` pitch keys, sound-bed pickers, speed sliders, or stacked micro-bars). Engineer optimal defaults seamlessly inside the engine and keep only essential primary actions upfront (`स्वर पाठ | वेणु नाद`, `तानपूरा`, queue, playback transport) so the workspace feels like a calm, settled room where everything sits in one obvious, discoverable place.
   - Always render main verse & reading content on [DedicatedPadReadingView.tsx](file:///Users/sakhi/code/vrindopnisad/src/components/reader/DedicatedPadReadingView.tsx) in `Laila` (`font-laila`) rather than heavy display serifs (`font-rozha`) for effortless long-form readability.

6. **Zero Inline-Style Theme Rule for SSR/Prerender**:
   - **Never** evaluate `prefers-color-scheme` or emit inline `style={{ background: ... }}` / hardcoded cream sticky-header gradients (`bg-[#FDFBF7]/92`) onto `#root > div` or sticky/scrim overlays inside React SSR components (`App.tsx`, `MobileReaderHeader.tsx`, `PadavaliReader.tsx`).
   - Always drive light and dark surfaces exclusively via CSS classes and CSS variables bound to `html` / `html.dark` (e.g., `.vrind-app-canvas`, `.vrind-sticky-veil`, `.vrind-bottom-scrim` with `color-scheme: dark` on `html.dark`) so WebKit, Chromium, and Firefox stay visually unified in both dark and light OS modes.

7. **Zero Sharp Shadow Edges (Universal Editing, Video, Poster & UI Rule)**:
   - **Hard, clipped, or sharp-edged shadows must NEVER appear anywhere** — in CSS/UI components, posters, vinyl/CD mockups, SVG filters, video composites, or image edits.
   - Always use **generous feathered blur & wide negative spread / smooth radial falloff** (`0 -> 0.55 -> 0.25 -> 0` multi-stop alpha gradients instead of abrupt `rgba(...,0.4) 60%, transparent 100%` cutoffs), and **never clip drop shadows or SVG `<feDropShadow>`/`<filter>` blurs against container bounds (`overflow: hidden` / tight SVG filter viewBox)**. Always expand SVG filter boxes generously (e.g., `x="-60%" y="-60%" width="220%" height="220%"`) and keep container padding wider than shadow blur radius so every shadow dissolves invisibly into the canvas with zero visible seam, band, or box cutoff.
   - In video/image editing (Python/PIL/FFmpeg), feather all vignettes, scrims, masks, and drop shadows with wide Gaussian blurs and dither (`noise=alls=2:allf=t`) to eliminate harsh edge lines and 8-bit banding.

