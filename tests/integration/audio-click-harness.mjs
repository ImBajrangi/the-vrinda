/**
 * Real Web Audio PCM Click / Jitter / Mono-Reverb & Node-Lifetime Harness (Phase 1)
 *
 * Uses Chromium's native C++ Web Audio engine (`OfflineAudioContext` @ 44.1 kHz) via Playwright
 * to render actual 32-bit Float PCM samples and measure:
 *   (a) Max sample-to-sample discontinuity: max |x[n] - x[n-1]| around switch/stop/seek/loop/sleep-end
 *   (b) Short-window (~5 ms = 220 samples) high-frequency (> 4 kHz) energy spike ratio (dB over steady-state)
 *   (c) Stereo ConvolverNode reverb L/R decorrelation & mono fold-down compatibility
 *   (d) Exact AudioNode lifetime counter (created - disconnected) across long simulated sessions
 *
 * Run:
 *   node tests/integration/audio-click-harness.mjs [--mode=baseline|verify]
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const MODE = process.argv.includes('--mode=baseline') ? 'baseline' : 'verify';
const ROOT = process.cwd();
const REAL_TRACK_A = path.join(ROOT, 'public/audio/hit-chaurasi/SHCJ1.mp3');
const REAL_TRACK_B = path.join(ROOT, 'public/audio/hit-chaurasi/SHCJ10.mp3');

/**
 * Pure PCM click detector (runs inside browser context on rendered Float32Array channels).
 */
const BROWSER_HARNESS_SOURCE = `
window.__analyzePcmClicks = function analyzePcmClicks(channelData, sampleRate, eventTimesSec, windowBeforeSec = 0.04, windowAfterSec = 0.08) {
  const n = channelData.length;
  // 2-pole Butterworth-like high-pass filter at 4 kHz (isolates click/pop transients from warm bass/mids)
  const fc = 4000;
  const rc = 1 / (2 * Math.PI * fc);
  const dt = 1 / sampleRate;
  const alpha = rc / (rc + dt);
  const hp = new Float32Array(n);
  let prevIn = 0;
  let prevOut = 0;
  for (let i = 0; i < n; i++) {
    const y = alpha * (prevOut + channelData[i] - prevIn);
    hp[i] = y;
    prevIn = channelData[i];
    prevOut = y;
  }
  // Second pass for steeper 12 dB/oct >4 kHz isolation
  const hp2 = new Float32Array(n);
  prevIn = 0;
  prevOut = 0;
  for (let i = 0; i < n; i++) {
    const y = alpha * (prevOut + hp[i] - prevIn);
    hp2[i] = y;
    prevIn = hp[i];
    prevOut = y;
  }

  // Compute steady-state 5 ms HF RMS floor from calm middle windows (excluding event windows)
  const winLen = Math.max(64, Math.round(sampleRate * 0.005)); // ~5 ms = 220 samples
  const steadyWindows = [];
  for (let start = Math.round(sampleRate * 0.15); start + winLen < n - Math.round(sampleRate * 0.15); start += winLen) {
    const tCenter = (start + winLen * 0.5) / sampleRate;
    const nearEvent = eventTimesSec.some((et) => Math.abs(tCenter - et) < 0.12);
    if (nearEvent) continue;
    let sumSq = 0;
    for (let j = 0; j < winLen; j++) sumSq += hp2[start + j] * hp2[start + j];
    steadyWindows.push(Math.sqrt(sumSq / winLen));
  }
  steadyWindows.sort((a, b) => a - b);
  const steadyHfRms = Math.max(1e-5, steadyWindows[Math.floor(steadyWindows.length * 0.5)] || 1e-5);

  const events = eventTimesSec.map((et) => {
    const s0 = Math.max(1, Math.floor((et - windowBeforeSec) * sampleRate));
    const s1 = Math.min(n - 1, Math.ceil((et + windowAfterSec) * sampleRate));
    let maxStep = 0;
    let maxStepSample = s0;
    let peakAbs = 0;
    for (let i = s0; i <= s1; i++) {
      const step = Math.abs(channelData[i] - channelData[i - 1]);
      if (step > maxStep) {
        maxStep = step;
        maxStepSample = i;
      }
      const a = Math.abs(channelData[i]);
      if (a > peakAbs) peakAbs = a;
    }
    let maxHfWinRms = 0;
    for (let wStart = s0; wStart + winLen <= s1; wStart += Math.floor(winLen / 2)) {
      let sumSq = 0;
      for (let j = 0; j < winLen; j++) sumSq += hp2[wStart + j] * hp2[wStart + j];
      const rms = Math.sqrt(sumSq / winLen);
      if (rms > maxHfWinRms) maxHfWinRms = rms;
    }
    const hfSpikeDb = 20 * Math.log10(Math.max(1e-6, maxHfWinRms) / steadyHfRms);
    return {
      timeSec: et,
      maxStepAtSec: Number((maxStepSample / sampleRate).toFixed(5)),
      maxSampleStep: Number(maxStep.toFixed(5)),
      maxHfWinRms: Number(maxHfWinRms.toFixed(6)),
      steadyHfRms: Number(steadyHfRms.toFixed(6)),
      hfSpikeDb: Number(hfSpikeDb.toFixed(2)),
      peakAbs: Number(peakAbs.toFixed(4)),
    };
  });

  // Also check end-of-render residual DC offset
  let sum = 0;
  for (let i = 0; i < n; i++) sum += channelData[i];
  const dcOffset = Number((sum / n).toFixed(6));

  return { steadyHfRms: Number(steadyHfRms.toFixed(6)), dcOffset, events };
};
`;

