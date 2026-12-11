# Vrindopnishad Content Graphics, Artwork Audit & Picture-Text Merge Research

*Audit date: 2026-12-11 • Complete empirical analysis of `279` full-resolution raster assets (`public/assets/*` & `public/media/darshan/*`), `darshanVisualRules.ts`, `devotionalVisuals.ts`, `sacredShareRenderer.ts`, `SacredShareStudioModal.tsx`, and `functions/seoPosterAndEmbed.ts`.*

---

## 1. Complete Inventory & Category Taxonomy

| Category | Directory | Full-Res Files | Thumbnails | Aspect Spread | Pixel Range | Size Range |
| :--- | :--- | :---: | :---: | :--- | :--- | :--- |
| **Temple Darshan** | `public/assets/darshan/` | `46` `.webp` | `46` (`135–240px`) | `39` Portrait (`0.56–0.80`), `1` Square (`960×960`), `6` Landscape (`1.50`) | `675×1200` to `960×1599` (landscape `1200×800`) | `77.4 KB` – `462.4 KB` |
| **R2 Leela & Katha Artwork** | `public/media/darshan/` | `75` `.webp` | `0` (`75` served directly) | `48` Square (`1254×1254`), `14` Widescreen (`1672×941`, `1.78`), `9` Portrait (`0.67–0.80`), `3` Wide/Custom (`1.09–1.50`), `1` Banner (`1800×600`, `3.00`) | `1024×1536` to `1800×600` | Up to `324.0 KB` |
| **Rasik Saints & Acharyas** | `public/assets/saints/` | `50` `.webp` | `18` | `41` Portrait (`0.54–0.83`), `6` Horizontal (`512×288`, `1.78`), `3` Near-Square (`1.16–1.22`) | `512×288` to `1440×1565` | `15.5 KB` – `210.2 KB` |
| **Sacred Temples & Dhams** | `public/assets/temples/` | `9` `.webp` | `9` | `5` Landscape (`1.33–1.78`), `2` Portrait (`0.56–0.67`), `2` Square (`0.90–1.07`) | `1080×608` to `1080×1923` | `41.5 KB` – `314.5 KB` |
| **Editorial Texture / Vana** | `public/assets/editorial/` | `5` `.webp` | `0` | `3` Card Covers (`780×1045`, `0.75`), `2` Flute Vignettes (`720×402`, `1.79`) | `720×402` to `780×1045` | `10.5 KB` – `50.3 KB` |
| **Brand Icons & Animated** | `public/assets/icons/`, `animated/` | `9` icons (`8` SVG + `1` PNG) + `16` Lottie/SVG | `—` | Vector UI marks & micro-animations | Vector / `GIF` | `—` |

---

## 2. Structural Similarities Across Content & Card Graphics

1. **Cohesive Devotional Palette DNA**:
   - **Daylight Surfaces**: Warm Parchment & Temple Ivory (`#FFFDF8`, `#FAF8F4`, `#F7EFE0`, `#E7D8BA`) paired with Sandalwood/Umber ink (`#1C140D`, `#3A210E`) and Antique Gold rules (`#D4AF37`, `#C49A2C`).
   - **Night / Nikunj Surfaces**: Deep Sanctum Obsidian (`#060607`, `#0B0B0B`, `#091825`) paired with Moonlit Cream (`#F5F2E8`, `#FEF08A`).
2. **Typography Pairing**:
   - Devanagari verses set in poetic **`Laila`** / calligraphic Serif (`font-laila`) + **`Noto Serif Devanagari`**; editorial headers & transliteration paired with classic serif/italic accents.
3. **Photo-First Sacred Ethos**:
   - Zero noisy neon pill piles directly stamped across faces (`Design System.md`); preference for pure temple photography + rich oil/gouache-style Leela paintings (`R2_DARSHAN_PLATES`).

---

## 3. Forensic Flaws, Duplicates & Architectural Gaps Found

### Flaw 1 — Exact & Near-Duplicate Assets Polluting Multi-Image Galleries
Perceptual 64-bit `dHash` measurement across all `.webp` files found **duplicate artwork under distinct filenames**:
- **`public/assets/saints/` (`4` exact duplicate placeholders, `dHash distance = 0`)**:
  - `bhori-sakhi.webp` (`512×288`), `hathi-ji.webp`, `priyadas.webp`, `rup-sakhi-ji.webp`, and `thakur.webp` all resolve to the **exact same 16:9 image (`mean luma = 123.4`, `contrast = 47.7`)**! Browsing saints surfaces identical horizontal banners across 5 distinct historic poets.
