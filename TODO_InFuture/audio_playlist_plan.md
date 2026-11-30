# Vrindopnisad Musical Audio ("Sur"), Playlist & Synchronized Lyrics / Video Theater — Implementation Plan

> [!IMPORTANT]
> This plan builds **incrementally** on Vrindopnisad 2.0's live `$0` static CDN audio architecture (`public/audio/hit-chaurasi/SHCJ1..84.mp3`), [sacredAudioEngine.ts](file:///Users/sakhi/code/vrindopnisad/src/utils/sacredAudioEngine.ts), and [FloatingAudioPlayer.tsx](file:///Users/sakhi/code/vrindopnisad/src/components/player/FloatingAudioPlayer.tsx) without regressing initial bundle size (`<= 200 kB`), SEO routes, or low-end phone 60fps smoothness. **Please review & share your first playlist/links + `.srt`/lyrics batch to begin execution.**

---

## Pre-Plan Baseline Completed (Verified Today)
- **URL Indexing Submitted Live:**
  - **IndexNow:** `49,414` URLs submitted (`12,413` on `bhav.vrindopnishad.in` + `37,001` on `path.vrindopnishad.in`) — HTTP `200 OK/Accepted`.
  - **Google WebSub Hub:** Both `bhav.vrindopnishad.in/feed.xml` and `path.vrindopnishad.in/feed.xml` pinged (`HTTP 204`).
  - **Google Indexing API:** `94/94` cornerstone URLs queued directly for Googlebot (`HTTP 200 OK`).
- **Build, Edge Redirects, Graphify & Vault:** `tsc -b`, `vite build`, SSR, `10/10` SEO SSR Gates, `graphify update .` (`2,979` nodes, `4,626` edges), and Obsidian Second Brain synced.

---

## Architecture Overview: 4-Layer Sacred Musical System