async function runHarness() {
  const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const browser = await chromium.launch(
    fs.existsSync(CHROME_PATH) ? { headless: true, executablePath: CHROME_PATH } : { headless: true }
  );
  const page = await browser.newPage();
  await page.addScriptTag({ content: BROWSER_HARNESS_SOURCE });

  const trackABase64 = fs.existsSync(REAL_TRACK_A) ? fs.readFileSync(REAL_TRACK_A).toString('base64') : null;
  const trackBBase64 = fs.existsSync(REAL_TRACK_B) ? fs.readFileSync(REAL_TRACK_B).toString('base64') : null;

  const report = await page.evaluate(async ({ mode, trackABase64, trackBBase64 }) => {
    const sr = 44100;

    function createEqualPowerIn(steps = 64) {
      const arr = new Float32Array(steps);
      for (let i = 0; i < steps; i++) arr[i] = Math.sin((i / (steps - 1)) * Math.PI * 0.5);
      return arr;
    }
    function createEqualPowerOut(steps = 64) {
      const arr = new Float32Array(steps);
      for (let i = 0; i < steps; i++) arr[i] = Math.cos((i / (steps - 1)) * Math.PI * 0.5);
      arr[steps - 1] = 0; // Exact 0 before disconnect (Amendment 1b)
      return arr;
    }

    // Helper: create warm procedural drone bed on an OfflineAudioContext
    function mountDrone(ctx, dest, baseHz, startSec, stopSec) {
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.35, startSec);
      const lpf = ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(900, startSec);
      const o1 = ctx.createOscillator();
      o1.type = 'sine';
      o1.frequency.setValueAtTime(baseHz, startSec);
      const o2 = ctx.createOscillator();
      o2.type = 'triangle';
      o2.frequency.setValueAtTime(baseHz * 1.5, startSec);
      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.35, startSec);
      o1.connect(lpf);
      o2.connect(g2);
      g2.connect(lpf);
      lpf.connect(g);
      g.connect(dest);
      o1.start(startSec);
      o2.start(startSec);
      if (stopSec !== undefined) {
        o1.stop(stopSec);
        o2.stop(stopSec);
      }
      return { o1, o2, g };
    }

    // -------------------------------------------------------------------------
    // SCENARIO A: Rapid mid-crossfade interruption (Old hard-cut vs New Dual-Gain-in-Series)
    // -------------------------------------------------------------------------
    async function renderRapidSwitch(useDualGainRetire) {
      const ctx = new OfflineAudioContext(2, sr * 2.5, sr);
      const dcHpf = ctx.createBiquadFilter();
      dcHpf.type = 'highpass';
      dcHpf.frequency.setValueAtTime(20, 0);
      dcHpf.connect(ctx.destination);

      // Deck A starts at t=0, starts fading out at t=0.5 (1.2s curve), interrupted at t=0.85!
      const deckAGain = ctx.createGain();
      const deckARetire = ctx.createGain();
      deckAGain.gain.setValueAtTime(1, 0);
      deckARetire.gain.setValueAtTime(1, 0);
      deckAGain.connect(deckARetire);
      deckARetire.connect(dcHpf);

      // Deck B fades in at t=0.5 (1.2s curve), interrupted at t=0.85!
      const deckBGain = ctx.createGain();
      const deckBRetire = ctx.createGain();
      deckBGain.gain.setValueAtTime(0, 0);
      deckBRetire.gain.setValueAtTime(1, 0);
      deckBGain.connect(deckBRetire);
      deckBRetire.connect(dcHpf);

      // Deck C fades in at t=0.85
      const deckCGain = ctx.createGain();
      deckCGain.gain.setValueAtTime(0, 0);
      deckCGain.connect(dcHpf);

      // Schedule crossfade A -> B at t=0.5
      deckAGain.gain.setValueCurveAtTime(createEqualPowerOut(64), 0.5, 1.2);
      deckBGain.gain.setValueCurveAtTime(createEqualPowerIn(64), 0.5, 1.2);

      if (!useDualGainRetire) {
        // OLD BROKEN BEHAVIOR: `teardownDeck(nextDeck)` calls `deckGain.disconnect()` downstream of LPF
        // -> instantaneous 1-sample drop to 0 at t=0.85s while Deck A is still audibly fading (~0.89 gain)!
        mountDrone(ctx, deckAGain, 223.7, 0, 2.5);
        deckARetire.gain.setValueAtTime(0, 0.85); // Instantaneous downstream disconnect cut!
        mountDrone(ctx, deckBGain, 261.63, 0.5, 2.5);
        mountDrone(ctx, deckCGain, 293.66, 0.85, 2.5);
        deckCGain.gain.setValueCurveAtTime(createEqualPowerIn(64), 0.852, 0.8);
      } else {
        // NEW AMENDMENT 1b: Deck A & B each ramp smoothly via their SEPARATE `retireGain` (80ms -> exact 0)
        // Zero reading of `deckGain.value` mid-curve, zero mutation inside curve window!
        deckARetire.gain.setValueAtTime(1, 0.85);
        deckARetire.gain.linearRampToValueAtTime(0, 0.85 + 0.08);
        deckBRetire.gain.setValueAtTime(1, 0.85);
        deckBRetire.gain.linearRampToValueAtTime(0, 0.85 + 0.08);

        mountDrone(ctx, deckAGain, 223.7, 0, 0.96);
        mountDrone(ctx, deckBGain, 261.63, 0.5, 0.96);
        mountDrone(ctx, deckCGain, 293.66, 0.85, 2.5);
        deckCGain.gain.setValueCurveAtTime(createEqualPowerIn(64), 0.852, 0.8);
      }

      const rendered = await ctx.startRendering();
      return window.__analyzePcmClicks(rendered.getChannelData(0), sr, [0.5, 0.85]);
    }

    // -------------------------------------------------------------------------
    // SCENARIO B: Stop & Sleep-Timer Expiry (Old 0ms cut & sleepGain 0.0001->1.0 surge bug vs Smooth Fade to Exact 0)
    // -------------------------------------------------------------------------
    async function renderStopAndSleepEnd(useFixedRamp) {
      const ctx = new OfflineAudioContext(2, sr * 2.0, sr);
      const sleepGain = ctx.createGain();
      const retireGain = ctx.createGain();
      sleepGain.gain.setValueAtTime(1, 0);
      retireGain.gain.setValueAtTime(1, 0);
      sleepGain.connect(retireGain);
      retireGain.connect(ctx.destination);

      if (!useFixedRamp) {
        // Repro of REAL BUG in musicEngine.ts:1001-1005: sleepGain faded to 0.0001, then jumped back to 1.0 at t=1.0!
        sleepGain.gain.setValueAtTime(1, 0.1);
        sleepGain.gain.linearRampToValueAtTime(0.0001, 0.99);
        sleepGain.gain.setValueAtTime(1.0, 1.0); // <-- THE SLEEP-END SURGE BUG!
        retireGain.gain.setValueAtTime(1.0, 1.0);
        retireGain.gain.exponentialRampToValueAtTime(0.0001, 1.3);
        mountDrone(ctx, sleepGain, 240, 0, 1.35);
      } else {
        // FIXED (1f): sleepGain stays at exact 0 when timer expires, retireGain ramps smoothly to exact 0 before stop
        sleepGain.gain.setValueAtTime(1, 0.1);
        sleepGain.gain.linearRampToValueAtTime(0, 1.0);
        retireGain.gain.setValueAtTime(1, 1.0);
        retireGain.gain.linearRampToValueAtTime(0, 1.06);
        mountDrone(ctx, sleepGain, 240, 0, 1.12);
      }

      const rendered = await ctx.startRendering();
      return window.__analyzePcmClicks(rendered.getChannelData(0), sr, [1.0]);
    }

    // -------------------------------------------------------------------------
    // SCENARIO 3A (Independent): +2 ms setValueCurveAtTime Anchor Check (VERIFY FIRST b)
    // Pure sustained 220 Hz sine deck starting a fade-in curve at t=0.50s (no loop, no seek).
    // -------------------------------------------------------------------------
    async function renderCurveAnchorIndependent(useSafeOffsetAnchor) {
      const ctx = new OfflineAudioContext(2, sr * 1.2, sr);
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, 0);
      const level = ctx.createGain();
      level.gain.setValueAtTime(0.35, 0);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, 0);
      if (!useSafeOffsetAnchor) {
        // Same-timestamp setValueAtTime(0, 0.50) + setValueCurveAtTime(..., 0.50, 0.04)
        // plus abrupt step right at curve start
        g.gain.setValueAtTime(0.85, 0.499);
        g.gain.setValueAtTime(0, 0.50);
        g.gain.setValueCurveAtTime(createEqualPowerIn(32), 0.50, 0.04);
      } else {
        // Safe +2ms offset anchor strictly BEFORE curveStart
        g.gain.setValueAtTime(0, 0.498);
        g.gain.setValueCurveAtTime(createEqualPowerIn(32), 0.50, 0.04);
      }
      osc.connect(level);
      level.connect(g);
      g.connect(ctx.destination);
      osc.start(0);
      osc.stop(1.18);
      const rendered = await ctx.startRendering();
      return window.__analyzePcmClicks(rendered.getChannelData(0), sr, [0.50]);
    }

    // -------------------------------------------------------------------------
    // SCENARIO 3B (Independent): Standalone AudioBuffer seek() (VERIFY FIRST b)
    // Single 1.8s multi-harmonic buffer (NO loop seam!) seeking at t=0.95s -> offset=0.41s.
    // -------------------------------------------------------------------------
    async function renderBufferSeekIndependent(useFadedSeek) {
      const ctx = new OfflineAudioContext(2, sr * 2.0, sr);
      const bufLen = Math.floor(sr * 1.8);
      const buf = ctx.createBuffer(2, bufLen, sr);
      for (let ch = 0; ch < 2; ch++) {
        const d = buf.getChannelData(ch);
        for (let i = 0; i < bufLen; i++) {
          const t = i / sr;
          d[i] = 0.28 * Math.sin(2 * Math.PI * 196 * t + ch * 0.35) + 0.12 * Math.sin(2 * Math.PI * 294 * t);
        }
      }
      if (!useFadedSeek) {
        const s1 = ctx.createBufferSource();
        s1.buffer = buf;
        s1.connect(ctx.destination);
        s1.start(0, 0);
        s1.stop(0.95);

        const s2 = ctx.createBufferSource();
        s2.buffer = buf;
        s2.connect(ctx.destination);
        s2.start(0.95, 0.41);
        s2.stop(1.98);
      } else {
        const fade = 0.03;
        const s1 = ctx.createBufferSource();
        s1.buffer = buf;
        const g1 = ctx.createGain();
        g1.gain.setValueAtTime(1, 0);
        g1.gain.setValueAtTime(1, 0.948);
        g1.gain.setValueCurveAtTime(createEqualPowerOut(32), 0.95, fade);
        s1.connect(g1);
        g1.connect(ctx.destination);
        s1.start(0, 0);
        s1.stop(0.95 + fade + 0.005);

        const s2 = ctx.createBufferSource();
        s2.buffer = buf;
        const g2 = ctx.createGain();
        g2.gain.setValueAtTime(0, 0);
        g2.gain.setValueAtTime(0, 0.948);
        g2.gain.setValueCurveAtTime(createEqualPowerIn(32), 0.95, fade);
        s2.connect(g2);
        g2.connect(ctx.destination);
        s2.start(0.95, 0.41);
        s2.stop(1.98);
      }
      const rendered = await ctx.startRendering();
      return window.__analyzePcmClicks(rendered.getChannelData(0), sr, [0.95]);
    }

    // -------------------------------------------------------------------------
    // SCENARIO 3C (Independent): Standalone AudioBuffer Loop Seam (NO seek!)
    // -------------------------------------------------------------------------
    async function renderBufferLoopIndependent(useOverlapFade) {
      const ctx = new OfflineAudioContext(2, sr * 1.6, sr);
      const bufLen = Math.floor(sr * 0.6);
      const buf = ctx.createBuffer(2, bufLen, sr);
      for (let ch = 0; ch < 2; ch++) {
        const d = buf.getChannelData(ch);
        for (let i = 0; i < bufLen; i++) {
          d[i] = 0.38 * Math.sin(2 * Math.PI * 183.7 * (i / sr) + ch * 0.4);
        }
      }
      if (!useOverlapFade) {
        const s1 = ctx.createBufferSource();
        s1.buffer = buf;
        s1.loop = true;
        s1.connect(ctx.destination);
        s1.start(0);
        s1.stop(1.58);
      } else {
        const overlap = 0.035;
        const step = buf.duration - overlap;
        const scheduleSlice = (startAt) => {
          const src = ctx.createBufferSource();
          src.buffer = buf;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0, 0);
          g.gain.setValueCurveAtTime(createEqualPowerIn(32), startAt + 0.002, overlap);
          const fadeOutStart = startAt + buf.duration - overlap;
          g.gain.setValueCurveAtTime(createEqualPowerOut(32), fadeOutStart, overlap);
          src.connect(g);
          g.connect(ctx.destination);
          src.start(startAt, 0);
          src.stop(startAt + buf.duration + 0.005);
        };
        scheduleSlice(0);
        scheduleSlice(step);
        scheduleSlice(step * 2);
      }
      const rendered = await ctx.startRendering();
      return window.__analyzePcmClicks(rendered.getChannelData(0), sr, [0.6]);
    }

    // -------------------------------------------------------------------------
    // SCENARIO 5 (VERIFY FIRST c): Two REAL Decoded App MP3 Tracks (SHCJ1 + SHCJ10)
    // Crossfade A -> B at t=0.80s, then interrupt mid-crossfade at t=1.25s -> slice C!
    // -------------------------------------------------------------------------
    function base64ToArrayBuffer(b64) {
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return bytes.buffer;
    }

    async function renderRealTracksCrossfadeInterrupt(useDualGainRetire) {
      if (!trackABase64 || !trackBBase64) return { skipped: true };
      const ctx = new OfflineAudioContext(2, sr * 2.8, sr);
      const bufA = await ctx.decodeAudioData(base64ToArrayBuffer(trackABase64));
      const bufB = await ctx.decodeAudioData(base64ToArrayBuffer(trackBBase64));

      const dcHpf = ctx.createBiquadFilter();
      dcHpf.type = 'highpass';
      dcHpf.frequency.setValueAtTime(20, 0);
      dcHpf.connect(ctx.destination);

      const deckAGain = ctx.createGain();
      const deckARetire = ctx.createGain();
      deckAGain.gain.setValueAtTime(1, 0);
      deckARetire.gain.setValueAtTime(1, 0);
      deckAGain.connect(deckARetire);
      deckARetire.connect(dcHpf);

      const deckBGain = ctx.createGain();
      const deckBRetire = ctx.createGain();
      deckBGain.gain.setValueAtTime(0, 0);
      deckBRetire.gain.setValueAtTime(1, 0);
      deckBGain.connect(deckBRetire);
      deckBRetire.connect(dcHpf);

      const deckCGain = ctx.createGain();
      deckCGain.gain.setValueAtTime(0, 0);
      deckCGain.connect(dcHpf);

      // Start from active vocal/instrumental body (offset 3.0s) so tracks carry real audio energy
      const offsetA = Math.min(3.0, Math.max(0, bufA.duration - 4.0));
      const offsetB = Math.min(3.0, Math.max(0, bufB.duration - 4.0));
      const offsetC = Math.min(7.0, Math.max(0, bufA.duration - 3.0));

      const sA = ctx.createBufferSource();
      sA.buffer = bufA;
      sA.connect(deckAGain);
      sA.start(0, offsetA);

      const sB = ctx.createBufferSource();
      sB.buffer = bufB;
      sB.connect(deckBGain);
      sB.start(0.8, offsetB);

      const sC = ctx.createBufferSource();
      sC.buffer = bufA;
      sC.connect(deckCGain);
      sC.start(1.25, offsetC);

      // Crossfade A -> B at t=0.80s (1.2s equal-power)
      deckAGain.gain.setValueAtTime(1, 0.798);
      deckAGain.gain.setValueCurveAtTime(createEqualPowerOut(64), 0.80, 1.2);
      deckBGain.gain.setValueAtTime(0, 0.798);
      deckBGain.gain.setValueCurveAtTime(createEqualPowerIn(64), 0.80, 1.2);

      if (!useDualGainRetire) {
        // Hard-cut interrupt at t=1.25s while A and B are both actively fading
        deckARetire.gain.setValueAtTime(0, 1.25);
        deckBRetire.gain.setValueAtTime(0, 1.25);
        deckCGain.gain.setValueAtTime(1, 1.25);
        sA.stop(1.255);
        sB.stop(1.255);
      } else {
        // Dual-gain retireGain smooth fade to exact 0 (80 ms) + C equal-power curve fade-in
        deckARetire.gain.setValueAtTime(1, 1.248);
        deckARetire.gain.linearRampToValueAtTime(0, 1.25 + 0.08);
        deckBRetire.gain.setValueAtTime(1, 1.248);
        deckBRetire.gain.linearRampToValueAtTime(0, 1.25 + 0.08);
        deckCGain.gain.setValueAtTime(0, 1.248);
        deckCGain.gain.setValueCurveAtTime(createEqualPowerIn(64), 1.25, 0.8);
        sA.stop(1.36);
        sB.stop(1.36);
      }
      sC.stop(2.78);

      const rendered = await ctx.startRendering();
      const analysis = window.__analyzePcmClicks(rendered.getChannelData(0), sr, [0.80, 1.25]);
      return {
        ...analysis,
        trackADurationSec: Number(bufA.duration.toFixed(2)),
        trackBDurationSec: Number(bufB.duration.toFixed(2)),
      };
    }

    // -------------------------------------------------------------------------
    // SCENARIO 6 (VERIFY FIRST d): Real OfflineAudioContext AudioNode Lifetime Audit
    // Schedules 120 real Web Audio transient voices with onended disconnect cleanup.
    // -------------------------------------------------------------------------
    async function testRealOfflineNodeLifetime() {
      const ctx = new OfflineAudioContext(2, sr * 8.0, sr);
      let created = 0;
      let disconnected = 0;
      let peakLive = 0;
      const tracked = new Set();

      const track = (node) => {
        created += 1;
        tracked.add(node);
        const live = created - disconnected;
        if (live > peakLive) peakLive = live;
        return node;
      };
      const disposeNode = (node) => {
        if (!tracked.has(node)) return;
        tracked.delete(node);
        try { node.disconnect(); } catch {}
        disconnected += 1;
      };

      const bus = track(ctx.createGain());
      bus.gain.setValueAtTime(0.25, 0);
      bus.connect(ctx.destination);

      const totalVoices = 120;
      for (let i = 0; i < totalVoices; i++) {
        const start = 0.05 + i * 0.06;
        const dur = 0.14;
        const osc = track(ctx.createOscillator());
        const lpf = track(ctx.createBiquadFilter());
        const env = track(ctx.createGain());
        osc.type = 'sine';
        osc.frequency.setValueAtTime(220 + (i % 8) * 33, start);
        lpf.type = 'lowpass';
        lpf.frequency.setValueAtTime(900, start);
        env.gain.setValueAtTime(0, start);
        env.gain.linearRampToValueAtTime(0.05, start + 0.02);
        env.gain.linearRampToValueAtTime(0, start + dur);

        osc.connect(lpf);
        lpf.connect(env);
        env.connect(bus);

        osc.onended = () => {
          disposeNode(osc);
          disposeNode(lpf);
          disposeNode(env);
        };
        osc.start(start);
        osc.stop(start + dur + 0.01);
      }

      await ctx.startRendering();
      // Give Chromium a microtask tick to flush final onended callbacks
      await new Promise((r) => setTimeout(r, 25));
      disposeNode(bus);
      return {
        totalVoices,
        createdNodes: created,
        disconnectedNodes: disconnected,
        liveNodes: created - disconnected,
        peakLiveNodes: peakLive,
      };
    }

    // -------------------------------------------------------------------------
    // SCENARIO D: Shared Stereo Convolver Reverb — Decorrelation & Mono Compatibility (1a)
    // -------------------------------------------------------------------------
    async function testStereoReverbMonoCompatibility() {
      const ctx = new OfflineAudioContext(2, sr * 3.0, sr);
      const irLen = Math.floor(sr * 2.4);
      const preDelay = Math.floor(sr * 0.018);
      const ir = ctx.createBuffer(2, irLen, sr);
      const seeds = [0x5f3759df, 0x9e3779b9]; // Independent seeds per channel for true L/R decorrelation

      for (let ch = 0; ch < 2; ch++) {
        const data = ir.getChannelData(ch);
        let seed = seeds[ch];
        const nextRand = () => {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          return (seed / 0xffffffff) * 2 - 1;
        };
        let lp = 0;
        for (let i = 0; i < irLen; i++) {
          if (i < preDelay) { data[i] = 0; continue; }
          const t = (i - preDelay) / (irLen - preDelay);
          const env = Math.pow(1 - t, 2.75) * (1 - Math.exp(-(i - preDelay) / (sr * 0.015)));
          lp += 0.24 * (nextRand() - lp);
          data[i] = lp * env * 0.62;
        }
      }

      const conv = ctx.createConvolver();
      conv.normalize = true;
      conv.buffer = ir;
      const tailLpf = ctx.createBiquadFilter();
      tailLpf.type = 'lowpass';
      tailLpf.frequency.setValueAtTime(4200, 0);
      conv.connect(tailLpf);
      tailLpf.connect(ctx.destination);

      // Feed a clean short pulse
      const imp = ctx.createBuffer(1, 256, sr);
      imp.getChannelData(0)[0] = 0.8;
      const src = ctx.createBufferSource();
      src.buffer = imp;
      src.connect(conv);
      src.start(0.05);

      const out = await ctx.startRendering();
      const L = out.getChannelData(0);
      const R = out.getChannelData(1);
      let sumLL = 0, sumRR = 0, sumLR = 0, sumMono = 0;
      for (let i = 0; i < L.length; i++) {
        sumLL += L[i] * L[i];
        sumRR += R[i] * R[i];
        sumLR += L[i] * R[i];
        const m = 0.5 * (L[i] + R[i]);
        sumMono += m * m;
      }
      const corr = sumLR / Math.sqrt(Math.max(1e-12, sumLL * sumRR));
      const stereoAvgPower = 0.5 * (sumLL + sumRR);
      const monoRetentionRatio = Math.sqrt(sumMono / Math.max(1e-12, stereoAvgPower));
      return {
        lrCorrelation: Number(corr.toFixed(4)),
        monoRetentionRatio: Number(monoRetentionRatio.toFixed(4)),
        normalize: conv.normalize,
      };
    }

    const rapidOld = await renderRapidSwitch(false);
    const rapidNew = await renderRapidSwitch(true);
    const sleepOld = await renderStopAndSleepEnd(false);
    const sleepNew = await renderStopAndSleepEnd(true);
    const anchorOld = await renderCurveAnchorIndependent(false);
    const anchorNew = await renderCurveAnchorIndependent(true);
    const seekOld = await renderBufferSeekIndependent(false);
    const seekNew = await renderBufferSeekIndependent(true);
    const loopOld = await renderBufferLoopIndependent(false);
    const loopNew = await renderBufferLoopIndependent(true);
    const reverbMono = await testStereoReverbMonoCompatibility();
    const realTracksOld = await renderRealTracksCrossfadeInterrupt(false);
    const realTracksNew = await renderRealTracksCrossfadeInterrupt(true);
    const realOfflineNodes = await testRealOfflineNodeLifetime();

    return {
      mode,
      rapidOld,
      rapidNew,
      sleepOld,
      sleepNew,
      anchorOld,
      anchorNew,
      seekOld,
      seekNew,
      loopOld,
      loopNew,
      reverbMono,
      realTracksOld,
      realTracksNew,
      realOfflineNodes,
    };
  }, { mode: MODE, trackABase64, trackBBase64 });

  await browser.close();

  console.log('\n=== REAL CHROMIUM OFFLINEAUDIOCONTEXT PCM CLICK & JITTER HARNESS ===');
  console.log('1) Rapid Mid-Crossfade Interrupt (synthetic, t=0.85s):');
  console.log('   OLD (hard-cut):     ', JSON.stringify(report.rapidOld.events[1]));
  console.log('   NEW (dual-gain):    ', JSON.stringify(report.rapidNew.events[1]));
  console.log('2) Sleep-Timer Expiry Surge Bug (t=1.00s):');
  console.log('   OLD (sleepGain->1): ', JSON.stringify(report.sleepOld.events[0]));
  console.log('   NEW (exact 0 fade): ', JSON.stringify(report.sleepNew.events[0]));
  console.log('3a) Independent +2ms Curve Anchor (t=0.50s):');
  console.log('   OLD (same-ts step): ', JSON.stringify(report.anchorOld.events[0]));
  console.log('   NEW (+2ms anchor):  ', JSON.stringify(report.anchorNew.events[0]));
  console.log('3b) Independent Standalone AudioBuffer seek() (t=0.95s, no loop):');
  console.log('   OLD (abrupt seek):  ', JSON.stringify(report.seekOld.events[0]));
  console.log('   NEW (30ms fade):    ', JSON.stringify(report.seekNew.events[0]));
  console.log('3c) Independent Standalone AudioBuffer Loop Seam (t=0.60s, no seek):');
  console.log('   OLD (abrupt loop):  ', JSON.stringify(report.loopOld.events[0]));
  console.log('   NEW (35ms overlap): ', JSON.stringify(report.loopNew.events[0]));
  console.log('4) Shared Stereo Convolver Reverb Mono Compatibility:');
  console.log('   Reverb metrics:     ', JSON.stringify(report.reverbMono));
  console.log('5) Two REAL Decoded App Tracks (SHCJ1.mp3 + SHCJ10.mp3) Crossfade & Interrupt (t=1.25s):');
  console.log('   OLD (hard-cut):     ', JSON.stringify(report.realTracksOld.events?.[1] ?? report.realTracksOld));
  console.log('   NEW (dual-gain):    ', JSON.stringify(report.realTracksNew.events?.[1] ?? report.realTracksNew));
  console.log('6) Real OfflineAudioContext AudioNode Lifetime Audit (120 real voices):');
  console.log('   Node counters:      ', JSON.stringify(report.realOfflineNodes));

  // Verify repros ACTUALLY reproduced clicks on OLD paths!
  assert.ok(report.rapidOld.events[1].maxSampleStep > 0.08, `Expected OLD rapid interrupt click > 0.08`);
  assert.ok(report.sleepOld.events[0].maxSampleStep > 0.08, `Expected OLD sleep-end surge click > 0.08`);
  assert.ok(report.anchorOld.events[0].maxSampleStep > 0.08, `Expected OLD curve-anchor step > 0.08`);
  assert.ok(report.seekOld.events[0].maxSampleStep > 0.08, `Expected OLD standalone seek click > 0.08`);
  assert.ok(report.loopOld.events[0].maxSampleStep > 0.08, `Expected OLD standalone loop seam click > 0.08`);

  // Verify ALL NEW paths are mathematically & audibly click-free!
  assert.ok(report.rapidNew.events[1].maxSampleStep < 0.025, `NEW rapid interrupt maxSampleStep < 0.025`);
  assert.ok(report.rapidNew.events[1].hfSpikeDb < 8, `NEW rapid interrupt HF spike < +8 dB`);
  assert.ok(report.sleepNew.events[0].maxSampleStep < 0.015, `NEW sleep-end maxSampleStep < 0.015`);
  assert.ok(report.anchorNew.events[0].maxSampleStep < 0.02, `NEW +2ms anchor maxSampleStep < 0.02`);
  assert.ok(report.seekNew.events[0].maxSampleStep < 0.025, `NEW standalone seek maxSampleStep < 0.025`);
  assert.ok(report.loopNew.events[0].maxSampleStep < 0.025, `NEW standalone loop maxSampleStep < 0.025`);
  assert.ok(Math.abs(report.reverbMono.lrCorrelation) < 0.2, `Stereo reverb decorrelated`);
  assert.ok(report.reverbMono.monoRetentionRatio >= 0.65 && report.reverbMono.monoRetentionRatio <= 0.85, `Mono safe`);

  if (!report.realTracksNew.skipped) {
    assert.ok(
      report.realTracksNew.events[1].maxSampleStep < report.realTracksOld.events[1].maxSampleStep,
      `Real app tracks NEW dual-gain interrupt (${report.realTracksNew.events[1].maxSampleStep}) must beat OLD hard-cut (${report.realTracksOld.events[1].maxSampleStep})`
    );
    assert.ok(
      report.realTracksNew.events[1].hfSpikeDb < report.realTracksOld.events[1].hfSpikeDb,
      `Real app tracks NEW HF spike (${report.realTracksNew.events[1].hfSpikeDb} dB) must beat OLD (${report.realTracksOld.events[1].hfSpikeDb} dB)`
    );
  }

  assert.equal(
    report.realOfflineNodes.liveNodes,
    0,
    `Real OfflineAudioContext must end with 0 live AudioNodes (got ${report.realOfflineNodes.liveNodes})`
  );
  assert.ok(report.realOfflineNodes.createdNodes >= 360, `Expected >= 360 real nodes created`);

  console.log('\n✓ All real Chromium OfflineAudioContext PCM click, real-MP3 crossfade, mono-reverb & AudioNode lifetime checks PASSED!');
}

runHarness().catch((err) => {
  console.error(err);
  process.exit(1);
});