- **`public/assets/darshan/` (`3` duplicate pairs)**:
  - `barsana-yugal-jhanki.webp` and `mandapa-aarti-seva.webp`: **`dHash distance = 0`** (`113.8` luma, `52.8` contrast — `235 KB` & `355 KB`).
  - `barsana-radhavallabh-jhanki.webp` and `radhavallabh-peacock.webp`: **`dHash distance = 0`** (`115.3` luma, `51.5` contrast — `310 KB` & `462 KB`).
  - `radharaman-jamuni-shringar.webp` and `radharaman-simhasan.webp`: **`dHash distance = 3`** (near-identical crop).
- **`public/media/darshan/` (`3` near/exact duplicate pairs)**:
  - `gopi-griha-makhan-leela-natkhat-shyam.webp` and `shri-gokul-makhanchor-divya-bal-darshan.webp`: **`dHash distance = 0`**.
  - `gokul-dahi-handi-mahotsav-gopala.webp` and `swarna-sandhya-makhan-handi-utsav-gokul.webp`: **`dHash distance = 2`**.
  - `ayodhya-kanak-bhavan-prabhat-bal-rama.webp` and `swarnim-prabhat-ayodhya-raghav-lalla-darshan.webp`: **`dHash distance = 6`** (very close crop similarity).

### Flaw 2 — Severe Aspect-Ratio Mismatch & Head/*Mukut* Cropping
- `sacredShareRenderer.ts` draws hero artwork inside a **wide landscape frame (`896 × 310..470`, aspect `1.9:1` to `2.9:1`)**, yet **`85%` of `darshan/` files are `0.56–0.80` vertical portraits** (`barsana-radhavallabh-jhanki`, `radhavallabh-peacock`, `radharaman-shriji`). Cropping a `0.62` portrait to fit `1.90` discards **67% of vertical height**, frequently cutting Thakur Ji's *Mukut* (crown) or *Charan* (feet)!
- Conversely, `R2_DARSHAN_PLATES` mixes `1:1` (`1254×1254`), `16:9` (`1672×941`), `4:5` (`1122×1402`), and `3:1` (`1800×600` emblem) under uniform `width: 1200, height: 1500` or square assumptions without aspect-aware layout branching.

### Flaw 3 — Broken Reference & `13` Orphaned High-Res Darshan Plates
- **Broken Ref (`404` trap)**: `functions/[[path]].ts` references `/assets/darshan/nikunj-darshan.webp`, which **does not exist on disk**.
- **Orphaned Local Artwork (`13` full-res WebPs unused)**: Curated authentic Vrindavan/Barsana temple plates (`darshan-hasta-kamal.webp`, `radharaman-neelamber-throne.webp`, `radharaman-ratna-mukut.webp`, `radharaman-sheet-shringar.webp`, `radharaman-vaishnav-mala.webp`, `radharaman-neel-shringar.webp`, `radharaman-kesariya-venu.webp`, `radharaman-prachin-mandap.webp`, `radharaman-neel-mandap.webp`, `radharaman-yugal-mandap.webp`, `barsana-yugal-lal.webp`, `barsana-mandap-sewa.webp`) exist on disk in `public/assets/darshan/` but were **never registered in `TEMPLE_DARSHAN_PLATES`** (`src/config/darshanVisualRules.ts`).

### Flaw 4 — Extreme Tonal Outliers Breaking Contrast & Silhouettes
- `/assets/editorial/nikunj-flute.webp` (`720×402`) measures **`mean luma = 6.3`, `contrast = 20.6`** (nearly pure black) — invisible unless composited strictly with `lighten`/`screen` blend over pitch-dark cards, failing completely on light or twilight themes.
- `public/media/darshan/swarna-bansuri-kamal-mayur-pankh-emblem.webp` (`1800×600`) measures **`luma = 11.4`** — looks clipped if treated like a standard `1:1` scene card.
- `public/assets/saints/surdas.webp` (`contrast = 11.6`) and `kumbhandas.webp` (`luma = 212.9`) have very pale, low-contrast scans needing subtle parchment hairline framing so avatars don't disappear into `#FAF8F4`.

### Flaw 5 — Rigid Single-Composition Picture+Text Merging in Share & Edge Posters
- **`src/utils/sacredShareRenderer.ts`**:
  - Offers **only ONE geometric composition** across all themes (`parchment`, `nikunj`, `yamuna`): a sharp-edged rectangular photo stacked awkwardly above centered verse lines with rigid dashed rules.
  - Defines `AnyShareThemeId = ... | 'porcelain' | 'swarna' | 'sandhya'` in TypeScript types while `SHARE_THEMES` + `SacredShareStudioModal.tsx` only expose 3 themes and export **only JPEG (`0.91`)**, lacking **WebP export**, **seamless atmospheric edge-feather picture merging**, **modern editorial split/folio spreads**, and **aspect-matched aspect ratios**.
- **`functions/seoPosterAndEmbed.ts`**:
  - Uses plain ASCII quotes `"romanTitle"` centered above verses without refined tonal harmony or dark/light poster styling parity.

---

## 4. Modern Content-Friendly Artistic System (Target Architecture)

