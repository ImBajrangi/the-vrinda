---
description: Enforce scientific honesty, evidence labeling, zero medical claims, and safe audio defaults across all Vrindopnishad music and sound features.
---

# Vrindopnishad Audio & Music Science Guardrails

1. **Mandatory Evidence Classification**:
   - Every audio, music, pacing, or acoustic feature must be registered in `docs/evidence.md` and `src/audio/evidenceRegistry.ts` with one of three exact tags: `RESEARCH-SUPPORTED`, `TRADITIONAL`, or `EXPERIMENTAL`.
   - Every UI surface exposing these features must display the corresponding honest tag.

2. **Zero Medical or Healing Claims**:
   - Never use `treats`, `cures`, `heals`, `medical therapy`, `prevents disease`, `fixes insomnia`, or `boosts IQ` in any UI copy, metadata, or docs.
   - Use honest, non-clinical phrasing such as `"may help you relax or focus"` or `"a relaxation practice"`.

3. **Reading Mode Purity & Silence-First Default**:
   - Reading mode MUST default to **silence** (`musicEnabled: false`).
   - Reading mode MUST reject tracks with lyrics (`hasLyrics: true`), rhythmic pulse (`hasRhythmicPulse: true`), `arousalScore > 0.35`, `predictabilityScore < 0.70`, or `soundProfile === 'devotional_uplift'`.

4. **Speech Clarity & Ducking Floors**:
   - Narration-under-music ducking must compute from ITU-R BS.1770 LUFS: default `>= 15 LU`, hard clamp `>= 10 LU` unless explicitly overridden, and WCAG 1.4.7 **Clear Voice** mode `>= 20 dB`.
   - Narration timing (`sacredAudioEngine.ts`) is the single source of truth; music must never alter active bar or stanza focus.

5. **Experimental Features & Bundle Safety**:
   - All `EXPERIMENTAL` features (Binaural Beats Lab, local Biometric Adaptation, Adaptive Stems, Sleep fade) must stay **off by default**, require explicit opt-in, and remain dynamically imported (`import(...)`) so initial preloaded gzip stays `<= 160 KB` and main entry `<= 220 kB`.
   - Every A/B experiment MUST include a `silence_control` arm and automated guardrail stop thresholds.
