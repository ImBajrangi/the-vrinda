---
description: Strictly protect low-quota metered external APIs (Gnani Vachana TTS, LLMs, paid speech/image models) from accidental testing burn, redundant metadata, or un-cached repeat calls.
---

# External API & Token Conservation Standard

1. **Zero Metered Calls in Tests & Verification**:
   - **Never** invoke metered upstream APIs (`api.vachana.ai`, paid TTS/LLM/generation endpoints) during unit tests, Playwright smoke checks, CI runs, or manual curl probing.
   - Always test client logic, caching, button locks, and validation guards using `page.route()` mocks, local fixture buffers (`>= 128` bytes), and `400`/`403` schema checks without hitting billed synthesis endpoints.

2. **Mandatory Main-Text Extraction & Character Caps**:
   - Strip all non-essential UI chrome, repeated titles, ceremony headings (`॥ श्री नित्य निकुञ्ज रस वाणी ॥`), verse numbering markers, Roman transliterations, translations, and trailing author/grantha attribution citations before calling TTS (`extractMainSpeakableVerseText` in `src/utils/gnaniTtsHelper.ts`).
   - Always enforce a hard per-request character ceiling (`MAX_GNANI_TTS_CHARS = 850` cleanly truncated at sentence/danda boundaries) and never call metered APIs on unhydrated stub records.

3. **3-Tier Deterministic Deduplication & Caching**:
   - Prefer $0 static CDN recordings first (e.g., `/audio/hit-chaurasi/SHCJ*.mp3`) whenever available.
   - For all dynamic synthesis, cache binary audio deterministically by SHA-256 content hash across **Client Memory (`Map`) -> Persistent IndexedDB (`idb-keyval` `Uint8Array`) -> Cloudflare Edge POP Cache + Global Cloudflare KV (`TTS_CACHE`)**, ensuring every unique verse consumes upstream tokens **at most once globally**.

4. **Strict On-Demand Trigger & Origin Protection**:
   - Never prefetch, preload, hover-synthesize, or autoplay metered TTS endpoints. Trigger `/api/tts` strictly on explicit user playback clicks.
   - Reject untrusted cross-origin callers (`403`) and fall back gracefully to `$0` browser `window.speechSynthesis` on upstream quota exhaustion (`402`/`403`/`429`).