1. **Four Distinct Picture + Content Merging Styles (`sacredShareRenderer.ts` & `SacredShareStudioModal.tsx`)**:
   - **`atmospheric-blend` ("दीप्ति विलय • Luminous Merge")**: Soft-feathered full-bleed upper-canvas artwork (`0` harsh rectangle box!) melting seamlessly into multi-stop tonal luminance wash beneath luminous poetic Devanagari typography + optional delicate drop-rule.
   - **`editorial-folio` ("संदर्भ पटल • Museum Folio Split")**: Asymmetric contemporary art-print composition placing portrait artwork on one flank (matching vertical Darshan ratios cleanly without cropping Thakur Ji's *Mukut*) and structured Devanagari + Bhavarth + gold hairline colophon in an open, breathing reading column.
   - **`framed-classic` ("मंदिर झरोखा • Aspect-Aware Frame")**: Dynamically matches frame proportions (`3:4` for portraits, `1:1` for squares, `16:10` for horizontals) to `img.naturalWidth / naturalHeight` so sacred art is never amputated.
   - **`minimal-typographic` ("शुद्ध पाण्डुलिपि • Calibrated Calligraphy")**: Typography-first poetic manuscript sheet with warm aura and restrained botanical accent (`zero` muddy clutter).
2. **Six Cohesive Tonal Atmospheres**: Expose `parchment` (ब्रज सन्ध्या), `porcelain` (शुभ्र शारद), `swarna` (स्वर्ण आरती), `sandhya` (कुंकुम सन्ध्या), `yamuna` (यमुना कृष्ण), and `nikunj` (निकुंज रात्रि) cleanly across the Studio UI.
3. **Dual WebP + JPEG Export Pipeline**: Render **native lossless-clarity WebP (`0.90`)** alongside WhatsApp/PDF-ready JPEG (`0.91`), honoring mobile bandwidth and visual fidelity.
4. **Canonical Visual Registry Hygiene**:
   - Zero broken paths (`nikunj-darshan.webp` repaired).
   - Every unique local Darshan registered with `1:1` deduplication guarantees (`barsana-yugal-jhanki` never paired alongside `mandapa-aarti-seva` in the same 4-plate carousel; duplicate saint banners differentiated or fallen back cleanly to varied Braj temple plates until unique portraits are sourced).

---

## 5. Curated Backgrounds Ingestion & Client-to-R2 Self-Caching Architecture (`2026-12-11`)

1. **Deduplicated WebP Ingestion (`scripts/ingest-downloads-backgrounds.py`)**:
   - Inspected all `117` files inside `/Users/sakhi/Downloads/[1]/Backgrounds`: excluded `2` non-image entries (`.mp4` video and `.heic` duplicate), `2` already-present repository plates (`dHash = 0/1`), `25` intra-folder exact clones, `1` cropped repository match (`rmse = 25.1` against `radharaman-shriji.webp`), `2` visual repeats/placard shots, and `7` modern smartphone/laptop chibi avatars.
   - Transcoded the remaining **`78` distinct devotional & Shri Radharaman Ju temple photographs** into `max 1400px` WebP masters (`q=83`) + `480px` mobile thumbnails (`q=78`), totaling `20.80 MB` across `156` files uploaded to Cloudflare R2 (`vrindopnishad-media`).
   - Expanded `scripts/r2-darshan-manifest.json` & `src/data/r2DarshanPlates.ts` from `75` -> **`153` R2 plates** (`sitemap-images.xml` expanded to `378` indexed images), plus added highlights to `NITYA_DARSHAN_PLATES` (`src/utils/darshanPlates.ts`) and `DARSHAN_RULES_BY_GRANTHA` (`src/config/darshanVisualRules.ts`).

2. **Client + Edge R2 Caching (`src/services/r2ArtifactCache.ts` + `functions/apiHandlers.ts`)**:
   - **Share Images (`.webp`/`.jpg`) & Multi-Page PDFs (`SacredShareStudioModal.tsx`)**: Deterministic content keys (`generated/share/...`, `generated/pdf/...`) are probed first via `GET /api/r2-cache?key=...&probe=1` (returns `204 No Content` on miss to prevent `404` console noise, or `200 OK` + Cloudflare Edge POP cache on hit). First-time generations upload quietly in the background via `PUT /api/r2-cache` after strict same-origin, size cap, magic-byte (`RIFF...WEBP`, JPEG `FF D8 FF`, `%PDF-`, `ID3`/MPEG), and `r2Bucket.head()` deduplication checks. Private user uploads (`blob:` / `data:`) are strictly never uploaded.
   - **Reading Narration Audio (`sacredAudioEngine.ts` + `/api/tts`)**: Client checks R2 CDN before invoking `/api/tts`, backfills legacy IndexedDB audio (`tts/<hash>.mp3`) when missing from R2, and server `KV-HIT` paths backfill `VRIND_R2` via `waitUntil`.