### 1. Musical "Sur" & Multi-Category Playlist Data Model
Currently only Shri Hit Chaurasi (`1..84`) has static MP3 files (`resolvePadAudioSrc()` in [chaurasiAudio.ts](file:///Users/sakhi/code/vrindopnisad/src/utils/chaurasiAudio.ts)); other padas fall back to Gnani TTS / browser Web Speech. We will upgrade the data layer to treat **musical vocal tracks ("Sur")** as first-class citizens across all genres (*Bhav*, *Bhajan*, *Keertan*, *Padavali*, *Stotra/Aarti*, *Satsang*):

- **New Schema (`src/types/audioPlaylist.ts`)**:
  - `AudioCategory`: `'chaurasi' | 'bhav' | 'bhajan' | 'keertan' | 'padavali' | 'aarti' | 'satsang'`
  - `SacredPlaylist`: `{ id, slug, titleDevanagari, titleEnglish, category, coverWebp, description, curator, trackCount, totalDurationSec, isFeatured }`
  - `SacredAudioTrack`:
    - `id`, `slug`, `playlistId`, `trackNumber`, `category`
    - `titleDevanagari`, `titleEnglish`, `singer` (गायक/संत), `raga`, `taal`, `durationSec`
    - `audioUrl` (Cloudflare Pages static `/audio/<playlist>/<slug>.mp3` or `.opus`, OR Cloudflare R2 CDN URL for larger/high-count sets)
    - `externalUrl?` (canonical YouTube / archival source reference when applicable)
    - `videoUrl?` (optional MP4/WebM visual loop or Cloudflare Stream/R2 link)
    - `darshanVisuals`: array of curated full-res WebP plate IDs (reusing `NITYA_DARSHAN_PLATES` in [darshanPlates.ts](file:///Users/sakhi/code/vrindopnisad/src/utils/darshanPlates.ts))
    - `srtUrl?` / `lyricsJsonUrl?` (`/data/audio/lyrics/<playlist>/<track>.json` lazy-fetched only when that track plays!)
    - `linkedPadId?` (optional bridge to an existing `SacredPad` so "Read Full Pad / भावार्थ" opens the matching scripture view in 1 tap)
- **Lightweight Static Catalogs (`$0` CDN)**:
  - `public/data/audio/playlists.json` (tiny manifest loaded only when Audio Hub / Player opens — **0 KB added to initial `/` bundle!**)
  - `public/data/audio/lyrics/<track-id>.json` (per-track pre-parsed cues, ~`2–8 KB` gzip each, cached L1 Memory + L2 IndexedDB via `idb-keyval`).

---

### 2. Automated Playlist, Audio, Artwork & SRT Ingestion Pipeline
Designed so you can drop any playlist/links + `.srt`/`.vtt`/`.lrc`/text lyrics and run one repeatable script (`scripts/ingest-audio-playlist.mjs`):

1. **Multi-Format Subtitle & Lyrics Parser (`src/utils/srtParser.ts` + CLI parity)**:
   - Supports standard `.srt` (`00:01:12,450 --> 00:01:17,200`), WebVTT (`.vtt`), `.lrc` (`[01:12.45]Line`), and un-timed verse blocks (auto-distributed smoothly over track duration until manual/STT timestamps arrive).
   - Strips YouTube artifacts (`[Music]`, duplicate lines, HTML tags, BOM), normalizes Devanagari punctuation (`।` / `॥`), optionally groups simultaneous *Devanagari + Meaning/Transliteration* dual lines into a single cue card.
   - Outputs deterministic JSON cues: `Array<{ i: number; s: number; e: number; t: string; tr?: string; m?: string }>` (`s`/`e` in milliseconds for zero-float jitter).
2. **Audio & Visual Optimization Rules**:
   - Enforces Cloudflare Pages per-file limit (`< 25 MiB`) and total asset budget (`<< 20,000` files); compresses audio to normalized `-14 LUFS` `96–128 kbps` MP3/AAC (cross-browser iOS Safari + Android Chrome safe) and recommends R2 bucket offload only if raw catalog exceeds ~100 tracks or video files exceed Pages limits.
   - Converts all playlist/track covers cleanly to **WebP** (`thumb` 240px + `full` 1200px) — strictly honoring our WebP-only image rule.
3. **Musical "Sur" Optional Background Tanpura (`src/utils/tanpuraDrone.ts`)**:
   - Optional Web Audio API gentle Tanpura/Shruti backdrop toggle (Sa-Pa / Sa-Ma, 1 loopable tiny seamless MP3/Opus buffer with fade-in/out gain node) when listening to **Padavali** or doing **Dhyana / Mantra Japa**, giving a warm live *Sur* atmosphere even on spoken/chanted verses!

---

### 3. Synchronized Kinetic Lyrics & Visual "Video" Theater UI
All new UI designs will first be prototyped/validated in Stitch (per workspace rule) and strictly follow [ui-design-standards.md](file:///Users/sakhi/code/vrindopnisad/.agents/rules/ui-design-standards.md): **zero `backdrop-blur-*`**, pure Warm Porcelain (`#FFFDF9` / `#FAF8F4`) & solid dark sanctuary theater (`#120D08`), concentric nested border-radii (`R_inner = R_outer - padding`), **zero hover `translateY`/`scale`**, and **`useSlidingIndicator` animated active pill** for category tabs.

#### A. Upgraded [sacredAudioEngine.ts](file:///Users/sakhi/code/vrindopnisad/src/utils/sacredAudioEngine.ts)
- Extend `AudioEngineSnapshot` with `trackMeta` (category, singer, raga, playlistId, `lyricsUrl`, `videoUrl`), `volume`, and `tanpuraEnabled`.
- Add **`60fps` lightweight playback clock subscription** (`subscribeAudioTimeFrame`) active **only while Lyric/Video Theater is open** so `FloatingAudioPlayer` and main React trees never re-render 60 times/sec — only the active lyric cue index updates cleanly via binary search ($O(\log N)$).
- Preserve existing `playPadNow`, synchronous tap-frame iOS unlock, L1/L2 IndexedDB cache, and `$0` Gnani token protection (pre-recorded musical audio never hits `/api/tts`).

#### B. Upgraded [FloatingAudioPlayer.tsx](file:///Users/sakhi/code/vrindopnisad/src/components/player/FloatingAudioPlayer.tsx)
- **Playlist & Category Switcher Bar**: Sliding pill tabs powered by `useSlidingIndicator` — `चौरासी (84)` · `भाव` · `भजन` · `कीर्तन` · `पदावली` · `आरती`.
- **Single-Line Live Lyric Preview**: Inside the compact floating bar / expanded sheet header, display the *currently singing line* synced in real time with tap-to-open Full Theater Mode.
- **Loading & Lock States**: Every track tap / playlist switch renders an immediate contrast-aware inline spinner + `aria-busy="true"` + double-tap lock inside `try/finally`.

#### C. New Component: **Full-Screen Rasa-Lyric & Video Scroll Theater** (`src/components/player/RasaLyricTheaterModal.tsx`, lazy-loaded)
Transforms every playlist track into a smooth, video-like immersive listening experience across low-end and high-end phones:
- **Dual Visual Modes (Sliding Segmented Switcher)**:
  1. **भाव-चलचित्र (Kinetic Darshan + Scrolling Lyrics — Video Experience without Heavy MP4 Bandwidth):** Slow GPU-composited (`transform: translate3d/scale` + `opacity` crossfade only) Nikunj/Mandir WebP darshan frames synced to subtle audio progress + smooth multi-line Devanagari lyric scroll. Optional inline `<video playsInline muted loop>` when a track explicitly provides an MP4/WebM `videoUrl`.
  2. **गीत-पट (Focused Lyric Scroll / Reader Mode):** High-contrast serif typography, clean center-weighted active line (`bg-[#FEF08A]/18` or warm gold highlight `#FEF08A` on `#120D08`), dimmed upcoming/previous stanzas, optional Hindi Bhavarth / English transliteration toggle, and smooth auto-centering (`scrollTo` or GPU `translateY` virtualized stack).
- **Interactive Controls**:
  - **Tap any lyric line** → seeks audio immediately to that exact millisecond cue (`seekAudioNow(cue.s / 1000)`).
  - **Manual Scroll Gracefully Pauses Auto-Scroll** → shows a crisp floating capsule **"लिरिक्स सिंक पर लौटें (Re-sync)"** instead of fighting the user's finger.
  - **0ms Material 3 Flex-Split Scrubber**, Next/Prev track, Repeat (`Queue` / `One`), Bookmark, & **1-Tap Switch to Linked Grantha/Pad**.
  - **Audio-Reactive Subtle Motion**: Uses lightweight CSS/rAF bar visualizer (never canvas particle storms on low-spec mode; respects `UserPreferences.isLowSpecMode`).

#### D. Optional Phase 4 — Standalone Shareable Video Export (9:16 Reels / 16:9 YouTube)
Using the installed **HyperFrames** pipeline (`/hyperframes` + same playlist `track.json` + `.srt` cue JSON + WebP darshan plates), we can also batch-render offline MP4 videos with baked-in animated Devanagari calligraphy scroll if you need downloadable videos for Instagram/YouTube!

---

## SEO & Discovery Integration
- Add dedicated SSR-friendly Audio Hub route (`/sangeet` / `/bhajan` or playlist hub on `bhav.vrindopnishad.in`, plus per-track URLs `/bhajan/<slug>` with `MusicRecording` / `AudioObject` JSON-LD + full synced lyrics text rendered cleanly in SSR HTML for rich search snippets).
- Update `scripts/generate-sitemap.js` & `scripts/build-search-index.mjs` so every bhajan/bhav/keertan track and its lyrics are searchable via Spotlight Search (`⌘K`).

---

## Verification & Deep Testing Plan (Before Shipping)
1. **TypeScript & Bundle Budget Gate:** `npx tsc -b`, `npm run build`, verify `index-*.js <= 200 kB` (lazy-load Theater & Playlist chunks cleanly).
2. **Real Media & SRT Integrity Script:** Automated check verifying every playlist entry resolves HTTP `200`, `Content-Type: audio/*` or `video/*`, `< 25 MiB`, valid WebP artwork, monotonically increasing `.srt` cue timestamps with zero overlaps/NaN.
3. **10-Gate SEO & Edge Redirect Audit:** `npm run test` (`test-seo-ssr.js`) ensuring zero regressions on all `49,414` existing URLs.
4. **Playwright E2E Cross-Viewport Audio/Lyrics Sync Test (Desktop `1440×900` + Mobile `390×844`):**
   - Switch playlist categories via sliding pill indicator (`भाव`, `भजन`, `कीर्तन`, `चौरासी`).
   - Load real MP3 + `.srt` track, seek to known timestamp, assert active lyric cue updates cleanly to exact line & centers without layout jump.
   - Tap a future lyric line and verify `audio.currentTime` seeks accurately.
   - Manual scroll away → verify "Re-sync" pill appears → click Re-sync → returns to active cue cleanly.
   - Verify `0` console/page errors, `0` `backdrop-filter: blur`, and smooth GPU-only frame behavior.
5. **Deploy & Index:** Direct Wrangler CLI deploy (`npx wrangler pages deploy dist --project-name the-vrinda --branch main --commit-dirty=true`) + IndexNow + `graphify update .` + Obsidian Second Brain update.

---

> [!NOTE]
> **What I need from you when you approve this plan:**
> 1. Do you want playlists/tracks hosted directly in the repo (`/public/audio/...` when total stays compact) OR on Cloudflare R2 (`media.vrindopnishad.in`) if there are many large audio/video files?
> 2. Confirm if the floating player + Full-Screen Rasa-Lyric Theater + dedicated `/bhajan/<slug>` SEO pages match your vision — then drop your playlist links, audio/video files, and `.srt`/lyrics batch and we'll execute step-by-step!
